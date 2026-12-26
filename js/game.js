// ---------- Laufendes Spiel ----------
let game = null;                 // der geladene Spielstand, null = Hauptmenü
let currentSlot = null;
let unsaved = false;             // gibt es Änderungen, die noch nicht gespeichert sind?
let islandAt = new Map();        // Tile -> Insel, zum schnellen Nachschlagen
let routeLines = [];             // [{ sea, route, points: [[x, y], ...] }] zum Zeichnen
let autopilot = [];              // Tiles, die das Schiff von selbst abfährt
let dockedUntil = 0;              // bis dahin steht das Schiff nach dem Anlegen still
const anim = { fromX: 0, fromY: 0, movedAt: -1e9, flip: false };   // nur Darstellung, wird nicht gespeichert
const camera = { x: 0, y: 0, shipX: 0, shipY: 0 };

function startGame(slot, saved, isNew = false) {
  game = saved;
  currentSlot = slot;
  islandAt = new Map(game.islands.flatMap(i => islandTiles(i).map(([x, y]) => [key(x, y), i])));
  routeLines = buildRouteLines();
  autopilot = [];
  dockedUntil = 0;
  anim.fromX = game.ship.x; anim.fromY = game.ship.y; anim.movedAt = -1e9;
  releaseKeys();
  drawMiniBase();
  updateHud();
  updateCourse();
  $('menu').hidden = true;
  document.activeElement.blur();
  const here = islandAt.get(key(game.ship.x, game.ship.y));
  if (here) showIsland(here);
  const captain = game.crew.members[0].name;
  showToast(isNew ? `Logged in! Safe travels, ${captain}!` : `Logged in! Welcome back, ${captain}!`);
  unsaved = true;
  saveNow();
  if (tileAt(game.ship) === PASS) driftToGrandLine(game.ship.x, game.ship.y);   // mitten in der Strömung gespeichert
  askForRoute();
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

// ---------- Tastatur ----------
const DIRS = {
  KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0],
  ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0],
};
const held = [];       // gedrückte Tasten, die zuletzt gedrückte zählt
let queued = null;     // kurzer Tastendruck, der noch ausgeführt werden muss
function releaseKeys() { held.length = 0; queued = null; }
addEventListener('keydown', e => {
  if (!game || $('dialog').open || !DIRS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (e.repeat) return;
  if (!held.includes(e.code)) held.push(e.code);
  queued = e.code;
});
addEventListener('keyup', e => {
  const i = held.indexOf(e.code);
  if (i >= 0) held.splice(i, 1);
});
addEventListener('blur', releaseKeys);

// ---------- Segeln ----------
const tileAt = ({ x, y }) => world[key(x, y)];

function tryMove([dx, dy], now) {
  const ship = game.ship, from = tileAt(ship);
  const x = ship.x + dx, y = ship.y + dy;
  if (dx) anim.flip = dx < 0;
  if (from === TUNNEL) {         // unter der Red Line geht es nur vorwärts
    if (dx !== 1) return showMessage('There is no turning back. The only way is forward.');
    return moveTo(x, y, now);
  }
  if (!inMap(x, y)) return showMessage(dx ? 'The Red Line lies beyond the horizon. You cannot go further.' : 'This is the edge of the map.');
  switch (world[key(x, y)]) {
    case RED: return showMessage('The Red Line blocks your way.');
    case CALM_BELT: return showMessage('Calm Belt: no wind, no way through.');
    case PASS:
      return from === OCEAN ? askForGrandLine(x, y) : showMessage('The current is too strong. Reverse Mountain only runs one way.');
    case TUNNEL:
      return seaAt(x) === 0 ? askForNewWorld() : showMessage('The current pushes you back. This tunnel only runs one way.');
  }
  moveTo(x, y, now);
}

function moveTo(x, y, now) {
  const ship = game.ship;
  const left = islandAt.get(key(ship.x, ship.y));
  anim.fromX = ship.x; anim.fromY = ship.y; anim.movedAt = now;
  if (x === MAP_W) { x = 0; anim.fromX = -1; }       // die Welt ist rund: rechts raus, links rein
  if (x !== anim.fromX) anim.flip = x < anim.fromX;
  ship.x = x; ship.y = y;
  unsaved = true;
  const reached = islandAt.get(key(x, y));
  if (left !== reached) {        // auf derselben großen Insel weiterfahren zählt nicht als Anlegen
    if (left && shownIsland === left) hideIsland();
    if (reached) { showIsland(reached); setLogPose(reached); dockedUntil = now + STEP_MS + ISLAND_STOP_MS; }
  }
  updateHud();
  updateCourse();
  if (!autopilot.length) askForRoute();
}

// ---------- Übergänge: Reverse Mountain und der Tunnel zur New World ----------
function askForGrandLine(x, y) {
  releaseKeys();
  ask({
    title: 'Sail to the Grand Line?',
    text: 'The current of Reverse Mountain will carry you onto the Grand Line. There is no way back to the four oceans.',
    buttons: [{ label: 'Yes, set sail', action: () => driftToGrandLine(x, y, true) }, { label: 'No, turn around' }],
  });
}

// Strömung: zur Mitte der Durchfahrt, zur Grand Line und dann immer nach rechts hinaus
function driftToGrandLine(x, y, includeFirst = false) {
  autopilot = includeFirst ? [[x, y]] : [];
  const go = (tx, ty) => {
    while (x !== tx || y !== ty) {
      x += Math.sign(tx - x); y += Math.sign(ty - y);
      autopilot.push([x, y]);
    }
  };
  if (Math.abs(y - CY) > 1) { go(CX, y); go(CX, CY); }
  else go(x, CY);
  go(DRIFT_END, CY);
}

function askForNewWorld() {
  releaseKeys();
  ask({
    title: 'Sail to the New World?',
    text: `You will dive under the Red Line to ${NAMES.deep}. From there, the only way is forward.`,
    buttons: [{ label: 'Yes, dive', action: diveToDeep }, { label: 'Not yet' }],
  });
}
function diveToDeep() {
  const deep = islandOfKind('deep');
  for (let x = game.ship.x + 1; x <= deep.x; x++) autopilot.push([x, deep.y]);
}

// ---------- Log Pose: zeigt immer zur nächsten Insel der gewählten Route ----------
// game.log = { sea, route, step }. Die Route bleibt fest, bis die Hälfte der Grand Line geschafft ist.
// Nach den Routeninseln kommen in der ersten Hälfte noch 'gate' und 'deep', in der New World 'final'.
const SEA_END = [['gate', 'deep'], ['final']];
const islandOfKind = kind => game.islands.find(i => i.kind === kind);
const routeIsland = (sea, route, step) => game.islands.find(i => i.sea === sea && i.route === route && i.step === step);
function logTarget(log = game.log) {
  if (!log) return undefined;
  if (log.step < ROUTE_LENGTH) return routeIsland(log.sea, log.route, log.step);
  const kind = SEA_END[log.sea][log.step - ROUTE_LENGTH];
  return kind && islandOfKind(kind);      // undefined nach der letzten Insel
}

// Beim Anlegen springt der Log Pose zur nächsten Insel, aber nur auf der eigenen Route und nie zurück
function setLogPose(island) {
  const log = game.log;
  if (!log) return;
  if (island.kind === 'deep') { game.log = null; drawMiniBase(); return; }
  let step = -1;
  if (island.kind) step = ROUTE_LENGTH + SEA_END[log.sea].indexOf(island.kind);
  else if (island.sea === log.sea && island.route === log.route) step = island.step;
  log.step = Math.max(log.step, step + 1);
}

// Wer eine Hälfte der Grand Line neu betritt, muss eine Route wählen
function askForRoute() {
  if (tileAt(game.ship) !== GRAND) return;
  const sea = seaAt(game.ship.x);
  if (game.log && game.log.sea === sea) return;
  releaseKeys();
  const options = ROUTE_NAMES.map((_, route) => {
    let step = 0;            // erste Insel der Route, die noch vor dem Schiff liegt
    while (step < ROUTE_LENGTH && routeIsland(sea, route, step).x < game.ship.x) step++;
    return { sea, route, step };
  });
  ask({
    title: sea === 0 ? 'Welcome to the Grand Line!' : 'Welcome to the New World!',
    text: 'Your Log Pose picks up four signals. Which route do you follow?',
    mustChoose: true,
    buttons: options.map(log => ({
      label: `${ROUTE_NAMES[log.route]}: ${logTarget(log).name}`,
      action: () => {
        game.log = log;
        const here = islandAt.get(key(game.ship.x, game.ship.y));
        if (here) setLogPose(here);
        unsaved = true;
        drawMiniBase();
        updateHud();
        updateCourse();
      },
    })),
  });
}

function buildRouteLines() {
  const lines = [];
  for (const sea of [0, 1])
    ROUTE_LANES.forEach((_, route) => {
      const points = [[sea === 0 ? DRIFT_END : SEA_START[1], CY]];
      for (let step = 0; step < ROUTE_LENGTH; step++) {
        const i = routeIsland(sea, route, step);
        points.push(islandCenter(i));
      }
      for (const kind of SEA_END[sea]) { const i = islandOfKind(kind); points.push([i.x, i.y]); }
      lines.push({ sea, route, points });
    });
  return lines;
}
const isChosen = line => !!game.log && game.log.sea === line.sea && game.log.route === line.route;
// Inseln der Routen, die man in dieser Hälfte nicht gewählt hat
const isOffRoute = i => !!game.log && i.sea === game.log.sea && i.route !== game.log.route;

// ---------- Kurs: je weiter weg von der Route, desto grauer ----------
// Abstand des Schiffs zur gewählten Route in Tiles, 0 ohne aktives Ziel
function distanceToRoute() {
  const line = routeLines.find(isChosen);
  if (!line || !logTarget()) return 0;
  const { x, y } = game.ship;
  let best = Infinity;
  for (let n = 1; n < line.points.length; n++) {
    const [ax, ay] = line.points[n - 1], [bx, by] = line.points[n];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  }
  return best;
}

function updateCourse() {
  const lost = Math.max(0, Math.min(1, (distanceToRoute() - OFF_COURSE_START) / (OFF_COURSE_FULL - OFF_COURSE_START)));
  canvas.style.filter = lost ? `grayscale(${lost})` : '';
  $('fog').style.opacity = lost;
  if (lost >= .6) showMessage(`You are far off your route. Turn back to ${logTarget().name} before you get lost at sea!`);
  else if (lost > 0) showMessage('You are drifting off your route. You might get lost at sea!');
  else showMessage('');
}

// ---------- Maus ----------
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
  if (hit.ship) showCrew(game);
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
  $('hudCrew').textContent = game.crew.name;
  $('hudCaptain').textContent = 'Captain ' + game.crew.members[0].name;
  $('hudBerry').textContent = formatBerry(game.berry);
  const target = logTarget();
  $('log').hidden = !target;
  if (target) {
    const [tx, ty] = islandCenter(target);
    $('logTarget').textContent = 'Next: ' + target.name;
    $('logArrow').style.transform = `rotate(${Math.atan2(ty - y, tx - x)}rad)`;
  }
}

// Sprites auf einem 16x16-Raster (große Inseln: 16 Pixel pro Tile)
function sprite(draw, w = 16, h = 16) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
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
// Rundliche Insel über alle Tiles der Form; benachbarte Tiles wachsen zusammen
function drawIsland(shape, [beach, grass, forest]) {
  const minX = Math.min(...shape.map(t => t[0])), minY = Math.min(...shape.map(t => t[1]));
  const centers = shape.map(([x, y]) => [(x - minX) * 16 + 7.5, (y - minY) * 16 + 7.5]);
  const lines = centers.flatMap(a => centers.filter(b => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) <= 16).map(b => [a, b]));
  const clamp = (v, a, b) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), v));
  const w = Math.max(...centers.map(c => c[0])) + 8.5, h = Math.max(...centers.map(c => c[1])) + 8.5;
  return sprite(p => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let d = Math.min(...lines.map(([a, b]) => Math.hypot(x - clamp(x, a[0], b[0]), y - clamp(y, a[1], b[1]))));
        if (shape.length === 4 && x > 7 && x < 24 && y > 7 && y < 24) d = 0;     // Mitte der 2x2-Insel füllen
        if (d < 7.6) p(beach, x, y);
        if (d < 5.4) p(grass, x, y);
        if (d < 2.6) p(forest, x, y);
      }
  }, w, h);
}
const ISLAND_COLORS = ['#efd58f', '#4fa64a', '#2f7d3a'];
const GREY_COLORS = ['#8d94a0', '#6c7482', '#565e6c'];                   // nicht gewählte Route
const finalSprite = drawIsland([[0, 0]], ['#fff0b8', '#f2b632', '#d8322a']);
// Bubblegrove: mehrere kleine Inseln mit Blasen
const gateSprite = sprite(p => {
  for (const [cx, cy, r] of [[4, 5, 3.6], [11, 4, 3.2], [8, 11, 4.4]])
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < r) p('#efd58f', x, y);
        if (d < r - 1.2) p('#4fa64a', x, y);
      }
  for (const [x, y] of [[1, 11], [14, 9], [7, 1], [2, 0], [14, 14]]) p('#f3c6ff', x, y, 2, 2);
});
// Merrow Deep: Koralleninsel in einer Luftblase
const deepSprite = sprite(p => {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d < 7.9) p('#9be7ff', x, y);
      if (d < 6.8) p('#1f5f8f', x, y);
      if (d < 5.2 && y > 7) p('#efd58f', x, y);
    }
  p('#ff7ba9', 4, 5, 2, 5); p('#ff7ba9', 3, 6, 1, 2);
  p('#c08bff', 9, 4, 2, 6); p('#c08bff', 11, 6, 1, 2);
});
const KIND_SPRITES = { gate: gateSprite, deep: deepSprite, final: finalSprite };
const islandSprites = new Map();       // jede Form und Farbe wird nur einmal gezeichnet
function islandImage(i) {
  if (i.kind) return KIND_SPRITES[i.kind];
  const grey = isOffRoute(i), id = grey + JSON.stringify(islandShape(i));
  if (!islandSprites.has(id)) islandSprites.set(id, drawIsland(islandShape(i), grey ? GREY_COLORS : ISLAND_COLORS));
  return islandSprites.get(id);
}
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
  for (const line of routeLines) strokeRoute(g, line.points, 1, 0, 0, 'rgba(255, 255, 255, .25)', 1);
  for (const i of game.islands) {
    g.fillStyle = isOffRoute(i) ? '#7d8594' : '#ffe14d';
    const { x, y, w, h } = islandBox(i);
    g.fillRect(x, y, w + 1, h + 1);
  }
}

// Zeichnet eine Route von Insel zu Insel; scale = Pixel pro Tile
function strokeRoute(g, points, scale, offsetX, offsetY, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (const [x, y] of points) g.lineTo((x + .5) * scale - offsetX, (y + .5) * scale - offsetY);
  g.stroke();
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
      if (world[k] === RED || world[k] === TUNNEL) {
        ctx.drawImage(rockSprite, px, py, TILE, TILE);
        if (world[k] === TUNNEL) {      // Wasser, das unter dem Fels durchschimmert
          ctx.fillStyle = 'rgba(8, 28, 66, .82)';
          ctx.fillRect(px, py, TILE, TILE);
        }
        continue;
      }
      ctx.fillStyle = COLORS[world[k]];
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = 'rgba(0, 20, 60, .10)';   // feines Raster
      ctx.fillRect(px, py, TILE, 1);
      ctx.fillRect(px, py, 1, TILE);
    }

  // Routen der Grand Line, die gewählte hervorgehoben, darüber die Inseln
  ctx.setLineDash([6, 10]);
  for (const line of routeLines)
    if (!isChosen(line)) strokeRoute(ctx, line.points, TILE, camX, camY, 'rgba(255, 255, 255, .22)', 2);
  for (const line of routeLines)
    if (isChosen(line)) strokeRoute(ctx, line.points, TILE, camX, camY, 'rgba(255, 225, 77, .9)', 3);
  ctx.setLineDash([]);
  for (const i of game.islands) {
    const { x, y, w, h } = islandBox(i);
    if (x + w > x0 && x <= x1 && y + h > y0 && y <= y1)
      ctx.drawImage(islandImage(i), x * TILE - camX, y * TILE - camY, w * TILE, h * TILE);
  }

  // Ziel des Log Pose: pulsierender Ring
  const target = logTarget();
  if (target) {
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const [tx, ty] = islandCenter(target), { w, h } = islandBox(target);
    const radius = TILE * (Math.hypot(w, h) * .5 + .15 + .1 * Math.sin(now / 250));
    ctx.arc((tx + .5) * TILE - camX, (ty + .5) * TILE - camY, radius, 0, Math.PI * 2);
    ctx.stroke();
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
  if (tileAt(ship) === TUNNEL) {        // Luftblase um das Schiff
    ctx.strokeStyle = '#9be7ff';
    ctx.beginPath();
    ctx.arc(px + TILE / 2, py + TILE / 2, TILE * .7, 0, Math.PI * 2);
    ctx.stroke();
  }

  miniCtx.drawImage(miniBase, 0, 0);
  const chosen = routeLines.find(isChosen);
  if (chosen) strokeRoute(miniCtx, chosen.points, 1, 0, 0, '#ffe14d', 1);
  if (target) {
    miniCtx.fillStyle = '#ff4d3d';
    miniCtx.fillRect(target.x - 1, target.y - 1, 4, 4);
  }
  miniCtx.fillStyle = '#000';
  miniCtx.fillRect(ship.x - 3, ship.y - 3, 7, 7);
  miniCtx.fillStyle = '#fff';
  miniCtx.fillRect(ship.x - 2, ship.y - 2, 5, 5);
}

function loop(now) {
  if (game) {
    if (now - anim.movedAt >= STEP_MS && now >= dockedUntil && !$('dialog').open) {
      if (autopilot.length) {
        releaseKeys();
        moveTo(...autopilot.shift(), now);
      }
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
