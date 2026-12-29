import * as THREE from 'three';

/**
 * Shared 3D highway props & realistic reference scenery:
 * - Clean reflective 8-lane asphalt with crisp white markings (from Image 5)
 * - Galvanized steel W-beam guardrails & concrete Jersey central dividers
 * - Dwarka Expressway Tunnel with LED ceiling trusses, jet fans, striped barriers & colorful Indian murals (from Image 6)
 * - Indian NHAI Overhead Gantries & FASTag Toll Plazas
 */
/**
 * Generates a cached PMREM environment map for realistic automotive paint,
 * chrome, glass, and asphalt specular reflections without external assets.
 */
const envCacheByRenderer = new WeakMap();
export function getProceduralEnvMap(renderer, { isNight = false, highwayId = 'dwarka' } = {}) {
  if (!renderer) return null;
  let cache = envCacheByRenderer.get(renderer);
  if (!cache) {
    cache = new Map();
    envCacheByRenderer.set(renderer, cache);
  }
  const key = `${isNight ? 'night' : 'day'}-${highwayId}`;
  if (cache.has(key)) return cache.get(key);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const topHex = isNight ? 0x050816 : highwayId === 'coastal' ? 0x3b2f6e : 0x0284c7;
  const horizonHex = isNight
    ? highwayId === 'coastal' ? 0x2e1065 : 0x1e1b4b
    : highwayId === 'coastal' ? 0xff9a52 : 0xdbeafe;
  const groundHex = isNight ? 0x090d16 : 0x1e293b;

  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uGround: { value: new THREE.Color(groundHex) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      varying vec3 vDir;
      void main() {
        float y = vDir.y;
        vec3 col = y >= 0.0
          ? mix(uHorizon, uTop, pow(clamp(y * 1.4, 0.0, 1.0), 0.7))
          : mix(uHorizon, uGround, pow(clamp(-y * 2.2, 0.0, 1.0), 0.6));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), domeMat));

  // Specular highlight strips & sun/moon disc for crisp automotive body reflections
  const keyColor = isNight ? 0x93c5fd : highwayId === 'coastal' ? 0xffedd5 : 0xffffff;
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(2.2, 12, 10),
    new THREE.MeshBasicMaterial({ color: keyColor })
  );
  sunDisc.position.set(10, 12, 10);
  envScene.add(sunDisc);

  const stripColors = isNight ? [0x00f0ff, 0xff2e93, 0xfacc15] : [0xffffff, 0xe0f2fe, 0xfef3c7];
  for (let i = 0; i < stripColors.length; i++) {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.8, 1.4),
      new THREE.MeshBasicMaterial({ color: stripColors[i] })
    );
    const angle = (i / stripColors.length) * Math.PI * 2;
    strip.position.set(Math.cos(angle) * 14, 6 + i * 2, Math.sin(angle) * 14);
    strip.lookAt(0, 0, 0);
    envScene.add(strip);
  }

  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  domeMat.dispose();
  cache.set(key, rt.texture);
  return rt.texture;
}

export function createAsphaltTexture(lanes = 8) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Rich charcoal highway asphalt base
  ctx.fillStyle = '#181d25';
  ctx.fillRect(0, 0, size, size);

  // Subtle tire wear polish tracks per lane
  const step = size / lanes;
  for (let lane = 0; lane < lanes; lane++) {
    const cx = (lane + 0.5) * step;
    const grad = ctx.createLinearGradient(cx - step * 0.34, 0, cx + step * 0.34, 0);
    grad.addColorStop(0, 'rgba(10, 13, 19, 0)');
    grad.addColorStop(0.28, 'rgba(8, 11, 16, 0.32)');
    grad.addColorStop(0.5, 'rgba(28, 34, 44, 0.14)');
    grad.addColorStop(0.72, 'rgba(8, 11, 16, 0.32)');
    grad.addColorStop(1, 'rgba(10, 13, 19, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - step * 0.36, 0, step * 0.72, size);
  }

  // Fine asphalt mineral aggregate texture
  for (let i = 0; i < 11000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 20 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp solid white outer shoulder lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(26, 0, 14, size);
  ctx.fillRect(size - 40, 0, 14, size);

  // Indian expressway double yellow median edge lines along the central divider
  ctx.fillStyle = '#facc15';
  ctx.fillRect(size * 0.5 - 24, 0, 8, size);
  ctx.fillRect(size * 0.5 + 16, 0, 8, size);

  // Crisp white dashed lane markings + reflective cat-eye studs
  for (let lane = 1; lane < lanes; lane++) {
    if (lane === lanes / 2) continue;
    const lx = Math.round(lane * step);
    for (let y = 0; y < size; y += 128) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
      ctx.fillRect(lx - 4, y + 20, 8, 56);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.95)';
      ctx.fillRect(lx - 3, y + 98, 6, 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates colorful Indian cultural mural texture inspired by Image 6 (Dwarka Expressway Tunnel).
 */
let cachedMuralTex = null;
export function getTunnelMuralTexture() {
  if (cachedMuralTex) return cachedMuralTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#ff6b00');
  grad.addColorStop(0.28, '#facc15');
  grad.addColorStop(0.55, '#ec4899');
  grad.addColorStop(0.8, '#10b981');
  grad.addColorStop(1, '#f97316');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Geometric heritage triangles & sunburst motifs
  const motifColors = ['#1d4ed8', '#ef4444', '#facc15', '#0ea5e9', '#16a34a'];
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = motifColors[i % motifColors.length];
    ctx.beginPath();
    ctx.moveTo(i * 64, 256);
    ctx.lineTo(i * 64 + 32, 65 + (i % 2) * 35);
    ctx.lineTo(i * 64 + 64, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Stylized palm silhouettes & circles
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  for (let x = 40; x < 512; x += 128) {
    ctx.fillRect(x, 80, 10, 176);
    ctx.beginPath();
    ctx.arc(x + 5, 76, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Neon bottom & top trim
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(0, 238, 512, 18);

  cachedMuralTex = new THREE.CanvasTexture(canvas);
  cachedMuralTex.wrapS = THREE.RepeatWrapping;
  return cachedMuralTex;
}

let cachedStripeTex = null;
export function getBarrierStripeTexture() {
  if (cachedStripeTex) return cachedStripeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#111827';
    ctx.fillRect(i * 16, 0, 16, 64);
  }
  cachedStripeTex = new THREE.CanvasTexture(canvas);
  cachedStripeTex.wrapS = THREE.RepeatWrapping;
  cachedStripeTex.repeat.set(6, 1);
  return cachedStripeTex;
}

/**
 * Builds the iconic Dwarka Expressway Tunnel section (matching Image 6):
 * ceiling truss, twin LED light strips, circular jet fans, striped barriers & mural walls.
 */
export function createDwarkaTunnelSection(halfWidth, length = 120) {
  const group = new THREE.Group();
  const muralMat = new THREE.MeshStandardMaterial({
    map: getTunnelMuralTexture(),
    emissive: 0xff8833,
    emissiveIntensity: 0.16,
    roughness: 0.6,
  });
  const concreteWallMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.85,
  });
  const barrierMat = new THREE.MeshStandardMaterial({
    map: getBarrierStripeTexture(),
    roughness: 0.65,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const warmLedMat = new THREE.MeshBasicMaterial({ color: 0xfff1d6 });
  const whiteLedMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });

  const wallH = 8.8;

  for (const s of [-1, 1]) {
    // Concrete upper tunnel wall + heritage mural band
    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(0.9, wallH * 0.55, length), concreteWallMat);
    upperWall.position.set(s * (halfWidth + 1.25), wallH * 0.72, length * 0.5);
    group.add(upperWall);

    const muralBand = new THREE.Mesh(new THREE.BoxGeometry(0.85, wallH * 0.45, length), muralMat);
    muralBand.position.set(s * (halfWidth + 1.15), wallH * 0.25, length * 0.5);
    group.add(muralBand);

    const barrier = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, length), barrierMat);
    barrier.position.set(s * (halfWidth + 0.45), 0.68, length * 0.5);
    group.add(barrier);

    for (let z = 15; z < length; z += 30) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.15, wallH, 1.5), concreteWallMat);
      pil.position.set(s * (halfWidth + 0.68), wallH * 0.5, z);
      group.add(pil);
    }
  }

  // Ceiling slab + 3 rows of warm/white LED tunnel strips
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 3.4, 0.8, length), ceilingMat);
  ceiling.position.set(0, wallH + 0.4, length * 0.5);
  group.add(ceiling);

  const ledOffsets = [
    { x: -halfWidth * 0.55, mat: warmLedMat },
    { x: 0, mat: whiteLedMat },
    { x: halfWidth * 0.55, mat: warmLedMat },
  ];
  for (const lo of ledOffsets) {
    for (let z = 8; z < length; z += 18) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 11), lo.mat);
      strip.position.set(lo.x, wallH - 0.05, z);
      group.add(strip);
    }
  }

  // Circular Tunnel Jet Ventilation Fans
  const fanMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
  for (let z = 30; z < length; z += 45) {
    for (const fx of [-7, 7]) {
      const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 2.4, 12), fanMat);
      fan.rotation.x = Math.PI / 2;
      fan.position.set(fx, wallH - 1.2, z);
      group.add(fan);
    }
  }

  return group;
}

/**
 * Iconic Yashobhoomi (India International Convention & Expo Centre, Dwarka Sector 25)
 * Curved futuristic glass-and-steel pavilion with cantilevered roof fins & architectural LED lighting.
 */
export function createYashobhoomiComplex() {
  const group = new THREE.Group();

  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f2942,
    metalness: 0.88,
    roughness: 0.12,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
  });
  const ledStripMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const warmAccentMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // Broad landscaped exhibition podium base
  const podium = new THREE.Mesh(
    new THREE.BoxGeometry(46, 3.2, 96),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 })
  );
  podium.position.set(0, 1.6, 0);
  group.add(podium);

  // Curved futuristic glass-and-steel convention hall facade
  const hall = new THREE.Mesh(new THREE.CylinderGeometry(34, 38, 19, 18, 1, false, -Math.PI * 0.42, Math.PI * 0.84), glassMat);
  hall.position.set(16, 12.5, 0);
  hall.scale.set(0.75, 1, 1.35);
  group.add(hall);

  // Sweeping cantilevered wave roof canopy + glowing architectural ribs
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(42, 1.6, 92),
    steelMat
  );
  canopy.position.set(-2, 22.8, 0);
  canopy.rotation.z = -0.06;
  group.add(canopy);

  for (let z = -40; z <= 40; z += 16) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(43, 0.32, 0.48), ledStripMat);
    rib.position.set(-2, 22.0, z);
    rib.rotation.z = -0.06;
    group.add(rib);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 20, 8), steelMat);
    col.position.set(-18, 11.5, z);
    group.add(col);
  }

  // Illuminated "YASHOBHOOMI • IICC" Facade Sign
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#071324';
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 174, 1024, 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 68px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('YASHOBHOOMI • IICC', 512, 96);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('DWARKA SECTOR 25 • INDIA CONVENTION CENTRE', 512, 148);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(54, 10),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), side: THREE.DoubleSide })
  );
  sign.position.set(-20.2, 18.5, 0);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);

  // Warm plaza entrance uplights
  for (let z = -32; z <= 32; z += 16) {
    const uplight = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 3.2), warmAccentMat);
    uplight.position.set(-21, 3.35, z);
    group.add(uplight);
  }

  return { group, glassMat };
}

/**
 * Airport Express Metro Station Entrance (Dwarka Sector 25)
 */
export function createMetroStationEntrance() {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0c243c,
    metalness: 0.85,
    roughness: 0.15,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
  });

  // Curved Metro canopy arch
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.2, 26, 12, 1, false, 0, Math.PI), steelMat);
  arch.rotation.z = Math.PI / 2;
  arch.rotation.y = Math.PI / 2;
  arch.position.set(0, 4.2, 0);
  group.add(arch);

  const facade = new THREE.Mesh(new THREE.BoxGeometry(11, 5.2, 24), glassMat);
  facade.position.set(0, 2.6, 0);
  group.add(facade);

  // Airport Express Orange/Blue Metro Band
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 0.55, 24.4),
    new THREE.MeshBasicMaterial({ color: 0xf97316 })
  );
  band.position.set(0, 5.2, 0);
  group.add(band);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 0, 512, 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AIRPORT EXPRESS METRO', 256, 66);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('YASHOBHOOMI DWARKA SEC-25', 256, 104);

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 4.2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), side: THREE.DoubleSide })
  );
  sign.position.set(-5.8, 6.4, 0);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);

  return group;
}

/**
 * Overhead Indian Highway Gantry Sign ("IGI Airport", "Gurugram", "Dwarka Sector 21", "Speed Limit 100")
 */
export function createHighwayGantry(halfWidth, signSpec, accentHex = 0x00f0ff) {
  const group = new THREE.Group();
  const span = halfWidth * 2 + 2.5;
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.75, roughness: 0.35 });

  for (const s of [-halfWidth - 1.2, halfWidth + 1.2]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 10.2, 0.9), steelMat);
    pillar.position.set(s, 5.1, 0);
    group.add(pillar);
  }

  const truss = new THREE.Mesh(new THREE.BoxGeometry(span, 0.65, 0.7), steelMat);
  truss.position.set(0, 9.6, 0);
  group.add(truss);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 1004, 236);

  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(16, 16, 220, 224);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LIMIT', 126, 86);
  ctx.beginPath();
  ctx.arc(126, 158, 56, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#ef4444';
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(signSpec.speed || '100', 126, 175);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 62px sans-serif';
  ctx.fillText(signSpec.top || 'IGI AIRPORT  12 KM', 270, 114);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(signSpec.sub || 'DWARKA SECTOR 21  4 KM', 270, 186);

  const tex = new THREE.CanvasTexture(canvas);
  const boardMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(span * 0.62, 3.6), boardMat);
  board.position.set(0, 9.2, -0.45);
  board.rotation.y = Math.PI;
  group.add(board);

  const boardBack = new THREE.Mesh(new THREE.PlaneGeometry(span * 0.62, 3.6), boardMat);
  boardBack.position.set(0, 9.2, 0.45);
  group.add(boardBack);

  const neon = new THREE.Mesh(
    new THREE.BoxGeometry(span - 2, 0.14, 0.78),
    new THREE.MeshBasicMaterial({ color: accentHex })
  );
  neon.position.set(0, 7.2, 0);
  group.add(neon);

  return group;
}

/**
 * Multi-lane Dwarka Expressway FASTag Toll Plaza with:
 * - Ground STOP/SCAN zone markers
 * - Red/Green traffic lights per lane
 * - Overhead RFID scanners with animated scan laser cones
 * - Pivoting boom barriers (lift open on scan, or smashable if violated!)
 */
export function createFastagTollPlaza(halfWidth) {
  const group = new THREE.Group();
  const span = halfWidth * 2 + 2;

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.75 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.4, roughness: 0.4 });
  const fastagGlow = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(span, 1.4, 7.5), canopyMat);
  canopy.position.set(0, 6.2, 0);
  group.add(canopy);

  // FASTag sign board facing approaching traffic (-Z)
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 192;
  const sctx = signCanvas.getContext('2d');
  sctx.fillStyle = '#0f172a';
  sctx.fillRect(0, 0, 1024, 192);
  sctx.fillStyle = '#facc15';
  sctx.fillRect(0, 0, 1024, 22);
  sctx.fillStyle = '#f97316';
  sctx.fillRect(28, 42, 230, 114);
  sctx.fillStyle = '#ffffff';
  sctx.font = 'bold 52px sans-serif';
  sctx.fillText('FASTag', 46, 116);
  sctx.fillStyle = '#22d3ee';
  sctx.font = 'bold 46px sans-serif';
  sctx.fillText('SLOW DOWN FOR RFID SCAN • TOLL ₹85', 280, 116);

  const signBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(span * 0.92, 2.3),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signCanvas), side: THREE.DoubleSide })
  );
  signBoard.position.set(0, 6.6, -3.82);
  signBoard.rotation.y = Math.PI;
  group.add(signBoard);

  // Ground Stop / Scan Zone indicator strip on asphalt ahead of barrier
  const stopPad = new THREE.Mesh(
    new THREE.PlaneGeometry(halfWidth * 1.9, 10),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  stopPad.rotation.x = -Math.PI / 2;
  stopPad.position.set(0, 0.06, -5.0);
  group.add(stopPad);

  const laneCount = 5;
  const step = (halfWidth * 2) / laneCount;
  const barriers = [];
  const signalMats = [];
  const scanBeams = [];

  for (let i = 0; i <= laneCount; i++) {
    const x = -halfWidth + i * step;
    const island = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2, 6.5), concreteMat);
    island.position.set(x, 0.6, 0);
    group.add(island);

    const booth = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.8, 3.2), canopyMat);
    booth.position.set(x, 2.4, 0);
    group.add(booth);

    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.8, 0.65), concreteMat);
    pillar.position.set(x, 3.2, 0);
    group.add(pillar);

    if (i < laneCount) {
      const barCenterX = x + step * 0.5;
      const barWidth = step - 1.5;

      // Lane Red/Green Signal Lamp mounted on canopy front
      const sigMat = new THREE.MeshBasicMaterial({ color: 0xff1e38 });
      const sigBox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.35), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      sigBox.position.set(barCenterX, 5.05, -3.7);
      const sigBulb = new THREE.Mesh(new THREE.CircleGeometry(0.26, 12), sigMat);
      sigBulb.position.set(barCenterX, 5.05, -3.89);
      sigBulb.rotation.y = Math.PI;
      group.add(sigBox, sigBulb);
      signalMats.push(sigMat);

      // Overhead RFID Scanner Box + Translucent Scan Beam Cone
      const scannerBox = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.35, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x334155 })
      );
      scannerBox.position.set(barCenterX, 5.4, -2.5);
      group.add(scannerBox);

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5.4, 14, 1, true), beamMat);
      beam.position.set(barCenterX, 2.7, -2.5);
      group.add(beam);
      scanBeams.push(beam);

      // Pivoting Boom Barrier Arm (hinged at x + 0.75)
      const armPivot = new THREE.Group();
      armPivot.position.set(x + 0.72, 1.18, 1.2);

      const barMesh = new THREE.Group();
      barMesh.position.set(barWidth * 0.5, 0, 0);

      const pole = new THREE.Mesh(
        new THREE.BoxGeometry(barWidth, 0.22, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xff5e1a, emissive: 0xff3d00, emissiveIntensity: 0.45 })
      );
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(barWidth * 0.5, 0.24, 0.24),
        new THREE.MeshBasicMaterial({ color: 0xf8fafc })
      );
      barMesh.add(pole, stripe);
      armPivot.add(barMesh);
      group.add(armPivot);

      barriers.push({
        mesh: armPivot,
        barMesh,
        localX: barCenterX,
        width: barWidth,
        hit: false,
        lifted: false,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        flyTimer: 0,
      });
    }
  }

  return { group, barriers, signalMats, scanBeams };
}

export function createRampMesh(type, widthOverride = null) {
  const isBarrel = type === 'barrel';
  const width = widthOverride || (isBarrel ? 5.2 : 6.4);
  const length = isBarrel ? 12.5 : 10.5;
  const height = isBarrel ? 3.2 : 2.4;

  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x172033,
    metalness: 0.55,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isBarrel ? 0xd946ef : 0x00f0ff,
    emissive: isBarrel ? 0xc026d3 : 0x00d9ff,
    emissiveIntensity: 1.9,
  });

  const deckGeo = new THREE.PlaneGeometry(width, length, 2, 8);
  deckGeo.rotateX(-Math.PI / 2);
  const posAttr = deckGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const t = (z + length * 0.5) / length;
    let y = Math.pow(t, 1.35) * height;
    if (isBarrel) {
      const sideFactor = (x + width * 0.5) / width;
      y += t * sideFactor * 1.45;
    }
    posAttr.setY(i, y + 0.08);
  }
  deckGeo.computeVertexNormals();
  group.add(new THREE.Mesh(deckGeo, bodyMat));

  for (const s of [-width * 0.48, width * 0.48]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, length), trimMat);
    rail.position.set(s, height * 0.52, 0);
    rail.rotation.x = -Math.atan2(height, length);
    group.add(rail);
  }

  const lip = new THREE.Mesh(new THREE.BoxGeometry(width, 0.28, 0.35), trimMat);
  lip.position.set(0, height + (isBarrel ? 0.5 : 0.1), length * 0.5);
  group.add(lip);

  return { group, type, width, length, height };
}

export function createNitroBottleMesh(kind = 'blue') {
  const isLarge = kind === 'yellow';
  const group = new THREE.Group();
  const colorHex = isLarge ? 0xfacc15 : 0x00f0ff;
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 1.8,
    metalness: 0.4,
    roughness: 0.2,
  });

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(isLarge ? 0.44 : 0.34, isLarge ? 0.44 : 0.34, isLarge ? 1.35 : 1.05, 12),
    mat
  );
  body.rotation.z = 0.28;
  group.add(body);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 0.28, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.9 })
  );
  cap.position.set(-0.2, isLarge ? 0.74 : 0.58, 0);
  cap.rotation.z = 0.28;
  group.add(cap);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(isLarge ? 0.98 : 0.74, 0.05, 8, 20),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.68 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.65;
  group.add(ring);

  return group;
}

export function createPalmTreeMesh() {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.42, 7.5, 7),
    new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.9 })
  );
  trunk.position.y = 3.75;
  trunk.rotation.z = (Math.random() - 0.5) * 0.14;
  group.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.6, 5), leafMat);
    leaf.position.set(0, 7.4, 0);
    leaf.rotation.z = Math.PI * 0.42;
    leaf.rotation.y = (i / 6) * Math.PI * 2;
    group.add(leaf);
  }
  return group;
}

export function createSpikeStripMesh(width = 14) {
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.12, 0.65),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xef4444, emissiveIntensity: 0.75 })
  );
  base.position.y = 0.08;
  group.add(base);

  const spikeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 });
  const count = Math.floor(width / 0.8);
  for (let i = 0; i < count; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), spikeMat);
    spike.position.set(-width * 0.48 + i * 0.8, 0.24, 0);
    group.add(spike);
  }
  return group;
}

export function createSkyEnvironment(scene, isMobile = false) {
  const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 1.15);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.8);
  const lightOffset = new THREE.Vector3(140, 230, 120);
  dirLight.position.copy(lightOffset);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
  dirLight.shadow.bias = -0.0005;
  dirLight.shadow.camera.near = 20;
  dirLight.shadow.camera.far = 650;
  const d = 160;
  dirLight.shadow.camera.left = -d;
  dirLight.shadow.camera.right = d;
  dirLight.shadow.camera.top = d;
  dirLight.shadow.camera.bottom = -d;
  scene.add(dirLight);
  scene.add(dirLight.target);

  const skyUniforms = {
    topColor: { value: new THREE.Color(0x0284c7) },
    bottomColor: { value: new THREE.Color(0xbae6fd) },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = clamp(h * 1.4 + 0.15, 0.0, 1.0);
        gl_FragColor = vec4(mix(bottomColor, topColor, pow(t, 0.75)), 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(2200, 24, 16), skyMat);
  scene.add(skyDome);

  // Sun / Moon orb + Halo + Night Starfield anchored to skyDome
  const sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xfff7d6, fog: false });
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(58, 16, 12), sunDiscMat);
  sunDisc.position.set(520, 620, 1450);
  skyDome.add(sunDisc);

  const sunHaloMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const sunHalo = new THREE.Mesh(new THREE.SphereGeometry(125, 16, 12), sunHaloMat);
  sunDisc.add(sunHalo);

  // Starfield for Night Mode
  const starCount = isMobile ? 220 : 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.44;
    const r = 1950;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xe0f2fe, size: 6.5, transparent: true, opacity: 0.85, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.visible = false;
  skyDome.add(stars);

  const fog = new THREE.FogExp2(0xbae6fd, 0.00065);
  scene.fog = fog;

  let baseHemiInt = 1.4;
  let baseDirInt = 2.1;
  let baseFogColor = 0xbbe3ff;
  let baseFogDensity = 0.00058;

  return {
    skyDome,
    applyMode(isNight, highwayId = 'dwarka') {
      stars.visible = Boolean(isNight);
      if (isNight) {
        skyUniforms.topColor.value.setHex(0x040714);
        skyUniforms.bottomColor.value.setHex(
          highwayId === 'coastal' ? 0x2a1444 : highwayId === 'yashobhoomi' ? 0x0d213f : 0x1b103f
        );
        sunDisc.position.set(-480, 680, 1450);
        sunDiscMat.color.setHex(0xe2e8f0);
        sunHaloMat.color.setHex(0x6366f1);
        sunHaloMat.opacity = 0.25;
        baseFogColor = 0x100c29;
        baseFogDensity = 0.00105;
        hemi.color.setHex(0x6366f1);
        hemi.groundColor.setHex(0x090d16);
        baseHemiInt = 0.95;
        dirLight.color.setHex(0xa5b4fc);
        baseDirInt = 1.15;
      } else if (highwayId === 'coastal') {
        skyUniforms.topColor.value.setHex(0x3b2f6e);
        skyUniforms.bottomColor.value.setHex(0xff8c42);
        sunDisc.position.set(420, 260, 1550);
        sunDiscMat.color.setHex(0xffedd5);
        sunHaloMat.color.setHex(0xff7b00);
        sunHaloMat.opacity = 0.34;
        baseFogColor = 0xe89973;
        baseFogDensity = 0.00072;
        hemi.color.setHex(0xffd2a6);
        hemi.groundColor.setHex(0x334155);
        baseHemiInt = 1.35;
        dirLight.color.setHex(0xffb86c);
        baseDirInt = 2.0;
      } else if (highwayId === 'yashobhoomi') {
        skyUniforms.topColor.value.setHex(0x0265c9);
        skyUniforms.bottomColor.value.setHex(0xcbe8ff);
        sunDisc.position.set(520, 660, 1450);
        sunDiscMat.color.setHex(0xfffbeb);
        sunHaloMat.color.setHex(0xfef08a);
        sunHaloMat.opacity = 0.24;
        baseFogColor = 0xcbe8ff;
        baseFogDensity = 0.00052;
        hemi.color.setHex(0xe0f2fe);
        hemi.groundColor.setHex(0x334155);
        baseHemiInt = 1.48;
        dirLight.color.setHex(0xfff8eb);
        baseDirInt = 2.2;
      } else {
        skyUniforms.topColor.value.setHex(0x0265c9);
        skyUniforms.bottomColor.value.setHex(0xbbe3ff);
        sunDisc.position.set(520, 640, 1450);
        sunDiscMat.color.setHex(0xfffbeb);
        sunHaloMat.color.setHex(0xfef08a);
        sunHaloMat.opacity = 0.24;
        baseFogColor = 0xbbe3ff;
        baseFogDensity = 0.00055;
        hemi.color.setHex(0xe0f2fe);
        hemi.groundColor.setHex(0x334155);
        baseHemiInt = 1.45;
        dirLight.color.setHex(0xfff8eb);
        baseDirInt = 2.15;
      }
      this.setTunnelDarkening(0);
    },
    setTunnelDarkening(t) {
      const clamped = Math.max(0, Math.min(1, t));
      hemi.intensity = THREE.MathUtils.lerp(baseHemiInt, 0.32, clamped);
      dirLight.intensity = THREE.MathUtils.lerp(baseDirInt, 0.14, clamped);
      fog.color.setHex(baseFogColor).lerp(new THREE.Color(0x090d16), clamped);
      fog.density = THREE.MathUtils.lerp(baseFogDensity, 0.0023, clamped);
    },
    follow(pos) {
      skyDome.position.set(pos.x, 0, pos.z);
      dirLight.position.set(pos.x + lightOffset.x, pos.y + lightOffset.y, pos.z + lightOffset.z);
      dirLight.target.position.copy(pos);
      dirLight.target.updateMatrixWorld();
    },
  };
}
