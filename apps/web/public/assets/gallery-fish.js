import * as THREE from "/assets/lib/three.module.js";

const COMPONENT = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array,
  5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array,
};
const NUM_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function parseGLB(arrayBuffer) {
  const buf = new DataView(arrayBuffer);
  if (buf.getUint32(0, true) !== 0x46546c67) throw new Error("not glb");
  let offset = 12, json = null, bin = null;
  while (offset + 8 <= arrayBuffer.byteLength) {
    const len = buf.getUint32(offset, true);
    const type = buf.getUint32(offset + 4, true);
    const data = new Uint8Array(arrayBuffer, offset + 8, len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(data));
    else if (type === 0x004e4942) bin = data;
    offset += 8 + len;
  }
  return { json, bin };
}

function readAccessor(json, bin, index) {
  const acc = json.accessors[index];
  const TypedArray = COMPONENT[acc.componentType];
  const numComp = NUM_COMPONENTS[acc.type];
  const count = acc.count;
  const total = count * numComp;
  if (acc.bufferView === undefined) return new TypedArray(total);

  const bv = json.bufferViews[acc.bufferView];
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const elemSize = TypedArray.BYTES_PER_ELEMENT;
  const packed = numComp * elemSize;
  const stride = bv.byteStride || 0;

  if (!stride || stride === packed) {
    return new TypedArray(bin.buffer, bin.byteOffset + base, total);
  }

  const out = new TypedArray(total);
  const dv = new DataView(bin.buffer, bin.byteOffset);
  for (let i = 0; i < count; i += 1) {
    const row = base + i * stride;
    for (let c = 0; c < numComp; c += 1) {
      const o = row + c * elemSize;
      let v;
      if (TypedArray === Float32Array) v = dv.getFloat32(o, true);
      else if (TypedArray === Uint16Array) v = dv.getUint16(o, true);
      else if (TypedArray === Uint32Array) v = dv.getUint32(o, true);
      else if (TypedArray === Int16Array) v = dv.getInt16(o, true);
      else if (TypedArray === Int8Array) v = dv.getInt8(o);
      else v = dv.getUint8(o);
      out[i * numComp + c] = v;
    }
  }
  return out;
}

function nodeMatrix(node) {
  if (node.matrix) return node.matrix;
  const t = node.translation || [0, 0, 0];
  const r = node.rotation || [0, 0, 0, 1];
  const s = node.scale || [1, 1, 1];
  const [x, y, z, w] = r;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}

function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      let s = 0;
      for (let k = 0; k < 4; k += 1) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  }
  return o;
}

function transform(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

/** 读取 GLB 后合并全部 primitive，返回居中的单位长度几何（最长边=1）。 */
function buildGeometry(json, bin) {
  const worldOf = new Map();
  const scenes = json.scenes || [{ nodes: [] }];
  const scene = scenes[json.scene ?? 0] || scenes[0];
  const walk = (idx, parent) => {
    const node = json.nodes[idx];
    const world = parent ? mul(parent, nodeMatrix(node)) : nodeMatrix(node);
    worldOf.set(idx, world);
    (node.children || []).forEach((child) => walk(child, world));
  };
  (scene.nodes || []).forEach((root) => walk(root, null));

  const positions = [];
  const indices = [];
  let vertexOffset = 0;

  json.nodes.forEach((node, nodeIdx) => {
    if (node.mesh === undefined) return;
    const world = worldOf.get(nodeIdx);
    json.meshes[node.mesh].primitives.forEach((prim) => {
      if (prim.attributes.POSITION === undefined) return;
      const pos = readAccessor(json, bin, prim.attributes.POSITION);
      const idx = prim.indices !== undefined ? readAccessor(json, bin, prim.indices) : null;
      const count = pos.length / 3;
      for (let i = 0; i < count; i += 1) {
        const p = world
          ? transform(world, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])
          : [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
        positions.push(p[0], p[1], p[2]);
      }
      if (idx) for (let i = 0; i < idx.length; i += 1) indices.push(vertexOffset + idx[i]);
      else for (let i = 0; i < count; i += 1) indices.push(vertexOffset + i);
      vertexOffset += count;
    });
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = box.getCenter(new THREE.Vector3());
  const longest = Math.max(size.x, size.y, size.z) || 1;
  geo.translate(-center.x, -center.y, -center.z);
  geo.scale(1 / longest, 1 / longest, 1 / longest);
  // 统一让鱼长轴沿 Z，lookAt 时鱼头朝游动方向（与加载页 FishSwimCanvas 一致）。
  const normalizedSize = size.clone().divideScalar(longest);
  if (normalizedSize.x > normalizedSize.z * 1.15) {
    geo.rotateY(-Math.PI / 2);
  } else if (normalizedSize.y > normalizedSize.z * 1.15) {
    geo.rotateX(Math.PI / 2);
  }
  geo.computeBoundingSphere();
  return geo;
}

/** 按三角形面积均匀采样，得到鱼表面的点云（positions 数组）。 */
function sampleSurface(geo, count) {
  const position = geo.attributes.position;
  const index = geo.index;
  const triCount = index ? index.count / 3 : position.count / 3;
  const areas = new Float32Array(triCount);
  const faceNormals = new Float32Array(triCount * 3);
  let totalArea = 0;
  for (let t = 0; t < triCount; t += 1) {
    const ia = index ? index.getX(t * 3) : t * 3;
    const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const ax = position.getX(ia), ay = position.getY(ia), az = position.getZ(ia);
    const bx = position.getX(ib), by = position.getY(ib), bz = position.getZ(ib);
    const cx = position.getX(ic), cy = position.getY(ic), cz = position.getZ(ic);
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const length = Math.hypot(nx, ny, nz) || 1;
    faceNormals[t * 3] = nx / length;
    faceNormals[t * 3 + 1] = ny / length;
    faceNormals[t * 3 + 2] = nz / length;
    const area = length * 0.5;
    areas[t] = area;
    totalArea += area;
  }
  const cumulative = new Float32Array(triCount);
  let acc = 0;
  for (let t = 0; t < triCount; t += 1) {
    acc += areas[t];
    cumulative[t] = acc / (totalArea || 1);
  }

  const out = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const r = Math.random();
    let lo = 0, hi = triCount - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    const ia = index ? index.getX(lo * 3) : lo * 3;
    const ib = index ? index.getX(lo * 3 + 1) : lo * 3 + 1;
    const ic = index ? index.getX(lo * 3 + 2) : lo * 3 + 2;
    const ax = position.getX(ia), ay = position.getY(ia), az = position.getZ(ia);
    const bx = position.getX(ib), by = position.getY(ib), bz = position.getZ(ib);
    const cx = position.getX(ic), cy = position.getY(ic), cz = position.getZ(ic);
    let u = Math.random();
    let v = Math.random();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    out[i * 3] = ax + (bx - ax) * u + (cx - ax) * v;
    out[i * 3 + 1] = ay + (by - ay) * u + (cy - ay) * v;
    out[i * 3 + 2] = az + (bz - az) * u + (cz - az) * v;
    normals[i * 3] = faceNormals[lo * 3];
    normals[i * 3 + 1] = faceNormals[lo * 3 + 1];
    normals[i * 3 + 2] = faceNormals[lo * 3 + 2];
  }
  return { positions: out, normals };
}

function createParticleTexture() {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.3, "rgba(255,255,255,0.95)");
  gradient.addColorStop(0.7, "rgba(255,255,255,0.35)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}


export { parseGLB, buildGeometry };
