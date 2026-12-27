// ---------- Laufendes Spiel ----------
let game = null;                 // der geladene Spielstand, null = Hauptmenü
let currentSlot = null;
let unsaved = false;             // gibt es Änderungen, die noch nicht gespeichert sind?
let placeAt = new Map();         // Tile -> Insel oder fremdes Schiff, zum schnellen Nachschlagen
let routeLines = [];             // [{ sea, route, points: [[x, y], ...] }] zum Zeichnen
let autopilot = [];              // Tiles, die das Schiff von selbst abfährt
let dockedUntil = 0;              // bis dahin steht das Schiff nach dem Anlegen still
const anim = { fromX: 0, fromY: 0, movedAt: -1e9, flip: false, view: 'side' };   // nur Darstellung, wird nicht gespeichert
const camera = { x: 0, y: 0, shipX: 0, shipY: 0 };

function startGame(slot, saved, greeting = 'Welcome back') {
  game = saved;
  currentSlot = slot;
  placeAt = new Map(game.islands.flatMap(i => islandTiles(i).map(([x, y]) => [key(x, y), i])));
  for (const s of game.ships)
    for (const [x, y] of shipTiles(s.x, s.y, SHIPS[s.level])) placeAt.set(key(x, y), s);
  routeLines = buildRouteLines();
  autopilot = [];
  dockedUntil = 0;
  encounter = null;
  wakes = [];
  anim.view = 'side';
  islandArts.clear();
  anim.fromX = game.ship.x; anim.fromY = game.ship.y; anim.movedAt = -1e9;
  checkOceans = true;
  releaseKeys();
  closeMap();
  drawMiniBase();
  updateHud();
  updateCourse();
  $('menu').hidden = true;
  document.activeElement.blur();
  const here = placeUnderShip();
  if (here) { markVisited(here); bringArchaeologist(here); showPlace(here); }
  if (greeting) showToast(`Logged in! ${greeting}, ${game.crew.members[0].name}!`);
  emit('start');
  unsaved = true;
  saveNow();
  if (tileAt(game.ship) === PASS) driftToGrandLine(game.ship.x, game.ship.y);   // mitten in der Strömung gespeichert
  askForRoute();
}

function leaveGame() {
  unsaved = true;
  if (saveNow()) closeGame(); else askToLeave();
}
// Der Browser konnte nicht speichern: niemand soll festsitzen oder seinen Fortschritt verlieren, ohne es zu wissen
function askToLeave() {
  releaseKeys();
  ask({
    title: 'Your game is not saved',
    text: 'Your browser could not store the save, maybe because its storage is full. Export it as a file to keep it. You can import that file later.',
    mustChoose: !!game.over,
    buttons: [
      { label: 'Export the save', action: () => { exportText(JSON.stringify(game), game); askToLeave(); } },
      ...(game.over ? [{ label: 'Try again', action: leaveGame }] : [{ label: 'Keep playing' }]),
      { label: 'Leave without saving', action: closeGame },
    ],
  });
}
function closeGame() {
  game = null;
  closeMap();
  hidePlace(); hideCrew(); hideDivisions(); hideHome(); emit('close'); showMessage(''); clearToasts();
  openMenu();
}
// Dasselbe Spiel läuft jetzt in einem zweiten Fenster. Dieses hier hört auf, sonst überschreiben sich beide gegenseitig.
addEventListener('storage', e => {
  if (!game || e.key !== slotKey(currentSlot)) return;
  if ($('dialog').open) { dialogAnswered = true; $('dialog').close(); }
  $('dialogContent').replaceChildren();      // ein laufender Kampf hört damit auf, siehe view.isConnected
  closeGame();
  showToast('This save slot was changed in another window, so the game stopped here.', 8000);
});
$('toMenu').onclick = leaveGame;

// Nach dem Wechsel ins Menü geht es mit Escape direkt weiter, solange es den Spielstand noch gibt
function canResume() {
  if (game || currentSlot === null) return false;
  const { status, game: saved } = readSlot(currentSlot);
  return status === 'ok' && !saved.over;
}
function closeMenu() {
  if ($('slotScreen').hidden) return showScreen('slotScreen');      // mitten im Anlegen eines neuen Spiels: erst zurück zur Liste
  if (canResume()) startGame(currentSlot, readSlot(currentSlot).game, null);
}

// ---------- Automatisch speichern: höchstens einmal pro Sekunde und beim Schließen ----------
let saveWarnedAt = -1e9;
function saveNow() {
  if (!game || !unsaved) return true;
  if (writeSlot(currentSlot, game)) { unsaved = false; return true; }
  if (performance.now() - saveWarnedAt > 30e3) showToast('Warning: your browser could not save the game!', 6000);
  if (performance.now() - saveWarnedAt > 30e3) saveWarnedAt = performance.now();      // nicht jede Sekunde wieder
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
// Escape öffnet und schließt das Menü, im Kartenmodus geht es damit zurück zum Schiff. Bei offener Rückfrage schließt es nur diese (macht der Browser selbst).
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (mustAnswer()) e.preventDefault();       // Pflichtfenster lassen sich nicht wegdrücken
  else if (e.repeat || $('dialog').open) return;
  else if (look) closeMap();
  else if (game) leaveGame();
  else closeMenu();
});
addEventListener('keydown', e => {
  if (!game || $('dialog').open || !DIRS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (e.repeat) return;
  closeMap();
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

// Alle Tiles, die das Schiff belegt, wenn seine linke obere Ecke auf (x, y) liegt
function shipTiles(x, y, { w, h } = currentShip()) {
  const tiles = [];
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) tiles.push([x + dx, y + dy]);
  return tiles;
}
function placeUnderShip() {
  for (const [x, y] of shipTiles(game.ship.x, game.ship.y)) {
    const island = inMap(x, y) && placeAt.get(key(x, y));
    if (island) return island;
  }
}
const stepMs = () => tuned('stepMs', STEP_MS);
// Mitte des Schiffs in Tile-Koordinaten
const shipCenter = () => [game.ship.x + (currentShip().w - 1) / 2, game.ship.y + (currentShip().h - 1) / 2];

// Ansicht des Schiffs: von der Seite, von hinten (nach oben) oder von vorne (nach unten)
function turnShip(dx, dy) {
  if (dx) { anim.view = 'side'; anim.flip = dx < 0; }
  else if (dy) anim.view = dy < 0 ? 'up' : 'down';
}

function tryMove([dx, dy], now) {
  const ship = game.ship, from = tileAt(ship);
  const x = ship.x + dx, y = ship.y + dy;
  turnShip(dx, dy);
  if (from === TUNNEL) {         // unter der Red Line geht es nur vorwärts
    if (dx !== 1) return showMessage('There is no turning back. The only way is forward.');
    return moveTo(x, y, now);
  }
  const tiles = shipTiles(x, y);
  if (!tiles.every(([a, b]) => inMap(a, b)))
    return showMessage(dx ? 'The Red Line lies beyond the horizon. You cannot go further.' : 'This is the edge of the map.');
  const hits = type => tiles.some(([a, b]) => world[key(a, b)] === type);
  const passage = hits(PASS) || hits(TUNNEL);
  if (hits(RED)) return showMessage(passage ? 'Your ship does not fit. Line up with the passage.' : 'The Red Line blocks your way.');
  if (hits(CALM_BELT)) return showMessage('Calm Belt: no wind, no way through.');
  if (hits(PASS))
    return from === OCEAN ? askForGrandLine(x, y) : showMessage('The current is too strong. Reverse Mountain only runs one way.');
  if (hits(TUNNEL))
    return seaAt(x) === 0 ? askForNewWorld() : showMessage('The current pushes you back. This tunnel only runs one way.');
  moveTo(x, y, now);
}

// Besuchte Inseln bekommen eine Flagge, eingenommene erst nach der Befreiung
function markVisited(place) {
  if (!place || place.crew || place.enemy || (place.visited && !place.newPeople)) return;
  delete place.newPeople;        // jetzt hat man die Neuen gesehen
  place.visited = true;
  settleIsland(place);
  unsaved = true;
  checkOceans = true;
  drawMiniBase();
}

function moveTo(x, y, now) {
  const ship = game.ship;
  const left = placeUnderShip();
  anim.fromX = ship.x; anim.fromY = ship.y; anim.movedAt = now;
  if (x === MAP_W) { x = 0; anim.fromX = -1; }       // die Welt ist rund: rechts raus, links rein
  turnShip(x - anim.fromX, y - anim.fromY);
  addWake(anim.fromX, anim.fromY, x - anim.fromX, y - anim.fromY, now);
  ship.x = x; ship.y = y;
  unsaved = true;
  playWater();
  const reached = placeUnderShip();
  if (left !== reached && left?.emperorDue !== undefined) { crownEmperor(left); emit('crown', left); drawMiniBase(); }
  if (left !== reached) {        // auf derselben großen Insel weiterfahren zählt nicht als Anlegen
    if (left && shownPlace === left) hidePlace();
    if (reached) { if (!canBattle(reached)) playSound(piratesAt(reached) ? 'danger' : 'land'); markVisited(reached); bringArchaeologist(reached); checkOceans = true; showPlace(reached); setLogPose(reached); dockedUntil = now + STEP_MS + ISLAND_STOP_MS; }
  }
  if (shownPlace && !inMySea(shownPlace)) hidePlace();
  if (reached && reached !== left && !reached.crew) emit('dock', reached);
  updateHud();
  updateCourse();
  if (!autopilot.length) askForRoute();
  if (reached !== left && canBattle(reached) && !$('dialog').open) { playSound('encounter'); askForBattle(reached); }
  else if (!reached && !$('dialog').open) huntPlayer(now);
  if (!autopilot.length && !$('dialog').open && !inEncounter()) emit('step', now, reached);
}

// ---------- Übergänge: Reverse Mountain und der Tunnel zur New World ----------
function askForGrandLine(x, y) {
  releaseKeys();
  ask({
    title: 'Sail to the Grand Line?',
    text: 'The current of Reverse Mountain will carry you onto the Grand Line. There is no way back to the four oceans, and out there the game is over if you lose a battle against pirates or marines.\nYour crew has ' + crewAtk().toLocaleString('en-US') + ' ATK. Train before you go!' + territoryWarning(),
    content: tuned('leaveView', null),
    buttons: [{ label: 'Yes, set sail', action: () => { abandonTerritories(); driftToGrandLine(x, y, true); } }, { label: 'No, turn around' }],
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
    text: `You will dive under the Red Line to ${NAMES.deep}. From there, the only way is forward.` + territoryWarning(),
    content: tuned('leaveView', null),
    buttons: [{ label: 'Yes, dive', action: () => { abandonTerritories(); diveToDeep(); } }, { label: 'Not yet' }],
  });
}
function diveToDeep() {
  const deep = islandOfKind('deep');
  let { x, y } = game.ship;
  while (y !== deep.y) autopilot.push([x, y += Math.sign(deep.y - y)]);      // erst vor den Tunnel ausrichten
  while (x < deep.x) autopilot.push([++x, y]);

}

// ---------- Log Pose: zeigt immer zur nächsten Insel der gewählten Route ----------
// game.log = { sea, route, step }, nur auf der ersten Hälfte der Grand Line. Die Route bleibt dort fest.
// Nach den Routeninseln kommen noch 'gate' und 'deep'. In der New World segelt man frei.
const ROUTE_END = ['gate', 'deep'];
const islandOfKind = kind => game.islands.find(i => i.kind === kind);
const routeIsland = (sea, route, step) => game.islands.find(i => i.sea === sea && i.route === route && i.step === step);
function logTarget(log = game.log) {
  // Sind alle roten Poneglyphs gelesen, zeigt er in der New World zum Schatz
  if (!log) return tileAt(game.ship) === GRAND && seaAt(game.ship.x) === 1 && treasureIsReady() ? islandOfKind('final') : undefined;
  if (log.step < ROUTE_LENGTH) return routeIsland(log.sea, log.route, log.step);
  const kind = ROUTE_END[log.step - ROUTE_LENGTH];
  return kind && islandOfKind(kind);      // undefined nach der letzten Insel
}

// Beim Anlegen springt der Log Pose zur nächsten Insel, aber nur auf der eigenen Route und nie zurück
function setLogPose(island) {
  const log = game.log;
  if (!log) return;
  if (island.kind === 'deep') { game.log = null; drawMiniBase(); return; }
  let step = -1;
  if (island.kind) step = ROUTE_LENGTH + ROUTE_END.indexOf(island.kind);
  else if (island.sea === log.sea && island.route === log.route) step = island.step;
  log.step = Math.max(log.step, step + 1);
}

function welcomeToNewWorld() {
  if (game.newWorldSeen) return;
  game.newWorldSeen = true;
  unsaved = true;
  releaseKeys();
  ask({
    title: 'Welcome to the New World!',
    text: tuned('newWorldText', `Sail wherever you like and take the islands from the pirates and marines who hold them. They get stronger the further east you go.\nFour Emperors rule this sea, far stronger than everybody else. Each guards a red Poneglyph. If an Archaeologist in your crew reads all four, they show the way to the great treasure.`),
    buttons: [{ label: 'Set sail' }],
  });
}

// Wer die Grand Line neu betritt, muss eine Route wählen. In der New World gibt es keine.
function askForRoute() {
  if (tileAt(game.ship) !== GRAND) return;
  const sea = seaAt(game.ship.x);
  if (sea === 1) return welcomeToNewWorld();
  if (game.log && game.log.sea === sea) return;
  releaseKeys();
  const options = ROUTE_NAMES.map((_, route) => {
    let step = 0;            // erste Insel der Route, die noch vor dem Schiff liegt
    while (step < ROUTE_LENGTH && routeIsland(sea, route, step).x < game.ship.x) step++;
    return { sea, route, step };
  });
  ask({
    title: 'Welcome to the Grand Line!',
    text: 'Your Log Pose picks up four signals. Which route do you follow?',
    mustChoose: true,
    buttons: options.map(log => ({
      label: `${ROUTE_NAMES[log.route]}: ${logTarget(log).name}`,
      action: () => {
        game.log = log;
        const here = placeUnderShip();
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
  return ROUTE_LANES.map((_, route) => {
    const points = [[DRIFT_END, CY]];
    for (let step = 0; step < ROUTE_LENGTH; step++) points.push(islandCenter(routeIsland(0, route, step)));
    for (const kind of ROUTE_END) { const i = islandOfKind(kind); points.push([i.x, i.y]); }
    return { sea: 0, route, points };
  });
}
const isChosen = line => !!game.log && game.log.sea === line.sea && game.log.route === line.route;
// Inseln der Routen, die man in dieser Hälfte nicht gewählt hat
const isOffRoute = i => !!game?.log && i.sea === game.log.sea && i.route !== game.log.route;

// ---------- Kurs: je weiter weg von der Route, desto grauer ----------
// Abstand des Schiffs zur gewählten Route in Tiles, 0 ohne aktives Ziel
function distanceToRoute() {
  const line = routeLines.find(isChosen);
  if (!line || !logTarget()) return 0;
  const [x, y] = shipCenter();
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

// ---------- Leergeräumte Ozeane: einmaliges Pop-up, sobald alle Inseln eine grüne Flagge haben ----------
let checkOceans = false;       // nach jeder Änderung einmal prüfen, sobald kein anderes Fenster offen ist
function celebrateOcean() {
  checkOceans = false;
  const byName = {};
  for (const i of game.islands)
    if (islandArea(i) === 'ocean') (byName[regionName(i.x, i.y)] ||= []).push(i);
  const name = Object.keys(byName).find(n => !game.cleared.includes(n) && byName[n].every(i => i.visited && !i.enemy && isFinished(i)));
  if (!name) return;
  game.cleared.push(name);
  unsaved = true;
  releaseKeys();
  playSound('win');
  ask({
    title: `${name} cleared!`,
    text: `You have finished all ${byName[name].length} islands in the ${name}. There is nothing left to do here. The Grand Line is waiting for you!`,
    buttons: [{ label: 'Continue' }],
  });
}

// ---------- Maus ----------
// Ansehen lässt sich nur, was im selben Meer liegt: ein Ozean, die Grand Line oder die New World
const inMySea = place => regionName(place.x, place.y) === regionName(game.ship.x, game.ship.y);

// Klick auf Schiff oder Insel. Liegt das Schiff auf einer Insel, gehen beide Fenster auf.
function hitTest(e) {
  const x = e.clientX / shownZoom + camera.x, y = e.clientY / shownZoom + camera.y;
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  const sx = x - camera.shipX * TILE, sy = y - camera.shipY * TILE;
  return {
    x: tx, y: ty,
    ship: sx >= 0 && sy >= 0 && sx < currentShip().w * TILE && sy < currentShip().h * TILE,
    place: inMap(tx, ty) ? placeAt.get(key(tx, ty)) : undefined,
  };
}
const canvas = $('game'), ctx = canvas.getContext('2d', { alpha: false });      // deckend malt sich schneller
function clickMap(e) {
  const hit = hitTest(e);
  if (hit.ship || hit.place) playSound('click');
  if (hit.ship) showCrew(game);
  if (!hit.place) return emit('clickSea', hit);
  if (inMySea(hit.place)) showPlace(hit.place);
  else showMessage('Too far away. You can only look at places in the sea you are in.');
}

// ---------- Kartenmodus: umschauen, ohne hinzufahren ----------
let look = null;       // linke obere Ecke der freien Kamera in Pixeln, null = Kamera folgt dem Schiff
let drag = null;       // { x, y: Startpunkt der Maus, lookX, lookY, moved }
const DRAG_START = 5;  // ab so vielen Pixeln ist es Ziehen und kein Klick mehr

function setLook(x, y) {
  look = { x: clampCamera(x, canvas.width, MAP_W), y: clampCamera(y, canvas.height, MAP_H) };
}
function closeMap() {
  look = drag = null;
  document.body.classList.remove('looking', 'dragging');
  $('mapBar').hidden = true;
}
// Klick oder Ziehen auf der Minikarte: Kamera auf diese Stelle
function lookFromMini(e) {
  const box = mini.getBoundingClientRect();
  const x = (e.clientX - box.left) / box.width * MAP_W, y = (e.clientY - box.top) / box.height * MAP_H;
  setLook(x * TILE - canvas.width / 2, y * TILE - canvas.height / 2);
}
$('minimap').addEventListener('pointerdown', e => {
  if (!game || e.button !== 0 || autopilot.length) return;      // in der Strömung bleibt die Kamera am Schiff
  if (!look) playSound('click');
  releaseKeys();
  lookFromMini(e);
  document.body.classList.add('looking');
  $('mapBar').hidden = false;
  e.target.setPointerCapture(e.pointerId);
});
$('minimap').addEventListener('pointermove', e => { if (look && e.target.hasPointerCapture(e.pointerId)) lookFromMini(e); });
// Warnung über Angriffe anklicken: zeigt die Insel auf der Karte, bei mehreren reihum
let alarmShown = 0;
$('hudAlert').onclick = () => {
  const islands = attackedIslands();
  if (!islands.length || autopilot.length) return;
  const island = islands[alarmShown++ % islands.length], [x, y] = islandCenter(island);
  releaseKeys();
  setLook((x + .5) * TILE - canvas.width / 2, (y + .5) * TILE - canvas.height / 2);
  document.body.classList.add('looking');
  $('mapBar').hidden = false;
  showPlace(island);
};
$('mapClose').onclick = e => { closeMap(); e.currentTarget.blur(); };

canvas.addEventListener('pointerdown', e => {
  if (!game || e.button !== 0) return;
  if (!look) return clickMap(e);
  drag = { x: e.clientX, y: e.clientY, lookX: look.x, lookY: look.y, moved: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointerup', e => {
  if (!drag) return;
  const { moved } = drag;
  drag = null;
  document.body.classList.remove('dragging');
  if (!moved) clickMap(e);       // im Kartenmodus zählt der Klick erst beim Loslassen
});
canvas.addEventListener('pointercancel', () => { drag = null; document.body.classList.remove('dragging'); });
canvas.addEventListener('pointermove', e => {
  if (!game) return;
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) >= DRAG_START) drag.moved = true;
    if (!drag.moved) return;
    document.body.classList.add('dragging');
    setLook(drag.lookX - dx / shownZoom, drag.lookY - dy / shownZoom);
    return;
  }
  const hit = hitTest(e);
  canvas.style.cursor = hit.ship || (hit.place && inMySea(hit.place)) || tuned('clickable', false, hit) ? 'pointer' : '';
});

// ---------- Anzeige ----------
function updateHud() {
  const { x, y } = game.ship;
  $('region').textContent = regionName(x, y);
  $('pos').textContent = `X ${x}  Y ${y}`;
  $('hudCrew').textContent = game.crew.name;
  $('hudCaptain').textContent = 'Captain ' + game.crew.members[0].name;
  $('hudBerry').textContent = formatBerry(game.berry);
  $('hudAtk').textContent = `Crew ${game.crew.members.length}/${currentShip().crew}${game.crew.deckhands.count ? ` +${game.crew.deckhands.count}` : ''}, ${crewAtk().toLocaleString('en-US')} ATK`;
  $('hudAtk').title = `Members: ${game.crew.members.length} of ${currentShip().crew}${game.crew.deckhands.count ? `\nLower tier members: ${game.crew.deckhands.count}` : ''}`;
  const attacked = attackedIslands();
  $('hudAlert').hidden = !attacked.length;
  $('hudAlert').textContent = attacked.length ? `Under attack: ${listNames(attacked)}` : '';
  const target = logTarget();
  $('log').hidden = !target;
  if (target) {
    const [tx, ty] = islandCenter(target), [cx, cy] = shipCenter();
    $('logTarget').textContent = 'Next: ' + target.name;
    $('logArrow').style.transform = `rotate(${Math.atan2(ty - cy, tx - cx)}rad)`;
  }
  emit('hud');
}

// Die Fenster rücken nach unten, wenn die Anzeige oben höher wird
if (window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--hud', $('top').offsetHeight + 24 + 'px')).observe($('top'));

// ---------- Zoom: die Karte malt einen kleineren Ausschnitt und wird so viel größer angezeigt ----------
// Nur ganze Stufen, damit jeder Bildpunkt gleich groß bleibt. canvas.width und height sind immer der sichtbare Ausschnitt in Pixeln der Karte.
const ZOOM_KEY = 'stefs-adventure-zoom', ZOOM_MAX = 4;      // gilt für alle Spielstände, deshalb nicht in game
const ZOOM_WHEEL = 60, ZOOM_WHEEL_PAUSE = 160;              // so weit muss man das Rad drehen, und so lange dauert es bis zur nächsten Stufe
let mapZoom = 1, shownZoom = 1;      // gewählt, gerade angezeigt (im Hauptmenü immer 1)
try { mapZoom = Math.max(1, Math.min(ZOOM_MAX, Math.round(+localStorage.getItem(ZOOM_KEY)) || 1)); } catch { /* Standard behalten */ }
function resize() {
  shownZoom = game ? mapZoom : 1;
  canvas.width = Math.max(1, Math.ceil(innerWidth / shownZoom));      // minimiert ist die Größe 0
  canvas.height = Math.max(1, Math.ceil(innerHeight / shownZoom));
  canvas.style.width = canvas.width * shownZoom + 'px';
  canvas.style.height = canvas.height * shownZoom + 'px';
}
addEventListener('resize', resize);
// Beim Umschauen bleibt die Stelle unter der Maus, wo sie ist. Sonst bleibt das Schiff in der Mitte.
function setZoom(level, atX = innerWidth / 2, atY = innerHeight / 2) {
  level = Math.max(1, Math.min(ZOOM_MAX, level));
  if (!game || level === mapZoom) return;
  const before = shownZoom;
  mapZoom = level;
  try { localStorage.setItem(ZOOM_KEY, mapZoom); } catch { /* gilt dann nur bis zum Neuladen */ }
  if (drag) { drag = null; document.body.classList.remove('dragging'); }
  resize();
  if (look) setLook(look.x + atX / before - atX / shownZoom, look.y + atY / before - atY / shownZoom);
  showZoom();
}
const showZoom = () => { $('zoomButton').textContent = `Zoom: ${mapZoom}x`; };
let wheelTurned = 0, wheelAt = 0;
canvas.addEventListener('wheel', e => {
  if (!game || e.ctrlKey || $('dialog').open) return;      // Strg und Rad vergrößert die ganze Seite
  e.preventDefault();
  const now = performance.now(), turn = e.deltaMode ? e.deltaY * 40 : e.deltaY;
  if (now - wheelAt < ZOOM_WHEEL_PAUSE) return;            // Touchpads schicken viele kleine Schritte und rollen nach
  if (turn * wheelTurned < 0) wheelTurned = 0;
  wheelTurned += turn;
  if (Math.abs(wheelTurned) < ZOOM_WHEEL) return;
  setZoom(mapZoom - Math.sign(wheelTurned), e.clientX, e.clientY);
  wheelTurned = 0;
  wheelAt = now;
}, { passive: false });
addEventListener('keydown', e => {
  if (!game || $('dialog').open || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input, textarea')) return;
  if (e.key === '+' || e.key === '-') setZoom(mapZoom + (e.key === '+' ? 1 : -1));
});
$('zoomButton').onclick = e => { setZoom(mapZoom % ZOOM_MAX + 1); e.currentTarget.blur(); };
showZoom();

// Minikarte: 1 Pixel pro Tile, pro Spielstand einmal vorgezeichnet
const mini = $('minimap'), miniCtx = mini.getContext('2d');
const miniBase = document.createElement('canvas');
mini.width = miniBase.width = MAP_W;
mini.height = miniBase.height = MAP_H;
let miniTerrain = null;          // das Meer ändert sich nie, deshalb nur einmal malen
function paintMiniTerrain() {
  miniTerrain = makeCanvas(MAP_W, MAP_H);
  const g = miniTerrain.getContext('2d');
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      g.fillStyle = COLORS[world[key(x, y)]];
      g.fillRect(x, y, 1, 1);
    }
}
function drawMiniBase() {
  if (!miniTerrain) paintMiniTerrain();
  const g = miniBase.getContext('2d');
  g.drawImage(miniTerrain, 0, 0);
  for (const line of routeLines) strokeRoute(g, line.points, 1, 0, 0, 'rgba(255, 255, 255, .25)', 1);
  for (const i of game.islands) {
    g.fillStyle = i.own && i.enemy ? '#ff9a2e' : isEmperor(i) ? '#c25bff' : isMarine(i) ? '#5ff5ff' : i.enemy ? '#e0281e' : i.newPeople ? '#ff8cf0' : i.visited ? (isFinished(i) ? '#35ff6b' : '#ffffff') : isOffRoute(i) ? '#7d8594' : '#ffe14d';
    const { x, y, w, h } = islandBox(i);
    g.fillRect(x, y, w + 2, h + 2);
  }
  emit('miniBase', g);
}

// Zeichnet eine Route von Insel zu Insel; scale = Pixel pro Tile
function strokeRoute(g, points, scale, offsetX, offsetY, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (const [x, y] of points) g.lineTo((x + .5) * scale - offsetX, (y + .5) * scale - offsetY);
  g.stroke();
}

// Hält die Kamera innerhalb der Karte; pos = linke oder obere Kante in Pixeln
function clampCamera(pos, view, tiles) {
  const size = tiles * TILE;
  if (size <= view) return Math.round((size - view) / 2);
  return Math.round(Math.max(0, Math.min(size - view, pos)));
}
const followShip = (shipPos, view, tiles) => clampCamera((shipPos + .5) * TILE - view / 2, view, tiles);

// ---------- Meer, Fels und Kielwasser ----------
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
// Grundmuster und Wellenkämme eines Meers in einer Kachel. Sie wird nur neu gemischt, wenn sich etwas verschoben hat,
// so bleibt je Bild nur ein einziges, deckendes Bild zu malen.
const seaTiles = {};
function seaTile(kind, now) {
  const still = kind === 'calm', flow = kind === 'pass' ? now / 14 : 0, wrap = v => ((Math.round(v) % WATER_SIZE) + WATER_SIZE) % WATER_SIZE;
  const wx = wrap((still ? 0 : now / 160) + flow), wy = wrap(still ? 0 : now / 260), cx = wrap((still ? 0 : -now / 110) + flow * 2);
  const frame = Math.floor(now / (still ? 420 : kind === 'pass' ? 90 : 190)) % CREST_FRAMES, id = `${wx}|${wy}|${cx}|${frame}`;
  const tile = seaTiles[kind] ||= { canvas: makeCanvas(WATER_SIZE, WATER_SIZE), id: '' };
  if (tile.id === id) return tile.canvas;
  tile.id = id;
  const t = tile.canvas.getContext('2d', { alpha: false });
  for (const x of [wx - WATER_SIZE, wx]) for (const y of [wy - WATER_SIZE, wy]) t.drawImage(waterTile(kind), x, y);
  t.globalAlpha = CREST_ALPHA[kind] || .85;
  for (const x of [cx - WATER_SIZE, cx]) t.drawImage(crestTiles[frame], x, 0);
  t.globalAlpha = 1;
  return tile.canvas;
}
// Füllt ein Rechteck (in Pixeln der Karte) mit einer Kachel, die an der Karte festklebt
function fillTiled(tile, x, y, w, h, camX, camY) {
  const size = tile.width;
  for (let ty = Math.floor(y / size) * size; ty < y + h; ty += size)
    for (let tx = Math.floor(x / size) * size; tx < x + w; tx += size) {
      const x0 = Math.max(x, tx), y0 = Math.max(y, ty), pw = Math.min(x + w, tx + size) - x0, ph = Math.min(y + h, ty + size) - y0;
      ctx.drawImage(tile, x0 - tx, y0 - ty, pw, ph, x0 - camX, y0 - camY, pw, ph);
    }
}
const isRock = (x, y) => inMap(x, y) && world[key(x, y)] === RED;
const isWater = (x, y) => inMap(x, y) && world[key(x, y)] !== RED;

function drawTerrain(camX, camY, now, x0, x1, y0, y1) {
  const areas = [], edges = [], borders = [];
  let above = [];                                       // Streifen der Reihe darüber, gleiche wachsen nach unten
  for (let y = y0; y <= y1; y++) {
    const row = [];
    for (let x = x0, start = x0; x <= x1; x++) {        // gleiche Tiles nebeneinander zusammenfassen
      const kind = waterKind(x, y);
      if (x === x1 || waterKind(x + 1, y) !== kind) {
        const same = above.find(a => a.kind === kind && a.x === start && a.w === x - start + 1);
        if (same) same.h++;
        else areas.push({ kind, x: start, y, w: x - start + 1, h: 1 });
        row.push(same || areas[areas.length - 1]);
        start = x + 1;
      }
      if (!kind) {
        const open = [isWater(x, y - 1), isWater(x + 1, y), isWater(x, y + 1), isWater(x - 1, y)];
        if (open.some(Boolean)) edges.push([x, y, open]);
      } else if (y < MAP_H - 1 && !isRock(x, y + 1) && waterKind(x, y + 1) !== kind) borders.push([x, y, true]);
      if (kind && x < MAP_W - 1 && !isRock(x + 1, y) && waterKind(x + 1, y) !== kind) borders.push([x, y, false]);
    }
    above = row;
  }
  for (const { kind, x, y, w, h } of areas) fillTiled(kind ? seaTile(kind, now) : rockTile, x * TILE, y * TILE, w * TILE, h * TILE, camX, camY);
  ctx.fillStyle = 'rgba(255, 255, 255, .55)';           // schäumende Grenze zwischen zwei Meeren
  for (const [x, y, flat] of borders)
    for (let n = 0; n < TILE; n += 4) {
      const at = (flat ? x : y) * TILE + n, wave = Math.round(Math.sin(at / 13 + now / 700) * 3 + Math.sin(at / 5) * 1.5);
      if (flat) ctx.fillRect(x * TILE - camX + n, (y + 1) * TILE - camY + wave, 4, 2);
      else ctx.fillRect((x + 1) * TILE - camX + wave, y * TILE - camY + n, 2, 4);
    }
  for (const [x, y, open] of edges) ctx.drawImage(rockEdge(...open), x * TILE - camX, y * TILE - camY);
}

// Kielwasser: hinter dem Heck ein aufgewühlter heller Streifen, an den Seiten laufen zwei Wellen auseinander
const WAKE_MS = 2300;
let wakes = [];
function addWake(x, y, dx, dy, now) {
  const { w, h } = currentShip();
  wakes = wakes.filter(wake => now - wake.at < WAKE_MS);
  wakes.push({ x: (x + w / 2) * TILE, y: (y + h) * TILE - 7, dx: Math.sign(dx), dy: Math.sign(dy), at: now, wide: dx ? 4 : w * 5 + 3 });
}
function drawWakes(camX, camY, now) {
  const chance = n => Math.abs(Math.sin(n) * 43758.5) % 1;
  for (const { x, y, dx, dy, at, wide } of wakes) {
    const age = (now - at) / WAKE_MS;
    if (age < 0 || age >= 1) continue;
    const px = x - camX, py = y - camY, fade = 1 - age;
    // aufgehelltes Wasser in der Mitte
    ctx.fillStyle = `rgba(190, 236, 255, ${(.26 * fade ** 1.4).toFixed(3)})`;
    const core = Math.round(wide * (1 + age * .7));
    for (let n = 0; n < 4; n++) {
      const c = core - Math.round(chance(x + y * 3 + n) * 3), along = Math.round((n / 4 - .5) * TILE);
      if (dx) ctx.fillRect(Math.round(px) + along, Math.round(py - c * .6), 8, Math.max(2, Math.round(c * 1.2)));
      else ctx.fillRect(Math.round(px - c), Math.round(py) + along, c * 2, 8);
    }
    // Schaumflocken in der Mitte und die beiden Wellen
    ctx.fillStyle = `rgba(255, 255, 255, ${(.8 * fade ** 1.3).toFixed(3)})`;
    for (let n = 0; n < 16; n++) {
      const luck = chance(x * 1.7 + y * 2.3 + n * 12.9), side = n % 2 ? 1 : -1, arm = n < 10, along = (n % 8 / 8 - .5) * TILE + luck * 5;
      const behind = dx ? along * dx : along * dy;           // weiter hinten ist die Welle schon weiter draußen
      const out = side * (arm ? wide + age * 24 - behind * .16 + luck * 1.5 : (luck - .3) * wide * 1.3), size = Math.max(1, Math.round(fade * (arm ? 2.4 : 1.6 + luck * 2)));
      ctx.fillRect(Math.round(px + (dx ? along : out)), Math.round(py + (dx ? out * .55 : along)), dx ? size + 2 : size + 1, size);
    }
  }
}

// Schiff mit Schatten und Schaum an der Wasserlinie. x, y = linke obere Ecke des belegten Platzes auf dem Bildschirm.
// wind: 0 = Segel hängen, 2 = prall gefüllt
function drawShip(owner, level, view, flip, x, y, now, moving = false, wind = moving ? 2 : 0) {
  const base = shipArts[owner][level][view], art = base.pose ? base.pose(wind, Math.floor(now / (moving ? 150 : 520) + level) % 2) : base, w = SHIPS[level].w * TILE, h = SHIPS[level].h * TILE;
  const bob = Math.round(Math.sin(now / (moving ? 170 : 620) + x * .01) * (moving ? 1 : 1.4));
  const half = view === 'side' ? w / 2 - 2 : FRONT_SHIPS[level].half, line = y + h - 5;
  ctx.fillStyle = 'rgba(4, 16, 40, .28)';
  ctx.beginPath();
  ctx.ellipse(x + w / 2 + 2, line + 2, half + 3, view === 'side' ? 6 : 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(Math.round(x + w / 2), Math.round(y - SHIP_TOP + bob - 1));
  if (flip && view === 'side') ctx.scale(-1, 1);
  ctx.drawImage(art, -art.width / 2, 0);
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, .8)';
  const beat = Math.floor(now / 130);
  for (let n = -half; n < half; n += 6) {
    const lift = (Math.abs(n * 7 + beat) % 3);
    if (moving || lift) ctx.fillRect(Math.round(x + w / 2 + n), line + 1 + (lift > 1 ? 1 : 0) - (view === 'down' ? Math.round((Math.abs(n) / half) ** 2 * 6) : 0), 4, moving ? 2 : 1);
  }
  if (!moving) return;
  if (view === 'side') {                       // Bugwelle, die am Bug hochspritzt
    const bow = x + w / 2 + (flip ? -half - 3 : half - 3);
    for (let n = 0; n < 5; n++) {
      const t = (now / 420 + n / 5) % 1, side = flip ? -1 : 1;
      ctx.fillRect(Math.round(bow + 3 + side * (2 + t * (8 + n))), Math.round(line - 2 - Math.sin(t * Math.PI) * (5 + n % 3 * 2)), t < .6 ? 2 : 1, t < .6 ? 2 : 1);
    }
    ctx.fillRect(Math.round(bow), line - 3 - beat % 2, 6, 3);
    ctx.fillRect(Math.round(bow + (flip ? -4 : 6)), line - beat % 2, 4, 2);
  } else if (view === 'down') {
    ctx.fillRect(Math.round(x + w / 2 - 7), line + 3 + beat % 2, 14, 2);
    for (const side of [-1, 1]) ctx.fillRect(Math.round(x + w / 2 + side * 9 - 3), line - beat % 2, 6, 2);
  } else {
    for (const side of [-1, 1]) ctx.fillRect(Math.round(x + w / 2 + side * (half + 1) - 2), line - 8 - beat % 3, 4, 7);
  }
}

// Umriss einer Insel, einmal berechnet (Inseln ändern ihre Form nie)
const boxes = new WeakMap();
function boxOf(i) {
  if (!boxes.has(i)) boxes.set(i, islandBox(i));
  return boxes.get(i);
}
let islandsInView = [];
// Zeichnet je Bild höchstens eine Insel vor, die bald ins Bild kommt, damit es beim Fahren nicht ruckelt
// Was schon im Bild ist, kommt zuerst dran. Die fehlenden Inseln tauchen so kurz nacheinander auf, statt dass das Spiel stockt.
function prepareIsland(x0, x1, y0, y1) {
  const near = pad => game.islands.find(i => !boxOf(i).drawn && i.x >= x0 - pad && i.x <= x1 + pad && i.y >= y0 - pad && i.y <= y1 + pad);
  const next = near(1) || near(8);
  if (!next) return;
  boxOf(next).drawn = true;
  islandArt(next);
}
function drawIslandAt(i, camX, camY, now) {
  const { x, y } = boxOf(i), { land, foam, shelf, fx: life } = islandArt(i), pad = ISLAND_PAD;
  const px = x * TILE - camX - pad, py = y * TILE - camY - pad;
  if (shelf.width > 1) ctx.drawImage(shelf, px + pad - SHELF_PAD, py + pad - SHELF_PAD);
  ctx.drawImage(land, px, py);
  ctx.globalAlpha = .5 + .35 * Math.sin(now / 620 + i.x);
  ctx.drawImage(foam, px, py);
  ctx.globalAlpha = 1;
  drawIslandLife(ctx, life, px, py, now);
  if (i.kind === 'deep')                       // Fische vor dem Palast und Luftblasen
    for (let n = 0; n < 5; n++) {
      const swim = (now / (5200 + n * 700) + n * .37) % 1, right = n % 2, fishX = Math.round(px + 8 + (right ? swim : 1 - swim) * 42), fishY = Math.round(py + 14 + n * 6 + Math.sin(now / 400 + n) * 2);
      ctx.fillStyle = ['#ffd45c', '#ff8a6a', '#8cf0e0', '#ffffff', '#ff9ad0'][n];
      ctx.fillRect(fishX, fishY, 3, 2);
      ctx.fillRect(fishX + (right ? -1 : 3), fishY - Math.floor(now / 200 + n) % 2, 1, 2);
      const rise = (now / 2600 + n / 5) % 1;
      ctx.fillStyle = `rgba(220, 248, 255, ${(.8 * (1 - rise)).toFixed(2)})`;
      ctx.fillRect(Math.round(px + 12 + n * 9 + Math.sin(now / 300 + n) * 1.5), Math.round(py + 42 - rise * 34), 2, 2);
    }
  if (i.kind === 'gate')                       // aufsteigende Seifenblasen
    for (let n = 0; n < 7; n++) {
      const rise = (now / 3800 + n / 7) % 1, r = 2 + n % 3 + rise * 2;
      ctx.strokeStyle = `rgba(255, 214, 255, ${(.9 * (1 - rise)).toFixed(2)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px + 12 + n * 6 + Math.sin(now / 500 + n) * 2, py + 40 - rise * 48, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  if (i.kind === 'final')                      // Goldglanz
    for (let n = 0; n < 3; n++) {
      const beat = now / 700 + n / 3, step = Math.floor(beat) * 3 + n, size = Math.round(Math.sin((beat % 1) * Math.PI) * 3);
      const gx = px + 10 + step * 17 % 38, gy = py + 12 + step * 11 % 34;
      ctx.fillStyle = '#fffbe0';
      ctx.fillRect(gx, gy - size, 1, size * 2 + 1);
      ctx.fillRect(gx - size, gy, size * 2 + 1, 1);
    }
  const flag = i.enemy && !i.own ? (isEmperor(i) ? 'emperor' : isMarine(i) ? 'marines' : 'pirates') : !i.visited ? null : isFinished(i) ? 'done' : 'open';
  if (!flag) return;
  const [fx, fy] = islandTiles(i)[0];
  const [ox, oy] = i.enemy && !i.own ? [10, -27] : [22, -6];      // auf der Festung oder rechts am Strand, damit Häuser und Festung frei bleiben
  ctx.drawImage(FLAGS[flag][Math.floor(now / 170 + i.x) % 4], fx * TILE - camX + ox, fy * TILE - camY + oy);
  if (i.own) ctx.drawImage(FLAGS.own[Math.floor(now / 170 + i.x) % 4], fx * TILE - camX - 10, fy * TILE - camY - 25);
  if (i.own && i.enemy) ctx.drawImage(alarmMark, fx * TILE - camX - 6, fy * TILE - camY - 47 - Math.round(Math.abs(Math.sin(now / 160)) * 6));
  if (i.newPeople) {             // hüpfendes Ausrufezeichen: hier sind neue Leute angekommen
    const hop = Math.round(Math.abs(Math.sin(now / 260 + i.x)) * 4);
    ctx.drawImage(newsMark, fx * TILE - camX + ox + 5, fy * TILE - camY + oy - newsMark.height - hop);
  }
}

// Wolkenschatten und Möwen ziehen über das ganze Bild
function drawSky(camX, camY, now) {
  const wrap = (v, size) => ((v % size) + size) % size;
  ctx.globalAlpha = .11 * (1 - sky.night);            // im Dunkeln sieht man keine Schatten
  if (sky.night < .95) cloudShadows.forEach((cloud, n) => {
    const w = canvas.width + 700, h = canvas.height + 420;
    ctx.drawImage(cloud, Math.round(wrap(n * 640 + now / 55 - camX, w) - 560), Math.round(wrap(n * 330 + now / 200 - camY, h) - 320), 520, 300);
  });
  ctx.globalAlpha = .95 * (1 - sky.night);            // nachts schlafen die Möwen
  for (let n = 0; n < 4 && sky.night < 1; n++) {
    const x = Math.round(wrap(n * 517 + now / (14 + n * 3) - camX, canvas.width + 160) - 80), y = Math.round(wrap(n * 263 - now / 60 + Math.sin(now / 900 + n) * 10 - camY, canvas.height + 160) - 80);
    ctx.drawImage(gullFrames[[0, 1, 2, 1][Math.floor(now / 140 + n * 2) % 4]], x, y, 14, 6);
  }
  ctx.globalAlpha = 1;
}

// Hinter dem Hauptmenü: siehe drawMenuScene in js/atmosphere.js
const renderMenu = now => { drawMenuScene(ctx, now); prepareWater(); };

function render(now) {
  const ship = game.ship;
  const time = calmMotion.matches ? 0 : now;      // für alles, was sich nur zur Zierde bewegt
  const t = Math.min(1, (now - anim.movedAt) / stepMs());
  const sx = camera.shipX = anim.fromX + (ship.x - anim.fromX) * t;
  const sy = camera.shipY = anim.fromY + (ship.y - anim.fromY) * t;
  const { w: shipW, h: shipH } = currentShip();
  if (look) setLook(look.x, look.y);      // falls sich die Fenstergröße geändert hat
  const camX = camera.x = look ? look.x : followShip(sx + (shipW - 1) / 2, canvas.width, MAP_W);
  const camY = camera.y = look ? look.y : followShip(sy + (shipH - 1) / 2, canvas.height, MAP_H);

  ctx.imageSmoothingEnabled = false;
  if (canvas.width > MAP_W * TILE || canvas.height > MAP_H * TILE) { ctx.fillStyle = '#0b2239'; ctx.fillRect(0, 0, canvas.width, canvas.height); }      // sonst deckt das Meer alles zu
  const x0 = Math.max(0, Math.floor(camX / TILE)), x1 = Math.min(MAP_W - 1, Math.floor((camX + canvas.width) / TILE));
  const y0 = Math.max(0, Math.floor(camY / TILE)), y1 = Math.min(MAP_H - 1, Math.floor((camY + canvas.height) / TILE));
  drawTerrain(camX, camY, time, x0, x1, y0, y1);
  emit('drawWater', ctx, camX, camY, time);      // auf dem Wasser, unter Inseln und Schiffen

  // Routen der Grand Line, die gewählte hervorgehoben, darüber die Inseln
  ctx.setLineDash([6, 10]);
  for (const line of routeLines)
    if (!isChosen(line)) strokeRoute(ctx, line.points, TILE, camX, camY, 'rgba(255, 255, 255, .22)', 2);
  for (const line of routeLines)
    if (isChosen(line)) strokeRoute(ctx, line.points, TILE, camX, camY, 'rgba(255, 225, 77, .9)', 3);
  ctx.setLineDash([]);
  // Eine Tile weiter schauen, weil flaches Wasser und Leuchttürme über die Insel hinausreichen
  islandsInView = game.islands.filter(i => { const { x, y, w, h } = boxOf(i); return x + w >= x0 - 1 && x <= x1 + 2 && y + h >= y0 - 1 && y <= y1 + 2; });
  prepareIsland(x0, x1, y0, y1);
  islandsInView = islandsInView.filter(i => boxOf(i).drawn);
  for (const i of islandsInView) drawIslandAt(i, camX, camY, time);

  drawWakes(camX, camY, now);
  for (const s of game.ships) {
    const { w, h } = SHIPS[s.level];
    if (s.x + w >= x0 && s.x <= x1 && s.y + h >= y0 && s.y <= y1 + 1)
      drawShip(tuned('shipOwner', isMarine(s) ? 'marines' : 'pirates', s), s.level, 'side', s.x % 2 === 0, s.x * TILE - camX, s.y * TILE - camY, time);
  }

  emit('drawMap', ctx, camX, camY, time);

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

  // Eigenes Schiff, die Ecken zeigen die belegten Tiles
  const px = Math.round(sx * TILE - camX), py = Math.round(sy * TILE - camY);
  ctx.fillStyle = 'rgba(255, 225, 77, .75)';
  for (const [cx, dx] of [[px, 1], [px + shipW * TILE, -1]])
    for (const [cy, dy] of [[py, 1], [py + shipH * TILE, -1]]) {
      ctx.fillRect(dx > 0 ? cx : cx - 7, dy > 0 ? cy : cy - 2, 7, 2);
      ctx.fillRect(dx > 0 ? cx : cx - 2, dy > 0 ? cy : cy - 7, 2, 7);
    }
  const still = now - anim.movedAt - stepMs() - 60;            // so lange steht das Schiff schon, die Segel fallen erst nach und nach zusammen
  drawShip('player', game.shipLevel, anim.view, anim.flip, px, py, now, still < 0, still < 0 ? 2 : still < 700 ? 1 : 0);
  if (tileAt(ship) === TUNNEL) {        // Luftblase um das Schiff
    ctx.strokeStyle = '#9be7ff';
    ctx.beginPath();
    ctx.arc(px + shipW * TILE / 2, py + shipH * TILE / 2, TILE * Math.hypot(shipW, shipH) * .5, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawSky(camX, camY, time);
  emit('drawOver', ctx, camX, camY, time);
  drawEncounter(now);

  miniCtx.drawImage(miniBase, 0, 0);
  const chosen = routeLines.find(isChosen);
  if (chosen) strokeRoute(miniCtx, chosen.points, 1, 0, 0, '#ffe14d', 1);
  if (target) {
    miniCtx.fillStyle = '#ff6cf0';
    miniCtx.fillRect(target.x - 1, target.y - 1, 4, 4);
  }
  emit('drawMini', miniCtx, now);
  miniCtx.fillStyle = '#000';
  miniCtx.fillRect(ship.x - 3, ship.y - 3, 7, 7);
  miniCtx.fillStyle = '#fff';
  miniCtx.fillRect(ship.x - 2, ship.y - 2, 5, 5);
  if (look) {                    // sichtbarer Ausschnitt
    miniCtx.strokeStyle = '#fff';
    miniCtx.lineWidth = 1;
    miniCtx.strokeRect(Math.round(camX / TILE) + .5, Math.round(camY / TILE) + .5, Math.round(canvas.width / TILE) - 1, Math.round(canvas.height / TILE) - 1);
  }
}

function loop(now) {
  if (shownZoom !== (game ? mapZoom : 1)) resize();      // Spiel gestartet oder verlassen
  if (game) {
    if (!autopilot.length && !$('dialog').open) tickRespawns(now);
    if (checkOceans && !autopilot.length && !$('dialog').open) {
      if (quietNow()) celebrateOcean();              // sonst bleibt checkOceans gesetzt und es klappt gleich
      if ($('dialog').open) checkOceans = true;      // der Schatz kommt nach diesem Fenster dran
      else findTreasure();
    }
    runEncounter(now);
    if (becomesWanted() && !autopilot.length && quietNow()) announcePoster();
    if (!autopilot.length && !$('dialog').open && !inEncounter()) emit('idle', now);
    if (now - anim.movedAt >= stepMs() && now >= dockedUntil && !$('dialog').open && !inEncounter()) {
      if (autopilot.length) {
        releaseKeys();
        moveTo(...autopilot.shift(), now);
      }
      const code = queued || held[held.length - 1];
      queued = null;
      if (code) tryMove(DIRS[code], now);
    }
    render(now);
  } else renderMenu(calmMotion.matches ? 0 : now);
  requestAnimationFrame(loop);
}
resize();
openMenu();
requestAnimationFrame(loop);
