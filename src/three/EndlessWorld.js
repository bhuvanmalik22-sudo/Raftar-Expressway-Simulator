import * as THREE from 'three';
import { getHighwayById } from '../data/highways.js';
import {
  createAsphaltTexture,
  createHighwayGantry,
  createFastagTollPlaza,
  createDwarkaTunnelSection,
  createYashobhoomiComplex,
  createMetroStationEntrance,
  createRampMesh,
  createNitroBottleMesh,
  createPalmTreeMesh,
  createSkyEnvironment,
} from './HighwayProps.js';

const CHUNK_LEN = 120;
const CHUNK_STEPS = 12;

/**
 * Infinite chunk-streaming 8-lane highway for Endless Highway Simulator.
 * Features realistic reflective asphalt, galvanized steel W-beam guardrails,
 * central concrete dividers, warm residential skyline + telecom tower (Image 5),
 * and the colorful mural-lined Dwarka Expressway Tunnel (Image 6)!
 */
export function buildEndlessWorld(scene, highwayId = 'dwarka') {
  const hw = getHighwayById(highwayId);
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const roadHalfWidth = highwayId === 'dwarka' ? 22 : highwayId === 'yashobhoomi' ? 19 : 18;
  const roadTex = createAsphaltTexture(highwayId === 'dwarka' ? 10 : 8);
  roadTex.repeat.set(1, 5);

  // Polished reflective highway asphalt
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.3,
    metalness: 0.28,
    envMapIntensity: 1.25,
    side: THREE.DoubleSide,
  });

  // Galvanized steel W-beam guardrail & white concrete divider materials
  const steelRailMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.3 });
  const dividerMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 });
  const dividerReflectMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.8 });
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const lampGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.05,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lampHaloGeo = new THREE.CircleGeometry(2.6, 12);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.92 });

  // Warm tan/peach high-rise apartment towers matching Image 5 + glass tower
  const towerDayColors = [0xd6a87c, 0xc9966b, 0x94a3b8, 0xb8865c];
  const buildingMats = towerDayColors.map(
    (col, idx) =>
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: idx === 2 ? 0x38bdf8 : 0xfbbf24,
        emissiveIntensity: 0.06,
        roughness: 0.65,
      })
  );

  let floorColor = 0x1e3a24; // Lush green roadside earth for Dwarka & Yashobhoomi
  if (highwayId === 'coastal') floorColor = 0x0369a1;
  else if (highwayId === 'yashobhoomi') floorColor = 0x173524;

  const floorPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3600, 3600),
    new THREE.MeshStandardMaterial({
      color: floorColor,
      roughness: highwayId === 'coastal' ? 0.18 : 0.92,
      metalness: highwayId === 'coastal' ? 0.65 : 0.08,
    })
  );
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.y = -2.5;
  worldGroup.add(floorPlane);

  const isMobile = typeof window !== 'undefined' && (window.innerWidth <= 920 || navigator.maxTouchPoints > 0);
  const sky = createSkyEnvironment(scene, isMobile);

  const activeChunks = new Map();
  const ramps = [];
  const nitroPickups = [];
  const props = [];
  const tollBarriers = [];
  const tollPlazas = [];

  const elevBase = highwayId === 'dwarka' ? 8 : highwayId === 'yashobhoomi' ? 3 : 0;

  // Smooth underpass tunnel dip factor (Dwarka 360m tunnel & Yashobhoomi 120m underpass connectors)
  function getTunnelFactor(z) {
    if (highwayId === 'dwarka' && z >= 360) {
      const cycle = 1080; // 9 * 120m
      const localZ = ((z % cycle) + cycle) % cycle;
      if (localZ < 440 || localZ > 880) return 0;
      if (localZ < 520) return smoothstep(440, 520, localZ);
      if (localZ > 800) return 1 - smoothstep(800, 880, localZ);
      return 1;
    }
    if (highwayId === 'yashobhoomi' && z >= 480) {
      const cycle = 960; // 8 * 120m
      const localZ = ((z % cycle) + cycle) % cycle;
      // Underpass connector at chunk 6 (localZ 720..840)
      if (localZ < 680 || localZ > 880) return 0;
      if (localZ < 735) return smoothstep(680, 735, localZ);
      if (localZ > 825) return 1 - smoothstep(825, 880, localZ);
      return 1;
    }
    return 0;
  }

  function getTunnelSlope(z) {
    const eps = 1.0;
    return (getTunnelFactor(z + eps) - getTunnelFactor(z - eps)) / (2 * eps);
  }

  function getSampleAtZ(z) {
    const curveAmp = highwayId === 'yashobhoomi' ? 72 : 58;
    const x = Math.sin(z * 0.0022) * curveAmp + Math.sin(z * 0.0009) * 28;
    const dxdz = Math.cos(z * 0.0022) * curveAmp * 0.0022 + Math.cos(z * 0.0009) * 28 * 0.0009;
    const dip = getTunnelFactor(z) * -5.8;
    const ddip = getTunnelSlope(z) * -5.8;
    const y = elevBase + Math.sin(z * 0.0032) * 2.2 + dip;
    const dydz = Math.cos(z * 0.0032) * 2.2 * 0.0032 + ddip;

    const pos = new THREE.Vector3(x, y, z);
    const tangent = new THREE.Vector3(dxdz, dydz, 1).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();
    const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();
    const yaw = Math.atan2(tangent.x, tangent.z);

    return { u: z / 1000, pos, tangent, right, normal, yaw };
  }

  function spawnChunk(idx) {
    if (activeChunks.has(idx)) return;
    const zStart = idx * CHUNK_LEN;
    const chunkGroup = new THREE.Group();
    worldGroup.add(chunkGroup);

    const chunkRamps = [];
    const chunkPickups = [];
    const chunkProps = [];
    const chunkBarriers = [];
    const chunkPlazas = [];

    const positions = [];
    const uvs = [];
    const indices = [];
    const leftPos = [];
    const leftIdx = [];
    const rightPos = [];
    const rightIdx = [];

    for (let i = 0; i <= CHUNK_STEPS; i++) {
      const z = zStart + (i / CHUNK_STEPS) * CHUNK_LEN;
      const s = getSampleAtZ(z);
      const vCoord = i / CHUNK_STEPS;
      const lp = s.pos.clone().addScaledVector(s.right, -roadHalfWidth);
      const rp = s.pos.clone().addScaledVector(s.right, roadHalfWidth);

      positions.push(lp.x, lp.y, lp.z, rp.x, rp.y, rp.z);
      uvs.push(0, vCoord, 1, vCoord);

      const lcOut = s.pos.clone().addScaledVector(s.right, -(roadHalfWidth + 0.55)).add(new THREE.Vector3(0, 0.85, 0));
      leftPos.push(lp.x, lp.y, lp.z, lcOut.x, lcOut.y, lcOut.z);

      const rcOut = s.pos.clone().addScaledVector(s.right, roadHalfWidth + 0.55).add(new THREE.Vector3(0, 0.85, 0));
      rightPos.push(rp.x, rp.y, rp.z, rcOut.x, rcOut.y, rcOut.z);

      if (i < CHUNK_STEPS) {
        const a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1;
        indices.push(a, b, c, b, d, c);
        leftIdx.push(a, c, b, b, c, d);
        rightIdx.push(a, b, c, b, d, c);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    chunkGroup.add(roadMesh);

    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.Float32BufferAttribute(leftPos, 3));
    lGeo.setIndex(leftIdx);
    lGeo.computeVertexNormals();
    chunkGroup.add(new THREE.Mesh(lGeo, steelRailMat));

    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rightPos, 3));
    rGeo.setIndex(rightIdx);
    rGeo.computeVertexNormals();
    chunkGroup.add(new THREE.Mesh(rGeo, steelRailMat));

    const midS = getSampleAtZ(zStart + CHUNK_LEN * 0.5);
    const mod9 = ((idx % 9) + 9) % 9;
    const mod8 = ((idx % 8) + 8) % 8;
    const isTunnelChunk =
      (highwayId === 'dwarka' && idx >= 4 && (mod9 === 4 || mod9 === 5 || mod9 === 6)) ||
      (highwayId === 'yashobhoomi' && idx >= 6 && mod8 === 6);

    if (highwayId === 'dwarka') {
      if (!isTunnelChunk) {
        // Concrete flyover support pillars below elevated deck
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(3.0, 14, 3.0), pillarMat);
        pillar.position.set(midS.pos.x, midS.pos.y - 7.2, midS.pos.z);
        pillar.rotation.y = midS.yaw;
        chunkGroup.add(pillar);
      }

      // White central concrete Jersey divider + reflective yellow/amber top strip
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.65, CHUNK_LEN), dividerMat);
      divider.position.set(midS.pos.x, midS.pos.y + 0.32, midS.pos.z);
      divider.rotation.y = midS.yaw;
      chunkGroup.add(divider);

      const dividerCap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, CHUNK_LEN), dividerReflectMat);
      dividerCap.position.set(midS.pos.x, midS.pos.y + 0.67, midS.pos.z);
      dividerCap.rotation.y = midS.yaw;
      chunkGroup.add(dividerCap);

      if (!isTunnelChunk) {
        for (const lz of [25, 85]) {
          const ls = getSampleAtZ(zStart + lz);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 7.2, 6), steelRailMat);
          pole.position.set(ls.pos.x, ls.pos.y + 3.6, ls.pos.z);
          const armCross = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 0.18), steelRailMat);
          armCross.position.set(ls.pos.x, ls.pos.y + 7.2, ls.pos.z);
          armCross.rotation.y = ls.yaw;
          const lampR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.32), lampBulbMat);
          const lampL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.32), lampBulbMat);
          const rOff = ls.pos.clone().addScaledVector(ls.right, 2.1);
          const lOff = ls.pos.clone().addScaledVector(ls.right, -2.1);
          lampR.position.set(rOff.x, ls.pos.y + 7.12, rOff.z);
          lampL.position.set(lOff.x, ls.pos.y + 7.12, lOff.z);
          lampR.rotation.y = ls.yaw;
          lampL.rotation.y = ls.yaw;
          const haloR = new THREE.Mesh(lampHaloGeo, lampGlowMat);
          haloR.position.set(rOff.x, ls.pos.y + 7.05, rOff.z);
          haloR.rotation.x = Math.PI / 2;
          const haloL = new THREE.Mesh(lampHaloGeo, lampGlowMat);
          haloL.position.set(lOff.x, ls.pos.y + 7.05, lOff.z);
          haloL.rotation.x = Math.PI / 2;
          chunkGroup.add(pole, armCross, lampR, lampL, haloR, haloL);
        }

        for (const side of [-1, 1]) {
          const treePos = midS.pos.clone().addScaledVector(midS.right, side * (roadHalfWidth + 6));
          const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(4.2, 0), treeMat);
          canopy.position.set(treePos.x, treePos.y + 1.5, treePos.z);
          chunkGroup.add(canopy);

          const bx = midS.pos.x + side * (roadHalfWidth + 38 + Math.random() * 44);
          const h = 55 + Math.random() * 125;
          const bMat = buildingMats[Math.abs(idx + (side > 0 ? 1 : 0)) % buildingMats.length];
          const tower = new THREE.Mesh(new THREE.BoxGeometry(24, h, 24), bMat);
          tower.position.set(bx, h * 0.5 - 3, midS.pos.z);
          chunkGroup.add(tower);
        }

        if (idx % 4 === 2) {
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.4, 95, 6), steelRailMat);
          mast.position.set(midS.pos.x - 95, 45, midS.pos.z);
          chunkGroup.add(mast);
        }
      } else {
        // Long 360m Dwarka Expressway Underpass Tunnel aligned to slope!
        const startS = getSampleAtZ(zStart);
        const endS = getSampleAtZ(zStart + CHUNK_LEN);
        const tunnel = createDwarkaTunnelSection(roadHalfWidth, CHUNK_LEN);
        tunnel.position.copy(startS.pos);
        tunnel.lookAt(endS.pos);
        chunkGroup.add(tunnel);
      }

      // Indian NHAI Gantry Sign
      if (idx > 0 && idx % 3 === 0 && !isTunnelChunk) {
        const gantry = createHighwayGantry(
          roadHalfWidth,
          hw.gantryTexts[Math.abs(idx / 3) % hw.gantryTexts.length],
          0x00f0ff
        );
        gantry.position.copy(midS.pos);
        gantry.rotation.y = midS.yaw;
        chunkGroup.add(gantry);
      }

      // FASTag Toll Plaza every 9 chunks (on open expressway at mod9 === 2)
      if (idx >= 2 && mod9 === 2) {
        const plaza = createFastagTollPlaza(roadHalfWidth);
        plaza.group.position.copy(midS.pos);
        plaza.group.rotation.y = midS.yaw;
        chunkGroup.add(plaza.group);

        const plazaObj = {
          zPos: midS.pos.z,
          pos: midS.pos.clone(),
          scanned: false,
          violated: false,
          scanFlashTimer: 0,
          gateOpenProgress: 0,
          signalMats: plaza.signalMats,
          scanBeams: plaza.scanBeams,
          barriers: [],
        };

        for (const b of plaza.barriers) {
          const worldPos = midS.pos
            .clone()
            .addScaledVector(midS.right, b.localX)
            .addScaledVector(midS.tangent, 1.2);
          const barObj = { ...b, worldPos, flyTimer: 0, plaza: plazaObj };
          plazaObj.barriers.push(barObj);
          chunkBarriers.push(barObj);
          tollBarriers.push(barObj);
        }
        chunkPlazas.push(plazaObj);
        tollPlazas.push(plazaObj);
      }
    } else if (highwayId === 'yashobhoomi') {
      // Concrete curb-lined central median with manicured shrubs & dual-arm LED streetlamps
      const medianBase = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.56, CHUNK_LEN), dividerMat);
      medianBase.position.set(midS.pos.x, midS.pos.y + 0.28, midS.pos.z);
      medianBase.rotation.y = midS.yaw;
      chunkGroup.add(medianBase);

      const medianTurf = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.14, CHUNK_LEN),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 })
      );
      medianTurf.position.set(midS.pos.x, midS.pos.y + 0.6, midS.pos.z);
      medianTurf.rotation.y = midS.yaw;
      chunkGroup.add(medianTurf);

      if (!isTunnelChunk) {
        for (const lz of [20, 60, 100]) {
          const ls = getSampleAtZ(zStart + lz);
          const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 5), treeMat);
          shrub.position.set(ls.pos.x, ls.pos.y + 0.85, ls.pos.z);
          chunkGroup.add(shrub);

          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.6, 6), steelRailMat);
          pole.position.set(ls.pos.x, ls.pos.y + 3.8, ls.pos.z);
          const ledBar = new THREE.Mesh(
            new THREE.BoxGeometry(5.4, 0.14, 0.28),
            new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
          );
          ledBar.position.set(ls.pos.x, ls.pos.y + 7.6, ls.pos.z);
          ledBar.rotation.y = ls.yaw;
          chunkGroup.add(pole, ledBar);
        }

        // Iconic Yashobhoomi (IICC) curved glass-and-steel convention complex on right side
        if (idx >= 1 && idx % 4 === 1) {
          const yComplex = createYashobhoomiComplex();
          const cPos = midS.pos.clone().addScaledVector(midS.right, -(roadHalfWidth + 32));
          yComplex.group.position.set(cPos.x, cPos.y - 1.2, cPos.z);
          yComplex.group.rotation.y = midS.yaw;
          chunkGroup.add(yComplex.group);
        }

        // Airport Express Metro Station Entrance & Viaduct Arch
        if (idx >= 2 && idx % 4 === 3) {
          const metro = createMetroStationEntrance();
          const mPos = midS.pos.clone().addScaledVector(midS.right, roadHalfWidth + 18);
          metro.position.set(mPos.x, mPos.y - 0.5, mPos.z);
          metro.rotation.y = midS.yaw + Math.PI;
          chunkGroup.add(metro);
        }

        // Overhead directional gantry signs ("Yashobhoomi IICC", "Dwarka Sector 25", "IGI Airport")
        if (idx >= 1 && idx % 2 === 0) {
          const gantry = createHighwayGantry(
            roadHalfWidth,
            hw.gantryTexts[Math.abs(idx / 2) % hw.gantryTexts.length],
            0x38bdf8
          );
          gantry.position.copy(midS.pos);
          gantry.rotation.y = midS.yaw;
          chunkGroup.add(gantry);
        }

        // FASTag Toll Plaza every 8 chunks at mod8 === 2
        if (idx >= 2 && mod8 === 2) {
          const plaza = createFastagTollPlaza(roadHalfWidth);
          plaza.group.position.copy(midS.pos);
          plaza.group.rotation.y = midS.yaw;
          chunkGroup.add(plaza.group);

          const plazaObj = {
            zPos: midS.pos.z,
            pos: midS.pos.clone(),
            scanned: false,
            violated: false,
            scanFlashTimer: 0,
            gateOpenProgress: 0,
            signalMats: plaza.signalMats,
            scanBeams: plaza.scanBeams,
            barriers: [],
          };

          for (const b of plaza.barriers) {
            const worldPos = midS.pos
              .clone()
              .addScaledVector(midS.right, b.localX)
              .addScaledVector(midS.tangent, 1.2);
            const barObj = { ...b, worldPos, flyTimer: 0, plaza: plazaObj };
            plazaObj.barriers.push(barObj);
            chunkBarriers.push(barObj);
            tollBarriers.push(barObj);
          }
          chunkPlazas.push(plazaObj);
          tollPlazas.push(plazaObj);
        }
      } else {
        // Underpass connector tunnel
        const startS = getSampleAtZ(zStart);
        const endS = getSampleAtZ(zStart + CHUNK_LEN);
        const tunnel = createDwarkaTunnelSection(roadHalfWidth, CHUNK_LEN);
        tunnel.position.copy(startS.pos);
        tunnel.lookAt(endS.pos);
        chunkGroup.add(tunnel);
      }
    } else if (highwayId === 'coastal') {
      // Central concrete median barrier + reflective trim + dual coastal streetlights
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, CHUNK_LEN), dividerMat);
      divider.position.set(midS.pos.x, midS.pos.y + 0.31, midS.pos.z);
      divider.rotation.y = midS.yaw;
      chunkGroup.add(divider);

      const dividerCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, CHUNK_LEN), dividerReflectMat);
      dividerCap.position.set(midS.pos.x, midS.pos.y + 0.64, midS.pos.z);
      dividerCap.rotation.y = midS.yaw;
      chunkGroup.add(dividerCap);

      for (const lz of [30, 90]) {
        const ls = getSampleAtZ(zStart + lz);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.0, 6), steelRailMat);
        pole.position.set(ls.pos.x, ls.pos.y + 3.5, ls.pos.z);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.15, 0.26), lampBulbMat);
        arm.position.set(ls.pos.x, ls.pos.y + 7.0, ls.pos.z);
        arm.rotation.y = ls.yaw;
        chunkGroup.add(pole, arm);
      }

      for (const offsetZ of [25, 85]) {
        const ps = getSampleAtZ(zStart + offsetZ);
        for (const side of [-1, 1]) {
          const palm = createPalmTreeMesh();
          const pPos = ps.pos.clone().addScaledVector(ps.right, side * (roadHalfWidth + 4.5));
          palm.position.set(pPos.x, pPos.y - 0.5, pPos.z);
          chunkGroup.add(palm);
        }
      }
    } else if (highwayId === 'canyon') {
      for (const side of [-1, 1]) {
        const h = 38 + Math.random() * 80;
        const mesa = new THREE.Mesh(new THREE.CylinderGeometry(18, 30, h, 7), rockMat);
        const mPos = midS.pos.clone().addScaledVector(midS.right, side * (roadHalfWidth + 32 + Math.random() * 20));
        mesa.position.set(mPos.x, h * 0.5 - 3, mPos.z);
        chunkGroup.add(mesa);
      }
      if (idx > 0 && idx % 5 === 0) {
        for (let k = 0; k < 4; k++) {
          const ts = getSampleAtZ(zStart + 20 + k * 22);
          const arch = new THREE.Mesh(new THREE.TorusGeometry(roadHalfWidth + 3.5, 2.2, 7, 14, Math.PI), rockMat);
          arch.position.copy(ts.pos);
          arch.rotation.y = ts.yaw;
          chunkGroup.add(arch);
        }
      }
    }

    // Ramps (avoid toll plaza, tunnel chunks & central median)
    const isTollChunk = (highwayId === 'dwarka' && idx >= 2 && mod9 === 2) || (highwayId === 'yashobhoomi' && idx >= 2 && mod8 === 2);
    if (idx > 0 && !isTollChunk && !isTunnelChunk && idx % 2 === 1) {
      const rType = idx % 4 === 3 ? 'barrel' : 'flat';
      const rampLanes = [6.6, -6.6, 11.0, -11.0];
      const lat = rampLanes[Math.abs(idx) % rampLanes.length];
      const rs = getSampleAtZ(zStart + 45);
      const rBuilt = createRampMesh(rType);
      const worldPos = rs.pos.clone().addScaledVector(rs.right, lat);
      rBuilt.group.position.copy(worldPos);
      rBuilt.group.rotation.y = rs.yaw;
      chunkGroup.add(rBuilt.group);
      const rampObj = {
        type: rType,
        route: 'main',
        mesh: rBuilt.group,
        worldPos,
        tangent: rs.tangent.clone(),
        width: rBuilt.width,
        length: rBuilt.length,
        height: rBuilt.height,
      };
      chunkRamps.push(rampObj);
      ramps.push(rampObj);
    }

    // Nitro Bottles (cleanly placed in right & left lanes, away from central median)
    if (idx >= 1) {
      const kind = idx % 3 === 0 ? 'yellow' : 'blue';
      const nitroLanes = [4.8, -4.8, 9.2, -9.2, 13.5, -13.5];
      const lat = Math.max(-(roadHalfWidth - 3), Math.min(roadHalfWidth - 3, nitroLanes[Math.abs(idx) % nitroLanes.length]));
      const bs = getSampleAtZ(zStart + 85);
      const basePos = bs.pos.clone().addScaledVector(bs.right, lat);
      basePos.y += 1.25;
      const mesh = createNitroBottleMesh(kind);
      mesh.position.copy(basePos);
      chunkGroup.add(mesh);
      const bottleObj = {
        kind,
        route: 'main',
        amount: kind === 'yellow' ? 45 : 22,
        mesh,
        basePos,
        baseY: basePos.y,
        active: true,
        respawnTimer: 0,
      };
      chunkPickups.push(bottleObj);
      nitroPickups.push(bottleObj);
    }

    // Roadside Cones
    if (idx >= 1 && !isTunnelChunk) {
      const cs = getSampleAtZ(zStart + 65);
      const side = idx % 2 === 0 ? 1 : -1;
      const cPos = cs.pos.clone().addScaledVector(cs.right, side * (roadHalfWidth - 2.6));
      cPos.y += 0.52;
      const coneMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 1.05, 10),
        new THREE.MeshStandardMaterial({ color: 0xff6b00, emissive: 0xff4500, emissiveIntensity: 0.55 })
      );
      coneMesh.position.copy(cPos);
      chunkGroup.add(coneMesh);
      const coneObj = {
        mesh: coneMesh,
        homePos: cPos.clone(),
        homeRot: coneMesh.rotation.clone(),
        hit: false,
        flyTimer: 0,
        respawnTimer: 0,
        vel: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
      };
      chunkProps.push(coneObj);
      props.push(coneObj);
    }

    activeChunks.set(idx, {
      group: chunkGroup,
      chunkRamps,
      chunkPickups,
      chunkProps,
      chunkBarriers,
      chunkPlazas,
    });
  }

  function despawnChunk(idx) {
    const ch = activeChunks.get(idx);
    if (!ch) return;
    worldGroup.remove(ch.group);
    removeItems(ramps, ch.chunkRamps);
    removeItems(nitroPickups, ch.chunkPickups);
    removeItems(props, ch.chunkProps);
    removeItems(tollBarriers, ch.chunkBarriers);
    removeItems(tollPlazas, ch.chunkPlazas);
    activeChunks.delete(idx);
  }

  for (let i = -1; i <= 6; i++) spawnChunk(i);

  const worldApi = {
    isEndless: true,
    isNight: false,
    highwayId,
    worldGroup,
    roadHalfWidth,
    splitHalfWidth: 10,
    ramps,
    nitroPickups,
    props,
    tollBarriers,
    tollPlazas,
    getSampleAt: (_route, u) => getSampleAtZ(u * 1000),
    getSampleAtZ,
    getTunnelFactor,
    closestPointOnRoute(pos) {
      const sample = getSampleAtZ(pos.z);
      const diff = new THREE.Vector3().subVectors(pos, sample.pos);
      return {
        sample,
        lateral: diff.dot(sample.right),
        forwardDelta: diff.dot(sample.tangent),
        distSq: diff.lengthSq(),
      };
    },
    setDayNight(isNight) {
      worldApi.isNight = Boolean(isNight);
      sky.applyMode(isNight, highwayId);
      lampGlowMat.opacity = isNight ? 0.34 : 0.04;
      if (highwayId === 'dwarka' || highwayId === 'yashobhoomi') {
        floorPlane.material.color.setHex(isNight ? 0x070b14 : 0x1e3a24);
      }
      for (let i = 0; i < buildingMats.length; i++) {
        buildingMats[i].emissiveIntensity = isNight ? 0.95 : 0.06;
        buildingMats[i].color.setHex(isNight ? 0x101829 : towerDayColors[i]);
      }
    },
    update(dt, time, playerPos) {
      if (playerPos) {
        sky.follow(playerPos);
        sky.setTunnelDarkening(getTunnelFactor(playerPos.z));
        floorPlane.position.set(playerPos.x, -9.5, playerPos.z);

        const curIdx = Math.floor(playerPos.z / CHUNK_LEN);
        for (let i = curIdx - 1; i <= curIdx + 6; i++) spawnChunk(i);
        for (const existingIdx of activeChunks.keys()) {
          if (existingIdx < curIdx - 2) despawnChunk(existingIdx);
        }
      }

      for (const p of nitroPickups) {
        if (p.active) {
          p.mesh.rotation.y = time * 2.6;
          p.mesh.position.y = p.baseY + Math.sin(time * 4 + p.basePos.x) * 0.22;
        }
      }
      animateFlying(props, dt);
      animateFlying(tollBarriers, dt);

      // Animate FASTag toll plaza gate lifting & RFID scanner pulse
      for (const plaza of tollPlazas) {
        if (plaza.scanned && plaza.gateOpenProgress < 1) {
          plaza.gateOpenProgress = Math.min(1, plaza.gateOpenProgress + dt * 3.8);
          for (const b of plaza.barriers) {
            if (!b.hit) b.mesh.rotation.z = plaza.gateOpenProgress * 1.35;
          }
        }
        if (plaza.scanFlashTimer > 0) {
          plaza.scanFlashTimer -= dt;
          const pulse = Math.max(0.12, Math.sin(plaza.scanFlashTimer * 24) * 0.4 + 0.4);
          for (const beam of plaza.scanBeams) {
            beam.material.color.setHex(0x22c55e);
            beam.material.opacity = pulse;
          }
        }
      }
    },
  };
  return worldApi;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function animateFlying(list, dt) {
  for (const item of list) {
    if (!item.hit || item.flyTimer <= 0) continue;
    item.flyTimer -= dt;
    item.vel.y -= 26 * dt;
    item.mesh.position.addScaledVector(item.vel, dt);
    item.mesh.rotation.x += item.angVel.x * dt;
    item.mesh.rotation.z += item.angVel.z * dt;
    if (item.flyTimer <= 0) item.mesh.visible = false;
  }
}

function removeItems(arr, toRemove) {
  if (!toRemove || toRemove.length === 0) return;
  const set = new Set(toRemove);
  for (let i = arr.length - 1; i >= 0; i--) {
    if (set.has(arr[i])) arr.splice(i, 1);
  }
}
