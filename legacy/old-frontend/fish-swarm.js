/**
 * 点击鱼三下后的转场：
 * 把加载页复用过的鱼模型采样成一团灰白颗粒；点击后颗粒从鱼形缓慢散开，
 * 整体向右上角飘走，约 3.1s 后跳登录。不再出现一群实体 3D 鱼模型。
 *
 * 鱼模型来自 /models/fish/fish.glb（与上传/分析等待页背景同一模型）。
 * 仅在首页（非 ?bg=1）加载；由 App3D-fish40.js 的三击逻辑 dispatch `fish-swarm` 触发。
 */
import * as THREE from "/assets/lib/three.module.js";

const params = new URLSearchParams(location.search);
if (!params.has("bg")) {
  const MODEL_URL = "/models/fish/koi.glb";
  const PARTICLE_COUNT = 30000;
  const DURATION_MS = 3400;
  const REVEAL_HOLD_MS = 600;

  const canvas = document.createElement("canvas");
  canvas.id = "fish-swarm-layer";
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    zIndex: "12",
    pointerEvents: "none",
    opacity: "0",
    transition: "opacity 220ms ease",
    background: "radial-gradient(circle at 30% 18%, #e0ebf5 0%, #b3c6d8 40%, #718ba2 100%)",
  });
  document.body.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 80);
  camera.position.set(0, 0, 7.2);

  function createParticleTexture() {
    const size = 64;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.35, "rgba(255,255,255,0.9)");
    gradient.addColorStop(0.75, "rgba(255,255,255,0.25)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  // ---------- 最小 GLB 解析（与 fish-entry / 加载页模型一致的采样方式）----------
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
    if (acc.bufferView === undefined) return new TypedArray(count * numComp);
    const bv = json.bufferViews[acc.bufferView];
    const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const elemSize = TypedArray.BYTES_PER_ELEMENT;
    const packed = numComp * elemSize;
    const stride = bv.byteStride || 0;
    if (!stride || stride === packed) {
      return new TypedArray(bin.buffer, bin.byteOffset + base, count * numComp);
    }
    const out = new TypedArray(count * numComp);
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
    const sceneData = (json.scenes || [{ nodes: [] }])[json.scene ?? 0] || json.scenes?.[0] || { nodes: [] };
    const walk = (idx, parent) => {
      const node = json.nodes[idx];
      const world = parent ? mul(parent, nodeMatrix(node)) : nodeMatrix(node);
      worldOf.set(idx, world);
      (node.children || []).forEach((child) => walk(child, world));
    };
    (sceneData.nodes || []).forEach((root) => walk(root, null));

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
    const normalized = size.clone().divideScalar(longest);
    if (normalized.x > normalized.z * 1.15) geo.rotateY(-Math.PI / 2);
    else if (normalized.y > normalized.z * 1.15) geo.rotateX(Math.PI / 2);
    geo.computeBoundingSphere();
    return geo;
  }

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
      const len = Math.hypot(nx, ny, nz) || 1;
      faceNormals[t * 3] = nx / len;
      faceNormals[t * 3 + 1] = ny / len;
      faceNormals[t * 3 + 2] = nz / len;
      const area = len * 0.5;
      areas[t] = area;
      totalArea += area;
    }
    const cumulative = new Float32Array(triCount);
    let acc = 0;
    for (let t = 0; t < triCount; t += 1) {
      acc += areas[t];
      cumulative[t] = acc / (totalArea || 1);
    }
    const positions = new Float32Array(count * 3);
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
      let u = Math.random(), v = Math.random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      positions[i * 3] = ax + (bx - ax) * u + (cx - ax) * v;
      positions[i * 3 + 1] = ay + (by - ay) * u + (cy - ay) * v;
      positions[i * 3 + 2] = az + (bz - az) * u + (cz - az) * v;
      normals[i * 3] = faceNormals[lo * 3];
      normals[i * 3 + 1] = faceNormals[lo * 3 + 1];
      normals[i * 3 + 2] = faceNormals[lo * 3 + 2];
    }
    return { positions, normals };
  }

  const particleTexture = createParticleTexture();
  const material = new THREE.PointsMaterial({
    color: 0xffffff,
    vertexColors: true,
    size: 0.022,
    map: particleTexture,
    transparent: true,
    opacity: 0,
    alphaTest: 0.02,
    depthWrite: false,
    sizeAttenuation: true,
    fog: false,
  });

  let points = null;
  let basePositions = null;
  let scatterDirs = null;
  let driftSpeeds = null;
  let startedAt = 0;
  let running = false;
  let done = false;
  let modelReady = false;

  function buildFishParticles(geo) {
    const sampled = sampleSurface(geo, PARTICLE_COUNT);
    basePositions = sampled.positions;
    const normals = sampled.normals;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(basePositions), 3));

    const lightDir = new THREE.Vector3(0.35, 0.72, 0.6).normalize();
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    scatterDirs = new Float32Array(PARTICLE_COUNT * 3);
    driftSpeeds = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
      const diffuse = Math.abs(nx * lightDir.x + ny * lightDir.y + nz * lightDir.z);
      // 灰白颗粒；贴图本身是白色，顶点色给明暗和一点随机灰度。
      const shade = 0.16 + diffuse * 0.36 + Math.random() * 0.1;
      // 冷灰蓝：比原来暗很多，在浅雪背景上形成明显对比。
      colors[i * 3] = shade * 0.86;
      colors[i * 3 + 1] = shade * 0.94;
      colors[i * 3 + 2] = Math.min(1, shade * 1.05);
      const len = Math.hypot(basePositions[i * 3], basePositions[i * 3 + 1], basePositions[i * 3 + 2]) || 1;
      const spread = 0.13 + Math.random() * 0.26;
      scatterDirs[i * 3] = (basePositions[i * 3] / len + (Math.random() - 0.5) * 0.55) * spread;
      scatterDirs[i * 3 + 1] = (basePositions[i * 3 + 1] / len + (Math.random() - 0.5) * 0.55) * spread;
      scatterDirs[i * 3 + 2] = (basePositions[i * 3 + 2] / len + (Math.random() - 0.5) * 0.55) * spread;
      driftSpeeds[i] = 0.82 + Math.random() * 0.5;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    points = new THREE.Points(geometry, material);
    points.scale.setScalar(2.8);
    points.position.set(-0.55, -0.2, 0);
    // koi 模型长轴归一化到 Z；相机正对 Z 会看成圆团，转 90° 展示侧面鱼形。
    points.rotation.y = Math.PI / 2;
    points.frustumCulled = false;
    scene.add(points);
    modelReady = true;
  }

  async function loadModel() {
    try {
      const response = await fetch(MODEL_URL);
      if (!response.ok) throw new Error(`model ${response.status}`);
      const { json, bin } = parseGLB(await response.arrayBuffer());
      buildFishParticles(buildGeometry(json, bin));
    } catch (error) {
      console.warn("[fish-swarm] 鱼模型加载失败，转场降级为纯粒子漂移：", error);
      // 模型失败时不画另一条自绘鱼；直接让粒子从屏幕中心散开。
      const geo = new THREE.SphereGeometry(0.22, 18, 12);
      geo.scale(0.7, 0.6, 2.1);
      buildFishParticles(geo);
    }
  }
  void loadModel();

  function start(detail) {
    if (running || done) return;
    running = true;
    startedAt = performance.now();
    // 这个层是完整过渡画面：不透明雪山色背景 + 鱼形粒子。
    // 不透明后不会和展厅本身的体积云混在一起，能看到清晰的颗粒鱼散开。
    canvas.style.opacity = "1";
    const nav = document.getElementById("fish-entry-nav");
    if (nav) nav.style.visibility = "hidden";
    const about = document.getElementById("fish-about");
    if (about) about.style.visibility = "hidden";
    material.opacity = 0.94;
    const url = detail && detail.url ? detail.url : "/login";
    window.setTimeout(() => {
      if (done) return;
      done = true;
      const nav = window.top && window.top !== window ? window.top : window;
      nav.location.href = url;
    }, DURATION_MS);
  }

  window.addEventListener("fish-swarm", (event) => start(event.detail));
  window.__fishSwarm = start;

  function animate(now) {
    requestAnimationFrame(animate);
    if (!points || !running) {
      renderer.render(scene, camera);
      return;
    }
    const elapsed = Math.max(0, (now - startedAt - REVEAL_HOLD_MS) / 1000);
    const scatter = Math.min(1, elapsed / 0.7);
    const scatterEase = scatter * scatter * (3 - 2 * scatter);
    const drift = Math.max(0, elapsed - 0.05);
    const positions = points.geometry.attributes.position.array;
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const p = i * 3;
      const speed = driftSpeeds[i];
      // 所有粒子同一主方向：右上；x 比 y 快一点，形成缓慢的斜向流。
      // 明显的右上漂移：水平更快，并带一点加速，避免只看成原地变淡。
      positions[p] = basePositions[p] + scatterDirs[p] * scatterEase + speed * drift * 2.0 + drift * drift * 0.22;
      positions[p + 1] = basePositions[p + 1] + scatterDirs[p + 1] * scatterEase + speed * drift * 1.15 + drift * drift * 0.2;
      positions[p + 2] = basePositions[p + 2] + scatterDirs[p + 2] * scatterEase + speed * drift * 0.2;
    }
    points.geometry.attributes.position.needsUpdate = true;
    // 先保持鱼形，再缓慢淡出；速度比原来慢，给用户看到“颗粒飘走”的过程。
    const fade = Math.min(1, Math.max(0, (elapsed - 2.35) / 1.0));
    material.opacity = 0.96 * (1 - fade);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);

  window.addEventListener("resize", () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });
}
