// EMBERFALL — crafting and building: campfire, wooden wall, spear, torch,
// and cooking meat at a fire. Press B for the build menu, C to cook near a
// lit campfire, F to feed wood into a fire.
'use strict';

const CAMPFIRE_FUEL_MAX = 260; // a full fire burns ~4 minutes of game time
const CAMPFIRE_LIGHT_RADIUS = 190;
const WALL_HP = 40;

const RECIPES = [
  { id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, key: '1', blurb: 'Light + warmth. Wolves keep their distance. Cook meat nearby.' },
  { id: 'wall', name: 'Wooden Wall', cost: { wood: 4 }, key: '2', blurb: 'A plank barricade. Wolves must walk around it.' },
  { id: 'spear', name: 'Spear', cost: { wood: 2, stone: 1 }, key: '3', blurb: 'Long reach, heavy hits. Wolves die in 2 swings.' },
  { id: 'torch', name: 'Torch', cost: { wood: 2 }, key: '4', blurb: 'A small light that follows you into the dark.' },
];

function recipeById(id) {
  return RECIPES.find((r) => r.id === id);
}

function canAfford(player, cost) {
  for (const key of Object.keys(cost)) {
    if ((player.inv[key] || 0) < cost[key]) return false;
  }
  return true;
}

function payCost(player, cost) {
  for (const key of Object.keys(cost)) player.inv[key] -= cost[key];
}

function costText(cost) {
  return Object.keys(cost).map((k) => `${cost[k]} ${k}`).join(' + ');
}

// The tile one step in front of the player — where structures land.
function tileInFront(player) {
  return {
    tx: Math.floor((player.x + player.faceX * 34) / TILE),
    ty: Math.floor((player.y + player.faceY * 34) / TILE),
  };
}

function structureAt(game, tx, ty) {
  for (const f of game.fires) {
    if (Math.floor(f.x / TILE) === tx && Math.floor(f.y / TILE) === ty) return 'campfire';
  }
  for (const w of game.walls) {
    if (w.tx === tx && w.ty === ty) return 'wall';
  }
  return null;
}

function craft(game, id) {
  const player = game.player;
  const recipe = recipeById(id);
  if (!recipe) return false;
  if (!canAfford(player, recipe.cost)) {
    toast(game, `Need ${costText(recipe.cost)} to craft a ${recipe.name}`);
    AudioSys.deny();
    return false;
  }
  if (id === 'campfire' || id === 'wall') {
    const spot = tileInFront(player);
    if (tileAt(game.world, spot.tx, spot.ty) === TILE_WATER) {
      toast(game, 'Cannot build on water — pick dry ground');
      AudioSys.deny();
      return false;
    }
    if (structureAt(game, spot.tx, spot.ty)) {
      toast(game, 'Something is already built there');
      AudioSys.deny();
      return false;
    }
    if (!walkableAt(game.world, spot.tx * TILE + TILE / 2, spot.ty * TILE + TILE / 2)) {
      toast(game, 'Blocked — a tree or rock is in the way');
      AudioSys.deny();
      return false;
    }
    payCost(player, recipe.cost);
    if (id === 'campfire') {
      game.fires.push({ x: spot.tx * TILE + TILE / 2, y: spot.ty * TILE + TILE / 2, fuel: CAMPFIRE_FUEL_MAX, phase: Math.random() * 6 });
      game.built++;
      toast(game, 'Campfire lit!  Light, warmth — and a place to cook');
    } else {
      game.walls.push({ tx: spot.tx, ty: spot.ty, hp: WALL_HP });
      game.built++;
      toast(game, 'Wooden wall raised!');
    }
  } else {
    payCost(player, recipe.cost);
    player.inv[id] += 1;
    game.built++;
    toast(game, `${recipe.name} crafted!  (${recipe.blurb})`);
  }
  AudioSys.craft();
  return true;
}

function nearestFire(game, maxDist) {
  const p = game.player;
  let best = null;
  let bestDist = maxDist;
  for (const fire of game.fires) {
    if (fire.fuel <= 0) continue;
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (d < bestDist) { bestDist = d; best = fire; }
  }
  return best;
}

// Cook one raw meat into a cooked meal at a lit fire.
function cookMeat(game) {
  const player = game.player;
  if (player.inv.rawMeat <= 0) {
    toast(game, 'No raw meat — hunt a wolf first');
    return false;
  }
  if (!nearestFire(game, 120)) {
    toast(game, 'Need a lit campfire nearby to cook (craft one with B)');
    AudioSys.deny();
    return false;
  }
  player.inv.rawMeat--;
  player.inv.cookedMeat++;
  toast(game, 'Cooked meat!  (+45 hunger when eaten — press Q on slot 4)');
  AudioSys.cook();
  return true;
}

// Feed a log into the nearest fire to keep it burning through the night.
function feedFire(game) {
  const player = game.player;
  const fire = nearestFire(game, 120);
  if (!fire) {
    toast(game, 'No lit campfire nearby to feed');
    return false;
  }
  if (player.inv.wood <= 0) {
    toast(game, 'No wood — chop a tree first');
    return false;
  }
  player.inv.wood--;
  fire.fuel = Math.min(CAMPFIRE_FUEL_MAX, fire.fuel + 60);
  toast(game, 'Fed the fire  (+60s of light)');
  AudioSys.craft();
  return true;
}

function updateFires(game, dt) {
  for (const fire of game.fires) {
    if (fire.fuel > 0) {
      fire.fuel -= dt;
      fire.phase += dt;
      if (fire.fuel <= 0) {
        fire.fuel = 0;
        toast(game, 'A campfire burned out — feed it wood (F) or build a new one');
      }
    }
  }
}

function drawStructures(ctx, game, cam, daylight) {
  const shade = 0.55 + 0.45 * daylight;
  for (const w of game.walls) {
    const px = w.tx * TILE - cam.x;
    const py = w.ty * TILE - cam.y;
    ctx.fillStyle = `rgb(${139 * shade | 0}, ${94 * shade | 0}, ${52 * shade | 0})`;
    ctx.fillRect(px + 2, py + 4, TILE - 4, TILE - 8);
    ctx.fillStyle = `rgb(${105 * shade | 0}, ${70 * shade | 0}, ${38 * shade | 0})`;
    ctx.fillRect(px + 2, py + 4, TILE - 4, 5);
    ctx.fillRect(px + 2, py + TILE - 9, TILE - 4, 5);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 4, TILE - 4, TILE - 8);
    if (w.hp < WALL_HP) {
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.moveTo(px + 8, py + 10); ctx.lineTo(px + 30, py + 28); ctx.stroke();
    }
  }

  for (const fire of game.fires) {
    const px = fire.x - cam.x;
    const py = fire.y - cam.y;
    // Stone ring.
    ctx.fillStyle = '#8d8d94';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(px + Math.cos(a) * 15, py + Math.sin(a) * 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Log cross.
    ctx.strokeStyle = '#5b3a1e';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px - 10, py - 6); ctx.lineTo(px + 10, py + 6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px - 10, py + 6); ctx.lineTo(px + 10, py - 6); ctx.stroke();
    if (fire.fuel > 0) {
      // Flame: three layered tongues, flickering with the fire's own phase.
      const fl = 1 + Math.sin(fire.phase * 7) * 0.18 + Math.sin(fire.phase * 13) * 0.1;
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath(); ctx.arc(px, py - 6, 11 * fl, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb02e';
      ctx.beginPath(); ctx.arc(px, py - 4, 7 * fl, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath(); ctx.arc(px, py - 2, 4 * fl, 0, Math.PI * 2); ctx.fill();
    } else {
      // Dead fire: grey ash and a wisp.
      ctx.fillStyle = '#5a5a60';
      ctx.beginPath(); ctx.arc(px, py - 2, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('out', px, py - 16);
    }
  }
}

// Build menu overlay: every recipe, its cost, and whether it can be afforded.
function drawCraftMenu(ctx, game) {
  const W = 460;
  const H = 250;
  const x = (1280 - W) / 2;
  const y = (720 - H) / 2;
  ctx.fillStyle = 'rgba(8,10,16,0.88)';
  ctx.fillRect(x, y, W, H);
  ctx.strokeStyle = '#ffb02e';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, W, H);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BUILD & CRAFT  (B to close)', x + 18, y + 30);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#cfd6e4';
  ctx.fillText('Wood ' + game.player.inv.wood + '   Stone ' + game.player.inv.stone, x + 18, y + 52);
  RECIPES.forEach((r, i) => {
    const ry = y + 72 + i * 42;
    const afford = canAfford(game.player, r.cost);
    ctx.fillStyle = afford ? '#ffffff' : '#7a8296';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`[${r.key}] ${r.name}`, x + 18, ry);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = afford ? '#9fe870' : '#e26d5a';
    ctx.fillText(costText(r.cost), x + 190, ry);
    ctx.fillStyle = '#9aa3b5';
    ctx.fillText(r.blurb, x + 18, ry + 16);
  });
  ctx.fillStyle = '#9aa3b5';
  ctx.font = '12px sans-serif';
  ctx.fillText('C — cook meat at a fire    F — feed wood to a fire', x + 18, y + H - 14);
}
