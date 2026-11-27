// hud.js — the instrument panel: HUD readouts, compass strip, and the lit
// cluster of dials at the bottom of the screen (artificial horizon, airspeed,
// altimeter, vertical speed). Everything is drawn on the 2D canvas over the
// 3D view, so it stays crisp and readable in a screenshot.

const INK = '#eaf6ff';
const DIM = '#9fc3d8';
const GOLD = '#ffb020';
const TEAL = '#2ec4be';

function panel(ctx, x, y, w, h, alpha = 0.55) {
  ctx.fillStyle = `rgba(8,16,28,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,240,0.35)';
  ctx.stroke();
}

function dial(ctx, cx, cy, r, label, valueText, needleAngle, ticks) {
  ctx.fillStyle = 'rgba(10,18,30,0.88)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(170,215,245,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = DIM;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2 - Math.PI / 2;
    ctx.fillRect(cx + Math.cos(a) * (r - 7) - 1, cy + Math.sin(a) * (r - 7) - 1, 2, 2);
  }
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * (r - 9), cy + Math.sin(needleAngle) * (r - 9));
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `600 ${Math.round(r * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(valueText, cx, cy + r * 0.62);
  ctx.font = `500 ${Math.round(r * 0.26)}px system-ui, sans-serif`;
  ctx.fillStyle = DIM;
  ctx.fillText(label, cx, cy - r * 0.52);
}

export function drawHUD(ctx, W, H, flight, course, state) {
  // --- top-left flight data block -------------------------------------------
  panel(ctx, 18, 16, 208, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('ALTITUDE', 34, 42);
  ctx.fillText('SPEED', 34, 84);
  ctx.fillText('HEADING', 34, 126);
  ctx.fillStyle = INK;
  ctx.font = '700 24px ui-monospace, monospace';
  ctx.fillText(`${Math.round(flight.altitudeMSL * 3.281)} ft`, 118, 44);
  ctx.fillText(`${Math.round(flight.speedKnots)} kt`, 118, 86);
  ctx.fillText(`${String(Math.round(flight.headingDegrees)).padStart(3, '0')}°`, 118, 128);

  // --- compass strip, top centre --------------------------------------------
  const cw = 340, cx0 = W / 2 - cw / 2;
  panel(ctx, cx0, 16, cw, 40);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx0 + 6, 20, cw - 12, 32);
  ctx.clip();
  ctx.fillStyle = INK;
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const hdg = flight.headingDegrees;
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round((hdg + d) / 5) * 5) % 360 + 360) % 360;
    const x = W / 2 + ((deg - hdg + 540) % 360 - 180) * 3.4;
    if (x < cx0 + 8 || x > cx0 + cw - 8) continue;
    const label = deg % 30 === 0 ? (deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10)) : null;
    if (label) ctx.fillText(label, x, 46);
    else ctx.fillRect(x - 1, 40, 2, 6);
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, 58);
  ctx.lineTo(W / 2 + 6, 58);
  ctx.lineTo(W / 2, 66);
  ctx.closePath();
  ctx.fill();

  // --- course status, top right ---------------------------------------------
  panel(ctx, W - 226, 16, 208, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('COURSE', W - 210, 42);
  ctx.fillText('TIME', W - 210, 84);
  ctx.fillText('SCORE', W - 210, 126);
  ctx.fillStyle = INK;
  ctx.font = '700 24px ui-monospace, monospace';
  ctx.fillText(course.done ? 'LAND ✓' : `RING ${Math.min(course.nextIndex + 1, 8)}/8`, W - 128, 44);
  ctx.fillText(state.timeText, W - 128, 86);
  ctx.fillStyle = GOLD;
  ctx.fillText(String(state.score), W - 128, 128);

  // --- next-ring marker -------------------------------------------------------
  if (state.ringScreen && !course.done) {
    const { x, y, dist, onScreen } = state.ringScreen;
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, onScreen ? 17 : 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.font = '700 14px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(dist)} m`, x, y + 34);
  }

  // --- instrument cluster -----------------------------------------------------
  const cy = H - 86, r = 52;
  // Artificial horizon.
  const hx = 96;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, cy);
  ctx.rotate(-flight.roll);
  const pitchPx = Math.max(-r, Math.min(r, flight.pitch * 90));
  ctx.fillStyle = '#2f6db3';
  ctx.fillRect(-r - 4, -r - 4 + pitchPx + 0, (r + 4) * 2, r + 4 - pitchPx + 4);
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(-r - 4, pitchPx, (r + 4) * 2, r + 4);
  ctx.fillStyle = '#fff';
  ctx.fillRect(-r - 4, pitchPx - 1, (r + 4) * 2, 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(170,215,245,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx - 22, cy);
  ctx.lineTo(hx - 7, cy);
  ctx.lineTo(hx, cy + 6);
  ctx.lineTo(hx + 7, cy);
  ctx.lineTo(hx + 22, cy);
  ctx.stroke();
  ctx.fillStyle = DIM;
  ctx.font = '500 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON', hx, cy + r + 16);

  const spdAngle = -Math.PI * 0.75 + Math.min(1, flight.speedKnots / 180) * Math.PI * 1.5;
  dial(ctx, 218, cy, r, 'AIRSPEED', `${Math.round(flight.speedKnots)}`, spdAngle, 12);
  const altAngle = -Math.PI * 0.75 + ((flight.altitudeMSL * 3.281) % 1000) / 1000 * Math.PI * 2;
  dial(ctx, 340, cy, r, 'ALTIMETER', `${Math.round(flight.altitudeMSL * 3.281)}`, altAngle, 12);
  const vsAngle = -Math.PI / 2 + Math.max(-1, Math.min(1, flight.verticalSpeed / 12)) * Math.PI * 0.8;
  dial(ctx, 462, cy, r, 'VERT SPD', `${flight.verticalSpeed >= 0 ? '+' : ''}${Math.round(flight.verticalSpeed * 3.281)}`, vsAngle, 12);

  // Throttle bar.
  panel(ctx, W - 66, H - 190, 40, 150, 0.45);
  ctx.fillStyle = TEAL;
  const th = 132 * flight.throttle;
  ctx.fillRect(W - 57, H - 58 - th, 22, th);
  ctx.fillStyle = DIM;
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THR', W - 46, H - 24);

  // Stall / gear warnings.
  ctx.textAlign = 'center';
  if (!flight.onGround && flight.speed < 21 && !flight.crashed) {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText('STALL', W / 2, 108);
  }
  if (state.message) {
    ctx.fillStyle = INK;
    ctx.font = '700 25px system-ui, sans-serif';
    ctx.fillText(state.message, W / 2, H - 178);
    if (state.subMessage) {
      ctx.fillStyle = DIM;
      ctx.font = '500 16px system-ui, sans-serif';
      ctx.fillText(state.subMessage, W / 2, H - 152);
    }
  }
}
