"""Bake igloo-style volume-point sculptures from fish meshes.

Semantics (confirmed from the vendored igloo bundle, class wF):
    RGB = unit outward surface normal, encoded (n*0.5+0.5)
    A   = signed distance, encoded (dist/4+0.5), surface == 0.5

Usage (requires numpy, pillow and the `zstd` CLI in PATH):
    python scripts/bake-fish-volumes.py                        # bake every preset
    python scripts/bake-fish-volumes.py shark crucian catfish  # only these presets
    python scripts/bake-fish-volumes.py grassy                 # legacy preset

Preset keys: grassy|goldfish|mandarin (legacy, shipped) and
shark|crucian|catfish (current tail exhibits: SHARK / CRUCIAN CARP / CATFISH).

Source models live in scripts/fish-volume-models/, output goes to
apps/web/public/assets/images/volumes/.
"""

import base64
import json
import math
import os
import pathlib
import struct
import subprocess
import sys

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[1]
MODEL_DIR = pathlib.Path(os.environ.get("FISH_VOLUME_MODELS", ROOT / "scripts" / "fish-volume-models"))
OUT_DIR = pathlib.Path(os.environ.get("FISH_VOLUME_OUT", ROOT / "apps" / "web" / "public" / "assets" / "images" / "volumes"))
TEMPLATE_PATH = MODEL_DIR / "volume-template.ktx2"

ZSTD = os.environ.get("ZSTD_BIN", "zstd")
REF_TEMPLATE = str(TEMPLATE_PATH)
CUBE_SIZE = 0.65          # from class wF: this.cubeSize = .65
CLAMP_MIN, CLAMP_MAX = -0.2, 0.6


# ---------------------------------------------------------------- mesh loading
def parse_obj(path):
    verts = []
    tris = []
    with open(path, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            if line.startswith("v "):
                p = line.split()
                verts.append((float(p[1]), float(p[2]), float(p[3])))
            elif line.startswith("f "):
                parts = line.split()[1:]
                idx = [int(p.split("/")[0]) - 1 for p in parts]
                for i in range(1, len(idx) - 1):
                    tris.append((idx[0], idx[i], idx[i + 1]))
    return np.array(verts, dtype=np.float64), np.array(tris, dtype=np.int64)


def parse_glb_triangles(path):
    """Minimal GLB reader: returns triangle soup vertices (N,3,3)."""
    buf = open(path, "rb").read()
    off = 12
    js = None
    bin_ = b""
    while off + 8 <= len(buf):
        ln, typ = struct.unpack("<II", buf[off:off + 8])
        chunk = buf[off + 8:off + 8 + ln]
        if typ == 0x4E4F534A:
            js = json.loads(chunk.decode("utf-8"))
        elif typ == 0x004E4942:
            bin_ = chunk
        off += 8 + ln
    comp = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16,
            5125: np.uint32, 5126: np.float32}
    ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}

    def read_acc(i):
        a = js["accessors"][i]
        t = comp[a["componentType"]]
        n = ncomp[a["type"]]
        count = a["count"]
        if "bufferView" not in a:
            return np.zeros((count, n), dtype=t)
        bv = js["bufferViews"][a["bufferView"]]
        base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = bv.get("byteStride") or n * np.dtype(t).itemsize
        out = np.zeros((count, n), dtype=t)
        for k in range(count):
            o = base + k * stride
            out[k] = np.frombuffer(bin_, dtype=t, count=n, offset=o)
        return out

    def mat_of(node):
        if "matrix" in node:
            return np.array(node["matrix"], dtype=np.float64).reshape(4, 4).T
        t = np.array(node.get("translation", [0, 0, 0]), dtype=np.float64)
        r = np.array(node.get("rotation", [0, 0, 0, 1]), dtype=np.float64)
        s = np.array(node.get("scale", [1, 1, 1]), dtype=np.float64)
        x, y, z, w = r
        R = np.array([
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ])
        M = np.eye(4)
        M[:3, :3] = R * s[None, :]
        M[:3, 3] = t
        return M

    worlds = {}

    def walk(idx, parent):
        node = js["nodes"][idx]
        M = parent @ mat_of(node)
        worlds[idx] = M
        for c in node.get("children", []):
            walk(c, M)

    scene = js.get("scenes", [{"nodes": []}])[js.get("scene", 0)]
    for i in scene.get("nodes", []):
        walk(i, np.eye(4))

    tris = []
    for ni, node in enumerate(js.get("nodes", [])):
        if "mesh" not in node:
            continue
        M = worlds.get(ni, np.eye(4))
        for prim in js["meshes"][node["mesh"]].get("primitives", []):
            if "POSITION" not in prim.get("attributes", {}):
                continue
            pos = read_acc(prim["attributes"]["POSITION"]).astype(np.float64)
            ph = np.concatenate([pos, np.ones((len(pos), 1))], axis=1) @ M.T
            p = ph[:, :3]
            if "indices" in prim:
                idx = read_acc(prim["indices"]).reshape(-1)
            else:
                idx = np.arange(len(p))
            idx = idx[:(len(idx) // 3) * 3].reshape(-1, 3)
            tris.append(p[idx])
    tri_soup = np.concatenate(tris) if tris else np.zeros((0, 3, 3))
    return tri_soup


def load_mesh(path):
    if path.lower().endswith(".obj"):
        verts, idx = parse_obj(path)
        return verts, idx
    soup = parse_glb_triangles(path)
    n = soup.shape[0] * 3
    verts = soup.reshape(n, 3)
    idx = np.arange(n).reshape(-1, 3)
    return verts, idx


def orient_and_normalize(verts, axis_map, fill, z_scale=1.0):
    """axis_map: permutation + sign for (x,y,z) of mesh -> (u,v,w) texture axes.

    Returns normalized vertex coords in [0,1]^3 (texture space).
    z_scale > 1 会让鱼身厚度方向变饱满（只影响体积雕塑观感，不改模型文件）。
    """
    v = verts.copy()
    # axis_map is list of (mesh_axis_index, sign) mapping to (x, y, z)
    out = np.stack([v[:, ai] * sign for ai, sign in axis_map], axis=1)
    out[:, 2] *= z_scale
    mn, mx = out.min(axis=0), out.max(axis=0)
    size = mx - mn
    longest = float(size.max()) if size.max() > 0 else 1.0
    center = (mn + mx) / 2
    norm = (out - center) / longest * fill + 0.5
    return norm, size / longest


# ---------------------------------------------------------------- voxelization
def voxelize_surface(norm_tris, res):
    """Conservative surface voxelization: subdivide triangles to <1.5 voxel edges,
    then mark every voxel touched by each small triangle's bounding box.
    This never leaves pinholes, which matters for the flood-fill inside test."""
    mask = np.zeros((res, res, res), dtype=bool)
    tri = norm_tris * res  # in voxel coordinates
    stack = list(tri)
    marked = 0
    while stack:
        a, b, c = stack.pop()
        e = max(np.linalg.norm(b - a), np.linalg.norm(c - b), np.linalg.norm(a - c))
        if e > 1.5:
            # split longest edge (midpoint)
            dab = np.linalg.norm(b - a)
            dbc = np.linalg.norm(c - b)
            dca = np.linalg.norm(a - c)
            if dab >= dbc and dab >= dca:
                m = (a + b) / 2
                stack.append((a, m, c)); stack.append((m, b, c))
            elif dbc >= dca:
                m = (b + c) / 2
                stack.append((a, b, m)); stack.append((a, m, c))
            else:
                m = (c + a) / 2
                stack.append((a, b, m)); stack.append((b, c, m))
            continue
        mn = np.floor(np.minimum(np.minimum(a, b), c)).astype(np.int64)
        mx = np.floor(np.maximum(np.maximum(a, b), c)).astype(np.int64)
        mn = np.clip(mn, 0, res - 1)
        mx = np.clip(mx, 0, res - 1)
        if mx[0] - mn[0] > 3 or mx[1] - mn[1] > 3 or mx[2] - mn[2] > 3:
            # safeguard against degenerate huge triangles
            stack.append((a, (a + b) / 2, (a + c) / 2))
            stack.append(((a + b) / 2, b, (b + c) / 2))
            stack.append(((a + c) / 2, (b + c) / 2, c))
            stack.append(((a + b) / 2, (b + c) / 2, (a + c) / 2))
            continue
        mask[mn[2]:mx[2] + 1, mn[1]:mx[1] + 1, mn[0]:mx[0] + 1] = True
        marked += 1
    return mask


def dilate6(mask):
    out = mask.copy()
    out[1:, :, :] |= mask[:-1, :, :]
    out[:-1, :, :] |= mask[1:, :, :]
    out[:, 1:, :] |= mask[:, :-1, :]
    out[:, :-1, :] |= mask[:, 1:, :]
    out[:, :, 1:] |= mask[:, :, :-1]
    out[:, :, :-1] |= mask[:, :, 1:]
    return out


def flood_outside(barrier):
    """Mark voxels connected to the grid boundary without crossing `barrier`."""
    res = barrier.shape[0]
    free = ~barrier
    outside = np.zeros_like(free)
    outside[0, :, :] = free[0, :, :]
    outside[-1, :, :] = free[-1, :, :]
    outside[:, 0, :] |= free[:, 0, :]
    outside[:, -1, :] |= free[:, -1, :]
    outside[:, :, 0] |= free[:, :, 0]
    outside[:, :, -1] |= free[:, :, -1]
    for _ in range(3 * res):
        grown = dilate6(outside) & free
        if np.array_equal(grown, outside):
            break
        outside = grown
    return outside


def edt_3d(mask):
    """Exact Euclidean distance (in voxels) from every voxel to nearest True voxel."""
    res = mask.shape[0]
    dist = np.where(mask, 0.0, np.inf)
    idx = np.arange(res)
    for axis in range(3):
        d = np.moveaxis(dist, axis, -1).copy()
        shape = d.shape
        flat = d.reshape(-1, res)
        out = np.full_like(flat, np.inf)
        for j in range(res):
            cand = flat[:, j:j + 1] + ((idx - j) ** 2)[None, :]
            np.minimum(out, cand, out=out)
        dist = np.moveaxis(out.reshape(shape), -1, axis)
    return np.sqrt(dist)


def smooth3(vol, passes=2):
    for _ in range(passes):
        vol = vol * 0.5 + 0.125 * (
            np.roll(vol, 1, 0) + np.roll(vol, -1, 0) +
            np.roll(vol, 1, 1) + np.roll(vol, -1, 1) +
            np.roll(vol, 1, 2) + np.roll(vol, -1, 2)
        )
    return vol


def build_volume(verts, tris, res, axis_map, fill, volume_scale, z_scale=1.0, inflate=0.0):
    norm_verts, dims = orient_and_normalize(verts, axis_map, fill, z_scale)
    norm_tris = norm_verts[tris]  # (T,3,3)
    surface = voxelize_surface(norm_tris, res)
    print(f"  surface voxels: {surface.sum()} ({surface.mean() * 100:.1f}%)")
    barrier = dilate6(surface)
    outside = flood_outside(barrier)
    inside = (~barrier) & (~outside)
    # 封闭网格的 inside 比例一般 >0.5%；扫描件（开放边界）会漏成接近 0，此时才加厚 barrier。
    for _ in range(2):
        if inside.mean() >= 0.003:
            break
        barrier = dilate6(barrier)
        outside = flood_outside(barrier)
        inside = (~barrier) & (~outside)
        print(f"  (sealed barrier) inside {inside.mean() * 100:.1f}%")
    print(f"  inside voxels: {inside.sum()} ({inside.mean() * 100:.1f}%), "
          f"outside: {outside.sum()} ({outside.mean() * 100:.1f}%)")

    dist = edt_3d(surface)  # distance to nearest surface voxel (voxel units)
    dist = np.maximum(dist - 0.5, 0.0)  # conservative raster sits ~0.5 voxel outside
    # signed distance in texture units (0..1 cube)
    texel = 1.0 / res
    signed_tex = dist * texel - inflate
    signed_tex[inside] *= -1.0

    # smooth before gradient (reduces voxel staircase)
    smooth = smooth3(signed_tex.astype(np.float32), passes=2)

    # gradient = outward normal
    gz, gy, gx = np.gradient(smooth)
    norm = np.stack([gx, gy, gz], axis=-1)
    ln = np.linalg.norm(norm, axis=-1, keepdims=True)
    ln[ln == 0] = 1.0
    norm = norm / ln

    # world units: one texture unit maps to cubeSize/volumeScale world units
    world = signed_tex * (CUBE_SIZE / volume_scale)
    world = np.clip(world, CLAMP_MIN, CLAMP_MAX)

    data = np.zeros((res, res, res, 4), dtype=np.uint8)
    data[..., 0] = np.clip(np.round((norm[..., 0] * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8)
    data[..., 1] = np.clip(np.round((norm[..., 1] * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8)
    data[..., 2] = np.clip(np.round((norm[..., 2] * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8)
    data[..., 3] = np.clip(np.round((world / 4.0 + 0.5) * 255), 0, 255).astype(np.uint8)
    return data, signed_tex, dims


# ---------------------------------------------------------------- KTX2 writing
def write_ktx2(out_path, data, res, template=REF_TEMPLATE):
    vol = data.reshape(-1).tobytes()
    tmp_in = out_path + ".raw.tmp"
    tmp_out = out_path + ".zst.tmp"
    open(tmp_in, "wb").write(vol)
    subprocess.run([ZSTD, "-12", "-f", tmp_in, "-o", tmp_out], capture_output=True, check=True)
    compressed = open(tmp_out, "rb").read()
    os.remove(tmp_in)
    os.remove(tmp_out)

    ref = open(template, "rb").read()
    dfd_off, dfd_len, kvd_off, kvd_len = struct.unpack("<IIII", ref[48:64])
    dfd = ref[dfd_off:dfd_off + dfd_len]
    kvd = ref[kvd_off:kvd_off + kvd_len] if kvd_len else b""

    HEADER = 80
    LEVEL_INDEX = 24
    dfd_new = HEADER + LEVEL_INDEX
    kvd_new = dfd_new + len(dfd)
    data_off = kvd_new + len(kvd)

    header = bytearray(ref[:HEADER])
    struct.pack_into("<IIIII", header, 20, res, res, res, 0, 1)  # w,h,d,layers,faces
    struct.pack_into("<I", header, 40, 1)                        # levelCount
    struct.pack_into("<I", header, 44, 2)                        # supercompression = ZSTD
    struct.pack_into("<II", header, 48, dfd_new, len(dfd))
    struct.pack_into("<II", header, 56, kvd_new if kvd else 0, len(kvd))
    struct.pack_into("<QQ", header, 64, 0, 0)                    # sgd offset/length

    level_index = struct.pack("<QQQ", data_off, len(compressed), len(vol))
    out = bytes(header) + level_index + dfd + kvd + compressed
    open(out_path, "wb").write(out)
    return len(out), len(compressed)


# ---------------------------------------------------------------- preview
def preview(signed, data, res, out_png, shell_texels=1.3, title=""):
    """Project the near-surface voxels to an XY side-view PNG.

    uses the *unquantized* signed distance (texture units) for crisp silhouettes;
    the KTX2 alpha channel quantizes world distance to ~0.016, which is several
    texels wide and would smear the preview into a blob.
    """
    dist_tex = signed  # texture units, 0.5 == surface, +-0.5 cube
    norm = data[..., :3].astype(np.float32) / 255 * 2 - 1
    mask = np.abs(dist_tex) < shell_texels / res
    zz, yy, xx = np.nonzero(mask)
    # projection to XY (side view), scatter with density shading by normal.z
    img = Image.new("L", (res * 6, res * 6), 0)
    px = img.load()
    for z, y, x in zip(zz, yy, xx):
        # average normal.z as shade
        shade = int(np.clip((norm[z, y, x, 2] * 0.5 + 0.5) * 255, 30, 255))
        for dy in range(6):
            for dx in range(6):
                sx = x * 6 + dx
                sy = (res - 1 - y) * 6 + dy
                if 0 <= sx < res * 6 and 0 <= sy < res * 6:
                    px[sx, sy] = max(px[sx, sy], shade)
    img.save(out_png)
    print(f"  preview -> {out_png}  ({mask.sum()} surface voxels)")


MODELS = {
    "grassy": dict(
        path=str(MODEL_DIR / "crucian_carp.obj"),
        # mesh: x=length, y=height, z=width  -> texture x=length(flip to +x head), y=height, z=width
        axis_map=[(0, -1), (1, 1), (2, 1)],
    ),
    "goldfish": dict(
        path=str(MODEL_DIR / "goldfish.obj"),
        # mesh: z=length, y=height, x=width -> rotY(90): texture x = z, y = y, z = -x
        axis_map=[(2, 1), (1, 1), (0, -1)],
    ),
    "mandarin": dict(
        path=str(MODEL_DIR / "mandarin_fish.glb"),
        # mesh: z=length, y=height, x=width
        axis_map=[(2, 1), (1, 1), (0, -1)],
    ),
    # ---- current home-page tail exhibits ------------------------------------
    "shark": dict(
        path=str(MODEL_DIR / "shark.obj"),
        # generated by scripts/make-shark-model.py: x=length(head at -x), y=height, z=width
        # texture x = -x so the head lands on the same side as the other exhibits
        axis_map=[(0, -1), (1, 1), (2, 1)],
    ),
    "crucian": dict(
        path=str(MODEL_DIR / "crucian_carp.obj"),
        # same mesh / mapping as the legacy grassy preset (deep-bodied crucian carp)
        axis_map=[(0, -1), (1, 1), (2, 1)],
    ),
    "catfish": dict(
        path=str(MODEL_DIR / "catfish.glb"),
        # ArmoredCatfish.glb: z=length(head at +z), y=height, x=width
        axis_map=[(2, 1), (1, 1), (0, -1)],
    ),
}


def main():
    np.random.seed(7)
    outdir = str(OUT_DIR)
    os.makedirs(outdir, exist_ok=True)
    requested = [a for a in sys.argv[1:] if not a.startswith("-")]
    targets = {
        # key: (output basename, resolution, volume scale)
        "grassy": ("peachesbody_64", 64, 1.2),
        "goldfish": ("x_64", 64, 1.3),
        "mandarin": ("medium_32", 128, 1.25),
        # current tail exhibits (SHARK / CRUCIAN CARP / CATFISH)
        "shark": ("fish_shark", 128, 1.5),
        "crucian": ("fish_crucian", 64, 1.15),
        "catfish": ("fish_catfish", 128, 1.35),
    }
    if requested:
        unknown = [k for k in requested if k not in targets]
        if unknown:
            raise SystemExit(f"unknown preset(s) {unknown}; choose from {sorted(targets)}")
        keys = requested
    else:
        keys = list(targets)
    # 鱼身厚度放大（只改体积雕塑观感，让散点更饱满）
    thickness = {"grassy": 1.35, "goldfish": 1.3, "mandarin": 1.25,
                 "shark": 1.2, "crucian": 1.3, "catfish": 1.15}
    # 长梭形的鲨鱼在 cube 里偏细，fill 略放大一点，避免体积雕塑显得太瘦小
    fill = {"shark": 0.96}
    for key in keys:
        name, res, scale = targets[key]
        cfg = MODELS[key]
        print(f"\n=== {key}: {cfg['path']} -> {name}.ktx2 res={res} scale={scale} z_scale={thickness[key]}")
        verts, tris = load_mesh(cfg["path"])
        print(f"  mesh verts={len(verts)} tris={len(tris)}")
        data, signed, dims = build_volume(verts, tris, res, cfg["axis_map"], fill=fill.get(key, 0.92),
                                          volume_scale=scale, z_scale=thickness[key], inflate=0.004)
        print(f"  aspect (x,y,z) = {np.round(dims, 3)}")
        preview(signed, data, res, os.path.join(outdir, f"{key}.png"))
        path = os.path.join(outdir, f"{name}.ktx2")
        size, csize = write_ktx2(path, data, res)
        print(f"  wrote {path} ({size/1024:.0f} KB, compressed {csize/1024:.0f} KB)")


if __name__ == "__main__":
    main()
