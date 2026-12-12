// All drawing: the lantern-lit maze, the parchment map that fills as you
// explore, the big HUD counters, and the title / cleared / end screens.
// Pure canvas, no images — every sprite below is drawn from shapes.
import { DIRS } from './maze-gen.js';
import { PHASE, compassTarget, portalOpen, timeLeft } from './state.js';
import { dashLabel, exploredPercent, formatClock, formatScore, hearts } from './hud.js';
import { levelTitle } from './levels.js';

export const VIEW = {
  width: 1280, height: 800,
  mazeX: 24, mazeY: 112, mazeW: 872, mazeH: 664,
  sideX: 920, sideW: 336,
};

export function cellMetrics(level) {
  const size = Math.min(VIEW.mazeW / level.cfg.cols, VIEW.mazeH / level.cfg.rows);
  return {
    size,
    ox: VIEW.mazeX + (VIEW.mazeW - size * level.cfg.cols) / 2,
    oy: VIEW.mazeY + (VIEW.mazeH - size * level.cfg.rows) / 2,
  };
}

export function cellAtPoint(level, px, py) {
  const { size, ox, oy } = cellMetrics(level);
  const x = Math.floor((px - ox) / size);
  const y = Math.floor((py - oy) / size);
  return level.maze.at(x, y) ? { x, y } : null;
}

const INK = '#f3e5c3';
const GOLD = '#ffb042';
const TEAL = '#3fe0c5';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHudBar(ctx, run, now) {
  const level = run.level;
  ctx.fillStyle = '#1d1533';
  ctx.fillRect(0, 0, VIEW.width, 96);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 96, VIEW.width, 3);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('🏮 LANTERN LABYRINTH', 24, 30);
  ctx.fillStyle = INK;
  ctx.font = '19px Georgia, serif';
  ctx.fillText(level ? levelTitle(run.levelIndex) : 'Five levels · keys, wardens, one way out', 26, 68);
  if (!level) return;
  const stats = [
    ['LEVEL', `${run.levelIndex + 1} / 5`],
    ['TIME', formatClock(timeLeft(level))],
    ['STEPS', String(level.steps)],
    ['GEMS', `${level.gemsFound}/${level.cfg.gems}`],
    ['KEYS', `${level.keysFound}/${level.cfg.keys}`],
    ['LIVES', hearts(run.lives)],
    ['SCORE', formatScore(run.score)],
  ];
  let x = 470;
  for (const [label, value] of stats) {
    ctx.fillStyle = '#a98f5f';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(label, x, 24);
    const danger = label === 'TIME' && timeLeft(level) <= 20;
    ctx.fillStyle = danger ? '#ff6b5e' : '#ffffff';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(value, x, 62);
    x += Math.max(86, ctx.measureText(value).width + 34);
  }
}

// The toast banner, drawn last so the maze never covers it.
function drawMessage(ctx, run, now) {
  if (!run.message || now >= run.messageUntil) return;
  ctx.font = 'bold 21px Georgia, serif';
  const w = ctx.measureText(run.message).width + 70;
  ctx.fillStyle = 'rgba(13,9,24,0.88)';
  roundRect(ctx, 460 - w / 2, 104, w, 40, 20);
  ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(run.message, 460, 125);
  ctx.textAlign = 'left';
}

function brightnessAt(level, x, y) {
  const p = level.player;
  const d = Math.hypot(x - p.px, y - p.py);
  const lit = Math.max(0, 1 - d / (level.cfg.light + 1.1));
  const explored = level.explored.has(y * level.cfg.cols + x);
  return { lit, explored, seen: explored || lit > 0.04 };
}

function drawMaze(ctx, run, now) {
  const level = run.level;
  const { size, ox, oy } = cellMetrics(level);
  const shakeX = level.shake > 0 ? (Math.random() - 0.5) * level.shake : 0;
  const shakeY = level.shake > 0 ? (Math.random() - 0.5) * level.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  ctx.fillStyle = '#0a0714';
  roundRect(ctx, VIEW.mazeX - 6, VIEW.mazeY - 6, VIEW.mazeW + 12, VIEW.mazeH + 12, 16);
  ctx.fill();
  ctx.strokeStyle = '#6b5322';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Floors: warm stone in the light, remembered stone in the dim.
  for (const cell of level.maze.cells) {
    const { lit, explored } = brightnessAt(level, cell.x, cell.y);
    if (!explored && lit <= 0.04) continue;
    const base = explored ? 0.46 : 0;
    const glow = Math.min(1, base + lit * 0.95);
    const checker = (cell.x + cell.y) % 2 === 0 ? 8 : 0;
    const r = Math.round(38 + glow * 118 + checker);
    const g = Math.round(30 + glow * 82 + checker);
    const b = Math.round(58 + glow * 44);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(ox + cell.x * size, oy + cell.y * size, size + 0.5, size + 0.5);
  }
  // Breadcrumb trail the player has walked.
  ctx.fillStyle = 'rgba(255,233,176,0.5)';
  for (const t of level.trail) {
    ctx.beginPath();
    ctx.arc(ox + (t.x + 0.5) * size, oy + (t.y + 0.5) * size, size * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
  drawItems(ctx, run, now, size, ox, oy);
  // Walls: thick gold-lit stone, readable at a glance.
  ctx.lineCap = 'round';
  for (const cell of level.maze.cells) {
    const { lit, explored } = brightnessAt(level, cell.x, cell.y);
    if (!explored && lit <= 0.04) continue;
    const glow = Math.min(1, (explored ? 0.4 : 0) + lit);
    ctx.strokeStyle = `rgb(${Math.round(96 + glow * 150)},${Math.round(70 + glow * 96)},${Math.round(40 + glow * 30)})`;
    ctx.lineWidth = Math.max(3, size * 0.16);
    const x0 = ox + cell.x * size;
    const y0 = oy + cell.y * size;
    ctx.beginPath();
    if (cell.walls[0]) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + size, y0); }
    if (cell.walls[1]) { ctx.moveTo(x0 + size, y0); ctx.lineTo(x0 + size, y0 + size); }
    if (cell.walls[2]) { ctx.moveTo(x0, y0 + size); ctx.lineTo(x0 + size, y0 + size); }
    if (cell.walls[3]) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + size); }
    ctx.stroke();
  }
  for (const warden of level.wardens) drawWarden(ctx, level, warden, size, ox, oy, now);
  drawPlayer(ctx, level, size, ox, oy, now);
  // Lantern falloff over everything.
  const p = level.player;
  const cx = ox + (p.px + 0.5) * size;
  const cy = oy + (p.py + 0.5) * size;
  const grad = ctx.createRadialGradient(cx, cy, size * 0.6, cx, cy, size * (level.cfg.light + 1.5));
  grad.addColorStop(0, 'rgba(255,190,80,0.16)');
  grad.addColorStop(0.55, 'rgba(10,6,20,0.05)');
  grad.addColorStop(1, 'rgba(5,3,12,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(VIEW.mazeX - 6, VIEW.mazeY - 6, VIEW.mazeW + 12, VIEW.mazeH + 12);
  ctx.restore();
  if (level.flash && now < level.flash.until) {
    ctx.fillStyle = `rgba(${level.flash.color},0.22)`;
    ctx.fillRect(0, 96, VIEW.width, VIEW.height - 96);
  }
}

function drawItems(ctx, run, now, size, ox, oy) {
  const level = run.level;
  const centre = (x, y) => [ox + (x + 0.5) * size, oy + (y + 0.5) * size];
  // Exit portal: a teal swirl ring, chained shut until the keys are found.
  const [ex, ey] = centre(level.exit.x, level.exit.y);
  const open = portalOpen(level);
  const pulse = 1 + Math.sin(now / 240) * 0.08;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.fillStyle = open ? 'rgba(63,224,197,0.3)' : 'rgba(120,110,160,0.25)';
  ctx.beginPath(); ctx.arc(0, 0, size * 0.46 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = open ? TEAL : '#8d84b8';
  ctx.lineWidth = Math.max(3, size * 0.09);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, size * (0.16 + i * 0.13), now / 500 + i * 2.1, now / 500 + i * 2.1 + 4.2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(13, size * 0.3)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(open ? 'EXIT' : '🔒', 0, 0);
  ctx.restore();
  // Start gate marker.
  const [sx, sy] = centre(level.start.x, level.start.y);
  ctx.fillStyle = 'rgba(255,233,176,0.85)';
  ctx.font = `bold ${Math.max(11, size * 0.24)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('START', sx, sy + size * 0.34);
  for (const trap of level.traps) {
    const { seen } = brightnessAt(level, trap.x, trap.y);
    if (!seen) continue;
    const [tx, ty] = centre(trap.x, trap.y);
    ctx.fillStyle = trap.sprung ? '#5a4a52' : '#c8ccd8';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(tx + i * size * 0.22 - size * 0.09, ty + size * 0.3);
      ctx.lineTo(tx + i * size * 0.22, ty - size * 0.28);
      ctx.lineTo(tx + i * size * 0.22 + size * 0.09, ty + size * 0.3);
      ctx.closePath(); ctx.fill();
    }
    if (!trap.sprung) {
      ctx.fillStyle = '#ff6b5e';
      ctx.font = `bold ${Math.max(12, size * 0.26)}px Georgia, serif`;
      ctx.fillText('!', tx, ty - size * 0.38);
    }
  }
  for (const gem of level.gems) {
    if (gem.taken) continue;
    const { seen } = brightnessAt(level, gem.x, gem.y);
    if (!seen) continue;
    const [gx, gy] = centre(gem.x, gem.y);
    const bob = Math.sin(now / 300 + gem.x) * size * 0.05;
    ctx.save(); ctx.translate(gx, gy + bob); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ff5e8a';
    const s = size * 0.2;
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(-s, -s, s, s);
    ctx.restore();
  }
  for (const key of level.keys) {
    if (key.taken) continue;
    const { seen } = brightnessAt(level, key.x, key.y);
    if (!seen) continue;
    const [kx, ky] = centre(key.x, key.y);
    ctx.save(); ctx.translate(kx, ky); ctx.rotate(-0.6 + Math.sin(now / 350) * 0.12);
    ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(3, size * 0.09);
    ctx.beginPath(); ctx.arc(-size * 0.14, 0, size * 0.15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(size * 0.34, 0);
    ctx.moveTo(size * 0.24, 0); ctx.lineTo(size * 0.24, size * 0.16);
    ctx.moveTo(size * 0.34, 0); ctx.lineTo(size * 0.34, size * 0.2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#ffe9b0';
  for (const key of level.breadcrumbs) {
    const bx = key % level.cfg.cols;
    const by = Math.floor(key / level.cfg.cols);
    const [cx, cy] = centre(bx, by);
    ctx.beginPath(); ctx.arc(cx, cy, size * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a2a'; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawPlayer(ctx, level, size, ox, oy, now) {
  const p = level.player;
  const cx = ox + (p.px + 0.5) * size;
  const cy = oy + (p.py + 0.5) * size;
  const blink = now < level.hurtUntil && Math.floor(now / 140) % 2 === 0;
  ctx.save();
  ctx.translate(cx, cy);
  if (blink) ctx.globalAlpha = 0.45;
  // Cloak
  ctx.fillStyle = '#2e7d6b';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.34);
  ctx.quadraticCurveTo(size * 0.34, -size * 0.1, size * 0.3, size * 0.36);
  ctx.lineTo(-size * 0.3, size * 0.36);
  ctx.quadraticCurveTo(-size * 0.34, -size * 0.1, 0, -size * 0.34);
  ctx.fill();
  // Face and hood
  ctx.fillStyle = '#f2c894';
  ctx.beginPath(); ctx.arc(0, -size * 0.14, size * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1d5a4c'; ctx.lineWidth = size * 0.09;
  ctx.beginPath(); ctx.arc(0, -size * 0.16, size * 0.2, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  ctx.fillStyle = '#26202e';
  const look = DIRS[p.facing];
  ctx.beginPath();
  ctx.arc(look.dx * size * 0.05 - size * 0.06, -size * 0.14 + look.dy * size * 0.04, size * 0.028, 0, Math.PI * 2);
  ctx.arc(look.dx * size * 0.05 + size * 0.06, -size * 0.14 + look.dy * size * 0.04, size * 0.028, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in hand, swinging a little
  const swing = Math.sin(now / 260) * size * 0.04;
  const lx = size * 0.34 + swing;
  const ly = size * 0.12;
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, size * 0.55);
  glow.addColorStop(0, 'rgba(255,205,90,0.85)');
  glow.addColorStop(1, 'rgba(255,160,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, size * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2c14';
  ctx.fillRect(lx - size * 0.09, ly - size * 0.13, size * 0.18, size * 0.26);
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(lx - size * 0.055, ly - size * 0.08, size * 0.11, size * 0.16);
  ctx.restore();
}

function drawWarden(ctx, level, warden, size, ox, oy, now) {
  const { seen } = brightnessAt(level, Math.round(warden.px), Math.round(warden.py));
  if (!seen) return;
  const cx = ox + (warden.px + 0.5) * size;
  const cy = oy + (warden.py + 0.5) * size + Math.sin(now / 300 + warden.phase) * size * 0.04;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = warden.alert ? '#7d2434' : '#4a2a5e';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.38);
  ctx.quadraticCurveTo(size * 0.36, -size * 0.05, size * 0.3, size * 0.38);
  ctx.lineTo(-size * 0.3, size * 0.38);
  ctx.quadraticCurveTo(-size * 0.36, -size * 0.05, 0, -size * 0.38);
  ctx.fill();
  ctx.fillStyle = '#171021';
  ctx.beginPath(); ctx.arc(0, -size * 0.16, size * 0.18, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = warden.alert ? '#ffdf5e' : '#ff8a7a';
  ctx.beginPath();
  ctx.arc(-size * 0.07, -size * 0.16, size * 0.035, 0, Math.PI * 2);
  ctx.arc(size * 0.07, -size * 0.16, size * 0.035, 0, Math.PI * 2);
  ctx.fill();
  if (warden.alert) {
    ctx.fillStyle = '#ffdf5e';
    ctx.font = `bold ${Math.max(16, size * 0.4)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, -size * 0.52);
  }
  ctx.restore();
}

// The parchment map: explored corridors ink in as you walk them.
function drawSidebar(ctx, run, now) {
  const level = run.level;
  const x = VIEW.sideX;
  ctx.fillStyle = '#241a3d';
  roundRect(ctx, x, VIEW.mazeY - 6, VIEW.sideW, VIEW.mazeH + 12, 16);
  ctx.fill();
  ctx.strokeStyle = '#6b5322'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('🗺  PARCHMENT MAP', x + 20, VIEW.mazeY + 24);
  ctx.fillStyle = INK;
  ctx.font = '18px Georgia, serif';
  ctx.fillText(`Explored ${exploredPercent(level)}%  ·  fills as you go`, x + 20, VIEW.mazeY + 54);
  const mapW = VIEW.sideW - 40;
  const cell = Math.min(mapW / level.cfg.cols, 300 / level.cfg.rows);
  const mx = x + (VIEW.sideW - cell * level.cfg.cols) / 2;
  const my = VIEW.mazeY + 76;
  ctx.fillStyle = '#e8d5a8';
  roundRect(ctx, mx - 8, my - 8, cell * level.cfg.cols + 16, cell * level.cfg.rows + 16, 10);
  ctx.fill();
  for (const c of level.maze.cells) {
    const explored = level.explored.has(c.y * level.cfg.cols + c.x);
    ctx.fillStyle = explored ? '#c9a86a' : '#b7a37e';
    ctx.fillRect(mx + c.x * cell, my + c.y * cell, cell, cell);
    if (!explored) continue;
    ctx.strokeStyle = '#5e4520';
    ctx.lineWidth = Math.max(1.4, cell * 0.22);
    ctx.beginPath();
    if (c.walls[0]) { ctx.moveTo(mx + c.x * cell, my + c.y * cell); ctx.lineTo(mx + (c.x + 1) * cell, my + c.y * cell); }
    if (c.walls[1]) { ctx.moveTo(mx + (c.x + 1) * cell, my + c.y * cell); ctx.lineTo(mx + (c.x + 1) * cell, my + (c.y + 1) * cell); }
    if (c.walls[2]) { ctx.moveTo(mx + c.x * cell, my + (c.y + 1) * cell); ctx.lineTo(mx + (c.x + 1) * cell, my + (c.y + 1) * cell); }
    if (c.walls[3]) { ctx.moveTo(mx + c.x * cell, my + c.y * cell); ctx.lineTo(mx + c.x * cell, my + (c.y + 1) * cell); }
    ctx.stroke();
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(mx + (cx + 0.5) * cell, my + (cy + 0.5) * cell, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2c14'; ctx.lineWidth = 1.4; ctx.stroke();
  };
  for (const key of level.keys) if (!key.taken && level.explored.has(key.y * level.cfg.cols + key.x)) dot(key.x, key.y, GOLD, cell * 0.3);
  dot(level.exit.x, level.exit.y, portalOpen(level) ? TEAL : '#7a6fa8', cell * 0.42);
  ctx.fillStyle = '#123b33';
  ctx.font = `bold ${Math.max(10, cell * 0.62)}px Georgia, serif`;
  ctx.textAlign = 'center';
  const exitLabelY = level.exit.y === 0
    ? my + (level.exit.y + 1) * cell + 9
    : my + level.exit.y * cell - 4;
  ctx.fillText('EXIT', mx + (level.exit.x + 0.5) * cell, exitLabelY);
  dot(level.player.px, level.player.py, '#ffffff', cell * 0.34);
  ctx.textAlign = 'left';

  // Compass + tools panel
  let y = my + cell * level.cfg.rows + 44;
  const target = compassTarget(run);
  const angle = Math.atan2(target.y - level.player.py, target.x - level.player.px);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(`🧭 COMPASS → ${target.label}`, x + 20, y);
  ctx.save();
  ctx.translate(x + VIEW.sideW - 52, y);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.rotate(angle);
  ctx.fillStyle = target.label === 'EXIT' ? TEAL : GOLD;
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(-10, -8); ctx.lineTo(-4, 0); ctx.lineTo(-10, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  y += 42;
  ctx.fillStyle = INK;
  ctx.font = '20px Georgia, serif';
  const tools = [
    `🍞 Breadcrumbs (Space): ${level.crumbs}`,
    `⛏ Wall-breakers (X): ${level.breakers}`,
    `💨 Dash (Shift): ${dashLabel(level, now)}`,
    portalOpen(level) ? '🌀 Portal: OPEN — run for EXIT!' : `🔒 Portal: needs ${level.cfg.keys - level.keysFound} more key(s)`,
  ];
  for (const line of tools) { ctx.fillText(line, x + 20, y); y += 34; }
  y += 8;
  ctx.fillStyle = '#a98f5f';
  ctx.font = '17px Georgia, serif';
  const legend = [
    '◆ gem +50    ⚿ key +150',
    '▲ spikes −8s   👁 warden = −1 life',
    'Dead ends hide the brass keys.',
    'Wrong turns cost time & steps.',
  ];
  for (const line of legend) { ctx.fillText(line, x + 20, y); y += 27; }
}

function drawOverlay(ctx, run, now) {
  const level = run.level;
  ctx.fillStyle = 'rgba(9,6,18,0.72)';
  ctx.fillRect(0, 96, VIEW.width, VIEW.height - 96);
  const pw = 760;
  const ph = 470;
  const px = (VIEW.width - pw) / 2;
  const py = 150;
  ctx.fillStyle = '#241a3d';
  roundRect(ctx, px, py, pw, ph, 22); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let title = '';
  let lines = [];
  let button = '';
  if (run.phase === PHASE.TITLE) {
    title = '🏮 LANTERN LABYRINTH';
    lines = [
      'Carry the only light through five procedurally',
      'generated labyrinths. Find the brass keys in the',
      'dead ends, unlock the glowing EXIT portal, and',
      'escape before the lantern clock runs out.',
      '',
      '🗺 Your parchment map fills in as you explore.',
      '🧭 The compass points to the next key, then EXIT.',
      '👁 Wardens hunt you · ▲ spikes steal 8 seconds.',
      '🍞 Space breadcrumb · 💨 Shift dash · ⛏ X break wall',
    ];
    button = '▶  ENTER THE LABYRINTH';
  } else if (run.phase === PHASE.CLEARED) {
    title = '🌀 PORTAL REACHED!';
    lines = [
      `${levelTitle(run.levelIndex)} cleared.`,
      '',
      `⏱ Time left ${formatClock(timeLeft(level))}   👣 Steps ${level.steps}`,
      `◆ Gems ${level.gemsFound}/${level.cfg.gems}   🗺 Explored ${exploredPercent(level)}%`,
      `⭐ Score ${formatScore(run.score)}   ${hearts(run.lives)}`,
      '',
      `Next: ${levelTitle(run.levelIndex + 1)} — larger, darker,`,
      'with more keys and wardens on patrol.',
    ];
    button = '▶  DESCEND TO NEXT LEVEL';
  } else if (run.phase === PHASE.WON) {
    title = '🏆 YOU ESCAPED THE LABYRINTH!';
    lines = [
      'All five levels cleared — the lantern still burns.',
      '',
      `⭐ Final score ${formatScore(run.score)}`,
      `◆ Gems gathered ${run.totalGems}   👣 Total steps ${run.totalSteps}`,
      `${hearts(run.lives)} lives to spare`,
      '',
      'Press R or click to run it again with a new maze.',
    ];
    button = '▶  PLAY AGAIN';
  } else if (run.phase === PHASE.LOST) {
    title = '🕯 THE LANTERN WENT OUT';
    lines = [
      `You fell on ${levelTitle(run.levelIndex)}.`,
      '',
      `⭐ Score ${formatScore(run.score)}   ◆ Gems ${run.totalGems}`,
      `👣 Steps ${run.totalSteps}   🗺 Explored ${level ? exploredPercent(level) : 0}%`,
      '',
      'The wardens keep the keys tonight.',
      'Press R or click to try a fresh labyrinth.',
    ];
    button = '▶  TRY AGAIN';
  } else if (run.phase === PHASE.PAUSED) {
    title = '⏸ PAUSED';
    lines = ['The lantern waits.', '', 'Press P or click to keep exploring.'];
    button = '▶  RESUME';
  }
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(title, VIEW.width / 2, py + 58);
  ctx.fillStyle = INK;
  ctx.font = '23px Georgia, serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, py + 122 + i * 34));
  const bw = 430;
  const bx = VIEW.width / 2 - bw / 2;
  const by = py + ph - 86;
  const hoverPulse = 0.9 + Math.sin(now / 300) * 0.1;
  ctx.fillStyle = `rgba(255,176,66,${hoverPulse})`;
  roundRect(ctx, bx, by, bw, 58, 29); ctx.fill();
  ctx.fillStyle = '#2a1c05';
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText(button, VIEW.width / 2, by + 30);
  ctx.textAlign = 'left';
}

export function drawGame(ctx, run, now) {
  ctx.fillStyle = '#141021';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawHudBar(ctx, run, now);
  if (run.level) {
    drawMaze(ctx, run, now);
    drawSidebar(ctx, run, now);
  }
  if (run.phase !== PHASE.PLAYING) drawOverlay(ctx, run, now);
  else drawMessage(ctx, run, now);
}
