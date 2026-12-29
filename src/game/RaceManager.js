import * as THREE from 'three';
import { getCarById } from '../data/cars.js';
import { getHighwayById } from '../data/highways.js';
import { buildCarMesh } from '../three/CarBuilder.js';
import { buildEndlessWorld } from '../three/EndlessWorld.js';
import { getProceduralEnvMap } from '../three/HighwayProps.js';
import { ParticleSystem } from '../three/ParticleSystem.js';
import { PhysicsWorld, RacerController, worldToKmh } from './PhysicsEngine.js';
import { TrafficManager } from './TrafficManager.js';
import { PoliceManager } from './PoliceManager.js';

// Camera modes in exact order requested:
// 1. Chase Cam (Default)
// 2. Interior / Driver Cockpit Cam (visible driver hands, steering wheel, open sunroof)
// 3. Low Bumper / Hood Cam
const CAMERA_MODES = ['CHASE CAM', 'INTERIOR / COCKPIT CAM', 'LOW BUMPER / HOOD CAM'];

export class RaceManager {
  constructor({ canvas, speedLinesCanvas, minimapCanvas, soundEngine, saveState, controlsManager, uiCallbacks }) {
    this.canvas = canvas;
    this.speedLinesCanvas = speedLinesCanvas;
    this.minimapCanvas = minimapCanvas;
    this.sound = soundEngine;
    this.saveState = saveState;
    this.controls = controlsManager;
    this.ui = uiCallbacks;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const isMobile = window.innerWidth <= 920 || navigator.maxTouchPoints > 0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.12, 2800);

    this.world = null;
    this.particles = null;
    this.traffic = null;
    this.police = null;
    this.racersGroup = new THREE.Group();
    this.physics = null;

    this.running = false;
    this.paused = false;
    this.cameraModeIdx = 0;
    this.knockdownCamTimer = 0;
    this.rafId = null;

    // Interactive Car Features state
    this.sunroofOpen = false;
    this.headlightMode = 2; // 0 = OFF, 1 = DRL, 2 = LOW BEAM, 3 = HIGH BEAM
    this.hazardMode = 'off'; // 'off' | 'hazard' | 'left' | 'right'

    // Endless stats & Combo tracking
    this.earnedCredits = 0;
    this.knockdownCount = 0;
    this.policeKnockdownCount = 0;
    this.stuntCount = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.score = 0;
    this.approachingToll = false;

    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();

    this.resize();
  }

  cycleCamera() {
    if (!this.running || this.paused) return;
    this.cameraModeIdx = (this.cameraModeIdx + 1) % CAMERA_MODES.length;
    const p = this.physics?.player;
    if (p) {
      p.meshCtrl.setCockpitMode(this.cameraModeIdx === 1);
    }
    this.ui.onBanner?.(CAMERA_MODES[this.cameraModeIdx], 'cyan', 1100);
  }

  toggleSunroof() {
    if (!this.running || this.paused) return null;
    this.sunroofOpen = !this.sunroofOpen;
    this.physics?.player?.meshCtrl.setSunroofOpen(this.sunroofOpen);
    this.sound.playSunroofMotor(this.sunroofOpen);
    this.ui.onBanner?.(this.sunroofOpen ? 'SUNROOF OPENED' : 'SUNROOF CLOSED', 'cyan', 1000);
    this.ui.onFeaturesSync?.(this.getFeaturesState());
    return this.sunroofOpen;
  }

  cycleHeadlights() {
    if (!this.running || this.paused) return;
    this.headlightMode = (this.headlightMode + 1) % 4;
    const p = this.physics?.player;
    p?.meshCtrl.setHeadlightMode(this.headlightMode);
    p?.meshCtrl.triggerDriverReach('dash');
    this.sound.playUiClick();
    const labels = ['HEADLIGHTS: OFF', 'HEADLIGHTS: DRLs ON', 'HEADLIGHTS: LOW BEAM', 'HEADLIGHTS: HIGH BEAM'];
    this.ui.onBanner?.(labels[this.headlightMode], 'gold', 950);
    this.ui.onFeaturesSync?.(this.getFeaturesState());
  }

  setDriveMode(mode) {
    const p = this.physics?.player;
    if (!this.running || this.paused || !p) return;
    if (!['P', 'R', 'N', 'D'].includes(mode)) return;
    p.driveMode = mode;
    p.meshCtrl.triggerDriverReach('dash');
    this.sound.playUiClick();
    const names = { P: 'PARK (P)', R: 'REVERSE (R)', N: 'NEUTRAL (N)', D: 'DRIVE (D)' };
    this.ui.onBanner?.(`GEAR: ${names[mode]}`, 'cyan', 800);
  }

  toggleTransmissionMode() {
    const p = this.physics?.player;
    if (!this.running || this.paused || !p) return;
    p.manualTransmission = !p.manualTransmission;
    if (p.manualTransmission) p.manualGear = p.currentGear || 1;
    this.sound.playUiClick();
    this.ui.onBanner?.(p.manualTransmission ? 'MANUAL TRANSMISSION (Q / E)' : 'AUTO TRANSMISSION', 'cyan', 1100);
  }

  shiftGear(delta) {
    const p = this.physics?.player;
    if (!this.running || this.paused || !p) return;
    if (!p.manualTransmission) {
      p.manualTransmission = true;
      p.manualGear = p.currentGear || 1;
    }
    if (p.driveMode !== 'D') p.driveMode = 'D';
    p.manualGear = Math.max(1, Math.min(6, p.manualGear + delta));
    p.meshCtrl.triggerDriverReach('dash');
    this.sound.playUiClick();
  }

  cycleHazards() {
    if (!this.running || this.paused) return;
    const order = ['off', 'hazard', 'left', 'right'];
    const next = order[(order.indexOf(this.hazardMode) + 1) % order.length];
    this.hazardMode = next;
    this.physics?.player?.meshCtrl.triggerDriverReach('dash');
    this.sound.playUiClick();
    const labels = {
      off: 'INDICATORS: OFF',
      hazard: 'HAZARD LIGHTS: ON',
      left: 'LEFT INDICATOR: ON',
      right: 'RIGHT INDICATOR: ON',
    };
    this.ui.onBanner?.(labels[next], 'gold', 950);
    this.ui.onFeaturesSync?.(this.getFeaturesState());
  }

  triggerHorn() {
    if (!this.running || this.paused) return;
    this.sound.playHorn();
    const p = this.physics?.player;
    p?.meshCtrl.triggerDriverReach('dash');
    this.traffic?.honkReaction(p?.pos);
  }

  getFeaturesState() {
    return {
      sunroofOpen: this.sunroofOpen,
      headlightMode: this.headlightMode,
      hazardMode: this.hazardMode,
    };
  }

  handleNitroTap() {
    if (!this.running || this.paused || !this.physics?.player) return;
    const stage = this.physics.player.triggerNitroTap();
    if (stage === 'yellow' || stage === 'perfect' || stage === 'shockwave') {
      this.sound.playNitroIgnite(stage);
      if (stage === 'perfect') {
        this.ui.onBanner?.('PERFECT NITRO!', 'perfect', 1300);
      } else if (stage === 'shockwave') {
        this.physics.shakeAmount = 0.7;
        this.ui.onBanner?.('NITRO SHOCKWAVE!', 'shockwave', 1700);
      }
    }
  }

  handleDriftDoubleTap(steer) {
    if (!this.running || this.paused || !this.physics?.player) return;
    if (this.physics.player.trigger360Spin(steer)) {
      this.sound.playStunt('spin');
    }
  }

  clearScene() {
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.racersGroup = new THREE.Group();
    this.scene.add(this.racersGroup);
  }

  startSession() {
    this.stop();
    this.clearScene();

    const settings = this.saveState.state.settings;
    const highwayId = settings.highwayId || 'dwarka';
    const hwSpec = getHighwayById(highwayId);

    this.world = buildEndlessWorld(this.scene, highwayId);
    this.world.setDayNight(settings.isNight);
    this.scene.environment = getProceduralEnvMap(this.renderer, { isNight: settings.isNight, highwayId });
    this.renderer.toneMappingExposure = settings.isNight ? 1.18 : 1.08;

    this.particles = new ParticleSystem(this.scene);

    this.traffic = new TrafficManager(this.scene, this.world, this.particles, this.sound, {
      onNearMiss: ({ wrongWay }) => {
        if (wrongWay) {
          this.bumpCombo(2);
          const cr = 200 * Math.min(5, this.combo);
          this.earnedCredits += cr;
          this.score += 500 * this.combo;
          this.ui.onFeed?.(`WRONG WAY NEAR MISS +${cr} CR • +NITRO`);
          this.ui.onBanner?.(`WRONG WAY! x${this.combo} (+${cr} CR)`, 'wrongway', 1200);
        } else {
          this.bumpCombo(1);
          const cr = 100 * Math.min(5, this.combo);
          this.earnedCredits += cr;
          this.score += 250 * this.combo;
          this.ui.onFeed?.(`NEAR MISS +${cr} CR • +NITRO`);
          this.ui.onBanner?.(`NEAR MISS! x${this.combo} (+${cr} CR)`, 'cyan', 1000);
        }
      },
      onWrongWayDodge: () => {
        this.bumpCombo(1);
        const cr = 150 * Math.min(5, this.combo);
        this.earnedCredits += cr;
        this.score += 350 * this.combo;
        this.ui.onFeed?.(`ONCOMING DODGE +${cr} CR • +NITRO`);
        this.ui.onBanner?.(`WRONG WAY! x${this.combo} (+${cr} CR)`, 'wrongway', 1100);
      },
      onTrafficHit: ({ smashed }) => {
        if (!smashed) this.combo = 1;
        this.police?.addHeat(smashed ? 35 : 22, 'TRAFFIC COLLISION');
      },
    });
    this.traffic.init(Boolean(settings.trafficEnabled), 26);

    // Police Patrols active on Dwarka Expressway & Yashobhoomi Sector 25
    const policeActive = Boolean(hwSpec.hasPolice || highwayId === 'dwarka' || highwayId === 'yashobhoomi');
    this.police = new PoliceManager(this.scene, this.world, this.particles, this.sound, {
      onHeatUp: (stars, reason) => {
        this.ui.onBanner?.(`HEAT LEVEL ${'★'.repeat(stars)} — ${reason}`, 'knockdown', 1800);
      },
      onPoliceKnockdown: ({ unitType, reward }) => {
        this.policeKnockdownCount += 1;
        this.knockdownCount += 1;
        this.bumpCombo(1);
        this.earnedCredits += reward;
        this.score += reward * 2;
        this.knockdownCamTimer = 0.55;
        this.physics.slowMoTimer = 0.38;
        this.physics.shakeAmount = 1.0;
        this.ui.onBanner?.(`POLICE KNOCKDOWN! (${unitType.toUpperCase()}) +${reward} CR`, 'knockdown', 1900);
      },
      onSpikeHit: () => {
        this.ui.onBanner?.('SPIKE STRIP HIT! SPEED REDUCED', 'knockdown', 1400);
      },
      onEscaped: ({ bonus }) => {
        this.earnedCredits += bonus;
        this.score += bonus * 2;
        this.ui.onBanner?.(`PURSUIT EVADED! +${bonus.toLocaleString()} CR`, 'gold', 2200);
      },
      onBusted: () => {
        this.finishRun(true);
      },
    });
    this.police.init(policeActive);

    this.sound.setMuted(settings.muted);
    this.sound.startEngine();
    this.controls.setActive(true);

    this.earnedCredits = 0;
    this.knockdownCount = 0;
    this.policeKnockdownCount = 0;
    this.stuntCount = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.score = 0;
    this.approachingToll = false;
    this.knockdownCamTimer = 0;
    this.paused = false;

    // Default features
    this.sunroofOpen = false;
    this.headlightMode = settings.isNight ? 3 : 2;
    this.hazardMode = 'off';

    this.physics = new PhysicsWorld(this.world, this.particles, this.sound, {
      onEvent: (type, data) => this.handlePhysicsEvent(type, data),
    });

    const playerCarId = this.saveState.state.selectedCarId;
    const playerCarSpec = getCarById(playerCarId);
    const playerUpgrades = this.saveState.getUpgrades(playerCarId);
    const playerPaint = this.saveState.getPaint(playerCarId);

    const startSample = this.world.getSampleAtZ(0);
    const meshCtrl = buildCarMesh(playerCarSpec, playerPaint, { isPlayer: true });
    meshCtrl.setCockpitMode(this.cameraModeIdx === 1);
    meshCtrl.setSunroofOpen(this.sunroofOpen);
    meshCtrl.setHeadlightMode(this.headlightMode);
    this.racersGroup.add(meshCtrl.root);

    const player = new RacerController({
      id: 'player',
      name: 'YOU',
      carSpec: playerCarSpec,
      upgrades: playerUpgrades,
      isPlayer: true,
      meshCtrl,
      startPos: startSample.pos.clone().addScaledVector(startSample.right, 4.2),
      startYaw: startSample.yaw,
      laneOffset: 4.2,
    });
    this.physics.registerRacer(player);

    const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    this.camPos.copy(player.pos).addScaledVector(fwd, -11).add(new THREE.Vector3(0, 4.2, 0));
    this.camLook.copy(player.pos).addScaledVector(fwd, 10);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    this.ui.onFeaturesSync?.(this.getFeaturesState());
    this.ui.onBanner?.(`${hwSpec.name.toUpperCase()} — DRIVE FREE`, 'cyan', 1500);

    this.resize();
    this.running = true;
    this._lastFrameTime = performance.now();

    const loop = (now) => {
      if (!this.running) return;
      const rawDt = Math.min((now - this._lastFrameTime) / 1000, 0.05);
      this._lastFrameTime = now;

      if (!this.paused) {
        this.stepFrame(rawDt, now / 1000);
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  bumpCombo(amount = 1) {
    this.combo = Math.min(10, this.combo + amount);
    this.comboTimer = 4.5;
  }

  stepFrame(rawDt, timeSec) {
    const input = this.controls.getInput();
    const p = this.physics.player;

    this.physics.update(rawDt, input, timeSec);
    this.traffic.update(rawDt * this.physics.timeScale, p);
    this.police.update(rawDt * this.physics.timeScale, timeSec, p);

    if (this.combo > 1) {
      this.comboTimer -= rawDt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    const wrongWayMult = this.traffic?.isWrongWay ? 2 : 1;
    this.score += Math.round(worldToKmh(p.speed) * rawDt * 0.4 * this.combo * wrongWayMult);
    if (this.traffic?.isWrongWay) {
      this.earnedCredits += Math.round(12 * rawDt);
    }

    p.meshCtrl.updateFeatures(rawDt, timeSec, this.hazardMode);
    this.updateTollPlazas(p);
    this.world.update(rawDt, timeSec, p?.pos);
    this.particles.update(rawDt);

    const tunnelFactor = this.world.getTunnelFactor ? this.world.getTunnelFactor(p.pos.z) : 0;
    this.sound.updateContinuous({
      speedRatio: worldToKmh(p.speed) / Math.max(200, p.stats.topSpeed),
      rpmNorm: p.rpmNorm,
      isDrifting: p.isDrifting,
      nitroStage: p.nitroStage,
      isAirborne: p.isAirborne,
      tunnelFactor,
    });

    if (this.knockdownCamTimer > 0) this.knockdownCamTimer -= rawDt;

    this.updateCamera(rawDt, timeSec);
    this.renderer.render(this.scene, this.camera);
    this.drawSpeedLines(p);
    this.drawMinimap();
    this.emitHudState();
  }

  updateTollPlazas(player) {
    const plazas = this.world?.tollPlazas;
    if (!plazas || plazas.length === 0) {
      this.approachingToll = false;
      return;
    }

    const playerKmh = worldToKmh(player.speed);
    let nearPrompt = false;

    for (const plaza of plazas) {
      if (plaza.scanned || plaza.violated) continue;
      const dz = plaza.pos.z - player.pos.z;

      if (dz > 12 && dz < 95) {
        nearPrompt = true;
      }

      // Scan zone: inside [-4m .. +14m] before the plaza center when slowed <= 62 km/h
      if (dz >= -4 && dz <= 14 && playerKmh <= 62) {
        plaza.scanned = true;
        plaza.scanFlashTimer = 0.95;
        for (const sm of plaza.signalMats) sm.color.setHex(0x22c55e);

        this.sound.playFastagBeep();
        const paid = this.saveState.deductCredits(85);
        this.ui.onFeed?.(paid > 0 ? `FASTag Scanned • ₹${paid} Deducted` : 'FASTag Scanned (Free Pass)');
        this.ui.onBanner?.(
          paid > 0 ? `FASTag Scanned • ₹${paid} Deducted` : 'FASTag Scanned • Gate Open',
          'gold',
          1700
        );
      }
    }

    this.approachingToll = nearPrompt;
  }

  updateCamera(dt, timeSec) {
    const p = this.physics.player;
    if (!p) return;

    const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const right = new THREE.Vector3(-Math.cos(p.yaw), 0, Math.sin(p.yaw));
    const speedNorm = Math.min(1.4, worldToKmh(p.speed) / 360);

    let targetFov = this.cameraModeIdx === 1 ? 74 : 62 + speedNorm * 14;
    if (p.nitroStage === 'yellow') targetFov += 5;
    else if (p.nitroStage === 'perfect') targetFov += 8;
    else if (p.nitroStage === 'shockwave') targetFov += 16;

    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 7 * dt);
    this.camera.updateProjectionMatrix();

    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    if (this.knockdownCamTimer > 0 && this.cameraModeIdx === 0) {
      targetPos
        .copy(p.pos)
        .addScaledVector(fwd, -7.2)
        .addScaledVector(right, 4.4)
        .add(new THREE.Vector3(0, 3.2, 0));
      targetLook.copy(p.pos).addScaledVector(fwd, 5);
    } else if (this.cameraModeIdx === 1) {
      // Interior / Driver Cockpit Cam (shows steering wheel, animated hands & open sunroof above!)
      const dims = p.meshCtrl.dims;
      const eyeY = dims.groundClearance + dims.lowerHeight + dims.cabinHeight * 0.64;
      const driverRight = -(p.meshCtrl.driverOffsetX || -0.32); // right = -X -> +0.32 along right vector
      targetPos
        .copy(p.pos)
        .addScaledVector(fwd, dims.cabinZ - 0.16)
        .addScaledVector(right, driverRight)
        .add(new THREE.Vector3(0, eyeY, 0));
      targetLook
        .copy(p.pos)
        .addScaledVector(fwd, 22)
        .addScaledVector(right, driverRight * 0.85)
        .add(new THREE.Vector3(0, eyeY - 0.12, 0));
    } else if (this.cameraModeIdx === 2) {
      // Low Bumper / Hood Cam
      targetPos.copy(p.pos).addScaledVector(fwd, 1.6).add(new THREE.Vector3(0, 0.86, 0));
      targetLook.copy(p.pos).addScaledVector(fwd, 24).add(new THREE.Vector3(0, 0.72, 0));
    } else {
      // Chase Cam (Default — shows open sunroof, car body & highway ahead)
      const distBack = 7.4 + (p.nitroStage === 'shockwave' ? 1.8 : 0);
      targetPos
        .copy(p.pos)
        .addScaledVector(fwd, -distBack)
        .addScaledVector(right, p.driftVisualAngle * -2.2)
        .add(new THREE.Vector3(0, 2.85, 0));
      targetLook.copy(p.pos).addScaledVector(fwd, 11).add(new THREE.Vector3(0, 1.15, 0));
    }

    const lerpFactor = this.cameraModeIdx >= 1 ? 0.96 : 1 - Math.exp(-11 * dt);
    this.camPos.lerp(targetPos, lerpFactor);
    this.camLook.lerp(targetLook, lerpFactor);

    const shake = this.physics.shakeAmount;
    const shakeVec = shake > 0.01
      ? new THREE.Vector3(Math.sin(timeSec * 65) * shake * 0.32, Math.cos(timeSec * 78) * shake * 0.32, 0)
      : new THREE.Vector3();

    this.camera.position.copy(this.camPos).add(shakeVec);
    this.camera.lookAt(this.camLook);

    if (this.cameraModeIdx === 0) {
      this.camera.rotation.z += p.driftVisualAngle * -0.14;
    }
  }

  handlePhysicsEvent(type, data) {
    if (type === 'pickup') {
      this.ui.onBanner?.(data.kind === 'yellow' ? 'LARGE NITRO +45%' : 'NITRO +22%', data.kind === 'yellow' ? 'gold' : 'cyan', 850);
    } else if (type === 'propSmash') {
      this.earnedCredits += 25;
      this.ui.onFeed?.('SMASH +25 CR');
    } else if (type === 'tollSmash') {
      this.combo = 1;
      this.police?.addHeat(75, 'FASTAG TOLL VIOLATION');
      this.ui.onFeed?.('TOLL VIOLATION! +HEAT');
      this.ui.onBanner?.('TOLL BARRIER SMASHED! POLICE ALERTED', 'knockdown', 1500);
    } else if (type === 'spin360') {
      this.stuntCount += 1;
      this.bumpCombo(1);
      this.earnedCredits += 90;
      this.ui.onBanner?.(data.isAir ? 'FLAT SPIN 360°! +90 CR' : '360° SPIN! +90 CR', 'cyan', 1200);
    } else if (type === 'barrelRoll') {
      this.stuntCount += 1;
      this.bumpCombo(1);
      this.earnedCredits += 140;
      this.ui.onBanner?.(`BARREL ROLL x${data.count}! +140 CR`, 'shockwave', 1400);
    } else if (type === 'rampBarrel') {
      this.ui.onFeed?.('BARREL ROLL LAUNCH!');
    } else if (type === 'airLand') {
      const cr = Math.round(data.airTime * 50);
      this.earnedCredits += cr;
      this.ui.onFeed?.(`AIR TIME +${cr} CR`);
    }
  }

  finishRun(busted = false) {
    if (!this.running) return;
    const p = this.physics.player;
    const distMeters = Math.round(p?.distanceMeters || 0);
    const distBonus = Math.round(distMeters * 0.45);
    const totalPayout = busted ? Math.round(this.earnedCredits * 0.5) : distBonus + this.earnedCredits;

    if (totalPayout > 0) this.saveState.addCredits(totalPayout);
    this.saveState.recordEndlessRun({
      distanceMeters: distMeters,
      knockdowns: this.knockdownCount,
      policeKnockdowns: this.policeKnockdownCount,
    });

    if (!busted) this.sound.playFinishFanfare(true);
    this.paused = true;
    this.stopSessionAudioAndControls();

    this.ui.onFinish?.({
      busted,
      distanceMeters: distMeters,
      score: this.score,
      finishTimeMs: this.physics.raceElapsedMs,
      finishBonus: busted ? 0 : distBonus,
      stuntCredits: busted ? totalPayout : this.earnedCredits,
      totalPayout,
      knockdowns: this.knockdownCount,
      policeKnockdowns: this.policeKnockdownCount,
      stunts: this.stuntCount,
    });
  }

  stopSessionAudioAndControls() {
    this.sound.stopEngine();
    this.controls.setActive(false);
  }

  emitHudState() {
    const p = this.physics.player;
    if (!p) return;
    const kmh = Math.round(Math.abs(worldToKmh(p.speed)));
    const gearDisplay =
      p.driveMode === 'P' ? 'P' :
      p.driveMode === 'R' ? 'R' :
      p.driveMode === 'N' ? 'N' :
      String(p.currentGear || 1);
    const inTunnel = this.world.getTunnelFactor ? this.world.getTunnelFactor(p.pos.z) > 0.35 : false;

    this.ui.onHudUpdate?.({
      kmh,
      maxKmh: p.stats.topSpeed,
      gear: gearDisplay,
      driveMode: p.driveMode,
      manualTransmission: p.manualTransmission,
      manualGear: p.manualGear,
      rpmNorm: p.rpmNorm,
      inTunnel,
      progressPct: Math.min(100, ((p.distanceMeters % 1000) / 1000) * 100),
      distanceMeters: Math.round(p.distanceMeters),
      combo: this.combo,
      score: this.score,
      elapsedMs: this.physics.raceElapsedMs,
      nitro: p.nitro,
      nitroStage: p.nitroStage,
      isDrifting: p.isDrifting,
      isWrongWay: Boolean(this.traffic?.isWrongWay),
      approachingToll: this.approachingToll,
      creditsEarned: this.earnedCredits,
      totalCredits: this.saveState.getCredits(),
      policeEnabled: this.police?.enabled,
      heatLevel: this.police?.heatLevel || 0,
      bustedPct: Math.min(100, ((this.police?.bustedTimer || 0) / 3.0) * 100),
      escapePct: Math.min(100, ((this.police?.escapeTimer || 0) / 10.0) * 100),
    });
  }

  drawSpeedLines(player) {
    const canvas = this.speedLinesCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const kmh = worldToKmh(player.speed);
    const threshold = player.stats.topSpeed * 0.72;
    if (kmh < threshold && !player.nitroStage) return;

    const intensity =
      player.nitroStage === 'shockwave' ? 1.0
        : player.nitroStage === 'perfect' ? 0.7
        : player.nitroStage === 'yellow' ? 0.45
        : Math.min(0.4, (kmh - threshold) / 140);

    if (intensity <= 0.05) return;

    // Subtle speed vignette on edges at high velocity / shockwave
    const cx = w * 0.5;
    const cy = h * 0.5;
    const vig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, player.nitroStage === 'shockwave'
      ? `rgba(192, 38, 211, ${0.26 * intensity})`
      : `rgba(2, 6, 23, ${0.32 * intensity})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    const lineCount = Math.floor(22 + intensity * 36);
    const color =
      player.nitroStage === 'shockwave'
        ? `rgba(217, 70, 239, ${0.42 * intensity})`
        : player.nitroStage === 'perfect'
        ? `rgba(0, 240, 255, ${0.38 * intensity})`
        : `rgba(255, 220, 120, ${0.3 * intensity})`;

    ctx.strokeStyle = color;
    ctx.lineWidth = player.nitroStage === 'shockwave' ? 2.4 : 1.5;

    for (let i = 0; i < lineCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const innerR = Math.min(w, h) * (0.34 + Math.random() * 0.14);
      const outerR = Math.max(w, h) * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
      ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
      ctx.stroke();
    }
  }

  drawMinimap() {
    const canvas = this.minimapCanvas;
    if (!canvas || !this.world || !this.physics) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const p = this.physics.player;
    if (!p) return;
    const flashBlue = Math.floor(performance.now() / 160) % 2 === 0;

    const mapX = (wx) => w * 0.5 + ((wx - p.pos.x) / 140) * (w * 0.45);
    const mapY = (wz) => h * 0.76 - ((wz - p.pos.z) / 260) * (h * 0.7);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let dz = -60; dz <= 260; dz += 20) {
      const s = this.world.getSampleAtZ(p.pos.z + dz);
      const rx = mapX(s.pos.x);
      const ry = mapY(s.pos.z);
      if (dz === -60) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();

    if (this.traffic?.enabled) {
      for (const t of this.traffic.vehicles) {
        const tx = mapX(t.pos.x);
        const ty = mapY(t.pos.z);
        if (tx >= 0 && tx <= w && ty >= 0 && ty <= h) {
          ctx.fillStyle = t.direction === -1 ? '#f8fafc' : '#facc15';
          ctx.fillRect(tx - 2, ty - 2, 4, 4);
        }
      }
    }

    if (this.police?.enabled) {
      for (const cop of this.police.units) {
        const cx = mapX(cop.pos.x);
        const cy = mapY(cop.pos.z);
        if (cx >= 0 && cx <= w && cy >= 0 && cy <= h) {
          ctx.beginPath();
          ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = flashBlue ? '#3b82f6' : '#ef4444';
          ctx.fill();
        }
      }
    }

    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.76, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = '#00f0ff';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  togglePause(forceState) {
    if (!this.running) return;
    this.paused = typeof forceState === 'boolean' ? forceState : !this.paused;
    if (!this.paused) {
      this._lastFrameTime = performance.now();
    }
    this.sound.setMuted(this.paused ? true : this.saveState.state.settings.muted);
    this.ui.onPauseChange?.(this.paused);
  }

  setDayNight(isNight) {
    this.world?.setDayNight(isNight);
    if (this.world) {
      this.scene.environment = getProceduralEnvMap(this.renderer, {
        isNight,
        highwayId: this.world.highwayId || 'dwarka',
      });
      this.renderer.toneMappingExposure = isNight ? 1.18 : 1.08;
    }
  }

  setTrafficEnabled(enabled) {
    if (!this.traffic) return;
    if (enabled && !this.traffic.enabled) {
      this.traffic.init(true, 26, this.physics?.player?.pos || null);
    } else if (!enabled && this.traffic.enabled) {
      this.traffic.init(false, 0);
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.speedLinesCanvas) {
      this.speedLinesCanvas.width = w;
      this.speedLinesCanvas.height = h;
    }
  }

  stop() {
    this.running = false;
    this.stopSessionAudioAndControls();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
