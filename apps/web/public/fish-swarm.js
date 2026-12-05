/**
 * 首页点击鱼三下后的转场：一大群低模 3D 鱼从场景里向右上角飞过，然后跳登录。
 *
 * 由 App3D-fish40.js 的三击逻辑 dispatch `fish-swarm` 触发（不再直接 location.href）。
 * 仅在首页（非 ?bg=1 背景模式）加载。
 */
import * as THREE from "/assets/lib/three.module.js";

const params = new URLSearchParams(location.search);
if (!params.has("bg")) {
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
    transition: "opacity 180ms ease",
    background: "transparent",
  });
  document.body.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x041018, 0.05);
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 80);
  camera.position.set(0, 0, 6.2);

  scene.add(new THREE.HemisphereLight(0xa8f0ff, 0x04131c, 1.4));
  const key = new THREE.DirectionalLight(0xd8fbff, 2.4);
  key.position.set(4, 5, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x3fb6d8, 1.5);
  rim.position.set(-5, -2, -4);
  scene.add(rim);

  /** 合并两个 BufferGeometry（只处理 position/normal/index，够用）。 */
  function mergeGeometries(geometries) {
    let positionCount = 0;
    let indexCount = 0;
    for (const geo of geometries) {
      positionCount += geo.attributes.position.count;
      indexCount += geo.index ? geo.index.count : geo.attributes.position.count;
    }
    const positions = new Float32Array(positionCount * 3);
    const normals = new Float32Array(positionCount * 3);
    const indices = new Uint32Array(indexCount);
    let vertexOffset = 0;
    let indexOffset = 0;
    for (const geo of geometries) {
      const pos = geo.attributes.position;
      const nor = geo.attributes.normal;
      positions.set(pos.array, vertexOffset * 3);
      if (nor) normals.set(nor.array, vertexOffset * 3);
      if (geo.index) {
        for (let i = 0; i < geo.index.count; i += 1) indices[indexOffset + i] = geo.index.array[i] + vertexOffset;
        indexOffset += geo.index.count;
      } else {
        for (let i = 0; i < pos.count; i += 1) indices[indexOffset + i] = vertexOffset + i;
        indexOffset += pos.count;
      }
      vertexOffset += pos.count;
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    merged.setIndex(new THREE.BufferAttribute(indices, 1));
    return merged;
  }

  function makeFishGeometry() {
    const body = new THREE.SphereGeometry(0.26, 10, 7);
    body.scale(2.1, 0.78, 0.62);
    body.translate(0.12, 0, 0);
    const tail = new THREE.ConeGeometry(0.16, 0.34, 5);
    tail.rotateZ(Math.PI / 2);
    tail.translate(-0.62, 0, 0);
    return mergeGeometries([body, tail]);
  }

  const COUNT = 72;
  const geometry = makeFishGeometry();
  const material = new THREE.MeshStandardMaterial({
    color: 0x62d7ea,
    emissive: new THREE.Color(0x0c4050),
    emissiveIntensity: 0.8,
    roughness: 0.42,
    metalness: 0.25,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, COUNT);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const dummy = new THREE.Object3D();
  const FISH_COLORS = [0x7dd3fc, 0x5eead4, 0x38bdf8, 0x34d399, 0xbae6fd];
  if (!mesh.instanceColor) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 3), 3);
  const color = new THREE.Color();
  for (let i = 0; i < COUNT; i += 1) {
    color.set(FISH_COLORS[i % FISH_COLORS.length]);
    mesh.setColorAt(i, color);
  }

  const fish = [];
  let startedAt = 0;
  let running = false;
  let done = false;

  function spawn() {
    for (let i = 0; i < COUNT; i += 1) {
      const sx = (Math.random() - 0.5) * 5.6;
      const sy = -0.6 - Math.random() * 2.2;
      const sz = (Math.random() - 0.5) * 3.6;
      fish[i] = {
        sx,
        sy,
        sz,
        tx: 3.0 + Math.random() * 2.2,
        ty: 2.2 + Math.random() * 1.8,
        tz: sz * 0.3,
        delay: Math.random() * 0.35,
        speed: 0.75 + Math.random() * 0.6,
        scale: 0.5 + Math.random() * 0.85,
        rotate: Math.random() * Math.PI * 2,
      };
    }
  }

  function start(detail) {
    if (running) return;
    running = true;
    done = false;
    spawn();
    startedAt = performance.now();
    canvas.style.opacity = "1";
    const url = detail && detail.url ? detail.url : "/login";
    window.setTimeout(() => {
      if (done) return;
      done = true;
      const nav = window.top && window.top !== window ? window.top : window;
      nav.location.href = url;
    }, 1450);
  }

  function easeOutCubic(x) {
    return 1 - Math.pow(1 - x, 3);
  }

  function animate() {
    requestAnimationFrame(animate);
    const now = performance.now();
    const elapsed = running ? (now - startedAt) / 1000 : 0;
    // 未触发时 fish 数组为空，跳过实例更新，避免初始帧读取 undefined。
    if (!running && fish.length === 0) {
      renderer.render(scene, camera);
      return;
    }
    for (let i = 0; i < COUNT; i += 1) {
      const f = fish[i];
      const local = Math.min(1, Math.max(0, (elapsed - f.delay) * f.speed * 1.4));
      const p = easeOutCubic(local);
      const x = f.sx + (f.tx - f.sx) * p;
      const y = f.sy + (f.ty - f.sy) * p + Math.sin(p * Math.PI * 2 + f.rotate) * 0.18 * (1 - p);
      const z = f.sz + (f.tz - f.sz) * p;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.PI * 0.15, Math.atan2(f.ty - f.sy, f.tx - f.sx) * 0.55);
      dummy.rotation.y += f.rotate * 0.15;
      const scale = f.scale * (0.6 + p * 0.9);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    const fade = running ? Math.min(1, Math.max(0, 1 - (elapsed - 0.9) / 0.7)) : 1;
    material.opacity = fade;
    material.transparent = fade < 1;
    renderer.render(scene, camera);
    if (running && elapsed > 1.6) {
      running = false;
      canvas.style.opacity = "0";
      material.opacity = 1;
      material.transparent = false;
    }
  }

  window.addEventListener("fish-swarm", (event) => start(event.detail));
  window.__fishSwarm = start;
  window.addEventListener("resize", () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });
  animate();
}
