// Lantern Labyrinth entry point: wires state, rendering, input and audio
// into one loop, and handles title / level-clear / win / lose flow.
// A ?shot=<scene>&seed=<n> query stages a real mid-game moment (the same
// state a player reaches by walking) so screenshots show true renders.
import { findPath } from './maze-gen.js';
import { PHASE, breakWall, dropBreadcrumb, newRun, revealAround, say, startLevel, tick, tryMove } from './state.js';
import { cellAtPoint, drawGame } from './render.js';
import { Input } from './input.js';
import { LanternAudio } from './audio.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const audio = new LanternAudio();
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261212;
const run = newRun(seed);
let lastFrame = performance.now();

function playEvents(events) {
  for (const name of events) {
    if (typeof audio[name] === 'function') audio[name]();
  }
}

function beginLevel(index) {
  audio.ensure();
  startLevel(run, index, performance.now());
}

function confirm() {
  audio.ensure();
  if (run.phase === PHASE.TITLE) beginLevel(0);
  else if (run.phase === PHASE.CLEARED) beginLevel(run.levelIndex + 1);
  else if (run.phase === PHASE.WON || run.phase === PHASE.LOST) {
    Object.assign(run, newRun(seed + Math.floor(Math.random() * 100000)));
    beginLevel(0);
  } else if (run.phase === PHASE.PAUSED) run.phase = PHASE.PLAYING;
}

function restart() {
  if (run.phase === PHASE.TITLE) { confirm(); return; }
  const keepScore = run.phase === PHASE.WON || run.phase === PHASE.LOST ? 0 : run.score;
  const index = run.phase === PHASE.WON || run.phase === PHASE.LOST ? 0 : run.levelIndex;
  if (keepScore === 0) { run.score = 0; run.lives = 3; run.totalSteps = 0; run.totalGems = 0; }
  beginLevel(index);
}

const input = new Input(canvas, {
  onDirection(dir) {
    if (run.phase !== PHASE.PLAYING) return;
    const dashing = input.dashHeld && performance.now() >= run.level.dashReadyAt;
    playEvents(tryMove(run, dir, performance.now(), dashing));
  },
  onBreadcrumb() { playEvents(dropBreadcrumb(run, performance.now())); },
  onBreakWall() { playEvents(breakWall(run, performance.now())); },
  onRestart() { restart(); },
  onPause() {
    if (run.phase === PHASE.PLAYING) run.phase = PHASE.PAUSED;
    else if (run.phase === PHASE.PAUSED) run.phase = PHASE.PLAYING;
  },
  onMute() {
    const muted = audio.toggleMute();
    if (run.level) say(run, muted ? 'Sound off (M to unmute)' : 'Sound on', performance.now(), 1600);
  },
  onConfirm() { confirm(); },
  onCanvasClick(x, y) {
    audio.ensure();
    if (run.phase !== PHASE.PLAYING) { confirm(); return; }
    const cell = cellAtPoint(run.level, x, y);
    if (!cell) return;
    const p = run.level.player;
    const dx = cell.x - p.x;
    const dy = cell.y - p.y;
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      const dir = dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0;
      playEvents(tryMove(run, dir, performance.now(), false));
    } else if (dx === 0 && dy === 0) {
      playEvents(dropBreadcrumb(run, performance.now()));
    }
  },
});

// Walk the explorer along the true solution path so a staged scene has the
// explored map, trail, steps and pickups a real run would have earned.
function stageWalk(fraction, gemsTaken, keysTaken, elapsed, steps) {
  const level = run.level;
  const path = findPath(level.maze, level.start.x, level.start.y, level.exit.x, level.exit.y);
  const upto = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < upto; i++) {
    revealAround(level, path[i].x, path[i].y, 2.4);
    level.trail.push({ x: path[i].x, y: path[i].y });
  }
  const here = path[upto - 1];
  level.player.x = here.x; level.player.y = here.y;
  level.player.px = here.x; level.player.py = here.y;
  level.player.facing = 1;
  level.steps = steps;
  level.elapsed = elapsed;
  level.gems.slice(0, gemsTaken).forEach((g) => { g.taken = true; });
  level.gemsFound = gemsTaken;
  level.keys.slice(0, keysTaken).forEach((k) => { k.taken = true; });
  level.keysFound = keysTaken;
  run.score = gemsTaken * 50 + keysTaken * 150 + 200;
  run.totalSteps = steps;
  run.totalGems = gemsTaken;
}

function stageShot(scene) {
  const now = performance.now();
  if (scene === 'cover') {
    startLevel(run, 0, now);
    stageWalk(0.62, 4, 1, 47, 58);
    say(run, 'Portal OPEN — follow the compass to EXIT!', now, 60000);
  } else if (scene === 'explore') {
    startLevel(run, 1, now);
    stageWalk(0.45, 5, 0, 63, 74);
    const level = run.level;
    level.breadcrumbs.add(level.player.y * level.cfg.cols + level.player.x);
    level.crumbs -= 1;
    say(run, 'Map filling in — brass key still hidden in a dead end.', now, 60000);
  } else if (scene === 'danger') {
    startLevel(run, 3, now);
    stageWalk(0.55, 8, 1, 118, 132);
    const level = run.level;
    const path = findPath(level.maze, level.player.x, level.player.y, level.exit.x, level.exit.y);
    level.wardens.forEach((warden, i) => {
      const spot = path[Math.min(path.length - 1, 2 + i * 3)] || level.exit;
      warden.x = spot.x; warden.y = spot.y; warden.px = spot.x; warden.py = spot.y;
      warden.alert = i === 0;
      warden.wait = 9999;
      revealAround(level, spot.x, spot.y, 2.2);
    });
    run.lives = 2;
    say(run, 'Warden hunting! Dash (Shift) or break a wall (X).', now, 60000);
  } else if (scene === 'win') {
    startLevel(run, 2, now);
    stageWalk(0.98, 9, 2, 96, 121);
    run.phase = PHASE.CLEARED;
    run.score += 925;
  } else {
    startLevel(run, 0, now);
    run.phase = PHASE.TITLE;
  }
}

if (params.get('shot')) stageShot(params.get('shot'));
else { startLevel(run, 0, performance.now()); run.phase = PHASE.TITLE; }

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (run.phase === PHASE.PLAYING && !run.level.player.moving) {
    const dir = input.currentDirection();
    if (dir !== null) {
      const dashing = input.dashHeld && now >= run.level.dashReadyAt;
      playEvents(tryMove(run, dir, now, dashing));
    }
  }
  playEvents(tick(run, dt, now));
  drawGame(ctx, run, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for local play-testing and screenshot staging checks.
window.__lantern = { run, confirm, restart, stageShot };
