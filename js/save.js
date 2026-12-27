// ---------- Spielstände: 3 Slots im localStorage des Browsers ----------
// Ein Spielstand ist ein einziges Objekt. Was hier drinsteht, wird automatisch gemerkt:
//   { version, map, savedAt, ship: {x, y}, crew: { name, members: [{ name, atk, role, haki, fruit, weapon? }], deckhands: { count, atk } }, islands: [...], log, berry, shipLevel, ships, occupied, newPrices, poneglyphPowers, haki, fruits, inventory, potions, income, emperors, armed, cheapWeapons, goodIncome, cleared, training, newWorldOccupied, roles, redPoneglyphs, marines, respawn, wanted, hunt, newWorldSeen?, treasure?, over? }
// log ist der Log Pose: { sea, route, step } = nächste Insel, oder null (siehe js/game.js).
// members[0] ist der Main Character.
// Inseln bekommen services und people erst, wenn man sie zum ersten Mal ansieht (js/island.js).
const SLOTS = 3;
const MAP_FORMAT = 4;      // hochzählen, wenn sich die Karte ändert, und in upgradeGame() umrechnen
const slotKey = slot => 'stefs-adventure-slot-' + slot;

const randomBerry = () => randInt(0, START_BERRY_MAX);

// options: Entscheidungen vor dem Start, werden von einzelnen Features ausgewertet
function newGame(crewName, characterName, options = {}) {
  const usedNames = new Set();
  emit('beforeWorld', options);
  const islands = [...generateOceanIslands(usedNames), ...generateGrandLineIslands(usedNames)];
  const ship = randomStart(islands), ships = generateShips(islands, ship);
  occupyIslands(islands, ships, ship);
  hideRedPoneglyphs(islands);
  hidePoneglyphs(islands);
  crownEmperors(islands, ship);
  const fresh = {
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
    poneglyphPowers: true,
    haki: true,
    fruits: true,
    inventory: [],
    potions: 0,
    income: 0,
    emperors: true,
    armed: true,
    cheapWeapons: true,
    goodIncome: true,
    cleared: [],
    training: 0,
    newWorldOccupied: true,
    roles: true,
    redPoneglyphs: true,
    marines: true,
    respawn: newRespawn(),
    wanted: false,
    hunt: FIRST_HUNT_MS,
  };
  emit('game', fresh);
  emit('newGame', fresh, options);
  return fresh;
}

// Verbleibende Spielzeit, bis das nächste Schiff und die nächste Person kommen
const newRespawn = () => ({ ship: randInt(...RESPAWN_MS.ship), people: randInt(...RESPAWN_MS.people), attack: randInt(...RESPAWN_MS.attack) });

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
  if (!game.cleared) game.cleared = [];      // bis 0.03 gab es kein Pop-up für leergeräumte Ozeane
  if (game.grandOccupied) {       // frühe 0.04: auf der Grand Line war alles eingenommen, jetzt wieder nur manche Inseln
    for (const i of game.islands)
      if (i.enemy && islandArea(i) === 'grand' && (i.kind || Math.random() >= OCCUPIED_CHANCE)) delete i.enemy;
    delete game.grandOccupied;
  }
  if (!game.newWorldOccupied) {   // bis 0.03 waren auch in der New World nur manche Inseln eingenommen
    occupyIslands(game.islands, game.ships, game.ship, true);
    game.newWorldOccupied = true;
  }
  // frühe 0.04: noch keine Rollen, roten Poneglyphs und keine Marine, dafür Routen in der New World
  const enemies = [...game.ships, ...game.islands.flatMap(i => i.enemy || [])];
  if (!game.roles) {
    const people = [game.crew.members.slice(1), ...enemies.map(e => e.crew), ...game.islands.map(i => i.people || [])].flat();
    for (const person of people) if (person.role === undefined) person.role = randomRole();
    game.roles = true;
  }
  if (!game.redPoneglyphs) {
    hideRedPoneglyphs(game.islands);
    game.redPoneglyphs = true;
  }
  // Bis 0.04 konnten Poneglyphs nichts und standen auch in den Ozeanen. Auch bei neuen Fähigkeiten einmal neu verteilen.
  if (!Object.keys(PONEGLYPHS).every(name => game.islands.some(i => i.poneglyph === name))) hidePoneglyphs(game.islands);
  if (!game.poneglyphPowers) {    // bis 0.04 hatten Früchte im Inventar noch keine Art
    game.inventory = game.inventory.map(item => item === 'fruit' ? { fruit: randomFruit() } : item);
    delete game.poneglyphs;
    game.poneglyphPowers = true;
  }
  if (!game.marines) {
    const usedNames = new Set(enemies.map(e => e.name));
    for (const enemy of enemies) {
      if (enemy.faction || Math.random() >= MARINE_CHANCE) continue;
      enemy.faction = 'marines';
      enemy.name = randomCrewName('marines', usedNames);
    }
    game.marines = true;
  }
  game.respawn = { ...newRespawn(), ...game.respawn };       // frühe 0.04: nichts kam zurück
  // frühe 0.04: Marineschiffe hatten Geld. Wer den Spieler schon besiegt hat, behält dessen Geld.
  for (const s of game.ships) if (s.faction === 'marines' && s.lostAtk === undefined) s.berry = 0;
  if (game.wanted === undefined) game.wanted = false;       // frühe 0.04: noch keine Steckbriefe
  if (typeof game.hunt !== 'number') game.hunt = FIRST_HUNT_MS;      // frühe 0.04: zählte unter patrol gefahrene Tiles
  delete game.patrol;
  if (!game.emperors) {           // frühe 0.04: noch keine Waffen, Gebiete und Kaiser
    game.potions = game.income = 0;
    for (const i of game.islands) if (i.services && i.shopWeapon === undefined) stockWeapon(i);
    crownEmperors(game.islands, game.ship);
    // In der New World war alles besetzt: was dort frei ist, hat der Spieler erobert. Woanders lässt sich das nicht mehr erkennen.
    for (const i of game.islands) if (islandArea(i) === 'newWorld' && i.visited && !i.enemy && i.emperorDue === undefined) claimIsland(i);
    game.emperors = game.goodIncome = true;      // diese Gebiete haben schon das neue Einkommen
  }
  if (!game.armed) {              // frühe 0.04: Waffen gab es nur im Shop
    for (const enemy of [...game.ships, ...game.islands.flatMap(i => i.enemy || [])])
      if (!['marines', 'emperor'].includes(enemy.faction)) armSome(enemy.crew);
    for (const i of game.islands) armSome(i.people || []);
    game.armed = true;
  }
  if (!game.cheapWeapons) {       // frühe 0.04: Waffen waren viel teurer
    for (const i of game.islands) if (i.shopWeapon) i.shopWeapon.price = weaponPrice(islandArea(i), i.shopWeapon.weapon);
    game.cheapWeapons = true;
  }
  if (!game.goodIncome) {         // frühe 0.04: Gebiete brachten viel weniger ein
    const before = { ocean: 20e3, grand: 60e3, newWorld: 150e3 };
    for (const i of game.islands) if (i.own) i.own.rate = Math.round(i.own.rate * TERRITORY_INCOME[islandArea(i)] / before[islandArea(i)] / 1000) * 1000;
    game.goodIncome = true;
  }
  if (game.log && game.log.sea === 1) game.log = null;
  emit('game', game);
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
