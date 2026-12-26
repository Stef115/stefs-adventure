// ---------- Spielstände: 3 Slots im localStorage des Browsers ----------
// Ein Spielstand ist ein einziges Objekt. Was hier drinsteht, wird automatisch gemerkt:
//   { version, savedAt, ship: {x, y}, crew: { name, members: [{ name }] }, islands: [{ x, y, name }] }
// members[0] ist der Main Character.
const SLOTS = 3;
const slotKey = slot => 'stefs-adventure-slot-' + slot;

function newGame(crewName, characterName) {
  const islands = generateIslands();
  return {
    version: VERSION,
    savedAt: Date.now(),
    ship: randomStart(islands),
    crew: { name: crewName, members: [{ name: characterName }] },
    islands,
  };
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
    return isValidGame(game) ? { status: 'ok', game } : { status: 'broken' };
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
