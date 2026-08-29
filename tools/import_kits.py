#!/usr/bin/env python3
"""Importe le Kenney city-kit-commercial dans assets/models/kenney_city/.

Les 19 .glb retenus (14 immeubles + 5 tours) partagent tous un unique materiau
"colormap" pointant vers un atlas externe Textures/colormap.png. On retire donc
la reference a la texture du JSON glTF (la geometrie et les UV sont conserves)
et l'atlas est embarque une seule fois a part : un seul materiau et une seule
texture pour tout le kit, ce qui maximise le regroupement des draw calls.
"""
import json, struct, pathlib, shutil, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DL   = pathlib.Path.home() / "Downloads"

# Un kit = une archive, un dossier de sortie, et la liste des modeles retenus.
# Les trois kits Kenney suivent la meme convention : GLB + atlas colormap.png
# externe, un seul materiau par modele.
KITS = {
    "kenney_city": {
        "zip": "kenney_city-kit-commercial_2.1.zip",
        "keep": [f"building-{c}" for c in "abcdefghijklmn"] +
                [f"building-skyscraper-{c}" for c in "abcde"],
    },
    "kenney_roads": {
        "zip": "kenney_city-kit-roads.zip",
        "keep": ["road-straight", "road-bend", "road-intersection", "road-crossroad",
                 "road-crossing", "road-roundabout", "road-side", "road-bend-sidewalk",
                 "light-square", "light-curved", "light-curved-double"],
    },
    "kenney_suburban": {
        # Pavillons + clotures : zones residentielles, villages, peripherie.
        "zip": "kenney_city-kit-suburban_20.zip",
        "keep": ["building-type-a", "building-type-c", "building-type-e", "building-type-g",
                 "building-type-j", "building-type-l", "building-type-n", "building-type-q",
                 "building-type-s", "fence", "fence-low", "driveway-short",
                 "tree-large", "tree-small"],
    },
    "kenney_nature": {
        # Campagne, savane, collines : arbres varies, rochers, buissons, cultures.
        "zip": "kenney_nature-kit.zip",
        "dir": "Models/GLTF format",
        "keep": ["tree_default", "tree_oak", "tree_fat", "tree_thin", "tree_tall",
                 "tree_plateau", "tree_palmShort", "plant_bush", "plant_bushLarge",
                 "grass_large", "grass_leafs", "rock_largeA", "rock_smallA", "rock_tallA",
                 "stone_largeB", "crops_cornStageC", "crops_wheatStageB",
                 "fence_simple", "log", "stump_round"],
    },
    "kenney_cars": {
        # Uniquement les 4 categories autorisees (+ la roue commune).
        # Aucun camion / moto / bus / pick-up.
        "zip": "kenney_car-kit.zip",
        "keep": ["sedan", "sedan-sports", "suv", "van", "wheel-default",
                 # voitures de course
                 "race", "race-future",
                 # decor de garage : cones, caisses, pieces detachees
                 "cone", "cone-flat", "box", "debris-tire", "debris-spoiler-a",
                 "debris-bumper", "debris-door", "debris-plate-a", "debris-nut",
                 "debris-bolt", "debris-drivetrain", "wheel-racing"],
    },
}

JSON_CHUNK, BIN_CHUNK = 0x4E4F534A, 0x004E4942


def split_glb(buf):
    """Renvoie (json_dict, bin_bytes) d'un .glb."""
    magic, ver, _ = struct.unpack_from("<4sII", buf, 0)
    assert magic == b"glTF" and ver == 2, "glb v2 attendu"
    off, js, bn = 12, None, b""
    while off < len(buf):
        ln, ty = struct.unpack_from("<II", buf, off)
        data = buf[off + 8: off + 8 + ln]
        if ty == JSON_CHUNK:
            js = json.loads(data)
        elif ty == BIN_CHUNK:
            bn = data
        off += 8 + ln + ((4 - ln % 4) % 4)
    return js, bn


def build_glb(js, bn):
    """Reassemble un .glb depuis son JSON et son buffer binaire."""
    jb = json.dumps(js, separators=(",", ":")).encode("utf-8")
    jb += b" " * ((4 - len(jb) % 4) % 4)          # bourrage espaces
    bn += b"\0" * ((4 - len(bn) % 4) % 4)         # bourrage zeros
    total = 12 + 8 + len(jb) + (8 + len(bn) if bn else 0)
    out = struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<II", len(jb), JSON_CHUNK) + jb
    if bn:
        out += struct.pack("<II", len(bn), BIN_CHUNK) + bn
    return out


COMP = {5120: ("b", 1), 5121: ("B", 1), 5122: ("h", 2),
        5123: ("H", 2), 5125: ("I", 4), 5126: ("f", 4)}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
# TANGENT ne sert qu'aux normal maps ; le kit n'en a aucune (une seule texture
# de couleur, elle-meme retiree ci-dessus). C'est le plus gros attribut du kit
# (~1 Mo sur 3,4) : on le supprime et on recompacte le buffer binaire.
DROP_ATTRS = {"TANGENT"}


def read_accessor(js, bn, idx):
    """Extrait les octets bruts d'un accesseur, en gerant l'entrelacement."""
    a = js["accessors"][idx]
    bv = js["bufferViews"][a["bufferView"]]
    fmt, csz = COMP[a["componentType"]]
    elem = csz * NCOMP[a["type"]]
    base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride") or elem
    if stride == elem:
        return bn[base: base + elem * a["count"]], elem
    return b"".join(bn[base + i * stride: base + i * stride + elem]
                    for i in range(a["count"])), elem


def repack(js, bn):
    """Reconstruit un buffer compact sans les attributs inutiles."""
    out, views, accs = bytearray(), [], []

    def add(idx, target=None):
        data, elem = read_accessor(js, bn, idx)
        while len(out) % 4:                      # alignement 4 octets
            out.append(0)
        off = len(out)
        out.extend(data)
        old = js["accessors"][idx]
        view = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target:
            view["target"] = target
        views.append(view)
        new = {k: v for k, v in old.items() if k != "byteOffset"}
        new["bufferView"] = len(views) - 1
        accs.append(new)
        return len(accs) - 1

    for mesh in js["meshes"]:
        for pr in mesh["primitives"]:
            pr["attributes"] = {n: add(i, 34962)
                                for n, i in pr["attributes"].items()
                                if n not in DROP_ATTRS}
            if "indices" in pr:
                pr["indices"] = add(pr["indices"], 34963)
    js["accessors"], js["bufferViews"] = accs, views
    js["buffers"] = [{"byteLength": len(out)}]
    return js, bytes(out)


def strip_texture(js):
    """Retire images/textures/samplers et la reference baseColorTexture.

    L'atlas est identique pour les 44 modeles et toutes les transformations
    KHR_texture_transform sont l'identite : on peut donc le rebrancher au
    runtime sur un materiau partage sans toucher aux UV.
    """
    for m in js.get("materials", []):
        pbr = m.get("pbrMetallicRoughness", {})
        pbr.pop("baseColorTexture", None)
        m.pop("extensions", None)
    for k in ("images", "textures", "samplers"):
        js.pop(k, None)
    for k in ("extensionsUsed", "extensionsRequired"):
        if k in js:
            js[k] = [e for e in js[k] if e != "KHR_texture_transform"]
            if not js[k]:
                js.pop(k)
    return js


def import_kit(name, spec):
    zp = DL / spec["zip"]
    if not zp.exists():
        sys.exit(f"archive introuvable : {zp}")
    out_dir = ROOT / "assets/models" / name
    out_dir.mkdir(parents=True, exist_ok=True)
    total_in = total_out = 0
    print(f"\n== {name} ({spec['zip']}) ==")
    base = spec.get("dir", "Models/GLB format")
    with zipfile.ZipFile(zp) as z:
        for model in spec["keep"]:
            raw = z.read(f"{base}/{model}.glb")
            js, bn = split_glb(raw)
            js, bn = repack(strip_texture(js), bn)
            out = build_glb(js, bn)
            (out_dir / f"{model}.glb").write_bytes(out)
            total_in += len(raw)
            total_out += len(out)
            print(f"  {model:26} {len(raw)//1024:4} KB -> {len(out)//1024:4} KB")
        # Certains kits (nature) n'ont pas d'atlas : leurs materiaux sont de
        # simples couleurs, il n'y a donc rien a embarquer.
        try:
            atlas = z.read(f"{base}/Textures/colormap.png")
            (out_dir / "colormap.png").write_bytes(atlas)
        except KeyError:
            atlas = b""
    print(f"  {len(spec['keep'])} modeles : {total_in//1024} KB -> {total_out//1024} KB "
          f"(atlas {len(atlas)//1024} KB)" if atlas else "")


def main():
    which = sys.argv[1:] or list(KITS)
    for name in which:
        if name not in KITS:
            sys.exit(f"kit inconnu : {name} (dispo : {', '.join(KITS)})")
        import_kit(name, KITS[name])


if __name__ == "__main__":
    main()
