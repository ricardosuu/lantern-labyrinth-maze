// Run state and rules: where the keys, gems, traps and wardens sit, what a
// step costs, when the portal opens, and how a level is scored. Rendering
// and input live elsewhere; this file only decides what is true.
import { DIRS, distanceField, findPath, generateMaze, isDeadEnd, makeRng, shuffle } from './maze-gen.js';
import { levelConfig } from './levels.js';

export const PHASE = {
  TITLE: 'title', PLAYING: 'playing', PAUSED: 'paused',
  CLEARED: 'cleared', WON: 'won', LOST: 'lost',
};

export function newRun(seed) {
  return {
    seed, levelIndex: 0, phase: PHASE.TITLE, score: 0, lives: 3,
    totalSteps: 0, totalGems: 0, message: '', messageUntil: 0,
    level: null, startedAt: 0, finishedMs: 0,
  };
}

function farCells(maze, dist, minDist, rng) {
  const cells = maze.cells.filter((c) => (dist.get(c.y * maze.cols + c.x) || 0) >= minDist);
  return shuffle(cells, rng);
}

export function startLevel(run, levelIndex, now) {
  const cfg = levelConfig(levelIndex);
  const rng = makeRng(run.seed + levelIndex * 7919);
  const maze = generateMaze(cfg.cols, cfg.rows, rng, cfg.braid);
  const start = { x: 0, y: cfg.rows - 1 };
  const dist = distanceField(maze, start.x, start.y);
  // Exit: the farthest cell from the start, so the route is earned.
  let exit = start;
  for (const cell of maze.cells) {
    if ((dist.get(cell.y * cfg.cols + cell.x) || 0) > (dist.get(exit.y * cfg.cols + exit.x) || 0)) exit = cell;
  }
  const taken = new Set([start.y * cfg.cols + start.x, exit.y * cfg.cols + exit.x]);
  const claim = (pool, count, spaced) => {
    const picked = [];
    for (const cell of pool) {
      if (picked.length >= count) break;
      const key = cell.y * cfg.cols + cell.x;
      if (taken.has(key)) continue;
      if (spaced && picked.some((p) => Math.abs(p.x - cell.x) + Math.abs(p.y - cell.y) < 4)) continue;
      taken.add(key);
      picked.push({ x: cell.x, y: cell.y });
    }
    return picked;
  };
  const deadEnds = shuffle(maze.cells.filter((c) => isDeadEnd(maze, c.x, c.y)
    && (dist.get(c.y * cfg.cols + c.x) || 0) > 5), rng);
  const spread = farCells(maze, dist, 4, rng);
  const keys = claim(deadEnds.concat(spread), cfg.keys, true).map((p) => ({ ...p, taken: false }));
  const gems = claim(spread, cfg.gems, false).map((p) => ({ ...p, taken: false }));
  const traps = claim(farCells(maze, dist, 6, rng), cfg.traps, true).map((p) => ({ ...p, sprung: false }));
  const wardenSpawns = claim(farCells(maze, dist, 8, rng), cfg.wardens, true);
  const wardens = wardenSpawns.map((p, i) => ({
    x: p.x, y: p.y, px: p.x, py: p.y, home: { ...p },
    path: [], wait: i * 0.7, alert: false, phase: rng() * Math.PI * 2,
  }));
  run.levelIndex = levelIndex;
  run.phase = PHASE.PLAYING;
  run.level = {
    cfg, maze, rng, start, exit: { x: exit.x, y: exit.y },
    player: { x: start.x, y: start.y, px: start.x, py: start.y, facing: 1, moving: null },
    keys, gems, traps, wardens,
    explored: new Set(), breadcrumbs: new Set(),
    steps: 0, gemsFound: 0, keysFound: 0, breakers: cfg.breakers,
    crumbs: 24, dashReadyAt: 0, hurtUntil: 0, startedAt: now,
    elapsed: 0, lastTick: now, shake: 0, flash: null, trail: [],
  };
  revealAround(run.level, start.x, start.y, 2.4);
  say(run, `${cfg.name} — find ${cfg.keys} brass key${cfg.keys > 1 ? 's' : ''}, then reach the portal.`, now, 4200);
  return run.level;
}

export function say(run, text, now, ms = 2600) {
  run.message = text;
  run.messageUntil = now + ms;
}

// Cells inside the lantern's reach join the parchment map for good.
export function revealAround(level, cx, cy, radius) {
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (!level.maze.at(x, y)) continue;
      if (Math.hypot(x - cx, y - cy) <= radius) level.explored.add(y * level.cfg.cols + x);
    }
  }
}

export function portalOpen(level) {
  return level.keysFound >= level.cfg.keys;
}

export function timeLeft(level) {
  return Math.max(0, level.cfg.timeLimit - level.elapsed);
}

// One attempted step. Returns a list of event names for sound and effects.
export function tryMove(run, dirIndex, now, dashing = false) {
  const level = run.level;
  const events = [];
  if (run.phase !== PHASE.PLAYING || level.player.moving) return events;
  const cell = level.maze.at(level.player.x, level.player.y);
  level.player.facing = dirIndex;
  if (cell.walls[dirIndex]) { events.push('bump'); level.shake = Math.max(level.shake, 3); return events; }
  const d = DIRS[dirIndex];
  const from = { x: level.player.x, y: level.player.y };
  level.player.moving = {
    from, to: { x: from.x + d.dx, y: from.y + d.dy },
    t: 0, speed: dashing ? 9 : 5.2,
  };
  if (dashing) { level.dashReadyAt = now + 1600; events.push('dash'); }
  return events;
}

function arrive(run, now) {
  const level = run.level;
  const p = level.player;
  const events = [];
  level.steps += 1;
  run.totalSteps += 1;
  level.trail.push({ x: p.x, y: p.y });
  if (level.trail.length > 60) level.trail.shift();
  revealAround(level, p.x, p.y, 2.4);
  for (const gem of level.gems) {
    if (!gem.taken && gem.x === p.x && gem.y === p.y) {
      gem.taken = true; level.gemsFound += 1; run.totalGems += 1; run.score += 50;
      events.push('gem'); say(run, 'Gem gathered  +50', now, 1500);
    }
  }
  for (const key of level.keys) {
    if (!key.taken && key.x === p.x && key.y === p.y) {
      key.taken = true; level.keysFound += 1; run.score += 150;
      events.push('key');
      say(run, portalOpen(level)
        ? 'The portal is OPEN — follow the compass!'
        : `Brass key ${level.keysFound}/${level.cfg.keys}  +150`, now, 3000);
    }
  }
  for (const trap of level.traps) {
    if (!trap.sprung && trap.x === p.x && trap.y === p.y) {
      trap.sprung = true; level.elapsed += 8; level.shake = 8;
      level.flash = { color: '255,70,60', until: now + 260 };
      events.push('trap'); say(run, 'Spike trap!  −8 seconds', now, 2200);
    }
  }
  if (p.x === level.exit.x && p.y === level.exit.y) {
    if (portalOpen(level)) {
      const bonus = Math.round(timeLeft(level)) * 5 + level.gemsFound * 25;
      run.score += 300 + bonus;
      run.finishedMs = now;
      run.phase = run.levelIndex >= 4 ? PHASE.WON : PHASE.CLEARED;
      events.push(run.phase === PHASE.WON ? 'fanfare' : 'portal');
    } else {
      events.push('locked');
      say(run, `Locked portal — ${level.cfg.keys - level.keysFound} key(s) still missing.`, now, 2800);
    }
  }
  return events;
}

export function dropBreadcrumb(run, now) {
  const level = run.level;
  if (run.phase !== PHASE.PLAYING) return [];
  const key = level.player.y * level.cfg.cols + level.player.x;
  if (level.breadcrumbs.has(key)) { level.breadcrumbs.delete(key); return ['crumb']; }
  if (level.crumbs <= 0) { say(run, 'No breadcrumbs left.', now, 1600); return ['locked']; }
  level.crumbs -= 1;
  level.breadcrumbs.add(key);
  return ['crumb'];
}

// Spend a wall-breaker on the wall the player faces: a real shortcut, once.
export function breakWall(run, now) {
  const level = run.level;
  if (run.phase !== PHASE.PLAYING || level.player.moving) return [];
  const p = level.player;
  const cell = level.maze.at(p.x, p.y);
  const d = DIRS[p.facing];
  const beyond = level.maze.at(p.x + d.dx, p.y + d.dy);
  if (!cell.walls[p.facing] || !beyond) { say(run, 'No wall to break that way.', now, 1600); return ['bump']; }
  if (level.breakers <= 0) { say(run, 'No wall-breakers left.', now, 1600); return ['locked']; }
  level.breakers -= 1;
  cell.walls[p.facing] = false;
  beyond.walls[(p.facing + 2) % 4] = false;
  level.shake = 10;
  revealAround(level, beyond.x, beyond.y, 1.6);
  say(run, 'Wall smashed open!', now, 2000);
  return ['breakWall'];
}

function wardenStep(run, warden, dt, now) {
  const level = run.level;
  const events = [];
  if (warden.wait > 0) { warden.wait -= dt; return events; }
  if (warden.path.length === 0) {
    const distToPlayer = Math.abs(warden.x - level.player.x) + Math.abs(warden.y - level.player.y);
    const hunting = distToPlayer <= 6;
    if (hunting && !warden.alert) { warden.alert = true; events.push('alarm'); }
    if (!hunting) warden.alert = false;
    const goal = hunting
      ? { x: level.player.x, y: level.player.y }
      : { x: Math.floor(level.rng() * level.cfg.cols), y: Math.floor(level.rng() * level.cfg.rows) };
    warden.path = findPath(level.maze, warden.x, warden.y, goal.x, goal.y).slice(0, hunting ? 3 : 6);
    if (warden.path.length === 0) { warden.wait = 0.6; return events; }
  }
  const next = warden.path[0];
  const speed = level.cfg.wardenSpeed * (warden.alert ? 1.7 : 1);
  const dx = next.x - warden.px;
  const dy = next.y - warden.py;
  const step = speed * dt;
  if (Math.hypot(dx, dy) <= step) {
    warden.px = next.x; warden.py = next.y;
    warden.x = next.x; warden.y = next.y;
    warden.path.shift();
    warden.wait = warden.alert ? 0.05 : 0.22;
  } else {
    warden.px += (dx / Math.hypot(dx, dy)) * step;
    warden.py += (dy / Math.hypot(dx, dy)) * step;
  }
  if (warden.x === level.player.x && warden.y === level.player.y && now > level.hurtUntil) {
    run.lives -= 1;
    level.hurtUntil = now + 2200;
    level.shake = 12;
    level.flash = { color: '255,60,50', until: now + 380 };
    events.push('hurt');
    // Caught: back to the gate, keys and gems kept, time keeps running.
    level.player.x = level.start.x; level.player.y = level.start.y;
    level.player.px = level.start.x; level.player.py = level.start.y;
    level.player.moving = null;
    revealAround(level, level.start.x, level.start.y, 2.4);
    if (run.lives <= 0) { run.phase = PHASE.LOST; run.finishedMs = now; events.push('lose'); }
    else say(run, `Caught by a warden! ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left.`, now, 3000);
  }
  return events;
}

// Advance timers, the player's glide, and every warden. Returns events.
export function tick(run, dt, now) {
  const events = [];
  if (run.phase !== PHASE.PLAYING || !run.level) return events;
  const level = run.level;
  level.elapsed += dt;
  if (timeLeft(level) <= 0) {
    run.lives -= 1;
    if (run.lives <= 0) { run.phase = PHASE.LOST; run.finishedMs = now; events.push('lose'); }
    else {
      level.elapsed = 0;
      level.player.x = level.start.x; level.player.y = level.start.y;
      level.player.px = level.start.x; level.player.py = level.start.y;
      level.player.moving = null;
      say(run, `The lantern guttered out! ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left — clock reset.`, now, 3400);
      events.push('hurt');
    }
    return events;
  }
  const p = level.player;
  if (p.moving) {
    p.moving.t += dt * p.moving.speed;
    const t = Math.min(1, p.moving.t);
    const ease = t * t * (3 - 2 * t);
    p.px = p.moving.from.x + (p.moving.to.x - p.moving.from.x) * ease;
    p.py = p.moving.from.y + (p.moving.to.y - p.moving.from.y) * ease;
    if (t >= 1) {
      p.x = p.moving.to.x; p.y = p.moving.to.y;
      p.px = p.x; p.py = p.y; p.moving = null;
      events.push('step', ...arrive(run, now));
    }
  }
  for (const warden of level.wardens) events.push(...wardenStep(run, warden, dt, now));
  level.shake = Math.max(0, level.shake - dt * 26);
  return events;
}

export function compassTarget(run) {
  const level = run.level;
  if (!level) return null;
  if (portalOpen(level)) return { ...level.exit, label: 'EXIT' };
  const nextKey = level.keys.find((k) => !k.taken);
  return nextKey ? { x: nextKey.x, y: nextKey.y, label: 'KEY' } : { ...level.exit, label: 'EXIT' };
}
