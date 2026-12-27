// ---------- The Dream Ship: aus der Galleon wird in drei Etappen das eigene Flaggschiff ----------
// game.dream = { stage: 1 bis 3, name, figure } oder null. figure ist ein Schlüssel aus FIGURES.
// game.dreamHint = { name, figure }: Schiff des Vorfahren, Vorschlag für die Taufe
// Räume stehen wie bisher in game.rooms (js/rooms.js), dazu: room.spot = Kammer im Querschnitt, room.stone = Poneglyph in der Library,
//   room.won = Siege, bis die Workshop die Krankenstation herrichtet.
// SHIPS bleibt, wie es ist: das Flaggschiff ist weiterhin eine Galleon mit 20 Plätzen und 2 x 2 Tiles, es sieht nur anders aus.
const DREAM_NAME = 24;
const DREAM_STAGES = [               // rooms: so viele Räume passen danach hinein. Werft und Shipwright machen es billiger wie die Räume.
  { name: 'Keel', price: 1e9, rooms: 3, text: 'Your Galleon becomes your own flagship. You give it a name and a figurehead, and it has space for 3 rooms.', short: 'a new ship with 3 rooms' },
  { name: 'Hull', price: 2e9, rooms: 4, text: 'A second deck below, with space for a 4th room, and a second row of cannons.', short: 'a 4th room below deck' },
  { name: 'Masts', price: 3e9, rooms: 5, text: 'Taller masts, golden lanterns and a great cabin at the stern for a 5th room.', short: 'a 5th room at the stern' },
];
const VAULT_SHARE = .5, WORKSHOP_WINS = 5;
const FIGURES = {
  lion: { name: 'Lion', rows: ['.k.kk.kk.....', 'kbkobkobk....', 'kobooboykk...', '.kooboyyyyk..', 'kboobokkyyyk.', 'kobooyywkyykk', '.koboyyyyyykk', 'koobooyygwgwk', 'kbooboygkkkk.', '.kobooyygyk..', 'kbokobokkk...', '.kkkkkk......'] },
  dragon: { name: 'Dragon', rows: ['y...y........', 'ky..ky.......', '.kkkkkkk.....', '.keEEEeekkkk.', 'keeEeyreeeeek', 'keeeeeeeeeekk', 'keeeeekkkkkkk', '.keeewkwk.wk.', '.keeeekkkkk..', '..keeeeerrk..', '..keeEekkk...', '...keeek.....'] },
  swan: { name: 'Swan', rows: ['.....y.y.....', '.....gyg.....', '....kkkkk....', '...kwwwwwk...', '...kwwkwwkkk.', '...kwwwwwoook', '...kwlkkkkkk.', '...kwlk......', '..kwwlk......', '..kwwlk......', '.kwwwllk.....', 'kwwwwllk.....'] },
  skull: { name: 'Horned Skull', rows: ['.k........k..', 'kak......kak.', 'kaAkkkkkkAak.', '.kkwwwwwwkk..', '..kwwwwwwwk..', '..kwkkwwkkwk.', '..kwkrwwkrwk.', '..klwwkkwwwk.', '...klwwwwwk..', '...kwkwkwkk..', '...klwlwlk...', '....kkkkk....'] },
  phoenix: { name: 'Phoenix', rows: ['..r..o.......', '.rorkoo..y...', '.krorooroyk..', '..krroooook..', '..rrooyyook..', '.rrooyykyyggk', 'rrroooyyyggk.', 'krrrooyyykk..', 'rrorrooyyk...', '.rrorrooyk...', '..rrorrook...', '...krrrrk....'] },
  kraken: { name: 'Kraken', rows: ['..kkkkkk.....', '.kvVVvvvk....', 'kvVVvvvvvk...', 'kvVvvvvvvvk..', 'kvvvyykvyyk..', 'kvvvykkvykk..', 'kvvvvvvvvvk..', '.kvvvvvvvkkk.', 'kvkvkvkvkvvvk', 'kvkvkvkvkkkvk', '.kvkvkvvk.kk.', '..k.k.kk.....'] },
};
const DREAM_NAMES = ['Golden Dawn', 'Merry Tempest', 'Laughing Star', 'Endless Horizon', 'Crimson Comet', 'Moonlit Promise', 'Thunder Lark', 'Free Wind'];

// ---------- Spielstand ----------
const dreamStage = (g = game) => g?.dream?.stage || 0;
const isDream = d => !!d && Number.isInteger(d.stage) && d.stage > 0 && d.stage <= DREAM_STAGES.length;
// Jeder Raum hat seine eigene Kammer
function placeRooms(g) {
  if (!g.dream) return;
  const taken = new Set();
  for (const room of g.rooms) if (Number.isInteger(room.spot) && room.spot >= 0 && room.spot < roomSlots(g) && !taken.has(room.spot)) taken.add(room.spot); else delete room.spot;
  for (const room of g.rooms) if (room.spot === undefined) { room.spot = [...DREAM_STAGES.keys(), 3, 4].find(n => !taken.has(n)); taken.add(room.spot); }
}
on('game', g => { g.dream ??= null; if (isDream(g.dream)) placeRooms(g); });
on('newGame', (g, { legacy }) => {
  const old = legacy?.saved.dream;
  if (old) g.dreamHint = { name: cutDreamName(heirName(old.name)), figure: old.figure };
  else if (legacy?.saved.dreamHint) g.dreamHint = { ...legacy.saved.dreamHint };
});
saveChecks.push((g, { text, num }) => {
  const named = d => text(d.name) && d.name.length > 0 && d.name.length <= DREAM_NAME && Object.hasOwn(FIGURES, d.figure), { dream, dreamHint } = g;
  if (dreamHint !== undefined && !(dreamHint && named(dreamHint))) return false;
  if (g.rooms.some(r => r.stone !== undefined && !Object.hasOwn(PONEGLYPHS, r.stone) || r.won !== undefined && !(num(r.won) && r.won < WORKSHOP_WINS))) return false;
  if (dream === null) return !g.rooms.some(r => ROOMS[r.type].flagship);
  return isDream(dream) && named(dream) && g.shipLevel === SHIPS.length - 1;
});

// ---------- Räume des Flaggschiffs ----------
tune('roomSlots', (slots, g) => isDream(g.dream) ? DREAM_STAGES[g.dream.stage - 1].rooms : slots);
tune('roomOpen', (open, type) => open && (!ROOMS[type].flagship || !!game.dream));
tune('extraRoomOffer', () => false);      // der Kiel ersetzt den einzelnen Extraplatz. Wer ihn schon hat, zahlt für den Kiel nichts
tune('shipName', name => game.dream ? game.dream.name : name);
Object.assign(ROOMS, {
  library: {
    name: 'Library', price: 400e6, flagship: true, text: 'Holds a copy of one Poneglyph you have read. Its blessing works in every sea, even if its island is lost or under attack.',
    status: ({ stone }) => stone ? [element('p', '', `${PONEGLYPHS[stone].name}: ${PONEGLYPHS[stone].ability}`), ...(stoneAtIsland(stone) ? [element('p', 'label', 'Your island with this stone works too. The blessing does not count twice.')] : [])]
      : [element('p', readStones().length ? 'warning' : '', readStones().length ? 'Empty. Choose a Poneglyph in the ship window.' : 'Empty. Let an Archaeologist read a Poneglyph first.')],
  },
  vault: {
    name: 'Vault', price: 400e6, flagship: true, text: 'If you lose a fight and survive, half of the Berry you would lose stays on board. It cannot prevent a game over.',
    status: () => [element('p', '', `Right now, it would save ${formatBerry(Math.floor(game.berry * VAULT_SHARE))} after a lost battle.`)],
  },
  galley: {
    name: 'Galley', price: 300e6, flagship: true, text: 'A hot meal before battle: you start every fight round by round with 1 more spirit.',
    status: () => [element('p', '', 'You start every fight round by round with 1 more spirit.')],
  },
  gundeck: {
    name: 'Gun deck', price: 500e6, flagship: true, text: 'Gives your captain a new special move for fights round by round. Full Broadside: 2 spirit, all guns at once.',
    status: () => [element('p', '', 'Your captain can use the special move Full Broadside in fights round by round.')],
  },
  workshop: {
    name: 'Workshop', price: 300e6, flagship: true, text: `Build and refit rooms anywhere at sea, without a shipyard. After ${WORKSHOP_WINS} won battles, a used Sick bay is ready again for free.`,
    status: room => [element('p', '', 'You can build and refit rooms anywhere at sea.'), ...(hasRoom('sickbay')?.used ? [element('p', '', `Free refit of your sick bay: ${room.won || 0} of ${WORKSHOP_WINS} battles`)] : [])],
  },
});

// Library: nur Steine, vor denen man selbst schon stand. Geerbte gelten sonst überall schon als gelesen.
const readStones = (g = game) => Object.keys(PONEGLYPHS).filter(name => g.islands.some(i => i.poneglyph === name && i.poneglyphRead && (!i.inherited || i.visited)));
const libraryStone = () => hasRoom('library')?.stone;
const stoneAtIsland = name => myTerritories().some(i => i.poneglyph === name && i.poneglyphRead && !i.enemy);
tune('hasPoneglyph', (works, name) => works || !!game.dream && libraryStone() === name);
function chooseStone(name) {
  const room = hasRoom('library');
  if (!room || !yardOpen() || room.stone === name || !readStones().includes(name)) return;
  room.stone = name;
  playSound('magic');
  showToast(`${PONEGLYPHS[name].name} now works aboard.`);
  afterDeal();
}
tune('service', (content, service, island) => {
  if (service !== 'poneglyph' || !hasRoom('library') || !island.poneglyphRead) return content;
  return [...content, element('p', 'fresh', libraryStone() === island.poneglyph ? 'A copy of this stone works in your Library.' : 'Your Library can hold a copy of this stone.')];
});

// Vault: jede Niederlage, die man überlebt, gegen Piraten, Marine, Legenden und Sea Kings
tune('berryLost', amount => hasRoom('vault') ? Math.floor(amount * (1 - VAULT_SHARE)) : amount);
tune('berryAtRisk', text => hasRoom('vault') ? 'half of your Berry (your Vault saves the rest)' : text);
tune('lossText', (text, lost) => hasRoom('vault') ? `They took ${formatBerry(lost)}. Your Vault saved ${formatBerry(game.berry)}.` : text);

tune('fight', options => hasRoom('galley') ? { ...options, galley: 1 } : options);

SPECIALS.broadside = { name: 'Full Broadside', cost: 2, deal: 1.8, take: .85, text: 'Every gun of your flagship fires at once.', has: m => !!game?.dream && !!hasRoom('gundeck') && m === game.crew.members[0] };
MOVE_EFFECTS.broadside = (g, at, age) => {
  const from = at.ours.x - at.ours.w * .34, wide = at.ours.w * .62;
  for (let n = 0; n < 7; n++) {
    const x0 = from + wide * n / 6, y0 = at.line - 12 - n % 2 * 6, shot = .06 + n * .045, u = phase(age, shot, shot + .26), x1 = at.foe.x - 26 + chanceOf(n, 1, 77) * 52, y1 = at.line - 10 - chanceOf(n, 2, 77) * 30;
    const flash = phase(age, shot - .02, shot + .06), smoke = phase(age, shot, shot + .5);
    if (flash > 0 && flash < 1) { dot(g, '#ffb52e', x0 + 6, y0, 13, 9); dot(g, '#fff6c8', x0 + 7, y0, 7, 5); }
    if (smoke > 0 && smoke < 1) { g.globalAlpha = (1 - smoke) * .7; for (let k = 0; k < 4; k++) dot(g, k % 2 ? '#e8edf2' : '#c6d0da', x0 + 8 + smoke * (10 + k * 7), y0 - smoke * (8 + k * 5), 4 + Math.round(smoke * 8)); g.globalAlpha = 1; }
    if (u > 0 && u < 1) for (let k = 3; k >= 0; k--) { const v = Math.max(0, u - k * .05); dot(g, k ? 'rgba(236, 240, 244, .45)' : '#15151a', x0 + (x1 - x0) * v, y0 + (y1 - y0) * v - Math.sin(v * Math.PI) * 26, k ? 3 : 5); }
    impactStar(g, x1, y1, phase(age, shot + .25, shot + .5), 17, ['#d8322a', '#ff9a2e', '#fff0a8']);
  }
};

// Workshop: richtet die Krankenstation nach einigen Siegen her, gezählt wie das Training im Dojo
on('win', ({ view, strength }) => {
  const shop = hasRoom('workshop'), bay = hasRoom('sickbay');
  if (!shop || !bay?.used) return;
  if (strength < LESSON_STRENGTH) return view.append(element('p', 'label', 'They were too weak to count for your workshop.'));
  shop.won = (shop.won || 0) + 1;
  if (shop.won < WORKSHOP_WINS) view.append(element('p', '', `Your workshop repairs the sick bay: ${shop.won} of ${WORKSHOP_WINS} battles`));
  else {
    delete shop.won;
    delete bay.used;
    playSound('build', 1.4);
    view.append(element('p', 'fresh', 'Your workshop is done: the sick bay is ready again!'));
  }
  afterDeal();
});
on('deal', () => {                   // anderswo hergerichtet: die Zählung beginnt beim nächsten Mal von vorn
  const shop = hasRoom('workshop');
  if (shop?.won && !hasRoom('sickbay')?.used) delete shop.won;
});

// ---------- Bauen ----------
const hasGalleon = () => game.shipLevel === SHIPS.length - 1;
function atShipyard() {
  const here = placeUnderShip();
  return !!here && !here.enemy && !!here.services?.includes('shipyard');
}
const yardOpen = () => atShipyard() || !!game.dream && !!hasRoom('workshop');      // für Räume, nicht für Etappen
const stagePrice = (stage = dreamStage()) => stage === 0 && game.extraRoom ? 0 : roomPrice(DREAM_STAGES[stage].price);
const canBuildStage = () => hasGalleon() && dreamStage() < DREAM_STAGES.length && atShipyard() && game.berry >= stagePrice();
// Die Werft im Heimathafen gilt auch für die Etappen, das soll dort stehen
const yardEffect = TOWN.shipyard.effect;
TOWN.shipyard.effect = level => yardEffect(level).replace('Ship rooms cost', 'Ship rooms and your flagship cost');
const cutDreamName = text => text.trim().slice(0, DREAM_NAME).trim();
function payStage() {
  const price = stagePrice();
  if (price) playSound('coin');
  game.berry -= price;
}
function layKeel(name, figure) {
  if (game.dream || !canBuildStage()) return;
  payStage();
  game.dream = { stage: 1, name, figure };
  delete game.dreamHint;
  placeRooms(game);
  dreamSpot = freeChamber();
  showNewShip();
}
function buildStage() {
  if (!canBuildStage()) return;
  if (!game.dream) return askToChristen();
  payStage();
  game.dream.stage++;
  dreamSpot = freeChamber();
  showNewShip();
}
function showNewShip() {
  applyFlag(game.flag);
  afterDeal();
  celebrateShip();
}
let wantedSpot = null;
on('deal', () => { if (game.dream) { const fresh = wantedSpot !== null && game.rooms.find(r => r.spot === undefined); if (fresh) fresh.spot = wantedSpot; placeRooms(game); } });
function fitRoom(type, spot) {
  if (!yardOpen()) return;
  wantedSpot = spot;
  buildRoom(type);
  wantedSpot = null;
}
function swapRoom(type, old) {
  wantedSpot = old.spot;             // gilt, bis die Rückfrage beantwortet ist
  askToReplace(type, old);
}

// ---------- Bilder: das Schiff auf der Karte und im Kampf ----------
const figureArts = {};
const figureArt = id => figureArts[id] ||= sprite(drawnIcon(...FIGURES[id].rows), 13, 12);
// Doppelt so groß mit runden Kanten (Scale2x): für den Querschnitt
const bigFigures = {};
const bigFigure = id => bigFigures[id] ||= sprite(p => {
  const { rows } = FIGURES[id], at = (x, y) => rows[y]?.[x] || '.';
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    const up = at(x, y - 1), right = at(x + 1, y), down = at(x, y + 1), left = at(x - 1, y);
    [[left === up && left !== down && up !== right, up], [up === right && up !== left && right !== down, right], [down === left && down !== right && left !== up, left], [right === down && right !== up && down !== left, down]]
      .forEach(([round, other], n) => { const color = ICON_INKS[round ? other : c]; if (color) p(color, x * 2 + n % 2, y * 2 + (n >> 1)); });
  }));
}, 26, 24);
// Reling, Schatten, helle und dunkle Planke, Kiel
const DREAM_WOOD = { rail: '#f0c070', shade: '#4a2014', plank: '#9a4d2c', dark: '#7f3b20', keel: '#35160c' };
// Das fertige Schiff führt oben Segel in der Farbe der Flagge, ab der zweiten Etappe sind die Geschützreihen hell gestrichen
const topLook = look => ({ ...look, sail: [look.flag, darker(look.flag, .88), darker(look.flag, .72)] });
const GUN_BAND = '#ead6a6';
const DREAM_SIDE = [{ deck: 45, castle: 7, guns: 1 }, { deck: 42, castle: 8, guns: 2 }, { deck: 41, castle: 12, guns: 2 }];
const drawDreamSide = (look, stage, figure) => withPoses(air => sprite(p => {
  const o = SHIP_SIDE, t = SHIP_TOP, { deck, castle, guns } = DREAM_SIDE[stage - 1], grand = stage === 3, wood = DREAM_WOOD, keel = 61;
  drawRope(p, o + 12, 10, o, t + 34); drawRope(p, o + 51, 8, o + 63, t + 34); drawRope(p, o + 33, 4, o + 51, 12); drawRope(p, o + 32, 4, o + 13, 14);
  for (const [x, y, w] of grand ? [[12, 7, 18], [51, 5, 19], [32, 0, 25]] : [[12, 11, 16], [51, 8, 17], [32, 2, 24]]) {
    drawMast(p, o + x, y, t + deck);
    const low = t + deck - 6, tiers = grand ? [[6, w - 10, 6], [15, w - 5, 9], [27, w - 1, 11]] : [[5, w - 7, 9], [17, w - 2, 12]];
    for (const [n, [dy, wide, high]] of tiers.entries()) drawSailSide(p, grand && !n ? topLook(look) : look, o + x, y + dy, wide, high, false, air);
    const [last, , high] = tiers.at(-1), top = y + last + high + 3;
    drawSailSide(p, look, o + x, top, w + 1, Math.max(5, low - top), x === 32 || grand, air);
    if (grand) { p('#ffe08a', o + x - 1, y, 4); p('#5d3a1e', o + x - 2, y + 4, 6, 2); p('#ffe08a', o + x - 2, y + 4, 6); }      // Mastkorb
    if (grand && x !== 32) drawPennant(p, look, o + x, Math.max(0, y - 2), air);
  }
  drawPennant(p, look, o + 32, 0, air);
  // Rumpf: goldene Reling, farbiges Band in der Farbe der Flagge
  for (let n = 0; n < 62; n++) {
    const u = n / 61 * 2 - 1, back = u < -.55 ? castle : u < -.38 ? castle >> 1 : 0, top = t + deck - Math.round(5 * u * u * (u > 0 ? 1.4 : 1)) - back, bottom = t + keel - Math.round(Math.abs(u) ** (u > 0 ? 3 : 8) * (keel - deck) * .85);
    for (let y = top; y <= bottom; y++) {
      const d = y - top - back;
      const row = y - t - deck;
      p(y === top ? wood.rail : y === top + 1 ? wood.shade : stage > 1 && d > 7 && y < bottom - 2 && row > 7 && row < 17 && row !== 12 ? row === 11 || row === 16 ? '#c9ac74' : GUN_BAND : d === 3 || d === 7 && stage > 1 ? look.trim : d > 3 && d < 7 ? d === 6 ? darker(look.flag, .7) : look.flag : y > bottom - 2 ? wood.keel : d % 3 ? wood.plank : wood.dark, o + n, y);
    }
  }
  for (let row = 0; row < guns; row++) for (let x = 16 + row * 3; x < 53; x += 7) { p('#ffd76a', o + x, t + deck + 9 + row * 4, 4); p('#1d0f07', o + x, t + deck + 10 + row * 4, 4, 2); }
  for (let x = 2; x < 15; x += 5) for (let y = grand ? 2 : 1; y > 0; y--) { p(wood.shade, o + x - 1, t + deck - castle - 1 + y * 5 - 1, 5, 4); p('#ffe9a0', o + x, t + deck - castle - 1 + y * 5 - 1, 3, 3); }      // Heckfenster
  if (grand) { p('#ffe08a', o - 1, t + deck - castle - 6, 18); p('#c8923a', o - 1, t + deck - castle - 5, 18); for (const x of [0, 7, 15]) p('#ffe08a', o + x, t + deck - castle - 9, 2, 3); }
  p('#5d3a1e', o - 2, t + deck - castle - 11, 1, 9); p('#ffe08a', o - 4, t + deck - castle - 13, 4, 4); p('#fffbe0', o - 3, t + deck - castle - 12, 2, 2);      // Hecklaterne
  p(wood.shade, o + 55, t + deck - 1, 6, 4); p('#ffd76a', o + 55, t + deck - 1, 6);
  look.extra?.(p, o, t, 2);        // Trophäen der Seekönige (js/seakings.js)
  figurePixels(p, figure, 63, t + deck - 13);
}, 76, 82));
const figurePixels = (p, id, left, top) => FIGURES[id].rows.forEach((row, y) => [...row].forEach((c, x) => { if (ICON_INKS[c]) p(ICON_INKS[c], left + x, top + y); }));
const FIGURE_COLORS = { lion: ['#ff8a2a', '#ffe07a'], dragon: ['#3fae5a', '#a0f0b0'], swan: ['#ffffff', '#ffb52e'], skull: ['#f4ecdf', '#8c1f1a'], phoenix: ['#d8322a', '#ffe07a'], kraken: ['#8a3fd0', '#d0a0ff'] };
const drawDreamFront = (look, stage, figure, fromBehind) => withPoses(air => sprite(p => {
  const grand = stage === 3, half = 17, hull = [33, 35, 37][stage - 1], x = 38, bottom = 80, top = bottom - hull, wood = DREAM_WOOD, sails = grand ? [[14, 7], [24, 9], [33, 11], [39, 13]] : [[18, 10], [30, 13], [38, 16]];
  for (let r = 0; r <= hull; r++) {
    const v = r / hull, deck = v < .33, width = Math.round(half * (fromBehind ? (v < .3 ? .76 + v * .8 : v > .92 ? .8 : 1) : v < .35 ? .85 + v * .43 : (1 - ((v - .35) / .65) ** 2.4) * .92 + .08));
    for (let c = -width; c < width; c++) {
      const edge = c === -width || c === width - 1, band = r - Math.ceil(hull * .33);
      p(edge ? wood.shade : deck ? (c % 3 ? '#d3a56c' : '#b98a55') : band < 1 || band === 5 ? look.trim : band < 5 ? band === 4 ? darker(look.flag, .7) : look.flag  : stage > 1 && band > 6 && band < 12 && band !== 9 ? GUN_BAND : r > hull - 2 ? wood.keel : r % 3 === 0 ? wood.dark : wood.plank, x + c, top + r);
    }
  }
  if (fromBehind) {
    for (let row = 0; row < (stage > 1 ? 2 : 1); row++) for (const c of [-11, -4, 3, 10]) { p(wood.shade, x + c - 1, top + 19 + row * 7, 5, 5); p('#ffe08a', x + c, top + 20 + row * 7, 3, 3); }
    p(wood.shade, x - 1, bottom - 4, 2, 5);
  } else {
    const [main, light] = FIGURE_COLORS[figure], y = top + Math.round(hull * .36);
    p(OUTLINE, x - 5, y - 1, 10, 10); p(main, x - 4, y, 8, 8); p(light, x - 2, y + 2, 4, 5); p(OUTLINE, x - 3, y + 3, 2, 2); p(OUTLINE, x + 1, y + 3, 2, 2); p(main, x - 1, y + 8, 2, 7);
    if (stage > 1) for (const c of [-13, 11]) { p('#ffd76a', x + c, top + 20, 3); p('#1d0f07', x + c, top + 21, 3, 3); }
  }
  drawMast(p, x - 1, 0, top + 6);
  let y = top + 5 - sails.reduce((sum, s) => sum + s[1] + 1, 0);
  sails.forEach(([width, high], n) => { drawSailFlat(p, grand && !n ? topLook(look) : look, x, Math.max(1, y), width, high, fromBehind, n === sails.length - 1, air); y += high + 1; });
  drawPennant(p, look, x - 1, 0, air);
  if (stage > 1) for (const c of grand ? [-18, 16] : [16]) { p('#5d3a1e', x + c, top - 4, 1, 8); p('#ffe08a', x + c - 1, top - 7, 4, 4); p('#fffbe0', x + c, top - 6, 2, 2); }
  look.extraFront?.(p, { x, half, top, bottom, mast: 0, lamp: .7 }, fromBehind);
}, 76, 82));
const dreamArt = (look, stage, figure) => ({ side: drawDreamSide(look, stage, figure), up: drawDreamFront(look, stage, figure, true), down: drawDreamFront(look, stage, figure, false) });
tune('ownShips', (ships, look) => game?.dream ? [...ships.slice(0, -1), dreamArt(look, game.dream.stage, game.dream.figure)] : ships);
tune('flagShip', (art, look, level) => game?.dream && level === SHIPS.length - 1 ? drawDreamSide(look, game.dream.stage, game.dream.figure) : art);

// ---------- Bilder: Querschnitt ----------
// Alles in Bildpunkten von 344 x 168, beim Malen doppelt so groß. Nur die Gesichter haben ihre volle Auflösung.
const DECK_W = 344, DECK_H = 168, DECK_SEA = 128, DECK_FLOOR = 81;
const HULL_X = 22, HULL_LONG = 284;
const CHAMBERS = [[62, 85], [121, 85], [180, 85], [121, 118], [36, 50]], CHAMBER_W = 54, CHAMBER_H = 27;
const HOLDS = [[68, 118, 48, 27], [180, 118, 36, 25]];
const hullTop = x => { const u = (x - HULL_X) / HULL_LONG; return Math.round(DECK_FLOOR + 1 - Math.max(0, (u - .76) / .24) ** 2 * 15 - (u < .1 ? 7 : 0)); };
const hullBottom = x => { const u = (x - HULL_X) / HULL_LONG * 2 - 1; return Math.round(152 - Math.abs(u) ** (u > 0 ? 3 : 7) * (u > 0 ? 78 : 40)); };
const dashedBox = (p, color, x, y, w, h) => { for (let n = 0; n < w; n += 5) { p(color, x + n, y, Math.min(3, w - n)); p(color, x + n, y + h - 1, Math.min(3, w - n)); } for (let n = 0; n < h; n += 5) { p(color, x, y + n, 1, Math.min(3, h - n)); p(color, x + w - 1, y + n, 1, Math.min(3, h - n)); } };

function drawDreamRig(look, stage, beat) {
  const grand = stage === 3, yard = grand ? '#e8b83e' : '#5d3a1e';
  return sprite(p => {
    const masts = grand ? [[104, 7, 40], [166, 1, 56], [232, 5, 44]] : [[104, 16, 38], [166, 7, 50], [232, 13, 40]];
    for (let n = 0; n < 3; n++) { drawRope(p, 104, 18 - n, 26 + n * 8, 78); drawRope(p, 232, 14 + n, 300 - n * 6, 68 + n * 3); }
    drawRope(p, 166, 9, 104, 24); drawRope(p, 167, 9, 232, 20);
    for (const [x, y, w] of masts) {
      p('#3a2010', x - 1, y, 5, DECK_FLOOR - y); p('#7b522c', x, y, 3, DECK_FLOOR - y); p('#a8733c', x, y, 1, DECK_FLOOR - y);
      const sails = grand ? [[7, w * .55, 8], [18, w * .78, 11], [32, w, 47 - y - 32]] : [[7, w * .7, 11], [21, w, 47 - y - 21]];
      sails.forEach(([dy, wide, high], n) => {
        const last = n === sails.length - 1;
        drawSailSide(p, grand && !n ? topLook(look) : look, x + 1, y + dy, Math.round(wide), high, false, { wind: 1, beat });
        p(yard, x - Math.round(wide / 2) - 2, y + dy - 2, Math.round(wide) + 7, 2); if (grand) p('#fff0a0', x - Math.round(wide / 2) - 2, y + dy - 2, Math.round(wide) + 7);
        if (last && (x === 166 || grand)) { const s = x === 166 && high >= 14 ? 2 : 1, rows = look.emblem; rows.forEach((row, r) => [...row].forEach((c, k) => { if (c === '#') p(look.mark, x + 3 - Math.round(row.length * s / 2) + k * s, y + dy + Math.floor((high - rows.length * s) / 2) + r * s, s, s); })); }
      });
      if (grand) { p('#5d3a1e', x - 4, y + 3, 11, 3); p('#ffe08a', x - 4, y + 2, 11); }
      drawPennant(p, look, x, Math.max(0, y - 1), { wind: 2, beat });
    }
  }, DECK_W, DECK_H);
}
// Rumpf und alles Feste außen. stage 0: schon das fertige Schiff, für den Bauplan
function drawDreamHull(look, stage, figure) {
  const grand = stage === 3, open = CHAMBERS.slice(0, DREAM_STAGES[stage - 1].rooms), noise = makeNoise(seeded(77), 80, 40), art = sprite(p => {
    // Heckkajüte
    if (grand) {
      for (let y = 46; y < 82; y++) p(y % 4 ? '#8a4527' : '#6d311a', 30, y, 66);
      p('#c8923a', 27, 43, 72, 3); p('#ffe08a', 27, 43, 72); p('#4a2014', 30, 46, 66);
      for (let x = 29; x < 98; x += 6) p('#ffe08a', x, 37, 2, 6); p('#ffe08a', 28, 36, 70); p('#c8923a', 28, 37, 70);
      for (const x of [28, 96]) { p('#c8923a', x - 1, 32, 4, 11); p('#ffe08a', x - 1, 32, 2, 11); p('#ffe08a', x, 30, 2, 2); }
      for (const y of [52, 65]) { p('#4a2014', 23, y - 1, 8, 9); p('#ffe08a', 24, y, 6, 7); p('#c8923a', 26, y, 1, 7); }
    }
    for (let x = HULL_X; x < HULL_X + HULL_LONG; x++) {
      const top = hullTop(x), bottom = hullBottom(x);
      for (let y = top; y <= bottom; y++) {
        const d = y - top, seam = (y + 2) % 4 === 0, joint = (x * 7 + Math.floor((y + 2) / 4) * 53) % 97 === 0, n = noise(x / 9, y / 5);
        const raw = stage === 1 && y > 114;      // noch ohne Farbe: heller Rohbau
        p(d === 0 ? '#ffe08a' : d === 1 ? '#c8923a' : d === 2 ? '#4a2014' : y > bottom - 3 ? '#35160c'
          : raw ? seam || joint ? '#8d683e' : n > .55 ? '#c99a60' : '#b98a55'
            : y > DECK_SEA + 6 && !raw ? seam ? '#5a1a1c' : n > .5 ? '#8a2f2c' : '#7a2727'      // unter Wasser rot gestrichen
              : seam || joint ? '#6d311a' : n > .55 ? '#a2532f' : '#924828', x, y);
      }
    }
    // Band in der Farbe der Flagge, das zum Bug hin ansteigt
    for (let x = HULL_X; x < HULL_X + HULL_LONG; x++) { const y = hullTop(x) + 5; p(look.trim, x, y); p(look.flag, x, y + 1, 1, 5); p(darker(look.flag, .7), x, y + 5); p(look.trim, x, y + 6); }
    for (const x of [30, 41]) { p('#4a2014', x - 1, 90, 9, 13); p('#ffe08a', x, 91, 7, 11); p('#c8923a', x + 3, 91, 1, 11); p('#c8923a', x, 96, 7); }
    // Kammern: helle Schnittkante, dahinter dunkel
    const cut = (x, y, w, h) => { p('#3a1a0e', x - 4, y - 4, w + 8, h + 8); p('#d8a565', x - 3, y - 3, w + 6, h + 6); p('#f0c890', x - 3, y - 3, w + 6); p('#7a4a28', x - 1, y - 1, w + 2, h + 2); p('#1c1018', x, y, w, h); };
    for (const [x, y] of open) cut(x, y, CHAMBER_W, CHAMBER_H);
    if (stage > 1) for (const hold of HOLDS) cut(...hold);
    else for (let x = 60; x < 236; x += 11) { p('#7b5630', x, 116, 3, hullBottom(x) - 119); p('#d8b078', x, 116, 1, hullBottom(x) - 119); }      // Spanten
    // Bug: Ankerklüse, Anker, Geschütze
    p('#4a2014', 246, 92, 7, 7); p('#1c1018', 247, 93, 5, 5);
    for (let n = 0; n < 9; n++) p(n % 2 ? '#8c98a8' : '#5c6878', 249, 95 + n * 2, 2, 2);
    p('#5c6878', 248, 112, 4, 10); p('#8c98a8', 248, 112, 1, 10); p('#5c6878', 243, 119, 14, 3); p('#5c6878', 242, 116, 3, 4); p('#5c6878', 255, 116, 3, 4);
    if (grand) for (const [x, y] of [[262, 84], [276, 80]]) { p('#ffe08a', x, y + 9, 7); p('#c8923a', x + 3, y + 6, 1, 7); }
    // Reling
    for (let x = grand ? 100 : 52; x < 262; x += 7) { p('#6d311a', x, DECK_FLOOR - 5, 1, 5); }
    p('#a8733c', grand ? 100 : 52, DECK_FLOOR - 6, 262 - (grand ? 100 : 52)); p('#5d3a1e', grand ? 100 : 52, DECK_FLOOR - 5, 262 - (grand ? 100 : 52));
    // Bugspriet
    for (let n = 0; n < 30; n++) p(n < 28 ? '#7b522c' : '#ffe08a', 298 + n, 61 - (n >> 1), 2, 3);
    // Hecklaternen
    for (const y of grand ? [22] : [62]) { p('#5d3a1e', 25, y + 8, 2, 11); p('#c8923a', 22, y, 8, 9); p('#ffe9a0', 23, y + 2, 6, 5); p('#ffe08a', 24, y - 2, 4, 2); }
  }, DECK_W, DECK_H);
  const g = art.getContext('2d'), figureHead = bigFigure(figure);
  g.fillStyle = '#4a2014'; g.fillRect(296, 70, 12, 6); g.fillStyle = '#ffe08a'; g.fillRect(296, 70, 12, 1);
  g.drawImage(figureHead, 299, 57);
  return art;
}

// Einrichtung: back hinter den Leuten, front davor. Koordinaten ab der linken oberen Ecke der Kammer, der Boden beginnt bei y = 24.
const CHAMBER_FLOOR = 24;
function chamberBase(p, wall, line, floor, step = 7) {
  p(wall, 0, 0, CHAMBER_W, CHAMBER_H);
  if (step) for (let x = step; x < CHAMBER_W; x += step) p(line, x, 0, 1, CHAMBER_FLOOR);
  p('rgba(0, 0, 0, .28)', 0, 0, CHAMBER_W, 2);
  p(floor[0], 0, CHAMBER_FLOOR, CHAMBER_W, 3); p(floor[1], 0, CHAMBER_FLOOR, CHAMBER_W); for (let x = 4; x < CHAMBER_W; x += 9) p(floor[2], x, CHAMBER_FLOOR + 1, 1, 2);
}
const CHAMBER_ART = {
  dojo: {
    back(p) {
      chamberBase(p, '#f2e6c8', '#c9a468', ['#a9a254', '#c8c274', '#8b8440'], 9);
      p('#7a3a1c', 0, 0, CHAMBER_W, 2); p('#c9a468', 0, 11, CHAMBER_W);
      p('#ffffff', 21, 3, 12, 12); p('#d8322a', 24, 5, 6, 8); p('#d8322a', 23, 6, 8, 6);
      p('#5d3a1e', 2, 5, 10, 1); p('#5d3a1e', 2, 10, 10, 1); lineOn(p, '#c4ccd6', 3, 3, 3, 16); lineOn(p, '#c4ccd6', 6, 3, 6, 15); lineOn(p, '#a8733c', 9, 2, 9, 17); p('#8c1f1a', 3, 14, 1, 4); p('#2c2c40', 6, 14, 1, 4);
      p('#d8322a', 42, 4, 1, 11); p('#ffe07a', 43, 4, 7, 9); p('#d8322a', 45, 6, 3, 1); p('#d8322a', 46, 7, 1, 4);
    },
  },
  sickbay: {
    back(p, { used }) {
      chamberBase(p, '#e6f1f2', '#cfe0e2', ['#8fb4ac', '#b4d2cb', '#76998f'], 9);
      p('#d8322a', 37, 3, 3, 9); p('#d8322a', 34, 6, 9, 3);
      p('#a8733c', 19, 9, 13, 1); ['#5fd8f0', '#ff8a9c', '#a0f0b0', '#ffe07a'].forEach((c, n) => { if (used && n % 3) return p('#c4ccd6', 20 + n * 3, 8, 2); p('#ffffff', 20 + n * 3, 4, 2, 1); p(c, 20 + n * 3, 5, 2, 4); });
      p('#9fc0c4', 45, 2, 8, 20); for (let x = 45; x < 53; x += 2) p('#c4dde0', x, 2, 1, 20); p('#7b8a99', 44, 1, 10);
    },
    front(p, { used }) {
      p('#5d3a1e', 1, 12, 2, 13); p('#5d3a1e', 20, 17, 2, 8); p('#ffffff', 3, 16, 17, 5); p('#c0d0e2', 3, 20, 17, 2); p('#a8733c', 3, 22, 17, 1); p('#e8f4ff', 3, 13, 5, 4);
      if (used) { p('#d8322a', 10, 16, 3, 2); p('#e6d4b0', 14, 15, 5, 2); p('#ffffff', 25, 22, 3, 2); p('#d8322a', 26, 22); p('#ffffff', 31, 23, 6); }
      else p('#4a8cc0', 9, 15, 11, 4);
    },
  },
  library: {
    back(p) {
      chamberBase(p, '#6a4428', '#553419', ['#8a5a30', '#b07a44', '#6a4120'], 0);
      const luck = seeded(41);
      for (const [x, w] of [[1, 21], [44, 9]]) {
        p('#3a2415', x, 1, w, 23);
        for (let row = 0; row < 3; row++) { p('#8a5a30', x + 1, 8 + row * 7, w - 2); for (let b = x + 1; b < x + w - 2; b += 2) { const high = 4 + Math.floor(luck() * 3); p(pickWith(luck, ['#d8483c', '#3f7fc4', '#e8b83e', '#4f9a58', '#8a3fd0', '#f1dfb4', '#c97a2a']), b, 8 + row * 7 - high, 2, high); p('rgba(0, 0, 0, .3)', b + 1, 8 + row * 7 - high, 1, high); } }
      }
      p('#a83232', 8, 24, 38); p('#e8b83e', 8, 25, 38);
    },
    front(p, { stone }) {
      p('#8a8272', 30, 21, 14, 3); p('#b0a894', 30, 21, 14);
      if (!stone) return dashedBox(p, '#9cd0ff', 31, 7, 12, 14);
      const [dark, mid, light] = { fruits: ['#4a2a6a', '#7f5aa8', '#b48ae0'], hideout: ['#2a4a34', '#4f7f5c', '#86b890'], wealth: ['#5a4a1c', '#a08638', '#dcc068'] }[stone] || ['#33465c', '#5f7a96', '#8ca6c0'];
      p(OUTLINE, 30, 5, 14, 17); p(mid, 31, 6, 12, 15); p(light, 31, 6, 12); p(light, 31, 6, 1, 15); p(dark, 42, 7, 1, 14);
      for (const [x, y, w] of [[33, 8, 3], [38, 8, 2], [33, 10, 1], [35, 10, 4], [33, 12, 2], [37, 12, 4], [34, 14, 5], [33, 16, 2], [37, 16, 3], [34, 18, 4]]) p(dark, x, y, w);
    },
  },
  vault: {
    back(p) {
      chamberBase(p, '#4d5666', '#3f4756', ['#38404c', '#6a7486', '#2c323c'], 9);
      for (let x = 3; x < CHAMBER_W; x += 9) for (const y of [4, 13, 20]) p('#8c98a8', x, y);
      for (let dy = -10; dy <= 10; dy++) { const w = Math.round(Math.sqrt(100 - dy * dy)); p('#23272f', 41 - w, 12 + dy, w * 2 + 1); }
      for (let dy = -9; dy <= 9; dy++) { const w = Math.round(Math.sqrt(81 - dy * dy)); p('#8c98a8', 41 - w, 12 + dy, w * 2 + 1); p('#c4ccd6', 41 - w, 12 + dy, Math.max(1, w >> 1)); }
      for (let dy = -6; dy <= 6; dy++) { const w = Math.round(Math.sqrt(36 - dy * dy)); p('#5c6878', 41 - w, 12 + dy, w * 2 + 1); }
      for (let n = 0; n < 8; n++) p('#e8b83e', Math.round(41 + Math.cos(n * Math.PI / 4) * 4), Math.round(12 + Math.sin(n * Math.PI / 4) * 4)); p('#ffe07a', 38, 12, 7); p('#ffe07a', 41, 9, 1, 7); p('#ffffff', 41, 12);
    },
  },
  galley: {
    back(p) {
      chamberBase(p, '#e0b27c', '#c79660', ['#a05a3a', '#c87a52', '#7e4228'], 0);
      for (let y = 4; y < 22; y += 4) for (let x = (y / 4 % 2) * 3; x < CHAMBER_W; x += 6) p('#cf9f68', x, y, 1, 3);
      p('#3a2415', 3, 3, 24); for (const [x, c] of [[5, '#8c98a8'], [11, '#c97a2a'], [17, '#5c6878']]) { p('#3a2415', x + 1, 4, 1, 2); p(c, x - 1, 6, 5, 4); p('rgba(255, 255, 255, .5)', x - 1, 6, 2, 1); }
      for (let n = 0; n < 3; n++) p('#a83a30', 23, 4 + n * 3, 2, 2);
      p('#4d5666', 38, 0, 5, 9); p('#8c98a8', 38, 0, 1, 9);
    },
    front(p) {
      p('#23272f', 30, 12, 21, 12); p('#4d5666', 31, 13, 19, 10); p('#8c98a8', 30, 11, 21, 2); p('#23272f', 34, 16, 13, 6);
      p('#5c6878', 35, 5, 11, 6); p('#8c98a8', 35, 5, 3, 6); p('#c4ccd6', 34, 4, 13); p('#e8a52e', 36, 4, 9);
      p('#7b4a24', 1, 15, 17, 2); p('#a8733c', 1, 15, 17); p('#5d3a1e', 2, 17, 1, 7); p('#5d3a1e', 16, 17, 1, 7); p('#f1dfb4', 3, 12, 6, 3); p('#c9862a', 3, 12, 6); p('#3fae5a', 11, 13, 4, 2); p('#d8322a', 12, 12, 2);
    },
  },
  gundeck: {
    back(p) {
      chamberBase(p, '#7a4a28', '#643a1e', ['#5a3418', '#8a5a30', '#432510'], 8);
      p('#3a2010', 0, 2, CHAMBER_W, 2);
      for (const x of [15, 42]) { p('#ffd76a', x - 1, 5, 11, 9); p('#8fd0f0', x, 6, 9, 7); p('#dff4ff', x, 6, 9, 2); p('#4a2014', x - 2, 3, 13, 2); }
      for (const x of [5, 32]) { p('#c9a468', x, 4, 1, 8); p('#8c1f1a', x - 1, 10, 3, 5); }
    },
    front(p) {
      for (const x of [3, 30]) {
        p('#1a1420', x, 13, 17, 7); p('#4a4a5c', x + 1, 14, 15, 5); p('#7a7ba6', x + 1, 14, 15); p('#1a1420', x + 15, 12, 4, 9); p('#5c5c74', x + 16, 13, 2, 7); p('#e8b83e', x + 4, 14, 1, 5); p('#e8b83e', x + 10, 14, 1, 5); p('#1a1420', x - 2, 15, 2, 3);
        p('#8a5a30', x + 1, 19, 13, 3); p('#b98a55', x + 1, 19, 13); for (const w of [2, 10]) { p('#1a1420', x + w, 20, 5, 5); p('#c99458', x + w + 1, 21, 3, 3); p('#5a3418', x + w + 2, 22); }
      }
      for (const [x, y] of [[22, 22], [25, 22], [24, 19]]) { p('#1a1420', x, y, 3, 3); p('#8c98a8', x, y); }
    },
  },
  workshop: {
    back(p) {
      chamberBase(p, '#b98a55', '#a3753f', ['#8a6238', '#c99a60', '#6a4622'], 11);
      p('#8a5a30', 17, 2, 25, 11); p('#d8b078', 18, 3, 23, 9);
      p('#a8733c', 20, 5, 1, 6); p('#5c6878', 19, 4, 4, 2); p('#c4ccd6', 25, 5, 9, 2); for (let x = 25; x < 34; x += 2) p('#8c98a8', x, 7); p('#7b4a24', 33, 4, 3, 5); p('#8c98a8', 38, 4, 1, 7); p('#d8322a', 38, 8, 1, 3);
      for (const [x, y, w] of [[1, 20, 13], [1, 17, 12], [2, 14, 10]]) { p('#5d3a1e', x, y, w, 4); p('#d39a5b', x, y, w, 3); p('#f0c890', x, y, w); p('#8f592d', x + w - 2, y + 1, 1, 1); }
    },
    front(p) {
      p('#5d3a1e', 29, 15, 22, 2); p('#c99458', 29, 14, 22, 2); p('#5d3a1e', 31, 17, 2, 7); p('#5d3a1e', 47, 17, 2, 7); p('#4d5666', 42, 10, 6, 4); p('#8c98a8', 42, 10, 6); p('#8f592d', 32, 12, 8, 2); p('#f0c890', 32, 12, 8);
    },
  },
};
const chamberArts = new Map();
function chamberArt(room, side) {
  const id = [room.type, side, !!room.used, room.stone].join('|');
  if (!chamberArts.has(id)) chamberArts.set(id, CHAMBER_ART[room.type][side] ? sprite(p => CHAMBER_ART[room.type][side](p, room), CHAMBER_W, CHAMBER_H) : null);
  return chamberArts.get(id);
}
// Laderaum: Hängematten links, Fässer und Kisten rechts
const holdArts = [];
const holdArt = n => holdArts[n] ||= sprite(p => {
  const [, , w, h] = HOLDS[n];
  p('#5a3820', 0, 0, w, h); for (let x = 6; x < w; x += 7) p('#4a2c17', x, 0, 1, h); p('#3a2010', 0, 0, w, 2); p('#7b522c', 0, h - 3, w, 3); p('#a8733c', 0, h - 3, w);
  if (n) for (const [x, y] of [[2, 13], [12, 13], [7, 4], [23, 13]]) { p('#3a2010', x, y, 9, 9); p('#a8733c', x + 1, y, 7, 9); p('#c99458', x + 2, y, 2, 9); p('#5c6878', x, y + 2, 9); p('#5c6878', x, y + 6, 9); }
  else for (const [x, y] of [[2, 6], [25, 6], [13, 15]]) { p('#3a2010', x, y - 3, 1, 4); p('#3a2010', x + 20, y - 3, 1, 4); }
}, HOLDS[n][2], HOLDS[n][3]);

const dreamLayers = new Map();       // Schiff je Etappe, Galionsfigur, Flagge und Tageszeit
function dreamLayer(name, look, id, mood, draw) {
  const full = [name, id, mood].join('|');
  if (!dreamLayers.has(full)) {
    if (dreamLayers.size > 24) dreamLayers.clear();
    const art = draw(), tint = TOWN_TINTS[mood];
    if (tint) { const g = art.getContext('2d'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint.replace(/[\d.]+\)$/, a => `${parseFloat(a) * .75})`); g.fillRect(0, 0, DECK_W, DECK_H); }
    dreamLayers.set(full, art);
  }
  return dreamLayers.get(full);
}
// Bauplan: das fertige Schiff als weiße Linien auf blauem Papier
let blueprint = null, blueprintOf = '';
function blueprintArt(look, id, figure) {
  if (blueprint && blueprintOf === id) return blueprint;
  blueprintOf = id;
  const all = makeCanvas(DECK_W, DECK_H), g = all.getContext('2d', { willReadFrequently: true });
  g.drawImage(drawDreamRig(look, 3, 0), 0, 0); g.drawImage(drawDreamHull(look, 3, figure), 0, 0);
  const { data } = g.getImageData(0, 0, DECK_W, DECK_H), light = (x, y) => { const n = (y * DECK_W + x) * 4; return x < 0 || y < 0 || x >= DECK_W || y >= DECK_H || data[n + 3] < 90 ? -1 : data[n] * .3 + data[n + 1] * .6 + data[n + 2] * .1; };
  const paper = ink('#1c4f8e'), fine = ink('#235a9c'), bold = ink('#2c68ad'), inside = ink('#27619f'), line = ink('#e8f4ff'), soft = ink('#7fb2e4');
  return blueprint = pixelArt(DECK_W, DECK_H, (x, y) => {
    const here = light(x, y), jump = Math.max(Math.abs(here - light(x + 1, y)), Math.abs(here - light(x, y + 1)));
    if ((here < 0) !== (light(x + 1, y) < 0) || (here < 0) !== (light(x, y + 1) < 0) || jump > 95) return line;
    if (here >= 0) return jump > 55 ? soft : inside;
    return x % 40 === 0 || y % 40 === 0 ? bold : x % 8 === 0 || y % 8 === 0 ? fine : paper;
  });
}

// ---------- Leute an Bord ----------
// Wer wo ist: erst die passenden Rollen, dann alle anderen
const ROOM_CREW = { library: 'archaeologist', sickbay: 'doctor', galley: 'cook', workshop: 'shipwright' };
function dreamCrew() {
  const [captain, ...rest] = game.crew.members, free = byStrength(game.crew.members).slice(1), rooms = {}, take = test => { const n = free.findIndex(test); return n < 0 ? null : free.splice(n, 1)[0]; };
  const pair = trainees();
  for (const { type } of game.rooms) if (ROOM_CREW[type]) rooms[type] = [take(m => m.role === ROOM_CREW[type] && !pair?.includes(m))];
  for (const { type } of game.rooms) if (!ROOM_CREW[type]) rooms[type] = type === 'dojo' ? (pair || [0, 1].map(() => take(m => !m.role))).map(m => { if (free.includes(m)) free.splice(free.indexOf(m), 1); return m; }) : Array.from({ length: type === 'gundeck' ? 2 : 1 }, () => take(m => !m.role));
  for (const { type } of game.rooms) rooms[type] = rooms[type].filter(m => m && (m !== captain || type === 'dojo'));
  return { captain: pair?.includes(captain) ? null : captain, rooms, deck: free.slice(0, 7), total: rest.length };
}
// Eine Person in voller Auflösung: ihr Bild aus der Crew-Liste auf zwei Beinen. x, y in Bildpunkten des Querschnitts, y = Boden
function drawMate(g, person, x, y, now, { seed = 0, captain = false, walk = 0, flip = false, lift = 0, lie = false } = {}) {
  const art = portraitArt(person, { captain }), bob = calmMotion.matches ? 0 : walk ? Math.abs(Math.round(Math.sin(now / 130 + seed) * 2)) : Math.round(Math.sin(now / 700 + seed * 1.7) * .8 + .2), px = Math.round(x * 2), py = Math.round((y - lift) * 2), step = walk && !calmMotion.matches ? Math.round(Math.sin(now / 130 + seed) * 3) : 0;
  g.fillStyle = 'rgba(0, 0, 0, .25)'; g.fillRect(px - 12, Math.round(y * 2) - 2, 24, 3);
  g.fillStyle = '#1a1420'; g.fillRect(px - 9 + step, py - 9, 8, 9); g.fillRect(px + 1 - step, py - 9, 8, 9);
  g.fillStyle = seed % 2 ? '#3d3a5c' : '#4a3a2c'; g.fillRect(px - 8 + step, py - 9, 6, 6); g.fillRect(px + 2 - step, py - 9, 6, 6);
  g.save();
  g.translate(px, py - 43 - bob);
  if (flip) g.scale(-1, 1);
  g.drawImage(art, -16, 0);
  g.restore();
}

// ---------- Das bewegte Bild ----------
const dreamLook = () => { const { figure } = game.dream || {}; return { look: flagLook(game.flag), id: [...Object.values(game.flag), figure].join('|') }; };
function paintDream(g, now, { hover = null, picked = null } = {}) {
  const stage = dreamStage(), { look, id } = dreamLook();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.imageSmoothingEnabled = false;
  if (!stage) {
    g.drawImage(blueprintArt(look, id, game.dreamHint?.figure || 'lion'), 0, 0, DECK_W * 2, DECK_H * 2);
    return;
  }
  const mood = skyMood(), kind = waterKind(game.ship.x, game.ship.y) || 'grand', lamp = TOWN_LAMPS[mood] || 0, still = calmMotion.matches, time = still ? 400 : now, figure = game.dream.figure;
  g.scale(2, 2);
  drawScenery(g, scenery(mood, kind, DECK_W, DECK_H, 100), time, 12);
  g.drawImage(dreamLayer('rig' + stage + (Math.floor(time / 640) % 2), look, id, mood, () => drawDreamRig(look, stage, Math.floor(time / 640) % 2)), 0, 0);
  const flagTop = stage === 3 ? 13 : 46;
  g.drawImage(FLAGS.own[Math.floor(time / 170) % 4], stage === 3 ? 28 : 18, flagTop);
  g.drawImage(dreamLayer('hull' + stage, look, id, mood, () => drawDreamHull(look, stage, figure)), 0, 0);
  if (lamp) {
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = lamp * .8;
    g.drawImage(GLOWS.warm, -8, stage === 3 ? -8 : 28, 70, 70);
    for (const x of [33, 45]) g.drawImage(GLOWS.warm, x - 18, 78, 40, 40);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  const { captain, rooms, deck } = dreamCrew(), slots = roomSlots(game);
  // Laderäume und das Leben darin
  if (stage > 1) HOLDS.forEach(([x, y], n) => g.drawImage(holdArt(n), x, y));
  if (stage > 1) for (const [n, [x, y]] of [[2, 6], [25, 6], [13, 15]].entries()) {
    const sway = Math.round(Math.sin(time / 900 + n) * 1), hx = HOLDS[0][0] + x, hy = HOLDS[0][1] + y;
    g.fillStyle = ['#c9a468', '#8fb0c8', '#c98a7a'][n];
    for (let k = 0; k <= 20; k++) g.fillRect(hx + k, hy + Math.round(Math.sin(k / 20 * Math.PI) * 5) + (k > 4 && k < 16 ? sway : 0), 1, 2);
    if (game.crew.deckhands.count > n) {
      g.fillStyle = '#f6cfa8'; g.fillRect(hx + 4, hy + 1 + sway, 4, 4); g.fillStyle = ['#d8322a', '#3fae5a', '#e8b83e'][n]; g.fillRect(hx + 4, hy + sway, 4, 2); g.fillStyle = ['#4a8cc0', '#8a3fd0', '#7a5230'][n]; g.fillRect(hx + 8, hy + 2 + sway, 8, 3);
      if (!still) { g.fillStyle = '#ffffff'; const u = (time / 2400 + n / 3) % 1; g.globalAlpha = 1 - u; g.fillRect(hx + 9 + Math.round(u * 4), hy - 1 - Math.round(u * 5), 2, 1); g.globalAlpha = 1; }
    }
  }
  // Kammern
  CHAMBERS.slice(0, slots).forEach(([x, y], n) => {
    const room = game.rooms.find(r => r.spot === n);
    g.save();
    g.beginPath(); g.rect(x, y, CHAMBER_W, CHAMBER_H); g.clip();
    if (!room) {
      const beat = still ? .7 : .55 + Math.sin(time / 420) * .3, p = (c, a, b, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x + a, y + b, w, h); };
      p('#2a1a18', 0, 0, CHAMBER_W, CHAMBER_H); for (let k = 0; k < CHAMBER_W; k += 7) p('#352220', k, 0, 1, CHAMBER_H); p('#4a2f22', 0, 24, CHAMBER_W, 3);
      g.globalAlpha = beat; dashedBox(p, '#9cd0ff', 2, 2, CHAMBER_W - 4, 21); p('#ffe14d', 25, 7, 3, 11); p('#ffe14d', 21, 11, 11, 3); g.globalAlpha = 1;
    } else {
      g.drawImage(chamberArt(room, 'back'), x, y);
      paintRoomLife(g, room, x, y, time, rooms[room.type] || [], still);
      const glow = { galley: 'fire', library: 'magic' }[room.type] || 'warm';
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = .16 + lamp * .14 + (still ? 0 : Math.sin(time / 190 + n * 2) * .02);
      g.drawImage(GLOWS[glow], x + 7, y - 14, 40, 40);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    g.restore();
    if (n === picked || n === hover) {
      g.fillStyle = n === picked ? '#ffe14d' : '#ffffff';
      for (const [a, b, w, h] of [[-3, -3, 60, 1], [-3, CHAMBER_H + 2, 60, 1], [-3, -3, 1, 33], [CHAMBER_W + 2, -3, 1, 33]]) g.fillRect(x + a, y + b, w, h);
    }
  });
  if (stage < 3) {                     // was noch kommt
    const p = (c, a, b, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(a, b, w, h); };
    g.globalAlpha = .75;
    if (stage < 2) dashedBox(p, '#dff0ff', CHAMBERS[3][0], CHAMBERS[3][1], CHAMBER_W, CHAMBER_H);
    dashedBox(p, '#dff0ff', CHAMBERS[4][0], CHAMBERS[4][1] - 6, CHAMBER_W, CHAMBER_H - 2);
    g.globalAlpha = 1;
  }
  paintDeckLife(g, stage, captain, deck, time);
  paintSeaCut(g, time, WATER_TONES[kind], lamp);
}
function paintRoomLife(g, room, x, y, time, crew, still) {
  const { type } = room, floor = y + CHAMBER_FLOOR + 1, front = chamberArt(room, 'front'), box = (color, a, b, w = 1, h = w) => { g.fillStyle = color; g.fillRect(x + a, y + b, w, h); };
  const mates = (spots, options = () => ({})) => {      // Gesichter in voller Auflösung
    g.save(); g.scale(.5, .5);
    crew.forEach((person, n) => { if (person && spots[n]) drawMate(g, person, x + spots[n], floor, time, { seed: hashText(person.name) % 97, captain: person === game.crew.members[0], ...options(n) }); });
    g.restore();
  };
  if (type === 'dojo') {
    const beat = still ? 0 : Math.max(0, Math.sin(time / 330)) ** 6, side = Math.floor(time / 2074) % 2;
    mates(crew.length > 1 ? [15 + (side ? 0 : beat * 9), 40 - (side ? beat * 9 : 0)] : [27], n => ({ flip: n === 1, lift: n === side ? beat * 3 : 0 }));
    if (crew.length > 1 && beat > .75) { box('#ffffff', 27, 9, 2, 8); box('#ffffff', 24, 12, 8, 2); box('#ffe07a', 26, 11, 4, 4); }
    return;
  }
  if (type === 'vault') {
    // Je mehr Berry, desto höher der Haufen, in Zehnerschritten
    const rich = Math.min(11, Math.max(1, Math.floor(Math.log10(Math.max(1, game.berry)) * 2.2 - 11)));
    mates([10]);
    for (let r = 0; r < rich; r++) { const half = Math.round((1 - r / (rich + 1)) * 12); for (let k = -half; k <= half; k++) box((k * 5 + r * 3) % 7 === 0 ? '#fff4a8' : (k + r) % 3 ? '#e8b83e' : '#c8923a', 27 + k, 23 - r); }
    if (!still) for (let k = 0; k < 3; k++) { const u = Math.floor(time / 380 + k * 5), a = 17 + u * 7 % 20, b = 23 - u * 3 % Math.max(1, rich); if (Math.abs(a - 27) < 12 - (23 - b)) { box('#ffffff', a, b - 1, 1, 3); box('#ffffff', a - 1, b, 3, 1); } }
    box('#5a3418', 46, 18, 8, 6); box('#a8733c', 47, 19, 6, 4); box('#e8b83e', 46, 20, 8, 1); box('#ffe07a', 49, 20, 2, 2);
    return;
  }
  mates({ library: [25], sickbay: [35], galley: [24], gundeck: [11, 38], workshop: [25] }[type]);
  if (front) g.drawImage(front, x, y);
  if (still) return;
  if (type === 'galley') {
    for (let k = 0; k < 7; k++) { const high = 1 + Math.round(Math.abs(Math.sin(time / 110 + k * 1.9)) * 4); box('#ff7a1e', 35 + k * 2 - (k > 5), 22 - high, 1, high); if (high > 2) box('#ffe07a', 35 + k * 2 - (k > 5), 21, 1, 1); }
    for (let k = 0; k < 4; k++) { const u = (time / 1700 + k / 4) % 1; g.globalAlpha = (1 - u) * .75; box('#ffffff', 38 + k + Math.round(Math.sin(u * 7 + k) * 2), 4 - Math.round(u * 9) + 3, 2); }
  } else if (type === 'library' && room.stone) {
    for (let k = 0; k < 6; k++) { const u = (time / 2600 + k / 6) % 1; g.globalAlpha = Math.sin(u * Math.PI); box(k % 2 ? '#dff6ff' : '#8fdcff', 31 + k * 7 % 12, 20 - Math.round(u * 19)); }
  } else if (type === 'workshop') {
    const u = (time / 900) % 1;
    if (u < .45) for (let k = 0; k < 6; k++) { g.globalAlpha = 1 - u * 2; box(k % 2 ? '#ffe07a' : '#ff8a2a', 44 + Math.round(Math.cos(k * 1.1) * u * 18), 10 - Math.round(Math.sin(k * .6 + .3) * u * 16)); }
  } else if (type === 'gundeck') {
    const u = (time / 2300) % 1; if (u < .5) { g.globalAlpha = 1 - u * 2; box('#e8edf2', 23 + Math.round(u * 6), 12 - Math.round(u * 12), 2); }      // Lunte
  } else if (type === 'sickbay' && !room.used) {
    const u = (time / 1900) % 1; g.globalAlpha = 1 - u; box('#a0f0b0', 24, 12 - Math.round(u * 8), 1, 3); box('#a0f0b0', 23, 13 - Math.round(u * 8), 3, 1);
  }
  g.globalAlpha = 1;
}
function paintDeckLife(g, stage, captain, deck, time) {
  const back = stage === 3 ? [48, 43] : [39, 76];
  // Steuerrad am Heck
  const wheel = (x, y) => { g.fillStyle = '#5d3a1e'; g.fillRect(x + 3, y - 8, 2, 8); const turn = calmMotion.matches ? 0 : Math.sin(time / 1500) * .8; for (let n = 0; n < 8; n++) { const a = turn + n * Math.PI / 4; g.fillStyle = n % 2 ? '#c8923a' : '#ffe08a'; g.fillRect(Math.round(x + 4 + Math.cos(a) * 5) - 1, Math.round(y - 11 + Math.sin(a) * 5) - 1, 2, 2); g.fillStyle = '#a8733c'; g.fillRect(Math.round(x + 4 + Math.cos(a) * 3), Math.round(y - 11 + Math.sin(a) * 3), 1, 1); } g.fillStyle = '#ffe08a'; g.fillRect(x + 3, y - 12, 2, 2); };
  g.save(); g.scale(.5, .5);
  if (captain) drawMate(g, captain, back[0], back[1], time, { captain: true, seed: 3 });
  const from = stage === 3 ? 108 : 66, wide = 256 - from;
  deck.forEach((person, n) => {
    const seed = hashText(person.name) % 97, walks = n % 2 === 0, home = from + wide * (n + .5) / Math.max(1, deck.length), phase2 = (time / (5200 + seed * 40) + seed / 97) % 2, there = phase2 < 1 ? phase2 : 2 - phase2;
    const pause = there < .12 || there > .88;
    drawMate(g, person, home + (walks && !calmMotion.matches ? (Math.max(.12, Math.min(.88, there)) - .5) * Math.min(26, wide / Math.max(1, deck.length)) : 0), DECK_FLOOR, time, { seed, walk: walks && !pause, flip: phase2 >= 1 });
  });
  g.restore();
  wheel(back[0] + 9, back[1]);
}
// Vorn ist auch das Meer aufgeschnitten: man sieht den Rumpf unter Wasser und ein paar Fische
function paintSeaCut(g, time, tones, lamp) {
  const wave = x => Math.round(Math.sin(x / 13 + time / 620) * 1.1 + Math.sin(x / 5 - time / 900) * .6);
  for (let x = 0; x < DECK_W; x += 2) {
    const top = DECK_SEA + wave(x), inside = x > HULL_X + 4 && x < HULL_X + HULL_LONG - 40 && hullBottom(x) > top;
    const from = inside ? hullBottom(x) + 1 : top;
    g.globalAlpha = .62; g.fillStyle = tones[1]; g.fillRect(x, from, 2, DECK_H - from);
    g.globalAlpha = .4; g.fillStyle = tones[0]; if (DECK_H - 14 > from) g.fillRect(x, Math.max(from, DECK_H - 14 + wave(x * 3)), 2, 16);
    g.globalAlpha = inside ? .55 : .9; g.fillStyle = '#f2fbff'; if (!inside || (x >> 1) % 3 && (dreamStage() < 2 || x < 64 || x > 220)) g.fillRect(x, top, 2, 1);
  }
  g.globalAlpha = .12; g.fillStyle = '#ffffff';
  for (let n = 0; n < 5; n++) { const x = 10 + n * 78 + Math.sin(time / 2300 + n) * 6; for (let r = 0; r < 34; r += 2) g.fillRect(Math.round(x - r * .4), DECK_SEA + 4 + r, 5, 2); }
  g.globalAlpha = 1;
  if (!calmMotion.matches) for (let n = 0; n < 7; n++) {
    const speed = 9 + n * 5 % 8, right = n % 2, travel = (time / 1000 * speed + n * 97) % (DECK_W + 40) - 20, x = Math.round(right ? travel : DECK_W - travel), y = 156 + n * 5 % 9 + Math.round(Math.sin(time / 500 + n) * 1.5);
    g.fillStyle = ['#ffb52e', '#ff7a6a', '#8fe6ff', '#e8f4ff'][n % 4]; g.fillRect(x, y, 5, 2); g.fillRect(x + 1, y - 1, 3, 4); g.fillRect(right ? x - 2 : x + 5, y - 1, 2, 1 + Math.floor(time / 160 + n) % 2 * 2); g.fillStyle = '#12243c'; g.fillRect(right ? x + 3 : x + 1, y, 1, 1);
  }
}

// ---------- Eigenes Fenster ----------
const dreamPanel = element('section', 'box panel'), dreamContent = element('div'), dreamView = element('div', 'dreamView'), dreamPicture = makeCanvas(DECK_W * 2, DECK_H * 2);
dreamPanel.id = 'dreamPanel';
dreamPanel.hidden = true;
dreamPicture.setAttribute('aria-hidden', 'true');
{
  const close = button('X', true, () => {
    hideDream();
    const here = placeUnderShip();
    if (here && !shownPlace) showPlace(here);      // von hier kam man meistens
  });
  close.className = 'close';
  close.setAttribute('aria-label', 'Close');
  dreamPanel.append(close, dreamContent);
  $('crewPanel').after(dreamPanel);
}
let dreamSpot = 0, dreamHover = null, dreamShown = '', dreamPaintedAt = 0, dreamBerry = null;
function hideDream() { dreamPanel.hidden = true; }
function openDream() {
  if (!hasGalleon()) return;
  hideCrew(); hidePlace(); hideDivisions(); hideHome();
  if (dreamPanel.hidden && !dreamRoom(dreamSpot)) dreamSpot = freeChamber();      // gleich zur ersten freien Kammer
  dreamPanel.hidden = false;
  showDream();
  dreamPanel.scrollTop = 0;
}
const freeChamber = () => Math.max(0, CHAMBERS.slice(0, roomSlots(game)).findLastIndex((_, n) => !dreamRoom(n)));
const dreamRoom = spot => game.dream ? game.rooms.find(r => r.spot === spot) : undefined;
function dreamState() {
  return JSON.stringify([game.dream, game.rooms, game.lesson, game.extraRoom, yardOpen(), atShipyard(), dreamSpot, readStones(), libraryStone() && stoneAtIsland(libraryStone()), game.crew.members.length, hasRole('shipwright'), workingLevel('shipyard'),
    dreamStage() < DREAM_STAGES.length && game.berry >= stagePrice(), Object.values(ROOMS).map(({ price, refit }) => [canPay(price), refit && canPay(refit)])]);
}
function refreshDream() { updateDreamButton(); if (!dreamPanel.hidden && dreamState() !== dreamShown) showDream(); }
function showDream() { keepFocus(dreamPanel, drawDream); }
function drawDream() {
  const stage = dreamStage(), title = element('h2', '', stage ? game.dream.name : 'Your dream ship');
  if (stage) for (const [label, action] of [['Rename', askForDreamName], ['Figurehead', askForFigure]]) { const b = button(label, true, action); b.className = 'demote'; title.append(b); }
  dreamBerry = element('p', 'label', dreamBerryText());
  dreamView.replaceChildren(dreamPicture, ...(stage ? CHAMBERS.map(chamberButton) : []));
  dreamContent.replaceChildren(dreamBerry, title, dreamView, ...(stage ? [...chamberInfo(), ...stageOffer()] : stageOffer()));
  dreamShown = dreamState();
  explainPrices(dreamPanel);
  paintDreamWindow(performance.now());
  updateDreamButton();
}
const dreamBerryText = () => `${game.dream ? `Flagship · Rooms: ${game.rooms.length} of ${roomSlots(game)}` : 'Plans'} · You have ${formatBerry(game.berry)}`;
function paintDreamWindow(now) {
  dreamPaintedAt = now;
  paintDream(dreamPicture.getContext('2d'), now, { hover: dreamHover, picked: dreamSpot });
}
on('drawMini', (_, now) => {
  if (dreamPanel.hidden) return;
  if (!homePanel.hidden || !divisionPanel.hidden) return hideDream();      // es ist immer nur ein Fenster offen
  if (now - dreamPaintedAt > (calmMotion.matches ? 2000 : 80)) paintDreamWindow(now);
});
function chamberButton([x, y], n) {
  const open = n < roomSlots(game), room = dreamRoom(n), b = button('', true, () => { dreamSpot = n; playSound('click'); showDream(); });
  b.className = 'chamber';
  b.style.cssText = `left: ${(x - 3) / DECK_W * 100}%; top: ${(y - 3) / DECK_H * 100}%; width: ${(CHAMBER_W + 6) / DECK_W * 100}%; height: ${(CHAMBER_H + 6) / DECK_H * 100}%`;
  b.setAttribute('aria-label', b.title = room ? ROOMS[room.type].name : open ? 'Empty room' : `Comes with the ${DREAM_STAGES.find(s => s.rooms > n).name}`);
  b.setAttribute('aria-pressed', n === dreamSpot);
  b.onmouseenter = b.onfocus = () => { dreamHover = n; };
  b.onmouseleave = b.onblur = () => { dreamHover = null; };
  return b;
}
const yardHint = () => element('p', 'label', 'Sail to a shipyard to change this. With a Workshop on board, you could do it anywhere.');
function chamberInfo() {
  const room = dreamRoom(dreamSpot), box = element('div', 'chamberInfo'), head = element('div', 'personHead');
  if (dreamSpot >= roomSlots(game)) {
    box.append(element('b', '', 'Not built yet'), element('p', '', `This room comes with the ${DREAM_STAGES.find(s => s.rooms > dreamSpot).name}.`));
    return [box];
  }
  if (!room) {
    const left = Object.keys(ROOMS).filter(type => !hasRoom(type));
    box.append(element('b', '', 'Empty room'), element('p', '', `Choose what to build here. You can have ${DREAM_STAGES.at(-1).rooms} of the ${Object.keys(ROOMS).length} rooms in the end.`), ...(yardOpen() ? [] : [yardHint()]), roomCards(left, (type, price) => button(`Build: ${price}`, yardOpen() && canPay(ROOMS[type].price), () => fitRoom(type, dreamSpot))));
    return [box];
  }
  const { name, text, refit, status } = ROOMS[room.type], deal = element('div', 'deal');
  head.append(icon(room.type), element('b', 'personName', name));
  box.append(head, element('p', 'label', text), ...(room.type === 'library' && !room.stone && readStones().length ? [] : status(room)));
  if (room.type === 'library') box.append(...stonePicks(room));
  if (room.used) deal.append(button(`Refit: ${formatBerry(roomPrice(refit))}`, yardOpen() && canPay(refit), () => refitRoom(room)));
  if (deal.children.length) box.append(deal);
  const others = Object.keys(ROOMS).filter(type => !hasRoom(type)), swap = element('details');
  if (others.length) {
    swap.append(element('summary', '', 'Build something else here'), ...(yardOpen() ? [] : [yardHint()]), roomCards(others, (type, price) => button(`Replace: ${price}`, yardOpen() && canPay(ROOMS[type].price), () => swapRoom(type, room))));
    swap.open = swapOpen;
    swap.ontoggle = () => { swapOpen = swap.open; };
    box.append(swap);
  }
  return [box];
}
let swapOpen = false;
function roomCards(types, deal) {
  const grid = element('div', 'buildings');
  grid.append(...types.map(type => {
    const { name, price, text } = ROOMS[type], card = element('div', 'building'), head = element('div', 'personHead'), buttons = element('div', 'deal');
    head.append(icon(type), element('b', 'personName', name));
    buttons.append(deal(type, formatBerry(roomPrice(price))));
    card.append(head, element('p', '', text), buttons);
    return card;
  }));
  return grid;
}
function stonePicks(room) {
  const stones = readStones(), list = element('div', 'picks');
  if (!stones.length) return [];
  list.append(...stones.map(name => {
    const b = button('', yardOpen() || room.stone === name, () => chooseStone(name)), head = element('b', '', PONEGLYPHS[name].name);
    head.prepend(icon('poneglyph'));
    b.append(head, element('span', '', PONEGLYPHS[name].ability));
    b.className = room.stone === name ? 'picked' : '';
    b.setAttribute('aria-pressed', room.stone === name);
    return b;
  }));
  return [element('p', 'fresh', stones.length > 1 ? 'Choose the stone. Changing it is free.' : 'You have read this stone:'), list, ...(yardOpen() ? [] : [yardHint()])];
}
function stageOffer() {
  const stage = dreamStage(), list = element('div', 'dreamStages');
  if (stage === DREAM_STAGES.length) return [element('p', 'win', `The ${game.dream.name} is finished. No other ship is like her.`)];
  list.append(...DREAM_STAGES.map(({ name, text, short }, n) => {
    const card = element('div', `building ${n < stage ? 'done' : n > stage ? 'empty' : ''}`), head = element('div', 'personHead'), deal = element('div', 'deal'), price = n ? stagePrice(n) : stagePrice(0);
    head.append(icon('flagship'), element('b', 'personName', `${n + 1}. ${name}`), ...(n < stage ? [element('span', 'levels', 'Built')] : []));
    card.append(head);
    if (n < stage) return card;
    card.append(element('p', '', n === stage ? text : `Later: ${short}.`));
    if (n > stage) { card.append(element('p', 'label', formatBerry(price))); return card; }
    if (!price) card.append(element('p', 'fresh', 'You already paid for one more room, so the keel is free.'));
    deal.append(button(price ? `Build: ${formatBerry(price)}` : 'Lay the keel: free', canBuildStage(), buildStage));
    card.append(deal, ...(atShipyard() ? [] : [element('p', 'label', 'Sail to a shipyard to build it.')]));
    return card;
  }));
  const cheaper = [hasRole('shipwright') && 'your Shipwright', workingLevel('shipyard') && `the Shipyard in ${game.home.name}`].filter(Boolean).join(' and ');
  return [element('p', '', stage ? 'What comes next:' : 'Build the ship of your dreams from your Galleon, in three stages. She gets her own look on the map and in battle, and you choose the rooms inside. Your crew size stays the same.'), list, ...(cheaper ? [element('p', 'fresh', `All prices are lower thanks to ${cheaper}.`)] : [])];
}

// ---------- Name, Galionsfigur, Taufe ----------
function dreamInput(value) {
  const input = nameInput(value);
  input.maxLength = DREAM_NAME;
  input.setAttribute('aria-label', 'Name of your flagship');
  return input;
}
// Kleine Vorschau des Schiffs auf dem Meer, dazu die Auswahl. choice = { figure } wird direkt verändert
function figurePicker(choice, stage) {
  const box = element('div', 'farewell'), preview = makeCanvas(150, 84), g = preview.getContext('2d'), row = element('div', 'figures');
  preview.className = 'flagPreview';
  preview.setAttribute('aria-hidden', 'true');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Figurehead');
  row.append(...Object.entries(FIGURES).map(([id, { name }]) => {
    const b = button('', true, () => { choice.figure = id; playSound('pick'); draw(); });
    b.dataset.id = id;
    b.append(copyCanvas(bigFigure(id), ''), element('span', '', name));
    return b;
  }));
  function draw() {
    for (const b of row.children) { b.classList.toggle('chosen', b.dataset.id === choice.figure); b.setAttribute('aria-pressed', b.dataset.id === choice.figure); }
    g.imageSmoothingEnabled = false;
    g.drawImage(waterTile(waterKind(game.ship.x, game.ship.y) || 'grand'), 0, 0);
    g.drawImage(FLAGS.own[0], 8, 12, FLAG_W * 2, FLAG_H * 2);
    g.drawImage(drawDreamSide(flagLook(game.flag), stage, choice.figure), 62, 1);
  }
  draw();
  box.append(preview, element('div', 'label', 'Figurehead'), row);
  return box;
}
function askToChristen() {
  const { dreamHint } = game, choice = { figure: dreamHint?.figure || pick(Object.keys(FIGURES)) }, hint = dreamHint?.name || pick(DREAM_NAMES), input = dreamInput(hint), box = figurePicker(choice, 1), price = stagePrice();
  releaseKeys();
  box.append(element('div', 'label', 'Name'), input);
  ask({
    title: 'Name your flagship',
    text: `${dreamHint ? 'You remember the ship of your ancestor. ' : ''}${price ? `The keel costs ${formatBerry(price)}.` : 'The keel is already paid.'} You can change the name and the figurehead later for free.`,
    content: box, buttons: [{ label: 'Christen her', action: () => layKeel(cutDreamName(input.value) || hint, choice.figure) }, { label: 'Not yet' }],
  });
  input.select();
  input.focus({ preventScroll: true });
}
function askForDreamName() {
  const { dream } = game, input = dreamInput(dream.name), box = element('div', 'farewell');
  releaseKeys();
  box.append(input);
  ask({ title: 'Rename your flagship', content: box, buttons: [{ label: 'Rename', action: () => { dream.name = cutDreamName(input.value) || dream.name; afterDeal(); } }, { label: 'Cancel' }] });
  input.select();
  input.focus();
}
function askForFigure() {
  const { dream } = game, choice = { figure: dream.figure };
  releaseKeys();
  ask({ title: 'Choose a figurehead', content: figurePicker(choice, dream.stage), buttons: [{ label: 'Mount it', action: () => { dream.figure = choice.figure; playSound('build'); applyFlag(game.flag); afterDeal(); } }, { label: 'Cancel' }] });
}

// Taufe: die Flasche schwingt gegen den Bug und zerspringt. Spätere Etappen: die Kamera fährt am Schiff entlang zum neuen Teil.
const FEAST_W = 388, FEAST_H = 190, FEAST_MS = 4600, SMASH_AT = 1500;
const CONFETTI = ['#ffd84a', '#ff7a8c', '#7fe6ff', '#8cf0a0', '#e0a0ff', '#ffffff'];
function celebrateShip() {
  const { stage, name } = game.dream, first = stage === 1, canvasBox = makeCanvas(FEAST_W, FEAST_H), g = canvasBox.getContext('2d'), whole = makeCanvas(DECK_W * 2, DECK_H * 2), wholeG = whole.getContext('2d'), started = performance.now(), calm = calmMotion.matches;
  canvasBox.className = 'battleScene';
  canvasBox.setAttribute('role', 'img');
  canvasBox.setAttribute('aria-label', first ? `A bottle breaks at the bow of the ${name}` : `The ${name} leaves the dock`);
  const bow = [DECK_W * 2 - FEAST_W, 76], spot = CHAMBERS[DREAM_STAGES[stage - 1].rooms - 1], end = first ? bow : [Math.max(0, Math.min(DECK_W * 2 - FEAST_W, (spot[0] + 27) * 2 - FEAST_W / 2)), stage === 3 ? 6 : DECK_H * 2 - FEAST_H];
  const view = element('div'), line = element('p', '', first ? `"I name you ${name}! May the wind always be with you!"` : stage === 2 ? 'A second deck and a second row of cannons. There is a new room below, and it is empty.' : 'The tallest masts of this sea, golden lanterns and a great cabin. She is finished!');
  view.append(canvasBox, line);
  function frame() {
    const t = calm ? FEAST_MS : performance.now() - started;
    if (!canvasBox.isConnected && t > 600 || !game?.dream) return;
    paintDream(wholeG, performance.now(), { picked: first ? null : DREAM_STAGES[stage - 1].rooms - 1 });
    const pan = easeOut(t / 3000), from = first ? [bow[0], bow[1]] : [bow[0], 40], quake = first && t > SMASH_AT && t < SMASH_AT + 180 && !calm ? Math.round(Math.sin(t) * 2) : 0;
    const camX = Math.round(from[0] + (end[0] - from[0]) * pan) + quake, camY = Math.round(from[1] + (end[1] - from[1]) * pan);
    g.imageSmoothingEnabled = false;
    g.drawImage(whole, -camX, -camY);
    if (first) drawMate(g, game.crew.members[0], (550 - camX) / 2, (hullTop(275) * 2 + 1 - camY) / 2, performance.now(), { captain: true, seed: 3, lift: t > SMASH_AT && t < SMASH_AT + 1600 && !calm ? Math.abs(Math.sin((t - SMASH_AT) / 210)) * 4 : 0 });
    const feast = first ? t - SMASH_AT : t - 500;
    if (first) {                       // Pendel: hängt am Klüverbaum und trifft den Bug
      const hit = [604 - camX, 146 - camY], pivot = [hit[0] + 52, -26], long = Math.hypot(hit[0] - pivot[0], hit[1] - pivot[1]), aim = Math.atan2(hit[1] - pivot[1], hit[0] - pivot[0]);
      if (t < SMASH_AT) {
        const u = Math.min(1, t / SMASH_AT), angle = aim - (u < .55 ? .12 + Math.sin(u / .55 * Math.PI / 2) * .5 : .62 * (1 - ((u - .55) / .45) ** 2)), x = pivot[0] + Math.cos(angle) * long, y = pivot[1] + Math.sin(angle) * long;
        for (let n = 0; n < 40; n++) dot(g, '#e8d4a8', pivot[0] + (x - pivot[0]) * n / 40, pivot[1] + (y - pivot[1]) * n / 40, 2);
        g.save(); g.translate(Math.round(x), Math.round(y)); g.rotate(angle - Math.PI / 2);
        for (const [c, a, b, w, h] of [['#1a1420', -6, 4, 12, 22], ['#1a1420', -3, -6, 6, 11], ['#2f8f4b', -5, 5, 10, 20], ['#7fe0a0', -4, 6, 2, 17], ['#ffe07a', -2, -5, 4, 7], ['#f1dfb4', -5, 12, 10, 7], ['#d8322a', -2, 14, 4, 3]]) { g.fillStyle = c; g.fillRect(a, b, w, h); }
        g.restore();
      } else {
        const u = (t - SMASH_AT) / 1100;
        impactStar(g, hit[0], hit[1], Math.min(1, u * 2.4), 34, ['#ffe07a', '#fff6c8', '#ffffff']);
        if (u < 1) for (let n = 0; n < 60; n++) { const a = -Math.PI * chanceOf(n, 1, 5) * 1.1 + .15, v = 40 + chanceOf(n, 2, 5) * 95, x = hit[0] + Math.cos(a) * v * u, y = hit[1] + Math.sin(a) * v * u + u * u * 130; g.globalAlpha = 1 - u; dot(g, n % 5 === 0 ? '#3fae5a' : n % 3 ? '#fffbe0' : '#ffe9a0', x, y, n % 5 === 0 ? 5 : 3); }
        g.globalAlpha = 1;
      }
    }
    if (feast > 0) {
      for (let n = 0; n < 5; n++) {      // Feuerwerk
        const u = calm ? .7 : ((feast - n * 420) / 1700), x = 40 + chanceOf(n, stage, 3) * 300, top = 18 + chanceOf(n, stage, 9) * 40;
        if (u < 0 || u > 1) continue;
        g.globalAlpha = 1 - u;
        for (let ray = 0; ray < 20; ray++) for (const far of [.55, 1]) { const a = ray * Math.PI / 10, r = easeOut(u) * 34 * far; dot(g, CONFETTI[n], x + Math.cos(a) * r, top + Math.sin(a) * r + u * u * 16, 3); }
      }
      g.globalAlpha = 1;
      for (let n = 0; n < 70; n++) { const y = (chanceOf(n, 4, 2) * 240 + feast * (.045 + chanceOf(n, 5, 2) * .05)) - 240 * Math.max(0, 1 - feast / 900) - 60, spin = Math.floor(feast / 120 + n) % 3; if (y < FEAST_H) dot(g, CONFETTI[n % 6], wrapAt(chanceOf(n, 6, 2) * FEAST_W + Math.sin(feast / 400 + n) * 9, FEAST_W), calm ? chanceOf(n, 4, 2) * FEAST_H : wrapAt(y + 60, FEAST_H + 60) - 30, spin ? 3 : 1, 4); }
      // Namensschild
      const u = easeOut((feast - 350) / 500);
      if (feast > 350) {
        g.font = 'bold 21px Georgia, serif';
        const wide = Math.min(FEAST_W - 16, g.measureText(name).width + 46), x = FEAST_W / 2, y = 22 - (1 - u) * 60;
        g.fillStyle = '#1a1420'; g.fillRect(Math.round(x - wide / 2) - 2, Math.round(y) - 17, wide + 4, 36);
        g.fillStyle = '#c8923a'; g.fillRect(Math.round(x - wide / 2), Math.round(y) - 15, wide, 32); g.fillStyle = '#ffe08a'; g.fillRect(Math.round(x - wide / 2), Math.round(y) - 15, wide, 2);
        g.fillStyle = '#6d311a'; g.fillRect(Math.round(x - wide / 2) + 3, Math.round(y) - 12, wide - 6, 26);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2a1008'; g.fillText(name, x + 1, y + 3, FEAST_W - 50); g.fillStyle = '#ffe9a0'; g.fillText(name, x, y + 1, FEAST_W - 50);
      }
    }
    if (!calm) requestAnimationFrame(frame);
  }
  ask({ title: first ? 'A ship is born!' : stage === 2 ? 'The new hull is done!' : 'The new masts are up!', content: view, buttons: [{ label: first ? 'Step aboard' : 'Look inside', action: openDream }], mustChoose: true });
  frame();
  playSound(first ? 'christen' : 'launch');
}

// ---------- Klänge, leise wie die der Stadt (js/chimes.js) ----------
Object.assign(SOUNDS, {
  christen(t) {                        // die Flasche saust heran, zerspringt, dann ein heller Hafenruf
    const shift = musicShift(), hit = t + SMASH_AT / 1000;
    noise(t + .9, { freq: 320, to: 900, length: .55, volume: .035, attack: .45, type: 'bandpass' });
    thump(hit, .1);
    for (const [at, note] of [[0, 91], [.03, 96], [.07, 88], [.12, 94]]) bellTone(hit + at, note, .28, .016);
    noise(hit, { freq: 2600, to: 900, length: .4, volume: .035, attack: .005, type: 'bandpass' });
    [[.45, 60], [.6, 64], [.75, 67], [.95, 72], [1.15, 76]].forEach(([at, note]) => pluckString(soundBus, hit + at, note + shift, .9, .065));
    brass(hit + .95, [48, 55, 64].map(note => note + shift), 1.1, .015);
    [79, 84].forEach((note, n) => bellTone(hit + 1.2 + n * .1, note + shift, 1, .013));
  },
  launch(t) {                          // Holz knarzt, der Rumpf gleitet ins Wasser, dann dieselbe Melodie
    const shift = musicShift();
    creakSound(t, .6, .05, .8);
    splashSound(t + .55, .07, .9);
    thump(t + .6, .09);
    [[.9, 60], [1.05, 64], [1.2, 67], [1.4, 72], [1.6, 76], [1.8, 79]].forEach(([at, note]) => pluckString(soundBus, t + at, note + shift, .9, .06));
    brass(t + 1.4, [48, 55, 64].map(note => note + shift), 1.1, .014);
    bellTone(t + 1.9, 84 + shift, 1, .012);
  },
  broadside(t) { for (let n = 0; n < 6; n++) cannonSound(t + n * .065 + randBetween(0, .02), .16 - n * .012); woodHit(t + .5, .07); },
});

// ---------- Zeichen ----------
Object.assign(ICONS, {
  library: drawnIcon('kkkkkkkkkkkk', 'kbbbbbbbbbbk', 'kbrcgrBcvrbk', 'kbrcgrBcvrbk', 'kbrcgrBcvrbk', 'kbbbbbbbbbbk', 'kbvgBcrgcBbk', 'kbvgBcrgcBbk', 'kbvgBcrgcBbk', 'kbbbbbbbbbbk', 'kkkkkkkkkkkk', '.kk......kk.'),
  vault: drawnIcon('.kkkkkkkkkk.', 'kllllllllllk', 'klssssssssdk', 'klsskkkkssdk', 'klskgyygksdk', 'klskyGGyksdk', 'klskyGGyksdk', 'klskgyygksdk', 'klsskkkkssdk', 'klssssssssdk', 'kddddddddddk', '.kk......kk.'),
  galley: drawnIcon('...w...w....', '....w...w...', '...w...w....', '.kkkkkkkkkk.', 'ksllllllllsk', '.kkkkkkkkkk.', 'kklssssssdkk', 'k.lssssssd.k', 'kklssssssdkk', '.klssssssdk.', '..kddddddk..', '..ooyyoyoo..'),
  gundeck: drawnIcon('............', '.kkkk.......', 'knNnnkkkkkk.', 'knnnnnNNNNnk', 'knnnnnnnnnnk', 'knnnnkkkkkk.', '.kkkkBBk....', '..kgkBkgk...', '.kgkgkgkgk..', '..kgk.kgk...', '...k...k....', '............'),
  workshop: drawnIcon('....kkkk....', '.kkkkllkkkk.', '.kllllllllk.', '.kllssssssk.', 'kkllskksslkk', 'kllsk..kslsk', 'kllsk..kslsk', 'kklsskksslkk', '.klssssssdk.', '.klddddddkk.', '.kkkkddkkkk.', '....kkkk....'),
  broadside: drawnIcon('............', 'oo..kk......', 'yyooknnk....', 'oo..kkkk....', '......kk....', 'oo...knnk...', 'yyooo.kk....', 'oo..........', '....kk......', 'oo.knnk.....', 'yyoo.kk.....', 'oo..........'),
  flagship: drawnIcon('.....br.....', '.....brr....', '...wwbww....', '..wwwbwww...', '..wwwbwwww..', '.wwwwbwwww..', '.....b.....g', 'kk...b...kkg', 'kBkkkkkkkBk.', '.kBgBgBgBk..', '..kBBBBBk...', 'CcCcCcCcCcCc'),
});

// ---------- Einstiege: Knopf oben, Werft, Crew-Fenster ----------
const dreamButton = button('Ship', true, () => { if (dreamPanel.hidden) openDream(); else hideDream(); dreamButton.blur(); });
dreamButton.id = 'toShip';
homeButton.after(dreamButton);
function updateDreamButton() {
  dreamButton.hidden = !hasGalleon() || !shows('dreamship');
  dreamButton.title = game.dream ? `${game.dream.name}, your flagship` : 'Build your own flagship';
}
on('hud', refreshDream);
on('deal', refreshDream);
on('tick', () => { if (!dreamPanel.hidden && dreamBerry && dreamBerry.textContent !== dreamBerryText()) dreamBerry.textContent = dreamBerryText(); });
on('start', () => { hideDream(); dreamSpot = 0; dreamHover = null; swapOpen = false; wantedSpot = null; });
on('close', hideDream);
on('step', hideDream);
on('crewWindow', hideDream);
on('place', hideDream);
tune('service', (content, service) => {
  if (service !== 'shipyard' || !hasGalleon()) return content;
  const deal = element('div', 'deal');
  deal.append(button(game.dream ? 'Open the ship window' : 'See the plans', true, openDream));
  if (game.dream) return [element('p', '', `Your ship: ${game.dream.name}, room for ${currentShip().crew}`), element('p', '', `Rooms: ${game.rooms.length} of ${roomSlots(game)}`),
    ...(dreamStage() < DREAM_STAGES.length ? [element('p', 'label', `Next stage: ${DREAM_STAGES[dreamStage()].name}, ${formatBerry(stagePrice())}`)] : []), deal];
  return [element('h3', '', 'Your own flagship'), element('p', '', `Turn your Galleon into the ship of your dreams: ${stagePrice() ? `the first stage costs ${formatBerry(stagePrice())}` : 'the first stage is already paid'}.`), deal, ...content.filter(e => e.textContent !== 'There is no bigger ship.')];
});
on('crewWindow', () => {
  if (!hasGalleon() || !shows('dreamship')) return;
  const deal = element('div', 'deal');
  deal.append(button(game.dream ? `Look inside the ${game.dream.name}` : 'Plan your own flagship', true, openDream));
  $('rooms').querySelector('summary').after(deal);
});
