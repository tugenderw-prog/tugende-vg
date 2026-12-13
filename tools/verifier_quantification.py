#!/usr/bin/env python3
"""Verifie la quantification des modeles 3D, AVANT de reconstruire le jeu.

Deux controles, dans cet ordre :

 1. COHERENCE des references. Un .glb mal reecrit peut rester lisible comme
    fichier tout en pointant dans le vide : accessor vers un bufferView qui
    n'existe plus, element qui deborde son tampon, alignement illegal. Le
    chargeur du navigateur echoue alors en silence, modele par modele, et le
    jeu se contente d'afficher des gabarits gris. Ce controle attrape cela ici.

 2. GEOMETRIE. Les sommets sont replaces en espace monde (hierarchie des
    noeuds comprise) et compares un a un a ceux du modele d'origine. Tout
    ecart superieur a 0,2 % de la taille du modele est une anomalie.

    C'est ce controle qui a revele deux defauts reels : des accessors non
    convertis dont la reference restait pendante, et les voitures du kit, ou
    la carrosserie porte une roue comme enfant — la matrice de
    dequantification se propageait a l'enfant et decalait la roue de 50 %.

Usage :  python3 tools/verifier_quantification.py
Sortie :  code 0 si tout est conforme, 1 sinon.
"""
import math, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from quantize_glb import (quantifier_octets, lire_glb_octets, lire_accessor,
                          mat_de_noeud, mat_mul, NCOMP, TAILLE)

def coherence(js, binc):
    """Toute reference doit exister et tenir dans le tampon."""
    pb = []
    nbv = len(js.get('bufferViews', []))
    taille_buf = len(binc)
    for i, bv in enumerate(js.get('bufferViews', [])):
        fin = bv.get('byteOffset', 0) + bv['byteLength']
        if fin > taille_buf:
            pb.append(f"bufferView {i} deborde ({fin} > {taille_buf})")
    for ia, a in enumerate(js.get('accessors', [])):
        if 'bufferView' not in a: continue
        ibv = a['bufferView']
        if not (0 <= ibv < nbv):
            pb.append(f"accessor {ia} -> bufferView {ibv} inexistant"); continue
        bv = js['bufferViews'][ibv]
        larg = NCOMP[a['type']] * TAILLE[a['componentType']]
        pas = bv.get('byteStride') or larg
        besoin = a.get('byteOffset', 0) + (a['count'] - 1) * pas + larg
        if besoin > bv['byteLength']:
            pb.append(f"accessor {ia} deborde son bufferView ({besoin} > {bv['byteLength']})")
        if bv.get('byteStride') and bv['byteStride'] % 4:
            pb.append(f"bufferView {ibv} : pas de {bv['byteStride']} non multiple de 4")
        if a.get('byteOffset', 0) % TAILLE[a['componentType']]:
            pb.append(f"accessor {ia} : byteOffset mal aligne")
    for im in js.get('images', []):
        if 'bufferView' in im and not (0 <= im['bufferView'] < nbv):
            pb.append("image -> bufferView inexistant")
    return pb

def monde(js, binc):
    parent = {}
    for i, nd in enumerate(js['nodes']):
        for c in nd.get('children', []): parent[c] = i
    def chaine(i):
        m = mat_de_noeud(js['nodes'][i])
        while i in parent:
            i = parent[i]; m = mat_mul(mat_de_noeud(js['nodes'][i]), m)
        return m
    out = []
    for i, nd in enumerate(js['nodes']):
        if 'mesh' not in nd: continue
        M = chaine(i)
        for p in js['meshes'][nd['mesh']]['primitives']:
            for x, y, z in lire_accessor(js, binc, p['attributes']['POSITION']):
                out.append((M[0]*x+M[4]*y+M[8]*z+M[12], M[1]*x+M[5]*y+M[9]*z+M[13],
                            M[2]*x+M[6]*y+M[10]*z+M[14]))
    return out

racine = pathlib.Path(__file__).resolve().parent.parent / 'assets/models'
fichiers = sorted(f for f in racine.rglob('*.glb') if 'decor' not in f.parts)
ko = []
pire = ('', 0.0)
for f in fichiers:
    brut = f.read_bytes()
    try:
        q, note = quantifier_octets(brut)
    except Exception as e:
        ko.append((f.name, f"exception {type(e).__name__}: {e}")); continue
    jq, bq = lire_glb_octets(q)
    pb = coherence(jq, bq)
    if pb:
        ko.append((f.name, pb[0])); continue
    if q == brut: continue                      # laisse tel quel
    ja, ba = lire_glb_octets(brut)
    A, B = monde(ja, ba), monde(jq, bq)
    if len(A) != len(B):
        ko.append((f.name, f"sommets {len(A)} vs {len(B)}")); continue
    if A:
        xs=[p[0] for p in A]; ys=[p[1] for p in A]; zs=[p[2] for p in A]
        et = max(max(xs)-min(xs), max(ys)-min(ys), max(zs)-min(zs)) or 1
        e = max(math.dist(a,b) for a,b in zip(A,B))/et
        if e > pire[1]: pire = (f.name, e)
        if e > 0.002: ko.append((f.name, f"ecart {e*100:.3f} %"))

print(f"  {len(fichiers)} modeles valides")
print(f"  pire ecart geometrique : {pire[1]*100:.4f} % ({pire[0]})")
print(f"  anomalies : {len(ko)}")
for n, m in ko[:12]: print(f"    {n}: {m}")
sys.exit(1 if ko else 0)
