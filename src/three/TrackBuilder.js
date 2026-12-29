import * as THREE from 'three';
import { getHighwayById } from '../data/highways.js';
import {
  createAsphaltTexture,
  createHighwayGantry,
  createFastagTollPlaza,
  createRampMesh,
  createNitroBottleMesh,
  createPalmTreeMesh,
  createSkyEnvironment,
} from './HighwayProps.js';

const MAIN_SAMPLES = 900;
const SPLIT_SAMPLES = 220;

/**
 * Builds a 3-lap closed circuit track themed to Dwarka Expressway,
 * Sunset Coastal Highway, or Desert Canyon Freeway.
 */
export function buildCircuitTrack(scene, highwayId = 'dwarka') {
  const hw = getHighwayById(highwayId);
  const trackGroup = new THREE.Group();
  scene.add(trackGroup);

  const elevBase = highwayId === 'dwarka' ? 8 : 0;
  const mainControlPoints = [
    new THREE.Vector3(0, elevBase, 0),
    new THREE.Vector3(0, elevBase, 280),
    new THREE.Vector3(75, elevBase + 5, 510),
    new THREE.Vector3(260, elevBase + 12, 640),
    new THREE.Vector3(480, elevBase + 6, 580),
    new THREE.Vector3(630, elevBase, 400),
    new THREE.Vector3(670, elevBase, 150),
    new THREE.Vector3(600, elevBase + 10, -130),
    new THREE.Vector3(430, elevBase + 14, -360),
    new THREE.Vector3(170, elevBase + 5, -490),
    new THREE.Vector3(-130, elevBase, -510),
    new THREE.Vector3(-360, elevBase + 7, -370),
    new THREE.Vector3(-440, elevBase + 12, -140),
    new THREE.Vector3(-340, elevBase + 5, 80),
    new THREE.Vector3(-160, elevBase, -120),
    new THREE.Vector3(-10, elevBase, -240),
  ];

  const mainCurve = new THREE.CatmullRomCurve3(mainControlPoints, true, 'catmullrom', 0.45);
  const mainLength = mainCurve.getLength();
  const mainTable = sampleCurve(mainCurve, MAIN_SAMPLES, true);

  // Skyway Split Shortcut from u=0.355 to u=0.515
  const splitStartPos = mainCurve.getPointAt(0.355);
  const splitEndPos = mainCurve.getPointAt(0.515);
  const splitCurve = new THREE.CatmullRomCurve3(
    [
      mainCurve.getPointAt(0.35),
      splitStartPos,
      splitStartPos.clone().lerp(splitEndPos, 0.32).add(new THREE.Vector3(-135, 11, -35)),
      splitStartPos.clone().lerp(splitEndPos, 0.68).add(new THREE.Vector3(-130, 14, 15)),
      splitEndPos,
      mainCurve.getPointAt(0.52),
    ],
    false,
    'catmullrom',
    0.4
  );
  const splitTable = sampleCurve(splitCurve, SPLIT_SAMPLES, false);

  const roadHalfWidth = 16; // Wide 8-lane expressway
  const splitHalfWidth = 10;

  const roadTexture = createAsphaltTexture(8);
  roadTexture.repeat.set(1, Math.round(mainLength / 28));
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTexture,
    roughness: 0.7,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });

  const splitTex = roadTexture.clone();
  splitTex.needsUpdate = true;
  splitTex.repeat.set(1, 22);
  const splitRoadMat = new THREE.MeshStandardMaterial({
    map: splitTex,
    roughness: 0.65,
    metalness: 0.16,
    side: THREE.DoubleSide,
  });

  const mainRibbon = createRoadRibbon(mainTable, roadHalfWidth, true);
  const mainRoadMesh = new THREE.Mesh(mainRibbon.roadGeo, roadMat);
  mainRoadMesh.receiveShadow = true;
  trackGroup.add(mainRoadMesh);

  const edgeColor1 = highwayId === 'coastal' ? 0xff7b00 : highwayId === 'canyon' ? 0xfacc15 : 0x00f0ff;
  const edgeColor2 = highwayId === 'coastal' ? 0x38bdf8 : highwayId === 'canyon' ? 0xff5e1a : 0xff2e93;

  const curbMat1 = new THREE.MeshStandardMaterial({
    color: edgeColor1,
    emissive: edgeColor1,
    emissiveIntensity: 1.5,
    side: THREE.DoubleSide,
  });
  const curbMat2 = new THREE.MeshStandardMaterial({
    color: edgeColor2,
    emissive: edgeColor2,
    emissiveIntensity: 1.4,
    side: THREE.DoubleSide,
  });

  trackGroup.add(new THREE.Mesh(mainRibbon.leftCurbGeo, curbMat1));
  trackGroup.add(new THREE.Mesh(mainRibbon.rightCurbGeo, curbMat2));

  const splitRibbon = createRoadRibbon(splitTable, splitHalfWidth, false);
  trackGroup.add(new THREE.Mesh(splitRibbon.roadGeo, splitRoadMat));
  const splitEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.7,
    side: THREE.DoubleSide,
  });
  trackGroup.add(new THREE.Mesh(splitRibbon.leftCurbGeo, splitEdgeMat));
  trackGroup.add(new THREE.Mesh(splitRibbon.rightCurbGeo, splitEdgeMat));

  // Start / Finish Gantry
  addStartFinishGantry(trackGroup, getSampleAt(mainTable, 0), roadHalfWidth, edgeColor1);

  // Overhead Indian / Highway Gantry Signs
  const gantryUs = [0.06, 0.24, 0.60, 0.82];
  for (let i = 0; i < gantryUs.length; i++) {
    const s = getSampleAt(mainTable, gantryUs[i]);
    const signSpec = hw.gantryTexts[i % hw.gantryTexts.length];
    const gantry = createHighwayGantry(roadHalfWidth, signSpec, edgeColor1);
    gantry.position.copy(s.pos);
    gantry.rotation.y = s.yaw;
    trackGroup.add(gantry);
  }

  // Dwarka FASTag Toll Plazas with smashable boom barriers!
  const tollBarriers = [];
  if (highwayId === 'dwarka') {
    for (const tu of [0.14, 0.72]) {
      const s = getSampleAt(mainTable, tu);
      const plaza = createFastagTollPlaza(roadHalfWidth);
      plaza.group.position.copy(s.pos);
      plaza.group.rotation.y = s.yaw;
      trackGroup.add(plaza.group);

      const rightVec = s.right.clone();
      const fwdVec = s.tangent.clone();
      for (const b of plaza.barriers) {
        const worldPos = s.pos
          .clone()
          .addScaledVector(rightVec, b.localX)
          .addScaledVector(fwdVec, 1.2);
        tollBarriers.push({
          ...b,
          worldPos,
          homeLocalPos: b.mesh.position.clone(),
          homeRot: b.mesh.rotation.clone(),
          respawnTimer: 0,
        });
      }
    }
  }

  // Theme Scenery (Ground/Ocean, Pillars, Skyline, Palms, Canyon Cliffs & Tunnels)
  const buildingMats = addThemedScenery(trackGroup, mainTable, roadHalfWidth, highwayId);

  // Ramps (Barrel Roll & Flat Jump)
  const ramps = [];
  const rampDefs = [
    { route: 'main', u: 0.085, lateral: 5.5, type: 'flat' },
    { route: 'main', u: 0.19, lateral: -5.5, type: 'barrel' },
    { route: 'main', u: 0.29, lateral: 0.0, type: 'flat' },
    { route: 'split', u: 0.36, lateral: 0.0, type: 'barrel' },
    { route: 'split', u: 0.68, lateral: 0.0, type: 'flat' },
    { route: 'main', u: 0.43, lateral: 6.0, type: 'flat' },
    { route: 'main', u: 0.57, lateral: -5.0, type: 'barrel' },
    { route: 'main', u: 0.67, lateral: 4.5, type: 'flat' },
    { route: 'main', u: 0.80, lateral: -4.5, type: 'barrel' },
    { route: 'main', u: 0.92, lateral: 0.0, type: 'flat' },
  ];

  for (const rd of rampDefs) {
    const table = rd.route === 'split' ? splitTable : mainTable;
    const s = getSampleAt(table, rd.u);
    const rBuilt = createRampMesh(rd.type);
    const worldPos = s.pos.clone().addScaledVector(s.right, rd.lateral);
    rBuilt.group.position.copy(worldPos);
    rBuilt.group.rotation.y = s.yaw;
    trackGroup.add(rBuilt.group);
    ramps.push({
      type: rd.type,
      route: rd.route,
      mesh: rBuilt.group,
      worldPos,
      tangent: s.tangent.clone(),
      width: rBuilt.width,
      length: rBuilt.length,
      height: rBuilt.height,
    });
  }

  // Nitro Bottles
  const nitroPickups = [];
  const bottleDefs = [
    { route: 'main', u: 0.04, lateral: -4, kind: 'blue' },
    { route: 'main', u: 0.10, lateral: 5.5, kind: 'yellow' },
    { route: 'main', u: 0.16, lateral: 5, kind: 'blue' },
    { route: 'main', u: 0.23, lateral: -5, kind: 'blue' },
    { route: 'main', u: 0.32, lateral: 0, kind: 'yellow' },
    { route: 'split', u: 0.22, lateral: 0, kind: 'yellow' },
    { route: 'split', u: 0.52, lateral: 0, kind: 'yellow' },
    { route: 'split', u: 0.82, lateral: 0, kind: 'blue' },
    { route: 'main', u: 0.40, lateral: -5, kind: 'blue' },
    { route: 'main', u: 0.48, lateral: 5, kind: 'blue' },
    { route: 'main', u: 0.54, lateral: 0, kind: 'yellow' },
    { route: 'main', u: 0.64, lateral: -4, kind: 'blue' },
    { route: 'main', u: 0.76, lateral: 4, kind: 'yellow' },
    { route: 'main', u: 0.88, lateral: -2, kind: 'blue' },
    { route: 'main', u: 0.95, lateral: 0, kind: 'yellow' },
  ];

  for (const bd of bottleDefs) {
    const table = bd.route === 'split' ? splitTable : mainTable;
    const s = getSampleAt(table, bd.u);
    const basePos = s.pos.clone().addScaledVector(s.right, bd.lateral);
    basePos.y += 1.25;
    const mesh = createNitroBottleMesh(bd.kind);
    mesh.position.copy(basePos);
    trackGroup.add(mesh);
    nitroPickups.push({
      kind: bd.kind,
      route: bd.route,
      amount: bd.kind === 'yellow' ? 45 : 22,
      mesh,
      basePos,
      baseY: basePos.y,
      active: true,
      respawnTimer: 0,
    });
  }

  // Destructible Roadside Props
  const props = [];
  const propSpots = [0.05, 0.11, 0.21, 0.26, 0.33, 0.45, 0.55, 0.63, 0.70, 0.78, 0.86, 0.90];
  for (let idx = 0; idx < propSpots.length; idx++) {
    const s = getSampleAt(mainTable, propSpots[idx]);
    const side = idx % 2 === 0 ? 1 : -1;
    for (let c = 0; c < 3; c++) {
      const subS = getSampleAt(mainTable, (propSpots[idx] + c * 0.003) % 1);
      const cone = createConeProp(subS, side * (roadHalfWidth - 2.4 - c * 0.5));
      trackGroup.add(cone.mesh);
      props.push(cone);
    }
  }

  const sky = createSkyEnvironment(scene);

  return {
    isEndless: false,
    highwayId,
    trackGroup,
    mainTable,
    splitTable,
    mainLength,
    roadHalfWidth,
    splitHalfWidth,
    splitEntryU: 0.355,
    splitExitU: 0.515,
    ramps,
    nitroPickups,
    props,
    tollBarriers,
    roadblocks: [],
    spikeStrips: [],
    getSampleAt: (route, u) => getSampleAt(route === 'split' ? splitTable : mainTable, u),
    closestPointOnRoute(pos, route, hintU = null) {
      const table = route === 'split' ? splitTable : mainTable;
      return findClosestSample(pos, table, route !== 'split', hintU);
    },
    setDayNight(isNight) {
      sky.applyMode(isNight, highwayId);
      for (const bm of buildingMats) {
        bm.emissiveIntensity = isNight ? 1.15 : 0.15;
      }
    },
    update(dt, time, playerPos) {
      if (playerPos) sky.follow(playerPos);

      for (const p of nitroPickups) {
        if (!p.active) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            p.active = true;
            p.mesh.visible = true;
          }
        } else {
          p.mesh.rotation.y = time * 2.6;
          p.mesh.position.y = p.baseY + Math.sin(time * 4 + p.basePos.x) * 0.22;
        }
      }

      animateSmashedList(props, dt);
      animateTollBarriers(tollBarriers, dt);
    },
  };
}

function addThemedScenery(parent, mainTable, roadHalfWidth, highwayId) {
  const buildingMats = [];

  // Base terrain / ocean
  let groundColor = 0x090d16;
  if (highwayId === 'coastal') groundColor = 0x0369a1;
  else if (highwayId === 'canyon') groundColor = 0x9a4c28;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(3800, 3800),
    new THREE.MeshStandardMaterial({
      color: groundColor,
      roughness: highwayId === 'coastal' ? 0.18 : 0.92,
      metalness: highwayId === 'coastal' ? 0.65 : 0.08,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(120, -2.5, 40);
  ground.receiveShadow = true;
  parent.add(ground);

  const samples = mainTable.samples;

  if (highwayId === 'dwarka') {
    // Concrete elevated viaduct pillars & central streetlights
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (let i = 0; i < samples.length; i += 24) {
      const s = samples[i];
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 14, 2.6), pillarMat);
      pillar.position.set(s.pos.x, s.pos.y - 7.2, s.pos.z);
      pillar.rotation.y = s.yaw;
      parent.add(pillar);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 6), pillarMat);
      pole.position.set(s.pos.x, s.pos.y + 3.1, s.pos.z);
      parent.add(pole);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 0.35), lampMat);
      bulb.position.set(s.pos.x, s.pos.y + 6.2, s.pos.z);
      bulb.rotation.y = s.yaw;
      parent.add(bulb);
    }

    // High-rise Gurugram / Dwarka skyline
    const colors = [0x00f0ff, 0xff2e93, 0xa855f7, 0xfbbf24];
    for (const c of colors) {
      buildingMats.push(
        new THREE.MeshStandardMaterial({ color: 0x101829, emissive: c, emissiveIntensity: 1.1 })
      );
    }
    for (let i = 0; i < 95; i++) {
      const x = (Math.random() - 0.5) * 1900 + 120;
      const z = (Math.random() - 0.5) * 1700 + 40;
      if (isNearTrack(x, z, samples, roadHalfWidth + 32)) continue;
      const w = 22 + Math.random() * 34;
      const h = 50 + Math.random() * 175;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), buildingMats[i % buildingMats.length]);
      tower.position.set(x, h * 0.5 - 3, z);
      parent.add(tower);
    }
  } else if (highwayId === 'coastal') {
    // Palm trees along both shoulders + coastal arches
    for (let i = 0; i < samples.length; i += 18) {
      const s = samples[i];
      for (const side of [-1, 1]) {
        const palm = createPalmTreeMesh();
        const pos = s.pos.clone().addScaledVector(s.right, side * (roadHalfWidth + 4.5));
        palm.position.set(pos.x, pos.y - 0.5, pos.z);
        parent.add(palm);
      }
    }
  } else if (highwayId === 'canyon') {
    // Sandstone cliffs + rock tunnels
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.92 });
    for (let i = 0; i < 110; i++) {
      const x = (Math.random() - 0.5) * 1900 + 120;
      const z = (Math.random() - 0.5) * 1700 + 40;
      if (isNearTrack(x, z, samples, roadHalfWidth + 28)) continue;
      const w = 26 + Math.random() * 44;
      const h = 30 + Math.random() * 95;
      const mesa = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.55, w * 0.85, h, 7), rockMat);
      mesa.position.set(x, h * 0.5 - 3, z);
      parent.add(mesa);
    }

    // Two dramatic canyon rock tunnels
    for (const tu of [0.25, 0.77]) {
      for (let seg = 0; seg < 6; seg++) {
        const s = getSampleAt(mainTable, (tu + seg * 0.004) % 1);
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(roadHalfWidth + 3.5, 2.2, 7, 14, Math.PI),
          rockMat
        );
        arch.position.copy(s.pos);
        arch.rotation.y = s.yaw;
        parent.add(arch);
      }
    }
  }

  return buildingMats;
}

function isNearTrack(x, z, samples, minDist) {
  const minSq = minDist * minDist;
  for (let j = 0; j < samples.length; j += 8) {
    const dx = x - samples[j].pos.x;
    const dz = z - samples[j].pos.z;
    if (dx * dx + dz * dz < minSq) return true;
  }
  return false;
}

function sampleCurve(curve, count, closed) {
  const samples = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const u = closed ? i / count : i / (count - 1);
    const pos = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();
    const yaw = Math.atan2(tangent.x, tangent.z);
    samples.push({ u, pos, tangent, right, normal, yaw });
  }
  return { samples, closed };
}

export function getSampleAt(tableObj, u) {
  const { samples, closed } = tableObj;
  const normU = closed ? ((u % 1) + 1) % 1 : Math.max(0, Math.min(1, u));
  const fIdx = normU * (closed ? samples.length : samples.length - 1);
  const i0 = Math.floor(fIdx) % samples.length;
  const i1 = closed ? (i0 + 1) % samples.length : Math.min(samples.length - 1, i0 + 1);
  const frac = fIdx - Math.floor(fIdx);

  const s0 = samples[i0];
  const s1 = samples[i1];

  const pos = s0.pos.clone().lerp(s1.pos, frac);
  const tangent = s0.tangent.clone().lerp(s1.tangent, frac).normalize();
  const right = s0.right.clone().lerp(s1.right, frac).normalize();
  const normal = s0.normal.clone().lerp(s1.normal, frac).normalize();
  const yaw = Math.atan2(tangent.x, tangent.z);

  return { u: normU, pos, tangent, right, normal, yaw };
}

function findClosestSample(pos, tableObj, isClosed, hintU) {
  const { samples } = tableObj;
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintU !== null && hintU !== undefined) {
    const center = Math.floor((((hintU % 1) + 1) % 1) * n);
    for (let offset = -38; offset <= 38; offset++) {
      let idx = center + offset;
      if (isClosed) idx = ((idx % n) + n) % n;
      else if (idx < 0 || idx >= n) continue;

      const dSq = pos.distanceToSquared(samples[idx].pos);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = idx;
      }
    }
    if (bestDistSq < 1800) {
      return computeOffset(pos, samples[bestIdx]);
    }
  }

  for (let i = 0; i < n; i++) {
    const dSq = pos.distanceToSquared(samples[i].pos);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  return computeOffset(pos, samples[bestIdx]);
}

function computeOffset(pos, sample) {
  const diff = new THREE.Vector3().subVectors(pos, sample.pos);
  return {
    sample,
    lateral: diff.dot(sample.right),
    forwardDelta: diff.dot(sample.tangent),
    distSq: diff.lengthSq(),
  };
}

function createRoadRibbon(tableObj, halfWidth, closed) {
  const { samples } = tableObj;
  const count = samples.length;
  const segCount = closed ? count : count - 1;

  const positions = [];
  const uvs = [];
  const indices = [];
  const leftCurbPos = [];
  const leftCurbIdx = [];
  const rightCurbPos = [];
  const rightCurbIdx = [];

  for (let i = 0; i <= segCount; i++) {
    const s = samples[i % count];
    const vCoord = i / count;
    const leftPt = s.pos.clone().addScaledVector(s.right, -halfWidth);
    const rightPt = s.pos.clone().addScaledVector(s.right, halfWidth);

    positions.push(leftPt.x, leftPt.y, leftPt.z, rightPt.x, rightPt.y, rightPt.z);
    uvs.push(0, vCoord, 1, vCoord);

    const lcOut = s.pos.clone().addScaledVector(s.right, -(halfWidth + 0.85)).add(new THREE.Vector3(0, 0.45, 0));
    leftCurbPos.push(leftPt.x, leftPt.y, leftPt.z, lcOut.x, lcOut.y, lcOut.z);

    const rcOut = s.pos.clone().addScaledVector(s.right, halfWidth + 0.85).add(new THREE.Vector3(0, 0.45, 0));
    rightCurbPos.push(rightPt.x, rightPt.y, rightPt.z, rcOut.x, rcOut.y, rcOut.z);

    if (i < segCount) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
      leftCurbIdx.push(a, c, b, b, c, d);
      rightCurbIdx.push(a, b, c, b, d, c);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
  roadGeo.computeVertexNormals();

  const leftCurbGeo = new THREE.BufferGeometry();
  leftCurbGeo.setAttribute('position', new THREE.Float32BufferAttribute(leftCurbPos, 3));
  leftCurbGeo.setIndex(leftCurbIdx);
  leftCurbGeo.computeVertexNormals();

  const rightCurbGeo = new THREE.BufferGeometry();
  rightCurbGeo.setAttribute('position', new THREE.Float32BufferAttribute(rightCurbPos, 3));
  rightCurbGeo.setIndex(rightCurbIdx);
  rightCurbGeo.computeVertexNormals();

  return { roadGeo, leftCurbGeo, rightCurbGeo };
}

function addStartFinishGantry(parent, sample, halfWidth, accentHex) {
  const group = new THREE.Group();
  group.position.copy(sample.pos);
  group.rotation.y = sample.yaw;

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 2.0,
  });

  const span = halfWidth * 2 + 4;
  for (const s of [-halfWidth - 1.2, halfWidth + 1.2]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11, 1.8), pillarMat);
    pillar.position.set(s, 5.5, 0);
    group.add(pillar);
  }
  const banner = new THREE.Mesh(new THREE.BoxGeometry(span, 2.2, 1.4), pillarMat);
  banner.position.set(0, 10.2, 0);
  group.add(banner);
  const neonStrip = new THREE.Mesh(new THREE.BoxGeometry(span - 2, 0.45, 1.5), glowMat);
  neonStrip.position.set(0, 9.2, 0);
  group.add(neonStrip);

  const checkCanvas = document.createElement('canvas');
  checkCanvas.width = 256;
  checkCanvas.height = 64;
  const ctx = checkCanvas.getContext('2d');
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 16; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
      ctx.fillRect(c * 16, r * 16, 16, 16);
    }
  }
  const finishPad = new THREE.Mesh(
    new THREE.PlaneGeometry(halfWidth * 1.95, 4.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(checkCanvas), polygonOffset: true, polygonOffsetFactor: -2 })
  );
  finishPad.rotation.x = -Math.PI / 2;
  finishPad.position.y = 0.04;
  group.add(finishPad);

  parent.add(group);
}

function createConeProp(sample, lateralOffset) {
  const basePos = sample.pos.clone().addScaledVector(sample.right, lateralOffset);
  basePos.y += 0.52;
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 1.05, 10),
    new THREE.MeshStandardMaterial({ color: 0xff6b00, emissive: 0xff4500, emissiveIntensity: 0.55 })
  );
  mesh.position.copy(basePos);
  mesh.rotation.y = sample.yaw;

  return {
    mesh,
    homePos: basePos.clone(),
    homeRot: mesh.rotation.clone(),
    hit: false,
    flyTimer: 0,
    respawnTimer: 0,
    vel: new THREE.Vector3(),
    angVel: new THREE.Vector3(),
  };
}

export function animateSmashedList(props, dt) {
  for (const prop of props) {
    if (!prop.hit) continue;
    if (prop.respawnTimer > 0) {
      prop.respawnTimer -= dt;
      if (prop.respawnTimer <= 0) {
        prop.hit = false;
        prop.mesh.visible = true;
        prop.mesh.position.copy(prop.homePos);
        prop.mesh.rotation.copy(prop.homeRot);
        prop.vel.set(0, 0, 0);
      }
    }
    if (prop.flyTimer > 0) {
      prop.flyTimer -= dt;
      prop.vel.y -= 28 * dt;
      prop.mesh.position.addScaledVector(prop.vel, dt);
      prop.mesh.rotation.x += prop.angVel.x * dt;
      prop.mesh.rotation.y += prop.angVel.y * dt;
      prop.mesh.rotation.z += prop.angVel.z * dt;
      if (prop.flyTimer <= 0) prop.mesh.visible = false;
    }
  }
}

export function animateTollBarriers(barriers, dt) {
  for (const b of barriers) {
    if (!b.hit) continue;
    if (b.respawnTimer > 0) {
      b.respawnTimer -= dt;
      if (b.respawnTimer <= 0 && b.homeLocalPos) {
        b.hit = false;
        b.mesh.visible = true;
        b.mesh.position.copy(b.homeLocalPos);
        b.mesh.rotation.copy(b.homeRot);
      }
    }
    if (b.flyTimer > 0) {
      b.flyTimer -= dt;
      b.vel.y -= 26 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.angVel.x * dt;
      b.mesh.rotation.z += b.angVel.z * dt;
      if (b.flyTimer <= 0) b.mesh.visible = false;
    }
  }
}
