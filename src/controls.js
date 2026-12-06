// First-person look-around for the cabin.
// Drag (mouse or touch) to look, WASD / arrows to walk, C to jump to the pilot view.
// The player is kept inside the round room and out of the console.
import * as THREE from 'three';

export class Walker {
  constructor(camera, dom, { radius = 4.3, eye = 1.62 } = {}) {
    this.cam = camera;
    this.radius = radius;
    this.eye = eye;
    this.pos = new THREE.Vector3(0, eye, 2.6);
    this.yaw = 0; this.pitch = -0.12;
    this.keys = new Set();
    this.fly = null;                       // active camera move {from, to, t}
    this.enabled = true;

    dom.addEventListener('pointerdown', e => {
      this.drag = true; this.lx = e.clientX; this.ly = e.clientY;
      dom.setPointerCapture(e.pointerId); dom.style.cursor = 'grabbing';
    });
    dom.addEventListener('pointermove', e => {
      if (!this.drag || !this.enabled) return;
      const k = (e.pointerType === 'touch' ? 0.006 : 0.0042) * (this.lookScale ?? 1);   // a long lens needs a gentler drag
      if (this.dragHook) {                                // while piloting, dragging steers the ship instead of the camera
        this.dragHook((e.clientX - this.lx) * k, (e.clientY - this.ly) * k);
        this.lx = e.clientX; this.ly = e.clientY;
        return;
      }
      this.yaw -= (e.clientX - this.lx) * k;
      this.pitch -= (e.clientY - this.ly) * k;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -(this.pitchMax ?? 1.2), this.pitchMax ?? 1.2);
      this.lx = e.clientX; this.ly = e.clientY;
      this.fly = null;
    });
    const up = () => { this.drag = false; dom.style.cursor = 'grab'; };
    dom.addEventListener('pointerup', up);
    dom.addEventListener('pointercancel', up);
    addEventListener('keydown', e => this.keys.add(e.code));
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  // Smoothly move the camera to a spot, looking at a point.
  goTo(pos, look, dur = 1.2) {
    const d = new THREE.Vector3().subVectors(look, pos);
    const yaw = Math.atan2(-d.x, -d.z);
    const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    let dy = yaw - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.fly = { p0: this.pos.clone(), p1: pos.clone(), y0: this.yaw, y1: this.yaw + dy, q0: this.pitch, q1: pitch, t: 0, dur };
  }

  update(dt) {
    if (this.fly) {
      const f = this.fly; f.t = Math.min(1, f.t + dt / f.dur);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.pos.lerpVectors(f.p0, f.p1, e);
      this.yaw = THREE.MathUtils.lerp(f.y0, f.y1, e);
      this.pitch = THREE.MathUtils.lerp(f.q0, f.q1, e);
      if (f.t >= 1) this.fly = null;
    } else if (this.enabled && !this.noWalk) {          // noWalk: the same keys are flying the ship
      const k = this.keys, sp = (k.has('ShiftLeft') ? 3.4 : 2.0) * dt;
      let fx = 0, fz = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) fz -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) fz += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) fx += 1;
      if (fx || fz) {
        const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
        this.pos.x += (fx * c + fz * s) * sp;
        this.pos.z += (-fx * s + fz * c) * sp;
        this.pos.y = this.eye;
        this.collide();
      }
    }
    this.cam.position.copy(this.pos);
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  collide() {
    const p = this.pos;
    let r = Math.hypot(p.x, p.z);
    if (r > this.radius) { p.x *= this.radius / r; p.z *= this.radius / r; r = this.radius; }
    // round obstacles (the dining table and its chairs)
    for (const o of this.obstacles || []) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz);
      if (d < o.r && d > 1e-4) { p.x = o.x + dx * o.r / d; p.z = o.z + dz * o.r / d; }
    }
    // the console is an island (set by main.js from the ship): keep out of its arc, walk round it
    const k = this.console;
    if (k) {
      const qx = p.x, qz = p.z - k.ck, rq = Math.hypot(qx, qz);
      const a = Math.atan2(qx, qz), off = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)));
      const r0 = k.C0 - 0.3, r1 = k.C1 + 0.25;
      if (off < k.CA + 0.12 && rq > r0 && rq < r1) {
        const to = rq - r0 < r1 - rq ? r0 : r1;        // out the nearer side
        p.x = qx * to / rq; p.z = qz * to / rq + k.ck;
      }
    }
  }
}
