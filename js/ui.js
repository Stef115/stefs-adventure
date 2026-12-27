// ---------- Fenster, Meldungen und Hauptmenü ----------
const $ = id => document.getElementById(id);
$('version').textContent = 'v' + VERSION;

// Meldung unten, z. B. wenn der Weg versperrt ist
function showMessage(text) {
  $('msg').textContent = text;
  $('msg').hidden = !text;
}

// Kurzes Pop-up oben, verschwindet von selbst
let toastTimer;
function showToast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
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
  if (!$('dialog').open) $('dialog').showModal();
  const first = $('dialogButtons').querySelector('button');
  if (first) first.focus();
}
$('dialog').onclose = () => {
  if (mustAnswer() && !$('dialog').open) $('dialog').showModal();
};

// ---------- Info-Fenster ----------
let shownPlace = null;
// Links: Insel oder fremdes Schiff (nur Schiffe haben eine crew)
function showPlace(place) {
  shownPlace = place;
  $('placeLabel').textContent = place.crew ? 'Pirate ship' : place.enemy ? 'Occupied island' : 'Island';
  $('placeName').textContent = place.name;
  if (place.crew) renderShipInfo(place);
  else renderIslandInfo(place);
  $('placePanel').hidden = false;
}
function hidePlace() {
  shownPlace = null;
  $('placePanel').hidden = true;
}

const STICKMAN = `<svg width="22" height="30" viewBox="0 0 22 30" fill="none" stroke="#fff" stroke-width="2"
  stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="6" r="4"/><path d="M11 10v10M4 14h14M11 20l-5 8M11 20l5 8"/></svg>`;
const formatBerry = berry => berry.toLocaleString('en-US') + ' Berry';
// Geld und Gesamt-ATK einer Crew, für die eigene und für fremde
function crewStats(berry, atk) {
  const row = element('div', 'stats');
  for (const [label, value, style] of [['Money', formatBerry(berry), 'berry'], ['Total ATK', atk, '']]) {
    const cell = element('div');
    cell.append(element('div', 'label', label), element('b', style, value));
    row.append(cell);
  }
  return [row];
}
// Name, darunter Teufelsfrucht und Haki; rechts die ATK mit beidem, darunter die Rechnung
function personName({ name, haki = [], fruit }) {
  const cell = element('div', 'personName', name);
  if (haki.length || fruit) {
    const tags = element('div', 'hakis');
    tags.append(...haki.map(type => {
      const tag = element('span', 'haki ' + type, HAKI_NAMES[type]);
      tag.title = HAKI_NAMES[type] + ' Haki: doubles ATK';
      return tag;
    }));
    if (fruit) {
      const tag = element('span', 'fruit');
      tag.title = `${FRUITS[fruit].name} Devil Fruit: +${FRUITS[fruit].atk} ATK`;
      tag.append(fruitIcon(fruit, 20), FRUITS[fruit].name);
      tags.prepend(tag);
    }
    cell.append(tags);
  }
  return cell;
}
function personAtk(person) {
  const cell = element('div', 'atk', `${fullAtk(person)} ATK`);
  const { atk, haki = [], fruit } = person;
  const sum = atk + (haki.length ? ` × ${2 ** haki.length}` : '') + (fruit ? ` + ${FRUITS[fruit].atk}` : '');
  if (haki.length || fruit) cell.append(element('div', 'atkSum', sum));
  return cell;
}
function memberRow(member, isCaptain) {
  const li = element('li');
  li.innerHTML = STICKMAN;
  li.append(personName(member));
  if (isCaptain) li.append(element('span', 'role', 'Captain'));
  li.append(personAtk(member));
  return li;
}
function showCrew({ crew, berry, shipLevel }) {
  $('crewTitle').textContent = crew.name;
  $('crewStats').replaceChildren(...crewStats(berry, crewAtk()));
  $('inventory').replaceChildren(...inventoryRows());
  const { count, atk } = crew.deckhands;
  $('deckhands').hidden = !count;
  $('deckhands').replaceChildren(element('span', '', `Lower tier members: ${count}`), element('span', '', `${atk} ATK`));
  $('crewRoom').textContent = `Members: ${crew.members.length} of ${SHIPS[shipLevel].crew} (${SHIPS[shipLevel].name})`;
  $('crewMembers').replaceChildren(...crew.members.map((member, n) => {
    const row = memberRow(member, n === 0);      // members[0] ist der Main Character
    if (n > 0) {
      const demoteButton = button('Demote', true, () => askToDemote(member));
      demoteButton.className = 'demote';
      demoteButton.setAttribute('aria-label', `Demote ${member.name}`);
      row.append(demoteButton);
    }
    return row;
  }));
  $('crewPanel').hidden = false;
}
function hideCrew() { $('crewPanel').hidden = true; }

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
      open.onclick = () => startGame(slot, saved);
    } else if (status === 'empty') {
      title.textContent = `Save slot ${slot}`;
      info.textContent = 'Empty: start a new game';
      open.onclick = () => {
        newSlot = slot;
        $('crewInput').value = $('charInput').value = '';
        showScreen('crewScreen');
      };
    } else {
      title.textContent = `Save slot ${slot}`;
      info.textContent = 'This save cannot be read';
      open.disabled = true;
    }
    row.append(open);

    if (status !== 'empty') {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'delete';
      del.textContent = 'Delete';
      del.onclick = () => {
        if (!del.classList.contains('sure')) {      // erster Klick fragt nur nach
          del.classList.add('sure');
          del.textContent = 'Really?';
          return;
        }
        deleteSlot(slot);
        renderSlots();
      };
      del.onblur = () => { del.classList.remove('sure'); del.textContent = 'Delete'; };
      row.append(del);
    }
    $('slots').append(row);
  }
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
  if (name) startGame(newSlot, newGame($('crewInput').value.trim(), name), 'Safe travels');
};
$('crewScreen').querySelector('.back').onclick = () => showScreen('slotScreen');
$('charScreen').querySelector('.back').onclick = () => showScreen('crewScreen');
