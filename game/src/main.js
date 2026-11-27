// main.js — Aurora Run: take off at golden hour, thread eight rings around the
// island, and bring her home to the runway.
//
// Chase-view flight over a procedural island, rendered by the game's own
// software 3D projector. Keyboard and mouse: arrows/WASD pitch and bank,
// Shift/Ctrl or W/S throttle — see the title screen for the card.

import { Projector, FaceQueue } from './render3d.js';
import { Island, FOG, terrainHeight, WORLD } from './world.js';
import { buildAircraft, drawAircraft, basisFromAngles, v } from './aircraft.js';
import { FlightModel, clamp } from './flight.js';
import { Course } from './course.js';
import { drawHUD } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const projector = new Projector(W, H, 62);
const queue = new FaceQueue();
const island = new Island();
const planeParts = buildAircraft();
const flight = new FlightModel();
const course = new Course();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

let mode = 'title'; // title | flying | crashed | finished
let score = 0;
let message = '', subMessage = '', messageUntil = 0;
let startTime = null, finalTime = null;
let camPos = { x: 0, y: 200, z: -600 };
let keys = {};
let mousePitch = 0, mouseRoll = 0;

addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (mode !== 'flying' && (e.key === ' ' || e.key === 'Enter')) startFlight();
});
addEventListener('keyup', (e) => (keys[e.key.toLowerCase()] = false));
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouseRoll = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
  mousePitch = clamp(-((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
});
canvas.addEventListener('mousedown', () => { if (mode !== 'flying') startFlight(); });

function startFlight() {
  flight.reset();
  course.rings.forEach((r) => (r.passed = false));
  course.nextIndex = 0;
  course.startedAt = null;
  course.finishedAt = null;
  score = 0;
  startTime = performance.now();
  finalTime = null;
  mode = 'flying';
  say('TAKE OFF', 'Full throttle — rotate at 45 knots', 2600);
}

function say(main, sub, ms) {
  message = main; subMessage = sub; messageUntil = performance.now() + ms;
}

function readInput(dt) {
  let pitch = 0, roll = 0, throttleDelta = 0;
  if (keys['arrowup'] || keys['w']) pitch += 1;
  if (keys['arrowdown'] || keys['s']) pitch -= 1;
  if (keys['arrowleft'] || keys['a']) roll -= 1;
  if (keys['arrowright'] || keys['d']) roll += 1;
  if (keys['shift']) throttleDelta += 1;
  if (keys['control'] || keys['c']) throttleDelta -= 1;
  if (keys['pageup']) throttleDelta += 1;
  if (keys['pagedown']) throttleDelta -= 1;
  if (pitch === 0 && roll === 0 && (Math.abs(mousePitch) > 0.12 || Math.abs(mouseRoll) > 0.12)) {
    pitch = mousePitch; roll = mouseRoll;
  }
  return { pitch, roll, throttleDelta };
}

// --- sky, sun and clouds ------------------------------------------------------
function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#3d6ea8');
  g.addColorStop(0.42, '#7fa8cf');
  g.addColorStop(0.62, '#e8b57e');
  g.addColorStop(0.72, '#f7c98a');
  g.addColorStop(1, '#2c4a68');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Sun, low over the sea ahead-left.
  const sun = projector.project({ x: camPos.x - 2600, y: 620, z: camPos.z + 9000 });
  if (sun) {
    const rad = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 130);
    rad.addColorStop(0, 'rgba(255,236,180,0.95)');
    rad.addColorStop(0.25, 'rgba(255,205,120,0.55)');
    rad.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(sun.x - 140, sun.y - 140, 280, 280);
  }
}

const CLOUDS = [];
for (let i = 0; i < 26; i++) {
  const a = (i / 26) * Math.PI * 2 + (i % 5) * 0.35;
  const r = 1500 + (i % 7) * 480;
  CLOUDS.push({ x: Math.cos(a) * r, y: 330 + (i % 5) * 65, z: Math.sin(a) * r, s: 130 + (i % 4) * 60 });
}

function drawClouds() {
  for (const c of CLOUDS) {
    const p = projector.project(c);
    if (!p) continue;
    const s = c.s * p.scale;
    if (s < 6 || s > 900) continue;
    ctx.fillStyle = 'rgba(255,244,228,0.75)';
    for (const [ox, oy, os] of [[0, 0, 1], [-0.7, 0.12, 0.7], [0.7, 0.1, 0.75], [0.2, -0.22, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * s, p.y + oy * s * 0.4, s * os, s * os * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// --- camera -------------------------------------------------------------------
function chaseCamera(dt) {
  const basis = flight.basis;
  const back = v.scale(basis.forward, -13.5);
  const target = v.add(v.add(flight.position, back), v.scale(basis.up, 4.2));
  const k = 1 - Math.pow(0.0001, dt);
  camPos = {
    x: camPos.x + (target.x - camPos.x) * k,
    y: Math.min(Math.max(camPos.y + (target.y - camPos.y) * k, terrainHeight(target.x, target.z) + 3), flight.position.y + 14),
    z: camPos.z + (target.z - camPos.z) * k,
  };
  const look = v.add(flight.position, v.scale(basis.forward, 30));
  const forward = v.norm(v.sub(look, camPos));
  const right = v.norm(v.cross({ x: 0, y: 1, z: 0 }, forward));
  const up = v.cross(forward, right);
  // Blend a little of the plane's roll into the camera so banks feel alive.
  const rolledUp = v.norm(v.add(v.scale(up, Math.cos(flight.roll * 0.35)), v.scale(right, Math.sin(flight.roll * 0.35))));
  const rolledRight = v.cross(rolledUp, forward);
  projector.setCamera(camPos, forward, v.norm(rolledRight), rolledUp);
}

function orbitCamera(t) {
  const a = t * 0.05 + 2.2;
  const r = WORLD.runway;
  camPos = { x: r.x + Math.cos(a) * 540, y: 130, z: r.z + Math.sin(a) * 540 };
  const look = { x: r.x, y: 12, z: r.z };
  const forward = v.norm(v.sub(look, camPos));
  const right = v.norm(v.cross({ x: 0, y: 1, z: 0 }, forward));
  const up = v.cross(forward, right);
  projector.setCamera(camPos, forward, right, up);
}

// --- deterministic screenshot scenes -------------------------------------------
function applyShot(name) {
  mode = 'flying';
  startTime = performance.now() - 47000;
  const set = (pos, heading, pitch, roll, speed, throttle) => {
    flight.position = pos; flight.heading = heading; flight.pitch = pitch;
    flight.roll = roll; flight.speed = speed; flight.throttle = throttle;
    flight.onGround = false;
  };
  if (name === 'takeoff') {
    const r = WORLD.runway;
    set({ x: r.x - Math.sin(r.heading) * 40, y: 8.6 + 1.6, z: r.z - Math.cos(r.heading) * 40 }, r.heading, 0.16, 0, 28, 1);
    course.nextIndex = 0;
  } else if (name === 'ring') {
    const ring = course.rings[1];
    const fx = Math.sin(ring.facing), fz = Math.cos(ring.facing);
    set({ x: ring.x - fx * 300, y: ring.y + 4, z: ring.z - fz * 300 }, ring.facing, 0.0, -0.1, 48, 0.8);
    course.nextIndex = 1; course.rings[0].passed = true; score = 300;
  } else if (name === 'bank') {
    set({ x: -350, y: 330, z: -1380 }, 2.85, 0.03, -0.55, 55, 0.85);
    course.nextIndex = 3; course.rings.slice(0, 3).forEach((r) => (r.passed = true)); score = 950;
  } else if (name === 'approach') {
    const r = WORLD.runway;
    const back = r.length / 2 + 30;
    // Land on the reciprocal heading, approaching over the low south coast.
    set({ x: r.x + Math.sin(r.heading) * back, y: 24, z: r.z + Math.cos(r.heading) * back }, r.heading + Math.PI, -0.08, 0.03, 31, 0.3);
    course.nextIndex = 8; course.rings.forEach((r) => (r.passed = true)); score = 2650;
  }
  const basis = flight.basis;
  camPos = v.add(v.add(flight.position, v.scale(basis.forward, -13.5)), v.scale(basis.up, 4.2));
}

// --- frame ----------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (shotMode) {
    applyShot(shotMode);
  } else if (mode === 'flying') {
    const prev = { ...flight.position };
    flight.update(dt, readInput(dt));
    const hit = course.update(prev, flight.position, now);
    if (hit) {
      score += hit.centred ? 300 : 200;
      say(hit.centred ? 'CLEAN — +300' : 'RING — +200', course.done ? 'All rings flown. Bring her home to the runway.' : `Next ring lit — ${course.nextIndex}/8`, 2200);
    }
    if (flight.crashed) { mode = 'crashed'; say('', '', 0); }
    if (course.done && flight.onGround && flight.nearRunway() && flight.speed < 2) {
      mode = 'finished';
      finalTime = now;
      const secs = Math.round((now - startTime) / 1000);
      const bonus = Math.max(0, 900 - secs * 4);
      score += 500 + bonus;
    }
  }

  if (mode === 'title' && !shotMode) orbitCamera(t);
  else chaseCamera(dt || 0.016);

  drawSky();
  queue.clear();
  island.draw(queue, projector, camPos);
  course.draw(queue, projector, t);
  if (mode !== 'title') {
    drawAircraft(queue, projector, planeParts, flight.basis, flight.position, flight.propAngle);
  } else {
    // Title: the plane parked on the runway, seen from the orbiting camera.
    const basis = basisFromAngles(WORLD.runway.heading, 0, 0);
    const r = WORLD.runway;
    drawAircraft(queue, projector, planeParts, basis, { x: r.x, y: 9.65, z: r.z }, 0.4);
  }
  queue.paint(ctx);
  drawClouds();

  const elapsed = startTime ? (finalTime ?? now) - startTime : 0;
  const timeText = startTime ? `${String(Math.floor(elapsed / 60000)).padStart(2, '0')}:${String(Math.floor(elapsed / 1000) % 60).padStart(2, '0')}` : '00:00';
  let ringScreen = null;
  if (course.next && mode !== 'title') {
    const p = projector.project(course.next);
    if (p) {
      ringScreen = { x: clamp(p.x, 30, W - 30), y: clamp(p.y, 90, H - 160), dist: v.len(v.sub(course.next, flight.position)), onScreen: p.x > 0 && p.x < W && p.y > 0 && p.y < H };
    }
  }
  if (mode !== 'title') {
    drawHUD(ctx, W, H, flight, course, {
      score, timeText, ringScreen,
      message: now < messageUntil ? message : '',
      subMessage: now < messageUntil ? subMessage : '',
    });
  }
  if (mode === 'title') drawTitle();
  if (mode === 'crashed') drawEndScreen('DOWN IN THE FIELD', 'The island keeps the wreck. Press SPACE to fly again.');
  if (mode === 'finished') drawEndScreen('HOME — COURSE COMPLETE', `Score ${score}. Press SPACE to fly the run again.`);
  requestAnimationFrame(frame);
}

function drawTitle() {
  ctx.fillStyle = 'rgba(6,12,24,0.22)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '800 64px system-ui, sans-serif';
  ctx.fillText('AURORA RUN', W / 2, 150);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '500 21px system-ui, sans-serif';
  ctx.fillText('Take off at golden hour. Thread eight rings around the island. Bring her home.', W / 2, 192);
  panel2(W / 2 - 265, 470, 530, 168);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('W / S or ↑ / ↓ — pitch      A / D or ← / → — bank', W / 2, 508);
  ctx.fillText('SHIFT — throttle up      C — throttle down', W / 2, 538);
  ctx.fillText('Mouse also flies. Land on the runway to finish.', W / 2, 568);
  ctx.fillStyle = '#ffb020';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('PRESS SPACE TO FLY', W / 2, 612);
}

function panel2(x, y, w, h) {
  ctx.fillStyle = 'rgba(8,16,28,0.6)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
}

function drawEndScreen(title, sub) {
  ctx.fillStyle = 'rgba(6,12,24,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9bd';
  ctx.font = '800 44px system-ui, sans-serif';
  ctx.fillText(title, W / 2, 300);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.fillText(sub, W / 2, 344);
}

if (shotMode) applyShot(shotMode);
requestAnimationFrame(frame);
