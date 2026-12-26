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
// buttons: [{ label, action }]. Mit mustChoose lässt sich das Fenster nicht wegdrücken,
// sonst zählt Escape als Nein.
let dialogAnswered = true, dialogMustChoose = false;
function ask({ title, text, buttons, mustChoose = false }) {
  dialogAnswered = false;
  dialogMustChoose = mustChoose;
  $('dialogTitle').textContent = title;
  $('dialogText').textContent = text;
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
  $('dialog').showModal();
}
$('dialog').onclose = () => {
  if (dialogMustChoose && !dialogAnswered) $('dialog').showModal();
};

// ---------- Info-Fenster ----------
let shownIsland = null;
function showIsland(island) {
  shownIsland = island;
  $('islandName').textContent = island.name;
  $('islandPanel').hidden = false;
}
function hideIsland() {
  shownIsland = null;
  $('islandPanel').hidden = true;
}

const STICKMAN = `<svg width="22" height="30" viewBox="0 0 22 30" fill="none" stroke="#fff" stroke-width="2"
  stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="6" r="4"/><path d="M11 10v10M4 14h14M11 20l-5 8M11 20l5 8"/></svg>`;
const formatBerry = berry => berry.toLocaleString('en-US') + ' Berry';
function showCrew({ crew, berry }) {
  $('crewTitle').textContent = crew.name;
  $('crewBerry').textContent = formatBerry(berry);
  $('crewMembers').replaceChildren(...crew.members.map((member, n) => {
    const li = document.createElement('li');
    li.innerHTML = STICKMAN;
    li.append(member.name);        // als Text, nie als HTML
    if (n === 0) {                 // members[0] ist der Main Character
      const role = document.createElement('span');
      role.className = 'role';
      role.textContent = 'Captain';
      li.append(role);
    }
    return li;
  }));
  $('crewPanel').hidden = false;
}
function hideCrew() { $('crewPanel').hidden = true; }

$('islandPanel').querySelector('.close').onclick = hideIsland;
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
  if (name) startGame(newSlot, newGame($('crewInput').value.trim(), name), true);
};
$('crewScreen').querySelector('.back').onclick = () => showScreen('slotScreen');
$('charScreen').querySelector('.back').onclick = () => showScreen('crewScreen');
