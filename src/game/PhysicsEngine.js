import * as THREE from 'three';
import { getEffectiveStats } from '../data/cars.js';

const GRAVITY = 34;
const SPEED_SCALE = 1.12;

export function kmhToWorld(kmh) {
  return (kmh / 3.6) * SPEED_SCALE;
}

export function worldToKmh(worldSpeed) {
  return (worldSpeed / SPEED_SCALE) * 3.6;
}

export class RacerController {
  constructor({ id, name, carSpec, upgrades, isPlayer, meshCtrl, startPos, startYaw, laneOffset }) {
    this.id = id;
    this.name = name;
    this.carSpec = carSpec;
    this.stats = getEffectiveStats(carSpec, upgrades);
    this.isPlayer = isPlayer;
    this.meshCtrl = meshCtrl;

    this.pos = startPos.clone();
    this.yaw = startYaw;
    this.speed = 0;
    this.vy = 0;
    this.isAirborne = false;
    this.airTime = 0;

    // Drift & Stunt state
    this.isDrifting = false;
    this.driftDir = 0;
    this.driftVisualAngle = 0;
    this.spin360Timer = 0;
    this.spin360Dir = 1;
    this.spin360Visual = 0;
    this.isBarrelRolling = false;
    this.barrelRollAngle = 0;
    this.rollCountThisJump = 0;
    this.rampCooldown = 0;
    this.spikePenaltyTimer = 0;

    // Nitro state
    this.nitro = 50;
    this.nitroStage = null; // null | 'yellow' | 'perfect' | 'shockwave'
    this.shockwaveTapWindow = 0;
    this.nitroStageAge = 0;

    this.isSlipstreaming = false;

    // Transmission: 'P' | 'R' | 'N' | 'D'
    this.driveMode = 'D';
    this.manualTransmission = false;
    this.manualGear = 1;
    this.currentGear = 1;
    this.rpmNorm = 0.2;

    // Knockdown / Wreck state
    this.knockedTimer = 0;
    this.invulnTimer = 0;
    this.wreckSpin = 0;

    // Track progress
    this.route = 'main';
    this.u = 0;
    this.splitU = 0;
    this.lateral = laneOffset || 0;
    this.lap = 1;
    this.totalProgress = 0;
    this.distanceMeters = 0;
    this.finished = false;
    this.finishTimeMs = 0;
    this.lapStartMs = 0;
    this.bestLapMs = null;

    // AI personality
    this.aiPreferredLane = laneOffset || 0;
    this.aiWantsSplit = Math.random() < 0.42;
    this.aiSkill = 0.92 + Math.random() * 0.14;
    this.aiNitroCooldown = 1.5 + Math.random() * 3;

    this._skidTimer = 0;
    this._smokeTimer = 0;
    this._windTimer = 0;

    this.syncMesh(0);
  }

  triggerNitroTap() {
    if (this.knockedTimer > 0) return null;

    if (!this.nitroStage) {
      if (this.nitro < 12) return null;
      this.nitroStage = 'yellow';
      this.nitroStageAge = 0;
      if (this.nitro >= 96) {
        this.shockwaveTapWindow = 0.38;
      }
      return 'yellow';
    }

    if (this.nitroStage === 'yellow' && this.shockwaveTapWindow > 0) {
      this.nitroStage = 'shockwave';
      this.shockwaveTapWindow = 0;
      this.nitroStageAge = 0;
      return 'shockwave';
    }

    if (this.nitroStage === 'yellow' && this.nitro >= 34 && this.nitro <= 68) {
      this.nitroStage = 'perfect';
      this.nitroStageAge = 0;
      return 'perfect';
    }

    if (this.nitroStageAge > 0.28) {
      this.nitroStage = null;
      this.shockwaveTapWindow = 0;
      return 'cancel';
    }
    return null;
  }

  trigger360Spin(steerInput) {
    if (this.knockedTimer > 0 || this.spin360Timer > 0) return false;
    this.spin360Timer = 0.56;
    this.spin360Dir = steerInput !== 0 ? Math.sign(steerInput) : 1;
    this.spin360Visual = 0;
    return true;
  }

  addNitro(amount) {
    const capBonus = 1 + (this.stats.nitro - 60) * 0.0025;
    this.nitro = Math.min(100, this.nitro + amount * capBonus);
  }

  syncMesh(time) {
    this.meshCtrl.root.position.copy(this.pos);
    this.meshCtrl.root.rotation.y = this.yaw + this.driftVisualAngle + this.spin360Visual + this.wreckSpin;
    this.meshCtrl.bodyGroup.rotation.z = this.barrelRollAngle;
    this.meshCtrl.updateNitroVisuals(this.nitroStage, time);
  }
}

export class PhysicsWorld {
  constructor(world, particles, soundEngine, callbacks = {}) {
    this.track = world;
    this.particles = particles;
    this.sound = soundEngine;
    this.callbacks = callbacks;
    this.racers = [];
    this.player = null;
    this.totalLaps = 3;
    this.raceElapsedMs = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1.0;
    this.shakeAmount = 0;
  }

  registerRacer(racer) {
    this.racers.push(racer);
    if (racer.isPlayer) this.player = racer;
  }

  update(rawDt, input, time) {
    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      this.timeScale = THREE.MathUtils.lerp(this.timeScale, 0.42, 0.35);
    } else {
      this.timeScale = THREE.MathUtils.lerp(this.timeScale, 1.0, 0.2);
    }

    if (this.shakeAmount > 0) {
      this.shakeAmount = Math.max(0, this.shakeAmount - rawDt * 2.8);
    }

    const dt = Math.min(rawDt, 0.045) * this.timeScale;
    this.raceElapsedMs += dt * 1000;

    for (const r of this.racers) {
      if (r.isPlayer) {
        this.stepRacer(r, dt, input, time);
      } else {
        const aiInput = this.computeAIInput(r, dt);
        this.stepRacer(r, dt, aiInput, time);
      }
    }

    this.handleSlipstream(dt);
    this.handleCarCollisions();

    if (!this.track.isEndless) {
      this.racers.sort((a, b) => {
        if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalProgress - a.totalProgress;
      });
    }
  }

  stepRacer(r, dt, input, time) {
    if (r.rampCooldown > 0) r.rampCooldown -= dt;
    if (r.invulnTimer > 0) r.invulnTimer -= dt;
    if (r.spikePenaltyTimer > 0) r.spikePenaltyTimer -= dt;

    r.meshCtrl.root.visible = r.invulnTimer > 0 ? Math.floor(time * 16) % 2 === 0 : true;

    if (r.knockedTimer > 0) {
      r.knockedTimer -= dt;
      r.speed = Math.max(0, r.speed - 38 * dt);
      r.wreckSpin += 10 * dt;
      r.nitroStage = null;

      const fwd = new THREE.Vector3(Math.sin(r.yaw), 0, Math.cos(r.yaw));
      r.pos.addScaledVector(fwd, r.speed * dt);
      this.snapToRoadHeight(r, dt);

      if (r.knockedTimer <= 0) {
        r.wreckSpin = 0;
        r.invulnTimer = 2.0;
        const s = this.track.isEndless
          ? this.track.getSampleAtZ(r.pos.z)
          : this.track.getSampleAt('main', r.u);
        r.route = 'main';
        r.pos.copy(s.pos).addScaledVector(s.right, THREE.MathUtils.clamp(r.lateral, -6, 6));
        r.yaw = s.yaw;
        r.speed = kmhToWorld(r.stats.topSpeed * 0.45);
      }
      r.syncMesh(time);
      return;
    }

    let nitroSpeedMult = 1.0;
    let nitroAccelMult = 1.0;
    const nitroCapFactor = 0.85 + (r.stats.nitro / 100) * 0.45;

    if (r.nitroStage) {
      r.nitroStageAge += dt;
      if (r.shockwaveTapWindow > 0) r.shockwaveTapWindow -= dt;

      let drain = 22;
      if (r.nitroStage === 'yellow') {
        nitroSpeedMult = 1.16;
        nitroAccelMult = 1.45;
        drain = 22 / nitroCapFactor;
      } else if (r.nitroStage === 'perfect') {
        nitroSpeedMult = 1.24;
        nitroAccelMult = 1.65;
        drain = 13.5 / nitroCapFactor;
      } else if (r.nitroStage === 'shockwave') {
        nitroSpeedMult = 1.36;
        nitroAccelMult = 2.2;
        drain = 24 / nitroCapFactor;
      }

      r.nitro -= drain * dt;
      if (r.nitro <= 0) {
        r.nitro = 0;
        r.nitroStage = null;
        r.shockwaveTapWindow = 0;
      }
    }

    const slipstreamMult = r.isSlipstreaming ? 1.09 : 1.0;
    const spikeMult = r.spikePenaltyTimer > 0 ? 0.55 : 1.0;
    const baseMaxWorld = kmhToWorld(r.stats.topSpeed);
    const gearCaps = [0.22, 0.38, 0.56, 0.74, 0.90, 1.0];
    const manualCap = r.manualTransmission && r.driveMode === 'D' ? gearCaps[r.manualGear - 1] : 1.0;
    const effectiveMaxSpeed = baseMaxWorld * manualCap * nitroSpeedMult * slipstreamMult * spikeMult;

    const accelPower = (26 + (r.stats.acceleration - 60) * 0.72) * nitroAccelMult;
    const throttle = r.finished ? 0.65 : input.throttle;
    const steer = r.finished ? 0 : input.steer;
    const brakeDrift = r.finished ? false : input.drift;

    const minDriftSpeed = kmhToWorld(65);
    const wantsDrift = brakeDrift && r.speed > minDriftSpeed && !r.isAirborne && r.driveMode === 'D';
    if (wantsDrift && Math.abs(steer) > 0.05) {
      r.isDrifting = true;
      r.driftDir = Math.sign(steer);
    } else if (!brakeDrift || r.speed < minDriftSpeed * 0.7) {
      r.isDrifting = false;
    }

    // P / R / N / D Transmission physics
    if (r.driveMode === 'P') {
      r.speed = THREE.MathUtils.lerp(r.speed, 0, 8 * dt);
      if (Math.abs(r.speed) < 0.2) r.speed = 0;
      const targetRpm = throttle > 0 ? 0.88 : 0.18;
      r.rpmNorm = THREE.MathUtils.lerp(r.rpmNorm, targetRpm, 7 * dt);
    } else if (r.driveMode === 'N') {
      if (brakeDrift) r.speed = Math.sign(r.speed) * Math.max(0, Math.abs(r.speed) - 48 * dt);
      else r.speed = THREE.MathUtils.lerp(r.speed, 0, 0.6 * dt);
      const targetRpm = throttle > 0 ? 0.94 : 0.18;
      r.rpmNorm = THREE.MathUtils.lerp(r.rpmNorm, targetRpm, 8 * dt);
    } else if (r.driveMode === 'R') {
      const maxRevSpeed = kmhToWorld(48);
      if (brakeDrift) {
        r.speed = Math.min(0, r.speed + 48 * dt);
      } else if (throttle > 0) {
        if (r.speed > 0) r.speed = Math.max(0, r.speed - 55 * dt);
        else r.speed = Math.max(-maxRevSpeed, r.speed - accelPower * 0.75 * throttle * dt);
      } else {
        r.speed = Math.min(0, r.speed + 10 * dt);
      }
      r.rpmNorm = THREE.MathUtils.clamp(0.22 + (Math.abs(r.speed) / maxRevSpeed) * 0.72, 0.2, 0.98);
    } else {
      // 'D' Drive Mode
      if (r.speed < 0) {
        r.speed = Math.min(0, r.speed + 60 * dt);
      } else if (brakeDrift && !r.isDrifting) {
        r.speed = Math.max(0, r.speed - 52 * dt);
      } else if (throttle > 0) {
        if (r.speed < effectiveMaxSpeed) {
          const lowEndBoost = r.speed < baseMaxWorld * 0.45 ? 1.35 : 1.0;
          r.speed = Math.min(effectiveMaxSpeed, r.speed + accelPower * lowEndBoost * throttle * dt);
        } else {
          r.speed = THREE.MathUtils.lerp(r.speed, effectiveMaxSpeed, 2.5 * dt);
        }
      } else {
        r.speed = Math.max(0, r.speed - 11 * dt);
      }

      // Calculate Auto / Manual Gear & RPM
      const ratio = Math.max(0, r.speed / Math.max(1, baseMaxWorld));
      if (r.manualTransmission) {
        r.currentGear = r.manualGear;
        const prevCap = r.manualGear > 1 ? gearCaps[r.manualGear - 2] : 0;
        const curCap = gearCaps[r.manualGear - 1];
        const span = Math.max(0.1, curCap - prevCap * 0.65);
        r.rpmNorm = THREE.MathUtils.clamp(0.22 + ((ratio - prevCap * 0.65) / span) * 0.76, 0.2, 1.0);
      } else {
        let g = 1;
        for (let idx = 0; idx < gearCaps.length; idx++) {
          if (ratio <= gearCaps[idx]) {
            g = idx + 1;
            break;
          }
          g = 6;
        }
        r.currentGear = g;
        const prevCap = g > 1 ? gearCaps[g - 2] : 0;
        const curCap = gearCaps[g - 1];
        r.rpmNorm = THREE.MathUtils.clamp(0.22 + ((ratio - prevCap) / Math.max(0.08, curCap - prevCap)) * 0.75, 0.2, 0.98);
      }
    }

    const handlingNorm = r.stats.handling / 100;
    if (r.isDrifting) {
      const driftDrag = (1 - handlingNorm * 0.68) * 14;
      r.speed = Math.max(minDriftSpeed, r.speed - driftDrag * dt);
      r.addNitro(15 * dt);
    }

    const speedFactor = THREE.MathUtils.clamp(Math.abs(r.speed) / 18, 0.25, 1.0);
    const revSign = r.speed < -0.5 ? -1 : 1;
    const baseTurnRate = 1.48 + handlingNorm * 0.62;
    let turnRate = steer * baseTurnRate * speedFactor * revSign;
    if (r.isDrifting) {
      const driftSteer = steer !== 0 ? steer : r.driftDir * 0.6;
      turnRate = (driftSteer * 1.42 + r.driftDir * 0.45) * (0.9 + handlingNorm * 0.45);
    }
    if (!r.isAirborne && Math.abs(r.speed) > 0.3) {
      r.yaw += turnRate * dt;
    } else if (r.isAirborne) {
      r.yaw += steer * 0.55 * dt;
    }

    const targetDriftVis = r.isDrifting ? r.driftDir * 0.34 : steer * 0.05;
    r.driftVisualAngle = THREE.MathUtils.lerp(r.driftVisualAngle, targetDriftVis, 9 * dt);

    if (r.spin360Timer > 0) {
      r.spin360Timer -= dt;
      const progress = 1 - Math.max(0, r.spin360Timer) / 0.56;
      r.spin360Visual = r.spin360Dir * progress * Math.PI * 2;
      if (r.spin360Timer <= 0) {
        r.spin360Visual = 0;
        r.addNitro(12);
        if (r.isPlayer) {
          this.callbacks.onEvent?.('spin360', { isAir: r.isAirborne });
        }
      }
    }

    const fwd = new THREE.Vector3(Math.sin(r.yaw), 0, Math.cos(r.yaw));
    r.pos.addScaledVector(fwd, r.speed * dt);
    r.distanceMeters += r.speed * dt;

    this.updateTrackAndAirPhysics(r, dt);
    this.checkRamps(r);
    this.checkPickups(r);
    this.checkProps(r);
    this.checkTollBarriers(r);

    if (r.isDrifting && !r.isAirborne) {
      r._skidTimer -= dt;
      r._smokeTimer -= dt;
      const rearRight = new THREE.Vector3(-Math.cos(r.yaw), 0, Math.sin(r.yaw));
      if (r._skidTimer <= 0) {
        r._skidTimer = 0.032;
        const rearCenter = r.pos.clone().addScaledVector(fwd, -1.4);
        this.particles.emitSkid(rearCenter.clone().addScaledVector(rearRight, -0.85), r.yaw + r.driftVisualAngle);
        this.particles.emitSkid(rearCenter.clone().addScaledVector(rearRight, 0.85), r.yaw + r.driftVisualAngle);
      }
      if (r._smokeTimer <= 0) {
        r._smokeTimer = 0.05;
        const rearCenter = r.pos.clone().addScaledVector(fwd, -1.65);
        this.particles.emitSmoke(rearCenter.clone().addScaledVector(rearRight, (Math.random() - 0.5) * 1.4));
      }
    }

    r.meshCtrl.updateWheels(r.speed, steer, dt);
    r.meshCtrl.setBrakeIntensity(brakeDrift || r.isDrifting || r.driveMode === 'P' ? 3.5 : 1.0);
    r.meshCtrl.setReverseLight(r.driveMode === 'R');
    r.syncMesh(time);
  }

  updateTrackAndAirPhysics(r, dt) {
    if (!this.track.isEndless) {
      if (r.route === 'main' && r.u >= 0.345 && r.u <= 0.382) {
        const splitCheck = this.track.closestPointOnRoute(r.pos, 'split', 0.06);
        const mainCheck = this.track.closestPointOnRoute(r.pos, 'main', r.u);
        if (splitCheck.distSq < mainCheck.distSq * 0.92 && Math.abs(splitCheck.lateral) < this.track.splitHalfWidth + 1) {
          r.route = 'split';
          r.splitU = splitCheck.sample.u;
        }
      } else if (r.route === 'split' && r.splitU >= 0.94) {
        r.route = 'main';
      }
    }

    const hint = r.route === 'split' ? r.splitU : r.u;
    const proj = this.track.closestPointOnRoute(r.pos, r.route, hint);
    const halfW = r.route === 'split' ? this.track.splitHalfWidth : this.track.roadHalfWidth;

    const prevU = r.u;
    if (r.route === 'split') {
      r.splitU = proj.sample.u;
      r.u = THREE.MathUtils.lerp(this.track.splitEntryU, this.track.splitExitU, r.splitU);
    } else {
      r.u = proj.sample.u;
    }

    if (!this.track.isEndless && prevU > 0.88 && r.u < 0.12) {
      if (!r.finished) {
        const lapDuration = this.raceElapsedMs - r.lapStartMs;
        if (lapDuration > 8000 && (!r.bestLapMs || lapDuration < r.bestLapMs)) {
          r.bestLapMs = lapDuration;
        }
        r.lapStartMs = this.raceElapsedMs;

        if (r.lap >= this.totalLaps) {
          r.finished = true;
          r.finishTimeMs = this.raceElapsedMs;
          if (r.isPlayer) {
            this.callbacks.onEvent?.('finish', { finishTimeMs: r.finishTimeMs, bestLapMs: r.bestLapMs });
          }
        } else {
          r.lap += 1;
          if (r.isPlayer) {
            this.callbacks.onEvent?.('lap', { lap: r.lap, totalLaps: this.totalLaps });
          }
        }
      }
    }

    r.totalProgress = this.track.isEndless ? r.pos.z : (r.lap - 1) + r.u;
    r.lateral = proj.lateral;

    const maxLat = halfW - 1.2;
    if (Math.abs(proj.lateral) > maxLat) {
      const sign = Math.sign(proj.lateral);
      const excess = Math.abs(proj.lateral) - maxLat;
      r.pos.addScaledVector(proj.sample.right, -sign * excess);
      r.lateral = sign * maxLat;

      const yawDiff = normalizeAngle(proj.sample.yaw - r.yaw);
      r.yaw += yawDiff * Math.min(1, 7.5 * dt);
      r.speed *= 1 - 0.18 * dt;

      if (excess > 0.25 && r.speed > 18) {
        const wallPt = r.pos.clone().addScaledVector(proj.sample.right, sign * 0.9);
        wallPt.y += 0.5;
        this.particles.emitSparks(wallPt, 2, 0xffaa00);
      }
    }

    const groundY = proj.sample.pos.y;
    if (r.isAirborne) {
      r.airTime += dt;
      r.vy -= GRAVITY * dt;
      r.pos.y += r.vy * dt;

      if (r.isBarrelRolling) {
        r.barrelRollAngle += 7.4 * dt;
        const completed = Math.floor(Math.abs(r.barrelRollAngle) / (Math.PI * 2));
        if (completed > r.rollCountThisJump) {
          r.rollCountThisJump = completed;
          r.addNitro(24);
          if (r.isPlayer) {
            this.callbacks.onEvent?.('barrelRoll', { count: r.rollCountThisJump });
          }
        }
      }

      if (r.pos.y <= groundY) {
        r.pos.y = groundY;
        r.vy = 0;
        r.isAirborne = false;
        r.isBarrelRolling = false;
        r.barrelRollAngle = 0;

        if (r.airTime > 0.35 && r.isPlayer) {
          this.shakeAmount = Math.min(0.8, r.airTime * 0.45);
          r.addNitro(Math.min(20, r.airTime * 10));
          this.callbacks.onEvent?.('airLand', { airTime: r.airTime });
        }
        r.airTime = 0;
        r.rollCountThisJump = 0;
        this.particles.emitSparks(r.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 6, 0x00f0ff);
      }
    } else {
      r.pos.y = THREE.MathUtils.lerp(r.pos.y, groundY, Math.min(1, 18 * dt));
    }
  }

  snapToRoadHeight(r, dt) {
    const proj = this.track.closestPointOnRoute(r.pos, r.route, r.route === 'split' ? r.splitU : r.u);
    r.pos.y = THREE.MathUtils.lerp(r.pos.y, proj.sample.pos.y, Math.min(1, 12 * dt));
  }

  checkRamps(r) {
    if (r.isAirborne || r.rampCooldown > 0) return;
    for (const ramp of this.track.ramps) {
      if (ramp.route !== r.route) continue;
      const dx = r.pos.x - ramp.worldPos.x;
      const dz = r.pos.z - ramp.worldPos.z;
      if (dx * dx + dz * dz < (ramp.length * 0.55) ** 2) {
        const rel = new THREE.Vector3(dx, 0, dz);
        const forwardProgress = rel.dot(ramp.tangent);
        const lateralDist = Math.abs(rel.clone().cross(ramp.tangent).y);

        if (lateralDist < ramp.width * 0.62 && forwardProgress > 0.5 && forwardProgress < ramp.length * 0.55) {
          r.rampCooldown = 1.2;
          r.isAirborne = true;
          r.airTime = 0;
          r.rollCountThisJump = 0;
          const speedRatio = r.speed / kmhToWorld(300);
          r.vy = (ramp.type === 'barrel' ? 16.5 : 14.2) + speedRatio * 5.5;
          r.speed = Math.max(r.speed, kmhToWorld(210));

          if (ramp.type === 'barrel') {
            r.isBarrelRolling = true;
            r.barrelRollAngle = 0.05;
            if (r.isPlayer) {
              this.slowMoTimer = 0.28;
              this.sound.playStunt('barrel');
              this.callbacks.onEvent?.('rampBarrel', {});
            }
          } else if (r.isPlayer) {
            this.sound.playStunt('jump');
            this.callbacks.onEvent?.('rampJump', {});
          }
          break;
        }
      }
    }
  }

  checkPickups(r) {
    for (const p of this.track.nitroPickups) {
      if (!p.active || p.route !== r.route) continue;
      const dx = r.pos.x - p.basePos.x;
      const dz = r.pos.z - p.basePos.z;
      const dy = Math.abs(r.pos.y - (p.basePos.y - 1.25));
      if (dx * dx + dz * dz < 6.8 && dy < 4.5) {
        p.active = false;
        p.mesh.visible = false;
        p.respawnTimer = 6.5;
        r.addNitro(p.amount);
        if (r.isPlayer) {
          this.sound.playPickup(p.kind === 'yellow');
          this.particles.emitSparks(p.basePos, 10, p.kind === 'yellow' ? 0xfacc15 : 0x00f0ff);
          this.callbacks.onEvent?.('pickup', { kind: p.kind, amount: p.amount });
        }
      }
    }
  }

  checkProps(r) {
    for (const prop of this.track.props) {
      if (prop.hit) continue;
      const dx = r.pos.x - prop.homePos.x;
      const dz = r.pos.z - prop.homePos.z;
      if (dx * dx + dz * dz < 5.2 && Math.abs(r.pos.y - prop.homePos.y) < 3.0) {
        prop.hit = true;
        prop.flyTimer = 1.4;
        prop.respawnTimer = 18;
        const fwd = new THREE.Vector3(Math.sin(r.yaw), 0, Math.cos(r.yaw));
        prop.vel
          .copy(fwd)
          .multiplyScalar(r.speed * 0.85 + 10)
          .add(new THREE.Vector3((Math.random() - 0.5) * 14, 12 + Math.random() * 8, (Math.random() - 0.5) * 14));
        prop.angVel.set((Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15, (Math.random() - 0.5) * 15);
        r.addNitro(4.5);

        if (r.isPlayer) {
          this.sound.playPropSmash();
          this.particles.emitSparks(prop.homePos, 5, 0xff5e1a);
          this.callbacks.onEvent?.('propSmash', {});
        }
      }
    }
  }

  checkTollBarriers(r) {
    if (!this.track.tollBarriers) return;
    for (const b of this.track.tollBarriers) {
      if (b.hit || b.plaza?.scanned) continue;
      const dx = r.pos.x - b.worldPos.x;
      const dz = r.pos.z - b.worldPos.z;
      if (dx * dx + dz * dz < 14 && Math.abs(r.pos.y - b.worldPos.y) < 3.2) {
        b.hit = true;
        if (b.plaza) b.plaza.violated = true;
        b.flyTimer = 1.4;
        b.respawnTimer = 24;
        b.vel.set((Math.random() - 0.5) * 14, 18, 22);
        b.angVel.set(12, 8, 14);
        r.addNitro(8);

        if (r.isPlayer) {
          this.sound.playPropSmash();
          this.particles.emitSparks(b.worldPos, 14, 0xff2e93);
          this.callbacks.onEvent?.('tollSmash', {});
        }
      }
    }
  }

  handleSlipstream(dt) {
    const p = this.player;
    if (!p || p.knockedTimer > 0) return;

    const pFwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    let drafting = false;

    for (const other of this.racers) {
      if (other === p || other.knockedTimer > 0) continue;
      const toOther = new THREE.Vector3().subVectors(other.pos, p.pos);
      const distFwd = toOther.dot(pFwd);
      if (distFwd > 3.5 && distFwd < 28) {
        const lat = toOther.clone().addScaledVector(pFwd, -distFwd).length();
        if (lat < 2.6) {
          drafting = true;
          break;
        }
      }
    }

    p.isSlipstreaming = drafting;
    if (drafting) {
      p.addNitro(11 * dt);
      p._windTimer -= dt;
      if (p._windTimer <= 0) {
        p._windTimer = 0.045;
        this.particles.emitSlipstreamStreak(p.pos, p.yaw, pFwd.clone().multiplyScalar(p.speed));
      }
    }
  }

  handleCarCollisions() {
    for (let i = 0; i < this.racers.length; i++) {
      const a = this.racers[i];
      if (a.knockedTimer > 0) continue;

      for (let j = i + 1; j < this.racers.length; j++) {
        const b = this.racers[j];
        if (b.knockedTimer > 0) continue;

        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const dy = Math.abs(b.pos.y - a.pos.y);
        const distSq = dx * dx + dz * dz;

        if (distSq < 9.6 && dy < 2.2) {
          const dist = Math.sqrt(distSq) || 0.01;
          const nx = dx / dist;
          const nz = dz / dist;
          const impactPt = a.pos.clone().lerp(b.pos, 0.5).add(new THREE.Vector3(0, 0.6, 0));

          const playerInvolved = a.isPlayer || b.isPlayer;
          if (playerInvolved) {
            const p = a.isPlayer ? a : b;
            const ai = a.isPlayer ? b : a;

            if (ai.invulnTimer <= 0) {
              const isShockwave = p.nitroStage === 'shockwave';
              const isSpinning = p.spin360Timer > 0;
              const ramBonus = (p.carSpec.ramPower || 1) >= 1.35 && p.speed > 40;
              const highSpeedSlam = p.speed - ai.speed > 13 || (p.speed > 55 && Math.abs(p.speed - ai.speed) > 7);

              if (isShockwave || isSpinning || ramBonus || highSpeedSlam) {
                ai.knockedTimer = 2.4;
                ai.speed *= 0.35;
                p.addNitro(35);
                this.slowMoTimer = 0.38;
                this.shakeAmount = 1.0;
                this.sound.playKnockdown();
                this.particles.emitSparks(impactPt, 24, isShockwave ? 0xd946ef : 0xffb800);
                this.callbacks.onEvent?.('knockdown', {
                  victim: ai.name,
                  method: isShockwave ? 'SHOCKWAVE' : isSpinning ? '360° SPIN' : ramBonus ? 'HEAVY RAM' : 'SLAM',
                });
                continue;
              }
            }
          }

          const overlap = (3.1 - dist) * 0.55;
          a.pos.x -= nx * overlap;
          a.pos.z -= nz * overlap;
          b.pos.x += nx * overlap;
          b.pos.z += nz * overlap;
          this.particles.emitSparks(impactPt, 6, 0xffcc00);
        }
      }
    }
  }

  computeAIInput(ai, dt) {
    const playerProg = this.player ? this.player.totalProgress : ai.totalProgress;
    const progDiff = playerProg - ai.totalProgress;
    let rubberMult = 1.0;
    if (progDiff > 0.04) rubberMult = Math.min(1.22, 1 + progDiff * 1.4);
    else if (progDiff < -0.04) rubberMult = Math.max(0.84, 1 + progDiff * 1.1);

    if (ai.route === 'main' && ai.aiWantsSplit && ai.u > 0.32 && ai.u < 0.37) {
      ai.aiPreferredLane = -11;
    } else if (ai.route === 'split') {
      ai.aiPreferredLane = 0;
    } else if (ai.u > 0.52) {
      ai.aiPreferredLane = THREE.MathUtils.clamp(ai.aiPreferredLane, -8, 8);
    }

    const lookU = ai.route === 'split' ? Math.min(1, ai.splitU + 0.055) : (ai.u + 0.024) % 1;
    const targetSample = this.track.getSampleAt(ai.route, lookU);
    const targetPos = targetSample.pos.clone().addScaledVector(targetSample.right, ai.aiPreferredLane);

    const toTarget = new THREE.Vector3().subVectors(targetPos, ai.pos);
    const desiredYaw = Math.atan2(toTarget.x, toTarget.z);
    const yawErr = normalizeAngle(desiredYaw - ai.yaw);

    const steer = THREE.MathUtils.clamp(yawErr * 2.1, -1, 1);
    const sharpTurn = Math.abs(yawErr) > 0.42;

    ai.aiNitroCooldown -= dt;
    if (ai.aiNitroCooldown <= 0 && !sharpTurn && ai.nitro > 45 && !ai.nitroStage) {
      ai.triggerNitroTap();
      ai.aiNitroCooldown = 4.5 + Math.random() * 4;
    }

    return {
      throttle: THREE.MathUtils.clamp(ai.aiSkill * rubberMult, 0.72, 1.12),
      steer,
      drift: sharpTurn && ai.speed > 45,
    };
  }
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
