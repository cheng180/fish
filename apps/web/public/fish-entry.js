/**
 * 最后一屏的鱼：独立 3D 层（不碰 igloo 的压缩代码，也不走 Draco）。
 *
 * - 直接 fetch 我们自己的 fish.glb，用最小 GLB 解析器取出顶点
 * - 滚到页面底部时淡入，屏幕中间是一条鱼
 * - 点击 → 顶点沿随机方向散开 → 转场到 /login
 */
import * as THREE from "/assets/lib/three.module.js";

const GLB_URL = "/assets/models/fish.glb";
const ENTER_URL = "/login";

// ---------- 最小 GLB 解析 ----------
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

  // 紧凑存储：直接建视图
  if (!stride || stride === packed) {
    return new TypedArray(bin.buffer, bin.byteOffset + base, total);
  }

  // 交错存储（Quaternius 的模型就是 byteStride=44）：
  // 必须按 stride 逐行取出，否则读到的是相邻属性的数据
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

function buildGeometry(json, bin) {
  const worldOf = new Map();
  const scenes = json.scenes || [{ nodes: [] }];
  const scene = scenes[json.scene ?? 0] || scenes[0];
  const walk = (idx, parent) => {
    const node = json.nodes[idx];
    const world = parent ? mul(parent, nodeMatrix(node)) : nodeMatrix(node);
    worldOf.set(idx, world);
    (node.children || []).forEach((c) => walk(c, world));
  };
  (scene.nodes || []).forEach((r) => walk(r, null));

  const positions = [], normals = [], colors = [], indices = [];
  let vertexOffset = 0;

  json.nodes.forEach((node, nodeIdx) => {
    if (node.mesh === undefined) return;
    const world = worldOf.get(nodeIdx) || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    json.meshes[node.mesh].primitives.forEach((prim) => {
      if (prim.attributes.POSITION === undefined) return;
      const pos = readAccessor(json, bin, prim.attributes.POSITION);
      const nor = prim.attributes.NORMAL !== undefined ? readAccessor(json, bin, prim.attributes.NORMAL) : null;
      const idx = prim.indices !== undefined ? readAccessor(json, bin, prim.indices) : null;

      // 用材质的 baseColorFactor 当顶点色，保留鱼本身的青背/橙腹配色
      const mat = json.materials?.[prim.material];
      const baseColor = mat?.pbrMetallicRoughness?.baseColorFactor || [0.55, 0.72, 0.68, 1];

      const n = pos.length / 3;
      for (let i = 0; i < n; i += 1) {
        const [x, y, z] = transform(world, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
        positions.push(x, y, z);
        if (nor) {
          const nx = world[0] * nor[i * 3] + world[4] * nor[i * 3 + 1] + world[8] * nor[i * 3 + 2];
          const ny = world[1] * nor[i * 3] + world[5] * nor[i * 3 + 1] + world[9] * nor[i * 3 + 2];
          const nz = world[2] * nor[i * 3] + world[6] * nor[i * 3 + 1] + world[10] * nor[i * 3 + 2];
          const len = Math.hypot(nx, ny, nz) || 1;
          normals.push(nx / len, ny / len, nz / len);
        } else normals.push(0, 1, 0);
        colors.push(baseColor[0], baseColor[1], baseColor[2]);
      }
      if (idx) for (let i = 0; i < idx.length; i += 1) indices.push(vertexOffset + idx[i]);
      else for (let i = 0; i < n; i += 1) indices.push(vertexOffset + i);
      vertexOffset += n;
    });
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = 5.4 / (Math.max(size.x, size.y, size.z) || 1);
  geo.scale(scale, scale, scale);
  geo.center();
  // 原模型是 Y-up 竖直的（头朝上），转成头朝右、侧面朝观众的展示姿态
  // 鱼身沿 Z 轴延伸（7.98），绕 Y 转 -90° 后头朝右、侧面正对观众
  geo.rotateY(-Math.PI / 2);
  return geo;
}

// ---------- 场景 ----------
const canvas = document.createElement("canvas");
canvas.id = "fish-entry-layer";
Object.assign(canvas.style, {
  position: "fixed",
  inset: "0",
  width: "100%",
  height: "100%",
  zIndex: "9",
  opacity: "0",
  transition: "opacity 600ms ease",
  pointerEvents: "none",
  background: "transparent",
});
document.body.appendChild(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x03171c, 0.055);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 0.2, 7.2);

scene.add(new THREE.HemisphereLight(0x9fe8de, 0x02242c, 1.3));
const key = new THREE.DirectionalLight(0xd8fff7, 2.4);
key.position.set(4, 6, 6);
scene.add(key);
const rim = new THREE.DirectionalLight(0x2f8fa8, 1.6);
rim.position.set(-5, -3, -4);
scene.add(rim);

let mesh = null;
let scatter = 0;       // 0 = 完整，1 = 完全散开
let scattering = false;
let visible = false;
let basePositions = null;
let scatterDirs = null;
const clock = new THREE.Clock();

async function init() {
  const res = await fetch(GLB_URL);
  const { json, bin } = parseGLB(await res.arrayBuffer());
  const geo = buildGeometry(json, bin);

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.45,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  mesh = new THREE.Mesh(geo, material);
  scene.add(mesh);

  // 每个顶点的散开方向
  const pos = geo.attributes.position;
  basePositions = new Float32Array(pos.array);
  scatterDirs = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const v = new THREE.Vector3(
      Math.random() * 2 - 1,
      Math.random() * 2 - 1,
      Math.random() * 2 - 1,
    ).normalize().multiplyScalar(2.5 + Math.random() * 6);
    scatterDirs[i * 3] = v.x;
    scatterDirs[i * 3 + 1] = v.y;
    scatterDirs[i * 3 + 2] = v.z;
  }
}

// ---------- 显示时机 ----------
// igloo 用的是虚拟滚动：body 高度恒等于视口高度，window.scrollY 永远是 0，
// 所以只能自己累计滚轮量来判断“用户已经滚到底”。
const WHEEL_TO_REVEAL = 26000;
let wheelAccum = 0;

function applyVisibility(show) {
  if (show === visible) return;
  visible = show;
  canvas.style.opacity = show ? "1" : "0";
  canvas.style.pointerEvents = show ? "auto" : "none";
}

function onWheel(e) {
  // 向下滚累加，向上滚回退
  wheelAccum = Math.max(0, wheelAccum + e.deltaY);
  applyVisibility(wheelAccum >= WHEEL_TO_REVEAL);
}

// capture 阶段监听：igloo 内部可能对 wheel 调 stopPropagation
window.addEventListener("wheel", onWheel, { passive: true, capture: true });

// 调试入口：控制台可 __fishShow(true) 强制显示，__fishProgress() 看累计量
window.__fishShow = applyVisibility;
window.__fishProgress = () => wheelAccum;

// ---------- 点击散开 → 进登录 ----------
canvas.addEventListener("pointerdown", () => {
  if (!visible || scattering || !mesh) return;
  scattering = true;
});

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (mesh) {
    // 静止时轻微摆动
    if (!scattering) {
      mesh.rotation.y = Math.sin(t * 0.5) * 0.22;
      mesh.rotation.x = Math.sin(t * 0.7) * 0.06;
    }

    if (scattering && scatter < 1) {
      scatter = Math.min(1, scatter + dt * 1.6);
      const pos = mesh.geometry.attributes.position;
      const ease = scatter * scatter;
      for (let i = 0; i < pos.count; i += 1) {
        pos.array[i * 3] = basePositions[i * 3] + scatterDirs[i * 3] * ease;
        pos.array[i * 3 + 1] = basePositions[i * 3 + 1] + scatterDirs[i * 3 + 1] * ease;
        pos.array[i * 3 + 2] = basePositions[i * 3 + 2] + scatterDirs[i * 3 + 2] * ease;
      }
      pos.needsUpdate = true;
      if (scatter >= 1) {
        // 这个页面是被 iframe 嵌在项目首页里的，跳转必须让顶层窗口走
        const nav = window.top && window.top !== window ? window.top : window;
        nav.location.href = ENTER_URL;
      }
    }
  }

  renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

init().then(() => {
  applyVisibility(false);
  animate();
}).catch((err) => {
  console.warn("[fish-entry] 加载失败:", err);
});
