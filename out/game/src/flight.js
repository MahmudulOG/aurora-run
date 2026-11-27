// flight.js — the flight model: throttle, lift, stall, turns and ground handling.
//
// Deliberately arcade-true: the plane flies where its nose points, roll banks it
// into turns, speed bleeds in climbs and builds in dives, and below the stall
// speed the nose drops. Good enough to feel like flying, kind enough to land.

import { basisFromAngles, v } from './aircraft.js';
import { terrainHeight, WORLD } from './world.js';

export const FLIGHT = {
  maxThrust: 26,          // m/s^2 at full throttle
  drag: 0.0038,
  stallSpeed: 21,         // m/s
  rotateSpeed: 24,
  maxSpeed: 92,
  groundRoll: 0.55,       // rolling friction factor
};

export class FlightModel {
  constructor() {
    this.reset();
  }

  reset() {
    const r = WORLD.runway;
    this.position = {
      x: r.x - Math.sin(r.heading) * (r.length / 2 - 30),
      y: 8.6 + 1.05,
      z: r.z - Math.cos(r.heading) * (r.length / 2 - 30),
    };
    this.heading = r.heading;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.throttle = 0;
    this.onGround = true;
    this.crashed = false;
    this.propAngle = 0;
    this.verticalSpeed = 0;
  }

  get basis() {
    return basisFromAngles(this.heading, this.pitch, this.roll);
  }

  // input: { pitch: -1..1, roll: -1..1, throttleDelta: -1..1 } per second.
  update(dt, input) {
    if (this.crashed) return;
    this.throttle = clamp(this.throttle + input.throttleDelta * dt * 0.55, 0, 1);

    // Controls: pitch and roll ease toward the stick, faster with airspeed.
    const authority = clamp(this.speed / 40, 0.12, 1);
    const targetRoll = input.roll * 1.05;
    const targetPitch = input.pitch * 0.62;
    this.roll += (targetRoll - this.roll) * Math.min(1, dt * (2.2 + authority * 2));
    if (!this.onGround) {
      this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * (1.6 + authority * 1.6));
      // Bank turns the nose; pitch authority fades near the stall.
      this.heading -= Math.sin(this.roll) * Math.cos(this.pitch) * dt * (0.55 + authority * 0.5);
    } else {
      this.pitch = Math.max(0, this.pitch + (targetPitch - this.pitch) * dt * 2);
      if (this.speed < FLIGHT.rotateSpeed) this.pitch = Math.min(this.pitch, 0.02);
    }

    // Forces along the nose.
    const basis = this.basis;
    const gravityAlong = -9.81 * Math.sin(this.pitch);
    let accel = this.throttle * FLIGHT.maxThrust + gravityAlong - FLIGHT.drag * this.speed * this.speed;
    if (this.onGround) accel -= this.speed * FLIGHT.groundRoll * (1 - this.throttle);
    this.speed = clamp(this.speed + accel * dt, 0, FLIGHT.maxSpeed);

    // Stall: too slow airborne and the nose falls away.
    if (!this.onGround && this.speed < FLIGHT.stallSpeed) {
      this.pitch -= dt * 0.55 * (1 - this.speed / FLIGHT.stallSpeed);
      this.pitch = Math.max(this.pitch, -0.9);
    }

    const step = v.scale(basis.forward, this.speed * dt);
    const prevY = this.position.y;
    this.position = v.add(this.position, step);
    this.verticalSpeed = dt > 0 ? (this.position.y - prevY) / dt : 0;
    this.propAngle += dt * (2 + this.throttle * 42);

    // Ground contact.
    const groundY = Math.max(terrainHeight(this.position.x, this.position.z), 0) + 1.05;
    const runwayY = 8.6 + 1.05;
    const floorY = this.nearRunway() ? runwayY : groundY;
    if (this.position.y <= floorY) {
      const hardLanding = this.verticalSpeed < -7.5 || (!this.nearRunway() && terrainHeight(this.position.x, this.position.z) > 2);
      if (!this.onGround && hardLanding && this.speed > 12) {
        this.crashed = true;
      }
      this.position.y = floorY;
      this.onGround = true;
      if (this.speed < 4 && this.pitch > 0.05) this.pitch = 0.02;
    } else if (this.position.y > floorY + 0.4) {
      this.onGround = false;
    }
    // Terrain strike on a hillside while "airborne" a hair above the floor check.
    if (!this.onGround && this.position.y < terrainHeight(this.position.x, this.position.z) + 0.6) {
      this.crashed = true;
    }
    // Open water.
    if (this.position.y < 1.0 && terrainHeight(this.position.x, this.position.z) < -2) this.crashed = true;
  }

  nearRunway() {
    const r = WORLD.runway;
    const dx = this.position.x - r.x, dz = this.position.z - r.z;
    const along = dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
    const across = dx * Math.cos(r.heading) - dz * Math.sin(r.heading);
    return Math.abs(along) < r.length / 2 + 60 && Math.abs(across) < r.width / 2 + 26;
  }

  get altitudeMSL() {
    return Math.max(0, this.position.y - 1.05);
  }

  get altitudeAGL() {
    return Math.max(0, this.position.y - 1.05 - Math.max(terrainHeight(this.position.x, this.position.z), 0));
  }

  get speedKnots() {
    return this.speed * 1.944;
  }

  get headingDegrees() {
    const d = (Math.atan2(this.basis.forward.x, this.basis.forward.z) * 180) / Math.PI;
    return (d + 360) % 360;
  }
}

export function clamp(x, lo, hi) {
  return Math.min(hi, Math.max(lo, x));
}
