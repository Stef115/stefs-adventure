// ---------- Fremde Schiffe: stehen auf der Karte und lassen sich ansehen ----------
// { x, y, level, name, crew: [{ name, atk, haki, fruit }], berry, lostAtk? }, (x, y) ist die linke obere Ecke, level wie in SHIPS.
// crew[0] ist der Captain und hat die meiste ATK.
// Eine eingenommene Insel hat unter enemy dasselbe ohne Position und level.
// lostAtk: ATK der eigenen Crew bei der letzten Niederlage gegen diese Piraten.
function shipBerry(area) {
  const [min, max] = SHIP_BERRY[area];
  return Math.round((min + (max - min) * Math.random() ** BERRY_RARITY) / 1000) * 1000;
}

function randomPirates(area, progress, level, usedNames) {
  const range = atkRange(area, progress);
  const crew = Array.from({ length: randInt(...SHIP_CREW[level]) }, () => randomFighter(area, range));
  crew.sort((a, b) => fullAtk(b) - fullAtk(a));
  let name;
  do name = `${pick(PIRATES_FRONT)} ${pick(PIRATES_BACK)} Pirates`; while (usedNames.has(name));
  usedNames.add(name);
  return { name, crew, berry: shipBerry(area) };
}

// Verteilt Schiffe mit Abstand zu Inseln, zueinander und zum Spieler
function generateShips(islands, player) {
  const ships = [], usedNames = new Set();
  const blocked = new Set();
  const block = (x, y) => {
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) blocked.add(key(x + dx, y + dy));
  };
  islands.forEach(i => islandTiles(i).forEach(([x, y]) => block(x, y)));
  block(player.x, player.y);

  function place(count, area, water, x0, x1, y0, y1) {
    for (let tries = 0, placed = 0; placed < count && tries < 5000; tries++) {
      const x = randInt(x0, x1), y = randInt(y0, y1);
      const ship = shipTiles(x, y, SHIPS[2]);          // Platz für das größte Schiff prüfen
      if (!ship.every(([a, b]) => inMap(a, b) && world[key(a, b)] === water && !blocked.has(key(a, b)))) continue;
      const level = pick(SHIP_TYPES[area]);
      const made = { x, y, level, ...randomPirates(area, (x - x0) / (x1 - x0), level, usedNames) };
      shipTiles(x, y, SHIPS[made.level]).forEach(([a, b]) => block(a, b));
      ships.push(made);
      placed++;
    }
  }
  // Einfahrten, Tunnel und Startpunkte der Routen bleiben frei
  for (const [x0, x1] of [[0, CX - RED_HALF - 5], [CX + RED_HALF + 4, MAP_W - 1]])
    for (const [y0, y1] of [[0, CY - BELT - 1], [CY + BELT + 1, MAP_H - 1]]) place(SHIPS_PER_OCEAN, 'ocean', OCEAN, x0, x1, y0, y1);
  place(SHIPS_PER_GRAND_HALF, 'grand', GRAND, SEA_START[0] + 6, GATE_X - 5, CY - GRAND_HALF, CY + GRAND_HALF);
  place(SHIPS_PER_GRAND_HALF, 'newWorld', GRAND, SEA_START[1] + 6, FINAL_X - 5, CY - GRAND_HALF, CY + GRAND_HALF);
  return ships;
}

// Piraten nehmen zufällig Inseln ein, aber nie die drei festen und keine, die der Spieler schon kennt
function occupyIslands(islands, ships, player) {
  const usedNames = new Set(ships.map(s => s.name));
  for (const island of islands) {
    if (island.kind || island.services || Math.random() >= OCCUPIED_CHANCE) continue;
    if (islandTiles(island).some(([x, y]) => x === player.x && y === player.y)) continue;
    const area = islandArea(island);
    const size = islandShape(island).length;
    const level = size === 1 ? 0 : size === 4 && area !== 'ocean' ? 2 : 1;
    island.enemy = randomPirates(area, island.route === undefined ? 0 : island.step / (ROUTE_LENGTH - 1), level, usedNames);
  }
}

// ---------- Inhalt des Fensters: fremdes Schiff oder eingenommene Insel ----------
function pirateInfo(place) {
  const pirates = piratesAt(place);
  const list = element('ul', 'members');
  list.append(...pirates.crew.map((member, n) => memberRow(member, n === 0)));
  const type = place.crew ? ` (${SHIPS[place.level].name})` : '';
  const members = element('div', 'label', `Members: ${pirates.crew.length}${type}`);
  const home = place.crew ? [] : [element('p', '', `Home advantage: ${defenseAtk(place)} ATK in battle`)];
  return [...crewStats(pirates.berry, sumAtk(pirates.crew)), ...home, ...battleOffer(place), members, list];
}
function renderShipInfo(ship) {
  $('placeInfo').replaceChildren(...pirateInfo(ship));
}

// Wer das Angebot beim Hinfahren abgelehnt hat, kann es sich hier noch anders überlegen
function battleOffer(place) {
  if (!canBattle(place)) return [element('p', 'warning', `They beat you. Come back when your crew has more than ${piratesAt(place).lostAtk} ATK.`)];
  if (placeUnderShip() !== place) return [element('p', '', 'Sail here to attack.')];
  const deal = element('div', 'deal');
  deal.append(button('Attack', true, () => askForBattle(place)));
  return [deal];
}
