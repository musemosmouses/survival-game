// EMBERFALL — wolves: the night threat. They stalk the dark, circle the
// campfire light, and hunt when the survivor is hungry or the night is deep.
// A wolf killed drops raw meat — the threat is also the food supply.
'use strict';

const WOLF_SPEED = 108;
const WOLF_RADIUS = 15;
const WOLF_HP = 30;
const WOLF_BITE_RANGE = 34;
const WOLF_BITE_COOLDOWN = 1.1;
const WOLF_SPAWN_INTERVAL = 13;

function createWolf(x, y) {
  return {
    x, y,
    r: WOLF_RADIUS,
    hp: WOLF_HP,
    maxHp: WOLF_HP,
    speed: WOLF_SPEED * (0.9 + Math.random() * 0.2),
    attackCd: 0,
    flashT: 0,
    howlT: 0,
    circleDir: Math.random() < 0.5 ? 1 : -1,
    state: 'stalk',
    walkPhase: Math.random() * 6,
  };
}

// Wolves spawn at night at the edge of the dark, near the player but outside
// the campfire light. When the survivor is starving, a lone wolf may come in
// daylight too — hunger smells.
function wolvesShouldSpawn(game) {
  if (game.over) return false;
  const night = game.darkness > 0.55;
  const cap = night ? 2 + Math.floor(game.day / 2) : 1;
  if (game.wolves.length >= cap) return false;
  if (night) return true;
  return game.player.hunger < 25;
}

function spawnWolfNearPlayer(game) {
  const p = game.player;
  const ang = Math.random() * Math.PI * 2;
  const dist = 420 + Math.random() * 160;
  let x = p.x + Math.cos(ang) * dist;
  let y = p.y + Math.sin(ang) * dist;
  x = Math.max(30, Math.min(WORLD_W * TILE - 30, x));
  y = Math.max(30, Math.min(WORLD_H * TILE - 30, y));
  game.wolves.push(createWolf(x, y));
  AudioSys.howl();
}

function updateWolves(game, dt) {
  game.spawnTimer -= dt;
  if (game.spawnTimer <= 0) {
    game.spawnTimer = WOLF_SPAWN_INTERVAL;
    if (wolvesShouldSpawn(game)) spawnWolfNearPlayer(game);
  }

  const p = game.player;
  for (const wolf of game.wolves) {
    if (wolf.hp <= 0) continue;
    wolf.attackCd = Math.max(0, wolf.attackCd - dt);
    wolf.flashT = Math.max(0, wolf.flashT - dt);
    wolf.walkPhase += dt * 9;

    const dx = p.x - wolf.x;
    const dy = p.y - wolf.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    // Campfire light holds them at the edge: they circle a lit fire instead
    // of charging straight through it.
    let deterred = false;
    for (const fire of game.fires) {
      if (fire.fuel <= 0) continue;
      const fd = Math.hypot(wolf.x - fire.x, wolf.y - fire.y);
      if (fd < 110) {
        deterred = true;
        const fx = (wolf.x - fire.x) / (fd || 1);
        const fy = (wolf.y - fire.y) / (fd || 1);
        wolf.x += fx * wolf.speed * 0.55 * dt;
        wolf.y += fy * wolf.speed * 0.55 * dt;
        wolf.state = 'circle';
        break;
      }
    }

    if (!deterred) {
      if (dist > WOLF_BITE_RANGE) {
        // Stalk in a slight arc so the approach reads as hunting, not sliding.
        const side = wolf.circleDir * 0.35;
        const mx = ux * Math.cos(side) - uy * Math.sin(side);
        const my = ux * Math.sin(side) + uy * Math.cos(side);
        const nx = wolf.x + mx * wolf.speed * dt;
        const ny = wolf.y + my * wolf.speed * dt;
        if (walkableAt(game.world, nx, wolf.y)) wolf.x = nx;
        if (walkableAt(game.world, wolf.x, ny)) wolf.y = ny;
        wolf.state = dist < 260 ? 'hunt' : 'stalk';
      } else if (!p.dead && wolf.attackCd <= 0) {
        wolf.attackCd = WOLF_BITE_COOLDOWN;
        hurtPlayer(p, WOLF_BITE_DAMAGE, game);
        toast(game, 'A wolf bit you!  (-12 health)');
      }
    }

    // Wolves keep a little distance from each other.
    for (const other of game.wolves) {
      if (other === wolf || other.hp <= 0) continue;
      const ox = wolf.x - other.x;
      const oy = wolf.y - other.y;
      const od = Math.hypot(ox, oy);
      if (od > 0 && od < 34) {
        wolf.x += (ox / od) * 22 * dt;
        wolf.y += (oy / od) * 22 * dt;
      }
    }
  }

  game.wolves = game.wolves.filter((w) => w.hp > 0);
}

function drawWolves(ctx, game, cam, flicker) {
  for (const wolf of game.wolves) {
    const px = wolf.x - cam.x;
    const py = wolf.y - cam.y;
    const bob = Math.sin(wolf.walkPhase) * 2;
    const ang = Math.atan2(game.player.y - wolf.y, game.player.x - wolf.x);

    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath(); ctx.ellipse(0, 10, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(ang);

    // Body, head, ears, tail — a grey wolf reads at any zoom. A pale rim
    // keeps the silhouette visible against the night dark.
    ctx.fillStyle = wolf.flashT > 0 ? '#ffffff' : '#6f6f78';
    ctx.beginPath(); ctx.ellipse(0, bob * 0.3, 17, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(220,228,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-16, bob * 0.3, 9, 5, 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(15, bob * 0.3, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(11, -7); ctx.lineTo(13, -15); ctx.lineTo(17, -7); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(15, 7); ctx.lineTo(19, 14); ctx.lineTo(21, 6); ctx.closePath(); ctx.fill();
    // Snout and glowing eyes — the threat is visible even in the dark.
    ctx.fillStyle = '#54545c';
    ctx.beginPath(); ctx.moveTo(22, -3); ctx.lineTo(30, 0); ctx.lineTo(22, 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = wolf.state === 'hunt' ? '#ff3b30' : '#ffd23e';
    ctx.beginPath(); ctx.arc(17, -4, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(17, 4, 2.8, 0, Math.PI * 2); ctx.fill();
    // Eye glow: a soft halo so the eyes burn through darkness and fog.
    ctx.fillStyle = wolf.state === 'hunt' ? 'rgba(255,59,48,0.25)' : 'rgba(255,210,62,0.25)';
    ctx.beginPath(); ctx.arc(17, -4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(17, 4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Health bar while wounded.
    if (wolf.hp < wolf.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(px - 16, py - 26, 32, 5);
      ctx.fillStyle = '#e23b3b';
      ctx.fillRect(px - 15, py - 25, 30 * (wolf.hp / wolf.maxHp), 3);
    }
  }
}
