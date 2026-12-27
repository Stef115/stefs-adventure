// ---------- Spielstände als Datei sichern und wieder laden ----------
const MAX_IMPORT_SIZE = 5e6;         // Bytes, ein normaler Spielstand hat weit unter 1 MB

// saved fehlt bei Spielständen, die sich nicht lesen lassen
function exportSlot(slot, saved) {
  const text = localStorage.getItem(slotKey(slot));
  if (text) exportText(text, saved);
}
function exportText(text, saved) {
  const crew = (saved?.crew.name || 'unreadable').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'crew';
  const date = new Date(saved?.savedAt || Date.now()), two = n => String(n).padStart(2, '0');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = `stefs-adventure-${crew}-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60e3);
  showToast('Your save has been exported to your downloads.');
}

function importSlot(slot) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    const text = file.size > MAX_IMPORT_SIZE ? '' : await file.text().catch(() => '');
    if (game) return;                // inzwischen läuft schon ein Spiel
    showToast(importText(slot, text), 6000);
    renderSlots();
  };
  input.click();
}
// Schreibt erst in den Slot, wenn alles geprüft ist. Gibt die Meldung für den Spieler zurück.
function importText(slot, text) {
  let saved;
  try {
    saved = JSON.parse(text);
    if (!isValidGame(saved)) throw 0;
    // Versionen sind Dezimalzahlen: 0.011 < 0.02 < 0.041
    if (parseFloat(saved.version) > parseFloat(VERSION) || saved.map > MAP_FORMAT)
      return `This save is from a newer version (${parseFloat(saved.version) || 'unknown'}). Update your game first.`;
    saved = upgradeGame(saved);
    if (!isCompleteGame(saved)) throw 0;
  } catch {
    return 'This file is not a working save. Nothing was changed.';
  }
  return writeSlot(slot, saved) ? `Save imported: ${saved.crew.name}` : 'Your browser could not store this save. Nothing was changed.';
}

// Genauer als isValidGame, denn eine Datei kann von überall kommen: alles, was das Spiel beim Start sofort braucht
function isCompleteGame(g) {
  const num = n => Number.isFinite(n) && n >= 0, text = t => typeof t === 'string', list = Array.isArray;
  const on = p => Number.isInteger(p.x) && Number.isInteger(p.y) && inMap(p.x, p.y);
  const weapon = w => text(w.name) && num(w.atk);
  const person = p => !!p && text(p.name) && num(p.atk) && (!p.haki || list(p.haki) && p.haki.every(h => Object.hasOwn(HAKI_NAMES, h)))
    && (!p.fruit || Object.hasOwn(FRUITS, p.fruit)) && (!p.role || Object.hasOwn(ROLES, p.role)) && (!p.weapon || weapon(p.weapon));
  const people = l => list(l) && l.every(person);
  const pirates = e => text(e.name) && people(e.crew) && e.crew.length > 0 && num(e.berry);
  const tier = d => !!d && num(d.count) && num(d.atk);
  const own = o => num(o.rate) && !!o.guards && people(o.guards.members) && tier(o.guards.deckhands);
  return people(g.crew.members) && tier(g.crew.deckhands) && num(g.berry) && !!SHIPS[g.shipLevel]
    && list(g.inventory) && g.inventory.every(i => !!i && (i.weapon ? weapon(i.weapon) : Object.hasOwn(FRUITS, i.fruit)))
    && list(g.ships) && g.ships.every(s => on(s) && !!SHIPS[s.level] && pirates(s))
    && g.islands.every(i => on(i) && text(i.name) && (!i.enemy || pirates(i.enemy)) && (!i.own || own(i.own))
      && (!i.services || list(i.services) && i.services.every(s => Object.hasOwn(SERVICE_NAMES, s)) && people(i.people)))
    && ['gate', 'deep', 'final'].every(kind => g.islands.some(i => i.kind === kind))
    && [0, 1].every(sea => ROUTE_LANES.every((_, route) => Array.from({ length: ROUTE_LENGTH }).every((_, step) => g.islands.some(i => i.sea === sea && i.route === route && i.step === step))))
    && saveChecks.every(check => check(g, { num, text, list, on, weapon, person, people, pirates }));
}
