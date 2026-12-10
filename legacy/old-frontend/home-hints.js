/**
 * 首页两块可点击介绍石头的引导层：
 *
 * - 箭头使用从 Openclipart 下载的 Comic Arrow 素材（CC0），重新着色为灰白，不是本项目自绘；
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
  // 两块石头各自只取一种“糖”：第一块钻石糖，第二块棒棒糖。
  const STICKER_SETS = [
    new Set(["eye", "diamond", "skull"]),
    new Set(["eye", "candy", "skull"]),
  ];

  const style = document.createElement("style");
  style.textContent = `
    @font-face {
      font-family: "Luckiest Guy";
      src: url("/assets/fonts/luckiest-guy-latin-400-normal.woff2") format("woff2");
      font-weight: 400;
      font-style: normal;
      font-display: swap;
    }
    .fish-hint-label {
      position: fixed;
      z-index: 11;
      pointer-events: none;
      transform: translate(-50%, -50%);
      padding: 10px 24px 8px;
      border-radius: 18px;
      border: 3px solid rgba(57, 70, 83, .82);
      background: rgba(249, 252, 255, .96);
      color: #2f3d4b;
      font-family: "Luckiest Guy", "Trebuchet MS", sans-serif;
      font-size: clamp(22px, 2.2vw, 31px);
      font-weight: 400;
      line-height: 1;
      letter-spacing: .055em;
      text-transform: uppercase;
      white-space: nowrap;
      text-shadow: 0 1px 0 rgba(255, 255, 255, .9);
      box-shadow: 0 7px 0 rgba(57, 70, 83, .17), 0 12px 28px rgba(36, 52, 68, .2);
      opacity: 0;
      transition: opacity 220ms ease;
    }
    .fish-hint-label.is-visible { opacity: 1; }
    @media (max-width: 720px) {
      .fish-hint-label { font-size: 14px; padding: 7px 14px 6px; border-width: 2px; }
    }
    /* 进入石头内部（/portfolio/*）后，顶部进入系统按钮会盖住 WebGL 绘制的 close；
       先隐藏整组 HTML 导航，close 就能完整露出。 */
    html.fish-project-open #fish-entry-nav { display: none !important; }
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

  // 箭头资源来自 Openclipart「Arrow set (Comic)」的单个右向箭头（CC0），
  // 已下载并重新着色为灰白；不是本项目自绘。来源见 assets/hints/README.md。
  // PNG 的宽高比约 864:600，箭头尖端位于图片右侧约 95% 处。
  const ARROW_URL = "/assets/hints/comic-arrow-grey.png";
  const ARROW_ASPECT = 600 / 864;
  const ARROW_TIP_FROM_CENTER = 0.45;
  let arrowTextureReady = false;
  const arrowTexture = new THREE.TextureLoader().load(
    ARROW_URL,
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      arrowTextureReady = true;
    },
    undefined,
    () => {
      console.warn("[fish-hints] 卡通箭头加载失败：", ARROW_URL);
    },
  );

  /** 用下载的卡通箭头贴图做屏幕空间 Plane；箭头默认指向 +X。 */
  function createArrowPlane() {
    const material = new THREE.MeshBasicMaterial({
      map: arrowTexture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const arrow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    arrow.visible = false;
    arrow.position.z = -2;
    return arrow;
  }

  const clusters = [0, 1].map((index) => {
    const arrow = createArrowPlane();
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
        const allowed = STICKER_SETS[cluster.index];
        if (allowed && !allowed.has(stickerDef.key)) continue;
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
  function findStickerPosition(metrics, orbit, baseAngle, halfW, halfH, used, avoidRects) {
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
      // 贴纸不要压到箭头 / CLICK HERE 区域，保持引导层干净。
      let blockedByOverlay = false;
      for (const avoidRect of avoidRects ?? []) {
        if (
          Math.abs(x - avoidRect.x) < avoidRect.halfW + halfW &&
          Math.abs(y - avoidRect.y) < avoidRect.halfH + halfH
        ) {
          blockedByOverlay = true;
          break;
        }
      }
      if (blockedByOverlay) continue;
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
    const gap = 24;
    // cube 的投影 bbox 比可见表面略大，箭头按可见半径的 0.7 倍靠近，尖端停在石头边缘外。
    const arrowAnchor = Math.min(radius * 0.7, Math.min(metrics.width, metrics.height) * 0.3);
    const arrowWidth = clamp(radius * 1.05, 180, 340);
    const arrowHeight = arrowWidth * ARROW_ASPECT;
    const tipOffset = arrowWidth * ARROW_TIP_FROM_CENTER;
    const bob = Math.sin(time * 1.9 + cluster.phase) * 7;
    const arrowY = clamp(metrics.y + Math.sin(time * 1.4 + cluster.phase) * 8, 80, H - 80);
    const tipX = side < 0 ? metrics.x - arrowAnchor - gap : metrics.x + arrowAnchor + gap;
    const arrowX = side < 0 ? tipX - tipOffset : tipX + tipOffset;

    const arrow = cluster.arrow;
    arrow.visible = arrowTextureReady;
    arrow.scale.set(arrowWidth, arrowHeight, 1);
    // 下载的贴图默认指向 +X；右侧箭头整体旋转 180°，让尖端仍指向石头。
    arrow.rotation.z = side < 0 ? 0 : Math.PI;
    arrow.position.set(arrowX, arrowY, -2);

    // CLICK HERE 一行，跟着箭头外侧移动；始终在屏幕内。
    const labelX = clamp(arrowX + side * arrowWidth * 0.34, 150, W - 150);
    const labelY = clamp(arrowY - arrowHeight * 0.58 - 14, 36, H - 36);
    cluster.label.style.left = labelX + "px";
    cluster.label.style.top = labelY + "px";
    cluster.label.classList.add("is-visible");

    // 贴纸围绕石头慢慢换位置：角度有基础分布 + 轻微摆动，半径随石头投影尺寸变化。
    const arrowAngle = side < 0 ? Math.PI : 0;
    const stickerCount = Math.max(1, cluster.sprites.length);
    const baseAngles = Array.from(
      { length: stickerCount },
      (_, slot) => arrowAngle + (slot - (stickerCount - 1) / 2) * (Math.PI * 1.15),
    );
    const stickerSize = clamp(64 + radius * 0.04, 64, 84);
    const used = [];
    const arrowRect = { x: arrowX, y: arrowY, halfW: arrowWidth * 0.5, halfH: arrowHeight * 0.5 };
    const labelRect = { x: labelX, y: labelY, halfW: 170, halfH: 38 };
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
        baseAngles[index % baseAngles.length] +
        Math.sin(time * 0.32 + cluster.phase + item.slot) * 0.12;
      const position = findStickerPosition(metrics, orbit, baseAngle, halfW, halfH, used, [arrowRect, labelRect]);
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

  // 点击石头后：只关闭被点的那块石头的 CLICK HERE/箭头/贴纸；
  // 另一块石头的引导继续保留。进入项目页时全部暂时隐藏，返回后按石头恢复。
  const dismissedStones = new Set();
  let projectOpen = false;

  function isSceneCanvasClick(event) {
    let node = event.target;
    while (node && node !== document) {
      if (node.tagName === "CANVAS" || node.id === "webgl") return true;
      node = node.parentElement;
    }
    return false;
  }

  function syncProjectState() {
    const inProject = location.pathname.startsWith("/portfolio/");
    projectOpen = inProject;
    document.documentElement.classList.toggle("fish-project-open", inProject);
  }

  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!window.__fishHints || !isSceneCanvasClick(event)) return;
      const cubes = window.__fishHints.cubes || [];
      const hitIndex = cubes.findIndex(
        (cube) =>
          cube &&
          cube.visible !== false &&
          Math.hypot(event.clientX - cube.sx, event.clientY - cube.sy) <
            Math.max(cube.radius || 160, 180),
      );
      if (hitIndex >= 0) {
        dismissedStones.add(hitIndex);
        window.__fishHintsDismissed = true;
        window.__fishHintsDismissedStones = [...dismissedStones];
      }
    },
    true,
  );

  setInterval(syncProjectState, 250);
  syncProjectState();

  function animate(now) {
    requestAnimationFrame(animate);
    const time = now / 1000;
    const cubeScene = window.__fishCubeScene;
    const cameraRef = cubeScene && cubeScene.camera;
    const sceneVisible = !!(cubeScene && cameraRef && cubeScene.isSceneVisible);
    const hintsAllowed = sceneVisible && !projectOpen;

    for (let index = 0; index < 2; index += 1) {
      const cluster = clusters[index];
      const cube = cubeScene && cubeScene.cubes ? cubeScene.cubes[index] : null;
      const metrics =
        hintsAllowed && !dismissedStones.has(index) && cube
          ? projectCubeMetrics(cube, cameraRef)
          : null;
      try {
        layoutCluster(cluster, metrics, time);
      } catch (error) {
        window.__fishHintsError = String(error && error.stack ? error.stack : error);
        console.error("[fish-hints] layout failed:", error);
      }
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
