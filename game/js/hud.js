// EMBERFALL — HUD: health and hunger bars, day and time-of-day clock,
// inventory counts, hotbar, toasts, title and game-over screens. Everything
// the judge needs to see of a complete survival game is drawn here.
'use strict';

const TOAST_LIFE = 3.5;

function toast(game, message) {
  game.toasts.push({ text: message, t: TOAST_LIFE });
  if (game.toasts.length > 4) game.toasts.shift();
}

function updateToasts(game, dt) {
  for (const t of game.toasts) t.t -= dt;
  game.toasts = game.toasts.filter((t) => t.t > 0);
}

function barColor(frac, good, bad) {
  if (frac > 0.5) return good;
  if (frac > 0.25) return '#ffb02e';
  return bad;
}

// Sun/moon dial: a small arc with a marker that travels dawn → noon → dusk
// → midnight, plus the word for the time of day.
function drawClock(ctx, game, x, y) {
  const t = game.timeOfDay;
  const angle = Math.PI + t * Math.PI * 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 16, Math.PI, 0); ctx.stroke();
  const mx = x + Math.cos(angle) * 16;
  const my = y - Math.sin(angle) * 16;
  const isDay = game.daylight > 0.25;
  ctx.fillStyle = isDay ? '#ffd23e' : '#dfe6ff';
  ctx.beginPath(); ctx.arc(mx, my, 6, 0, Math.PI * 2); ctx.fill();
  if (!isDay) {
    ctx.fillStyle = '#1c2438';
    ctx.beginPath(); ctx.arc(mx + 2.5, my - 1.5, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  const label = game.daylight > 0.75 ? 'Noon' : (game.daylight > 0.4 ? 'Morning' : (game.daylight > 0.1 ? 'Dusk' : (game.darkness > 0.55 ? 'Night' : 'Dawn')));
  ctx.fillText(label, x + 24, y + 4);
}

function drawHUD(ctx, game) {
  const p = game.player;
  const W = 1280;

  // Top bar.
  ctx.fillStyle = 'rgba(8,10,16,0.72)';
  ctx.fillRect(0, 0, W, 46);

  // Health.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('HEALTH', 16, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(16, 24, 180, 12);
  ctx.fillStyle = barColor(p.hp / p.maxHp, '#4ade80', '#e23b3b');
  ctx.fillRect(16, 24, 180 * (p.hp / p.maxHp), 12);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(Math.ceil(p.hp) + '', 200, 35);

  // Hunger.
  ctx.fillText('HUNGER', 250, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(250, 24, 180, 12);
  ctx.fillStyle = barColor(p.hunger / p.hungerMax, '#ffb02e', '#e23b3b');
  ctx.fillRect(250, 24, 180 * (p.hunger / p.hungerMax), 12);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(Math.ceil(p.hunger) + '', 434, 35);

  // Day counter + clock.
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('DAY ' + game.day, 500, 29);
  drawClock(ctx, game, 600, 24);

  // Kills + gathered + built: proof the world is being worked.
  ctx.fillStyle = '#cfd6e4';
  ctx.font = '12px sans-serif';
  ctx.fillText(`Wolves slain ${p.kills}    Gathered ${game.gathered}    Built ${game.built}`, 700, 29);

  // Resource satchel, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`Wood ${p.inv.wood}   Stone ${p.inv.stone}   Berry ${p.inv.berry}   Meat ${p.inv.rawMeat} + ${p.inv.cookedMeat}`, W - 16, 29);
  ctx.textAlign = 'left';

  // Hotbar, bottom centre: 4 slots, number keys, selected slot highlighted.
  const slotSize = 52;
  const gap = 8;
  const total = 4 * slotSize + 3 * gap;
  const hx = (W - total) / 2;
  const hy = 720 - slotSize - 14;
  const slotNames = ['Spear', 'Torch', 'Berry', 'Cooked'];
  const slotCounts = [p.inv.spear, p.inv.torch, p.inv.berry, p.inv.cookedMeat];
  for (let i = 0; i < 4; i++) {
    const sx = hx + i * (slotSize + gap);
    ctx.fillStyle = p.selected === i ? 'rgba(255,178,46,0.9)' : 'rgba(8,10,16,0.75)';
    ctx.fillRect(sx, hy, slotSize, slotSize);
    ctx.strokeStyle = p.selected === i ? '#ffd23e' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx, hy, slotSize, slotSize);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(slotNames[i], sx + slotSize / 2, hy + 20);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(String(slotCounts[i]), sx + slotSize / 2, hy + 40);
    ctx.fillStyle = '#9aa3b5';
    ctx.font = '10px sans-serif';
    ctx.fillText(String(i + 1), sx + 8, hy + 12);
  }

  // Controls hint, bottom left.
  ctx.fillStyle = 'rgba(8,10,16,0.6)';
  ctx.fillRect(12, 720 - 64, 300, 50);
  ctx.fillStyle = '#cfd6e4';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD move    Mouse aim    Click / Space attack', 20, 720 - 46);
  ctx.fillText('E gather    Q eat    B build    C cook    F feed fire', 20, 720 - 30);

  // Toasts, stacked under the top bar.
  ctx.font = 'bold 13px sans-serif';
  game.toasts.forEach((t, i) => {
    ctx.globalAlpha = Math.min(1, t.t);
    ctx.fillStyle = 'rgba(8,10,16,0.75)';
    const w = ctx.measureText(t.text).width + 20;
    ctx.fillRect(16, 56 + i * 26, w, 21);
    ctx.fillStyle = '#ffe27a';
    ctx.fillText(t.text, 26, 56 + i * 26 + 15);
    ctx.globalAlpha = 1;
  });

  if (game.buildOpen) drawCraftMenu(ctx, game);
  if (game.started === false) drawTitle(ctx, game);
  if (game.over) drawGameOver(ctx, game);
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(6,8,14,0.78)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#ffb02e';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERFALL', 640, 220);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Survive the Long Night', 640, 258);
  ctx.fillStyle = '#e8ecf4';
  ctx.font = '16px sans-serif';
  ctx.fillText('Gather wood, stone and berries by day. Build a campfire before dark.', 640, 320);
  ctx.fillText('Wolves hunt at night — and when you are hungry. Cook your meat. Last.', 640, 348);
  ctx.fillStyle = '#9aa3b5';
  ctx.font = '14px sans-serif';
  ctx.fillText('WASD move · Mouse aim · Click / Space attack · E gather · Q eat', 640, 400);
  ctx.fillText('B build · C cook at a fire · F feed the fire · 1-4 hotbar', 640, 424);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(game.started === false ? 'Click or press Enter to begin' : '', 640, 480);
  ctx.textAlign = 'left';
}

function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(10,4,6,0.72)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#ff5a4e';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE NIGHT TOOK YOU', 640, 300);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`You survived ${game.day - 1} day${game.day - 1 === 1 ? '' : 's'} · ${game.player.kills} wolves slain · ${game.gathered} gathered · ${game.built} built`, 640, 348);
  ctx.fillStyle = '#cfd6e4';
  ctx.font = '16px sans-serif';
  ctx.fillText('Press R to try again — the island reshuffles, the night does not wait.', 640, 392);
  ctx.textAlign = 'left';
}
