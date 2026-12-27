// ---------- Fremde Schiffe: stehen auf der Karte und lassen sich ansehen ----------
// { x, y, level, name, crew: [{ name, atk, haki, fruit }], berry, lostAtk? }, (x, y) ist die linke obere Ecke, level wie in SHIPS.
// crew[0] ist der Captain und hat die meiste ATK.
// Eine eingenommene Insel hat unter enemy dasselbe ohne Position und level.
// faction: 'marines' für die Marine, sonst sind es Piraten. Bis auf Name, Farbe und Texte ist alles gleich.
// lostAtk: ATK der eigenen Crew bei der letzten Niederlage gegen diese Piraten.
function shipBerry(area) {
  const [min, max] = SHIP_BERRY[area];
  return Math.round((min + (max - min) * Math.random() ** BERRY_RARITY) / 1000) * 1000;
}

const isMarine = place => piratesAt(place)?.faction === 'marines';
function randomCrewName(faction, usedNames) {
  let name;
  do name = faction === 'marines' ? `${pick(MARINES_FRONT)} ${pick(MARINES_BACK)} Marines` : `${pick(PIRATES_FRONT)} ${pick(PIRATES_BACK)} Pirates`;
  while (usedNames.has(name));
  usedNames.add(name);
  return name;
}
const randomFaction = () => Math.random() < MARINE_CHANCE ? 'marines' : 'pirates';

function randomPirates(area, progress, level, usedNames, faction = randomFaction()) {
  const range = atkRange(area, progress);
  const crew = Array.from({ length: randInt(...SHIP_CREW[level]) }, () => randomFighter(area, range));
  if (faction !== 'marines') armSome(crew);        // von der Marine kommt niemand mit, also auch keine Waffe
  crew.sort((a, b) => fullAtk(b) - fullAtk(a));
  return { name: randomCrewName(faction, usedNames), faction, crew, berry: shipBerry(area) };
}

// Gebiete mit eigenen Schiffen. Einfahrten, Tunnel und Startpunkte der Routen bleiben frei.
const SHIP_REGIONS = [
  ...[[0, CX - RED_HALF - 5], [CX + RED_HALF + 4, MAP_W - 1]].flatMap(([x0, x1]) =>
    [[0, CY - BELT - 1], [CY + BELT + 1, MAP_H - 1]].map(([y0, y1]) => ({ count: SHIPS_PER_OCEAN, area: 'ocean', water: OCEAN, x0, x1, y0, y1 }))),
  ...[['grand', SEA_START[0] + 6, GATE_X - 5], ['newWorld', SEA_START[1] + 6, FINAL_X - 5]].map(([area, x0, x1]) =>
    ({ count: SHIPS_PER_GRAND_HALF, area, water: GRAND, x0, x1, y0: CY - GRAND_HALF, y1: CY + GRAND_HALF })),
];
const inRegion = ({ x0, x1, y0, y1 }, { x, y }) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

// Tiles, auf denen kein neues Schiff stehen darf: Inseln, Schiffe und Spieler samt Abstand
function shipBlocker(islands, ships, player) {
  const blocked = new Set();
  const block = ([x, y]) => {
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) blocked.add(key(x + dx, y + dy));
  };
  islands.forEach(i => islandTiles(i).forEach(block));
  ships.forEach(s => shipTiles(s.x, s.y, SHIPS[s.level]).forEach(block));
  block([player.x, player.y]);
  tuned('blockedTiles', []).forEach(block);
  return { blocked, block };
}
// Sucht einen freien Platz im Gebiet und würfelt dort ein Schiff aus (null = nichts gefunden)
function placeShip({ area, water, x0, x1, y0, y1 }, blocked, usedNames, tries, isAllowed = () => true, faction) {
  while (tries-- > 0) {
    const x = randInt(x0, x1), y = randInt(y0, y1);
    // Platz für das größte Schiff prüfen
    if (!isAllowed(x, y) || !shipTiles(x, y, SHIPS[2]).every(([a, b]) => inMap(a, b) && world[key(a, b)] === water && !blocked.has(key(a, b)))) continue;
    const level = pick(SHIP_TYPES[area]);
    const ship = { x, y, level, ...randomPirates(area, (x - x0) / (x1 - x0), level, usedNames, faction) };
    if (isMarine(ship)) ship.berry = 0;          // Geld gibt es nur auf Marinebasen
    return ship;
  }
  return null;
}
// Verteilt Schiffe mit Abstand zu Inseln, zueinander und zum Spieler
function generateShips(islands, player) {
  const ships = [], usedNames = new Set(), { blocked, block } = shipBlocker(islands, [], player);
  for (const region of SHIP_REGIONS)
    for (let n = 0; n < region.count; n++) {
      const ship = placeShip(region, blocked, usedNames, 5000);
      if (!ship) break;
      shipTiles(ship.x, ship.y, SHIPS[ship.level]).forEach(block);
      ships.push(ship);
    }
  return ships;
}

// ---------- Nachschub: besiegte Schiffe und angeheuerte Leute werden mit der Zeit ersetzt ----------
// Zählt nur Spielzeit. Nur im Meer des Spielers, denn in die anderen kommt er oft gar nicht mehr zurück.
let respawnAt = 0;                  // Zeitpunkt des letzten Aufrufs
function tickRespawns(now) {
  const passed = Math.min(1000, Math.max(0, now - respawnAt));      // Pausen im Hintergrund zählen nicht mit
  respawnAt = now;
  if (game.wanted && !hasPoneglyph('hideout')) game.hunt -= passed;      // im Versteck steht die Uhr
  tickIncome(now, passed);
  emit('tick', passed, now);
  const respawns = { ship: returnShip, people: returnPerson, attack: attackTerritory };
  for (const type in respawns) {
    game.respawn[type] -= passed;
    if (game.respawn[type] > 0) continue;
    game.respawn[type] = respawns[type]() ? randInt(...RESPAWN_MS[type]) : RESPAWN_RETRY_MS;
  }
}
// Beide geben false zurück, wenn es gerade nicht geklappt hat. Fehlt nichts, läuft die Zeit einfach neu an.
function returnShip() {
  const region = currentRegion();
  if (!region || game.ships.filter(s => inRegion(region, s)).length >= region.count) return true;
  const { blocked } = shipBlocker(game.islands, game.ships, game.ship);
  // Nicht vor den Augen des Spielers auftauchen
  const farX = Math.ceil(innerWidth / TILE / 2) + 3, farY = Math.ceil(innerHeight / TILE / 2) + 4;      // auch ohne Zoom außer Sicht
  const ship = placeShip(region, blocked, usedCrewNames(), 500, (x, y) => Math.abs(x - game.ship.x) > farX || Math.abs(y - game.ship.y) > farY);
  if (!ship) return false;
  addShip(tuned('newShip', ship));
  return true;
}
function returnPerson() {
  const here = placeUnderShip();
  const free = game.islands.filter(i => i !== here && i !== shownPlace && i.visited && !i.enemy && inMySea(i)
    && i.services?.includes('people') && i.people.length < maxPeople(i));
  if (!free.length) return true;
  const island = pick(free);
  island.people.push(randomPerson(island));
  island.newPeople = (island.newPeople || 0) + 1;
  unsaved = true;
  drawMiniBase();
  return true;
}

// Piraten nehmen zufällig Inseln ein, aber keine, die der Spieler schon kennt. In der New World gehört ihnen alles,
// auch die letzte Insel. Bubblegrove und Merrow Deep bleiben immer frei.
function occupyIslands(islands, ships, player, onlyNewWorld = false) {
  const usedNames = new Set([...ships, ...islands.flatMap(i => i.enemy || [])].map(p => p.name));
  for (const island of islands) {
    const area = islandArea(island);
    if (island.visited || island.enemy || (island.kind && island.kind !== 'final')) continue;
    if (area !== 'newWorld' && (onlyNewWorld || island.services || Math.random() >= OCCUPIED_CHANCE)) continue;
    if (islandTiles(island).some(([x, y]) => x === player.x && y === player.y)) continue;
    const size = islandShape(island).length;
    const level = island.kind ? 2 : size === 1 ? 0 : size >= 4 && area !== 'ocean' ? 2 : 1;
    island.enemy = randomPirates(area, island.kind ? 1 : island.route === undefined ? 0 : island.step / (ROUTE_LENGTH - 1), level, usedNames);
  }
}

// ---------- Inhalt des Fensters: fremdes Schiff oder eingenommene Insel ----------
function pirateInfo(place) {
  const pirates = piratesAt(place);
  const list = element('ul', 'members');
  list.append(...pirates.crew.map((member, n) => memberRow(member, n === 0, isMarine(place))));
  const type = place.crew ? ` (${SHIPS[place.level].name})` : '';
  const members = element('div', 'label', `Members: ${pirates.crew.length}${type}`);
  const home = place.crew || place.own ? [] : [element('p', '', `Home advantage: ${defenseAtk(place).toLocaleString('en-US')} ATK in battle`)];
  return [...crewStats(pirates.berry, sumAtk(pirates.crew), isMarine(place) ? 0 : sumBounty(pirates.crew)), ...home, ...threatBox(place), ...battleOffer(place), members, list];
}
function renderShipInfo(ship) {
  $('placeInfo').replaceChildren(...pirateInfo(ship));
}

// Wer das Angebot beim Hinfahren abgelehnt hat, kann es sich hier noch anders überlegen
function battleOffer(place) {
  if (!canBattle(place)) return [element('p', 'warning', `They beat you. ${rematchText(piratesAt(place))}`)];
  if (placeUnderShip() !== place) return [element('p', '', 'Sail here to attack.')];
  const deal = element('div', 'deal');
  deal.append(button('Attack', true, () => askForBattle(place)));
  return [deal];
}
