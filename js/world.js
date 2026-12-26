// ---------- Terrain (für alle Spielstände gleich) ----------
const CX = (MAP_W - 1) / 2, CY = (MAP_H - 1) / 2;
const BELT = GRAND_HALF + CALM;      // Abstand Mitte -> äußerer Rand des Calm Belts

function terrainAt(x, y) {
  const dx = Math.abs(x - CX), dy = Math.abs(y - CY);
  if (dx <= RED_HALF) {
    // Durchfahrt: senkrechter Kanal, Zufahrten von allen 4 Ozeanen, Ausfahrten zur Grand Line
    const channel = dx <= 1 && dy <= BELT + 3;
    const oceanGate = dy > BELT && dy <= BELT + 3;
    const grandGate = dy <= 1;
    return channel || oceanGate || grandGate ? PASS : RED;
  }
  if (dy <= GRAND_HALF) return GRAND;
  if (dy <= BELT) return CALM_BELT;
  return OCEAN;
}
const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
const key = (x, y) => y * MAP_W + x;
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = list => list[randInt(0, list.length - 1)];

const world = new Uint8Array(MAP_W * MAP_H);
for (let y = 0; y < MAP_H; y++)
  for (let x = 0; x < MAP_W; x++) world[key(x, y)] = terrainAt(x, y);

function regionName(x, y) {
  const t = world[key(x, y)];
  if (t === GRAND) return NAMES.grand;
  if (t === PASS) return NAMES.pass;
  return NAMES[(y < CY ? 'n' : 's') + (x < CX ? 'w' : 'e')];
}

// ---------- Inseln und Startpunkt (für jeden Spielstand neu ausgewürfelt) ----------
function randomIslandName() {
  const r = Math.random();
  if (r < .3) return pick(ISLAND_SINGLE);
  if (r < .4) return 'Isle of ' + pick(ISLAND_OF);
  return pick(ISLAND_FRONT) + ' ' + pick(ISLAND_BACK);
}

// Liefert [{ x, y, name }, ...], jeder Name kommt nur einmal vor
function generateIslands() {
  const islands = [], usedNames = new Set();
  function place(count, x0, x1, y0, y1) {
    let placed = 0;
    for (let tries = 0; placed < count && tries < 5000; tries++) {
      const x = randInt(x0, x1), y = randInt(y0, y1);
      if (islands.some(i => Math.abs(i.x - x) < ISLAND_GAP && Math.abs(i.y - y) < ISLAND_GAP)) continue;
      let name;
      do name = randomIslandName(); while (usedNames.has(name));
      usedNames.add(name);
      islands.push({ x, y, name });
      placed++;
    }
  }
  const west = [1, CX - RED_HALF - 2], east = [CX + RED_HALF + 2, MAP_W - 2];
  const north = [1, CY - BELT - 2], south = [CY + BELT + 2, MAP_H - 2];
  for (const xs of [west, east]) {
    for (const ys of [north, south]) place(ISLANDS_PER_OCEAN, ...xs, ...ys);
    place(ISLANDS_GRAND_LINE / 2, ...xs, CY - GRAND_HALF, CY + GRAND_HALF);
  }
  return islands;
}

function randomStart(islands) {
  let x, y;
  do {
    x = randInt(0, MAP_W - 1);
    y = randInt(0, MAP_H - 1);
  } while (world[key(x, y)] !== OCEAN || islands.some(i => i.x === x && i.y === y));
  return { x, y };
}
