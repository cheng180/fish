/**
 * 最后一屏的鱼群：独立 3D 粒子层（不碰 igloo 的压缩代码，也不走 Draco）。
 *
 * 设计目标（2026-12-05 改版）：
 * - 复用分析等待页/上传页背景的鱼模型（public/models/fish/*.glb），而不是原来的实色低模鱼；
 * - 把鱼表面采样成颗粒点云，颜色走雪山冷灰白，和展厅体积雕塑的颗粒质感一致；
 * - 只保留 6 条鱼，从画面左侧/下方沿曲线游向右上角「进入系统」按钮；
 * - 保留原有交互：滚动到底部淡入，点击鱼群散开后进入登录页。
 */
import * as THREE from "/assets/lib/three.module.js";

const GLB_URLS = [
  // 复用分析等待页背景的主鱼模型；全组统一用同一种鱼，体型/姿态更干净。
  "/models/fish/fish.glb",
];
const ENTER_URL = "/login";
const FISH_COUNT = 6;
const POINTS_PER_FISH = 32000;

// ---------- 最小 GLB 解析（只取 POSITION + indices） ----------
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
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 0.15, 7.2);

const particleTexture = createParticleTexture();
const FISH_TINTS = [0xa9b8c6, 0xbcc9d5, 0xcfd8e1, 0x9fafbf, 0xc2ced9, 0xb1bfcb];
const fishStates = [];

let scattering = false;
let scatter = 0;
let visible = false;
let clock = new THREE.Clock();
let layoutRevision = 0;

function ctaWorldPoint() {
  let px = innerWidth * 0.9;
  let py = 64;
  const el = document.querySelector("#fish-entry-nav a.primary");
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0) {
      px = rect.left + rect.width / 2;
      py = rect.top + rect.height / 2;
    }
  }
  const ndcX = (px / innerWidth) * 2 - 1;
  const ndcY = -(py / innerHeight) * 2 + 1;
  const viewHeight = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
  const viewWidth = viewHeight * camera.aspect;
  return new THREE.Vector3((ndcX * viewWidth) / 2, (ndcY * viewHeight) / 2, 0.2);
}

function randomStart(lane = 0) {
  const viewHeight = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
  const viewWidth = viewHeight * camera.aspect;
  return new THREE.Vector3(
    -viewWidth * (0.25 + Math.random() * 0.2) + lane * 0.16,
    -viewHeight * (0.08 + Math.random() * 0.24) + lane * 0.14,
    -1.5 + Math.random() * 1.4,
  );
}

function resetFishPath(state, withRandomPhase) {
  state.start = randomStart(state.lane ?? 0);
  const target = ctaWorldPoint();
  // 停在按钮左下方一点，避免直接盖住按钮文字。
  state.end = target.add(new THREE.Vector3(-0.9 + (state.lane ?? 0) * 0.32, -0.75 + (state.lane ?? 0) * 0.18, -0.7));
  if (withRandomPhase) state.phase = Math.random();
}

async function init() {
  const loaded = await Promise.allSettled(
    GLB_URLS.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`GLB ${response.status}: ${url}`);
      const { json, bin } = parseGLB(await response.arrayBuffer());
      return buildGeometry(json, bin);
    }),
  );
  const geometries = loaded
    .filter((item) => item.status === "fulfilled")
    .map((item) => item.value);

  // 全失败时用程序化鱼形兜底，至少保证视觉不空白。
  if (geometries.length === 0) {
    const body = new THREE.SphereGeometry(0.22, 18, 12);
    body.scale(0.7, 0.6, 2.1);
    const tail = new THREE.ConeGeometry(0.16, 0.42, 4);
    tail.rotateX(Math.PI / 2);
    tail.translate(0, 0, 0.62);
    geometries.push(body, tail);
  }

  const modelPoints = geometries.map((geo) => sampleSurface(geo, POINTS_PER_FISH));

  // 固定方向光：按采样面法线做明暗，颗粒鱼才有类似展品的体积感。
  const lightDir = new THREE.Vector3(0.35, 0.72, 0.6).normalize();
  for (let i = 0; i < FISH_COUNT; i += 1) {
    const sampled = modelPoints[i % modelPoints.length];
    const base = new Float32Array(sampled.positions);
    const normals = sampled.normals;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(base, 3));

    const tint = new THREE.Color(FISH_TINTS[i % FISH_TINTS.length]);
    const colors = new Float32Array(base.length);
    for (let c = 0; c < base.length; c += 3) {
      const nx = normals[c], ny = normals[c + 1], nz = normals[c + 2];
      const diffuse = Math.abs(nx * lightDir.x + ny * lightDir.y + nz * lightDir.z);
      const shade = 0.54 + diffuse * 0.5 + (Math.random() - 0.5) * 0.12;
      colors[c] = Math.min(1, tint.r * shade);
      colors[c + 1] = Math.min(1, tint.g * shade);
      colors[c + 2] = Math.min(1, tint.b * shade);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    // 每个点从鱼中心向外散开的方向（点击时使用）。
    const scatterDirs = new Float32Array(base.length);
    for (let p = 0; p < base.length; p += 3) {
      const x = base[p], y = base[p + 1], z = base[p + 2];
      const len = Math.hypot(x, y, z) || 1;
      const spread = 1.5 + Math.random() * 3.2;
      scatterDirs[p] = (x / len + (Math.random() - 0.5) * 0.6) * spread;
      scatterDirs[p + 1] = (y / len + (Math.random() - 0.5) * 0.6) * spread;
      scatterDirs[p + 2] = (z / len + (Math.random() - 0.5) * 0.6) * spread;
    }

    const material = new THREE.PointsMaterial({
      color: 0xffffff,
      vertexColors: true,
      size: 0.0095 + (i % 3) * 0.0013,
      map: particleTexture,
      transparent: true,
      opacity: 0.9,
      alphaTest: 0.02,
      depthWrite: false,
      sizeAttenuation: true,
      fog: false,
    });
    const pointCloud = new THREE.Points(geometry, material);
    const group = new THREE.Group();
    group.add(pointCloud);
    group.scale.setScalar(1.32 + (i % 3) * 0.18);
    scene.add(group);

    const state = {
      group,
      geometry,
      material,
      base,
      scatterDirs,
      start: new THREE.Vector3(),
      end: new THREE.Vector3(),
      phase: i / FISH_COUNT,
      speed: 0.085 + (i % 4) * 0.01,
      swayPhase: i * 1.7,
      lane: i - (FISH_COUNT - 1) / 2,
      modelSlot: i % modelPoints.length,
    };
    resetFishPath(state, false);
    fishStates.push(state);
  }

  animate();
}

// ---------- 显示时机（虚拟滚动：监听 wheel 累计量） ----------
const WHEEL_TO_REVEAL = 26000;
let wheelAccum = 0;

function applyVisibility(show) {
  if (show === visible) return;
  visible = show;
  canvas.style.opacity = show ? "1" : "0";
  canvas.style.pointerEvents = show ? "auto" : "none";
}

function onWheel(event) {
  wheelAccum = Math.max(0, wheelAccum + event.deltaY);
  applyVisibility(wheelAccum >= WHEEL_TO_REVEAL);
}

window.addEventListener("wheel", onWheel, { passive: true, capture: true });
window.__fishShow = applyVisibility;
window.__fishProgress = () => wheelAccum;

// ---------- 点击：颗粒鱼群散开 → 登录 ----------
canvas.addEventListener("pointerdown", () => {
  if (!visible || scattering || fishStates.length === 0) return;
  scattering = true;
});

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  if (fishStates.length > 0) {
    for (const fish of fishStates) {
      if (scattering) {
        if (scatter < 1) {
          scatter = Math.min(1, scatter + dt * 1.25);
          const ease = scatter * scatter;
          const positions = fish.geometry.attributes.position;
          for (let p = 0; p < fish.base.length; p += 3) {
            positions.array[p] = fish.base[p] + fish.scatterDirs[p] * ease;
            positions.array[p + 1] = fish.base[p + 1] + fish.scatterDirs[p + 1] * ease;
            positions.array[p + 2] = fish.base[p + 2] + fish.scatterDirs[p + 2] * ease;
          }
          positions.needsUpdate = true;
          fish.material.opacity = 0.95 * (1 - scatter);
        }
        continue;
      }

      const u = (elapsed * fish.speed + fish.phase) % 1;
      const eased = u * u * (3 - 2 * u);
      const pos = fish.start.clone().lerp(fish.end, eased);
      const sway = Math.sin(elapsed * 0.7 + fish.swayPhase) * 0.22;
      const lateral = new THREE.Vector3(-(fish.end.y - fish.start.y), fish.end.x - fish.start.x, 0).normalize();
      pos.addScaledVector(lateral, sway);
      pos.y += Math.sin(elapsed * 1.1 + fish.swayPhase) * 0.05;
      fish.group.position.copy(pos);

      const aheadU = Math.min(1, u + 0.01);
      const aheadEased = aheadU * aheadU * (3 - 2 * aheadU);
      const ahead = fish.start.clone().lerp(fish.end, aheadEased);
      ahead.addScaledVector(lateral, Math.sin(elapsed * 0.7 + fish.swayPhase + 0.02) * 0.22);
      fish.group.lookAt(ahead);
      fish.group.rotateZ(Math.sin(elapsed * 1.2 + fish.swayPhase) * 0.06);

      const fadeIn = Math.min(1, u / 0.06);
      const fadeOut = Math.min(1, (1 - u) / 0.06);
      // 路径两端只做轻微淡入淡出，中段保持和展品相近的灰度密度。
      fish.material.opacity = 0.95 * (0.82 + 0.18 * Math.min(fadeIn, fadeOut));
    }

    if (scattering && scatter >= 1) {
      const nav = window.top && window.top !== window ? window.top : window;
      nav.location.href = ENTER_URL;
    }
  }

  renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  layoutRevision += 1;
  // 按钮位置/视口变化时重新计算路径，避免鱼游向旧坐标。
  for (const fish of fishStates) resetFishPath(fish, false);
});

init().then(() => {
  applyVisibility(false);
}).catch((error) => {
  console.warn("[fish-entry] 加载失败:", error);
});
