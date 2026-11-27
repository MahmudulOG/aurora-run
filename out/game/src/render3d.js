// render3d.js — a tiny software 3D renderer: project points, draw depth-sorted polygons.
//
// The whole game renders through this one projector so the terrain, the rings and the
// aircraft share a single camera and a single painter's-algorithm pass. Faces are flat
// shaded with a fixed sun direction and distance fog toward the horizon colour.

export class Projector {
  constructor(width, height, fovDegrees = 62) {
    this.width = width;
    this.height = height;
    this.focal = (height / 2) / Math.tan((fovDegrees * Math.PI) / 360);
    this.camera = null; // { position, forward, right, up }
  }

  setCamera(position, forward, right, up) {
    this.camera = { position, forward, right, up };
  }

  // World point -> camera space { x right, y up, z forward }.
  toCamera(p) {
    const c = this.camera;
    const dx = p.x - c.position.x, dy = p.y - c.position.y, dz = p.z - c.position.z;
    return {
      x: dx * c.right.x + dy * c.right.y + dz * c.right.z,
      y: dx * c.up.x + dy * c.up.y + dz * c.up.z,
      z: dx * c.forward.x + dy * c.forward.y + dz * c.forward.z,
    };
  }

  // Camera-space point -> screen point, or null when behind the near plane.
  toScreen(v) {
    if (v.z < 1.5) return null;
    return {
      x: this.width / 2 + (v.x * this.focal) / v.z,
      y: this.height / 2 - (v.y * this.focal) / v.z,
      scale: this.focal / v.z,
    };
  }

  project(p) {
    return this.toScreen(this.toCamera(p));
  }
}

// A render queue: collect faces during the frame, then paint far to near.
export class FaceQueue {
  constructor() {
    this.faces = [];
  }

  clear() {
    this.faces.length = 0;
  }

  // points: world-space vertices; fill: css colour; depth is averaged camera z.
  add(projector, points, fill, stroke = null) {
    const cam = points.map((p) => projector.toCamera(p));
    if (cam.every((v) => v.z < 1.5)) return;
    if (cam.some((v) => v.z < 1.5)) return; // terrain/aircraft stay whole; clipping unneeded at our scales
    const depth = cam.reduce((s, v) => s + v.z, 0) / cam.length;
    const screen = cam.map((v) => projector.toScreen(v));
    this.faces.push({ screen, depth, fill, stroke });
  }

  paint(ctx) {
    this.faces.sort((a, b) => b.depth - a.depth);
    for (const f of this.faces) {
      ctx.beginPath();
      ctx.moveTo(f.screen[0].x, f.screen[0].y);
      for (let i = 1; i < f.screen.length; i++) ctx.lineTo(f.screen[i].x, f.screen[i].y);
      ctx.closePath();
      ctx.fillStyle = f.fill;
      ctx.fill();
      if (f.stroke) {
        ctx.strokeStyle = f.stroke;
        ctx.stroke();
      }
    }
  }
}

// Mix two [r,g,b] colours; returns a css rgb() string.
export function shade(rgb, light, fogRgb, fogAmount) {
  const lit = [
    Math.min(255, rgb[0] * light),
    Math.min(255, rgb[1] * light),
    Math.min(255, rgb[2] * light),
  ];
  const r = Math.round(lit[0] + (fogRgb[0] - lit[0]) * fogAmount);
  const g = Math.round(lit[1] + (fogRgb[1] - lit[1]) * fogAmount);
  const b = Math.round(lit[2] + (fogRgb[2] - lit[2]) * fogAmount);
  return `rgb(${r},${g},${b})`;
}

// Face brightness from a fixed sun direction (normal from the first three vertices).
export function faceLight(a, b, c, sunDir) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
  const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;
  const d = nx * sunDir.x + ny * sunDir.y + nz * sunDir.z;
  return 0.45 + 0.55 * Math.abs(d);
}
