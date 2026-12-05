/**
 * 首页两块可点击介绍石头的引导层：
 *
 * - 箭头保持 3D 网格，但改成灰白卡通色（去掉原来的深绿/青色）；
 * - 从 lusion.co 的贴纸素材里裁出眼睛、钻石、糖果、骷髅等卡通图案，
 *   围绕石头缓慢换位/漂浮，始终留出安全间距，不碰石头；
 * - 箭头末端始终指向石头，CLICK HERE 标签跟着石头/箭头动态移动；
 * - 所有位置都根据 cube 每一帧的世界坐标 + 相机投影实时计算，不是写死坐标；
 * - ?bg=1 背景模式不加载本脚本。
 */
import * as THREE from "/assets/lib/three.module.js";

const params = new URLSearchParams(location.search);
if (!params.has("bg")) {
  // lusion.co 的贴纸 atlas 已下载并裁成独立 PNG；
  // 来源与裁剪说明见 public/assets/hints/README.md。
  const STICKER_DEFS = [
    { key: "eye", url: "/assets/hints/lusion-eye.png", aspect: 282 / 213 },
    { key: "diamond", url: "/assets/hints/lusion-diamond.png", aspect: 249 / 181 },
    { key: "candy", url: "/assets/hints/lusion-candy.png", aspect: 382 / 165 },
    { key: "skull", url: "/assets/hints/lusion-skull.png", aspect: 469 / 233 },
  ];

  const style = document.createElement("style");
  style.textContent = `
    .fish-hint-label {
      position: fixed;
      z-index: 11;
      pointer-events: none;
      transform: translate(-50%, -50%);
      padding: 8px 18px;
      border-radius: 999px;
      border: 2px solid rgba(57, 70, 83, .72);
      background: rgba(249, 252, 255, .94);
      color: #334251;
      font-family: "Trebuchet MS", "Segoe UI", sans-serif;
      font-size: 17px;
      font-weight: 800;
      letter-spacing: .09em;
      text-transform: uppercase;
      white-space: nowrap;
      text-shadow: 0 1px 0 rgba(255, 255, 255, .9);
      box-shadow: 0 7px 0 rgba(57, 70, 83, .16), 0 10px 24px rgba(36, 52, 68, .18);
      opacity: 0;
      transition: opacity 220ms ease;
    }
    .fish-hint-label.is-visible { opacity: 1; }
    @media (max-width: 720px) {
      .fish-hint-label { font-size: 13px; padding: 7px 12px; }
    }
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
  scene.add(new THREE.HemisphereLight(0xf2f7fb, 0x27313a, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(300, -260, 500);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xcddae6, 1.2);
  rim.position.set(-400, 220, 300);
  scene.add(rim);

  /** 卡通箭头：圆角胶囊杆 + 厚三角头 + 深色描边，整体灰白（无绿色）。 */
  function createArrow() {
    const group = new THREE.Group();
    // 纯色平涂 + 深色描边，更接近卡通贴纸箭头；不用绿色/青色。
    const material = new THREE.MeshBasicMaterial({ color: 0xe9f0f6 });
    const outline = new THREE.LineBasicMaterial({
      color: 0x455463,
      transparent: true,
      opacity: 0.92,
    });

    const shaftGeometry = new THREE.CapsuleGeometry(13, 82, 6, 12);
    shaftGeometry.rotateZ(-Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeometry, material);
    shaft.position.set(-16, 0, 0);
    group.add(shaft);

    const headGeometry = new THREE.ConeGeometry(29, 48, 4);
    headGeometry.rotateZ(-Math.PI / 2);
    const head = new THREE.Mesh(headGeometry, material);
    head.position.set(96, 0, 0);
    group.add(head);

    const shaftOutline = new THREE.LineSegments(new THREE.EdgesGeometry(shaftGeometry), outline);
    shaftOutline.position.copy(shaft.position);
    group.add(shaftOutline);
    const headOutline = new THREE.LineSegments(new THREE.EdgesGeometry(headGeometry), outline);
    headOutline.position.copy(head.position);
    group.add(headOutline);

    // 局部顶点 x=120 是箭头尖端；旋转/定位时以它为准。
    group.userData.tipLocalX = 120;
    group.userData.length = 240;
    return group;
  }

  const clusters = [0, 1].map((index) => {
    const arrow = createArrow();
    arrow.visible = false;
    scene.add(arrow);

    const label = document.createElement("div");
    label.className = "fish-hint-label";
    label.textContent = "Click Here";
    label.dataset.cube = String(index);
    document.body.appendChild(label);

    return {
      index,
      arrow,
      label,
      sprites: [],
      phase: index * 2.3 + 0.7,
      visibleRatio: 0,
      angles: [],
    };
  });

  // 每个石头用自己的 sprite/material，方便独立换角度、旋转和浮动。
  const textureLoader = new THREE.TextureLoader();
  const stickerTextures = new Map();
  let loadedStickerCount = 0;
  function buildSpritesForTexture(def, texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    stickerTextures.set(def.key, texture);
    loadedStickerCount += 1;
    for (const cluster of clusters) {
      for (let slot = 0; slot < STICKER_DEFS.length; slot += 1) {
        const stickerDef = STICKER_DEFS[slot];
        const map = stickerTextures.get(stickerDef.key);
        if (!map) continue;
        if (cluster.sprites.some((item) => item.key === stickerDef.key)) continue;
        const material = new THREE.MeshBasicMaterial({
          map,
          transparent: true,
          opacity: 0.94,
          depthTest: false,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
        // 用平面而不是 Sprite：屏幕空间正交相机下贴纸缩放/朝向更可控。
        const sprite = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
        sprite.position.z = -2;
        sprite.visible = false;
        scene.add(sprite);
        cluster.sprites.push({
          key: stickerDef.key,
          sprite,
          aspect: stickerDef.aspect,
          slot,
        });
      }
    }
  }
  for (const def of STICKER_DEFS) {
    textureLoader.load(
      def.url,
      (texture) => buildSpritesForTexture(def, texture),
      undefined,
      () => {
        console.warn("[fish-hints] 贴纸加载失败：", def.url);
      },
    );
  }

  const vec = new THREE.Vector3();
  const proj = new THREE.Matrix4();
  const viewProj = new THREE.Matrix4();
  const cubeCorners = Array.from({ length: 8 }, () => new THREE.Vector3());

  function projectWorldPosition(world, cameraRef) {
    vec.copy(world);
    vec.applyMatrix4(viewProj);
    if (vec.z < -1.05 || vec.z > 1.05) return null;
    return {
      x: (vec.x * 0.5 + 0.5) * innerWidth,
      y: (-vec.y * 0.5 + 0.5) * innerHeight,
    };
  }

  /** 返回石头中心的屏幕坐标和投影半径；半径用于判断箭头/贴纸的安全间距。 */
  function projectCubeMetrics(cube, cameraRef) {
    if (!cube || !cube.mesh || !cameraRef) return null;
    cube.mesh.updateWorldMatrix(true, false);
    const geometry = cube.mesh.geometry;
    if (!geometry) return null;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box) return null;

    viewProj.multiplyMatrices(cameraRef.projectionMatrix, cameraRef.matrixWorldInverse);
    const centerWorld = new THREE.Vector3().setFromMatrixPosition(cube.mesh.matrixWorld);
    const center = projectWorldPosition(centerWorld, cameraRef);
    if (!center) return null;

    let minX = center.x, maxX = center.x, minY = center.y, maxY = center.y;
    let i = 0;
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          cubeCorners[i].set(x, y, z).applyMatrix4(cube.mesh.matrixWorld);
          const point = projectWorldPosition(cubeCorners[i], cameraRef);
          i += 1;
          if (!point) return null;
          minX = Math.min(minX, point.x);
          maxX = Math.max(maxX, point.x);
          minY = Math.min(minY, point.y);
          maxY = Math.max(maxY, point.y);
        }
      }
    }
    const width = Math.max(80, maxX - minX);
    const height = Math.max(80, maxY - minY);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    // cube 可能只是短暂不在画面内，直接隐藏整组提示，避免标签被 clamp 到场内。
    if (centerX < -40 || centerX > innerWidth + 40 || centerY < -40 || centerY > innerHeight + 40) {
      return null;
    }
    return {
      x: centerX,
      y: centerY,
      radius: Math.max(width, height) / 2,
      width,
      height,
    };
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /**
   * 在石头周围找一个既在屏幕内、又保持安全间距的贴纸位置：
   * 先试基础角度，放不下就从近到远旋转搜索，避免因为石头靠近屏幕边缘就把贴纸全藏掉。
   */
  function findStickerPosition(metrics, orbit, baseAngle, halfW, halfH, used, avoidRect) {
    const candidates = [];
    for (let step = 0; step <= 18; step += 1) {
      if (step === 0) candidates.push(0);
      else candidates.push(step * 0.17, -step * 0.17);
    }
    for (const offset of candidates) {
      const angle = baseAngle + offset;
      const x = metrics.x + Math.cos(angle) * orbit;
      const y = metrics.y + Math.sin(angle) * orbit;
      if (x - halfW <= 8 || x + halfW >= innerWidth - 8) continue;
      if (y - halfH <= 8 || y + halfH >= innerHeight - 8) continue;
      // 贴纸不要压到箭头/CLICK HERE 区域，保持引导层干净。
      if (
        avoidRect &&
        Math.abs(x - avoidRect.x) < avoidRect.halfW + halfW &&
        Math.abs(y - avoidRect.y) < avoidRect.halfH + halfH
      ) continue;
      let collides = false;
      for (const point of used) {
        if (Math.hypot(point.x - x, point.y - y) < Math.min(halfW, halfH) * 1.5) {
          collides = true;
          break;
        }
      }
      if (!collides) return { x, y, angle };
    }
    return null;
  }

  function layoutCluster(cluster, metrics, time) {
    if (!metrics) {
      cluster.arrow.visible = false;
      cluster.label.classList.remove("is-visible");
      for (const item of cluster.sprites) item.sprite.visible = false;
      return;
    }

    const W = innerWidth;
    const H = innerHeight;
    const radius = metrics.radius;
    // 箭头放在离屏幕边缘更近的一侧，避免覆盖石头本体；尖端离石头留 28px 空隙。
    // 选择留白更多的一侧放箭头，避免压到中间石头或右上角导航。
    const spaceLeft = metrics.x - metrics.radius;
    const spaceRight = W - metrics.x - metrics.radius;
    const side = spaceLeft >= spaceRight ? -1 : 1;
    const scale = clamp(radius / 170, 0.78, 1.35);
    const gap = 24;
    const tipLocal = 120 * scale;
    // cube 的投影 bbox 比可见表面略大，箭头按可见半径的 0.7 倍靠近，尖端停在石头边缘外。
    const arrowAnchor = Math.min(radius * 0.7, Math.min(metrics.width, metrics.height) * 0.3);
    const bob = Math.sin(time * 1.9 + cluster.phase) * 7;

    const arrow = cluster.arrow;
    arrow.visible = true;
    arrow.scale.setScalar(scale);
    arrow.rotation.set(0, 0, side < 0 ? 0 : Math.PI);
    const arrowX =
      side < 0
        ? metrics.x - arrowAnchor - gap - tipLocal
        : metrics.x + arrowAnchor + gap + tipLocal;
    const arrowY = clamp(metrics.y + Math.sin(time * 1.4 + cluster.phase) * 8, 80, H - 80);
    arrow.position.set(arrowX, arrowY, 0);

    // CLICK HERE 一行，跟着箭头外侧移动；始终在屏幕内。
    const labelX = clamp(arrowX + side * 38, 96, W - 96);
    const labelY = clamp(arrowY - 66 + bob * 0.35, 30, H - 30);
    cluster.label.style.left = labelX + "px";
    cluster.label.style.top = labelY + "px";
    cluster.label.classList.add("is-visible");

    // 贴纸围绕石头慢慢换位置：角度有基础分布 + 轻微摆动，半径随石头投影尺寸变化。
    const arrowAngle = side < 0 ? Math.PI : 0;
    const baseAngles = [
      arrowAngle + 0.72,
      arrowAngle + 1.92,
      arrowAngle - 0.72,
      arrowAngle - 1.92,
    ];
    const stickerSize = clamp(64 + radius * 0.04, 64, 84);
    const used = [];
    const arrowRect = { x: arrowX, y: arrowY, halfW: 145 * scale, halfH: 48 * scale };
    for (let index = 0; index < cluster.sprites.length; index += 1) {
      const item = cluster.sprites[index];
      const halfW = stickerSize * 0.55;
      const halfH = stickerSize * item.aspect * 0.55;
      const orbit =
        radius +
        stickerSize * 0.8 +
        22 +
        Math.sin(time * 0.55 + cluster.phase + item.slot * 0.7) * 6;
      const baseAngle =
        baseAngles[item.slot % baseAngles.length] +
        Math.sin(time * 0.32 + cluster.phase + item.slot) * 0.12;
      const position = findStickerPosition(metrics, orbit, baseAngle, halfW, halfH, used, arrowRect);
      const sprite = item.sprite;
      sprite.visible = Boolean(position);
      if (!position) continue;
      used.push(position);
      sprite.position.set(position.x, position.y, 0);
      sprite.scale.set(stickerSize, stickerSize * item.aspect, 1);
      sprite.rotation.z = Math.sin(time * 0.38 + cluster.phase + item.slot * 1.3) * 0.1;
      sprite.material.opacity = 0.92;
    }

    window.__fishHints = window.__fishHints || { cubes: [] };
    window.__fishHints.cubes[cluster.index] = {
      sx: Math.round(metrics.x),
      sy: Math.round(metrics.y),
      radius: Math.round(radius),
      width: Math.round(metrics.width),
      height: Math.round(metrics.height),
      side,
      stickers: cluster.sprites.length,
      loadedStickers: loadedStickerCount,
      stickerPositions: cluster.sprites.map((item) => ({
        key: item.key,
        visible: item.sprite.visible,
        x: Math.round(item.sprite.position.x),
        y: Math.round(item.sprite.position.y),
        opacity: Number(item.sprite.material.opacity.toFixed(2)),
        scale: [Math.round(item.sprite.scale.x), Math.round(item.sprite.scale.y)],
      })),
    };
    window.__fishHints.visible = true;
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const time = now / 1000;
    const cubeScene = window.__fishCubeScene;
    const cameraRef = cubeScene && cubeScene.camera;
    const sceneVisible = !!(cubeScene && cameraRef && cubeScene.isSceneVisible);

    for (let index = 0; index < 2; index += 1) {
      const cluster = clusters[index];
      const cube = cubeScene && cubeScene.cubes ? cubeScene.cubes[index] : null;
      const metrics = sceneVisible && cube ? projectCubeMetrics(cube, cameraRef) : null;
      layoutCluster(cluster, metrics, time);
    }
    if (!sceneVisible) {
      window.__fishHints = window.__fishHints || { cubes: [] };
      window.__fishHints.visible = false;
    }
    renderer.render(scene, camera);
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
