import * as THREE from 'three';

/**
 * Lightweight pooled particle & skidmark manager for 60 FPS visual juice:
 * - Drift tire smoke puffs
 * - Wall-scrape / knockdown sparks
 * - Shockwave / Nitro bursts
 * - Persistent fading tire skid marks on asphalt
 * - Slipstream wind ribbons
 */
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.skids = [];
    this.windStreaks = [];

    const sphereGeo = new THREE.SphereGeometry(0.32, 6, 5);
    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.55);

    // Pre-allocate 140 generic particles
    for (let i = 0; i < 140; i++) {
      const isSpark = i >= 85;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(isSpark ? sparkGeo : sphereGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        isSpark,
        active: false,
        life: 0,
        maxLife: 1,
        vel: new THREE.Vector3(),
        grow: 1,
      });
    }

    // Pre-allocate 110 skidmark decals
    const skidGeo = new THREE.PlaneGeometry(0.38, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 110; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x090b10,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const mesh = new THREE.Mesh(skidGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.skids.push({ mesh, mat, active: false, life: 0, maxLife: 2.2 });
    }

    // Pre-allocate 18 slipstream wind streaks
    const windGeo = new THREE.BoxGeometry(0.06, 0.06, 3.2);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(windGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.windStreaks.push({ mesh, mat, active: false, life: 0, maxLife: 0.35, vel: new THREE.Vector3() });
    }

    this._particleCursor = 0;
    this._sparkCursor = 85;
    this._skidCursor = 0;
    this._windCursor = 0;
  }

  emitSmoke(pos, colorHex = 0xcbd5e1) {
    const p = this.particles[this._particleCursor];
    this._particleCursor = (this._particleCursor + 1) % 85;
    p.active = true;
    p.life = 0.55;
    p.maxLife = 0.55;
    p.grow = 2.4;
    p.mat.color.setHex(colorHex);
    p.mat.opacity = 0.45;
    p.mesh.position.copy(pos);
    p.mesh.scale.setScalar(0.6);
    p.mesh.visible = true;
    p.vel.set((Math.random() - 0.5) * 2.5, 1.2 + Math.random() * 1.5, (Math.random() - 0.5) * 2.5);
  }

  emitSparks(pos, count = 8, colorHex = 0xffb800) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this._sparkCursor];
      this._sparkCursor = 85 + ((this._sparkCursor - 85 + 1) % (this.particles.length - 85));
      p.active = true;
      p.life = 0.35 + Math.random() * 0.25;
      p.maxLife = p.life;
      p.grow = 0.3;
      p.mat.color.setHex(colorHex);
      p.mat.opacity = 1;
      p.mesh.position.copy(pos);
      p.mesh.scale.set(1, 1, 1);
      p.mesh.visible = true;
      p.vel.set(
        (Math.random() - 0.5) * 22,
        4 + Math.random() * 12,
        (Math.random() - 0.5) * 22
      );
      p.mesh.lookAt(pos.clone().add(p.vel));
    }
  }

  emitSkid(pos, yaw) {
    const s = this.skids[this._skidCursor];
    this._skidCursor = (this._skidCursor + 1) % this.skids.length;
    s.active = true;
    s.life = 2.4;
    s.maxLife = 2.4;
    s.mesh.position.set(pos.x, pos.y + 0.05, pos.z);
    s.mesh.rotation.y = yaw;
    s.mat.opacity = 0.6;
    s.mesh.visible = true;
  }

  emitSlipstreamStreak(pos, yaw, forwardVel) {
    const w = this.windStreaks[this._windCursor];
    this._windCursor = (this._windCursor + 1) % this.windStreaks.length;
    w.active = true;
    w.life = 0.28;
    w.maxLife = 0.28;
    w.mesh.position.set(
      pos.x + (Math.random() - 0.5) * 2.2,
      pos.y + 0.4 + Math.random() * 0.8,
      pos.z + (Math.random() - 0.5) * 2.2
    );
    w.mesh.rotation.y = yaw;
    w.mat.opacity = 0.65;
    w.mesh.visible = true;
    w.vel.copy(forwardVel).multiplyScalar(-0.35);
  }

  update(dt) {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const ratio = p.life / p.maxLife;
      if (p.isSpark) p.vel.y -= 28 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mat.opacity = ratio * (p.isSpark ? 1 : 0.45);
      if (!p.isSpark) {
        const s = 0.6 + (1 - ratio) * p.grow;
        p.mesh.scale.setScalar(s);
      }
    }

    for (const s of this.skids) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.mat.opacity = (s.life / s.maxLife) * 0.55;
    }

    for (const w of this.windStreaks) {
      if (!w.active) continue;
      w.life -= dt;
      if (w.life <= 0) {
        w.active = false;
        w.mesh.visible = false;
        continue;
      }
      w.mesh.position.addScaledVector(w.vel, dt);
      w.mat.opacity = (w.life / w.maxLife) * 0.65;
    }
  }
}
