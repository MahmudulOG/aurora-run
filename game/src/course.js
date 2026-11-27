// course.js — the Aurora Run course: eight glowing rings around the island.
//
// Rings hang over the coast, the ridge and the bay. The next ring burns gold,
// the rest glow teal; fly through the gold one to light the next. After the
// last ring the course sends you home: land on the runway to finish.

import { shade, faceLight } from './render3d.js';
import { terrainHeight } from './world.js';

const RING_DEFS = [
  { x: -420, z: 980, lift: 90 },
  { x: 380, z: 1250, lift: 130 },
  { x: 1150, z: 620, lift: 170 },
  { x: 980, z: -480, lift: 240 },
  { x: 120, z: -1050, lift: 330 },
  { x: -880, z: -820, lift: 210 },
  { x: -1420, z: 60, lift: 120 },
  { x: -1050, z: 560, lift: 55 },
];

export class Course {
  constructor() {
    this.rings = RING_DEFS.map((d, i) => {
      const y = Math.max(terrainHeight(d.x, d.z) + d.lift, 60);
      // Rings face roughly toward the previous point of the course.
      const prev = i === 0 ? { x: -1150, z: 620 } : RING_DEFS[i - 1];
      const facing = Math.atan2(d.x - prev.x, d.z - prev.z);
      return { ...d, y, radius: 34, facing, passed: false };
    });
    this.nextIndex = 0;
    this.startedAt = null;
    this.finishedAt = null;
  }

  get done() {
    return this.nextIndex >= this.rings.length;
  }

  get next() {
    return this.done ? null : this.rings[this.nextIndex];
  }

  // Call each frame with the plane's position and previous position.
  update(prevPos, pos, now) {
    const ring = this.next;
    if (!ring) return null;
    if (this.startedAt === null) this.startedAt = now;
    // Crossing the ring's plane within its radius counts as a pass.
    const fx = Math.sin(ring.facing), fz = Math.cos(ring.facing);
    const sidePrev = (prevPos.x - ring.x) * fx + (prevPos.z - ring.z) * fz;
    const sideNow = (pos.x - ring.x) * fx + (pos.z - ring.z) * fz;
    if (sidePrev !== 0 && Math.sign(sidePrev) !== Math.sign(sideNow)) {
      const t = sidePrev / (sidePrev - sideNow);
      const cx = prevPos.x + (pos.x - prevPos.x) * t;
      const cy = prevPos.y + (pos.y - prevPos.y) * t;
      const cz = prevPos.z + (pos.z - prevPos.z) * t;
      const off = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
      if (off < ring.radius) {
        ring.passed = true;
        this.nextIndex++;
        if (this.done) this.finishedAt = now;
        return { ring: this.nextIndex, centred: off < ring.radius * 0.45 };
      }
    }
    return null;
  }

  draw(queue, projector, time) {
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      const isNext = i === this.nextIndex;
      if (ring.passed) continue;
      const rgb = isNext ? [255, 176, 32] : [38, 196, 190];
      const pulse = isNext ? 1 + Math.sin(time * 4) * 0.05 : 1;
      const fx = Math.sin(ring.facing), fz = Math.cos(ring.facing);
      const rx = fz, rz = -fx;
      const SEG = 22;
      for (let s = 0; s < SEG; s++) {
        const a0 = (s / SEG) * Math.PI * 2, a1 = ((s + 1) / SEG) * Math.PI * 2;
        const pt = (a, rr) => ({
          x: ring.x + rx * Math.cos(a) * rr * pulse,
          y: ring.y + Math.sin(a) * rr * pulse,
          z: ring.z + rz * Math.cos(a) * rr * pulse,
        });
        const quad = [pt(a0, ring.radius - 2.4), pt(a1, ring.radius - 2.4), pt(a1, ring.radius + 2.4), pt(a0, ring.radius + 2.4)];
        const light = 0.75 + 0.25 * Math.abs(Math.sin(a0));
        queue.add(projector, quad, shade(rgb, light, [240, 183, 128], 0.08));
      }
    }
  }
}
