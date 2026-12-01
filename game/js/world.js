// EMBERFALL — world generation: a seeded tile island with a river, forest,
// rocks and berry bushes. Every placement comes from one mulberry32 stream,
// so the same ?seed= rebuilds the same island byte for byte.
'use strict';

const TILE = 40;
const WORLD_W = 48;
const WORLD_H = 30;
const TILE_GRASS = 0;
const TILE_FOREST = 1;
const TILE_WATER = 2;
const TILE_SAND = 3;

// Small deterministic PRNG: no Math.random anywhere in world gen.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampInt(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

// Build the island: grass base, a winding river north to south, forest
// patches, sand banks along the water, then resource objects on land.
function generateWorld(seed) {
  const rand = mulberry32(seed);
  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  const trees = [];
  const rocks = [];
  const bushes = [];
  const stumps = [];

  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      tiles[y * WORLD_W + x] = TILE_GRASS;
    }
  }

  // River: a meandering vertical band with sandy banks.
  let riverX = 10 + Math.floor(rand() * 6);
  for (let y = 0; y < WORLD_H; y++) {
    riverX += Math.floor(rand() * 3) - 1;
    riverX = clampInt(riverX, 4, WORLD_W - 5);
    for (let dx = -1; dx <= 1; dx++) {
      tiles[y * WORLD_W + riverX + dx] = TILE_WATER;
    }
    tiles[y * WORLD_W + riverX - 2] = TILE_SAND;
    tiles[y * WORLD_W + riverX + 2] = TILE_SAND;
  }

  // Forest patches: clusters of dark floor tiles where trees grow.
  for (let p = 0; p < 7; p++) {
    const cx = 3 + Math.floor(rand() * (WORLD_W - 6));
    const cy = 3 + Math.floor(rand() * (WORLD_H - 6));
    const radius = 3 + Math.floor(rand() * 3);
    for (let y = cy - radius; y <= cy + radius; y++) {
      for (let x = cx - radius; x <= cx + radius; x++) {
        if (x < 1 || y < 1 || x >= WORLD_W - 1 || y >= WORLD_H - 1) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (d <= radius && tiles[y * WORLD_W + x] === TILE_GRASS && rand() < 0.85) {
          tiles[y * WORLD_W + x] = TILE_FOREST;
        }
      }
    }
  }

  // Resource objects, only on walkable land, kept clear of the spawn clearing.
  const spawnTx = Math.floor(WORLD_W / 2);
  const spawnTy = Math.floor(WORLD_H / 2);
  function clearOfSpawn(tx, ty) {
    return Math.hypot(tx - spawnTx, ty - spawnTy) > 4;
  }
  function landTile(tx, ty) {
    if (tx < 1 || ty < 1 || tx >= WORLD_W - 1 || ty >= WORLD_H - 1) return false;
    const t = tiles[ty * WORLD_W + tx];
    return t === TILE_GRASS || t === TILE_FOREST;
  }
  function place(kind, count, minGap) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 4000) {
      guard++;
      const tx = 1 + Math.floor(rand() * (WORLD_W - 2));
      const ty = 1 + Math.floor(rand() * (WORLD_H - 2));
      if (!landTile(tx, ty) || !clearOfSpawn(tx, ty)) continue;
      const list = kind === 'tree' ? trees : (kind === 'rock' ? rocks : bushes);
      let tooClose = false;
      for (const o of list) {
        if (Math.hypot(o.tx - tx, o.ty - ty) < minGap) { tooClose = true; break; }
      }
      if (tooClose) continue;
      if (kind === 'tree') trees.push({ tx, ty, hp: 3, sway: rand() * Math.PI * 2 });
      else if (kind === 'rock') rocks.push({ tx, ty, hp: 3 });
      else bushes.push({ tx, ty, hp: 2 });
      placed++;
    }
  }
  place('tree', 48, 2);
  place('rock', 20, 2);
  place('bush', 18, 2);

  return { seed, tiles, trees, rocks, bushes, stumps, spawnTx, spawnTy };
}

function tileAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return TILE_WATER;
  return world.tiles[ty * WORLD_W + tx];
}

// Pixel-space walkability: water blocks, tree trunks and boulders block,
// berry bushes and stumps do not.
function walkableAt(world, px, py) {
  const tx = Math.floor(px / TILE);
  const ty = Math.floor(py / TILE);
  if (tileAt(world, tx, ty) === TILE_WATER) return false;
  for (const t of world.trees) {
    const cx = t.tx * TILE + TILE / 2;
    const cy = t.ty * TILE + TILE / 2;
    if (Math.hypot(px - cx, py - cy) < 22) return false;
  }
  for (const r of world.rocks) {
    const cx = r.tx * TILE + TILE / 2;
    const cy = r.ty * TILE + TILE / 2;
    if (Math.hypot(px - cx, py - cy) < 24) return false;
  }
  return true;
}

// ---- rendering: tiles, then resource objects, in camera space ----

function drawWorld(ctx, world, cam, daylight, flicker) {
  const x0 = Math.max(0, Math.floor(cam.x / TILE));
  const y0 = Math.max(0, Math.floor(cam.y / TILE));
  const x1 = Math.min(WORLD_W - 1, Math.ceil((cam.x + cam.w) / TILE));
  const y1 = Math.min(WORLD_H - 1, Math.ceil((cam.y + cam.h) / TILE));
  const shade = 0.55 + 0.45 * daylight;

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = world.tiles[ty * WORLD_W + tx];
      const px = tx * TILE - cam.x;
      const py = ty * TILE - cam.y;
      if (t === TILE_WATER) {
        const wob = Math.sin((tx * 1.7 + ty * 2.3 + flicker * 2) * 0.8) * 6;
        ctx.fillStyle = `rgb(${38 + wob | 0}, ${96 + wob | 0}, ${150 + wob | 0})`;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.fillRect(px + 6, py + 10 + ((tx * 7 + ty * 3) % 14), 18, 2);
      } else if (t === TILE_SAND) {
        ctx.fillStyle = `rgb(${198 * shade | 0}, ${178 * shade | 0}, ${128 * shade | 0})`;
        ctx.fillRect(px, py, TILE, TILE);
      } else if (t === TILE_FOREST) {
        ctx.fillStyle = `rgb(${52 * shade | 0}, ${92 * shade | 0}, ${48 * shade | 0})`;
        ctx.fillRect(px, py, TILE, TILE);
      } else {
        const checker = ((tx + ty) % 2 === 0) ? 0 : 6;
        ctx.fillStyle = `rgb(${(86 + checker) * shade | 0}, ${(132 + checker) * shade | 0}, ${(66 + checker) * shade | 0})`;
        ctx.fillRect(px, py, TILE, TILE);
      }
      // Speckle so flat tiles read as ground, not paint.
      if (t !== TILE_WATER) {
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fillRect(px + ((tx * 13 + ty * 7) % 28), py + ((tx * 5 + ty * 11) % 28), 3, 3);
      }
    }
  }

  for (const s of world.stumps) {
    const px = s.tx * TILE + TILE / 2 - cam.x;
    const py = s.ty * TILE + TILE / 2 - cam.y;
    ctx.fillStyle = '#7a5230';
    ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a97a4a';
    ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
  }

  for (const b of world.bushes) {
    const px = b.tx * TILE + TILE / 2 - cam.x;
    const py = b.ty * TILE + TILE / 2 - cam.y;
    ctx.fillStyle = `rgb(${34 * shade | 0}, ${110 * shade | 0}, ${44 * shade | 0})`;
    ctx.beginPath(); ctx.arc(px - 8, py + 4, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 9, py + 5, 11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px, py - 7, 12, 0, Math.PI * 2); ctx.fill();
    if (b.hp > 0) {
      ctx.fillStyle = '#e23b3b';
      ctx.beginPath(); ctx.arc(px - 6, py - 2, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + 7, py - 4, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + 1, py + 6, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  for (const r of world.rocks) {
    const px = r.tx * TILE + TILE / 2 - cam.x;
    const py = r.ty * TILE + TILE / 2 - cam.y;
    ctx.fillStyle = `rgb(${128 * shade | 0}, ${128 * shade | 0}, ${132 * shade | 0})`;
    ctx.beginPath();
    ctx.moveTo(px - 15, py + 10); ctx.lineTo(px - 10, py - 11);
    ctx.lineTo(px + 8, py - 14); ctx.lineTo(px + 16, py + 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(px - 10, py - 11); ctx.lineTo(px + 8, py - 14); ctx.lineTo(px + 2, py - 2);
    ctx.closePath(); ctx.fill();
    if (r.hp < 3) {
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px - 6, py - 8); ctx.lineTo(px + 4, py + 6); ctx.stroke();
    }
  }

  for (const t of world.trees) {
    const sway = Math.sin(flicker * 1.3 + t.sway) * 2;
    const px = t.tx * TILE + TILE / 2 - cam.x;
    const py = t.ty * TILE + TILE / 2 - cam.y;
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(px - 4, py + 2, 8, 16);
    ctx.fillStyle = `rgb(${30 * shade | 0}, ${96 * shade | 0}, ${40 * shade | 0})`;
    ctx.beginPath(); ctx.arc(px + sway, py - 8, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgb(${44 * shade | 0}, ${126 * shade | 0}, ${52 * shade | 0})`;
    ctx.beginPath(); ctx.arc(px - 8 + sway, py - 2, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 9 + sway, py - 1, 12, 0, Math.PI * 2); ctx.fill();
    if (t.hp < 3) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px - 8, py + 4); ctx.lineTo(px + 8, py - 10); ctx.stroke();
    }
  }
}
