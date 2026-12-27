// ---------- Fenster, Meldungen und Hauptmenü ----------
const $ = id => document.getElementById(id);
$('version').textContent = 'v' + VERSION;

// Meldung unten, z. B. wenn der Weg versperrt ist
function showMessage(text) {
  $('msg').textContent = text;
  $('msg').hidden = !text;
}

// Kurzes Pop-up oben, verschwindet von selbst. Kommen mehrere Meldungen kurz nacheinander, stehen sie untereinander,
// damit keine eine andere verdeckt. Was nicht mehr hinpasst, wartet, bis Platz ist. Geht ein Fenster auf, warten sie, bis es wieder zu ist.
const TOASTS_MAX = 3, TOASTS_WAITING = 5;
let toasts = [];                 // [{ text, ms, line, timer }], die neueste zuletzt, line.hidden = wartet noch
const waitingToasts = () => toasts.filter(t => t.line.hidden), toastsFull = () => toasts.length - waitingToasts().length >= TOASTS_MAX;
function showToast(text, ms = 3500) {
  for (const old of toasts.filter(t => t.text === text)) removeToast(old);
  const line = document.createElement('p'), toast = { text, line, ms: ms + 1500 * (toasts.length - waitingToasts().length) };      // mehr zu lesen, mehr Zeit
  line.textContent = text;
  line.hidden = true;
  $('toast').append(line);
  toasts.push(toast);
  if (!toastsFull()) startToast(toast);
  else if (waitingToasts().length > TOASTS_WAITING) removeToast(waitingToasts()[0]);
  liftToasts();
}
function startToast(toast) {
  toast.line.hidden = false;
  toast.timer = setTimeout(() => { removeToast(toast); if (!$('dialog').open) releaseToasts(); }, toast.ms);
}
function removeToast(toast) {
  clearTimeout(toast.timer);
  toast.line.remove();
  toasts = toasts.filter(t => t !== toast);
  if (!toasts.some(t => !t.line.hidden)) $('toast').hidden = true;
}
function clearToasts() { for (const toast of [...toasts]) removeToast(toast); }
// Als Popover liegen die Meldungen auch über einem offenen Fenster, aber nur, wenn sie danach aufgehen
function liftToasts() {
  $('toast').hidden = !toasts.some(t => !t.line.hidden);
  if ($('toast').hidden || !$('toast').showPopover) return;
  if ($('toast').matches(':popover-open')) $('toast').hidePopover();
  $('toast').showPopover();
}
function holdToasts() {
  for (const { line, timer } of toasts) { clearTimeout(timer); line.hidden = true; }
  $('toast').hidden = true;
}
function releaseToasts() {
  const waiting = waitingToasts();
  if (!waiting.length || toastsFull()) return;
  for (const toast of waiting) if (!toastsFull()) startToast(toast);
  liftToasts();
}

// ---------- Rückfragen ----------
// buttons: [{ label, action }], content ist ein optionales Element. Mit mustChoose lässt sich das Fenster nicht wegdrücken,
// sonst zählt Escape als Nein.
let dialogAnswered = true, dialogMustChoose = false;
const mustAnswer = () => dialogMustChoose && !dialogAnswered;
function ask({ title, text = '', content, buttons, mustChoose = false }) {
  dialogAnswered = false;
  dialogMustChoose = mustChoose;
  $('dialogTitle').textContent = title;
  $('dialogText').textContent = text;
  $('dialogText').hidden = !text;
  $('dialogContent').replaceChildren(...(content ? [content] : []));
  $('dialogButtons').replaceChildren(...buttons.map(({ label, action }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = () => {
      dialogAnswered = true;
      $('dialog').close();
      if (action) action();
    };
    return button;
  }));
  if (!$('dialog').open) {
    holdToasts();
    $('dialog').showModal();
  }
  const first = $('dialogButtons').querySelector('button');
  if (first) first.focus({ preventScroll: true });
  $('dialog').scrollTop = 0;      // langer Inhalt soll oben anfangen
  measureDialog();
}
// Passt nicht alles ins Fenster, bleiben die Knöpfe unten stehen (long), und ein Hinweis zeigt, dass es weitergeht (more)
function measureDialog() {
  const { classList, scrollHeight, clientHeight, scrollTop } = $('dialog'), long = scrollHeight > clientHeight + 1;
  classList.toggle('long', long);
  classList.toggle('more', long && scrollTop + clientHeight < scrollHeight - 30);
}
$('dialog').addEventListener('scroll', measureDialog, { passive: true });
if (window.ResizeObserver) { const watch = new ResizeObserver(measureDialog); for (const id of ['dialog', 'dialogContent']) watch.observe($(id)); }
$('dialog').onclose = () => {
  if (mustAnswer() && !$('dialog').open) $('dialog').showModal();
  if ($('dialog').open) return;
  dialogClosedAt = performance.now();
  releaseToasts();
};
// Neuigkeiten, auf die niemand wartet (Rang, Steckbrief, erwachte Frucht), kommen erst nach einer Pause, nie Fenster auf Fenster
const DIALOG_PAUSE_MS = 6000;
let dialogClosedAt = -1e9;
const quietNow = () => !$('dialog').open && performance.now() - dialogClosedAt > DIALOG_PAUSE_MS;
// Ist etwas schon zu sehen, oder wäre es noch zu früh? Das entscheidet js/guide.js.
const shows = id => tuned('shows', true, id);

// ---------- Info-Fenster ----------
let shownPlace = null;
// Die Fenster werden nach jeder Aktion neu aufgebaut. Damit man mit der Tastatur weitermachen kann, bekommt derselbe Knopf
// danach wieder den Fokus. Gibt es ihn nicht mehr, dann die Überschrift seines Bereichs und nie ein ähnlicher Knopf.
function keepFocus(panel, change) {
  const nameOf = e => [e.getAttribute('aria-label') || e.textContent.replace(/[\d.,]+/g, '#'), e.closest('.person, li')?.querySelector('.personName')?.firstChild.textContent].join('|');
  const all = () => [...panel.querySelectorAll('button, summary')], last = document.activeElement, inside = panel.contains(last) && last.matches('button, summary');
  const name = inside && nameOf(last), title = inside && last.closest('details')?.querySelector('summary'), section = title && nameOf(title);
  change();
  if (!inside || $('dialog').open || panel.contains(document.activeElement)) return;
  const next = all().find(e => !e.disabled && nameOf(e) === name) || all().find(e => section && e.matches('summary') && nameOf(e) === section);
  if (next) next.focus({ preventScroll: true });
}
// Links: Insel oder fremdes Schiff (nur Schiffe haben eine crew)
function showPlace(place) { keepFocus($('placePanel'), () => drawPlace(place)); }
function drawPlace(place) {
  if (shownPlace !== place) $('placePanel').scrollTop = 0;
  shownPlace = place;
  $('placeLabel').textContent = place.crew ? (isMarine(place) ? 'Marine ship' : 'Pirate ship')
    : place.own && place.enemy ? 'Your island, under attack' : place.own ? 'Your island' : isEmperor(place) ? 'Territory of an Emperor' : place.enemy ? (isMarine(place) ? 'Marine base' : 'Occupied island') : 'Island';
  $('placeName').textContent = place.name;
  if (place.crew) renderShipInfo(place);
  else renderIslandInfo(place);
  $('placePanel').hidden = false;
  emit('place', place);
}
function hidePlace() {
  shownPlace = null;
  $('placePanel').hidden = true;
}

const formatBerry = berry => berry.toLocaleString('en-US') + ' Berry';
// Geld und Gesamt-ATK einer Crew, für die eigene und für fremde
function crewStats(berry, atk, bounty) {
  const row = element('div', 'stats');
  for (const [label, value, style] of [['Money', formatBerry(berry), 'berry'], ['Total ATK', atk.toLocaleString('en-US'), '']]) {
    const cell = element('div');
    cell.append(element('div', 'label', label), element('b', style, value));
    row.append(cell);
  }
  return bounty ? [row, element('p', 'bounty', `Total bounty: ${plainNumber(bounty)}`)] : [row];
}
// Rolle, z. B. "Cook"; beim Captain steht seine besondere Rolle dahinter, falls er eine hat
function roleTag(role, isCaptain) {
  const names = [isCaptain && 'Captain', role ? ROLES[role].name : !isCaptain && 'Fighter'].filter(Boolean);
  const tag = element('div', role ? 'role special' : 'role', names.join(', '));
  if (role) tag.title = `${ROLES[role].name}: ${ROLES[role].ability}`;
  return tag;
}
// Name, darunter Rolle, Kopfgeld, Teufelsfrucht und Haki; rechts die ATK mit beidem, darunter die Rechnung
function personName(person, isCaptain = false, marine = false) {
  const { name, role, haki = [], fruit, weapon } = person;
  const cell = element('div', 'personName', name);
  cell.append(roleTag(role, isCaptain));
  if (!marine) cell.append(bountyTag(person));
  if (haki.length || fruit || weapon) {
    const tags = element('div', 'hakis');
    tags.append(...haki.map(type => {
      const tag = element('span', 'haki ' + type, HAKI_NAMES[type]);
      tag.title = HAKI_NAMES[type] + ' Haki: doubles ATK';
      return tag;
    }));
    if (fruit) {
      tags.prepend(fruitTag(person));
    }
    if (weapon) tags.append(weaponTag(weapon));
    cell.append(tags);
  }
  return tuned('personName', cell, person);
}
function personAtk(person) {
  const cell = element('div', 'atk', `${fullAtk(person).toLocaleString('en-US')} ATK`);
  const { atk, haki = [], fruit, weapon } = person;
  const sum = atk.toLocaleString('en-US') + (haki.length ? ` × ${2 ** haki.length}` : '') + (fruit ? ` + ${FRUITS[fruit].atk}` : '') + (weapon ? ` + ${weapon.atk}` : '');
  if (haki.length || fruit || weapon) cell.append(element('div', 'atkSum', sum));
  return cell;
}
function memberRow(member, isCaptain, marine = false) {
  const li = element('li');
  li.append(posterButton(member, { captain: isCaptain, marine }));
  li.append(personName(member, isCaptain, marine));
  li.append(personAtk(member));
  return tagsBelow(li);
}
// Haki, Frucht, Waffe und die Rechnung bekommen eine eigene Zeile unter Name und ATK, sonst bleibt für sie zu wenig Platz
function tagsBelow(row) {
  const tags = row.querySelector('.hakis'), sum = row.querySelector('.atkSum');
  if (tags) { row.append(tags); tags.append(sum); }
  return row;
}
// Zum Anzeigen: erst der Captain, dann die Stärksten
const byStrength = members => [members[0], ...members.slice(1).sort((a, b) => fullAtk(b) - fullAtk(a))];
// Fortschritt bis zur nächsten ATK, auf dem Schiff und beim Wildlife derselbe
function trainingBar() {
  const progress = game.training || 0;
  const box = element('div', 'training'), bar = element('div', 'trainingBar'), fill = element('div');
  fill.style.width = progress * 100 + '%';
  bar.append(fill);
  box.append(element('span', 'label', `Next ATK: ${Math.floor(progress * 100)}%`), bar);
  return box;
}
function showCrew(shown) { keepFocus($('crewPanel'), () => drawCrew(shown)); }
// Klappt einen Bereich des Crew-Fensters auf und zeigt ihn
function openCrewPart(id) { showCrewPart($(id).closest('details')); }
function showCrewPart(part) {
  showCrew(game);
  emit('crewPart', part);
  part.open = true;
  part.scrollIntoView({ block: 'nearest' });
}
function drawCrew({ crew, berry, shipLevel }) {
  $('crewTitle').textContent = crew.name;
  $('crewStats').replaceChildren(...crewStats(berry, crewAtk()));
  $('inventoryTitle').textContent = `Inventory (${game.inventory.length + game.maps.length})`;
  $('inventory').replaceChildren(...inventoryRows());
  const own = myTerritories().length, attacked = attackedIslands().length;
  $('territoriesTitle').replaceChildren(`Territories (${own})`, ...(attacked ? [element('span', 'alarm', `${attacked} under attack`)] : []));
  $('territories').replaceChildren(...territoryRows());
  const { count, atk } = crew.deckhands;
  $('deckhands').hidden = !count;
  $('deckhands').title = LOWER_TIER_TEXT;
  $('deckhands').replaceChildren(element('span', '', `Lower tier members: ${count}`), element('span', '', `${atk.toLocaleString('en-US')} ATK`));
  $('rolesTitle').textContent = `Abilities (${Object.keys(ROLES).filter(hasRole).length} of ${Object.keys(ROLES).length})`;
  const active = Object.keys(ROLES).filter(hasRole);
  $('crewRoles').replaceChildren(...(active.length ? active.map(role =>
    element('p', '', `${ROLES[role].name}: ${ROLES[role].ability}${role === 'cook' ? ` (+${cookBonus()} ATK)` : ''}`))
    : [element('p', '', 'None yet. Look for a Cook, Doctor, Shipwright or Archaeologist.')]));
  $('crewRoom').textContent = `Members: ${crew.members.length} of ${SHIPS[shipLevel].crew} (${tuned('shipName', SHIPS[shipLevel].name)})`;
  $('crewMembers').replaceChildren(...byStrength(crew.members).map((member, n) => {
    const row = memberRow(member, n === 0);      // members[0] ist der Main Character
    row.member = member;
    const weapon = row.querySelector('.weapon');
    if (weapon) {
      const off = button('X', true, () => takeOffWeapon(member));
      off.setAttribute('aria-label', off.title = `Put ${member.weapon.name} back into your inventory`);
      weapon.append(off);
    }
    if (n > 0) {
      const demoteButton = button('Demote', true, () => askToDemote(member));
      demoteButton.className = 'demote';
      demoteButton.setAttribute('aria-label', `Demote ${member.name}`);
      row.querySelector('.atk').append(demoteButton);
    }
    return row;
  }));
  emit('crewWindow');
  $('crewPanel').hidden = false;
}
function hideCrew() { $('crewPanel').hidden = true; }
$('toCrew').onclick = () => $('crewPanel').hidden ? showCrew(game) : hideCrew();
// Tab öffnet und schließt das Fenster des eigenen Schiffs. Umschalt+Tab springt weiter wie gewohnt von Knopf zu Knopf.
addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || !game || !$('menu').hidden || $('dialog').open || e.target.matches?.('input, textarea')) return;
  e.preventDefault();
  if (!e.repeat) $('toCrew').click();
});

$('placePanel').querySelector('.close').onclick = hidePlace;
$('crewPanel').querySelector('.close').onclick = hideCrew;

// ---------- Hauptmenü ----------
let newSlot = null;      // Slot, für den gerade ein neues Spiel angelegt wird

function showScreen(id) {
  for (const screen of document.querySelectorAll('.screen')) screen.hidden = screen.id !== id;
  const input = $(id).querySelector('input');
  if (input) input.focus();
}

function openMenu() {
  $('menu').hidden = false;
  renderSlots();
  showScreen('slotScreen');
}

function renderSlots() {
  $('resumeHint').hidden = !canResume();
  $('slots').replaceChildren();
  for (let slot = 1; slot <= SLOTS; slot++) {
    const { status, game: saved } = readSlot(slot);
    const row = document.createElement('div');
    row.className = 'slot';

    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'open';
    const title = document.createElement('b');
    const info = document.createElement('span');
    open.append(title, info);
    if (status === 'ok') {
      title.textContent = saved.crew.name;
      const when = new Date(saved.savedAt).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' });
      info.textContent = `${saved.crew.members[0].name} · ${regionName(saved.ship.x, saved.ship.y)} · ${when}`;
      open.onclick = () => openSlot(slot);
      if (saved.over) {
        info.textContent = `Game over: beaten by the ${saved.over}`;
        open.disabled = true;
      }
      emit('slot', slot, saved, open, info);
    } else if (status === 'empty') {
      title.textContent = `Save slot ${slot}`;
      info.textContent = 'Empty: start a new game';
      open.onclick = () => { if (readSlot(slot).status === 'empty') startSetup(slot); else renderSlots(); };
    } else {
      title.textContent = `Save slot ${slot}`;
      info.textContent = 'This save cannot be read';
      open.disabled = true;
    }
    row.append(open);
    const tools = document.createElement('div');
    tools.className = 'slotTools';
    const tool = (label, onclick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.onclick = onclick;
      tools.append(b);
      return b;
    };
    // Was etwas überschreibt oder löscht, fragt beim ersten Klick nur nach
    const sureTool = (label, action) => {
      const b = tool(label, () => {
        if (b.classList.contains('sure')) return action();
        b.classList.add('sure');
        b.textContent = 'Really?';
      });
      b.onblur = () => { b.classList.remove('sure'); b.textContent = label; };
    };
    if (status !== 'empty') tool('Export', () => exportSlot(slot, saved));      // auch unlesbare, damit nichts verloren geht
    if (status === 'empty') tool('Import', () => importSlot(slot));
    else {
      sureTool('Import', () => importSlot(slot));
      sureTool('Delete', () => { deleteSlot(slot); renderSlots(); });
    }
    row.append(tools);
    $('slots').append(row);
  }
}

// Frisch gelesen, denn seit das Menü offen ist, kann ein zweites Fenster weitergespielt haben
function openSlot(slot) {
  const { status, game: saved } = readSlot(slot);
  if (status === 'ok' && !saved.over) startGame(slot, saved); else renderSlots();
}

// Neues Spiel in diesem Slot einrichten, auf Wunsch mit Vorschlägen
function startSetup(slot, crewName = '', captainName = '', options = {}) {
  newSlot = slot;
  setupOver = slotText(slot);
  $('crewInput').value = crewName;
  $('charInput').value = captainName;
  setupOptions = options;
  showScreen('crewScreen');
}

// Liest einen Namen aus dem Feld; ohne Eingabe bleibt man im Formular
function readName(input) {
  const name = input.value.trim();
  if (!name) { input.value = ''; input.focus(); showToast('Please enter a name.'); }
  return name;
}
$('crewScreen').onsubmit = e => {
  e.preventDefault();
  if (readName($('crewInput'))) showScreen('charScreen');
};
$('charScreen').onsubmit = e => {
  e.preventDefault();
  const name = readName($('charInput'));
  if (name) showSetup(0);
};
// Weitere Schritte vor dem Start, z. B. die Flagge: { title, content(options) => [Elemente] }. Jeder trägt seine Wahl in options ein.
const setupSteps = [];
let setupOptions = {}, setupStep = 0;
let setupOver = null;    // was beim Anfang der Einrichtung im Slot lag. Hat ein zweites Fenster ihn inzwischen benutzt, wird nichts überschrieben.
const slotText = slot => { try { return localStorage.getItem(slotKey(slot)); } catch { return null; } };
function showSetup(step) {
  setupStep = step;
  if (step >= setupSteps.length) {
    if (slotText(newSlot) !== setupOver) {
      openMenu();
      return showToast('This save slot was changed in another window. Nothing was overwritten.', 8000);
    }
    return startGame(newSlot, newGame($('crewInput').value.trim(), $('charInput').value.trim(), setupOptions), 'Safe travels');
  }
  const { title, content } = setupSteps[step];
  $('setupTitle').textContent = title;
  $('setupContent').replaceChildren(...content(setupOptions));
  $('setupNext').textContent = step === setupSteps.length - 1 ? 'Set sail' : 'Next';
  showScreen('setupScreen');
  $('menu').scrollTop = 0;
  $('setupNext').focus({ preventScroll: true });
}
$('setupScreen').onsubmit = e => { e.preventDefault(); showSetup(setupStep + 1); };
$('setupScreen').querySelector('.back').onclick = () => { if (setupStep) showSetup(setupStep - 1); else showScreen('charScreen'); };
$('crewScreen').querySelector('.back').onclick = () => showScreen('slotScreen');
$('charScreen').querySelector('.back').onclick = () => showScreen('crewScreen');
