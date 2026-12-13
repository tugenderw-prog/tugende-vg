#!/usr/bin/env python3
"""Quantifie les sommets d'un .glb : float32 -> entiers (KHR_mesh_quantization).

POURQUOI
    Les modeles du jeu stockent position, normale et UV en float32, soit
    32 octets par sommet. L'essentiel de ces bits est du bruit de mantisse :
    il ne represente aucun detail visible, mais il se compresse tres mal.
    En entiers on tombe a 16 octets par sommet, et surtout gzip y trouve enfin
    de la redondance.

CE QUI EST FAIT
    POSITION    float32 VEC3  ->  int16 VEC3, non normalise
                La dequantification (echelle + centre) est repoussee dans la
                matrice du noeud. L'echelle est UNIFORME : une echelle par axe
                deformerait les normales.
    NORMAL      float32 VEC3  ->  int8  VEC3 normalise
    TEXCOORD_0  float32 VEC2  ->  uint16 VEC2 normalise, seulement si les UV
                tiennent dans [0,1] ; sinon l'attribut est laisse en float.

CE QUI N'EST PAS FAIT
    Aucune simplification de maillage : le nombre de triangles est inchange,
    la silhouette aussi. Seule la precision des coordonnees baisse, et elle
    reste tres superieure a ce qu'un ecran peut montrer.

    Le chargeur doit annoncer KHR_mesh_quantization. Celui du projet le fait
    (verifie dans frontend/vendor/GLTFLoader.js).

Usage :  python3 tools/quantize_glb.py <entree.glb> [sortie.glb]
"""
import json
import math
import pathlib
import struct
import sys

JSON_CHUNK, BIN_CHUNK = 0x4E4F534A, 0x004E4942

FLOAT, BYTE, UBYTE, SHORT, USHORT, UINT = 5126, 5120, 5121, 5122, 5123, 5125
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
TAILLE = {FLOAT: 4, BYTE: 1, UBYTE: 1, SHORT: 2, USHORT: 2, UINT: 4}


def lire_glb(chemin):
    return lire_glb_octets(pathlib.Path(chemin).read_bytes())


def lire_glb_octets(d):
    magic, _, _ = struct.unpack("<4sII", d[:12])
    assert magic == b"glTF", "pas un .glb"
    off, js, binc = 12, None, b""
    while off < len(d):
        clen, ctype = struct.unpack("<II", d[off:off + 8]); off += 8
        c = d[off:off + clen]; off += clen
        if ctype == JSON_CHUNK:
            js = json.loads(c.decode("utf-8"))
        elif ctype == BIN_CHUNK:
            binc = c
    return js, binc


def ecrire_glb(chemin, js, binc):
    d = glb_octets(js, binc)
    pathlib.Path(chemin).write_bytes(d)
    return len(d)


def glb_octets(js, binc):
    jb = json.dumps(js, separators=(",", ":")).encode("utf-8")
    jb += b" " * ((4 - len(jb) % 4) % 4)
    bb = binc + b"\x00" * ((4 - len(binc) % 4) % 4)
    total = 12 + 8 + len(jb) + (8 + len(bb) if bb else 0)
    out = struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<II", len(jb), JSON_CHUNK) + jb
    if bb:
        out += struct.pack("<II", len(bb), BIN_CHUNK) + bb
    return out


def lire_accessor(js, binc, ia):
    """Renvoie la liste des elements d'un accessor, en tuples de floats."""
    a = js["accessors"][ia]
    bv = js["bufferViews"][a["bufferView"]]
    n = NCOMP[a["type"]]
    ct = a["componentType"]
    pas = bv.get("byteStride") or n * TAILLE[ct]
    base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    fmt = {FLOAT: "f", BYTE: "b", UBYTE: "B", SHORT: "h", USHORT: "H", UINT: "I"}[ct]
    out = []
    for i in range(a["count"]):
        o = base + i * pas
        out.append(struct.unpack_from("<" + fmt * n, binc, o))
    return out


# --- matrices 4x4, en colonnes majeures comme glTF ---------------------------
def mat_identite():
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]


def mat_mul(a, b):
    """a * b, colonnes majeures : applique b puis a."""
    out = [0.0] * 16
    for c in range(4):
        for r in range(4):
            out[c * 4 + r] = sum(a[k * 4 + r] * b[c * 4 + k] for k in range(4))
    return out


def mat_de_noeud(nd):
    if "matrix" in nd:
        return list(nd["matrix"])
    m = mat_identite()
    s = nd.get("scale", [1, 1, 1])
    t = nd.get("translation", [0, 0, 0])
    r = nd.get("rotation")
    if r:
        x, y, z, w = r
        rm = [
            1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
            2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
            2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0,
            0, 0, 0, 1,
        ]
    else:
        rm = mat_identite()
    for c in range(3):
        for r_ in range(3):
            m[c * 4 + r_] = rm[c * 4 + r_] * s[c]
    m[12], m[13], m[14] = t
    return m


def mat_dequant(centre, echelle):
    """Translation(centre) * Echelle(uniforme)."""
    m = mat_identite()
    m[0] = m[5] = m[10] = echelle
    m[12], m[13], m[14] = centre
    return m


def mat_dequant_inverse(centre, echelle):
    """Inverse exacte de mat_dequant : Echelle(1/e) * Translation(-centre)."""
    m = mat_identite()
    inv = 1.0 / echelle
    m[0] = m[5] = m[10] = inv
    m[12], m[13], m[14] = (-centre[0] * inv, -centre[1] * inv, -centre[2] * inv)
    return m


def meshes_intouchables(js):
    """Meshes qu'il ne faut PAS quantifier.

    La dequantification des positions est repoussee dans la matrice du noeud.
    Cela n'est licite que si cette matrice decrit bien la pose du mesh :
      - un mesh ARTICULE (skin) ignore la matrice de son noeud et suit ses os,
        la dequantification serait donc perdue et le modele s'effondrerait ;
      - un noeud ANIME voit sa translation/rotation/echelle reecrites image par
        image, ce qui ecraserait la dequantification ;
      - les MORPH TARGETS portent des deltas de position dans leurs propres
        accessors, que cet outil ne convertit pas : melanger float et entiers
        donnerait des deformations absurdes.
    """
    interdits = set()
    anime = set()
    for anim in js.get("animations", []):
        for ch in anim.get("channels", []):
            cible = ch.get("target", {}).get("node")
            if cible is not None:
                anime.add(cible)
    for nd in js.get("nodes", []):
        im = nd.get("mesh")
        if im is None:
            continue
        if "skin" in nd:
            interdits.add(im)
        if js.get("nodes", []).index(nd) in anime:
            interdits.add(im)
    for i, nd in enumerate(js.get("nodes", [])):
        if i in anime and nd.get("mesh") is not None:
            interdits.add(nd["mesh"])
    for im, me in enumerate(js.get("meshes", [])):
        for p in me["primitives"]:
            if p.get("targets"):
                interdits.add(im)
    return interdits


def quantifier(src, dst=None):
    """Variante fichier, pour la ligne de commande."""
    dst = dst or src
    brut = pathlib.Path(src).read_bytes()
    sortie, note = quantifier_octets(brut)
    pathlib.Path(dst).write_bytes(sortie)
    return len(brut), len(sortie), note


def quantifier_octets(brut):
    """Quantifie un .glb en memoire. Renvoie (octets, note).

    Un modele qu'on ne peut pas quantifier est renvoye INCHANGE : l'appelant
    n'a pas a distinguer les deux cas.
    """
    js, binc = lire_glb_octets(brut)
    if any("sparse" in a for a in js.get("accessors", [])):
        return brut, "non quantifiable (accessors sparse)"
    interdits = meshes_intouchables(js)
    faits = set()          # accessors REELLEMENT reecrits

    # --- accessors a convertir, par mesh --------------------------------------
    # L'echelle de position est commune a TOUTES les primitives d'un mesh :
    # la dequantification passe par la matrice du noeud, qui s'applique au
    # mesh entier.
    nouveaux_bv, nouveau_bin = [], bytearray()
    dequant_par_mesh = {}

    def ajouter_bv(donnees, stride):
        while len(nouveau_bin) % 4:
            nouveau_bin.append(0)
        off = len(nouveau_bin)
        nouveau_bin.extend(donnees)
        nouveaux_bv.append({"byteOffset": off, "byteLength": len(donnees),
                            "byteStride": stride, "target": 34962})
        return len(nouveaux_bv) - 1

    touche = False
    for im, me in enumerate(js.get("meshes", [])):
        if im in interdits:
            continue
        prims = me["primitives"]
        pos_acc = [p["attributes"]["POSITION"] for p in prims
                   if js["accessors"][p["attributes"]["POSITION"]]["componentType"] == FLOAT]
        if not pos_acc:
            continue

        # bbox du mesh entier
        lo = [math.inf] * 3
        hi = [-math.inf] * 3
        pos_data = {}
        for ia in pos_acc:
            pts = lire_accessor(js, binc, ia)
            pos_data[ia] = pts
            for p in pts:
                for k in range(3):
                    lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k])
        centre = [(lo[k] + hi[k]) / 2 for k in range(3)]
        demi = max((hi[k] - lo[k]) / 2 for k in range(3)) or 1e-6
        echelle = demi / 32767.0
        dequant_par_mesh[im] = (centre, echelle)
        touche = True

        for ia in pos_acc:
            q = []
            for p in pos_data[ia]:
                q.append(tuple(max(-32767, min(32767, int(round((p[k] - centre[k]) / echelle))))
                               for k in range(3)))
            buf = bytearray()
            for e in q:
                buf += struct.pack("<hhh", *e) + b"\x00\x00"      # 6 -> 8, aligne sur 4
            a = js["accessors"][ia]
            a["componentType"] = SHORT
            a["normalized"] = False
            a["min"] = [min(e[k] for e in q) for k in range(3)]
            a["max"] = [max(e[k] for e in q) for k in range(3)]
            a["byteOffset"] = 0
            a["bufferView"] = ajouter_bv(buf, 8)
            faits.add(ia)

        for p in prims:
            at = p["attributes"]
            if "NORMAL" in at and js["accessors"][at["NORMAL"]]["componentType"] == FLOAT:
                ia = at["NORMAL"]
                buf = bytearray()
                for n in lire_accessor(js, binc, ia):
                    L = math.sqrt(sum(c * c for c in n)) or 1.0
                    buf += struct.pack("<bbb", *(max(-127, min(127, int(round(c / L * 127))))
                                                 for c in n)) + b"\x00"
                a = js["accessors"][ia]
                a["componentType"] = BYTE
                a["normalized"] = True
                a.pop("min", None); a.pop("max", None)
                a["byteOffset"] = 0
                a["bufferView"] = ajouter_bv(buf, 4)
                faits.add(ia)

            if "TEXCOORD_0" in at and js["accessors"][at["TEXCOORD_0"]]["componentType"] == FLOAT:
                ia = at["TEXCOORD_0"]
                uv = lire_accessor(js, binc, ia)
                # uint16 normalise n'exprime que [0,1] : hors de cet intervalle
                # on laisserait filer les UV repetes, donc on s'abstient.
                if all(0.0 <= c <= 1.0 for e in uv for c in e):
                    buf = bytearray()
                    for e in uv:
                        buf += struct.pack("<HH", *(max(0, min(65535, int(round(c * 65535))))
                                                    for c in e))
                    a = js["accessors"][ia]
                    a["componentType"] = USHORT
                    a["normalized"] = True
                    a.pop("min", None); a.pop("max", None)
                    a["byteOffset"] = 0
                    a["bufferView"] = ajouter_bv(buf, 4)
                    faits.add(ia)

    if not touche:
        return brut, "non quantifiable (articule, anime ou deja entier)"

    # --- tous les autres accessors : recopies tels quels ---------------------
    # On se fie a `faits`, la liste de ce qui a REELLEMENT ete reecrit, et non
    # a la liste des attributs qu'on avait l'intention de convertir : un
    # TEXCOORD_0 dont les UV sortent de [0,1] reste en float, et le deduire au
    # lieu de le constater laissait son bufferView pointer dans l'ancien
    # tableau — donc dans le vide apres reconstruction. C'est ce qui faisait
    # echouer le chargement de la moitie du kit nature.
    for ia, a in enumerate(js.get("accessors", [])):
        if ia in faits or "bufferView" not in a:
            continue
        bv = js["bufferViews"][a["bufferView"]]
        n = NCOMP[a["type"]]
        ct = a["componentType"]
        larg = n * TAILLE[ct]
        pas = bv.get("byteStride") or larg
        base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        copie = bytearray()
        for i in range(a["count"]):
            copie += binc[base + i * pas: base + i * pas + larg]
        a["byteOffset"] = 0
        est_index = a["type"] == "SCALAR" and ct in (UBYTE, USHORT, UINT)
        a["bufferView"] = ajouter_bv(copie, None if est_index else larg)
        if est_index:
            nouveaux_bv[-1].pop("byteStride", None)
            nouveaux_bv[-1]["target"] = 34963


    # --- images : leurs bufferViews doivent suivre ----------------------------
    for im in js.get("images", []):
        if "bufferView" in im:
            bv = js["bufferViews"][im["bufferView"]]
            o = bv.get("byteOffset", 0)
            donnees = binc[o:o + bv["byteLength"]]
            while len(nouveau_bin) % 4:
                nouveau_bin.append(0)
            off = len(nouveau_bin)
            nouveau_bin.extend(donnees)
            nouveaux_bv.append({"byteOffset": off, "byteLength": len(donnees)})
            im["bufferView"] = len(nouveaux_bv) - 1

    for bv in nouveaux_bv:
        bv["buffer"] = 0
    js["bufferViews"] = nouveaux_bv
    js["buffers"] = [{"byteLength": len(nouveau_bin)}]

    # --- dequantification repoussee dans les noeuds ---------------------------
    # Un noeud peut porter A LA FOIS un maillage et des enfants : dans les
    # voitures du kit, la carrosserie a une roue pour enfant. La matrice de
    # dequantification se propagerait alors aux enfants, qui n'ont rien a
    # dequantifier — la roue partait a 50 % de travers. On compense donc chaque
    # enfant par la matrice inverse, ce qui laisse la hierarchie et les NOMS
    # intacts (le jeu retrouve ses roues par leur nom).
    originales = [mat_de_noeud(nd) for nd in js.get("nodes", [])]
    nouvelles = list(originales)

    # Deux passes, et pas une seule : un enfant peut lui-meme porter un maillage
    # a dequantifier. En une passe, sa propre dequantification ecrasait la
    # compensation recue de son parent — ou l'inverse, selon l'ordre des noeuds.
    for i, nd in enumerate(js.get("nodes", [])):
        im = nd.get("mesh")
        if im is not None and im in dequant_par_mesh:
            centre, echelle = dequant_par_mesh[im]
            nouvelles[i] = mat_mul(originales[i], mat_dequant(centre, echelle))

    for i, nd in enumerate(js.get("nodes", [])):
        im = nd.get("mesh")
        if im is None or im not in dequant_par_mesh:
            continue
        centre, echelle = dequant_par_mesh[im]
        inv = mat_dequant_inverse(centre, echelle)
        for c in nd.get("children", []):
            nouvelles[c] = mat_mul(inv, nouvelles[c])

    for i, nd in enumerate(js.get("nodes", [])):
        if nouvelles[i] == originales[i]:
            continue
        for cle in ("translation", "rotation", "scale"):
            nd.pop(cle, None)
        nd["matrix"] = nouvelles[i]

    ext = js.setdefault("extensionsUsed", [])
    if "KHR_mesh_quantization" not in ext:
        ext.append("KHR_mesh_quantization")
    req = js.setdefault("extensionsRequired", [])
    if "KHR_mesh_quantization" not in req:
        req.append("KHR_mesh_quantization")

    note = f"{len(interdits)} mesh(es) laisse(s) en float" if interdits else None
    return glb_octets(js, bytes(nouveau_bin)), note


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__); sys.exit(1)
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else src
    av, ap, note = quantifier(src, dst)
    print(f"{pathlib.Path(src).name}: {av/1024:.0f} Ko -> {ap/1024:.0f} Ko"
          + (f"  ({note})" if note else f"  ({(1-ap/av)*100:.0f} % de moins)"))
