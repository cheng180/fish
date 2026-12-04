import { useEffect, useRef } from "react";
import * as THREE from "three";
import { loadGlbGeometry, type FishGeometryData } from "../lib/glb.js";

/**
 * 分析等待页的 3D 鱼群：透明 canvas，叠加在首页雪山背景之上。
 * 鱼模型来自 public/models/fish/*.glb（低模），在深色水体里缓慢游动；
 * 材质通过 onBeforeCompile 给顶点加一点正弦摆动，模拟鱼尾摆动。
 */

const FISH_MODELS = [
  "/models/fish/fish.glb",
  "/models/fish/koi.glb",
  "/models/fish/mandarin-fish.glb",
  "/models/fish/catfish.glb",
];

const FISH_COLORS = [0x2dd4bf, 0x22d3ee, 0x38bdf8, 0x60a5fa, 0x34d399, 0x7dd3fc];
const FISH_COUNT = 11;

type FishState = {
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  speed: THREE.Vector3;
  phase: THREE.Vector3;
  amplitude: THREE.Vector3;
  wagSpeed: number;
  wagPhase: number;
  bank: number;
};

function normalizeGeometry(data: FishGeometryData): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geometry.computeBoundingBox();
  const box = geometry.boundingBox ?? new THREE.Box3();
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const longest = Math.max(size.x, size.y, size.z) || 1;
  geometry.translate(-center.x, -center.y, -center.z);
  geometry.scale(1 / longest, 1 / longest, 1 / longest);
  // 统一让鱼长轴沿 Z，便于“朝游动方向”摆放
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function addTailWag(material: THREE.MeshStandardMaterial, wagSpeed: number) {
  const uniforms = { uFishTime: { value: 0 }, uFishWag: { value: wagSpeed } };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uFishTime = uniforms.uFishTime;
    shader.uniforms.uFishWag = uniforms.uFishWag;
    shader.vertexShader = `uniform float uFishTime;\nuniform float uFishWag;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       float tail = clamp(position.z + 0.5, 0.0, 1.0);
       transformed.x += sin(position.z * 5.5 + uFishTime * uFishWag) * 0.055 * tail * tail;`,
    );
  };
  material.userData.uniforms = uniforms;
}

export function FishSwimCanvas({ className }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    let frame = 0;
    let renderer: THREE.WebGLRenderer | undefined;
    let resizeObserver: ResizeObserver | undefined;
    const clock = new THREE.Clock();
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const fishes: FishState[] = [];
    const disposables: Array<{ dispose: () => void }> = [];

    const start = async () => {
      const loaded = await Promise.allSettled(FISH_MODELS.map((url) => loadGlbGeometry(url)));
      if (disposed) return;
      const geometries = loaded
        .filter((item): item is PromiseFulfilledResult<FishGeometryData> => item.status === "fulfilled")
        .map((item) => normalizeGeometry(item.value));

      // 全部模型都加载失败时退化为程序化鱼形，保证页面不空白
      if (geometries.length === 0) {
        const body = new THREE.SphereGeometry(0.22, 18, 12);
        body.scale(0.7, 0.6, 2.1);
        const tail = new THREE.ConeGeometry(0.16, 0.42, 4);
        tail.rotateX(Math.PI / 2);
        tail.translate(0, 0, 0.62);
        body.computeVertexNormals();
        tail.computeVertexNormals();
        geometries.push(body);
      }

      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
      renderer.setSize(mount.clientWidth, mount.clientHeight, false);
      renderer.setClearColor(0x000000, 0);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x06101c, 0.075);

      const camera = new THREE.PerspectiveCamera(42, mount.clientWidth / Math.max(1, mount.clientHeight), 0.1, 60);
      camera.position.set(0, 0.2, 8.4);

      scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x07131f, 1.0));
      const key = new THREE.DirectionalLight(0xcfeaff, 2.1);
      key.position.set(4, 6, 7);
      scene.add(key);
      const rim = new THREE.PointLight(0x38bdf8, 24, 26, 2);
      rim.position.set(-5, -1.5, 4);
      scene.add(rim);

      for (let i = 0; i < FISH_COUNT; i += 1) {
        const geometry = geometries[i % geometries.length];
        const color = FISH_COLORS[i % FISH_COLORS.length];
        const material = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.42,
          metalness: 0.18,
          emissive: new THREE.Color(color).multiplyScalar(0.12),
        });
        const wagSpeed = 5.2 + (i % 4) * 0.7;
        addTailWag(material, wagSpeed);
        disposables.push(material);
        const mesh = new THREE.Mesh(geometry, material);
        const group = new THREE.Group();
        group.add(mesh);
        const scale = 0.55 + ((i * 37) % 100) / 110;
        group.scale.setScalar(scale);
        scene.add(group);

        const state: FishState = {
          group,
          material,
          speed: new THREE.Vector3(
            0.12 + ((i * 13) % 10) * 0.018,
            0.1 + ((i * 7) % 10) * 0.015,
            0.05 + ((i * 17) % 10) * 0.012,
          ),
          phase: new THREE.Vector3(i * 1.7, i * 2.3, i * 3.1),
          amplitude: new THREE.Vector3(4.4 + (i % 3), 1.9 + (i % 4) * 0.45, 2.6 + (i % 3) * 0.9),
          wagSpeed,
          wagPhase: i * 1.3,
          bank: ((i % 7) - 3) * 0.06,
        };
        fishes.push(state);
      }

      // 水体里的浮游微光（便宜的氛围粒子）
      const particleCount = 220;
      const particlePositions = new Float32Array(particleCount * 3);
      const particleSpeeds = new Float32Array(particleCount);
      for (let i = 0; i < particleCount; i += 1) {
        particlePositions[i * 3] = (Math.random() - 0.5) * 16;
        particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 8;
        particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 9 - 1;
        particleSpeeds[i] = 0.05 + Math.random() * 0.16;
      }
      const particleGeometry = new THREE.BufferGeometry();
      particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
      const particleMaterial = new THREE.PointsMaterial({
        color: 0x9fd8ff,
        size: 0.035,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        sizeAttenuation: true,
      });
      const particles = new THREE.Points(particleGeometry, particleMaterial);
      scene.add(particles);
      disposables.push(particleGeometry, particleMaterial);

      const resize = () => {
        if (!renderer) return;
        const width = mount.clientWidth;
        const height = Math.max(1, mount.clientHeight);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(mount);

      const animate = () => {
        if (disposed) return;
        frame = requestAnimationFrame(animate);
        const delta = Math.min(clock.getDelta(), 0.05);
        const elapsed = clock.getElapsedTime() * (reduceMotion ? 0.12 : 1);
        for (const fish of fishes) {
          const { group, speed, phase, amplitude } = fish;
          const x = Math.sin(elapsed * speed.x + phase.x) * amplitude.x;
          const y = Math.sin(elapsed * speed.y + phase.y) * amplitude.y;
          const z = Math.cos(elapsed * speed.z + phase.z) * amplitude.z - 1.2;
          const vx = Math.cos(elapsed * speed.x + phase.x) * amplitude.x * speed.x;
          const vy = Math.cos(elapsed * speed.y + phase.y) * amplitude.y * speed.y;
          const vz = -Math.sin(elapsed * speed.z + phase.z) * amplitude.z * speed.z;
          group.position.set(x, y, z);
          group.lookAt(x + vx, y + vy, z + vz);
          group.rotateZ(Math.sin(elapsed * speed.y * 0.8 + phase.z) * 0.22 + fish.bank);
          const uniforms = fish.material.userData.uniforms as { uFishTime?: { value: number } } | undefined;
          if (uniforms?.uFishTime) uniforms.uFishTime.value = elapsed * 0.9 + fish.wagPhase;
        }
        // 微光粒子缓慢上浮，出界回到底部
        const positions = particleGeometry.getAttribute("position") as THREE.BufferAttribute;
        const array = positions.array as Float32Array;
        for (let i = 0; i < particleCount; i += 1) {
          array[i * 3 + 1] += particleSpeeds[i] * delta;
          if (array[i * 3 + 1] > 4.5) array[i * 3 + 1] = -4.5;
        }
        positions.needsUpdate = true;
        renderer?.render(scene, camera);
        void delta;
      };
      animate();
    };

    void start();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      for (const item of disposables) item.dispose();
      for (const fish of fishes) fish.group.clear();
      renderer?.dispose();
      if (renderer?.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={mountRef} className={className} aria-hidden="true" />;
}
