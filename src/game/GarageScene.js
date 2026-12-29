import * as THREE from 'three';
import { buildCarMesh } from '../three/CarBuilder.js';
import { getProceduralEnvMap } from '../three/HighwayProps.js';

/**
 * Interactive 3D Garage Showroom with drag-to-orbit inspection,
 * pinch-to-zoom on touchscreens, ACESFilmic reflections, and Day/Night mood switching.
 */
export class GarageScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.style.touchAction = 'none';
    const isMobile = window.innerWidth <= 920 || navigator.maxTouchPoints > 0;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 200);

    this.orbitYaw = 0.68;
    this.orbitPitch = 0.28;
    this.orbitDist = 7.4;
    this.autoRotate = true;
    this.isDragging = false;
    this.lastPtr = { x: 0, y: 0 };

    this.carHolder = new THREE.Group();
    this.scene.add(this.carHolder);
    this.currentCarCtrl = null;
    this.sunroofOpen = false;
    this.headlightMode = 2; // 0: Off, 1: DRL, 2: Low, 3: High
    this.hazardMode = 'off';
    this.active = false;
    this.rafId = null;

    this.setupShowroom();
    this.bindInput();
    this.resize();
  }

  setupShowroom() {
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 1.15);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.SpotLight(0xffffff, 110, 42, Math.PI / 4, 0.4, 1.4);
    this.keyLight.position.set(6, 11, 8);
    this.keyLight.castShadow = true;
    this.scene.add(this.keyLight);

    this.rimLight1 = new THREE.PointLight(0x00f0ff, 26, 20);
    this.rimLight1.position.set(-6, 3.2, -5);
    this.scene.add(this.rimLight1);

    this.rimLight2 = new THREE.PointLight(0xff2e93, 22, 20);
    this.rimLight2.position.set(6, 2.8, -5);
    this.scene.add(this.rimLight2);

    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b101d,
      metalness: 0.7,
      roughness: 0.25,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(28, 48), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(3.5, 3.8, 0.16, 48),
      new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.85, roughness: 0.2 })
    );
    plinth.position.y = 0.08;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    this.turntableRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.65, 0.045, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff })
    );
    this.turntableRing.rotation.x = Math.PI / 2;
    this.turntableRing.position.y = 0.16;
    this.scene.add(this.turntableRing);

    this.gridHelper = new THREE.GridHelper(36, 36, 0x00f0ff, 0x1e293b);
    this.gridHelper.position.y = 0.01;
    this.scene.add(this.gridHelper);

    this.scene.background = new THREE.Color(0x060913);
    this.scene.fog = new THREE.FogExp2(0x060913, 0.032);
  }

  setDayNight(isNight) {
    this.scene.environment = getProceduralEnvMap(this.renderer, { isNight, highwayId: 'dwarka' });
    this.renderer.toneMappingExposure = isNight ? 1.2 : 1.08;
    if (isNight) {
      this.scene.background.setHex(0x060913);
      this.scene.fog.color.setHex(0x060913);
      this.floorMat.color.setHex(0x0b101d);
      this.hemiLight.intensity = 1.05;
      this.keyLight.intensity = 95;
      this.rimLight1.intensity = 28;
      this.rimLight2.intensity = 24;
    } else {
      this.scene.background.setHex(0x9ec5e8);
      this.scene.fog.color.setHex(0x9ec5e8);
      this.floorMat.color.setHex(0x334155);
      this.hemiLight.intensity = 1.75;
      this.keyLight.intensity = 140;
      this.rimLight1.intensity = 10;
      this.rimLight2.intensity = 8;
    }
  }

  showCar(carSpec, paintColorHex, locked = false) {
    while (this.carHolder.children.length > 0) {
      this.carHolder.remove(this.carHolder.children[0]);
    }
    this.currentCarCtrl = buildCarMesh(carSpec, paintColorHex, { isPlayer: true });
    this.currentCarCtrl.root.position.y = 0.16;
    this.currentCarCtrl.setSunroofOpen(this.sunroofOpen);
    this.currentCarCtrl.setHeadlightMode(this.headlightMode);
    this.carHolder.add(this.currentCarCtrl.root);

    this.turntableRing.material.color.setHex(locked ? 0xf59e0b : 0x00f0ff);
  }

  setSunroofOpen(isOpen) {
    this.sunroofOpen = Boolean(isOpen);
    this.currentCarCtrl?.setSunroofOpen(this.sunroofOpen);
  }

  setHeadlightMode(mode) {
    this.headlightMode = mode;
    this.currentCarCtrl?.setHeadlightMode(mode);
  }

  setHazardMode(mode) {
    this.hazardMode = mode;
  }

  setPaintColor(hex) {
    this.currentCarCtrl?.setPaintColor(hex);
  }

  bindInput() {
    const activePtrs = new Map();
    let prevPinchDist = null;

    this.canvas.addEventListener('pointerdown', (e) => {
      activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.isDragging = true;
      this.autoRotate = false;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      if (activePtrs.size === 2) {
        const pts = [...activePtrs.values()];
        prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!activePtrs.has(e.pointerId)) return;
      activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!this.active) return;

      if (activePtrs.size === 2) {
        const pts = [...activePtrs.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (prevPinchDist !== null) {
          this.orbitDist = THREE.MathUtils.clamp(this.orbitDist - (dist - prevPinchDist) * 0.018, 5.2, 10.5);
        }
        prevPinchDist = dist;
        return;
      }

      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPtr.x;
      const dy = e.clientY - this.lastPtr.y;
      this.lastPtr = { x: e.clientX, y: e.clientY };
      this.orbitYaw -= dx * 0.008;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.005, 0.08, 0.78);
    });
    const endPtr = (e) => {
      activePtrs.delete(e.pointerId);
      if (activePtrs.size < 2) prevPinchDist = null;
      if (activePtrs.size === 0) this.isDragging = false;
    };
    window.addEventListener('pointerup', endPtr);
    window.addEventListener('pointercancel', endPtr);
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.active) return;
        e.preventDefault();
        this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.004, 5.2, 10.5);
      },
      { passive: false }
    );
  }

  resize() {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.resize();
    let lastTime = performance.now();
    const tick = (now) => {
      if (!this.active) return;
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (this.autoRotate && !this.isDragging) {
        this.orbitYaw += dt * 0.32;
      }

      this.currentCarCtrl?.updateFeatures(dt, now / 1000, this.hazardMode);

      const cx = Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cy = Math.sin(this.orbitPitch) * this.orbitDist + 0.65;
      const cz = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 0.78, 0);

      this.renderer.render(this.scene, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
