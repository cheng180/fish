"""Procedurally generate a low-poly shark OBJ for the home-page volume exhibit.

The mesh is intentionally built from a handful of numeric profiles so the
silhouette (pointed snout, torpedo body, tall triangular dorsal fin, swept
pectoral fins, heterocercal tail) is unambiguous when baked into a 128^3
volume sculpture.

Coordinate convention (matches scripts/fish-volume-models/crucian_carp.obj):
    x = body length, head at -x, tail at +x
    y = up (dorsal)
    z = lateral width

Output: scripts/fish-volume-models/shark.obj (override with --out).

Usage:
    python scripts/make-shark-model.py
    python scripts/make-shark-model.py --out D:\\tmp\\shark.obj
"""

import argparse
import pathlib

import numpy as np

MODEL_DIR = pathlib.Path(__file__).resolve().parent / "fish-volume-models"

# ------------------------------------------------------------------ body profile
# Stations from snout (-x) to caudal peduncle (+x).
STATIONS_X = np.array([
    -5.05, -4.95, -4.80, -4.60, -4.30, -3.90, -3.40, -2.80, -2.10,
    -1.30, -0.50, 0.30, 1.10, 1.90, 2.70, 3.40, 4.00, 4.50, 4.85, 5.05,
])
# Dorsal / ventral half-height and lateral half-width at each station.
TOP = np.array([
    0.02, 0.07, 0.13, 0.20, 0.30, 0.42, 0.55, 0.68, 0.78,
    0.84, 0.86, 0.84, 0.78, 0.68, 0.55, 0.41, 0.29, 0.20, 0.13, 0.06,
])
BOT = np.array([
    0.02, 0.06, 0.11, 0.17, 0.25, 0.35, 0.46, 0.55, 0.62,
    0.66, 0.68, 0.65, 0.60, 0.52, 0.42, 0.31, 0.22, 0.15, 0.10, 0.05,
])
WID = np.array([
    0.015, 0.040, 0.075, 0.115, 0.18, 0.26, 0.35, 0.45, 0.53,
    0.57, 0.58, 0.56, 0.52, 0.46, 0.38, 0.29, 0.21, 0.15, 0.10, 0.04,
])

# The body is sampled densely along x; rings of N_SEG vertices close the hull.
N_RINGS = 84
N_SEG = 28
# Great-white-ish bulk: the raw profile above is slightly too slender to read as
# a solid volume sculpture at 128^3, so scale the cross-section up a little.
BODY_BULK = 1.18


def hermite_profile(xs, vals, x_dense):
    """Cubic Hermite interpolation of a profile (zero-ish end tangents)."""
    xs = np.asarray(xs, dtype=np.float64)
    vals = np.asarray(vals, dtype=np.float64)
    m = np.zeros_like(vals)
    m[1:-1] = (vals[2:] - vals[:-2]) / (xs[2:] - xs[:-2])
    m[0] = (vals[1] - vals[0]) / (xs[1] - xs[0])
    m[-1] = (vals[-1] - vals[-2]) / (xs[-1] - xs[-2])
    i = np.clip(np.searchsorted(xs, x_dense) - 1, 0, len(xs) - 2)
    h = xs[i + 1] - xs[i]
    t = (x_dense - xs[i]) / h
    h00 = 2 * t ** 3 - 3 * t ** 2 + 1
    h10 = t ** 3 - 2 * t ** 2 + t
    h01 = -2 * t ** 3 + 3 * t ** 2
    h11 = t ** 3 - t ** 2
    return h00 * vals[i] + h10 * h * m[i] + h01 * vals[i + 1] + h11 * h * m[i + 1]


def build_body():
    """Torpedo hull, head at -x, with a single nose/tail tip vertex per end."""
    x_dense = np.linspace(STATIONS_X[0], STATIONS_X[-1], N_RINGS)
    top = hermite_profile(STATIONS_X, TOP, x_dense) * BODY_BULK
    bot = hermite_profile(STATIONS_X, BOT, x_dense) * BODY_BULK
    wid = hermite_profile(STATIONS_X, WID, x_dense) * BODY_BULK

    theta = np.linspace(0.0, 2 * np.pi, N_SEG, endpoint=False)
    sin_t = np.sin(theta)
    cos_t = np.cos(theta)
    # slight belly flattening so the fish reads as a shark, not a zeppelin
    verts = []
    for x, t, b, w in zip(x_dense, top, bot, wid):
        half_h = np.where(sin_t >= 0.0, t, b)
        ys = sin_t * half_h
        yc = -0.05  # body axis sits slightly above the centre of mass
        zs = cos_t * w
        for k in range(N_SEG):
            verts.append((x, yc + ys[k], zs[k]))

    faces = []
    # rings
    for r in range(N_RINGS - 1):
        a = r * N_SEG
        b = (r + 1) * N_SEG
        for k in range(N_SEG):
            kn = (k + 1) % N_SEG
            faces.append((a + k, b + k, b + kn))
            faces.append((a + k, b + kn, a + kn))
    # nose / tail tips
    nose = len(verts)
    verts.append((STATIONS_X[0] - 0.10, -0.05, 0.0))
    tail = len(verts)
    verts.append((STATIONS_X[-1] + 0.10, -0.05, 0.0))
    first = 0
    last = (N_RINGS - 1) * N_SEG
    for k in range(N_SEG):
        kn = (k + 1) % N_SEG
        faces.append((nose, first + kn, first + k))
        faces.append((tail, last + k, last + kn))
    return np.array(verts, dtype=np.float64), faces


# ------------------------------------------------------------------ fins
def fin_shell(poly_xy, normal, half_thickness):
    """Extrude a 2-D polygon into a thin closed prism (fan triangulation)."""
    poly = np.asarray(poly_xy, dtype=np.float64)
    n = np.asarray(normal, dtype=np.float64)
    n /= np.linalg.norm(n)
    top = poly + n * half_thickness
    bot = poly - n * half_thickness
    m = len(poly)
    verts = list(top) + list(bot)
    faces = []
    # front / back caps (fan from polygon vertex 0; fin outlines are simple)
    for i in range(1, m - 1):
        faces.append((0, i, i + 1))
        faces.append((m, m + i + 1, m + i))
    # side walls
    for i in range(m):
        j = (i + 1) % m
        faces.append((i, m + i, m + j))
        faces.append((i, m + j, j))
    return np.array(verts, dtype=np.float64), faces


def fin_from_plane(origin, u, v, pts_uv, half_thickness):
    """Build a fin from a polygon in the plane spanned by u/v at `origin`."""
    o = np.asarray(origin, dtype=np.float64)
    u = np.asarray(u, dtype=np.float64)
    v = np.asarray(v, dtype=np.float64)
    uv = np.asarray(pts_uv, dtype=np.float64)
    pts = o[None, :] + uv[:, 0:1] * u[None, :] + uv[:, 1:2] * v[None, :]
    normal = np.cross(u, v)
    return fin_shell(pts, normal, half_thickness)


def build_fins():
    parts = []
    # 1) big triangular dorsal fin, concave trailing edge (signature shark fin)
    parts.append(fin_from_plane(
        origin=(0.0, 0.0, 0.0),
        u=(1.0, 0.0, 0.0),
        v=(0.0, 1.0, 0.0),
        pts_uv=[(-1.95, 0.55), (-0.35, 2.10), (0.55, 1.30), (1.65, 0.55)],
        half_thickness=0.075,
    ))
    # 2) heterocercal caudal fin: long upper lobe, short lower lobe, notch
    parts.append(fin_from_plane(
        origin=(0.0, 0.0, 0.0),
        u=(1.0, 0.0, 0.0),
        v=(0.0, 1.0, 0.0),
        pts_uv=[(4.15, 0.20), (6.05, 2.05), (5.40, 0.90),
                (4.90, 0.10), (5.35, -1.25), (4.20, -0.15)],
        half_thickness=0.065,
    ))
    # 3) swept pectoral fins (one per side, angled down/out so they also
    #    register in the side silhouette instead of only in the top view)
    for side in (+1.0, -1.0):
        v = np.array((0.0, -0.65, side * 1.0))
        v /= np.linalg.norm(v)
        parts.append(fin_from_plane(
            origin=(-3.05, -0.28, side * 0.42),
            u=(1.0, 0.0, 0.0),
            v=v,
            pts_uv=[(0.0, 0.0), (2.25, 1.25), (1.30, 0.10)],
            half_thickness=0.060,
        ))
    # 4) small pelvic fins
    for side in (+1.0, -1.0):
        v = np.array((0.0, -0.30, side * 1.0))
        v /= np.linalg.norm(v)
        parts.append(fin_from_plane(
            origin=(1.45, -0.50, side * 0.20),
            u=(1.0, 0.0, 0.0),
            v=v,
            pts_uv=[(0.0, 0.0), (0.95, 0.50), (0.50, 0.05)],
            half_thickness=0.045,
        ))
    # 5) second dorsal + anal fins (small, near the tail)
    parts.append(fin_from_plane(
        origin=(0.0, 0.0, 0.0),
        u=(1.0, 0.0, 0.0),
        v=(0.0, 1.0, 0.0),
        pts_uv=[(1.95, 0.42), (2.55, 1.15), (2.95, 0.42)],
        half_thickness=0.045,
    ))
    parts.append(fin_from_plane(
        origin=(0.0, 0.0, 0.0),
        u=(1.0, 0.0, 0.0),
        v=(0.0, 1.0, 0.0),
        pts_uv=[(2.35, -0.25), (2.70, -0.95), (3.05, -0.28)],
        half_thickness=0.045,
    ))
    return parts


# ------------------------------------------------------------------ OBJ writer
def merge_parts(parts):
    verts_all = []
    faces_all = []
    offset = 0
    for verts, faces in parts:
        verts_all.append(verts)
        for f in faces:
            faces_all.append((f[0] + offset, f[1] + offset, f[2] + offset))
        offset += len(verts)
    return np.concatenate(verts_all), faces_all


def write_obj(path, verts, faces, groups):
    lines = ["# procedural low-poly shark for the home-page volume exhibit",
             "# generated by scripts/make-shark-model.py"]
    for v in verts:
        lines.append(f"v {v[0]:.5f} {v[1]:.5f} {v[2]:.5f}")
    vi = 0
    for name, count in groups:
        lines.append(f"g {name}")
        for f in faces[vi:vi + count]:
            lines.append(f"f {f[0] + 1} {f[1] + 1} {f[2] + 1}")
        vi += count
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(MODEL_DIR / "shark.obj"))
    args = ap.parse_args()

    body_v, body_f = build_body()
    fins = build_fins()
    parts = [(body_v, body_f)] + fins
    verts, faces = merge_parts(parts)

    groups = [("body", len(body_f))] + [
        (f"fin_{i}", len(faces_)) for i, (_, faces_) in enumerate(fins)
    ]
    out = pathlib.Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    write_obj(out, verts, faces, groups)

    mn, mx = verts.min(axis=0), verts.max(axis=0)
    print(f"wrote {out}")
    print(f"  verts={len(verts)} tris={len(faces)} objects={1 + len(fins)}")
    print(f"  bbox min {np.round(mn, 3)} max {np.round(mx, 3)}")
    print(f"  size {np.round(mx - mn, 3)}  (length/height/width) "
          f"aspect {np.round((mx - mn) / (mx - mn).max(), 3)}")


if __name__ == "__main__":
    main()
