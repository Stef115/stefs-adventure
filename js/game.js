// ---------- Laufendes Spiel ----------
let game = null;                 // der geladene Spielstand, null = Hauptmenü
let currentSlot = null;
let unsaved = false;             // gibt es Änderungen, die noch nicht gespeichert sind?
let islandAt = new Map();        // Tile -> Insel, zum schnellen Nachschlagen
const anim = { fromX: 0, fromY: 0, movedAt: -1e9, flip: false };   // nur Darstellung, wird nicht gespeichert
const camera = { x: 0, y: 0, shipX: 0, shipY: 0 };

function startGame(slot, saved, isNew = false) {
  game = saved;
  currentSlot = slot;
  islandAt = new Map(game.islands.map(i => [key(i.x, i.y), i]));
  anim.fromX = game.ship.x; anim.fromY = game.ship.y; anim.movedAt = -1e9;
  held.length = 0; queued = null;
  drawMiniBase();
  updateHud();
  $('menu').hidden = true;
  document.activeElement.blur();
  const here = islandAt.get(key(game.ship.x, game.ship.y));
  if (here) showIsland(here);
  const captain = game.crew.members[0].name;
  showToast(isNew ? `Logged in! Safe travels, ${captain}!` : `Logged in! Welcome back, ${captain}!`);
  unsaved = true;
  saveNow();
}

function leaveGame() {
  unsaved = true;
  if (!saveNow()) return;        // sonst ginge der Fortschritt verloren
  game = null;
  hideIsland(); hideCrew(); showMessage('');
  openMenu();
}
$('toMenu').onclick = leaveGame;

// ---------- Automatisch speichern: höchstens einmal pro Sekunde und beim Schließen ----------
function saveNow() {
  if (!game || !unsaved) return true;
  if (writeSlot(currentSlot, game)) { unsaved = false; return true; }
  showToast('Warning: your browser could not save the game!');
  return false;
}
setInterval(saveNow, 1000);
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

// ---------- Steuerung ----------
const DIRS = {
  KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0],
  ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0],
};
const held = [];       // gedrückte Tasten, die zuletzt gedrückte zählt
let queued = null;     // kurzer Tastendruck, der noch ausgeführt werden muss
addEventListener('keydown', e => {
  if (!game || !DIRS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (e.repeat) return;
  if (!held.includes(e.code)) held.push(e.code);
  queued = e.code;
});
addEventListener('keyup', e => {
  const i = held.indexOf(e.code);
  if (i >= 0) held.splice(i, 1);
});
addEventListener('blur', () => { held.length = 0; queued = null; });

function tryMove([dx, dy], now) {
  const ship = game.ship;
  const x = ship.x + dx, y = ship.y + dy;
  if (dx) anim.flip = dx < 0;
  if (!inMap(x, y)) return showMessage('This is the edge of the map.');
  const t = world[key(x, y)];
  if (t === RED) return showMessage('The Red Line blocks your way.');
  if (t === CALM_BELT) return showMessage('Calm Belt: no wind, no way through.');

  const left = islandAt.get(key(ship.x, ship.y)), reached = islandAt.get(key(x, y));
  anim.fromX = ship.x; anim.fromY = ship.y; anim.movedAt = now;
  ship.x = x; ship.y = y;
  unsaved = true;
  showMessage('');
  if (left && shownIsland === left) hideIsland();
  if (reached) showIsland(reached);
  updateHud();
}

// Klick auf Schiff oder Insel. Liegt das Schiff auf einer Insel, gehen beide Fenster auf.
function hitTest(e) {
  const x = e.clientX + camera.x, y = e.clientY + camera.y;
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  const sx = x - camera.shipX * TILE, sy = y - camera.shipY * TILE;
  return {
    ship: sx >= 0 && sy >= 0 && sx < TILE && sy < TILE,
    island: inMap(tx, ty) ? islandAt.get(key(tx, ty)) : undefined,
  };
}
const canvas = $('game'), ctx = canvas.getContext('2d');
canvas.addEventListener('pointerdown', e => {
  if (!game || e.button !== 0) return;
  const hit = hitTest(e);
  if (hit.ship) showCrew(game.crew);
  if (hit.island) showIsland(hit.island);
});
canvas.addEventListener('pointermove', e => {
  if (!game) return;
  const hit = hitTest(e);
  canvas.style.cursor = hit.ship || hit.island ? 'pointer' : '';
});

// ---------- Anzeige ----------
function updateHud() {
  const { x, y } = game.ship;
  $('region').textContent = regionName(x, y);
  $('pos').textContent = `X ${x}  Y ${y}`;
}

// Sprites auf einem 16x16-Raster
function sprite(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  draw((color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); });
  return c;
}
const shipSprite = sprite(p => {
  p('#4a2c17', 7, 1, 1, 10);          // Mast
  p('#d8322a', 8, 1, 4, 2);           // Flagge
  p('#fdf6e3', 3, 4, 10, 5);          // Segel
  p('#d9cba8', 3, 8, 10, 1);
  p('#8a5429', 0, 10, 2, 1);          // Rumpf
  p('#8a5429', 13, 10, 3, 1);
  p('#8a5429', 1, 11, 14, 2);
  p('#6b3e1d', 2, 13, 12, 1);
  p('#4a2c17', 3, 14, 10, 1);
});
const islandSprite = sprite(p => {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d < 7.6) p('#efd58f', x, y);
      if (d < 5.4) p('#4fa64a', x, y);
      if (d < 2.6) p('#2f7d3a', x, y);
    }
});
const rockSprite = sprite(p => {
  p(COLORS[RED], 0, 0, 16, 16);
  p('#cf6c3c', 1, 2, 6, 3); p('#cf6c3c', 9, 9, 5, 3);
  p('#8f3d22', 2, 5, 6, 1); p('#8f3d22', 10, 12, 5, 1);
  p('#9c4527', 11, 3, 3, 2); p('#9c4527', 3, 11, 3, 2);
});

function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
addEventListener('resize', resize);

// Minikarte: 1 Pixel pro Tile, pro Spielstand einmal vorgezeichnet
const mini = $('minimap'), miniCtx = mini.getContext('2d');
const miniBase = document.createElement('canvas');
mini.width = miniBase.width = MAP_W;
mini.height = miniBase.height = MAP_H;
function drawMiniBase() {
  const g = miniBase.getContext('2d');
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      g.fillStyle = COLORS[world[key(x, y)]];
      g.fillRect(x, y, 1, 1);
    }
  g.fillStyle = '#ffe14d';
  for (const i of game.islands) g.fillRect(i.x, i.y, 2, 2);
}

// Kamera folgt dem Schiff, bleibt aber innerhalb der Karte
function cameraAxis(shipPos, view, tiles) {
  const size = tiles * TILE;
  if (size <= view) return Math.round((size - view) / 2);
  return Math.round(Math.max(0, Math.min(size - view, (shipPos + .5) * TILE - view / 2)));
}

function render(now) {
  const ship = game.ship;
  const t = Math.min(1, (now - anim.movedAt) / STEP_MS);
  const sx = camera.shipX = anim.fromX + (ship.x - anim.fromX) * t;
  const sy = camera.shipY = anim.fromY + (ship.y - anim.fromY) * t;
  const camX = camera.x = cameraAxis(sx, canvas.width, MAP_W);
  const camY = camera.y = cameraAxis(sy, canvas.height, MAP_H);

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0b2239';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const x0 = Math.max(0, Math.floor(camX / TILE)), x1 = Math.min(MAP_W - 1, Math.floor((camX + canvas.width) / TILE));
  const y0 = Math.max(0, Math.floor(camY / TILE)), y1 = Math.min(MAP_H - 1, Math.floor((camY + canvas.height) / TILE));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const px = x * TILE - camX, py = y * TILE - camY, k = key(x, y);
      if (world[k] === RED) { ctx.drawImage(rockSprite, px, py, TILE, TILE); continue; }
      ctx.fillStyle = COLORS[world[k]];
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = 'rgba(0, 20, 60, .10)';   // feines Raster
      ctx.fillRect(px, py, TILE, 1);
      ctx.fillRect(px, py, 1, TILE);
      if (islandAt.has(k)) ctx.drawImage(islandSprite, px, py, TILE, TILE);
    }

  // Schiff mit markiertem Tile
  const px = Math.round(sx * TILE - camX), py = Math.round(sy * TILE - camY);
  ctx.strokeStyle = '#ffe14d';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
  ctx.save();
  ctx.translate(px + TILE / 2, py);
  if (anim.flip) ctx.scale(-1, 1);
  ctx.drawImage(shipSprite, -TILE / 2, 0, TILE, TILE);
  ctx.restore();

  miniCtx.drawImage(miniBase, 0, 0);
  miniCtx.fillStyle = '#000';
  miniCtx.fillRect(ship.x - 3, ship.y - 3, 7, 7);
  miniCtx.fillStyle = '#fff';
  miniCtx.fillRect(ship.x - 2, ship.y - 2, 5, 5);
}

function loop(now) {
  if (game) {
    if (now - anim.movedAt >= STEP_MS) {
      const code = queued || held[held.length - 1];
      queued = null;
      if (code) tryMove(DIRS[code], now);
    }
    render(now);
  }
  requestAnimationFrame(loop);
}
resize();
openMenu();
requestAnimationFrame(loop);
