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
  // Rückseite der Red Line: am linken und rechten Kartenrand, mit Tunnel darunter
  if (dx > CX - EDGE_RED && dy <= BELT) return dy <= 1 ? TUNNEL : RED;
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

// Die zwei Hälften der Grand Line: 0 = rechts der Red Line (zuerst), 1 = New World links davon
const seaAt = x => (x > CX ? 0 : 1);
const SEA_START = [CX + RED_HALF + 1, EDGE_RED];     // x, an dem die Routen beginnen
const DRIFT_END = SEA_START[0] + 2;                  // bis hierhin trägt einen die Strömung
const GATE_X = MAP_W - EDGE_RED - 1;                  // direkt vor dem Tunnel am rechten Rand
const FINAL_X = CX - RED_HALF - 1;                   // direkt vor der mittleren Red Line

function regionName(x, y) {
  const t = world[key(x, y)];
  if (t === GRAND) return seaAt(x) === 0 ? NAMES.grand : NAMES.newWorld;
  if (t === PASS) return NAMES.pass;
  if (t === TUNNEL) return NAMES.deep;
  return NAMES[(y < CY ? 'n' : 's') + (x < CX ? 'w' : 'e')];
}

// ---------- Inselform: 1 bis 4 zusammenhängende Tiles in einem 2x2-Feld, große Inseln haben 3x2 oder 2x3 ----------
// Gespeichert als Abstände zum Haupt-Tile (x, y) der Insel, z. B. [[0, 0], [1, 0]]
function randomShape() {
  const ring = [[0, 0], [1, 0], [1, 1], [0, 1]];       // im Kreis, Nachbarn hängen also zusammen
  const start = randInt(0, 3), size = pick(ISLAND_SIZES);
  if (size === 6) {
    const wide = Math.random() < .5;
    return Array.from({ length: 6 }, (_, n) => wide ? [n % 3, Math.floor(n / 3)] : [n % 2, Math.floor(n / 2)]);
  }
  const tiles = Array.from({ length: size }, (_, n) => ring[(start + n) % 4]);
  const [ox, oy] = tiles[0];
  return tiles.map(([x, y]) => [x - ox, y - oy]);
}
const islandShape = i => i.tiles || [[0, 0]];
const islandTiles = i => islandShape(i).map(([dx, dy]) => [i.x + dx, i.y + dy]);
// Umriss in Tiles: linke obere Ecke und Größe
function islandBox(i) {
  const xs = islandTiles(i).map(t => t[0]), ys = islandTiles(i).map(t => t[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
}
// Mitte der Insel in Tile-Koordinaten (bei einem Tile genau x, y)
function islandCenter(i) {
  const { x, y, w, h } = islandBox(i);
  return [x + (w - 1) / 2, y + (h - 1) / 2];
}
const isCrowded = (islands, x, y) => islands.some(i => Math.abs(i.x - x) < ISLAND_GAP && Math.abs(i.y - y) < ISLAND_GAP);

// ---------- Inseln und Startpunkt (für jeden Spielstand neu ausgewürfelt) ----------
function randomIslandName(usedNames) {
  let name;
  do {
    const r = Math.random();
    if (r < .3) name = pick(ISLAND_SINGLE);
    else if (r < .4) name = 'Isle of ' + pick(ISLAND_OF);
    else name = pick(ISLAND_FRONT) + ' ' + pick(ISLAND_BACK);
  } while (usedNames.has(name));
  usedNames.add(name);
  return name;
}

// Ozeaninseln: [{ x, y, tiles, name }, ...]
function generateOceanIslands(usedNames) {
  const islands = [];
  for (const [x0, x1] of [[1, CX - RED_HALF - 3], [CX + RED_HALF + 2, MAP_W - 3]])
    for (const [y0, y1] of [[1, CY - BELT - 3], [CY + BELT + 2, MAP_H - 3]]) {
      let placed = 0;
      for (let tries = 0; placed < ISLANDS_PER_OCEAN && tries < 5000; tries++) {
        const x = randInt(x0, x1), y = randInt(y0, y1);
        if (isCrowded(islands, x, y)) continue;
        islands.push({ x, y, tiles: randomShape(), name: randomIslandName(usedNames) });
        placed++;
      }
    }
  return islands;
}

const routeSpot = (sea, lane, step) => [SEA_START[sea] + 10 + step * ROUTE_STEP + randInt(-2, 2), CY + lane + randInt(-1, 1)];
// Inseln der Grand Line liegen auf Routen: { x, y, tiles, name, sea, route, step }
// Dazu feste Inseln mit kind: 'gate' (Ende der ersten Hälfte), 'deep' (im Tunnel), 'final' (Ende der New World)
function generateGrandLineIslands(usedNames) {
  const islands = [];
  for (const sea of [0, 1])
    ROUTE_LANES.forEach((lane, route) => {
      for (let step = 0; step < ROUTE_LENGTH; step++) {
        let x, y;
        do {
          [x, y] = routeSpot(sea, lane, step);
        } while (isCrowded(islands, x, y));
        islands.push({ x, y, tiles: randomShape(), name: randomIslandName(usedNames), sea, route, step });
      }
    });
  islands.push(
    { x: GATE_X, y: CY, name: NAMES.gate, kind: 'gate' },
    { x: MAP_W - 3, y: CY, name: NAMES.deep, kind: 'deep' },
    { x: FINAL_X, y: CY, name: NAMES.final, kind: 'final' },
  );
  return islands;
}

function randomStart(islands) {
  let x, y;
  do {
    x = randInt(0, MAP_W - 1);
    y = randInt(0, MAP_H - 1);
  } while (world[key(x, y)] !== OCEAN || islands.some(i => islandTiles(i).some(([a, b]) => a === x && b === y)));
  return { x, y };
}
