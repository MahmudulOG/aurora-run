// world.js — Aurora Island: a procedural heightfield island, its runway and the sea.
//
// The island is a seeded radial heightfield: a mountain spine, a flat coastal apron
// where the runway sits, and beaches that fall away into the water. The terrain mesh
// is built once as coloured quads and re-queued every frame through the projector.

import { shade, faceLight } from './render3d.js';

export const WORLD = {
  size: 5200,          // island plane, metres across
  grid: 52,            // heightfield resolution per side
  seaLevel: 0,
  runway: { x: -1150, z: 620, heading: 0.5, length: 780, width: 46 },
};

const SUN = { x: -0.45, y: 0.62, z: -0.64 };
export const FOG = [240, 183, 128]; // golden-hour haze

function hash(ix, iz) {
  let n = ix * 374761393 + iz * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return (((n ^ (n >> 16)) >>> 0) % 10000) / 10000;
}

function smoothNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// Height of the island at a world position (metres above the sea).
export function terrainHeight(x, z) {
  const d = Math.hypot(x, z) / (WORLD.size / 2); // 0 centre -> 1 edge
  const falloff = Math.max(0, 1 - Math.pow(Math.max(0, d - 0.18) / 0.82, 2.1));
  const ridge = Math.exp(-Math.pow((z + 0.22 * x + 420) / 620, 2)) * 300;
  const hills = smoothNoise(x / 700 + 9, z / 700 + 3) * 130 + smoothNoise(x / 260 + 2, z / 260 + 7) * 42;
  let h = (46 + ridge + hills) * falloff - 26;
  // Flatten the runway apron so the strip sits level.
  const r = WORLD.runway;
  const along = (x - r.x) * Math.sin(r.heading) + (z - r.z) * Math.cos(r.heading);
  const across = (x - r.x) * Math.cos(r.heading) - (z - r.z) * Math.sin(r.heading);
  const apron = Math.max(0, 1 - Math.max(Math.abs(along) - r.length / 2, Math.abs(across) - 120) / 190);
  h = h * (1 - Math.min(1, apron)) + 8 * Math.min(1, apron);
  return h;
}

function terrainColour(h, slope) {
  if (h < 1.6) return [214, 186, 130];          // sand
  if (h < 60) return slope > 0.55 ? [128, 116, 92] : [86, 138, 74];   // grass / scrub rock
  if (h < 150) return slope > 0.5 ? [120, 108, 96] : [66, 116, 70];   // forest slopes
  if (h < 250) return [112, 104, 98];           // rock
  return [238, 240, 244];                        // snowy peaks
}

export class Island {
  constructor() {
    const g = WORLD.grid, step = WORLD.size / g, half = WORLD.size / 2;
    this.quads = [];
    const H = [];
    for (let iz = 0; iz <= g; iz++) {
      H.push([]);
      for (let ix = 0; ix <= g; ix++) H[iz].push(terrainHeight(ix * step - half, iz * step - half));
    }
    for (let iz = 0; iz < g; iz++) {
      for (let ix = 0; ix < g; ix++) {
        const x0 = ix * step - half, x1 = x0 + step, z0 = iz * step - half, z1 = z0 + step;
        const pts = [
          { x: x0, y: H[iz][ix], z: z0 },
          { x: x1, y: H[iz][ix + 1], z: z0 },
          { x: x1, y: H[iz + 1][ix + 1], z: z1 },
          { x: x0, y: H[iz + 1][ix], z: z1 },
        ];
        const hAvg = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4;
        if (hAvg < -14) continue; // deep water: the sea plane covers it
        const slope = Math.min(1, (Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y))) / step);
        const light = faceLight(pts[0], pts[1], pts[2], SUN);
        this.quads.push({ pts, rgb: terrainColour(hAvg, slope), light });
      }
    }
  }

  draw(queue, projector, cameraPos) {
    // Sea: a grid of large tiles around the camera (a single vast quad would be
    // dropped by the face clip rule whenever a corner swings behind the camera).
    const y = WORLD.seaLevel, T = 1500;
    const cx = Math.round(cameraPos.x / T) * T, cz = Math.round(cameraPos.z / T) * T;
    for (let ix = -3; ix <= 3; ix++) {
      for (let iz = -3; iz <= 3; iz++) {
        const x0 = cx + ix * T, z0 = cz + iz * T;
        // Skip the tile the camera sits in and any tile whose centre is close
        // astern: their corners swing past the near plane and smear the sky.
        const dcx = x0 + T / 2 - cameraPos.x, dcz = z0 + T / 2 - cameraPos.z;
        if (Math.hypot(dcx, dcz) < T * 0.75) continue;
        queue.add(projector, [
          { x: x0, y, z: z0 }, { x: x0 + T, y, z: z0 }, { x: x0 + T, y, z: z0 + T }, { x: x0, y, z: z0 + T },
        ], shade([64, 116, 158], 0.9, FOG, 0.25));
      }
    }
    for (const q of this.quads) {
      const cx = (q.pts[0].x + q.pts[2].x) / 2 - cameraPos.x;
      const cz = (q.pts[0].z + q.pts[2].z) / 2 - cameraPos.z;
      const dist = Math.hypot(cx, cz);
      if (dist > 6200) continue;
      const fog = Math.min(0.82, Math.pow(dist / 6200, 1.6));
      queue.add(projector, q.pts, shade(q.rgb, q.light, FOG, fog));
    }
    this.drawRunway(queue, projector);
  }

  drawRunway(queue, projector) {
    const r = WORLD.runway;
    const dirx = Math.sin(r.heading), dirz = Math.cos(r.heading);
    const sidex = Math.cos(r.heading), sidez = -Math.sin(r.heading);
    const y = 8.6;
    const corner = (along, across) => ({
      x: r.x + dirx * along + sidex * across,
      y,
      z: r.z + dirz * along + sidez * across,
    });
    const L = r.length / 2, W = r.width / 2;
    queue.add(projector, [corner(-L, -W), corner(-L, W), corner(L, W), corner(L, -W)], 'rgb(52,54,60)');
    // Centreline dashes and threshold bars.
    for (let a = -L + 40; a < L - 30; a += 64) {
      queue.add(projector, [corner(a, -2.2), corner(a, 2.2), corner(a + 26, 2.2), corner(a + 26, -2.2)], 'rgb(232,232,226)');
    }
    for (const end of [-L + 8, L - 30]) {
      for (let b = -W + 5; b < W - 4; b += 9) {
        queue.add(projector, [corner(end, b), corner(end, b + 5), corner(end + 20, b + 5), corner(end + 20, b)], 'rgb(232,232,226)');
      }
    }
  }
}

// World-space point on the runway centreline, `along` metres from its centre.
export function runwayPoint(along, up = 0) {
  const r = WORLD.runway;
  return {
    x: r.x + Math.sin(r.heading) * along,
    y: 8.6 + up,
    z: r.z + Math.cos(r.heading) * along,
  };
}
