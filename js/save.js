// ---------- Spielstände: 3 Slots im localStorage des Browsers ----------
// Ein Spielstand ist ein einziges Objekt. Was hier drinsteht, wird automatisch gemerkt:
//   { version, map, savedAt, ship: {x, y}, crew: { name, members: [{ name, atk, role, haki, fruit, weapon? }], deckhands: { count, atk } }, islands: [...], log, berry, shipLevel, ships, occupied, powersAround, powersLost, newPrices, poneglyphPowers, haki, fruits, inventory, potions, income, emperors, armed, cheapWeapons, goodIncome, cleared, training, newWorldOccupied, roles, redPoneglyphs, marines, respawn, wanted, hunt, empires, newWorldSeen?, treasure?, over?, ancestors, generation, divisions, supplied, guardsMoved?, legends, legendSea, rumourLuck }
// log ist der Log Pose: { sea, route, step } = nächste Insel, oder null (siehe js/game.js).
// members[0] ist der Main Character.
// Inseln bekommen services und people erst, wenn man sie zum ersten Mal ansieht (js/island.js).
const SLOTS = 3;
const MAP_FORMAT = 5;      // hochzählen, wenn sich die Karte ändert, und in upgradeGame() umrechnen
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

// ---------- Bis 0.041 war die Karte 201 x 153 Tiles groß ----------
// Alles behält seinen Platz im Verhältnis zum Meer, dazwischen kommen neue Inseln und Schiffe dazu.
function enlargeMap(game) {
  const OLD = { w: 201, h: 153, cx: 100, cy: 76, red: 4, grand: 10, belt: 13, edge: 5, length: 6, lanes: [-8, -3, 3, 8] };
  const scale = (v, a0, a1, b0, b1) => Math.round(b0 + (Math.max(a0, Math.min(a1, v)) - a0) / (a1 - a0) * (b1 - b0));
  const spread = ({ x, y }) => {
    const east = x > OLD.cx, dx = Math.abs(x - OLD.cx), dy = Math.abs(y - OLD.cy);
    if (dx <= OLD.red) return { x: CX, y: CY };                                            // in der Strömung, auch ganz am Anfang der Durchfahrt
    if (dy > OLD.belt) return {
      x: east ? scale(x, OLD.cx + OLD.red + 1, OLD.w - 2, CX + RED_HALF + 2, MAP_W - 4) : scale(x, 1, OLD.cx - OLD.red - 1, 1, CX - RED_HALF - 4),
      y: y > OLD.cy ? scale(y, OLD.cy + OLD.belt + 1, OLD.h - 2, CY + BELT + 2, MAP_H - 4) : scale(y, 1, OLD.cy - OLD.belt - 1, 1, CY - BELT - 4),
    };
    if (dx > OLD.cx - OLD.edge) return { x: east ? MAP_W - (OLD.w - x) : x, y: CY };       // im Tunnel
    return { x: east ? scale(x, OLD.cx + OLD.red + 1, OLD.w - OLD.edge - 1, SEA_START[0], GATE_X) : scale(x, OLD.edge, OLD.cx - OLD.red - 1, SEA_START[1], FINAL_X),
      y: scale(y, OLD.cy - OLD.grand, OLD.cy + OLD.grand, CY - GRAND_HALF, CY + GRAND_HALF - 1) };
  };
  const { islands, ship } = game, hull = shipTiles(ship.x, ship.y, SHIPS[game.shipLevel || 0]);
  const docked = islands.find(i => islandTiles(i).some(([a, b]) => hull.some(([x, y]) => x === a && y === b)));
  game.sightings = game.maps = undefined;      // Schatzkarten passen nicht mehr
  const offset = docked && [ship.x - docked.x, ship.y - docked.y];
  const names = new Set(islands.map(i => i.name)), fixed = { gate: [GATE_X, CY], deep: [MAP_W - 3, CY], final: [FINAL_X, CY] };
  for (const i of islands) {
    if (i.kind) [i.x, i.y] = fixed[i.kind];
    else if (i.route !== undefined) [i.x, i.y] = routeSpot(i.sea, ROUTE_LANES[i.route], i.step);
    else Object.assign(i, spread(i));
  }
  if (offset) game.ship = { x: docked.x + offset[0], y: docked.y + offset[1] };
  else game.ship = spread(ship);

  // Fehlende Inseln: in den Ozeanen bis zur neuen Anzahl, auf den Routen die letzten
  const under = i => islandTiles(i).some(([x, y]) => Math.abs(x - game.ship.x) <= 2 && Math.abs(y - game.ship.y) <= 2);
  const count = {};
  for (const i of islands) if (islandArea(i) === 'ocean') count[regionName(i.x, i.y)] = (count[regionName(i.x, i.y)] || 0) + 1;
  for (const i of generateOceanIslands(names)) {
    const sea = regionName(i.x, i.y);
    if ((count[sea] || 0) >= ISLANDS_PER_OCEAN || isCrowded(islands, i.x, i.y) || under(i)) continue;
    islands.push(i);
    count[sea] = (count[sea] || 0) + 1;
  }
  const fresh = [];
  for (const i of generateGrandLineIslands(names))
    if (!islands.some(old => i.kind ? old.kind === i.kind : old.sea === i.sea && old.route === i.route && old.step === i.step)) fresh.push(i);
  islands.push(...fresh);
  // Wer nach der sechsten Insel zum Ende unterwegs war, bekommt die neuen Inseln noch dazu
  const { log } = game;
  if (log && (log.step > OLD.length || log.step === OLD.length && islands.find(i => i.kind === 'gate').visited)) log.step += ROUTE_LENGTH - OLD.length;
  if (log && !docked && Math.abs(ship.y - OLD.cy) <= OLD.grand && ship.x > OLD.cx + OLD.red && ship.x < OLD.w - OLD.edge) {      // kurz vor die nächste Insel
    const next = log.step < ROUTE_LENGTH ? islands.find(i => i.sea === log.sea && i.route === log.route && i.step === log.step) : { x: GATE_X, y: CY };
    game.ship = { x: Math.max(SEA_START[0], next.x - 7), y: next.y };
  }
  if (!game.ships) return;

  const { blocked, block } = shipBlocker(islands, [], game.ship), usedNames = new Set([...game.ships, ...islands.flatMap(i => i.enemy || [])].map(p => p.name));
  const isFree = (x, y, water) => shipTiles(x, y, SHIPS[2]).every(([a, b]) => inMap(a, b) && world[key(a, b)] === water && !blocked.has(key(a, b)));
  game.ships = game.ships.filter(s => {
    const region = SHIP_REGIONS.find(r => inRegion(r, spread(s))) || SHIP_REGIONS[0];
    let { x, y } = spread(s);
    for (let tries = 0; tries < 2000 && !isFree(x, y, region.water); tries++) { x = randInt(region.x0, region.x1); y = randInt(region.y0, region.y1); }
    if (!isFree(x, y, region.water)) return false;
    Object.assign(s, { x, y });
    shipTiles(x, y, SHIPS[s.level]).forEach(block);
    return true;
  });
  for (const region of SHIP_REGIONS)
    for (let n = game.ships.filter(s => inRegion(region, s)).length; n < region.count; n++) {
      const s = placeShip(region, blocked, usedNames, 3000);
      if (!s) break;
      shipTiles(s.x, s.y, SHIPS[s.level]).forEach(block);
      game.ships.push(s);
    }
  // Die New World ist komplett besetzt, das gilt auch für neue Inseln dort
  if (game.newWorldOccupied) occupyIslands(islands, game.ships, game.ship, true);
  for (const i of fresh) if (islandArea(i) === 'grand' && !i.kind && Math.random() < OCCUPIED_CHANCE)
    i.enemy = randomPirates('grand', i.step / (ROUTE_LENGTH - 1), islandShape(i).length > 1 ? 1 : 0, usedNames);
}

// Bringt Spielstände aus älteren Versionen auf den aktuellen Stand
function upgradeGame(game) {
  if (!game.map) {
    // Bis 0.011 war die Grand Line 12 Tiles schmaler: Zeilen 63 bis 77 samt Calm Belt, Süden ab 78
    const inBelt = y => y >= 63 && y <= 77;
    const shift = p => { if (p.y > 77) p.y += 12; };
    game.islands = game.islands.filter(i => !inBelt(i.y));
    game.islands.forEach(shift);
    if (inBelt(game.ship.y)) game.ship = { x: 107, y: 76 };     // war schon auf der Grand Line, die Inseln dort kommen unten dazu
    else shift(game.ship);
    // stand in der Einfahrt: davor absetzen, damit die Nachfrage kommt
    if (Math.abs(game.ship.x - 100) <= 4) game.ship.x = 95;
    game.log = null;
    game.map = 3;
  }
  if (game.map === 2) {      // frühe 0.02
    game.log = null;         // Route neu wählen, der alte Log Pose konnte unbemerkt wechseln
    game.map = 3;
  }
  const oldMap = game.map;
  if (game.map < 5) { enlargeMap(game); game.map = 5; }
  if (oldMap === 3) {        // bis 0.02 waren alle Inseln ein Tile groß und es gab kein Geld
    for (const i of game.islands)
      if (!i.kind && !i.tiles && !isCrowded(game.islands.filter(other => other !== i), i.x, i.y)) i.tiles = randomShape();
    game.berry = randomBerry();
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
