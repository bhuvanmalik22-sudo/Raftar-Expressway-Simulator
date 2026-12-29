import * as THREE from 'three';
import { buildPoliceCarMesh } from '../three/CarBuilder.js';
import { createSpikeStripMesh } from '../three/HighwayProps.js';
import { kmhToWorld, worldToKmh } from './PhysicsEngine.js';

/**
 * 1-to-5 Star Police Heat & Pursuit System:
 * - White-and-blue Highway Patrols, Star 3 Interceptor SUVs + Roadblocks,
 *   Star 4-5 Armored Interceptors + Wide Roadblocks + Jumpable Spike Strips.
 * - Tracks Heat Stars, Police Knockdowns, Busted timer (<20 km/h for 3s), and Escape timer (10s).
 */
export class PoliceManager {
  constructor(scene, world, particles, sound, callbacks = {}) {
    this.scene = scene;
    this.world = world;
    this.particles = particles;
    this.sound = sound;
    this.callbacks = callbacks;

    this.group = new THREE.Group();
    scene.add(this.group);

    this.enabled = false;
    this.units = [];
    this.roadblocks = [];
    this.spikeStrips = [];

    this.heatScore = 0; // 0..500 -> maps to 0..5 stars
    this.heatLevel = 0; // 0..5
    this.bustedTimer = 0;
    this.escapeTimer = 0;
    this.isBusted = false;

    this._roadblockCooldown = 10;
    this._speedingCheckTimer = 0;
  }

  init(enabled) {
    this.clear();
    this.enabled = enabled;
    this.heatScore = 0;
    this.heatLevel = 0;
    this.bustedTimer = 0;
    this.escapeTimer = 0;
    this.isBusted = false;
    this._roadblockCooldown = 12;

    if (!enabled) return;

    // Seed 1 ambient patrol cruiser ahead so speeding past triggers Heat 1 naturally
    this.spawnPatrolUnit('patrol', true);
  }

  clear() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.units = [];
    this.roadblocks = [];
    this.spikeStrips = [];
  }

  addHeat(amount, reason = '') {
    if (!this.enabled || this.isBusted) return;
    const prevLevel = this.heatLevel;
    this.heatScore = Math.min(500, this.heatScore + amount);
    this.heatLevel = Math.min(5, Math.floor(this.heatScore / 100) + (this.heatScore >= 18 ? 1 : 0));
    if (this.heatScore < 18) this.heatLevel = 0;

    if (this.heatLevel > prevLevel) {
      this.escapeTimer = 0;
      this.callbacks.onHeatUp?.(this.heatLevel, reason);
      this.syncUnitCount();
    }
  }

  syncUnitCount() {
    const desired =
      this.heatLevel === 0 ? 1 :
      this.heatLevel === 1 ? 2 :
      this.heatLevel === 2 ? 3 :
      this.heatLevel === 3 ? 3 :
      this.heatLevel === 4 ? 4 : 5;

    while (this.units.length < desired) {
      let type = 'patrol';
      if (this.heatLevel >= 4 && this.units.length % 2 === 1) type = 'armored';
      else if (this.heatLevel >= 3) type = 'interceptor';
      this.spawnPatrolUnit(type, this.heatLevel === 0);
    }
  }

  spawnPatrolUnit(unitType, ambientCruiser = false) {
    const meshCtrl = buildPoliceCarMesh(unitType);
    this.group.add(meshCtrl.root);

    const unit = {
      id: `cop-${Math.random().toString(36).slice(2, 7)}`,
      unitType,
      meshCtrl,
      pos: new THREE.Vector3(),
      yaw: 0,
      speed: kmhToWorld(ambientCruiser ? 95 : 220),
      laneOffset: ambientCruiser ? 4 + Math.random() * 8 : (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 6),
      u: 0.08,
      knockedTimer: 0,
      wreckSpin: 0,
      ambientCruiser,
      needsPlacement: true,
    };
    this.units.push(unit);
  }

  spawnRoadblockAhead(player) {
    const isWide = this.heatLevel >= 4;
    const blockGroup = new THREE.Group();
    const s = this.world.isEndless
      ? this.world.getSampleAtZ(player.pos.z + 240)
      : this.world.getSampleAt('main', (player.u + 0.08) % 1);

    blockGroup.position.copy(s.pos);
    blockGroup.rotation.y = s.yaw;
    this.group.add(blockGroup);

    // Choose gap lane so player can thread through!
    const gapLateral = (Math.random() < 0.5 ? -1 : 1) * (isWide ? 8.5 : 6.0);
    const carPositions = isWide ? [-11, -2.5, 4.5, 11.5] : [-9.5, 0, 9.5];
    const parkedColliders = [];

    for (const lx of carPositions) {
      if (Math.abs(lx - gapLateral) < 4.5) continue;
      const cruiser = buildPoliceCarMesh(isWide ? 'armored' : 'patrol');
      cruiser.root.position.set(lx, 0, 0);
      cruiser.root.rotation.y = Math.PI * 0.42 * (lx > 0 ? 1 : -1);
      blockGroup.add(cruiser.root);

      const worldPos = s.pos.clone().addScaledVector(s.right, lx);
      parkedColliders.push({ worldPos, cruiser, hit: false });
    }

    // Add Spike Strip in the open gap at Heat 4-5 (jumpable or dodgeable on shoulder)!
    let spikeObj = null;
    if (isWide) {
      const stripMesh = createSpikeStripMesh(7.5);
      stripMesh.position.set(gapLateral, 0, 3.5);
      blockGroup.add(stripMesh);
      spikeObj = {
        mesh: stripMesh,
        worldPos: s.pos.clone().addScaledVector(s.right, gapLateral).addScaledVector(s.tangent, 3.5),
        width: 7.5,
        triggered: false,
      };
      this.spikeStrips.push(spikeObj);
    }

    this.roadblocks.push({
      group: blockGroup,
      centerPos: s.pos.clone(),
      colliders: parkedColliders,
      life: 16,
    });
  }

  update(dt, time, player) {
    if (!this.enabled || !player || this.isBusted) return;

    const playerKmh = worldToKmh(player.speed);

    // Passive heat escalation when speeding near ambient patrol
    this._speedingCheckTimer -= dt;
    if (this.heatLevel === 0 && this._speedingCheckTimer <= 0) {
      this._speedingCheckTimer = 0.25;
      for (const u of this.units) {
        if (u.pos.distanceTo(player.pos) < 55 && playerKmh > 125) {
          this.addHeat(45, 'EXCESSIVE SPEEDING');
          break;
        }
      }
    }

    // Spawn Roadblocks at Heat 3+
    if (this.heatLevel >= 3) {
      this._roadblockCooldown -= dt;
      if (this._roadblockCooldown <= 0) {
        this._roadblockCooldown = this.heatLevel >= 4 ? 13 : 18;
        this.spawnRoadblockAhead(player);
      }
    }

    let closestCopDist = Infinity;

    for (const u of this.units) {
      u.meshCtrl.updateSirenLights?.(time);

      // Initial placement near player
      if (u.needsPlacement) {
        u.needsPlacement = false;
        if (this.world.isEndless) {
          const zOff = u.ambientCruiser ? 140 : -42 - Math.random() * 25;
          const s = this.world.getSampleAtZ(player.pos.z + zOff);
          u.pos.copy(s.pos).addScaledVector(s.right, u.laneOffset);
          u.yaw = s.yaw;
        } else {
          const uOff = u.ambientCruiser ? 0.05 : -0.02;
          u.u = (player.u + uOff + 1) % 1;
          const s = this.world.getSampleAt('main', u.u);
          u.pos.copy(s.pos).addScaledVector(s.right, u.laneOffset);
          u.yaw = s.yaw;
        }
      }

      if (u.knockedTimer > 0) {
        u.knockedTimer -= dt;
        u.speed = Math.max(0, u.speed - 36 * dt);
        u.wreckSpin += 11 * dt;
        const fwd = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw));
        u.pos.addScaledVector(fwd, u.speed * dt);
        u.meshCtrl.root.position.copy(u.pos);
        u.meshCtrl.root.rotation.y = u.yaw + u.wreckSpin;
        if (u.knockedTimer <= 0) {
          u.wreckSpin = 0;
          u.needsPlacement = true;
        }
        continue;
      }

      const distToPlayer = u.pos.distanceTo(player.pos);
      if (this.heatLevel > 0 && distToPlayer < closestCopDist) {
        closestCopDist = distToPlayer;
      }

      if (this.heatLevel === 0 && u.ambientCruiser) {
        // Cruise peacefully ahead
        const proj = this.world.closestPointOnRoute(u.pos, 'main', u.u);
        u.u = proj.sample.u;
        const target = proj.sample.pos.clone().addScaledVector(proj.sample.right, u.laneOffset);
        const desiredYaw = proj.sample.yaw;
        u.yaw = desiredYaw;
        const fwd = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw));
        u.pos.addScaledVector(fwd, u.speed * dt);
        u.pos.lerp(new THREE.Vector3(target.x, proj.sample.pos.y, target.z), 0.15);
        if (distToPlayer > 240 && !this.world.isEndless) u.needsPlacement = true;
        if (this.world.isEndless && u.pos.z < player.pos.z - 60) u.needsPlacement = true;
      } else {
        // Active pursuit AI!
        u.ambientCruiser = false;
        const targetPos = player.pos.clone();
        const toPlayer = new THREE.Vector3().subVectors(targetPos, u.pos);
        const desiredYaw = Math.atan2(toPlayer.x, toPlayer.z);
        const yawDiff = normalizeAngle(desiredYaw - u.yaw);
        u.yaw += THREE.MathUtils.clamp(yawDiff * 4.5, -2.5, 2.5) * dt;

        // Rubber-banded police speed by unit tier
        const tierBonus = u.unitType === 'armored' ? 1.16 : u.unitType === 'interceptor' ? 1.11 : 1.04;
        const catchup = distToPlayer > 35 ? 1.24 : distToPlayer < 8 ? 0.98 : 1.05;
        const desiredSpeed = Math.max(kmhToWorld(180), player.speed * tierBonus * catchup);
        u.speed = THREE.MathUtils.lerp(u.speed, desiredSpeed, 2.8 * dt);

        const fwd = new THREE.Vector3(Math.sin(u.yaw), 0, Math.cos(u.yaw));
        u.pos.addScaledVector(fwd, u.speed * dt);

        const proj = this.world.closestPointOnRoute(u.pos, 'main', u.u);
        u.u = proj.sample.u;
        u.pos.y = THREE.MathUtils.lerp(u.pos.y, proj.sample.pos.y, 12 * dt);

        // Keep on highway width
        if (Math.abs(proj.lateral) > this.world.roadHalfWidth - 1.5) {
          const sign = Math.sign(proj.lateral);
          u.pos.addScaledVector(proj.sample.right, -sign * (Math.abs(proj.lateral) - (this.world.roadHalfWidth - 1.5)));
        }

        // Respawn behind if way too far behind player
        if (distToPlayer > 220) {
          u.needsPlacement = true;
        }
      }

      u.meshCtrl.root.position.copy(u.pos);
      u.meshCtrl.root.rotation.y = u.yaw;
      u.meshCtrl.updateWheels(u.speed, 0, dt);

      // Police vs Player collision & Knockdown!
      if (distToPlayer < 3.4 && Math.abs(u.pos.y - player.pos.y) < 2.3) {
        const impactPt = player.pos.clone().lerp(u.pos, 0.5).add(new THREE.Vector3(0, 0.7, 0));
        const isShockwave = player.nitroStage === 'shockwave';
        const isSpinning = player.spin360Timer > 0;
        const ramPower = player.carSpec.ramPower || 1.0;
        const heavyRam = (ramPower >= 1.35 && player.speed > 38) || (player.speed - u.speed > 14);

        if (isShockwave || isSpinning || heavyRam) {
          u.knockedTimer = 2.6;
          this.particles.emitSparks(impactPt, 26, 0x38bdf8);
          this.sound.playKnockdown();
          player.addNitro(40);
          const reward = u.unitType === 'armored' ? 1000 : u.unitType === 'interceptor' ? 750 : 500;
          this.addHeat(55, 'COP TAKEDOWN');
          this.callbacks.onPoliceKnockdown?.({ unitType: u.unitType, reward });
        } else {
          // Police side-ram slows player
          this.particles.emitSparks(impactPt, 10, 0xff2233);
          this.sound.playPropSmash();
          player.speed *= 0.84;
          const push = new THREE.Vector3().subVectors(player.pos, u.pos).setY(0).normalize();
          player.pos.addScaledVector(push, 1.3);
          u.pos.addScaledVector(push, -1.1);
          if (this.heatLevel === 0) this.addHeat(50, 'RAMMED PATROL');
        }
      }
    }

    // Update Roadblocks & Spike Strips
    this.updateRoadblocks(dt, time, player);

    // BUSTED vs ESCAPE state machine when Heat > 0
    if (this.heatLevel > 0) {
      if (playerKmh < 22 && closestCopDist < 16) {
        this.bustedTimer += dt;
        this.escapeTimer = 0;
        if (this.bustedTimer >= 3.0) {
          this.isBusted = true;
          this.sound.playBusted?.();
          this.callbacks.onBusted?.();
        }
      } else {
        this.bustedTimer = Math.max(0, this.bustedTimer - dt * 1.5);
        if (closestCopDist > 85) {
          this.escapeTimer += dt;
          if (this.escapeTimer >= 10.0) {
            const bonus = this.heatLevel * 1000;
            this.heatLevel = 0;
            this.heatScore = 0;
            this.escapeTimer = 0;
            this.sound.playPickup(true);
            this.callbacks.onEscaped?.({ bonus });
          }
        } else {
          this.escapeTimer = Math.max(0, this.escapeTimer - dt * 0.8);
        }
      }
    }

    // Play police siren when Heat >= 1 and cop is nearby
    this.sound.updateSiren?.(this.heatLevel > 0 && closestCopDist < 110, time);
  }

  updateRoadblocks(dt, time, player) {
    for (let i = this.roadblocks.length - 1; i >= 0; i--) {
      const rb = this.roadblocks[i];
      rb.life -= dt;

      for (const col of rb.colliders) {
        col.cruiser.updateSirenLights?.(time);
        if (col.hit) continue;
        if (col.worldPos.distanceTo(player.pos) < 3.4 && Math.abs(col.worldPos.y - player.pos.y) < 2.4) {
          col.hit = true;
          this.particles.emitSparks(col.worldPos, 24, 0xffaa00);
          if (player.nitroStage === 'shockwave' || player.spin360Timer > 0 || (player.carSpec.ramPower || 1) >= 1.35) {
            col.cruiser.root.position.y += 2.2;
            col.cruiser.root.rotation.z = 0.6;
            this.sound.playKnockdown();
            this.callbacks.onPoliceKnockdown?.({ unitType: 'roadblock', reward: 600 });
          } else {
            player.speed *= 0.45;
            this.sound.playPropSmash();
          }
        }
      }

      if (rb.life <= 0 || (this.world.isEndless && rb.centerPos.z < player.pos.z - 80)) {
        this.group.remove(rb.group);
        this.roadblocks.splice(i, 1);
      }
    }

    for (let i = this.spikeStrips.length - 1; i >= 0; i--) {
      const sp = this.spikeStrips[i];
      if (!sp.triggered && !player.isAirborne) {
        const dx = Math.abs(player.pos.x - sp.worldPos.x);
        const dz = Math.abs(player.pos.z - sp.worldPos.z);
        if (dx < sp.width * 0.55 && dz < 1.8 && Math.abs(player.pos.y - sp.worldPos.y) < 1.5) {
          sp.triggered = true;
          player.spikePenaltyTimer = 2.4;
          player.speed *= 0.55;
          this.sound.playPropSmash();
          this.particles.emitSparks(player.pos, 18, 0xef4444);
          this.callbacks.onSpikeHit?.();
        }
      }
      if (this.world.isEndless && sp.worldPos.z < player.pos.z - 80) {
        this.spikeStrips.splice(i, 1);
      }
    }
  }
}

function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
