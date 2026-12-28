import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from './assets';

export interface ModelViewerHandle {
  dispose(): void;
  getAnimations(): string[];
  getActiveAnimation(): string | null;
  playAnimation(name: string): boolean;
}

/**
 * 在赏兵阁中展示 Sculta / Blender 导出的 GLB 兵模：
 * 自动取景、自动旋转、支持单指/鼠标拖动，若带骨骼动画则循环播放。
 */
export async function createModelViewer(container: HTMLElement, path: string, preferredAnimation?: string): Promise<ModelViewerHandle> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.position = 'absolute';
  renderer.domElement.style.inset = '0';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.setAttribute('aria-label', '可拖动旋转的 3D 兵模');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 60);
  camera.position.set(0, 1.2, 4.45);
  camera.lookAt(0, 0.98, 0);

  // 灯光：暖色主光 + 冷色轮廓光 + 柔和环境光
  const hemi = new THREE.HemisphereLight(0xfff2d8, 0x274b4c, 1.25);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffe2b5, 2.2);
  key.position.set(2.8, 4.2, 3.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 12;
  key.shadow.camera.left = -2.2;
  key.shadow.camera.right = 2.2;
  key.shadow.camera.top = 2.4;
  key.shadow.camera.bottom = -1;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fe8de, 1.25);
  rim.position.set(-3.2, 2.0, -2.6);
  scene.add(rim);
  const warm = new THREE.PointLight(0xffb46a, 1.5, 8, 2);
  warm.position.set(0.5, 1.2, 2.6);
  scene.add(warm);

  // 展示台圆形地影
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1.14, 48),
    new THREE.ShadowMaterial({ color: 0x0a1d20, opacity: 0.36 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.002;
  ground.receiveShadow = true;
  scene.add(ground);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.02, 1.08, 64),
    new THREE.MeshBasicMaterial({ color: 0xf6c453, transparent: true, opacity: 0.38, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.004;
  scene.add(ring);

  container.appendChild(renderer.domElement);
  // 装饰标签由调用方容器的 CSS 提供；这里补上提示
  if (!container.querySelector('.model-hint')) {
    const hint = document.createElement('div');
    hint.className = 'model-hint';
    hint.textContent = '拖动旋转 · 自动展示';
    container.appendChild(hint);
  }

  const loader = new GLTFLoader();
  let gltf: Awaited<ReturnType<GLTFLoader['loadAsync']>>;
  try {
    gltf = await loader.loadAsync(assetUrl(path));
  } catch (err) {
    renderer.dispose();
    renderer.domElement.remove();
    throw err;
  }

  const root = new THREE.Group();
  const model = gltf.scene;
  root.add(model);
  scene.add(root);

  // 自动居中并统一尺寸
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const targetHeight = 2.12;
  const scale = targetHeight / maxDim;
  model.position.sub(center);
  model.scale.setScalar(scale);
  // 让模型脚底落在 y=0
  const boxAfter = new THREE.Box3().setFromObject(model);
  model.position.y -= boxAfter.min.y;

  model.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[];
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        if (m && 'roughness' in m) {
          m.roughness = Math.min(1, Math.max(0.35, m.roughness ?? 0.6));
          m.needsUpdate = true;
        }
      }
    }
  });

  // 动作播放：优先 manifest 指定动作（如 Trot/Charge/Beat/Shoot），否则回退 Idle / 第一段
  const clips = gltf.animations ?? [];
  let mixer: THREE.AnimationMixer | null = null;
  let activeClipName: string | null = null;
  if (clips.length) {
    mixer = new THREE.AnimationMixer(model);
    const preferred =
      (preferredAnimation && clips.find((c) => c.name === preferredAnimation)) ||
      clips.find((c) => /idle|loop/i.test(c.name)) ||
      clips[0];
    activeClipName = preferred.name;
    const action = mixer.clipAction(preferred);
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
  }
  const playAnimation = (name: string): boolean => {
    if (!mixer) return false;
    const clip = clips.find((c) => c.name === name);
    if (!clip) return false;
    mixer.stopAllAction();
    const action = mixer.clipAction(clip);
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
    activeClipName = clip.name;
    return true;
  };

  // 交互：拖动旋转，松手后恢复缓慢自转
  let targetRotY = 0.5;
  let currentRotY = 0.5;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let releasedAt = 0;
  let tilt = 0;
  let targetTilt = 0;

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    renderer.domElement.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    targetRotY += dx * 0.012;
    targetTilt = Math.max(-0.22, Math.min(0.3, targetTilt + dy * 0.004));
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    releasedAt = performance.now();
    renderer.domElement.releasePointerCapture?.(e.pointerId);
  };
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('pointercancel', onPointerUp);

  let disposed = false;
  let raf = 0;
  let last = performance.now();

  const resize = () => {
    if (disposed) return;
    const w = container.clientWidth || 340;
    const h = container.clientHeight || 248;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  const tick = (now: number) => {
    if (disposed) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!dragging && now - releasedAt > 2200) targetRotY += dt * 0.35;
    currentRotY += (targetRotY - currentRotY) * Math.min(1, dt * 8);
    tilt += (targetTilt - tilt) * Math.min(1, dt * 8);
    root.rotation.y = currentRotY;
    root.rotation.x = tilt;
    if (mixer) mixer.update(dt);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(tick);

  return {
    getAnimations: () => clips.map((c) => c.name),
    getActiveAnimation: () => activeClipName,
    playAnimation,
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      mixer?.stopAllAction();
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
          const mat = mesh.material as THREE.Material | THREE.Material[];
          const mats = Array.isArray(mat) ? mat : [mat];
          for (const m of mats) {
            if (!m) continue;
            for (const key of Object.keys(m)) {
              const val = (m as unknown as Record<string, unknown>)[key];
              if (val && (val as THREE.Texture).isTexture) (val as THREE.Texture).dispose();
            }
            m.dispose();
          }
        }
      });
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
