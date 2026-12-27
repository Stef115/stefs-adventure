// ---------- Einführung: Neues erscheint erst, wenn es zählt, und wird genau einmal kurz erklärt ----------
// game.told = Schlüssel aus TIPS, die der Spieler schon kennt, dazu 'inventory' und 'territories', sobald es dort etwas zu sehen gab.
// Hinweise sind ein kleines Feld unten rechts. Es hält das Spiel nicht an, und es kommt immer nur einer, mit Pause bis zum nächsten.
// Alte Spielstände: was schon benutzt wird (used), gilt als bekannt.
// Ohne diese Datei ist alles von Anfang an zu sehen, siehe shows() in js/ui.js.
const TIP_FIRST_MS = 12e3, TIP_START_MS = 1e3, TIP_NEXT_MS = 4e3, TIP_PAUSE_MS = 60e3;      // Spielzeit bis zum ersten Hinweis nach dem Laden, in einem neuen Spiel, vom ersten zum zweiten Schritt und zwischen allen anderen
const TIP_SHOWN_MS = 45e3;                           // danach verschwindet er von selbst
// Reihenfolge: die ersten Schritte, dann was gerade zu sehen ist und wieder verschwindet, dann alles, was warten kann
const TIPS = {
  sail: {
    title: 'Set sail!', used: g => g.crew.members.length > 1 || g.islands.some(i => i.visited), when: () => true,
    text: 'Sail with W A S D or the arrow keys. Sail onto an island to land there, or onto a ship to attack it.',
  },
  hire: {
    title: 'Find your first crew member', used: g => g.crew.members.length > 1, when: () => game.islands.some(i => i.visited),
    text: 'Hire somebody on an island, or beat them in a fight. The crew with more ATK usually wins, and every win makes your crew stronger.',
  },
  zoom: {
    title: 'Take a closer look', used: () => mapZoom > 1, when: () => game.islands.some(i => i.visited),
    text: 'Turn the mouse wheel over the sea to zoom in and out. The Zoom button at the bottom left does the same.',
  },
  bag: {
    title: 'Your inventory is full', used: g => g.bag > BAG_START, when: () => bagIsFull(),
    text: 'Give weapons and Devil Fruits to your crew, sell them in a shop or throw them away. Some shops also sell a bigger inventory.', show: () => openCrewPart('inventory'),
  },
  attack: {
    title: 'Your island is under attack', used: g => g.divisions.length > 0, when: () => attackedIslands().length > 0 && !guardAtk(),
    text: 'It earns nothing until you sail there and beat the attackers. A Division could guard all your islands for you.',
  },
  lords: {
    title: 'A Lord of the Deep', used: g => Object.values(g.lords).some(r => r.met), when: () => game.sightings.some(s => isLordKind(s.kind)),
    text: 'The huge shadow near you is one of seven named Sea Kings. You choose which part of it to break. It keeps the scars, comes back, and its trophy goes onto your ship.', show: () => showGuidePart($('lordsTitle')),
  },
  sky: {
    title: 'A waterfall into the sky', used: g => g.sky.open, when: () => game.sightings.some(s => s.kind === 'upfall'),
    text: 'Sail into it! It carries you up to an island above the clouds. Win three fights there and it stays yours, whatever sea you sail.',
  },
  blades: {
    title: 'A famous blade', used: g => Object.values(g.blades).some(r => r.met), when: () => game.ships.some(s => s.bearer && Math.hypot(s.x - game.ship.x, s.y - game.ship.y) < 14),
    text: 'The ship with the shining sword above it carries one of twelve famous blades. Each has its own fighting style. Beat the bearer, and the blade is yours forever.', show: () => showGuidePart($('bladesTitle')),
  },
  goal: {
    title: 'The way to the Grand Line', used: g => regionName(g.ship.x, g.ship.y).startsWith('Grand') || !!g.newWorldSeen, when: () => game.wanted && game.crew.members.length > 3,
    text: 'The turquoise passage in the middle of the map leads there. Its islands are richer, but losing a battle there can end your adventure. So grow strong first.',
  },
  division: {
    title: 'You can found a Division', used: g => g.divisions.length > 0, when: () => !divisionHud.hidden,
    text: 'A second ship with its own crew. It guards all your islands, or it sails out and conquers new ones for you.', show: () => openDivisions(),
  },
  home: {
    title: 'You can found a home port', used: g => !!g.home || !!g.homePack || g.oldHomes.length > 0, when: () => !homeButton.hidden,
    text: 'One of your islands can grow into a town that brings strong people, rare goods and better weapons. You choose it only once in each sea.', show: () => openHome(),
  },
  legends: {
    title: 'Legends', used: g => Object.values(g.legends).some(r => r.met), when: () => shows('legends'),
    text: 'Famous people travel these seas. Each has a gift that nobody else has, and may join you if you earn it.', show: () => showGuidePart($('legendsTitle')),
  },
  fruits: {
    title: 'A Devil Fruit with a name', used: g => ownPeople(g).some(m => m.mastery || m.awake), when: () => [...game.crew.members, ...divisionPeople(game)].some(m => m.power),
    text: 'It exists only once and has its own special move. Win fights round by round with that move, and one day the fruit awakens.', show: () => showGuidePart(powerBox),
  },
  rooms: {
    title: 'Space for a ship room', used: g => g.rooms.length > 0, when: () => roomSlots(game) > 0,
    text: 'Every shipyard can build a room into your ship now. They are expensive, so take your time.',
  },
  commanders: {
    title: 'You can found another Division', used: g => g.divisions.length > 1, when: () => game.divisions.length > 0 && divisionPlaces() > game.divisions.length,
    text: 'The role of its commander decides what a Division does best, and conquered islands make commanders famous.', show: () => openDivisions('main', game.divisions.length),
  },
  ashore: {
    title: 'People for your town', used: g => ownPeople(g).length > g.crew.members.length + divisionPeople(g).length, when: () => homeIsOpen(),
    text: 'Beaten pirate captains and legends can settle in your town, and it needs them to grow. Your crew can run its buildings.', show: () => openHome('people'),
  },
  dreamship: {
    title: 'You can build your own flagship', used: g => !!g.dream, when: () => !dreamButton.hidden,
    text: 'Your Galleon can become the ship of your dreams in three stages, with a name, a figurehead and space for up to five rooms.', show: () => openDream(),
  },
  buster: {
    title: 'Marine fortresses', used: g => g.buster.forts.some(f => f.won || f.tries), when: () => busterIsKnown() && crewAtk() >= BUSTER_FORTS[0].least,
    text: 'Three fortresses stand in the New World. Attack one, and the marines answer with a Buster Call: ten warships at once. Bring your Divisions.', show: () => showGuidePart($('busterTitle')),
  },
};

on('game', g => { g.told ??= Object.keys(TIPS).filter(id => TIPS[id].used(g)); });
saveChecks.push((g, { list, text }) => list(g.told) && g.told.length <= 50 && g.told.every(id => text(id) && id.length <= 20));
const isTold = id => game.told.includes(id);
function markTold(id) {
  if (isTold(id)) return;
  game.told.push(id);
  unsaved = true;
}

// ---------- Was schon zu sehen ist ----------
const GUIDE_SHOWS = {
  inventory: () => game.inventory.length + game.maps.length > 0,
  territories: () => myTerritories().length > 0,
  ranks: () => !!game.wanted,
  divisions: () => game.divisions.length > 0 || isTold('division') || myTerritories().length > 0 || game.berry >= DIVISION_PRICES[0],
  home: () => !!game.home || !!game.homePack || game.oldHomes.length > 0 || isTold('home') || myTerritories().length > 1,
  dreamship: () => !!game.dream || isTold('dreamship') || game.extraRoom || !!game.newWorldSeen || game.berry >= DREAM_STAGES[0].price / 4,
  legends: () => Object.values(game.legends).some(r => r.met || r.heard),
  lords: () => Object.values(game.lords).some(r => r.met || r.heard),
  blades: () => Object.values(game.blades).some(r => r.met || r.heard),
  buster: () => busterIsKnown(),
};
tune('shows', (shown, id) => shown && (isTold(id) || GUIDE_SHOWS[id]()));
on('crewWindow', () => {
  for (const id of ['inventory', 'territories']) {
    if (GUIDE_SHOWS[id]()) markTold(id);
    $(id).closest('details').hidden = !shows(id);
  }
});

// ---------- Hinweise ----------
const tipBox = element('div', 'box');
tipBox.id = 'tip';
tipBox.hidden = true;
tipBox.setAttribute('role', 'status');
$('msg').after(tipBox);
let tipShown = null, tipWait = 0;
function closeTip() {
  if (tipShown) markTold(tipShown);
  tipWait = tipShown === 'sail' ? TIP_NEXT_MS : TIP_PAUSE_MS;
  tipShown = null;
  tipBox.hidden = true;
}
function showTip(id) {
  const { title, text, show } = TIPS[id], deal = element('div', 'deal');
  if (show) deal.append(button('Show me', true, () => { playSound('click'); closeTip(); show(); }));
  deal.append(button('Got it', true, () => { playSound('click'); closeTip(); }));
  tipBox.replaceChildren(element('b', '', title), element('p', '', text), deal);
  tipBox.hidden = false;
  tipShown = id;
  tipWait = TIP_SHOWN_MS;
}
const showGuidePart = title => showCrewPart(title.closest('details'));
on('start', () => { tipShown = null; tipBox.hidden = true; tipWait = isTold('sail') || TIPS.sail.used(game) ? TIP_FIRST_MS : TIP_START_MS; });
on('tick', passed => {
  tipWait -= passed;
  // Hat er es inzwischen selbst entdeckt, braucht es keinen Hinweis mehr
  for (const id of Object.keys(TIPS)) if (!isTold(id) && TIPS[id].used(game)) { if (tipShown === id) closeTip(); else markTold(id); }
  if (tipShown) { if (tipWait <= 0) closeTip(); return; }
  if (tipWait > 0 || !quietNow()) return;
  const next = Object.keys(TIPS).find(id => !isTold(id) && TIPS[id].when());
  if (next) showTip(next);
});

// ---------- Warum ein Knopf grau ist ----------
// Der Text erscheint, wenn die Maus darauf zeigt
function explainPrices(box) {
  for (const b of box.querySelectorAll('button:disabled:not([title])')) {
    const price = Number(b.textContent.match(/([\d,]+) Berry/)?.[1].replace(/,/g, ''));
    if (price > game.berry) b.title = `You need ${formatBerry(price - game.berry)} more.`;
  }
}
on('place', () => explainPrices($('placeInfo')));
on('tick', () => { if (!homePanel.hidden) explainPrices(homePanel); });
