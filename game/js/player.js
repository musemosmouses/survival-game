// EMBERFALL — player: movement, hunger/health, eating, attacking.
// The survivor is one person against the island: WASD to move, mouse to aim,
// Space or click to swing, Q to eat what is selected in the hotbar.
'use strict';

const PLAYER_SPEED = 175;
const PLAYER_RADIUS = 14;
const HUNGER_DRAIN_PER_SEC = 0.34;
const STARVE_DAMAGE_PER_SEC = 2.2;
const FED_REGEN_PER_SEC = 1.8; // a full belly mends wounds a little faster
const WOLF_BITE_DAMAGE = 12;
const SPEAR_DAMAGE = 16;
const HAND_DAMAGE = 6;
const SWING_TIME = 0.28;
const SWING_REACH = 62;

function createPlayer(world) {
  return {
    x: world.spawnTx * TILE + TILE / 2,
    y: world.spawnTy * TILE + TILE / 2,
    r: PLAYER_RADIUS,
    hp: 100,
    maxHp: 100,
    hunger: 100,
    hungerMax: 100,
    angle: -Math.PI / 2,
    faceX: 0,
    faceY: -1,
    speed: PLAYER_SPEED,
    swing: 0,
    swingT: 0,
    attackCd: 0,
    hurtT: 0,
    walkPhase: 0,
    moving: false,
    dead: false,
    inv: { wood: 0, stone: 0, berry: 0, rawMeat: 0, cookedMeat: 0, spear: 0, torch: 0 },
    hotbar: ['spear', 'torch', 'berry', 'cookedMeat'],
    selected: 0,
    kills: 0,
  };
}

// Hotbar slot the player currently holds: a spear, a torch, or food.
function heldItem(player) {
  return player.hotbar[player.selected];
}

function hasSpear(player) {
  return player.inv.spear > 0;
}

// Eat the selected food slot. Berries are quick but weak; cooked meat is the
// real meal; raw meat fills a little and costs health — cooking matters.
function eatSelected(player, game) {
  const item = heldItem(player);
  if (item === 'berry' && player.inv.berry > 0) {
    player.inv.berry--;
    player.hunger = Math.min(player.hungerMax, player.hunger + 18);
    player.hp = Math.min(player.maxHp, player.hp + 4);
    toast(game, 'Ate a berry  (+18 hunger)');
    AudioSys.eat();
    return true;
  }
  if (item === 'cookedMeat' && player.inv.cookedMeat > 0) {
    player.inv.cookedMeat--;
    player.hunger = Math.min(player.hungerMax, player.hunger + 45);
    player.hp = Math.min(player.maxHp, player.hp + 15);
    toast(game, 'Ate cooked meat  (+45 hunger, +15 health)');
    AudioSys.eat();
    return true;
  }
  if (item === 'spear' || item === 'torch') {
    toast(game, 'Nothing to eat in this slot — pick a food slot (3 or 4)');
    return false;
  }
  toast(game, 'No food in this slot — gather berries or cook meat');
  return false;
}

// Raw meat straight off a wolf: edible in a pinch, but it bites back.
function eatRawMeat(player, game) {
  if (player.inv.rawMeat <= 0) return false;
  player.inv.rawMeat--;
  player.hunger = Math.min(player.hungerMax, player.hunger + 8);
  player.hp = Math.max(1, player.hp - 2);
  toast(game, 'Ate raw meat  (+8 hunger, -2 health — cook it next time)');
  AudioSys.eat();
  return true;
}

function hurtPlayer(player, damage, game) {
  if (player.dead || player.hurtT > 0.15) return;
  player.hp -= damage;
  player.hurtT = 0.5;
  AudioSys.hurt();
  if (player.hp <= 0) {
    player.hp = 0;
    player.dead = true;
    game.over = true;
    AudioSys.gameOver();
  }
}

function updatePlayer(player, keys, mouse, world, game, dt) {
  if (player.dead) return;
  player.attackCd = Math.max(0, player.attackCd - dt);
  player.hurtT = Math.max(0, player.hurtT - dt);
  if (player.swing > 0) {
    player.swingT += dt;
    if (player.swingT >= SWING_TIME) player.swing = 0;
  }

  // Aim follows the mouse; the body follows WASD.
  const dx = mouse.worldX - player.x;
  const dy = mouse.worldY - player.y;
  if (Math.hypot(dx, dy) > 4) {
    player.angle = Math.atan2(dy, dx);
    player.faceX = Math.cos(player.angle);
    player.faceY = Math.sin(player.angle);
  }

  let mx = 0;
  let my = 0;
  if (keys['KeyW'] || keys['ArrowUp']) my -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) my += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
  player.moving = mx !== 0 || my !== 0;
  if (player.moving) {
    const len = Math.hypot(mx, my);
    mx /= len; my /= len;
    player.walkPhase += dt * 10;
    const step = player.speed * dt;
    const nx = player.x + mx * step;
    const ny = player.y + my * step;
    if (walkableAt(world, nx, player.y)) player.x = nx;
    if (walkableAt(world, player.x, ny)) player.y = ny;
    player.x = Math.max(20, Math.min(WORLD_W * TILE - 20, player.x));
    player.y = Math.max(20, Math.min(WORLD_H * TILE - 20, player.y));
  }

  // Hunger is the clock that never stops: it drains all day, and an empty
  // belly starts eating health. A full belly slowly mends wounds.
  player.hunger = Math.max(0, player.hunger - HUNGER_DRAIN_PER_SEC * dt);
  if (player.hunger <= 0) {
    player.hp -= STARVE_DAMAGE_PER_SEC * dt;
    if (player.hp <= 0) {
      player.hp = 0;
      player.dead = true;
      game.over = true;
      AudioSys.gameOver();
    }
  } else if (player.hunger > 60 && player.hp < player.maxHp) {
    player.hp = Math.min(player.maxHp, player.hp + FED_REGEN_PER_SEC * dt);
  }
}

// A swing hits every wolf inside the arc in front of the player.
function playerAttack(player, game) {
  if (player.dead || player.attackCd > 0 || player.swing > 0) return;
  player.swing = 1;
  player.swingT = 0;
  player.attackCd = 0.38;
  const damage = hasSpear(player) ? SPEAR_DAMAGE : HAND_DAMAGE;
  AudioSys.swing();
  const reach = SWING_REACH + (hasSpear(player) ? 18 : 0);
  for (const wolf of game.wolves) {
    if (wolf.hp <= 0) continue;
    const d = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (d > reach + wolf.r) continue;
    const ang = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    let diff = Math.abs(ang - player.angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.1) continue;
    wolf.hp -= damage;
    wolf.flashT = 0.18;
    wolf.x += Math.cos(ang) * 14;
    wolf.y += Math.sin(ang) * 14;
    if (wolf.hp <= 0) {
      player.kills++;
      player.inv.rawMeat += 2;
      toast(game, 'Wolf down!  +2 raw meat (cook it at a campfire)');
      AudioSys.wolfDie();
    }
  }
}

function drawPlayer(ctx, player, cam, flicker) {
  const px = player.x - cam.x;
  const py = player.y - cam.y;
  const bob = player.moving ? Math.sin(player.walkPhase) * 2 : 0;

  ctx.save();
  ctx.translate(px, py);
  // Soft shadow so the survivor reads against any ground.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 12, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(player.angle + Math.PI / 2);

  // Body: ember-orange coat, the one warm colour on the island.
  ctx.fillStyle = player.hurtT > 0 ? '#ff5a4e' : '#e8641f';
  ctx.beginPath(); ctx.arc(0, bob * 0.3, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5b3a1e';
  ctx.beginPath(); ctx.arc(0, -3 + bob * 0.3, 8, 0, Math.PI * 2); ctx.fill();
  // Hood point and face.
  ctx.fillStyle = '#e8641f';
  ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(0, -17); ctx.lineTo(7, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(0, -4, 5, 0, Math.PI * 2); ctx.fill();

  // Held item: spear points forward, torch glows.
  const held = heldItem(player);
  if (held === 'spear' && hasSpear(player)) {
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(10, -34); ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.moveTo(10, -44); ctx.lineTo(6, -32); ctx.lineTo(14, -32); ctx.closePath(); ctx.fill();
  } else if (held === 'torch' && player.inv.torch > 0) {
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-11, 2); ctx.lineTo(-11, -16); ctx.stroke();
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath(); ctx.arc(-11, -20, 5 + Math.sin(flicker * 6) * 1.2, 0, Math.PI * 2); ctx.fill();
  }

  // Swing arc while attacking.
  if (player.swing > 0) {
    const prog = player.swingT / SWING_TIME;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 40, -1.2 + prog * 2.4, -0.4 + prog * 2.4);
    ctx.stroke();
  }
  ctx.restore();

  // Name tag + tiny health pip above the survivor, readable at a glance.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(px - 26, py - 40, 52, 13);
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBER', px, py - 30);
}
