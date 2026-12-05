/**
 * 首页两块可点击介绍石头的 3D 引导箭头 + CLICK HERE 标签。
 *
 * - App3D-fish40.js 里 patch 出 `window.__fishCubeScene`（两块 cube 所在的子场景）；
 * - 这里每帧读取两个 cube 的世界坐标，用其相机矩阵投影到屏幕，放两个卡通 3D 箭头指向它们；
 * - 箭头本体是 Three.js 网格（shaft + head + 发光描边），不是 DOM/CSS 假 3D；
 * - 背景模式 ?bg=1 不加载本脚本，标签也只在 cube 场景可见时出现。
 */
import * as THREE from "/assets/lib/three.module.js";

const params = new URLSearchParams(location.search);
if (!params.has("bg")) {
  const style = document.createElement("style");
  style.textContent = `
    .fish-hint-label {
      position: fixed;
      z-index: 11;
      pointer-events: none;
      transform: translate(-50%, -50%);
      padding: 9px 16px;
      border-radius: 999px;
      border: 1px solid rgba(125, 231, 255, .6);
      background: rgba(4, 14, 24, .78);
      color: #e9fbff;
      font-family: "IBM Plex Mono", "Segoe UI", monospace;
      font-size: 17px;
      font-weight: 800;
      letter-spacing: .12em;
      text-transform: uppercase;
      text-shadow: 0 0 14px rgba(94, 234, 212, .85), 0 0 3px rgba(0, 0, 0, .8);
      box-shadow: 0 8px 30px rgba(2, 10, 18, .55), 0 0 22px rgba(56, 189, 248, .22);
      opacity: 0;
      transition: opacity 220ms ease;
      white-space: nowrap;
    }
    .fish-hint-label.is-visible { opacity: 1; }
  `;
  (document.head || document.documentElement).appendChild(style);

  const canvas = document.createElement("canvas");
  canvas.id = "fish-hints-layer";
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    zIndex: "11",
    pointerEvents: "none",
    background: "transparent",
  });
  document.body.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, innerWidth, 0, innerHeight, -2000, 2000);
  scene.add(new THREE.HemisphereLight(0xd7f6ff, 0x0a1823, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(400, -300, 500);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x5eead4, 1.6);
  rim.position.set(-400, 200, 300);
  scene.add(rim);

  const darkMaterial = new THREE.MeshStandardMaterial({
    color: 0x162a33,
    roughness: 0.34,
    metalness: 0.55,
    emissive: new THREE.Color(0x0d4a58),
    emissiveIntensity: 0.55,
  });
  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x8be9ff, transparent: true, opacity: 0.9 });

  function addOutline(group, geometry) {
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeMaterial);
    group.add(edges);
  }

  /** 造一个屏幕空间里的卡通箭头：大扁杆 + 三角箭头，指向 +X。 */
  function createArrow() {
    const group = new THREE.Group();
    const shaftGeometry = new THREE.BoxGeometry(112, 20, 16, 1, 1, 1);
    const headGeometry = new THREE.ConeGeometry(30, 54, 4);
    headGeometry.rotateZ(-Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeometry, darkMaterial);
    shaft.position.set(-10, 0, 0);
    const head = new THREE.Mesh(headGeometry, darkMaterial);
    head.position.set(92, 0, 0);
    group.add(shaft, head);
    addOutline(group, shaftGeometry);
    addOutline(group, headGeometry);
    return group;
  }

  const arrows = [createArrow(), createArrow()];
  for (const arrow of arrows) {
    arrow.visible = false;
    scene.add(arrow);
  }

  const labels = [0, 1].map((index) => {
    const label = document.createElement("div");
    label.className = "fish-hint-label";
    label.textContent = "Click Here";
    label.dataset.cube = String(index);
    document.body.appendChild(label);
    return label;
  });

  const vec = new THREE.Vector3();
  const proj = new THREE.Matrix4();
  const viewProj = new THREE.Matrix4();
  const screen = new THREE.Vector2();
  let lastTime = 0;

  function projectCube(cube, cameraRef) {
    if (!cube || !cube.mesh) return null;
    cube.mesh.updateWorldMatrix(true, false);
    vec.setFromMatrixPosition(cube.mesh.matrixWorld);
    proj.multiplyMatrices(cameraRef.projectionMatrix, cameraRef.matrixWorldInverse);
    viewProj.copy(proj);
    vec.applyMatrix4(viewProj);
    if (vec.z < -1 || vec.z > 1) return null;
    screen.set((vec.x * 0.5 + 0.5) * innerWidth, (-vec.y * 0.5 + 0.5) * innerHeight);
    if (screen.x < -80 || screen.x > innerWidth + 80 || screen.y < -80 || screen.y > innerHeight + 80) return null;
    return screen.clone();
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const time = now / 1000;
    const cubeScene = window.__fishCubeScene;
    const cameraRef = cubeScene && cubeScene.camera;
    const visible = !!(cubeScene && cameraRef && cubeScene.isSceneVisible);

    for (let i = 0; i < 2; i += 1) {
      const arrow = arrows[i];
      const label = labels[i];
      const cube = cubeScene && cubeScene.cubes ? cubeScene.cubes[i] : null;
      const position = visible && cube ? projectCube(cube, cameraRef) : null;
      if (!position) {
        arrow.visible = false;
        label.classList.remove("is-visible");
        window.__fishHints = window.__fishHints || { cubes: [] };
        window.__fishHints.cubes[i] = { visible: false };
        window.__fishHints.visible = visible;
        continue;
      }
      const onLeft = position.x < innerWidth * 0.5;
      const side = onLeft ? 1 : -1;
      const offset = 150;
      const bob = Math.sin(time * 2.2 + i * Math.PI) * 8;
      const arrowX = position.x + side * offset;
      const arrowY = position.y + 46 + bob;
      arrow.visible = true;
      arrow.scale.setScalar(1.28);
      arrow.position.set(arrowX, arrowY, 0);
      arrow.rotation.set(0, 0, 0);
      // 箭头在石头左侧 → 朝右指；在右侧 → 朝左指
      if (side > 0) arrow.rotation.z = Math.PI;
      window.__fishHints = window.__fishHints || { cubes: [] };
      window.__fishHints.cubes[i] = { sx: Math.round(position.x), sy: Math.round(position.y), side };
      window.__fishHints.visible = visible;
      // 标签放在箭头上方，避免遮住箭身/箭头
      const labelX = arrowX + side * 26;
      const labelY = arrowY - 64;
      label.style.left = labelX + "px";
      label.style.top = labelY + "px";
      label.classList.add("is-visible");
    }

    renderer.render(scene, camera);
    lastTime = time;
  }

  window.addEventListener("resize", () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.left = 0;
    camera.right = innerWidth;
    camera.top = 0;
    camera.bottom = innerHeight;
    camera.updateProjectionMatrix();
  });

  requestAnimationFrame(animate);
}
