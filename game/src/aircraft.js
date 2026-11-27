// aircraft.js — the Aurora, a low-poly prop plane built from boxes and prisms,
// plus the small vector helpers the flight model and camera share.

// --- vectors (plain {x,y,z}) -------------------------------------------------
export const v = {
  add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }),
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  scale: (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s }),
  dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z,
  cross: (a, b) => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }),
  len: (a) => Math.hypot(a.x, a.y, a.z),
  norm: (a) => {
    const l = Math.hypot(a.x, a.y, a.z) || 1;
    return { x: a.x / l, y: a.y / l, z: a.z / l };
  },
};

// Orientation from heading (rad, 0 = +Z), pitch and roll: an orthonormal basis.
export function basisFromAngles(heading, pitch, roll) {
  const ch = Math.cos(heading), sh = Math.sin(heading);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const forward = { x: sh * cp, y: sp, z: ch * cp };
  const right0 = { x: ch, y: 0, z: -sh };
  const up0 = v.cross(forward, right0);
  const right = v.norm(v.add(v.scale(right0, cr), v.scale(up0, sr)));
  const up = v.cross(forward, right);
  return { forward, right, up: v.norm(up) };
}

export function toWorld(basis, origin, local) {
  return {
    x: origin.x + basis.right.x * local.x + basis.up.x * local.y + basis.forward.x * local.z,
    y: origin.y + basis.right.y * local.x + basis.up.y * local.y + basis.forward.y * local.z,
    z: origin.z + basis.right.z * local.x + basis.up.z * local.y + basis.forward.z * local.z,
  };
}

// --- the model ---------------------------------------------------------------
// Local space: +Z nose, +Y up, metres. Each part is a box (8 corners, 6 faces)
// or a prism; faces carry their own paint so the plane reads in flat shading.
function box(cx, cy, cz, sx, sy, sz, rgb) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
  const P = (x, y, z) => ({ x, y, z });
  const faces = [
    [P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], // top
    [P(x0, y0, z0), P(x0, y0, z1), P(x1, y0, z1), P(x1, y0, z0)], // bottom
    [P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)], // right
    [P(x0, y0, z1), P(x0, y0, z0), P(x0, y1, z0), P(x0, y1, z1)], // left
    [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], // nose
    [P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0)], // tail
  ];
  return faces.map((points) => ({ points, rgb }));
}

const PAINT = {
  body: [216, 84, 52],      // aurora orange-red
  cream: [244, 236, 218],
  dark: [38, 42, 52],
  glass: [120, 200, 235],
  wing: [226, 96, 60],
};

export function buildAircraft() {
  const parts = [];
  const add = (faces) => parts.push(...faces);
  add(box(0, 0, 0.4, 1.15, 1.15, 5.6, PAINT.body));            // fuselage
  add(box(0, 0.18, 2.6, 0.92, 0.8, 1.5, PAINT.body));           // engine cowling
  add(box(0, 0.52, 0.55, 0.86, 0.55, 1.7, PAINT.glass));        // canopy
  add(box(0, 0.02, 0.7, 7.6, 0.16, 1.25, PAINT.wing));          // main wing
  add(box(0, 0.32, -2.55, 2.7, 0.13, 0.85, PAINT.wing));        // tailplane
  add(box(0, 0.72, -2.6, 0.14, 1.25, 0.9, PAINT.body));         // fin
  add(box(0, -0.62, 1.15, 0.28, 0.55, 0.28, PAINT.dark));       // gear legs
  add(box(0, -0.62, -1.9, 0.2, 0.4, 0.2, PAINT.dark));
  // Wheels as squat boxes.
  add(box(0, -0.95, 1.15, 0.34, 0.5, 0.5, PAINT.dark));
  add(box(0, -0.86, -1.9, 0.26, 0.36, 0.36, PAINT.dark));
  // Wing stripes.
  add(box(-2.6, 0.11, 0.7, 1.5, 0.05, 1.27, PAINT.cream));
  add(box(2.6, 0.11, 0.7, 1.5, 0.05, 1.27, PAINT.cream));
  return parts;
}

// The propeller disc, drawn facing forward at the nose; spins with throttle.
export function propellerFaces(basis, origin, angle) {
  const faces = [];
  for (const a of [angle, angle + Math.PI / 2]) {
    const tip1 = toWorld(basis, origin, { x: Math.cos(a) * 1.25, y: Math.sin(a) * 1.25, z: 3.42 });
    const tip2 = toWorld(basis, origin, { x: -Math.cos(a) * 1.25, y: -Math.sin(a) * 1.25, z: 3.42 });
    const hub = toWorld(basis, origin, { x: 0, y: 0.18, z: 3.42 });
    faces.push({ points: [hub, tip1, tip2], rgb: [30, 30, 36] });
  }
  return faces;
}

export function drawAircraft(queue, projector, parts, basis, origin, propAngle) {
  for (const face of parts) {
    const world = face.points.map((p) => toWorld(basis, origin, p));
    queue.add(projector, world, `rgb(${face.rgb[0]},${face.rgb[1]},${face.rgb[2]})`);
  }
  for (const face of propellerFaces(basis, origin, propAngle)) {
    queue.add(projector, face.points, 'rgba(28,28,34,0.85)');
  }
}
