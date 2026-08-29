#!/usr/bin/env python3
"""Optimise un .glb : reduit les textures, ne garde que certaines animations,
puis supprime tout accessor/bufferView devenu inutile et reconstruit le binaire."""
import struct, json, io, sys, os
from PIL import Image

JSON_CHUNK, BIN_CHUNK = 0x4E4F534A, 0x004E4942

def read_glb(path):
    d = open(path, 'rb').read()
    magic, ver, ln = struct.unpack('<4sII', d[:12])
    assert magic == b'glTF', 'pas un .glb'
    off, js, binc = 12, None, b''
    while off < len(d):
        clen, ctype = struct.unpack('<II', d[off:off+8]); off += 8
        c = d[off:off+clen]; off += clen
        if ctype == JSON_CHUNK: js = json.loads(c.decode('utf-8'))
        elif ctype == BIN_CHUNK: binc = c
    return js, binc

def write_glb(path, js, binc):
    jb = json.dumps(js, separators=(',', ':')).encode('utf-8')
    jb += b' ' * ((4 - len(jb) % 4) % 4)
    bb = binc + b'\x00' * ((4 - len(binc) % 4) % 4)
    total = 12 + 8 + len(jb) + (8 + len(bb) if bb else 0)
    out = struct.pack('<4sII', b'glTF', 2, total)
    out += struct.pack('<II', len(jb), JSON_CHUNK) + jb
    if bb: out += struct.pack('<II', len(bb), BIN_CHUNK) + bb
    open(path, 'wb').write(out)
    return total

def bv_bytes(binc, bv):
    o = bv.get('byteOffset', 0)
    return binc[o:o + bv['byteLength']]

def optimize(src, dst, keep_anims=None, tex_size=128):
    js, binc = read_glb(src)
    before = os.path.getsize(src)

    # ---- 1. animations : ne garder que celles demandees (sans doublons) ----
    if keep_anims is not None and js.get('animations'):
        kept, seen = [], set()
        for a in js['animations']:
            base = a.get('name', '').split('|')[-1]
            if base in keep_anims and base not in seen:
                seen.add(base); a['name'] = base; kept.append(a)
        js['animations'] = kept

    # ---- 2. textures : downscale + re-encode ----
    new_images = {}   # image index -> nouveaux octets
    for i, im in enumerate(js.get('images', [])):
        if 'bufferView' not in im: continue
        raw = bv_bytes(binc, js['bufferViews'][im['bufferView']])
        try: img = Image.open(io.BytesIO(raw))
        except Exception: continue
        if max(img.size) <= tex_size: continue
        img = img.convert('RGBA' if 'A' in img.getbands() else 'RGB')
        img = img.resize((tex_size, tex_size), Image.NEAREST)
        buf = io.BytesIO(); img.save(buf, 'PNG', optimize=True)
        new_images[i] = buf.getvalue()
        im['mimeType'] = 'image/png'

    # ---- 3. recenser accessors / bufferViews reellement utilises ----
    used_acc = set()
    for me in js.get('meshes', []):
        for p in me.get('primitives', []):
            used_acc.update(p.get('attributes', {}).values())
            if 'indices' in p: used_acc.add(p['indices'])
            for t in p.get('targets', []): used_acc.update(t.values())
    for sk in js.get('skins', []):
        if 'inverseBindMatrices' in sk: used_acc.add(sk['inverseBindMatrices'])
    for a in js.get('animations', []):
        for s in a.get('samplers', []):
            used_acc.add(s['input']); used_acc.add(s['output'])

    accs = js.get('accessors', [])
    used_bv = set()
    for ai in used_acc:
        a = accs[ai]
        if 'bufferView' in a: used_bv.add(a['bufferView'])
        sp = a.get('sparse')
        if sp:
            used_bv.add(sp['indices']['bufferView']); used_bv.add(sp['values']['bufferView'])
    for i, im in enumerate(js.get('images', [])):
        if 'bufferView' in im: used_bv.add(im['bufferView'])

    # ---- 4. reconstruire le binaire avec seulement ce qui sert ----
    old_bvs = js.get('bufferViews', [])
    bv_map, new_bvs, blob = {}, [], bytearray()
    for old_i in sorted(used_bv):
        bv = dict(old_bvs[old_i])
        # octets : image re-encodee ou donnees d'origine
        img_idx = next((k for k, im in enumerate(js.get('images', []))
                        if im.get('bufferView') == old_i), None)
        data = new_images[img_idx] if (img_idx is not None and img_idx in new_images) \
               else bv_bytes(binc, old_bvs[old_i])
        while len(blob) % 4: blob.append(0)
        bv['byteOffset'] = len(blob); bv['byteLength'] = len(data); bv['buffer'] = 0
        blob += data
        bv_map[old_i] = len(new_bvs); new_bvs.append(bv)

    # ---- 5. remapper accessors ----
    acc_map, new_accs = {}, []
    for old_i in sorted(used_acc):
        a = dict(accs[old_i])
        if 'bufferView' in a: a['bufferView'] = bv_map[a['bufferView']]
        if 'sparse' in a:
            a['sparse'] = json.loads(json.dumps(a['sparse']))
            a['sparse']['indices']['bufferView'] = bv_map[a['sparse']['indices']['bufferView']]
            a['sparse']['values']['bufferView'] = bv_map[a['sparse']['values']['bufferView']]
        acc_map[old_i] = len(new_accs); new_accs.append(a)

    for me in js.get('meshes', []):
        for p in me.get('primitives', []):
            p['attributes'] = {k: acc_map[v] for k, v in p.get('attributes', {}).items()}
            if 'indices' in p: p['indices'] = acc_map[p['indices']]
            if 'targets' in p:
                p['targets'] = [{k: acc_map[v] for k, v in t.items()} for t in p['targets']]
    for sk in js.get('skins', []):
        if 'inverseBindMatrices' in sk: sk['inverseBindMatrices'] = acc_map[sk['inverseBindMatrices']]
    for a in js.get('animations', []):
        for s in a.get('samplers', []):
            s['input'] = acc_map[s['input']]; s['output'] = acc_map[s['output']]
    for i, im in enumerate(js.get('images', [])):
        if 'bufferView' in im: im['bufferView'] = bv_map[im['bufferView']]

    js['bufferViews'] = new_bvs
    js['accessors'] = new_accs
    js['buffers'] = [{'byteLength': len(blob)}]
    js.pop('extensionsUsed', None) if not js.get('extensionsUsed') else None

    after = write_glb(dst, js, bytes(blob))
    return before, after

if __name__ == '__main__':
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--keep-anims', default=None)
    ap.add_argument('--tex', type=int, default=128)
    a = ap.parse_args()
    ka = set(a.keep_anims.split(',')) if a.keep_anims else None
    b, af = optimize(a.src, a.dst, ka, a.tex)
    print('%-46s %6d KB -> %5d KB  (-%d%%)' % (a.src.split('/')[-1], b//1024, af//1024, 100 - af*100//b))
