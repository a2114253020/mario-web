// A tiny Mario-like platformer (original assets/logic).
// No copyrighted sprites/sounds; everything is simple shapes.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const levelEl = document.getElementById('level');
const btnPause = document.getElementById('btnPause');
const btnRestart = document.getElementById('btnRestart');

const W = canvas.width;
const H = canvas.height;

const TILE = 36;
const GRAV = 2200;
const MOVE_ACC = 4200;
const MAX_VX = 420;
const JUMP_V = 760;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// --- levels (tilemaps) ---
// Legend: # solid, o coin, E enemy spawn, F flag (goal)
const LEVELS = [
  {
    name: '1',
    map: [
      '..................................',
      '..................................',
      '..................................',
      '..................................',
      '.............o....................',
      '...........#####..................',
      '.............................o....',
      '.....................###..........',
      '..........o.......................',
      '........#####..............E......',
      '..................................',
      '....E...............o.............',
      '###############..###########..####',
      '###############..###########..####',
    ],
  },
  {
    name: '2',
    map: [
      '..................................',
      '..................................',
      '.............o....................',
      '...........#####..................',
      '..................................',
      '......o......................o....',
      '....#####...........###.....#####.',
      '..............................E..F',
      '.............o....................',
      '..E........#####..................',
      '..................................',
      '..................o...............',
      '###############..###########..####',
      '###############..###########..####',
    ],
  },
];

function parseLevel(level) {
  const solids = [];
  const coins = [];
  const enemies = [];
  let flag = { x: (level.map[0].length - 2) * TILE, y: 0, w: TILE, h: TILE * 3 };

  for (let y = 0; y < level.map.length; y++) {
    const row = level.map[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      const rx = x * TILE;
      const ry = y * TILE;
      if (ch === '#') solids.push({ x: rx, y: ry, w: TILE, h: TILE });
      else if (ch === 'o') coins.push({ x: rx + TILE * 0.25, y: ry + TILE * 0.25, r: TILE * 0.22, taken: false });
      else if (ch === 'E') enemies.push(spawnEnemy(rx + TILE * 0.1, ry + TILE * 0.2));
      else if (ch === 'F') flag = { x: rx, y: ry - TILE * 2, w: TILE, h: TILE * 3 };
    }
  }
  return { solids, coins, enemies, flag, widthTiles: level.map[0].length, heightTiles: level.map.length };
}

// --- Entities ---
function spawnPlayer() {
  return {
    x: TILE * 2,
    y: TILE * 6,
    w: TILE * 0.72,
    h: TILE * 0.9,
    vx: 0,
    vy: 0,
    onGround: false,
    invulnMs: 0,
  };
}

function spawnEnemy(x, y) {
  return {
    x,
    y,
    w: TILE * 0.7,
    h: TILE * 0.7,
    vx: 120,
    vy: 0,
    alive: true,
  };
}

function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function resolveSolid(entity, solid, axis) {
  if (!aabb(entity, solid)) return;
  if (axis === 'x') {
    if (entity.vx > 0) entity.x = solid.x - entity.w;
    else if (entity.vx < 0) entity.x = solid.x + solid.w;
    entity.vx = 0;
  } else {
    if (entity.vy > 0) {
      entity.y = solid.y - entity.h;
      entity.vy = 0;
      entity.onGround = true;
    } else if (entity.vy < 0) {
      entity.y = solid.y + solid.h;
      entity.vy = 0;
    }
  }
}

// --- Game state ---
let state;

function resetGame(hard = false) {
  if (hard) {
    state = {
      levelIndex: 0,
      score: 0,
      lives: 3,
      paused: false,
      win: false,
    };
  }
  const lvl = LEVELS[state.levelIndex];
  state.levelName = lvl.name;
  state.world = parseLevel(lvl);
  state.player = spawnPlayer();
  state.cameraX = 0;
  state.win = false;

  scoreEl.textContent = String(state.score);
  livesEl.textContent = String(state.lives);
  levelEl.textContent = String(state.levelName);
  btnPause.textContent = state.paused ? '继续' : '暂停';
}

function nextLevel() {
  state.levelIndex = (state.levelIndex + 1) % LEVELS.length;
  resetGame(false);
}

resetGame(true);

// --- Input ---
const keys = new Set();
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (k === 'p') togglePause();
  if (k === 'r') resetGame(false);
  if (k === ' ') e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

btnPause.addEventListener('click', togglePause);
btnRestart.addEventListener('click', () => resetGame(false));

function togglePause() {
  state.paused = !state.paused;
  btnPause.textContent = state.paused ? '继续' : '暂停';
}

// --- Update loop ---
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;

  if (!state.paused) update(dt);
  draw();

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function update(dt) {
  const p = state.player;
  const w = state.world;

  // input
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  const jump = keys.has('arrowup') || keys.has('w') || keys.has(' ');

  let ax = 0;
  if (left) ax -= MOVE_ACC;
  if (right) ax += MOVE_ACC;

  // friction
  if (!left && !right) p.vx *= Math.pow(0.0006, dt);

  p.vx += ax * dt;
  p.vx = clamp(p.vx, -MAX_VX, MAX_VX);

  // gravity
  p.vy += GRAV * dt;
  p.onGround = false;

  // jump (only on ground)
  if (jump && p.onGround === false && p.vy === 0) {
    // no-op
  }
  if (jump && p.onGround) {
    p.vy = -JUMP_V;
  }

  // integrate X then resolve
  p.x += p.vx * dt;
  for (const s of w.solids) resolveSolid(p, s, 'x');

  // integrate Y then resolve
  p.y += p.vy * dt;
  for (const s of w.solids) resolveSolid(p, s, 'y');

  // bounds / fall death
  const worldPxW = w.widthTiles * TILE;
  if (p.y > H + TILE * 4) loseLife();

  // coins
  for (const c of w.coins) {
    if (c.taken) continue;
    const bb = { x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 };
    if (aabb(p, bb)) {
      c.taken = true;
      state.score += 10;
      scoreEl.textContent = String(state.score);
    }
  }

  // enemies
  for (const e of w.enemies) {
    if (!e.alive) continue;
    e.vy += GRAV * dt;
    e.x += e.vx * dt;
    for (const s of w.solids) resolveSolid(e, s, 'x');
    e.y += e.vy * dt;
    for (const s of w.solids) resolveSolid(e, s, 'y');

    // turn around at edges (simple)
    const ahead = { x: e.x + Math.sign(e.vx) * TILE * 0.4, y: e.y + e.h + 2, w: 2, h: 2 };
    const onSomething = w.solids.some(s => aabb(ahead, s));
    if (!onSomething) e.vx *= -1;

    // collision with player
    if (aabb(p, e)) {
      const stomping = p.vy > 120 && (p.y + p.h - 6) < (e.y + 10);
      if (stomping) {
        e.alive = false;
        p.vy = -JUMP_V * 0.7;
        state.score += 50;
        scoreEl.textContent = String(state.score);
      } else {
        if (p.invulnMs <= 0) {
          loseLife();
        }
      }
    }
  }

  // invulnerability timer
  if (p.invulnMs > 0) p.invulnMs -= dt * 1000;

  // goal flag
  if (aabb(p, w.flag)) {
    state.win = true;
    nextLevel();
  }

  // camera follow
  const target = p.x + p.w / 2 - W * 0.5;
  state.cameraX = clamp(target, 0, Math.max(0, worldPxW - W));
}

function loseLife() {
  state.lives -= 1;
  livesEl.textContent = String(state.lives);
  if (state.lives <= 0) {
    // restart from scratch
    resetGame(true);
  } else {
    state.player = spawnPlayer();
    state.player.invulnMs = 1200;
  }
}

// --- Render ---
function draw() {
  const { world: w, player: p } = state;
  const camX = state.cameraX;

  ctx.clearRect(0, 0, W, H);

  // parallax background
  ctx.fillStyle = '#0c1330';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(124,92,255,0.12)';
  for (let i = 0; i < 12; i++) {
    const x = (i * 180 - (camX * 0.15) % 180);
    ctx.fillRect(x, 40 + (i % 3) * 14, 90, 18);
  }

  // solids
  for (const s of w.solids) {
    const x = s.x - camX;
    if (x < -TILE || x > W + TILE) continue;
    ctx.fillStyle = '#2a335f';
    ctx.fillRect(x, s.y, s.w, s.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.strokeRect(x + 0.5, s.y + 0.5, s.w - 1, s.h - 1);
  }

  // coins
  for (const c of w.coins) {
    if (c.taken) continue;
    const x = c.x - camX;
    if (x < -TILE || x > W + TILE) continue;
    ctx.fillStyle = '#ffd24a';
    ctx.beginPath();
    ctx.arc(x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.stroke();
  }

  // flag
  {
    const f = w.flag;
    const x = f.x - camX;
    ctx.fillStyle = '#3ee08f';
    ctx.fillRect(x + f.w * 0.45, f.y, 6, f.h);
    ctx.fillStyle = '#ff5a36';
    ctx.fillRect(x + f.w * 0.45, f.y + 10, 26, 14);
  }

  // enemies
  for (const e of w.enemies) {
    if (!e.alive) continue;
    const x = e.x - camX;
    if (x < -TILE || x > W + TILE) continue;
    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(x, e.y, e.w, e.h);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(x + e.w * 0.2, e.y + e.h * 0.25, 6, 6);
    ctx.fillRect(x + e.w * 0.6, e.y + e.h * 0.25, 6, 6);
  }

  // player
  {
    const x = p.x - camX;
    ctx.fillStyle = (p.invulnMs > 0 && Math.floor(performance.now() / 100) % 2 === 0) ? 'rgba(124,92,255,0.35)' : '#7c5cff';
    ctx.fillRect(x, p.y, p.w, p.h);
    ctx.fillStyle = '#e8ecff';
    ctx.fillRect(x + p.w * 0.22, p.y + p.h * 0.28, 8, 8);
    ctx.fillRect(x + p.w * 0.62, p.y + p.h * 0.28, 8, 8);
  }

  // HUD line
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '14px system-ui';
  ctx.fillText('←→/AD 移动  ·  ↑/W/Space 跳跃  ·  P 暂停  ·  R 重开', 12, 22);

  if (state.paused) overlay('已暂停', '按 P 继续');
}

function overlay(title, subtitle) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#e8ecff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px system-ui';
  ctx.fillText(title, W / 2, H / 2 - 10);
  ctx.fillStyle = 'rgba(232,236,255,0.85)';
  ctx.font = '16px system-ui';
  ctx.fillText(subtitle, W / 2, H / 2 + 26);
  ctx.restore();
}
