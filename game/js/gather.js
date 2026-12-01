// EMBERFALL — gathering: chop trees for wood, mine rocks for stone, pick
// berry bushes for food. Press E near a resource; each hit pays out, and a
// felled tree leaves a stump behind.
'use strict';

const GATHER_RANGE = 80;
const TREE_HITS = 3;
const ROCK_HITS = 3;
const BUSH_HITS = 2;

// The closest living resource to the player, with its kind and distance.
function nearestResource(game) {
  const p = game.player;
  let best = null;
  let bestDist = GATHER_RANGE;
  function consider(kind, list, cx, cy) {
    for (const obj of list) {
      if (obj.hp <= 0) continue;
      const d = Math.hypot(cx(obj) - p.x, cy(obj) - p.y);
      if (d < bestDist) { bestDist = d; best = { kind, obj, dist: d }; }
    }
  }
  consider('tree', game.world.trees, (o) => o.tx * TILE + TILE / 2, (o) => o.ty * TILE + TILE / 2);
  consider('rock', game.world.rocks, (o) => o.tx * TILE + TILE / 2, (o) => o.ty * TILE + TILE / 2);
  consider('bush', game.world.bushes, (o) => o.tx * TILE + TILE / 2, (o) => o.ty * TILE + TILE / 2);
  return best;
}

function gather(game) {
  const p = game.player;
  const target = nearestResource(game);
  if (!target) {
    toast(game, 'Nothing to gather here — walk up to a tree, rock or berry bush');
    return false;
  }
  const obj = target.obj;
  obj.hp -= 1;
  p.swing = 1;
  p.swingT = 0;
  p.attackCd = Math.max(p.attackCd, 0.3);

  if (target.kind === 'tree') {
    p.inv.wood += 1;
    AudioSys.chop();
    if (obj.hp <= 0) {
      p.inv.wood += 2;
      game.world.trees.splice(game.world.trees.indexOf(obj), 1);
      game.world.stumps.push({ tx: obj.tx, ty: obj.ty });
      game.gathered++;
      toast(game, 'Tree felled!  +3 wood total');
    } else {
      toast(game, `Chopping… ${obj.hp} hit${obj.hp === 1 ? '' : 's'} left (+1 wood)`);
    }
  } else if (target.kind === 'rock') {
    p.inv.stone += 1;
    AudioSys.mine();
    if (obj.hp <= 0) {
      p.inv.stone += 1;
      game.world.rocks.splice(game.world.rocks.indexOf(obj), 1);
      game.gathered++;
      toast(game, 'Rock mined!  +2 stone total');
    } else {
      toast(game, `Mining… ${obj.hp} hit${obj.hp === 1 ? '' : 's'} left (+1 stone)`);
    }
  } else {
    p.inv.berry += 2;
    AudioSys.pickup();
    if (obj.hp <= 0) {
      game.world.bushes.splice(game.world.bushes.indexOf(obj), 1);
      game.gathered++;
      toast(game, 'Bush picked clean!  +2 berries');
    } else {
      toast(game, `Picked berries (+2) — ${obj.hp} pick${obj.hp === 1 ? '' : 's'} left`);
    }
  }
  return true;
}

// Floating prompt above the nearest resource so the player always knows E
// does something here.
function drawGatherHint(ctx, game, cam) {
  const target = nearestResource(game);
  if (!target || game.buildOpen) return;
  const names = { tree: 'Chop tree', rock: 'Mine rock', bush: 'Pick berries' };
  const obj = target.obj;
  const px = obj.tx * TILE + TILE / 2 - cam.x;
  const py = obj.ty * TILE + TILE / 2 - cam.y - 34;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  const label = `E — ${names[target.kind]}`;
  ctx.font = 'bold 12px sans-serif';
  const w = ctx.measureText(label).width + 16;
  ctx.fillRect(px - w / 2, py - 11, w, 20);
  ctx.fillStyle = '#ffd23e';
  ctx.textAlign = 'center';
  ctx.fillText(label, px, py + 3);
  // Pulsing ring on the target itself.
  ctx.strokeStyle = 'rgba(255,210,62,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(obj.tx * TILE + TILE / 2 - cam.x, obj.ty * TILE + TILE / 2 - cam.y, 24 + Math.sin(game.flicker * 4) * 2, 0, Math.PI * 2);
  ctx.stroke();
}
