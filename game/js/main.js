// EMBERFALL — main loop: game state, the day/night cycle, night lighting,
// camera, input, and the deterministic ?shot= presets the screenshots use.
// One full day lasts 150 seconds; night is dark, foggy, and full of wolves.
'use strict';

const CANVAS_W = 1280;
const CANVAS_H = 720;
const DAY_LENGTH_SEC = 150;
const SHOT_SEED = 7;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const lightCanvas = document.createElement('canvas');
lightCanvas.width = CANVAS_W;
lightCanvas.height = CANVAS_H;
const lightCtx = lightCanvas.getContext('2d');

const query = new URLSearchParams(window.location.search);
const shotMode = query.get('shot') || '';
const seed = Number.parseInt(query.get('seed') || String(SHOT_SEED), 10) || SHOT_SEED;

function createGame() {
  const world = generateWorld(seed);
  const game = {
    world,
    player: null,
    wolves: [],
    fires: [],
    walls: [],
    toasts: [],
    timeOfDay: 0.06, // just after dawn
    day: 1,
    daylight: 1,
    darkness: 0,
    flicker: 0,
    spawnTimer: 8,
    gathered: 0,
    built: 0,
    started: false,
    over: false,
    buildOpen: false,
    frozen: false,
    cam: { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H },
  };
  game.player = createPlayer(world);
  return game;
}

let game = createGame();

// ---- deterministic screenshot presets ----
// A shot freezes the simulation (frozen = true) after staging the scene, so
// the same URL always renders the same frame. Each shot shows a different
// proof that this is a complete survival game.
function applyShotPreset(mode) {
  const p = game.player;
  game.started = true;
  game.frozen = true;
  if (mode === 'day') {
    // COVER: bright noon, survivor chopping a tree, full HUD, a wolf far off.
    game.timeOfDay = 0.25;
    p.inv.wood = 4; p.inv.stone = 2; p.inv.berry = 3;
    p.hunger = 86; p.hp = 92;
    const tree = game.world.trees[0];
    p.x = tree.tx * TILE + TILE / 2 + 46;
    p.y = tree.ty * TILE + TILE / 2 + 10;
    p.angle = Math.atan2(tree.ty * TILE + TILE / 2 - p.y, tree.tx * TILE + TILE / 2 - p.x);
    tree.hp = 2;
    game.wolves.push(createWolf(p.x + 250, p.y - 130));
    toast(game, 'Chopping… 2 hits left (+1 wood)');
  } else if (mode === 'night') {
    // NIGHT: deep dark, campfire burning, two wolves closing in on the light.
    game.timeOfDay = 0.78;
    p.inv.wood = 6; p.inv.stone = 3; p.inv.berry = 2; p.inv.torch = 1;
    p.selected = 1;
    p.hunger = 61; p.hp = 78;
    game.fires.push({ x: p.x + 70, y: p.y + 40, fuel: 200, phase: 1.2 });
    // Wolves close enough to catch the firelight — the threat must be seen.
    game.wolves.push(createWolf(p.x + 130, p.y - 30));
    game.wolves.push(createWolf(p.x - 130, p.y + 70));
    game.wolves[0].state = 'hunt';
    game.wolves[1].state = 'hunt';
    toast(game, 'Night falls — the wolves are hunting');
  } else if (mode === 'build') {
    // BUILD: morning light, a campfire ringed by wooden walls, a full satchel.
    game.timeOfDay = 0.15;
    p.inv.wood = 12; p.inv.stone = 8; p.inv.berry = 6; p.inv.rawMeat = 2;
    p.inv.cookedMeat = 4; p.inv.spear = 1; p.inv.torch = 2;
    p.hunger = 94; p.hp = 100;
    game.fires.push({ x: p.x + 60, y: p.y + 30, fuel: 220, phase: 0.6 });
    const bx = Math.floor(p.x / TILE);
    const by = Math.floor(p.y / TILE);
    game.walls.push({ tx: bx - 2, ty: by - 1, hp: WALL_HP });
    game.walls.push({ tx: bx - 2, ty: by, hp: WALL_HP });
    game.walls.push({ tx: bx - 2, ty: by + 1, hp: WALL_HP });
    game.walls.push({ tx: bx + 2, ty: by - 1, hp: WALL_HP });
    game.built = 4;
    game.gathered = 9;
    toast(game, 'Campfire lit!  Wooden walls raised — the camp holds');
  } else if (mode === 'fight') {
    // FIGHT: afternoon, spear out, a wounded wolf at arm's length, mid-swing.
    game.timeOfDay = 0.35;
    p.inv.spear = 1; p.inv.wood = 3; p.inv.stone = 2; p.inv.berry = 4;
    p.inv.cookedMeat = 1; p.selected = 0;
    p.hunger = 72; p.hp = 84;
    p.swing = 1; p.swingT = 0.14;
    const wolf = createWolf(p.x + 58, p.y - 18);
    wolf.hp = 14;
    wolf.state = 'hunt';
    game.wolves.push(wolf);
    game.fires.push({ x: p.x - 120, y: p.y + 90, fuel: 180, phase: 2.1 });
    p.kills = 2;
    game.gathered = 7;
    toast(game, 'A wolf lunges — spear ready, strike now!');
  }
  updateDaylight();
  updateCamera();
}

// Daylight follows the sun: 0 at dawn, 1 at noon, 0 at dusk, night after.
function updateDaylight() {
  const t = game.timeOfDay;
  const sun = Math.sin(Math.PI * 2 * t);
  game.daylight = sun > 0 ? Math.pow(sun, 0.65) : 0;
  game.darkness = 1 - game.daylight * 0.85;
}

function updateCamera() {
  const p = game.player;
  const cam = game.cam;
  cam.x = Math.max(0, Math.min(WORLD_W * TILE - CANVAS_W, p.x - CANVAS_W / 2));
  cam.y = Math.max(0, Math.min(WORLD_H * TILE - CANVAS_H, p.y - CANVAS_H / 2));
}

// ---- input ----

const keys = {};
const mouse = { x: CANVAS_W / 2, y: CANVAS_H / 2, worldX: 0, worldY: 0, down: false };

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  AudioSys.ensure();
  if (!game.started && (e.code === 'Enter' || e.code === 'Space')) {
    game.started = true;
    return;
  }
  if (!game.started) return;
  if (game.over && e.code === 'KeyR') {
    game = createGame();
    game.started = true;
    if (shotMode) applyShotPreset(shotMode);
    return;
  }
  if (game.over) return;
  if (e.code === 'KeyB') { game.buildOpen = !game.buildOpen; return; }
  if (game.buildOpen) {
    if (e.code === 'Digit1') craft(game, 'campfire');
    if (e.code === 'Digit2') craft(game, 'wall');
    if (e.code === 'Digit3') craft(game, 'spear');
    if (e.code === 'Digit4') craft(game, 'torch');
    return;
  }
  if (e.code === 'KeyE') gather(game);
  if (e.code === 'KeyQ') eatSelected(game.player, game);
  if (e.code === 'KeyC') cookMeat(game);
  if (e.code === 'KeyF') feedFire(game);
  if (e.code === 'KeyM') AudioSys.enabled = !AudioSys.enabled;
  if (e.code === 'Digit1') game.player.selected = 0;
  if (e.code === 'Digit2') game.player.selected = 1;
  if (e.code === 'Digit3') game.player.selected = 2;
  if (e.code === 'Digit4') game.player.selected = 3;
  if (e.code === 'Space') { playerAttack(game.player, game); e.preventDefault(); }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - rect.left) * (CANVAS_W / rect.width);
  mouse.y = (e.clientY - rect.top) * (CANVAS_H / rect.height);
});
canvas.addEventListener('mousedown', (e) => {
  AudioSys.ensure();
  if (!game.started) { game.started = true; return; }
  if (game.over) return;
  mouse.down = true;
  playerAttack(game.player, game);
});
window.addEventListener('mouseup', () => { mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ---- lighting: darkness punched through by fire, torch and the survivor ----

function renderLighting() {
  const dark = game.darkness;
  if (dark <= 0.02) return;
  lightCtx.globalCompositeOperation = 'source-over';
  lightCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  lightCtx.fillStyle = `rgba(5,7,22,${(dark * 0.86).toFixed(3)})`;
  lightCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  lightCtx.globalCompositeOperation = 'destination-out';

  function punch(x, y, radius, strength) {
    const g = lightCtx.createRadialGradient(x, y, 8, x, y, radius);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lightCtx.fillStyle = g;
    lightCtx.beginPath(); lightCtx.arc(x, y, radius, 0, Math.PI * 2);
    lightCtx.fill();
  }

  const p = game.player;
  const torchLit = p.inv.torch > 0 && heldItem(p) === 'torch';
  punch(p.x - game.cam.x, p.y - game.cam.y, torchLit ? 210 : 120, 0.85);
  for (const fire of game.fires) {
    if (fire.fuel <= 0) continue;
    const fl = 1 + Math.sin(fire.phase * 7) * 0.08;
    punch(fire.x - game.cam.x, fire.y - game.cam.y, CAMPFIRE_LIGHT_RADIUS * fl, 0.95);
  }
  ctx.drawImage(lightCanvas, 0, 0);

  // Warm glow halo around each fire, drawn additively over the dark.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const fire of game.fires) {
    if (fire.fuel <= 0) continue;
    const fx = fire.x - game.cam.x;
    const fy = fire.y - game.cam.y;
    const g = ctx.createRadialGradient(fx, fy, 6, fx, fy, 150);
    g.addColorStop(0, 'rgba(255,150,40,0.20)');
    g.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(fx, fy, 150, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Night fog: slow grey drifts that read as cold air over the dark ground.
function renderFog() {
  if (game.darkness < 0.3) return;
  ctx.save();
  ctx.globalAlpha = (game.darkness - 0.25) * 0.2;
  ctx.fillStyle = '#aeb8d0';
  for (let i = 0; i < 4; i++) {
    const fx = ((i * 397 + game.flicker * 6) % (CANVAS_W + 420)) - 210;
    const fy = 110 + i * 150 + Math.sin(game.flicker * 0.4 + i * 2) * 14;
    ctx.beginPath(); ctx.ellipse(fx, fy, 260, 22, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---- frame ----

let lastTime = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
  lastTime = now;
  game.flicker += dt;

  if (game.started && !game.over && !game.frozen) {
    const prevT = game.timeOfDay;
    game.timeOfDay = (game.timeOfDay + dt / DAY_LENGTH_SEC) % 1;
    if (game.timeOfDay < prevT) {
      game.day++;
      AudioSys.dayChime();
      toast(game, `Day ${game.day} — you survived the night`);
    }
    updateDaylight();
    updatePlayer(game.player, keys, mouse, game.world, game, dt);
    updateWolves(game, dt);
    updateFires(game, dt);
    updateToasts(game, dt);
    updateCamera();
  }
  mouse.worldX = mouse.x + game.cam.x;
  mouse.worldY = mouse.y + game.cam.y;

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  drawWorld(ctx, game.world, game.cam, game.daylight, game.flicker);
  drawStructures(ctx, game, game.cam, game.daylight);
  drawGatherHint(ctx, game, game.cam);
  drawWolves(ctx, game, game.cam, game.flicker);
  drawPlayer(ctx, game.player, game.cam, game.flicker);
  renderFog();
  renderLighting();
  drawHUD(ctx, game);
}

if (shotMode) {
  applyShotPreset(shotMode);
  // Screenshots are exactly the 1280x720 viewport: hide the footer note so
  // no half-cut line shows at the bottom of the frame.
  const note = document.getElementById('note');
  if (note) note.style.display = 'none';
}
updateDaylight();
updateCamera();
requestAnimationFrame(frame);

// Test hook: the screenshot script reads this to confirm the game is alive.
window.EMBERFALL = {
  version: '1.0.0',
  get game() { return game; },
  get shot() { return shotMode; },
};
window.__emberfallReady = true;
