import * as THREE from 'three';
import { buildTrafficCarMesh } from '../three/CarBuilder.js';
import { kmhToWorld, worldToKmh } from './PhysicsEngine.js';

const TRAFFIC_KINDS = ['sedan', 'hatchback', 'suv', 'sedan', 'truck', 'hatchback', 'suv', 'bus'];

export class TrafficManager {
  constructor(scene, world, particles, sound, callbacks = {}) {
    this.scene = scene;
    this.world = world;
    this.particles = particles;
    this.sound = sound;
    this.callbacks = callbacks;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.vehicles = [];
    this.enabled = false;
    this.isWrongWay = false;
  }

  getDirectionalLanes() {
    const halfW = this.world.roadHalfWidth || 18;
    const lanesPerSide = this.world.highwayId === 'dwarka' ? 5 : 4;
    const laneW = halfW / lanesPerSide;
    const forwardLanes = [];
    const oncomingLanes = [];

    for (let i = 0; i < lanesPerSide; i++) {
      const dist = Math.max(2.7, Math.min(halfW - 2.3, (i + 0.5) * laneW));
      forwardLanes.push(dist);
      oncomingLanes.push(-dist);
    }
    return { forwardLanes, oncomingLanes };
  }

  pickLaneIndex(kind, lanesPerSide) {
    if (kind === 'truck' || kind === 'bus') {
      const minIdx = Math.min(lanesPerSide - 1, 1);
      return minIdx + Math.floor(Math.random() * (lanesPerSide - minIdx));
    }
    return Math.floor(Math.random() * lanesPerSide);
  }

  pickCruisingSpeedKmh(kind, laneIdx, lanesPerSide) {
    let base = 90;
    let spread = 20;
    if (kind === 'truck') {
      base = 58;
      spread = 14;
    } else if (kind === 'bus') {
      base = 64;
      spread = 14;
    } else if (kind === 'hatchback') {
      base = 78;
      spread = 18;
    } else if (kind === 'sedan') {
      base = 88;
      spread = 24;
    } else if (kind === 'suv') {
      base = 92;
      spread = 24;
    }
    const innerFastBonus = (lanesPerSide - 1 - laneIdx) * 3.5;
    return base + Math.random() * spread + innerFastBonus;
  }

  isSpotClear(lane, z, selfVehicle, minBuffer = 24) {
    const selfLen = selfVehicle.meshCtrl.length || 4.5;
    for (const other of this.vehicles) {
      if (other === selfVehicle || other.wreckedTimer > 0) continue;
      if (Math.abs(other.lane - lane) > 1.5) continue;
      const requiredGap = (selfLen + (other.meshCtrl.length || 4.5)) * 0.5 + minBuffer;
      if (Math.abs(other.z - z) < requiredGap) {
        return false;
      }
    }
    return true;
  }

  findSafePlacement(v, baseZ) {
    const { forwardLanes, oncomingLanes } = this.getDirectionalLanes();
    const lanes = v.direction === 1 ? forwardLanes : oncomingLanes;
    const preferredIdx = this.pickLaneIndex(v.kind, lanes.length);

    for (let attempt = 0; attempt < 18; attempt++) {
      const idx = (preferredIdx + attempt) % lanes.length;
      const candLane = lanes[idx];
      const candZ = baseZ + Math.floor(attempt / lanes.length) * 44;
      if (this.isSpotClear(candLane, candZ, v, 24)) {
        return { lane: candLane, laneIdx: idx, z: candZ };
      }
    }

    const fallbackLane = lanes[preferredIdx];
    return { lane: fallbackLane, laneIdx: preferredIdx, z: baseZ + 120 };
  }

  init(enabled, count = 26, playerPos = null) {
    this.clear();
    this.enabled = Boolean(enabled);
    this.isWrongWay = false;
    if (!this.enabled) return;

    const basePlayerZ = playerPos ? playerPos.z : 0;
    const { forwardLanes, oncomingLanes } = this.getDirectionalLanes();

    for (let i = 0; i < count; i++) {
      const kind = TRAFFIC_KINDS[i % TRAFFIC_KINDS.length];
      const direction = i % 2 === 0 ? 1 : -1;
      const meshCtrl = buildTrafficCarMesh(kind);
      this.group.add(meshCtrl.root);

      const lanes = direction === 1 ? forwardLanes : oncomingLanes;
      const slot = Math.floor(i / 2);
      const roughZ = basePlayerZ + (direction === 1 ? 85 + slot * 46 : 140 + slot * 52);

      const v = {
        id: `traffic-${i}`,
        kind,
        direction,
        meshCtrl,
        lane: lanes[0],
        u: 0.04 + (i / count) * 0.9,
        z: roughZ,
        targetSpeed: 0,
        curSpeed: 0,
        pos: new THREE.Vector3(),
        yaw: 0,
        nearMissCooldown: 0,
        wreckedTimer: 0,
        wreckVel: new THREE.Vector3(),
      };

      const spot = this.findSafePlacement(v, roughZ);
      v.lane = spot.lane;
      v.z = spot.z;
      const kmh = this.pickCruisingSpeedKmh(kind, spot.laneIdx, lanes.length);
      v.targetSpeed = kmhToWorld(kmh);
      v.curSpeed = v.targetSpeed;

      this.positionVehicle(v);
      this.vehicles.push(v);
    }
  }

  positionVehicle(v) {
    const sample = this.world.isEndless
      ? this.world.getSampleAtZ(v.z)
      : this.world.getSampleAt('main', v.u);
    const maxLat = (this.world.roadHalfWidth || 18) - 2.3;
    const clampedLane = Math.max(-maxLat, Math.min(maxLat, v.lane));
    v.pos.copy(sample.pos).addScaledVector(sample.right, clampedLane);
    v.yaw = v.direction === 1 ? sample.yaw : sample.yaw + Math.PI;
    v.meshCtrl.root.position.copy(v.pos);
    v.meshCtrl.root.rotation.y = v.yaw;
    v.meshCtrl.root.rotation.z = 0;

    const tunnelFactor = this.world.getTunnelFactor ? this.world.getTunnelFactor(v.pos.z) : 0;
    const lightFactor = Math.max(this.world.isNight ? 1 : 0, tunnelFactor);
    v.meshCtrl.setLightFactor?.(lightFactor);
  }

  recycleVehicle(v, baseZ) {
    const { forwardLanes, oncomingLanes } = this.getDirectionalLanes();
    const lanes = v.direction === 1 ? forwardLanes : oncomingLanes;
    const spot = this.findSafePlacement(v, baseZ);
    v.lane = spot.lane;
    v.z = spot.z;
    const kmh = this.pickCruisingSpeedKmh(v.kind, spot.laneIdx, lanes.length);
    v.targetSpeed = kmhToWorld(kmh);
    v.curSpeed = v.targetSpeed;
    v.nearMissCooldown = 0;
  }

  clear() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.vehicles = [];
    this.isWrongWay = false;
  }

  honkReaction(playerPos) {
    if (!this.enabled || !playerPos) return;
    const { forwardLanes } = this.getDirectionalLanes();
    const minRightLane = forwardLanes[0] ?? 2.7;
    const maxRightLane = forwardLanes[forwardLanes.length - 1] ?? 18;

    for (const v of this.vehicles) {
      if (v.direction !== 1 || v.wreckedTimer > 0) continue;
      const dz = v.pos.z - playerPos.z;
      if (dz > 4 && dz < 48 && Math.abs(v.pos.x - playerPos.x) < 6) {
        const shift = v.lane >= (minRightLane + maxRightLane) * 0.5 ? 1.1 : -1.1;
        v.lane = Math.max(minRightLane, Math.min(maxRightLane, v.lane + shift));
      }
    }
  }

  update(dt, player) {
    if (!this.enabled || !player) {
      this.isWrongWay = false;
      return;
    }

    const playerKmh = worldToKmh(player.speed);
    const isPlayerWrongWay = player.lateral < -1.2;
    this.isWrongWay = isPlayerWrongWay && playerKmh >= 95 && !player.isAirborne;
    if (this.isWrongWay) {
      player.addNitro(4.5 * dt);
    }

    // Same-lane adaptive spacing so vehicles never catch up and overlap each other
    for (const v of this.vehicles) {
      if (v.wreckedTimer > 0) continue;
      let lead = null;
      let minGap = Infinity;

      for (const other of this.vehicles) {
        if (other === v || other.wreckedTimer > 0 || other.direction !== v.direction) continue;
        if (Math.abs(other.lane - v.lane) > 1.5) continue;

        const aheadDist = (other.z - v.z) * v.direction;
        if (aheadDist > 0) {
          const bumperGap = aheadDist - (v.meshCtrl.length + other.meshCtrl.length) * 0.5;
          if (bumperGap < minGap) {
            minGap = bumperGap;
            lead = other;
          }
        }
      }

      if (lead && minGap < 26) {
        const matchSpeed = Math.min(v.targetSpeed, lead.curSpeed * 0.94);
        v.curSpeed = THREE.MathUtils.lerp(v.curSpeed, matchSpeed, Math.min(1, 6 * dt));
        if (minGap < 5.5) {
          const minCenterSep = (v.meshCtrl.length + lead.meshCtrl.length) * 0.5 + 5.5;
          v.z = lead.z - v.direction * minCenterSep;
          v.curSpeed = Math.min(v.curSpeed, lead.curSpeed);
        }
      } else {
        v.curSpeed = THREE.MathUtils.lerp(v.curSpeed, v.targetSpeed, Math.min(1, 2.5 * dt));
      }
    }

    for (const v of this.vehicles) {
      if (v.nearMissCooldown > 0) v.nearMissCooldown -= dt;

      if (v.wreckedTimer > 0) {
        v.wreckedTimer -= dt;
        v.wreckVel.y -= 24 * dt;
        v.pos.addScaledVector(v.wreckVel, dt);
        v.meshCtrl.root.position.copy(v.pos);
        v.meshCtrl.root.rotation.y += 6 * dt;
        v.meshCtrl.root.rotation.z += 4 * dt;
        if (v.wreckedTimer <= 0) {
          if (this.world.isEndless) {
            this.recycleVehicle(v, player.pos.z + 400 + Math.random() * 280);
          } else {
            v.u = (player.u + 0.12 + Math.random() * 0.65) % 1;
          }
          this.positionVehicle(v);
        }
        continue;
      }

      if (this.world.isEndless) {
        v.z += v.direction * v.curSpeed * dt;
        if (v.direction === 1) {
          if (v.z < player.pos.z - 85 || v.z > player.pos.z + 780) {
            this.recycleVehicle(v, player.pos.z + 420 + Math.random() * 260);
          }
        } else {
          if (v.z < player.pos.z - 85 || v.z > player.pos.z + 940) {
            this.recycleVehicle(v, player.pos.z + 540 + Math.random() * 320);
          }
        }
      } else {
        const uRate = (v.direction * v.curSpeed) / (this.world.mainLength || 2900);
        v.u = (((v.u + uRate * dt) % 1) + 1) % 1;
      }

      this.positionVehicle(v);
      v.meshCtrl.updateWheels?.(v.curSpeed, dt);

      // Collision, Near Miss & Wrong-Way Dodge checks with player
      const dy = Math.abs(v.pos.y - player.pos.y);
      if (dy > 2.6) continue;

      const hitRadX = (v.meshCtrl.width + 2.0) * 0.5;
      const hitRadZ = (v.meshCtrl.length + 4.2) * 0.5;

      const fwd = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw));
      const right = new THREE.Vector3(-Math.cos(v.yaw), 0, Math.sin(v.yaw));
      const rel = new THREE.Vector3(player.pos.x - v.pos.x, 0, player.pos.z - v.pos.z);
      const localZ = Math.abs(rel.dot(fwd));
      const localX = Math.abs(rel.dot(right));

      if (localX < hitRadX && localZ < hitRadZ) {
        const impactPt = player.pos.clone().lerp(v.pos, 0.5).add(new THREE.Vector3(0, 0.8, 0));
        this.particles.emitSparks(impactPt, 16, 0xff8800);
        this.sound.playPropSmash();

        const ramPower = player.carSpec.ramPower || 1.0;
        const isShockwave = player.nitroStage === 'shockwave';
        const isHeavySmash = isShockwave || (ramPower >= 1.35 && player.speed > 34);

        if (isHeavySmash || (v.kind !== 'truck' && v.kind !== 'bus' && player.speed > 45)) {
          v.wreckedTimer = 1.4;
          v.wreckVel.set((Math.random() - 0.5) * 26, 12, Math.cos(player.yaw) * player.speed * 0.8);
          if (!isShockwave) {
            player.speed *= isHeavySmash ? 0.86 : 0.72;
          }
          this.callbacks.onTrafficHit?.({ smashed: true, kind: v.kind, isOncoming: v.direction === -1 });
        } else {
          player.speed *= 0.48;
          const pushSign = rel.dot(right) >= 0 ? 1 : -1;
          player.pos.addScaledVector(right, pushSign * 1.4);
          this.callbacks.onTrafficHit?.({ smashed: false, kind: v.kind, isOncoming: v.direction === -1 });
        }
      } else if (v.nearMissCooldown <= 0 && playerKmh >= 105) {
        const isOncoming = v.direction === -1;
        const wrongWayBonus = isOncoming && isPlayerWrongWay;

        if (localX < hitRadX + 2.3 && localZ < hitRadZ + 1.8) {
          v.nearMissCooldown = 2.5;
          player.addNitro(wrongWayBonus ? 18 : 10);
          this.sound.playPickup(wrongWayBonus);
          this.callbacks.onNearMiss?.({ kind: v.kind, isOncoming, wrongWay: wrongWayBonus });
        } else if (wrongWayBonus && localX < hitRadX + 4.2 && localZ < hitRadZ + 1.8) {
          v.nearMissCooldown = 2.5;
          player.addNitro(14);
          this.sound.playPickup(false);
          this.callbacks.onWrongWayDodge?.({ kind: v.kind });
        }
      }
    }
  }
}
