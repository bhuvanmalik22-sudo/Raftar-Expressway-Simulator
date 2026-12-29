import * as THREE from 'three';

/**
 * Builds detailed 3D cars facing +Z forward, +Y up (-X = Right, +X = Left).
 * Every player car includes:
 * - Accurate reference silhouettes (Verna 2023, Verna 2022, Scorpio-N, Range Rover SVR, Lamborghinis, Hypercars)
 * - Recessed roof cutout + sliding/tilting tinted Sunroof panel
 * - Visible interior cabin, dashboard, rotating steering wheel, and Animated 3D Driver
 * - Working Headlights (Off / Low / High Beam SpotLight + cones), Taillights, and Blinking Hazard/Indicators
 * - Spinning wheels, Nitro exhaust flames, and Purple Shockwave aura
 */
export function buildCarMesh(carSpec, customColorHex, options = {}) {
  const { isPlayer = false } = options;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintColor = new THREE.Color(customColorHex || carSpec.defaultColor);
  const accentColor = new THREE.Color(carSpec.accentColor || '#111827');

  const paintMat = new THREE.MeshStandardMaterial({
    color: paintColor,
    metalness: 0.72,
    roughness: 0.2,
    envMapIntensity: 1.35,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x141821,
    metalness: 0.45,
    roughness: 0.48,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.65,
    roughness: 0.3,
  });

  // Semi-transparent cabin glass so driver & open sunroof light are visible from outside!
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f1c2e,
    metalness: 0.85,
    roughness: 0.08,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });

  const sunroofGlassMat = new THREE.MeshStandardMaterial({
    color: 0x091322,
    metalness: 0.9,
    roughness: 0.06,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.92,
    roughness: 0.12,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f7ff,
    emissiveIntensity: 1.6,
  });

  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xe0f7ff,
    emissive: 0xdff8ff,
    emissiveIntensity: 1.8,
  });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0xff1e38,
    emissive: 0xff112b,
    emissiveIntensity: 1.0,
  });

  const reverseMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xffffff,
    emissiveIntensity: 0.05,
  });

  const amberMatL = new THREE.MeshBasicMaterial({ color: 0x452200 });
  const amberMatR = new THREE.MeshBasicMaterial({ color: 0x452200 });

  const style = carSpec.bodyStyle;
  const dims = getBodyDimensions(style);
  const topY = dims.groundClearance + dims.lowerHeight;

  // Main lower chassis
  const lowerMesh = new THREE.Mesh(
    new THREE.BoxGeometry(dims.width, dims.lowerHeight, dims.length),
    paintMat
  );
  lowerMesh.position.y = dims.groundClearance + dims.lowerHeight * 0.5;
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  bodyGroup.add(lowerMesh);

  // Sloped front hood / nose
  const noseMesh = new THREE.Mesh(
    new THREE.BoxGeometry(dims.width * 0.96, dims.lowerHeight * 0.68, dims.noseLen),
    paintMat
  );
  noseMesh.position.set(
    0,
    dims.groundClearance + dims.lowerHeight * 0.42,
    dims.length * 0.5 + dims.noseLen * 0.34
  );
  noseMesh.rotation.x = dims.isSUV ? 0.07 : 0.16;
  noseMesh.castShadow = true;
  bodyGroup.add(noseMesh);

  // Front splitter / skid plate
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(dims.width * 1.03, 0.09, 0.48),
    style === 'suv-scorpio' ? chromeMat : carbonMat
  );
  splitter.position.set(0, dims.groundClearance + 0.05, dims.length * 0.5 + dims.noseLen * 0.68);
  bodyGroup.add(splitter);

  // Side skirts, side mirrors & wheel arch flares
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.13, dims.length * 0.74),
      style === 'suv-scorpio' ? carbonMat : carbonMat
    );
    skirt.position.set(side * (dims.width * 0.5 + 0.02), dims.groundClearance + 0.07, 0);
    bodyGroup.add(skirt);

    // Side wing mirrors
    const mirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.12, 0.18),
      style === 'suv-rover' ? carbonMat : paintMat
    );
    mirror.position.set(side * (dims.width * 0.53), topY + 0.1, dims.cabinZ + dims.cabinLength * 0.36);
    bodyGroup.add(mirror);

    for (const wz of [dims.wheelbaseFront, dims.wheelbaseRear]) {
      const flare = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.36, 0.98), paintMat);
      flare.position.set(side * (dims.width * 0.5 + 0.01), dims.groundClearance + 0.32, wz);
      bodyGroup.add(flare);
    }
  }

  // Transparent cabin greenhouse shell (front windshield, side windows, rear glass)
  const cabinHeight = dims.cabinHeight;
  const cabinY = topY + cabinHeight * 0.45;
  const cabinSideGlass = new THREE.Mesh(
    new THREE.BoxGeometry(dims.cabinWidth, cabinHeight * 0.88, dims.cabinLength * 0.88),
    glassMat
  );
  cabinSideGlass.position.set(0, cabinY, dims.cabinZ);
  bodyGroup.add(cabinSideGlass);

  // A/B/C Pillars (black floating pillars on Range Rover SVR, body/dark on others)
  const pillarMat = style === 'suv-rover' ? carbonMat : carbonMat;
  for (const side of [-1, 1]) {
    for (const pz of [dims.cabinLength * 0.42, -0.05, -dims.cabinLength * 0.44]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.08, cabinHeight * 0.92, 0.11), pillarMat);
      pil.position.set(side * (dims.cabinWidth * 0.48), cabinY, dims.cabinZ + pz);
      bodyGroup.add(pil);
    }
  }

  // Sloped Windshield
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(dims.cabinWidth * 0.95, 0.06, dims.isSUV ? 0.74 : 0.9),
    glassMat
  );
  windshield.position.set(0, topY + cabinHeight * 0.48, dims.cabinZ + dims.cabinLength * 0.52);
  windshield.rotation.x = dims.isSUV ? 0.38 : 0.56;
  bodyGroup.add(windshield);

  // Roof Frame with Open Sunroof Cutout!
  const roofY = topY + cabinHeight * 0.92;
  const roofMat = style === 'suv-rover' ? carbonMat : paintMat;
  const roofW = dims.cabinWidth * 0.96;
  const roofL = dims.cabinLength * 0.86;
  const holeW = roofW * 0.62;
  const holeL = roofL * 0.48;
  const holeZ = dims.cabinZ + 0.1;

  // Front roof header, rear roof deck, left & right side rails around sunroof opening
  const frontHeaderL = (roofL - holeL) * 0.42;
  const rearRoofL = (roofL - holeL) * 0.58;
  const sideRailW = (roofW - holeW) * 0.5;

  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.08, frontHeaderL), roofMat);
  frontHeader.position.set(0, roofY, holeZ + holeL * 0.5 + frontHeaderL * 0.5);
  bodyGroup.add(frontHeader);

  const rearRoof = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.08, rearRoofL), roofMat);
  rearRoof.position.set(0, roofY, holeZ - holeL * 0.5 - rearRoofL * 0.5);
  bodyGroup.add(rearRoof);

  for (const s of [-1, 1]) {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(sideRailW, 0.08, holeL + 0.04), roofMat);
    sideRail.position.set(s * (holeW * 0.5 + sideRailW * 0.5), roofY, holeZ);
    bodyGroup.add(sideRail);
  }

  // Sliding / Tilting Sunroof Glass Panel
  const sunroofGroup = new THREE.Group();
  const sunroofClosedPos = new THREE.Vector3(0, roofY + 0.01, holeZ);
  sunroofGroup.position.copy(sunroofClosedPos);
  const sunroofGlass = new THREE.Mesh(
    new THREE.BoxGeometry(holeW + 0.04, 0.05, holeL + 0.04),
    sunroofGlassMat
  );
  const sunroofSeal = new THREE.Mesh(
    new THREE.BoxGeometry(holeW + 0.08, 0.06, 0.05),
    carbonMat
  );
  sunroofSeal.position.z = holeL * 0.5;
  sunroofGroup.add(sunroofGlass, sunroofSeal);
  bodyGroup.add(sunroofGroup);

  // Signature styling per car (including attached reference details!)
  addSignatureAero(bodyGroup, style, dims, { paintMat, carbonMat, accentMat, chromeMat, headlightMat, brakeMat });

  // Headlights + DRLs + Real SpotLight Cone (0: Off, 1: DRL, 2: Low, 3: High Beam)
  const frontZ = dims.length * 0.5 + dims.noseLen * 0.68;
  if (style === 'sedan-verna-2023') {
    // Full-width horizon LED DRL bar + lower split headlamps
    const horizonBar = new THREE.Mesh(new THREE.BoxGeometry(dims.width * 0.92, 0.08, 0.1), drlMat);
    horizonBar.position.set(0, dims.groundClearance + dims.lowerHeight * 0.72, frontZ);
    bodyGroup.add(horizonBar);
    for (const side of [-1, 1]) {
      const lowPod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.1), headlightMat);
      lowPod.position.set(side * (dims.width * 0.35), dims.groundClearance + dims.lowerHeight * 0.42, frontZ + 0.02);
      bodyGroup.add(lowPod);
    }
  } else {
    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(
        new THREE.BoxGeometry(style === 'suv-rover' ? 0.46 : 0.42, style === 'suv-rover' ? 0.1 : 0.15, 0.12),
        headlightMat
      );
      hl.position.set(side * (dims.width * 0.34), dims.groundClearance + dims.lowerHeight * 0.6, frontZ);
      bodyGroup.add(hl);

      const drlStrip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.13), drlMat);
      drlStrip.position.set(side * (dims.width * 0.34), dims.groundClearance + dims.lowerHeight * 0.71, frontZ);
      bodyGroup.add(drlStrip);
    }
  }

  // Headlight SpotLight & Volumetric Light Cones (for player)
  let headSpot = null;
  let headCones = [];
  if (isPlayer) {
    headSpot = new THREE.SpotLight(0xfff7e0, 0, 145, Math.PI / 4.5, 0.42, 1.0);
    headSpot.position.set(0, dims.groundClearance + 0.68, frontZ);
    const targetObj = new THREE.Object3D();
    targetObj.position.set(0, -0.5, frontZ + 44);
    bodyGroup.add(targetObj);
    headSpot.target = targetObj;
    bodyGroup.add(headSpot);

    const coneGeo = new THREE.ConeGeometry(3.1, 22, 12, 1, true);
    coneGeo.translate(0, -11, 0);
    coneGeo.rotateX(Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xe0f7ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const s of [-0.62, 0.62]) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(s, dims.groundClearance + 0.5, frontZ + 0.1);
      cone.visible = false;
      bodyGroup.add(cone);
      headCones.push(cone);
    }
  }

  // Taillights, Reverse Lights & Amber Blinker Pods (front + rear corners)
  const rearZ = -dims.length * 0.5 - 0.03;
  if (
    style === 'sedan-verna-2023' ||
    style === 'suv-rover' ||
    style === 'hyper-chiron' ||
    style === 'hyper-jesko'
  ) {
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(dims.width * 0.88, 0.1, 0.08), brakeMat);
    lightBar.position.set(0, dims.groundClearance + dims.lowerHeight * 0.72, rearZ);
    bodyGroup.add(lightBar);
  } else {
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.08), brakeMat);
      tl.position.set(side * (dims.width * 0.33), dims.groundClearance + dims.lowerHeight * 0.7, rearZ);
      bodyGroup.add(tl);
    }
  }

  // White Reverse Lights
  for (const side of [-1, 1]) {
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.08), reverseMat);
    rev.position.set(side * (dims.width * 0.24), dims.groundClearance + dims.lowerHeight * 0.54, rearZ);
    bodyGroup.add(rev);
  }

  // Left (+X) & Right (-X) Amber Indicator Lights
  for (const zPos of [frontZ - 0.04, rearZ - 0.01]) {
    const indL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.1), amberMatL);
    indL.position.set(dims.width * 0.45, dims.groundClearance + dims.lowerHeight * 0.55, zPos);
    bodyGroup.add(indL);

    const indR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.1), amberMatR);
    indR.position.set(-dims.width * 0.45, dims.groundClearance + dims.lowerHeight * 0.55, zPos);
    bodyGroup.add(indR);
  }

  // Diffuser & twin exhausts
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(dims.width * 0.86, 0.2, 0.22), carbonMat);
  diffuser.position.set(0, dims.groundClearance + 0.12, rearZ - 0.02);
  bodyGroup.add(diffuser);

  const nitroFlames = [];
  for (const ex of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.2, 10), chromeMat);
    pipe.rotation.x = Math.PI * 0.5;
    pipe.position.set(ex, dims.groundClearance + 0.18, rearZ - 0.04);
    bodyGroup.add(pipe);

    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xffd000,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flameGeo = new THREE.ConeGeometry(0.18, 1.45, 10);
    flameGeo.translate(0, 0.72, 0);
    flameGeo.rotateX(-Math.PI * 0.5);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, dims.groundClearance + 0.18, rearZ - 0.1);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // Purple Shockwave Aura
  const shockAuraMat = new THREE.MeshBasicMaterial({
    color: 0xc026d3,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shockAura = new THREE.Mesh(new THREE.SphereGeometry(2.6, 18, 12), shockAuraMat);
  shockAura.scale.set(0.75, 0.48, 1.15);
  shockAura.position.set(0, 0.7, 0);
  shockAura.visible = false;
  bodyGroup.add(shockAura);

  // Underglow
  const underglowMat = new THREE.MeshBasicMaterial({
    color: isPlayer ? 0x00f0ff : paintColor,
    transparent: true,
    opacity: isPlayer ? 0.34 : 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const underglow = new THREE.Mesh(
    new THREE.PlaneGeometry(dims.width * 1.32, dims.length * 1.22),
    underglowMat
  );
  underglow.rotation.x = -Math.PI / 2;
  underglow.position.y = 0.03;
  root.add(underglow);

  // Soft grounded contact shadow
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(dims.width * 1.38, dims.length * 1.28),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  // ==================== CABIN INTERIOR, STEERING WHEEL & ANIMATED 3D DRIVER ====================
  // Right-Hand Drive (Indian spec) at x = -0.32
  const driverX = -0.32;
  const interiorGroup = new THREE.Group();
  const dashY = topY + 0.14;
  const dashZ = dims.cabinZ + dims.cabinLength * 0.32;

  // Interior floor & seat
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.7 });
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.12), seatMat);
  seatBack.position.set(driverX, topY + 0.25, dims.cabinZ - 0.32);
  seatBack.rotation.x = -0.15;
  interiorGroup.add(seatBack);

  const dash = new THREE.Mesh(new THREE.BoxGeometry(dims.cabinWidth * 0.92, 0.18, 0.38), carbonMat);
  dash.position.set(0, dashY, dashZ);
  interiorGroup.add(dash);

  const gaugeScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.13, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x00f0ff })
  );
  gaugeScreen.position.set(driverX, dashY + 0.08, dashZ - 0.14);
  interiorGroup.add(gaugeScreen);

  // Subtle ambient interior cabin light
  let cabinLight = null;
  if (isPlayer) {
    cabinLight = new THREE.PointLight(0x38bdf8, 0.9, 3.2);
    cabinLight.position.set(0, roofY - 0.18, dims.cabinZ);
    interiorGroup.add(cabinLight);
  }

  // Overhead sunroof switch console + Rear-View Mirror + Windshield FASTag Sticker!
  const roofConsole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.16), carbonMat);
  roofConsole.position.set(0, roofY - 0.05, holeZ + holeL * 0.52);
  interiorGroup.add(roofConsole);

  const rearViewMirror = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.075, 0.05), carbonMat);
  rearViewMirror.position.set(0, roofY - 0.12, dims.cabinZ + dims.cabinLength * 0.44);
  interiorGroup.add(rearViewMirror);

  // Authentic NHAI FASTag sticker mounted behind upper-center windshield
  const fastagSticker = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 0.085),
    new THREE.MeshBasicMaterial({ map: getFastagStickerTexture(), side: THREE.DoubleSide })
  );
  fastagSticker.position.set(0.02, roofY - 0.18, dims.cabinZ + dims.cabinLength * 0.49);
  fastagSticker.rotation.x = dims.isSUV ? 0.35 : 0.52;
  interiorGroup.add(fastagSticker);

  // Steering Wheel (rotates around Z) with Metallic Chrome Honda "H" Emblem
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(driverX, dashY + 0.07, dashZ - 0.25);
  steeringWheel.rotation.x = -0.25;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 22), carbonMat);
  const wheelSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.032, 0.02), accentMat);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.036, 16), carbonMat);
  wheelHub.rotation.x = Math.PI / 2;
  const emblemDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.044, 18),
    new THREE.MeshBasicMaterial({ map: getHondaEmblemTexture(), side: THREE.DoubleSide })
  );
  // Face toward driver (-Z)
  emblemDisc.position.z = -0.02;
  emblemDisc.rotation.y = Math.PI;
  steeringWheel.add(wheelRim, wheelSpoke, wheelHub, emblemDisc);
  interiorGroup.add(steeringWheel);

  // Animated 3D Driver Character!
  const driverGroup = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.55 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
  const shadesMat = new THREE.MeshStandardMaterial({ color: 0x020617, metalness: 0.9, roughness: 0.1 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.22), jacketMat);
  torso.position.set(driverX, topY + 0.24, dims.cabinZ - 0.22);
  torso.rotation.x = 0.12;
  driverGroup.add(torso);

  const driverHead = new THREE.Group();
  driverHead.position.set(driverX, topY + 0.58, dims.cabinZ - 0.2);
  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skinMat);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.135, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 })
  );
  hair.position.y = 0.015;
  const sunglasses = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.08), shadesMat);
  sunglasses.position.set(0, 0.01, 0.1);
  driverHead.add(headSphere, hair, sunglasses);
  driverGroup.add(driverHead);

  // Driver Arms & Hands gripping the Steering Wheel (nested in wheel sync!)
  const wheelHandsGroup = new THREE.Group();
  wheelHandsGroup.position.copy(steeringWheel.position);
  wheelHandsGroup.rotation.copy(steeringWheel.rotation);

  const handGeo = new THREE.SphereGeometry(0.042, 8, 8);
  const armGeo = new THREE.CylinderGeometry(0.038, 0.044, 0.34, 8);
  armGeo.rotateX(Math.PI / 2);

  // Right hand (-X on wheel) and Left hand (+X on wheel)
  const rightHand = new THREE.Mesh(handGeo, gloveMat);
  rightHand.position.set(-0.15, 0.02, -0.02);
  const rightForearm = new THREE.Mesh(armGeo, jacketMat);
  rightForearm.position.set(-0.17, -0.02, -0.18);
  rightForearm.rotation.y = 0.18;

  const leftHandPivot = new THREE.Group();
  leftHandPivot.position.set(0.15, 0.02, -0.02);
  const leftHand = new THREE.Mesh(handGeo, gloveMat);
  const leftForearm = new THREE.Mesh(armGeo, jacketMat);
  leftForearm.position.set(0.02, -0.04, -0.16);
  leftForearm.rotation.y = -0.18;
  leftHandPivot.add(leftHand, leftForearm);

  wheelHandsGroup.add(rightHand, rightForearm, leftHandPivot);
  driverGroup.add(wheelHandsGroup);
  interiorGroup.add(driverGroup);
  bodyGroup.add(interiorGroup);

  // Wheels
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(dims.wheelRadius, dims.wheelRadius, dims.wheelWidth, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(dims.wheelRadius * 0.64, dims.wheelRadius * 0.64, dims.wheelWidth + 0.02, 10);
  rimGeo.rotateZ(Math.PI / 2);

  const wheelCoords = [
    { x: -dims.width * 0.48, z: dims.wheelbaseFront, isFront: true },
    { x: dims.width * 0.48, z: dims.wheelbaseFront, isFront: true },
    { x: -dims.width * 0.49, z: dims.wheelbaseRear, isFront: false },
    { x: dims.width * 0.49, z: dims.wheelbaseRear, isFront: false },
  ];

  for (const wc of wheelCoords) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wc.x, dims.wheelRadius, wc.z);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, carbonMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(dims.wheelWidth + 0.03, dims.wheelRadius * 1.12, 0.075),
      accentMat
    );
    const spoke2 = new THREE.Mesh(
      new THREE.BoxGeometry(dims.wheelWidth + 0.03, 0.075, dims.wheelRadius * 1.12),
      accentMat
    );
    spinGroup.add(tire, rim, spoke, spoke2);
    steerPivot.add(spinGroup);
    root.add(steerPivot);
    wheels.push({ steerPivot, spinGroup, isFront: wc.isFront });
  }

  let sunroofTarget = 0; // 0 = closed, 1 = open
  let sunroofPos = 0;
  let reachAnimTimer = 0;
  let reachType = 'sunroof';

  return {
    root,
    bodyGroup,
    cabinSideGlass,
    driverHead,
    steeringWheel,
    paintMat,
    brakeMat,
    underglowMat,
    wheels,
    nitroFlames,
    shockAura,
    shockAuraMat,
    dims,
    driverOffsetX: driverX,
    setPaintColor(hex) {
      paintMat.color.set(hex);
    },
    setBrakeIntensity(intensity) {
      brakeMat.emissiveIntensity = intensity;
    },
    setReverseLight(on) {
      reverseMat.emissiveIntensity = on ? 3.5 : 0.05;
    },
    setCockpitMode(enabled) {
      cabinSideGlass.visible = !enabled;
      windshield.material.opacity = enabled ? 0.14 : 0.42;
      driverHead.visible = !enabled; // Hide head in first-person eye camera so view isn't blocked!
    },
    setSunroofOpen(isOpen) {
      sunroofTarget = isOpen ? 1 : 0;
      reachAnimTimer = 0.48;
      reachType = 'sunroof';
    },
    triggerDriverReach(type = 'dash') {
      reachAnimTimer = 0.36;
      reachType = type;
    },
    setHeadlightMode(mode) {
      // 0 = Off, 1 = DRL, 2 = Low Beam, 3 = High Beam
      drlMat.emissiveIntensity = mode >= 1 ? 2.4 : 0.12;
      headlightMat.emissiveIntensity = mode === 3 ? 4.2 : mode === 2 ? 2.2 : mode === 1 ? 0.35 : 0.08;
      if (cabinLight) cabinLight.intensity = mode >= 2 ? 1.4 : 0.55;
      if (headSpot) {
        headSpot.intensity = mode === 3 ? 210 : mode === 2 ? 95 : 0;
        headSpot.distance = mode === 3 ? 165 : 105;
      }
      for (const c of headCones) {
        c.visible = mode >= 2;
        c.material.opacity = mode === 3 ? 0.24 : 0.12;
        c.scale.setScalar(mode === 3 ? 1.35 : 0.95);
      }
    },
    updateFeatures(dt, time, hazardMode = 'off') {
      // Smooth sunroof tilt & slide animation
      sunroofPos = THREE.MathUtils.lerp(sunroofPos, sunroofTarget, Math.min(1, 6.5 * dt));
      sunroofGroup.position.z = sunroofClosedPos.z - sunroofPos * (holeL * 0.85);
      sunroofGroup.position.y = sunroofClosedPos.y + sunroofPos * 0.08;
      sunroofGroup.rotation.x = -sunroofPos * 0.12;

      // Driver hand reach animation when toggling sunroof or controls
      if (reachAnimTimer > 0) {
        reachAnimTimer -= dt;
        const p = Math.sin((reachAnimTimer / 0.48) * Math.PI);
        if (reachType === 'sunroof') {
          leftHandPivot.position.set(0.15 + p * 0.15, 0.02 + p * 0.34, -0.02 + p * 0.08);
        } else {
          leftHandPivot.position.set(0.15 + p * 0.14, 0.02 - p * 0.08, -0.02 + p * 0.12);
        }
      } else {
        leftHandPivot.position.set(0.15, 0.02, -0.02);
      }

      // Blinking Hazards / Left / Right Indicators
      const blinkOn = Math.floor(time * 3.2) % 2 === 0;
      const leftOn = blinkOn && (hazardMode === 'hazard' || hazardMode === 'left');
      const rightOn = blinkOn && (hazardMode === 'hazard' || hazardMode === 'right');
      amberMatL.color.setHex(leftOn ? 0xffae00 : 0x3b1d00);
      amberMatR.color.setHex(rightOn ? 0xffae00 : 0x3b1d00);
    },
    updateWheels(speed, steerAngle, dt) {
      const spinDelta = (speed / dims.wheelRadius) * dt;
      for (const w of wheels) {
        w.spinGroup.rotation.x += spinDelta;
        if (w.isFront) w.steerPivot.rotation.y = steerAngle * 0.45;
      }
      // Rotate steering wheel & driver hands together!
      const wheelRot = steerAngle * 1.15;
      steeringWheel.rotation.z = wheelRot;
      wheelHandsGroup.rotation.z = wheelRot;
      driverHead.rotation.y = THREE.MathUtils.lerp(driverHead.rotation.y, steerAngle * 0.28, Math.min(1, 8 * dt));
    },
    updateNitroVisuals(stage, time) {
      if (!stage) {
        for (const f of nitroFlames) f.visible = false;
        shockAura.visible = false;
        return;
      }
      let colorHex = 0xffcc00, scaleLen = 1.0, scaleRad = 1.0;
      if (stage === 'perfect') { colorHex = 0x00f0ff; scaleLen = 1.5; scaleRad = 1.25; }
      else if (stage === 'shockwave') { colorHex = 0xd946ef; scaleLen = 2.1; scaleRad = 1.6; }

      const flicker = 0.85 + Math.sin(time * 48) * 0.18;
      for (const f of nitroFlames) {
        f.visible = true;
        f.material.color.setHex(colorHex);
        f.material.opacity = 0.9;
        f.scale.set(scaleRad, scaleRad, scaleLen * flicker);
      }

      if (stage === 'shockwave') {
        shockAura.visible = true;
        const pulse = 1 + Math.sin(time * 24) * 0.08;
        shockAura.scale.set(0.8 * pulse, 0.48 * pulse, 1.22 * pulse);
        shockAuraMat.opacity = 0.24 + Math.sin(time * 18) * 0.08;
      } else {
        shockAura.visible = false;
      }
    },
  };
}

export function buildPoliceCarMesh(unitType = 'patrol') {
  const isArmored = unitType === 'armored';
  const isSUV = unitType === 'interceptor' || isArmored;

  const baseSpec = {
    bodyStyle: isSUV ? 'suv-scorpio' : 'sedan-verna-2022',
    defaultColor: isArmored ? '#0f172a' : '#f8fafc',
    accentColor: '#1d4ed8',
  };
  const ctrl = buildCarMesh(baseSpec, baseSpec.defaultColor, { isPlayer: false });

  const blueStripe = new THREE.Mesh(
    new THREE.BoxGeometry(ctrl.dims.width + 0.06, 0.26, 1.65),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.5, roughness: 0.3 })
  );
  blueStripe.position.set(0, ctrl.dims.groundClearance + ctrl.dims.lowerHeight * 0.55, 0);
  ctrl.bodyGroup.add(blueStripe);

  if (isSUV) {
    const bullbar = new THREE.Mesh(
      new THREE.BoxGeometry(ctrl.dims.width * 0.85, 0.36, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 })
    );
    bullbar.position.set(
      0,
      ctrl.dims.groundClearance + 0.25,
      ctrl.dims.length * 0.5 + ctrl.dims.noseLen * 0.72
    );
    ctrl.bodyGroup.add(bullbar);
  }

  const roofY = ctrl.dims.groundClearance + ctrl.dims.lowerHeight + ctrl.dims.cabinHeight * 0.96;
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.34), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
  barBase.position.set(0, roofY, ctrl.dims.cabinZ);
  ctrl.bodyGroup.add(barBase);

  const redPodMat = new THREE.MeshBasicMaterial({ color: 0xff1e38 });
  const bluePodMat = new THREE.MeshBasicMaterial({ color: 0x0088ff });

  const redPod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.3), redPodMat);
  redPod.position.set(0.36, roofY + 0.05, ctrl.dims.cabinZ);
  ctrl.bodyGroup.add(redPod);

  const bluePod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.3), bluePodMat);
  bluePod.position.set(-0.36, roofY + 0.05, ctrl.dims.cabinZ);
  ctrl.bodyGroup.add(bluePod);

  const reflectionMat = new THREE.MeshBasicMaterial({
    color: 0xff1e38,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const reflection = new THREE.Mesh(new THREE.CircleGeometry(4.2, 16), reflectionMat);
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.y = 0.06;
  ctrl.root.add(reflection);

  ctrl.updateSirenLights = (time) => {
    const phase = Math.floor(time * 10) % 2 === 0;
    redPodMat.color.setHex(phase ? 0xff1e38 : 0x3a0810);
    bluePodMat.color.setHex(phase ? 0x081a3a : 0x0099ff);
    reflectionMat.color.setHex(phase ? 0xff1e38 : 0x0088ff);
  };

  return ctrl;
}

export function buildTrafficCarMesh(kind = 'sedan') {
  const group = new THREE.Group();
  const palette = [0xe2e8f0, 0x94a3b8, 0x38bdf8, 0xfbbf24, 0xfb7185, 0x34d399, 0xf8fafc, 0x64748b];
  const color = palette[Math.floor(Math.random() * palette.length)];

  const bodyMat = new THREE.MeshStandardMaterial({ color, metalness: 0.48, roughness: 0.36 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.14 });
  const windshieldMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    metalness: 0.9,
    roughness: 0.08,
    emissive: 0x0c1e36,
    emissiveIntensity: 0.35,
  });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff1e2d });

  // Additive glow halos & forward headlight beams (intensify at Night & inside Tunnels)
  const headHaloMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const headBeamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.05,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const tailHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff1e2d,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  let w = 1.9;
  let h = 1.25;
  let len = 4.25;
  if (kind === 'hatchback') {
    w = 1.82;
    h = 1.32;
    len = 3.75;
  } else if (kind === 'suv') {
    w = 2.06;
    h = 1.66;
    len = 4.55;
  } else if (kind === 'truck') {
    w = 2.4;
    h = 2.9;
    len = 7.4;
  } else if (kind === 'bus') {
    w = 2.5;
    h = 3.1;
    len = 9.8;
  }

  if (kind === 'truck') {
    const cabColors = [0xff6b00, 0x0284c7, 0xdc2626, 0xf8fafc];
    const cabColor = cabColors[Math.floor(Math.random() * cabColors.length)];
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.92, 2.0, 2.15),
      new THREE.MeshStandardMaterial({ color: cabColor, roughness: 0.45 })
    );
    cab.position.set(0, 1.35, len * 0.34);
    group.add(cab);

    const truckWindshield = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.72, 0.12), windshieldMat);
    truckWindshield.position.set(0, 1.82, len * 0.34 + 1.04);
    group.add(truckWindshield);

    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(w, h - 0.35, len * 0.68),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 })
    );
    cargo.position.set(0, 1.75, -len * 0.14);
    group.add(cargo);
  } else if (kind === 'bus') {
    const busColors = [0x0284c7, 0xdc2626, 0x16a34a, 0xe2e8f0];
    const busColor = busColors[Math.floor(Math.random() * busColors.length)];
    const busBody = new THREE.Mesh(
      new THREE.BoxGeometry(w, h - 0.35, len),
      new THREE.MeshStandardMaterial({ color: busColor, roughness: 0.38 })
    );
    busBody.position.set(0, 1.75, 0);
    group.add(busBody);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.52, len * 0.94), glassMat);
    stripe.position.set(0, 2.22, 0);
    group.add(stripe);

    const busWindshield = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 1.15, 0.1), windshieldMat);
    busWindshield.position.set(0, 2.15, len * 0.5 + 0.01);
    group.add(busWindshield);
  } else {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.48, len), bodyMat);
    chassis.position.y = 0.32 + h * 0.24;
    group.add(chassis);

    const cabinLen = kind === 'hatchback' ? len * 0.62 : kind === 'suv' ? len * 0.58 : len * 0.5;
    const cabinZ = kind === 'hatchback' ? -len * 0.08 : kind === 'suv' ? -len * 0.06 : -0.18;
    const cabinH = h * 0.45;
    const cabinY = 0.32 + h * 0.68;

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, cabinH, cabinLen), bodyMat);
    cabin.position.set(0, cabinY, cabinZ);
    group.add(cabin);

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, cabinH * 0.72, cabinLen * 0.82), glassMat);
    sideGlass.position.set(0, cabinY, cabinZ);
    group.add(sideGlass);

    // Distinct sloped front windshield facing +Z
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, cabinH * 0.76, 0.12), windshieldMat);
    frontGlass.position.set(0, cabinY + 0.02, cabinZ + cabinLen * 0.5);
    frontGlass.rotation.x = kind === 'suv' ? -0.35 : -0.52;
    group.add(frontGlass);

    // Front grille
    const grille = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, h * 0.22, 0.08), darkMat);
    grille.position.set(0, 0.56, len * 0.5 + 0.01);
    group.add(grille);
  }

  const lightY = kind === 'truck' || kind === 'bus' ? 0.78 : 0.66;
  const beamGeo = new THREE.ConeGeometry(2.1, 14, 10, 1, true);
  beamGeo.translate(0, -7, 0);
  beamGeo.rotateX(Math.PI / 2);

  for (const s of [-w * 0.34, w * 0.34]) {
    // Crisp bright white headlights (+Z front)
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.17, 0.08), headMat);
    hl.position.set(s, lightY, len * 0.5 + 0.02);
    group.add(hl);

    const hlHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.56), headHaloMat);
    hlHalo.position.set(s, lightY, len * 0.5 + 0.08);
    group.add(hlHalo);

    const beam = new THREE.Mesh(beamGeo, headBeamMat);
    beam.position.set(s, lightY - 0.1, len * 0.5 + 0.1);
    group.add(beam);

    // Crisp glowing red tail lights (-Z rear)
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.08), tailMat);
    tl.position.set(s, lightY + 0.04, -len * 0.5 - 0.02);
    group.add(tl);

    const tlHalo = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.54), tailHaloMat);
    tlHalo.position.set(s, lightY + 0.04, -len * 0.5 - 0.08);
    tlHalo.rotation.y = Math.PI;
    group.add(tlHalo);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const wz of [len * 0.32, -len * 0.32]) {
    for (const wx of [-w * 0.48, w * 0.48]) {
      const tire = new THREE.Mesh(wheelGeo, darkMat);
      tire.position.set(wx, 0.38, wz);
      group.add(tire);
      wheels.push(tire);
    }
  }

  return {
    root: group,
    width: w,
    length: len,
    height: h,
    kind,
    setLightFactor(factor) {
      const f = Math.max(0, Math.min(1, factor));
      headHaloMat.opacity = 0.22 + f * 0.65;
      headBeamMat.opacity = 0.03 + f * 0.22;
      tailHaloMat.opacity = 0.22 + f * 0.58;
    },
    updateWheels(speed, dt) {
      const spin = (speed / 0.38) * dt;
      for (const wheel of wheels) {
        wheel.rotation.x += spin;
      }
    },
  };
}

let cachedContactShadowTex = null;
function getContactShadowTexture() {
  if (cachedContactShadowTex) return cachedContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  cachedContactShadowTex = new THREE.CanvasTexture(canvas);
  return cachedContactShadowTex;
}

function getBodyDimensions(style) {
  switch (style) {
    case 'sedan-verna-2023':
    case 'sedan-verna-2022':
      return {
        isSUV: false,
        width: 1.92,
        length: 4.18,
        lowerHeight: 0.54,
        cabinWidth: 1.5,
        cabinHeight: 0.5,
        cabinLength: 1.92,
        cabinZ: -0.14,
        noseLen: 0.56,
        groundClearance: 0.22,
        wheelRadius: 0.36,
        wheelWidth: 0.28,
        wheelbaseFront: 1.4,
        wheelbaseRear: -1.35,
      };
    case 'suv-scorpio':
      return {
        isSUV: true,
        width: 2.12,
        length: 4.46,
        lowerHeight: 0.76,
        cabinWidth: 1.82,
        cabinHeight: 0.68,
        cabinLength: 2.48,
        cabinZ: -0.35,
        noseLen: 0.58,
        groundClearance: 0.34,
        wheelRadius: 0.44,
        wheelWidth: 0.34,
        wheelbaseFront: 1.52,
        wheelbaseRear: -1.46,
      };
    case 'suv-rover':
      return {
        isSUV: true,
        width: 2.14,
        length: 4.56,
        lowerHeight: 0.74,
        cabinWidth: 1.84,
        cabinHeight: 0.62,
        cabinLength: 2.54,
        cabinZ: -0.32,
        noseLen: 0.62,
        groundClearance: 0.32,
        wheelRadius: 0.44,
        wheelWidth: 0.35,
        wheelbaseFront: 1.56,
        wheelbaseRear: -1.48,
      };
    case 'suv-urus':
      return {
        isSUV: true,
        width: 2.16,
        length: 4.5,
        lowerHeight: 0.68,
        cabinWidth: 1.76,
        cabinHeight: 0.54,
        cabinLength: 2.25,
        cabinZ: -0.25,
        noseLen: 0.68,
        groundClearance: 0.28,
        wheelRadius: 0.42,
        wheelWidth: 0.35,
        wheelbaseFront: 1.54,
        wheelbaseRear: -1.46,
      };
    case 'wedge-huracan':
    case 'wedge-aventador':
      return {
        isSUV: false,
        width: 2.1,
        length: 4.3,
        lowerHeight: 0.44,
        cabinWidth: 1.48,
        cabinHeight: 0.39,
        cabinLength: 1.66,
        cabinZ: 0.05,
        noseLen: 0.72,
        groundClearance: 0.18,
        wheelRadius: 0.37,
        wheelWidth: 0.33,
        wheelbaseFront: 1.44,
        wheelbaseRear: -1.4,
      };
    default:
      return {
        isSUV: false,
        width: 2.16,
        length: 4.4,
        lowerHeight: 0.44,
        cabinWidth: 1.46,
        cabinHeight: 0.39,
        cabinLength: 1.72,
        cabinZ: 0.08,
        noseLen: 0.74,
        groundClearance: 0.18,
        wheelRadius: 0.38,
        wheelWidth: 0.34,
        wheelbaseFront: 1.46,
        wheelbaseRear: -1.42,
      };
  }
}

function addSignatureAero(group, style, dims, mats) {
  const { paintMat, carbonMat, accentMat, chromeMat, headlightMat } = mats;
  const topY = dims.groundClearance + dims.lowerHeight;
  const frontZ = dims.length * 0.5 + dims.noseLen * 0.68;

  if (style === 'sedan-verna-2023') {
    // Parametric black lower grille + shark fin antenna
    const grille = new THREE.Mesh(new THREE.BoxGeometry(dims.width * 0.76, 0.24, 0.12), carbonMat);
    grille.position.set(0, dims.groundClearance + 0.24, frontZ + 0.01);
    group.add(grille);
    addSharkFin(group, dims, topY, carbonMat);
  } else if (style === 'sedan-verna-2022') {
    // Cascading dark-chrome hexagonal mesh grille + circular fog lamp pods + plate
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.32, 0.12), carbonMat);
    grille.position.set(0, dims.groundClearance + 0.28, frontZ + 0.02);
    group.add(grille);
    const chromeTrim = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.04, 0.13), chromeMat);
    chromeTrim.position.set(0, dims.groundClearance + 0.45, frontZ + 0.02);
    group.add(chromeTrim);
    for (const s of [-0.74, 0.74]) {
      const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 10), headlightMat);
      fog.rotation.x = Math.PI / 2;
      fog.position.set(s, dims.groundClearance + 0.22, frontZ + 0.01);
      group.add(fog);
    }
  } else if (style === 'suv-scorpio') {
    // 6-slat vertical chrome grille + C-shaped chrome fog surrounds + silver roof rails + side steps
    const grilleBox = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.32, 0.1), carbonMat);
    grilleBox.position.set(0, dims.groundClearance + 0.44, frontZ + 0.01);
    group.add(grilleBox);
    for (let i = 0; i < 6; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.13), chromeMat);
      slat.position.set(-0.44 + i * 0.175, dims.groundClearance + 0.44, frontZ + 0.02);
      group.add(slat);
    }
    for (const s of [-0.72, 0.72]) {
      const cFog = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.12), chromeMat);
      cFog.position.set(s, dims.groundClearance + 0.24, frontZ + 0.02);
      group.add(cFog);
      // Silver roof rails
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 2.2), chromeMat);
      rail.position.set(s * 0.92, topY + dims.cabinHeight * 0.98, dims.cabinZ - 0.12);
      group.add(rail);
      // Side steps
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 2.3), carbonMat);
      step.position.set(s * 1.48, dims.groundClearance - 0.04, -0.05);
      group.add(step);
    }
    addSharkFin(group, dims, topY, paintMat);
  } else if (style === 'suv-rover') {
    // Black 2-bar grille, twin lower intakes, side fender gill vents, twin shark fins
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.2, 0.1), carbonMat);
    grille.position.set(0, dims.groundClearance + 0.44, frontZ + 0.01);
    group.add(grille);
    const lowerBumper = new THREE.Mesh(new THREE.BoxGeometry(dims.width * 0.86, 0.24, 0.12), carbonMat);
    lowerBumper.position.set(0, dims.groundClearance + 0.2, frontZ + 0.02);
    group.add(lowerBumper);
    for (const s of [-1, 1]) {
      const gill = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.36), carbonMat);
      gill.position.set(s * (dims.width * 0.5 + 0.01), topY - 0.12, 0.95);
      group.add(gill);
    }
    addSharkFin(group, dims, topY, carbonMat);
  } else if (style === 'suv-urus') {
    addRearWing(group, dims, 0.22, 1.82, carbonMat, paintMat);
  } else if (style === 'wedge-huracan') {
    for (const s of [-1, 1]) {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.76), carbonMat);
      intake.position.set(s * (dims.width * 0.48), dims.groundClearance + 0.3, -0.42);
      group.add(intake);
    }
    addRearWing(group, dims, 0.34, 1.88, carbonMat, paintMat);
  } else if (style === 'wedge-aventador') {
    for (const s of [-1, 1]) {
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.92), carbonMat);
      scoop.position.set(s * (dims.width * 0.5), dims.groundClearance + 0.32, -0.35);
      group.add(scoop);
    }
    addRearWing(group, dims, 0.46, 2.04, carbonMat, accentMat);
  } else if (style === 'hyper-revuelto') {
    for (const s of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.36), headlightMat);
      fang.position.set(s * 0.72, topY - 0.08, frontZ - 0.04);
      fang.rotation.y = s * 0.45;
      group.add(fang);
    }
    addRearWing(group, dims, 0.32, 1.96, carbonMat, paintMat);
  } else if (style === 'hyper-chiron') {
    const horseshoe = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.1), chromeMat);
    horseshoe.position.set(0, dims.groundClearance + 0.22, frontZ + 0.02);
    group.add(horseshoe);
    addRearWing(group, dims, 0.28, 1.92, carbonMat, accentMat);
  } else if (style === 'hyper-jesko') {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 1.25), accentMat);
    fin.position.set(0, topY + dims.cabinHeight * 0.65, -1.05);
    group.add(fin);
    addRearWing(group, dims, 0.56, 2.08, carbonMat, accentMat);
  }
}

function addSharkFin(group, dims, topY, mat) {
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.24), mat);
  fin.position.set(0, topY + dims.cabinHeight * 0.98, dims.cabinZ - dims.cabinLength * 0.34);
  group.add(fin);
}

function addRearWing(group, dims, height, width, bladeMat, strutMat) {
  const topY = dims.groundClearance + dims.lowerHeight;
  const wingZ = -dims.length * 0.47;

  const blade = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.34), bladeMat);
  blade.position.set(0, topY + height, wingZ);
  blade.rotation.x = 0.08;
  group.add(blade);

  for (const s of [-0.42, 0.42]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, height, 0.22), strutMat);
    strut.position.set(s, topY + height * 0.5, wingZ + 0.04);
    group.add(strut);
  }
}

let cachedFastagTex = null;
function getFastagStickerTexture() {
  if (cachedFastagTex) return cachedFastagTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // White card with NHAI orange & green tricolor bands + RFID chip
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 0, 256, 26);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 102, 256, 26);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('FASTag', 18, 76);

  // RFID chip / QR block on right
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(184, 34, 54, 58);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(194, 44, 34, 38);

  cachedFastagTex = new THREE.CanvasTexture(canvas);
  return cachedFastagTex;
}

let cachedHondaTex = null;
function getHondaEmblemTexture() {
  if (cachedHondaTex) return cachedHondaTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Dark metallic center cap background
  const bg = ctx.createRadialGradient(128, 110, 12, 128, 128, 124);
  bg.addColorStop(0, '#273042');
  bg.addColorStop(1, '#090d16');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  // Outer chrome trim ring
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 116, 0, Math.PI * 2);
  ctx.stroke();

  // Honda trapezoidal rounded-rect chrome border
  const chrome = ctx.createLinearGradient(56, 52, 200, 204);
  chrome.addColorStop(0, '#ffffff');
  chrome.addColorStop(0.5, '#cbd5e1');
  chrome.addColorStop(1, '#64748b');

  ctx.strokeStyle = chrome;
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 62);
  ctx.lineTo(192, 62);
  ctx.quadraticCurveTo(202, 128, 184, 192);
  ctx.lineTo(72, 192);
  ctx.quadraticCurveTo(54, 128, 64, 62);
  ctx.closePath();
  ctx.stroke();

  // Classic tapered metallic "H" inside frame
  ctx.fillStyle = chrome;
  ctx.beginPath();
  // Left upright
  ctx.moveTo(82, 74);
  ctx.lineTo(104, 74);
  ctx.lineTo(110, 118);
  ctx.lineTo(146, 118);
  ctx.lineTo(152, 74);
  ctx.lineTo(174, 74);
  ctx.lineTo(166, 180);
  ctx.lineTo(144, 180);
  ctx.lineTo(145, 138);
  ctx.lineTo(111, 138);
  ctx.lineTo(112, 180);
  ctx.lineTo(90, 180);
  ctx.closePath();
  ctx.fill();

  cachedHondaTex = new THREE.CanvasTexture(canvas);
  return cachedHondaTex;
}
