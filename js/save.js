// ---------- Spielstände: 3 Slots im localStorage des Browsers ----------
// Ein Spielstand ist ein einziges Objekt. Was hier drinsteht, wird automatisch gemerkt:
//   { version, map, savedAt, ship: {x, y}, crew: { name, members: [{ name, atk, haki, fruit }], deckhands: { count, atk } }, islands: [...], log, berry, shipLevel, ships, occupied, newPrices, poneglyphs, haki, fruits, inventory }
// log ist der Log Pose: { sea, route, step } = nächste Insel, oder null (siehe js/game.js).
// members[0] ist der Main Character.
// Inseln bekommen services und people erst, wenn man sie zum ersten Mal ansieht (js/island.js).
const SLOTS = 3;
const MAP_FORMAT = 4;      // hochzählen, wenn sich die Karte ändert, und in upgradeGame() umrechnen
const slotKey = slot => 'stefs-adventure-slot-' + slot;

const randomBerry = () => randInt(0, START_BERRY_MAX);

function newGame(crewName, characterName) {
  const usedNames = new Set();
  const islands = [...generateOceanIslands(usedNames), ...generateGrandLineIslands(usedNames)];
  const ship = randomStart(islands), ships = generateShips(islands, ship);
  occupyIslands(islands, ships, ship);
  hidePoneglyphs(islands);
  return {
    version: VERSION,
    map: MAP_FORMAT,
    savedAt: Date.now(),
    ship,
    crew: { name: crewName, members: [{ name: characterName, atk: CAPTAIN_ATK, haki: [], fruit: null }], deckhands: { count: 0, atk: 0 } },
    islands,
    log: null,
    berry: randomBerry(),
    shipLevel: 0,
    ships,
    occupied: true,
    newPrices: true,
    poneglyphs: true,
    haki: true,
    fruits: true,
    inventory: [],
  };
}

// Bringt Spielstände aus älteren Versionen auf den aktuellen Stand
function upgradeGame(game) {
  if (!game.map) {
    // Bis 0.011 war die Grand Line 12 Tiles schmaler: Zeilen 63 bis 77 samt Calm Belt, Süden ab 78
    const inBelt = y => y >= 63 && y <= 77;
    const shift = p => { if (p.y > 77) p.y += 12; };
    game.islands = game.islands.filter(i => !inBelt(i.y));
    game.islands.forEach(shift);
    game.islands.push(...generateGrandLineIslands(new Set(game.islands.map(i => i.name))));
    if (inBelt(game.ship.y)) game.ship = { x: DRIFT_END, y: CY };     // war schon auf der Grand Line
    else shift(game.ship);
    // stand in der Einfahrt: davor absetzen, damit die Nachfrage kommt
    if (world[key(game.ship.x, game.ship.y)] === PASS) game.ship.x = CX - RED_HALF - 1;
    game.log = null;
    game.map = 3;
  }
  if (game.map === 2) {      // frühe 0.02: Bubblegrove stand weiter weg, die letzte Insel fehlte
    game.islands.find(i => i.kind === 'gate').x = GATE_X;
    game.islands.push({ x: FINAL_X, y: CY, name: NAMES.final, kind: 'final' });
    game.log = null;         // Route neu wählen, der alte Log Pose konnte unbemerkt wechseln
    game.map = 3;
  }
  if (game.map === 3) {      // bis 0.02 waren alle Inseln ein Tile groß und es gab kein Geld
    for (const i of game.islands)
      if (!i.kind && !i.tiles && !isCrowded(game.islands.filter(other => other !== i), i.x, i.y)) i.tiles = randomShape();
    game.berry = randomBerry();
    game.map = 4;
  }
  if (game.shipLevel === undefined) {      // bis 0.021 gab es keine Schiffe zum Ausbauen und keine ATK
    game.shipLevel = 0;
    for (const member of game.crew.members) member.atk = CAPTAIN_ATK;
  }
  if (!game.crew.deckhands) game.crew.deckhands = { count: 0, atk: 0 };
  if (!game.ships) {      // frühe 0.03: noch keine fremden Schiffe, Leute hatten andere Namen
    game.ships = generateShips(game.islands, game.ship);
    for (const i of game.islands) { delete i.services; delete i.people; }
  }
  if (!game.occupied) {   // frühe 0.03: noch keine eingenommenen Inseln
    occupyIslands(game.islands, game.ships, game.ship);
    game.occupied = true;
  }
  if (!game.newPrices) {  // frühe 0.03: Anheuern war viel billiger
    for (const i of game.islands)
      for (const person of i.people || []) person.price = hirePrice(person.atk);
    game.newPrices = true;
  }
  if (!game.poneglyphs) { // frühe 0.03: noch keine Poneglyphs
    hidePoneglyphs(game.islands);
    game.poneglyphs = true;
  }
  if (!game.haki || !game.fruits) {       // frühe 0.03: noch kein Haki, keine Teufelsfrüchte
    const improve = (person, area) => {
      if (!person.haki) person.haki = randomHaki(area, person.atk);
      if (person.fruit === undefined) person.fruit = Math.random() < FRUIT_CHANCE[area] ? randomFruit() : null;
    };
    const improveCrew = (crew, area) => {
      for (const member of crew) improve(member, area);
      crew.sort((a, b) => fullAtk(b) - fullAtk(a));
    };
    for (const s of game.ships) improveCrew(s.crew, world[key(s.x, s.y)] === OCEAN ? 'ocean' : seaAt(s.x) === 0 ? 'grand' : 'newWorld');
    for (const i of game.islands) {
      if (i.enemy) improveCrew(i.enemy.crew, islandArea(i));
      for (const person of i.people || []) {
        improve(person, islandArea(i));
        person.price = hirePrice(fullAtk(person));
      }
      if (i.services) stockShop(i);
    }
    game.haki = game.fruits = true;
    game.inventory = [];
  }
  return game;
}

function isValidGame(g) {
  return !!g && !!g.ship && Number.isInteger(g.ship.x) && Number.isInteger(g.ship.y)
    && inMap(g.ship.x, g.ship.y) && Array.isArray(g.islands)
    && !!g.crew && typeof g.crew.name === 'string'
    && Array.isArray(g.crew.members) && g.crew.members.length > 0;
}

// status: 'empty' | 'ok' | 'broken'
function readSlot(slot) {
  try {
    const text = localStorage.getItem(slotKey(slot));
    if (text === null) return { status: 'empty' };
    const game = JSON.parse(text);
    return isValidGame(game) ? { status: 'ok', game: upgradeGame(game) } : { status: 'broken' };
  } catch {
    return { status: 'broken' };
  }
}

function writeSlot(slot, game) {
  try {
    game.version = VERSION;
    game.savedAt = Date.now();
    localStorage.setItem(slotKey(slot), JSON.stringify(game));
    return true;
  } catch {
    return false;
  }
}

function deleteSlot(slot) {
  try { localStorage.removeItem(slotKey(slot)); } catch { /* Speicher nicht verfügbar */ }
}
