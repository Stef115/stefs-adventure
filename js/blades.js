// ---------- Crossed Blades: zwölf berühmte Klingen, jede gibt es nur einmal auf der Welt ----------
// Jede hat eine Trägerin oder einen Träger mit eigenem Gesicht und eigenen Segeln. Wer den Kampf gewinnt, bekommt die Klinge.
// Eine Klinge geht nie verloren: siehe keepBlades. Ihre Stärke liegt im Stil, dem besonderen Zug ihres Trägers. Ihre ATK ist so hoch wie die der besten Waffen im Shop ihres Meeres.
// Die Waffe selbst ist wie jede andere { name, atk, rare: true } und trägt dazu blade = id. Keiner der Namen steht in RARE_WEAPON_NAMES, deshalb wird keine je verkauft oder gefunden.
// game.blades[id] = { state, met, heard, back, stay?, lostAtk?, berry? }
//   state: 'away' gerade nirgends · 'here' ihr Schiff ist in diesem Meer (ship.bearer = id in game.ships) · 'won' gehört dem Spieler
//   back: Spielzeit in ms, bis das Schiff auftauchen darf · stay: so lange bleibt es an seinem Platz · lostAtk, berry: gehen mit, wenn es weiterfährt
//   dark: Siege auf dem Weg zur schwarzen Klinge, siehe js/blackblades.js
// game.bladeSea: Meer, in dem die Schiffe gerade verteilt sind
const DARK_WINS = 4;                                 // so viele Siege über andere Träger machen eine Klinge schwarz
const darkOf = id => game?.blades?.[id]?.dark || 0;
const BEARERS_AT_ONCE = 3;                           // so viele kreuzen höchstens zugleich in einem Meer
const BEARER_BACK_MS = [60e3, 120e3], BEARER_STAY_MS = [360e3, 540e3], BEARER_RETRY_MS = 6e3;
const BEARER_FLOOR = [0, 800, 4000];                 // wer erst in einem späteren Meer auftaucht, hat dort mindestens so viel ATK
const BEARER_LOOT = { ocean: 2e6, grand: 12e6, newWorld: 40e6 };
const BEARER_TOLL = .2;                              // so viel Berry kostet eine Niederlage gegen sie, mehr nie: niemand stirbt, das Spiel ist nie vorbei
const BLADE_RUMOUR = .4;                             // Chance je neu angelaufener Insel, vom nächsten Schiff zu hören

// sea: 0 Ozeane, 1 Grand Line, 2 New World · kind: wie sie im Portrait aussieht (js/portraits.js) · glow, steel, grip: Farben
// power: ATK der ganzen Mannschaft · quirk: wie sie kämpfen, siehe playRound (js/tactics.js)
// move: der Stil. style(fight) gibt [deal, take] für diese Runde zurück, alles andere sind die Bausteine aus js/powers.js und unten.
const BLADES = {
  gull: { name: 'Morning Gull', sea: 0, atk: 32, glow: '#9fe4ff', steel: ['#7fa8c0', '#dcecf4', '#ffffff'], grip: '#2f64b0',
    bearer: { name: 'Calla Finch', title: 'The Early Bird', she: true, crew: 'Dawn Chorus', level: 0, mates: 2, power: 90, haki: [] }, quirk: { love: 'cannons', text: 'She likes to shoot first.' },
    sails: 'white sails with a blue gull', move: { name: 'First Draw', cost: 1, deal: 1, take: .5, style: f => [f.round <= 2 ? 1.75 : .9, .5], text: 'Hits almost twice as hard in the first two rounds.' } },
  patience: { name: 'Old Patience', sea: 0, atk: 36, glow: '#ffb070', steel: ['#6e4a34', '#a87a58', '#d8b08a'], grip: '#4a2c17',
    bearer: { name: 'Osric Tane', title: 'The Waiting Man', crew: 'No Hurry Crew', level: 1, mates: 5, power: 150, haki: [] }, quirk: { love: 'cover', text: 'He likes to wait behind cover.' },
    sails: 'patched brown sails with an hourglass', move: { name: 'Long Wait', cost: 1, deal: 1.4, take: .7, style: f => [Math.min(2.85, 1.1 + .25 * (f.round - 1)), .7], text: 'Weak at first, but stronger with every round you wait, up to round 8.' } },
  needle: { name: 'Red Needle', sea: 0, atk: 40, glow: '#ff7a8c', steel: ['#9a3a4a', '#f0c8cc', '#ffffff'], grip: '#8c1f1a',
    bearer: { name: 'Lisbet Hemlow', title: 'The Seamstress', she: true, crew: 'Loose Threads', level: 1, mates: 4, power: 220, haki: ['armament'] }, quirk: { love: 'board', text: 'She likes to board.' },
    sails: 'pink sails with a red cross-stitch', move: { name: 'Running Stitch', cost: 1, deal: .7, take: .7, adds: [{ foeBurn: 7, left: 3 }], text: 'A small cut that costs them 7 health in each of the next 3 rounds.' } },
  verdict: { name: 'Quiet Verdict', sea: 1, atk: 96, glow: '#e8e8ff', steel: ['#14141c', '#3c3c4c', '#c8c8dc'], grip: '#c8923a',
    bearer: { name: 'Corvin Hale', title: 'The Judge at Sea', crew: 'Court of Salt', level: 1, mates: 6, power: 900, haki: ['armament'] }, quirk: { love: 'cannons', text: 'He likes to let the cannons speak.' },
    sails: 'black sails with white scales', move: { name: 'Sentence', cost: 1, deal: 1, take: .7, style: f => [f.foe < 50 ? 1.9 : 1, .7], text: 'Hits almost twice as hard once they are below 50 health.' } },
  noon: { name: 'Noon and Midnight', sea: 1, atk: 104, kind: 'twin', glow: '#ffe07a', steel: ['#b8821e', '#ffe07a', '#fff8d0'], grip: '#54308a',
    bearer: { name: 'Inez Solano', title: 'The Dancer', she: true, crew: 'Two Suns Troupe', level: 1, mates: 7, power: 1200, haki: ['observation'] }, quirk: { love: 'board', text: 'She likes to dance across your deck.' },
    sails: 'purple sails with a golden sun', move: { name: 'Second Step', cost: 1, deal: 1.35, take: .7, again: true, text: 'Two blades, two dances: you can use it twice in a fight.' } },
  heron: { name: "Heron's Thirst", sea: 1, atk: 112, glow: '#ff5a7a', steel: ['#6a1428', '#c04462', '#ffc0cc'], grip: '#e8e2d2',
    bearer: { name: 'Mordane Fisk', title: 'The Pale Count', crew: 'Red Supper Club', level: 2, mates: 9, power: 1600, haki: ['armament', 'observation'] }, quirk: { love: 'board', drain: 5, text: 'Every clash he wins restores 5 health.' },
    sails: 'wine-red sails with a white heron', move: { name: 'Deep Drink', cost: 1, deal: 1.15, take: .5, drink: .5, text: 'Restores half of the damage it does.' } },
  answer: { name: 'Stone Answer', sea: 1, atk: 120, glow: '#a0ffb8', steel: ['#4d5666', '#8c98a8', '#c4ccd6'], grip: '#3c5a3c',
    bearer: { name: 'Abbot Renzo', title: 'The Unmoved', crew: 'Silent Bell Temple', level: 2, mates: 10, power: 2100, haki: ['armament', 'observation'] }, quirk: { love: 'cover', text: 'He likes to let you come to him.' },
    sails: 'grey sails with a green ring', move: { name: 'Fair Reply', cost: 1, deal: .3, take: .6, reply: .8, text: 'You wait for their blow and return 80% of the damage you take.' } },
  stillwind: { name: 'Stillwind', sea: 2, atk: 240, glow: '#8fb4ff', steel: ['#1c2c6a', '#4a70d8', '#c8dcff'], grip: '#dfe3ec',
    bearer: { name: 'Freya Nordahl', title: 'The Storm Rider', she: true, crew: 'Weather Wives', level: 1, mates: 8, power: 4500, haki: ['armament', 'observation'] }, quirk: { love: 'cannons', text: 'She likes to strike from afar.' },
    sails: 'dark blue sails with a lightning bolt', move: { name: 'Eye of the Storm', cost: 1, deal: 1.2, take: .7, style: f => (f.charging ? [1.7, .3] : [1.2, .7]), text: 'Best against a huge attack: it hits harder, and you take little damage.' } },
  victory: { name: 'Loud Victory', sea: 2, atk: 255, glow: '#ffb03a', steel: ['#8c1f1a', '#e8a828', '#fff1a8'], grip: '#d8322a',
    bearer: { name: 'Rocco Valente', title: 'The Champion', crew: 'Encore Crew', level: 2, mates: 11, power: 6000, haki: ['armament', 'conqueror'] }, quirk: { love: 'board', text: 'He likes to board while the crowd cheers.' },
    sails: 'red sails with a golden star', move: { name: 'Encore', cost: 1, deal: 1.3, take: .7, style: f => [1 + .4 * (f.cheers || 0), .7], text: 'Stronger for every clash you have won in this fight, up to 5.' } },
  regret: { name: 'Burning Regret', sea: 2, atk: 270, glow: '#ff7a2a', steel: ['#1c1018', '#4a2a2a', '#ff8a2a'], grip: '#6a6a78',
    bearer: { name: 'Solvei Askeland', title: 'The Unburied', she: true, crew: 'Cold Hearth Crew', level: 2, mates: 12, power: 8000, haki: ['armament', 'conqueror'] }, quirk: { love: 'cannons', grow: .04, text: 'She hits 4% harder every round.' },
    sails: 'black sails with a burning heart', move: { name: 'Nothing to Lose', cost: 1, deal: 1.3, take: .7, style: f => [.9 + 1.5 * (100 - f.us) / 100, .7], text: 'The less health you have, the harder it hits.' } },
  whalefall: { name: 'Whalefall', sea: 2, atk: 285, kind: 'axe', glow: '#7ad8e8', steel: ['#2c4256', '#6f93a8', '#dff0f4'], grip: '#7b4a24',
    bearer: { name: 'Tobias Groll', title: 'The Small Giant', crew: 'Deep End Crew', level: 2, mates: 14, power: 10500, haki: ['armament', 'observation', 'conqueror'] }, quirk: { love: 'board', boardPower: 1.2, text: 'He hits 20% harder when he boards.' },
    sails: 'pale blue sails with a whale', move: { name: 'Sink or Swim', cost: 3, deal: 3.1, take: .8, adds: [{ guard: 1.4, left: 1 }], text: 'An enormous blow. You take 40% more damage in the next round.' } },
  leaf: { name: 'Falling Leaf', sea: 2, atk: 300, glow: '#d8ffb0', steel: ['#7a8a6a', '#e4ecd4', '#ffffff'], grip: '#d8b88a',
    bearer: { name: 'Yuna Kirishi', title: 'The Nameless Master', she: true, crew: 'Last Lesson', level: 1, mates: 1, power: 13000, haki: ['armament', 'observation', 'conqueror'] }, quirk: { love: 'cover', text: 'She likes to let you make the first mistake.' },
    sails: 'cream sails with a red leaf', move: { name: 'Light Step', cost: 1, deal: .9, take: .6, adds: [{ flow: true, left: 4 }], text: 'For 4 rounds, every draw counts as a clash you won.' } },
};
const BLADE_IDS = Object.keys(BLADES);
const isBlade = id => typeof id === 'string' && Object.hasOwn(BLADES, id);
const newBlade = id => ({ name: BLADES[id].name, atk: BLADES[id].atk, rare: true, blade: id });
const bearerShip = id => game.ships.find(s => s.bearer === id);
const BLADE_SEAS = ['ocean', 'grand', 'newWorld'], BLADE_SEA_TEXT = ['the four oceans', 'the Grand Line', 'the New World'];

// ---------- Spielstand ----------
on('game', g => {
  g.blades ??= {};
  g.bladeSea ??= null;
  for (const id of BLADE_IDS) g.blades[id] ??= { state: 'away', met: false, heard: false, back: 0 };
});
saveChecks.push((g, { num, text }) => {
  const own = allWeapons(g).filter(w => w.blade !== undefined).map(w => w.blade), ships = g.ships.filter(s => s.bearer !== undefined);
  return !!g.blades && (g.bladeSea === null || text(g.bladeSea)) && own.every(isBlade) && new Set(own).size === own.length
    && ships.every(s => isBlade(s.bearer) && s.crew[0].weapon?.blade === s.bearer) && new Set(ships.map(s => s.bearer)).size === ships.length
    && BLADE_IDS.every(id => { const r = g.blades[id]; return !!r && ['away', 'here', 'won'].includes(r.state) && Number.isFinite(r.back) && [r.stay, r.lostAtk, r.berry].every(n => n === undefined || Number.isFinite(n)) && (r.berry === undefined || num(r.berry)); });
});
// Eine Klinge gehört entweder dem Spieler oder ihrem Träger, nie beiden und nie keinem. Findet sich eine gewonnene nirgends mehr, liegt sie wieder im Inventar.
// Erbt ein neues Spiel eine Klinge, taucht ihr Träger in dieser Welt nicht mehr auf.
function keepBlades(g) {
  const own = new Map(allWeapons(g).filter(w => isBlade(w.blade)).map(w => [w.blade, w]));
  let found = false;
  for (const id of BLADE_IDS) {
    const r = g.blades[id];
    if (own.has(id) && r.state !== 'won') {
      if (g === game && bearerShip(id)) removeShip(bearerShip(id));
      g.ships = g.ships.filter(s => s.bearer !== id);
      const { dark } = own.get(id);                      // geerbt: sie bleibt so dunkel, wie sie war
      delete own.get(id).dark;
      g.blades[id] = { state: 'won', met: true, heard: true, back: 0, ...(dark > 0 && { dark: Math.min(DARK_WINS, Math.round(dark)) }) };
    } else if (!own.has(id) && r.state === 'won') { g.inventory.push({ weapon: newBlade(id) }); found = true; }
  }
  return found;
}
on('newGame', g => keepBlades(g));

// ---------- Die Träger und ihre Schiffe ----------
function bearerCrew(id, area) {
  const { sea, bearer: { name, mates, power, haki } } = BLADES[id], range = atkRange(BLADE_SEAS[area], area ? .5 : 0), weapon = newBlade(id);
  const crew = Array.from({ length: mates }, () => ({ name: randomFighter(BLADE_SEAS[area], range).name, atk: randInt(...range), role: null, haki: [], fruit: null }));
  const total = area > sea ? Math.max(power, BEARER_FLOOR[area]) : power;
  if (sea === 0 && area === 0) for (const mate of crew) mate.atk = Math.min(mate.atk, Math.round(power / (mates + 2)));
  return [{ name, atk: Math.max(5, Math.round((total - weapon.atk - sumAtk(crew)) / 2 ** haki.length)), role: null, haki: [...haki], fruit: null, weapon }, ...crew];
}
function placeBearer(id) {
  const r = game.blades[id], area = legendArea(), region = currentRegion(), { bearer } = BLADES[id];
  if (!region) return false;
  const { blocked } = shipBlocker(game.islands, game.ships, game.ship), far = (x, y) => Math.hypot(x - game.ship.x, y - game.ship.y) > 18, near = (x, y) => Math.hypot(x - game.ship.x, y - game.ship.y) < 70;
  const ship = placeShip(region, blocked, usedCrewNames(), 1500, (x, y) => far(x, y) && near(x, y) && legendWay({ x, y }), 'pirates') || placeShip(region, blocked, usedCrewNames(), 1500, far, 'pirates');
  if (!ship) return false;
  addShip(Object.assign(ship, { level: bearer.level, name: bearer.crew, crew: bearerCrew(id, area), berry: r.berry ?? roundBerry(BEARER_LOOT[BLADE_SEAS[area]] * (.7 + Math.random() * .6)), bearer: id, ...(r.lostAtk !== undefined && { lostAtk: r.lostAtk }) }));
  Object.assign(r, { state: 'here', stay: randInt(...BEARER_STAY_MS) });
  drawMiniBase();
  return true;
}
// Fährt weiter. Was er dem Spieler abgenommen hat und ob der ihm schon unterlegen war, bleibt gemerkt.
function moveBearer(id, back = randInt(...BEARER_BACK_MS)) {
  const r = game.blades[id], ship = bearerShip(id);
  if (ship) {
    r.berry = ship.berry;
    if (ship.lostAtk !== undefined) r.lostAtk = ship.lostAtk; else delete r.lostAtk;
    removeShip(ship);
  }
  Object.assign(r, { state: 'away', back, heard: false });
  delete r.stay;
  unsaved = true;
  drawMiniBase();
}
let bladeWait = 0;
on('start', () => { bladeWait = 0; });
on('tick', passed => {
  bladeWait -= passed;
  if (bladeWait <= 0) {
    bladeWait = 3000;
    if (keepBlades(game)) { unsaved = true; afterDeal(); }
  }
  const area = legendArea(), sea = regionName(game.ship.x, game.ship.y);
  if (area < 0 || area === 1 && !game.log) return;      // unterwegs, oder die Route ist noch nicht gewählt
  const open = BLADE_IDS.filter(id => game.blades[id].state !== 'won');
  if (game.bladeSea !== sea) {                          // neues Meer: alle übrigen ziehen mit, zuerst kommen die von hier
    const mine = open.filter(id => BLADES[id].sea === area), late = open.filter(id => BLADES[id].sea < area);
    for (const id of open) moveBearer(id, 0);
    [...mine, ...late].forEach((id, n) => { game.blades[id].back = 5e3 + n * 20e3; });
    game.bladeSea = sea;
  }
  for (const id of open) {
    const r = game.blades[id], ship = bearerShip(id);
    if (r.state === 'here') {
      if (!ship) { moveBearer(id); continue; }
      r.stay -= passed;
      if (r.stay <= 0 && Math.hypot(ship.x - game.ship.x, ship.y - game.ship.y) > 25 && shownPlace !== ship && !$('dialog').open) moveBearer(id, 20e3);
    } else if (BLADES[id].sea <= area) {
      if (r.back > 0) r.back -= passed;
      if (r.back <= 0 && open.filter(bearerShip).length < BEARERS_AT_ONCE && !placeBearer(id)) r.back = BEARER_RETRY_MS;
    }
  }
});

// ---------- Gerüchte und Begegnung ----------
let lastTalk = null;
on('start', () => { lastTalk = null; });
on('dock', island => {
  if (island.enemy || island === lastTalk) return;
  lastTalk = island;
  const secret = BLADE_IDS.filter(id => game.blades[id].state === 'here' && !game.blades[id].heard && bearerShip(id));
  if (!secret.length || Math.random() >= BLADE_RUMOUR) return;
  const far = id => Math.hypot(bearerShip(id).x - game.ship.x, bearerShip(id).y - game.ship.y), id = secret.reduce((best, other) => far(other) < far(best) ? other : best);
  game.blades[id].heard = true;
  unsaved = true;
  showToast(`People here talk about ${BLADES[id].sails}, seen near ${nearestName(bearerShip(id))}. A famous blade is aboard.`, 7500);
});
function noteBearer(id) {
  const r = game.blades[id];
  if (r.met && r.heard) return;
  r.met = r.heard = true;
  unsaved = true;
}
const bladeRule = id => { const { name, text, cost } = BLADES[id].move, line = element('p', 'legendGift'); line.append(element('b', '', `${name} ${'●'.repeat(cost)} `), text); return line; };
function bearerCard(id) {
  const { name, bearer, quirk } = BLADES[id], card = element('div', 'legendCard bearerCard'), text = element('div');
  text.append(element('b', '', bearer.name), element('div', 'legendTitle', bearer.title), bladePicture(id), element('div', '', `Carries ${name}. Win, and it is yours.`), element('div', 'label', quirk.text));
  card.append(portrait({ name: bearer.name }), text);
  return card;
}
on('place', place => {
  if (!place.bearer || !place.crew) return;
  noteBearer(place.bearer);
  $('placeLabel').textContent = 'Bearer of a famous blade';
  $('placeInfo').prepend(bearerCard(place.bearer));
});
tune('askForBattle', (handled, place) => {
  if (!handled && place.bearer && place.crew) { noteBearer(place.bearer); playSound('bladeMet', .25); }
  return handled;
});
tune('battleContent', (content, place) => {
  if (!place.bearer || !place.crew) return content;
  const box = element('div');
  box.append(bearerCard(place.bearer), ...(content ? [content] : []));
  return box;
});
tune('fight', (setup, place) => place.bearer && place.crew ? { ...setup, quirk: BLADES[place.bearer].quirk } : setup);
tune('lossWarning', (text, place) => place.bearer && place.crew ? ` Lose and they take ${Math.round(berryLost(BEARER_TOLL * 100))}% of your Berry, but nobody dies.` : text);
tune('retreatCost', (share, place) => place?.bearer ? share / 2 : share);      // sonst wäre ein Rückzug nie besser als eine Niederlage
// Der Träger gibt nur die Klinge her und zieht weiter, seine Leute verhalten sich wie alle Besiegten
tune('captives', (people, enemy) => enemy.bearer ? people.slice(1) : people);
on('win', ({ place, view }) => {
  const id = place.bearer;
  if (!id || !place.crew || game.blades[id].state === 'won') return;
  const weapon = place.crew[0].weapon, { name, bearer } = BLADES[id], box = element('div', 'bladeWon'), left = BLADE_IDS.filter(other => other !== id && game.blades[other].state !== 'won').length;
  game.inventory.push({ weapon });
  game.blades[id] = { state: 'won', met: true, heard: true, back: 0 };
  unsaved = true;
  afterDeal();
  playSound('bladeWon', .7);
  box.append(element('b', '', `${name} is yours!`), bladePicture(id), element('p', '', `${bearer.name} hands you the blade and sails away. It is in your inventory. Whoever carries it learns its style:`), bladeRule(id),
    element('p', 'label', left ? `${BLADE_IDS.length - left} of ${BLADE_IDS.length} famous blades found.` : 'You own all twelve famous blades. Nobody else ever has.'));
  (view.querySelector('.deed') || view.querySelector('.battleResult')).after(box);
});

// ---------- Der Stil im Kampf Runde für Runde ----------
// style wird in js/powers.js ausgewertet. Dazu kommen: again (zweimal im Kampf) · drink (heilt einen Teil des Schadens) · reply (gibt den Schaden zurück) · effects mit flow
for (const id of BLADE_IDS) SPECIALS[id] = { ...BLADES[id].move, has: m => m.weapon?.blade === id };
SPECIALS.weapon.has = m => m.weapon?.rare && !m.weapon.blade;
PICK_ORDER.splice(PICK_ORDER.indexOf('weapon'), 0, ...BLADE_IDS);
tune('clash', (result, fight) => result === 'tie' && fight.effects.some(e => e.flow) ? 'win' : result);
tune('hit', (hit, fight, move, result) => {
  const { again, drink, reply } = SPECIALS[move] || {};
  if (result === 'win' || result === 'braced') fight.cheers = Math.min(5, (fight.cheers || 0) + 1);
  if (again && !fight.danced) { fight.danced = true; fight.used = fight.used.filter(id => id !== move); fight.news.push('You can use it once more.'); }
  if (reply) hit.dealt += Math.round(hit.taken * reply);
  if (drink) hit.healed = Math.min(hit.healed + Math.round(hit.dealt * drink), 100 - fight.us + hit.taken);
  return hit;
});
tune('fightNotes', (texts, fight) => {
  const flow = fight.effects.find(e => e.flow);
  return flow ? [...texts, `draws count as won (${flow.left} ${flow.left === 1 ? 'round' : 'rounds'})`] : texts;
});

// ---------- Bilder der Klingen: 64 x 22, die Spitze zeigt nach rechts ----------
const BLADE_W = 64, BLADE_H = 22;
function drawBlade(id) {
  const { steel: [dark, mid, light], grip, glow } = BLADES[id];
  return sprite(p => {
    // Schneide von x0 bis x1: top und bottom geben die Kanten an, u läuft von 0 bis 1
    const edge = (x0, x1, top, bottom, [d, m, l] = [dark, mid, light]) => {
      const spans = Array.from({ length: x1 - x0 + 1 }, (_, n) => { const u = n / (x1 - x0), y = Math.round(top(u)); return [x0 + n, y, Math.max(1, Math.round(bottom(u)) - y)]; });
      for (const [x, y, h] of spans) p(OUTLINE, x - 1, y - 1, 3, h + 2);
      for (const [x, y, h] of spans) { p(m, x, y, 1, h); if (h > 1) p(d, x, y + h - Math.ceil(h / 3), 1, Math.ceil(h / 3)); p(l, x, y, 1, Math.max(1, Math.floor(h / 4))); }
    };
    const handle = (x0, x1, y, wrap = OUTLINE) => { p(OUTLINE, x0 - 1, y - 1, x1 - x0 + 3, 5); p(grip, x0, y, x1 - x0 + 1, 3); for (let x = x0 + 1; x < x1; x += 3) p(wrap, x, y, 1, 3); };
    const guard = (x, y0, y1, c, w = 2) => { p(OUTLINE, x - 1, y0 - 1, w + 2, y1 - y0 + 3); p(c, x, y0, w, y1 - y0 + 1); p('#ffffff', x, y0, 1, 2); };
    if (id === 'gull') { edge(16, 60, u => 11 - 7 * u * u, u => 14 - 9 * u * u); handle(4, 13, 11, '#8cc4ff'); for (const white of [0, 1]) for (const s of [-1, 1]) for (let n = 0; n < 6; n++) white ? p('#ffffff', 15 - n, 12 + s * (n + 1), 3, 1) : p(OUTLINE, 14 - n, 11 + s * (n + 1), 5, 3); p('#2f64b0', 14, 11, 2, 3); }
    if (id === 'patience') { edge(16, 58, u => 7 + u, u => u > .86 ? 16 - (u - .86) * 50 : 16); for (const [x, y] of [[22, 9], [31, 12], [38, 9], [46, 13], [52, 10]]) { p('#8a4a22', x, y, 3, 2); p('#d8783a', x + 1, y); } for (const x of [28, 41]) { p(OUTLINE, x, 14, 4, 3); p('rgba(0,0,0,0)', x, 15); } handle(4, 14, 10); guard(14, 5, 17, '#8c98a8'); for (let n = 0; n < 10; n++) p(n % 9 ? '#8c98a8' : OUTLINE, 4 + n, 16 + (n > 1 && n < 8 ? 1 : 0)); }
    if (id === 'needle') { edge(17, 62, () => 11, u => u > .7 ? 12 : 13); handle(3, 11, 10, '#e2705a'); p(OUTLINE, 12, 5, 6, 13); p('#d8322a', 13, 6, 4, 11); p('#ff9a9a', 13, 7, 1, 8); p(GOLD, 15, 8, 1, 7); for (let n = 0; n < 34; n++) p('#d8322a', 5 + n, 17 + Math.round(Math.sin(n * .5) * 2)); }
    if (id === 'verdict') { edge(17, 60, () => 6, () => 17); p('#ffffff', 20, 11, 36); p('#8a8aa8', 20, 12, 36); handle(3, 14, 10, '#6e4822'); guard(15, 3, 19, GOLD, 3); p(GOLD, 1, 9, 3, 5); for (const x of [57, 53, 49]) p('#c8c8dc', x, 8); }
    if (id === 'noon') { edge(19, 60, u => 9 - 6 * Math.sin(u * 2), u => 12 - 6 * Math.sin(u * 2) - u); edge(19, 60, u => 13 + 5 * Math.sin(u * 2) + u, u => 16 + 5 * Math.sin(u * 2), ['#2e2350', '#7a4bb8', '#d0a0ff']); p(OUTLINE, 3, 7, 14, 5); p('#ffe07a', 4, 8, 12, 3); p(OUTLINE, 3, 12, 14, 5); p('#54308a', 4, 13, 12, 3); guard(16, 6, 11, GOLD); guard(16, 13, 17, '#c48aff'); }
    if (id === 'heron') { edge(16, 60, u => 7 + 9 * u * u * u - Math.sin(u * 3) * 3, u => 12 + 5 * u * u * u - Math.sin(u * 3) * 2); handle(4, 14, 9, '#c04462'); for (let n = 0; n < 7; n++) { p(OUTLINE, 11 - n, 13 + (n >> 1), 6, 3); p(n % 2 ? '#ffffff' : '#c4ccd6', 12 - n, 14 + (n >> 1), 4); } guard(14, 6, 14, '#e8e2d2'); p('#ff2a4a', 14, 9, 2, 2); }
    if (id === 'answer') { edge(17, 59, u => 6 + (u > .85 ? (u - .85) * 30 : Math.floor(u * 9) % 2), u => 17 - (u > .85 ? (u - .85) * 30 : 0)); for (let n = 0; n < 5; n++) stamp(p, glow, 21 + n * 7, 9, [['#.#', '.#.', '.#.', '###'], ['###', '#..', '###', '..#'], ['.#.', '###', '.#.', '#.#']][n % 3]); handle(4, 14, 10, '#5c845c'); guard(15, 5, 18, '#6c7686', 3); }
    if (id === 'stillwind') { edge(16, 60, u => 11 - Math.sin(u * 3) * 5, u => 12 + Math.sin(u * 3) * 4); for (const [x, y] of [[21, 10], [24, 12], [27, 9], [30, 12], [33, 9], [36, 12], [39, 9], [42, 12], [45, 10], [48, 11]]) { p('#ffffff', x, y, 2, 1); p('#ffe14d', x + 1, y + 1, 2, 1); } handle(4, 13, 10, '#8fb4ff'); guard(14, 6, 9, '#dfe3ec', 3); guard(12, 14, 17, '#dfe3ec', 3); p('#8fb4ff', 14, 10, 3, 4); }
    if (id === 'victory') { edge(18, 61, u => 8 + Math.sin(u * 22) * 1.6 + u * 3, u => 15 + Math.sin(u * 22) * 1.6 - u * 3); p('#d8322a', 20, 11, 30); handle(4, 13, 10, '#ffe07a'); p(OUTLINE, 11, 4, 9, 15); stamp(p, GOLD, 12, 5, ['...#...', '...#...', '..###..', '#######', '.#####.', '..###..', '..###..', '.#####.', '#######', '..###..', '...#...', '...#...']); p('#d8322a', 14, 9, 3, 3); }
    if (id === 'regret') { edge(16, 60, u => 7 + (Math.floor(u * 11) % 3) - u * 1, u => 16 - (Math.floor(u * 13) % 3) - u * 3, ['#0c080c', '#33202c', '#6a4a4a']); for (let n = 0; n < 38; n++) { const y = 11 + Math.round(Math.sin(n * .9) * 2); p('#ff5a18', 18 + n, y, 1, 2); if (n % 3 === 0) p('#ffe07a', 18 + n, y); } handle(4, 13, 10, '#ff8a2a'); guard(14, 6, 16, '#33202c', 3); for (const [x, y] of [[58, 3], [50, 2], [42, 4], [34, 2]]) p(y % 2 ? '#ff8a2a' : '#ffe07a', x, y); }
    if (id === 'whalefall') { edge(18, 61, u => 2 + (u > .8 ? (u - .8) * 14 : 0), u => 15 + Math.sin(u * 3) * 4); p('#dff0f4', 24, 15, 30, 2); for (let x = 25; x < 54; x += 4) p('#8fb0bc', x, 15, 1, 3); p(OUTLINE, 53, 7, 4, 4); p('#ffffff', 54, 8, 2, 2); p('#12080c', 55, 8, 1, 2); for (const [x, y] of [[30, 6], [37, 8], [44, 5]]) p('#4a6a80', x, y, 4, 2); handle(2, 16, 9, '#4a2c17'); guard(16, 6, 15, '#4d5666'); }
    if (id === 'leaf') { edge(20, 61, u => 11 - 4 * u * u, u => 14 - 5 * u * u); p(OUTLINE, 3, 9, 18, 6); p('#d8b88a', 4, 10, 16, 4); p('#f1dfb4', 4, 10, 16); p('#a8865a', 4, 13, 16); p('#7a5a34', 11, 10, 1, 4); for (let n = 0; n < 4; n++) p('#d8322a', 6 - (n >> 1), 14 + n); stamp(p, '#e2402c', 1, 16, ['..#..', '#####', '.###.', '#.#.#']); }
  }, BLADE_W, BLADE_H);
}
const bladeArts = new Map();
const bladeArt = id => bladeArts.get(id) || bladeArts.set(id, drawBlade(id)).get(id);
function bladePicture(id, known = true) {
  const picture = copyCanvas(bladeArt(id), 'bladePicture'), dark = darkOf(id), g = picture.getContext('2d');
  if (known) {
    if (!dark) return picture;
    g.globalCompositeOperation = 'source-atop';      // mit jedem Sieg dunkler, zuletzt schwarz mit roter Schneide
    g.fillStyle = `rgba(8, 4, 12, ${[0, .25, .42, .58, .78][dark]})`;
    g.fillRect(16, 0, BLADE_W, BLADE_H);
    if (dark < DARK_WINS) return picture;
    g.fillStyle = 'rgba(255, 48, 72, .8)';
    for (let x = 18; x < BLADE_W; x += 3) for (let y = 0; y < BLADE_H; y++) if (g.getImageData(x, y, 1, 1).data[3]) { g.fillRect(x, y + 1, 2, 1); break; }
    return picture;
  }
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#0b1626';
  g.fillRect(0, 0, BLADE_W, BLADE_H);
  return picture;
}
// Kleines Bild für Züge, Inventar und Karte
for (const id of BLADE_IDS) {
  const { steel: [dark, mid, light], grip, kind } = BLADES[id], glow = BLADES[id].glow, wide = id === 'whalefall' ? 3 : ['patience', 'verdict', 'answer'].includes(id) ? 2 : 1;
  ICONS['blade_' + id] = p => {
    for (let n = 0; n < 8; n++) p(OUTLINE, 3 + n, 8 - n - (wide > 2 ? 2 : 0), 2 + (wide > 2 ? 1 : 0), 1 + wide + (wide > 2 ? 1 : 0));
    for (let n = 0; n < 8; n++) { p(id === 'regret' ? '#ff7a2a' : mid, 4 + n, 7 - n - (wide > 2 ? 1 : 0), 1, wide); p(id === 'verdict' ? '#8a8aa8' : light, 4 + n, 7 - n - (wide > 2 ? 1 : 0)); if (wide > 1) p(dark, 4 + n, 7 - n + wide - (wide > 2 ? 2 : 1)); }
    if (kind === 'twin') for (let n = 0; n < 8; n++) { p(OUTLINE, 1 + n, 1 + n, 2, 2); p(n % 3 ? '#a981e6' : '#d0a0ff', 1 + n, 1 + n); }
    p(glow, 2, 6, 2, 2); p(glow, 4, 8, 2, 2); p(grip, 2, 9, 2, 1); p(grip, 1, 10, 2, 1); p(OUTLINE, 0, 11, 2, 1);
  };
  SPECIAL_ICONS[id] = 'blade_' + id;
}
tune('weaponIcon', (name, { blade }) => isBlade(blade) ? 'blade_' + blade : name);
tune('weaponGlow', (color, { blade }) => isBlade(blade) ? BLADES[blade].glow : color);
tune('weaponKind', (kind, { blade }) => isBlade(blade) ? BLADES[blade].kind || 'sword' : kind);
tune('weaponTag', (tag, { blade }) => {
  if (!isBlade(blade)) return tag;
  tag.classList.add('famous');
  tag.title += `. ${BLADES[blade].move.name}: ${BLADES[blade].move.text}`;
  return tag;
});
tune('weaponRule', (text, { blade }) => isBlade(blade) ? `Its style is ${BLADES[blade].move.name}: ${BLADES[blade].move.text} You can use it in a fight round by round. ${text}` : text);

// ---------- Register im Crew-Fenster ----------
const bladesTitle = element('summary'), bladeBook = element('div', 'legendBox');
bladesTitle.id = 'bladesTitle';
{
  const part = element('details');
  part.append(bladesTitle, bladeBook);
  $('rooms').before(part);
}
const bladeOwner = id => ownPeople(game).find(m => m.weapon?.blade === id);
on('crewWindow', () => {
  const won = BLADE_IDS.filter(id => game.blades[id].state === 'won'), grid = element('div', 'albumGrid bladeGrid');
  bladesTitle.parentNode.hidden = !shows('blades');
  bladesTitle.textContent = `Famous blades (${won.length} of ${BLADE_IDS.length})`;
  grid.append(...BLADE_IDS.map(id => {
    const r = game.blades[id], b = button('', true, () => showBlade(id)), mine = r.state === 'won';
    b.className = `albumCard ${r.met ? 'met' : ''} ${mine ? 'crew' : ''} ${mine && isBlack(id) ? 'black' : ''}`;
    b.append(bladePicture(id, r.met), element('b', '', r.met ? BLADES[id].name : '???'), element('span', '', mine ? bladeOwner(id)?.name || 'In your inventory' : r.state === 'here' && r.heard ? 'Seen nearby' : r.met ? BLADES[id].bearer.name : 'Unknown'));
    return b;
  }));
  bladeBook.replaceChildren(element('p', 'label', 'Each exists only once. Beat its bearer to win it. Click one to learn more.'), grid,
    element('p', 'label', `Somebody with Armament Haki aboard carries one of your blades? Then it darkens with every bearer you beat. After ${DARK_WINS} wins it is black for good, and its style hits ${BLACK_TEXT}.`));
});
function bladeHint(id) {
  const r = game.blades[id], { sea, sails, bearer: { she } } = BLADES[id], ship = bearerShip(id), who = she ? 'She' : 'He';
  if (r.state === 'won') return bladeOwner(id) ? `Carried by ${bladeOwner(id).name}.` : 'In your inventory. Give it to somebody to use its style.';
  if (ship && r.heard) return `Look for ${sails}, near ${nearestName(ship)}. ${who} moves on after a while.`;
  if (sea > Math.max(0, legendArea())) return `Its bearer waits in ${BLADE_SEA_TEXT[sea]}, under ${sails}.`;
  return `Its bearer sails this sea or will be here soon. Look for ${sails}, or listen to the people on the islands.`;
}
function showBlade(id) {
  const r = game.blades[id], { name, atk, bearer, sails } = BLADES[id], view = element('div', 'bladeView'), mine = r.state === 'won', weapon = mine && allWeapons(game).find(w => w.blade === id);
  view.append(bladePicture(id, r.met), element('p', 'fresh', bladeHint(id)));
  if (r.met) {
    view.append(bladeRule(id), element('p', '', `+${weapon ? weapon.atk : atk} ATK`));
    if (mine) view.append(element('p', 'darkDots', `${darkDots(id)} ${isBlack(id) ? `Black blade: its style hits ${BLACK_TEXT}.` : `${darkOf(id)} of ${DARK_WINS} wins until it turns black`}`));
    if (!mine) {
      const ship = bearerShip(id), card = element('div', 'legendCard'), text = element('div');
      text.append(element('b', '', bearer.name), element('div', 'legendTitle', bearer.title), element('div', 'label', `${ship ? `${sumAtk(ship.crew).toLocaleString('en-US')} ATK with crew. ` : ''}${BLADES[id].quirk.text}`));
      card.append(portrait({ name: bearer.name }), text);
      view.append(card);
    }
  }
  ask({ title: r.met ? name : 'Unknown blade', content: view, buttons: [{ label: 'Close' }] });
}

// ---------- Karte: über dem Schiff glänzt seine Klinge ----------
on('drawMap', (g, camX, camY, now) => {
  for (const s of game.ships) {
    if (!s.bearer) continue;
    const x = Math.round((s.x + SHIPS[s.level].w / 2) * TILE - camX), y = Math.round(s.y * TILE - camY - 40 + Math.sin(now / 500 + s.x) * 2);
    if (x < -60 || y < -40 || x > canvas.width + 60 || y > canvas.height + 60) continue;
    g.drawImage(bladeArt(s.bearer), x - BLADE_W / 2, y);
    const u = now / 1400 % 1.6;                      // ein Glanz läuft die Schneide entlang
    if (u < 1) { g.fillStyle = '#ffffff'; const gx = x - 14 + Math.round(u * 42); g.fillRect(gx - 2, y + 9, 5, 1); g.fillRect(gx, y + 7, 1, 5); }
  }
});
on('drawMini', (g, now) => {
  if (now % 1100 > 800) return;
  for (const s of game.ships) if (s.bearer && game.blades[s.bearer].heard && inMySea(s)) { g.fillStyle = '#101018'; g.fillRect(s.x - 3, s.y - 3, 8, 8); g.fillStyle = BLADES[s.bearer].glow; for (let n = 0; n < 6; n++) { g.fillRect(s.x - 2 + n, s.y - 2 + n, 1, 1); g.fillRect(s.x + 3 - n, s.y - 2 + n, 1, 1); } }
});

// ---------- Gesichter der Träger: gemalt wie die Legenden (js/legends.js), aber ohne deren goldenen Saum ----------
const BEARER_LOOKS = {
  gull: { skin: 0, hair: ['#f0d890', '#fff6cc', '#c0a050'], cut: 'tail', jaw: 'fine', trim: ['#ffffff', '#dff6ff'], coat: ['#5fa8d8', '#a0d8f8', '#2f6a98'], shirt: ['#ffffff', '#ffffff', '#c8d8e4'], eyes: '#2a7ac8', mouth: 'grin',
    extra({ p, both }) { both('#f08a80', 10, 19, 2); p('#ffffff', 6, 3, 1, 6); p('#ffffff', 5, 1, 3, 3); p('#8cc4ff', 6, 2, 1, 4); } },
  patience: { skin: 1, hair: ['#a9b1c2', '#dfe3ec', '#7a8296'], cut: 'slick', jaw: 'long', hat: 'straw', trim: ['#7b5029', '#a8733c'], coat: ['#7a5a34', '#a8865a', '#4a3418'], shirt: ['#c9b48a', '#e8d8b0', '#96825a'], eyes: '#5a3820', brow: 'calm', mouth: 'none',
    extra({ p }) { p(OUTLINE, 12, 20, 8, 12); p('#a9b1c2', 13, 20, 6, 11); p('#dfe3ec', 14, 21, 2, 9); p('#8a3a34', 14, 20, 4); p('#d9b98a', 20, 21, 7); p('#7be05a', 26, 20, 2, 2); } },      // Bart und Strohhalm
  needle: { skin: 0, hair: ['#8c1f1a', '#d8322a', '#5a1210'], cut: 'buns', jaw: 'fine', trim: ['#ff9ab0', '#ffd0dc'], coat: ['#c8607a', '#f09ab0', '#8a3a50'], shirt: ['#fff0f0', '#ffffff', '#d8b8bc'], eyes: '#8a2a48', mouth: 'calm',
    extra({ p }) { for (let n = 0; n < 14; n++) p('#e8eef4', 2 + n, 6 - (n >> 2)); p('#d8322a', 2, 7, 1, 12); for (let n = 0; n < 3; n++) { p('#8a2a34', 21 + n * 2, 12 + n * 2, 1, 3); p('#8a2a34', 20 + n * 2, 13 + n * 2, 3); } } },
  verdict: { skin: 1, hair: ['#ffffff', '#ffffff', '#c4ccd6'], cut: 'wavy', jaw: 'long', trim: ['#ffffff', '#ffffff'], coat: ['#1c1c28', '#3c3c4c', '#0c0c14'], shirt: ['#1c1c28', '#3c3c4c', '#0c0c14'], eyes: '#5a6a9a', brow: 'angry', mouth: 'calm',
    extra({ p }) { p(OUTLINE, 12, 26, 8, 9); p('#ffffff', 13, 26, 6, 8); p('#c4ccd6', 15, 27, 2, 7); p(GOLD, 8, 14, 7, 1); p(GOLD, 8, 18, 7, 1); p(GOLD, 8, 14, 1, 5); p(GOLD, 14, 14, 1, 5); } },
  noon: { skin: 3, hair: ['#2b2430', '#4d4258', '#17121b'], cut: 'afro', jaw: 'fine', trim: ['#ffe07a', '#fff6cc'], coat: ['#7a4bb8', '#a981e6', '#54308a'], shirt: ['#ffb03a', '#ffe07a', '#c07a1a'], eyes: '#d88a10', mouth: 'smile',
    extra({ p, both }) { both(GOLD, 6, 19, 1, 5); both(GOLD_LIGHT, 5, 22, 3, 2); p(GOLD, 14, 7, 4, 3); p('#ffffff', 15, 8); for (const [x, y] of [[6, 5], [24, 3], [27, 9]]) { p('#ff5a7a', x, y, 3, 3); p('#ffe07a', x + 1, y + 1); } } },
  heron: { skin: 4, hair: ['#2b2430', '#4d4258', '#17121b'], cut: 'slick', jaw: 'long', trim: ['#c8b8c0', '#ffffff'], coat: ['#5a0e24', '#8a1c3a', '#2e0612'], shirt: ['#f8f0e0', '#ffffff', '#cbbfa4'], eyes: '#e0203a', brow: 'calm', mouth: 'smile',
    extra({ p, both }) { both(OUTLINE, 3, 19, 5, 12); both('#8a1c3a', 4, 20, 3, 10); p('#ffffff', 14, 22); p('#ffffff', 17, 22); p('#e0305a', 14, 28, 4, 3); p('#ffc0cc', 14, 28); } },      // hoher Kragen
  answer: { skin: 2, hair: ['#4a4a40', '#6c6c5c', '#2c2c26'], cut: 'bald', jaw: 'broad', trim: ['#5c9a4a', '#a0f0b0'], coat: ['#6c7a6a', '#98a892', '#46524a'], shirt: ['#3c5a3c', '#5c845c', '#253a26'], eyes: '#ffffff', brow: 'calm', mouth: 'calm',
    extra({ p, both }) { both(OUTLINE, 11, 16, 3); p('#a0ffb8', 15, 10, 2, 2); for (let n = 0; n < 11; n++) { const y = 26 + Math.round(Math.sin(n / 10 * Math.PI) * 5); p(OUTLINE, 6 + n * 2, y, 3, 3); p(n % 5 ? '#8a5a34' : '#a0ffb8', 6 + n * 2, y, 2, 2); } } },      // Gebetskette
  stillwind: { skin: 0, hair: ['#cfe4ff', '#ffffff', '#8fb4e0'], cut: 'wavy', jaw: 'fine', hat: 'goggles', trim: ['#8fb4ff', '#dff0ff'], coat: ['#1c2c6a', '#3a58a8', '#101a40'], shirt: ['#dfe3ec', '#ffffff', '#a9b1c2'], eyes: '#2a5ad8', brow: 'angry', mouth: 'grin',
    extra({ p, both }) { for (let n = 0; n < 5; n++) both(n % 2 ? '#ffffff' : '#c8d4e4', 6 + n * 2, 25 + n % 2, 3, 3); p('#ffe14d', 21, 17, 2, 2); p('#ffe14d', 22, 19, 2, 1); p('#ffe14d', 21, 20, 2, 2); } },
  victory: { skin: 2, hair: ['#e8a828', '#ffe07a', '#a86a10'], cut: 'spikes', jaw: 'square', trim: [GOLD, GOLD_LIGHT], coat: ['#c8281e', '#f0604a', '#861410'], shirt: ['#c98a5b', '#dea678', '#a56a40'], eyes: '#3a2a20', mouth: 'grin',
    extra({ p }) { p(OUTLINE, 6, 9, 20, 4); p('#d8322a', 7, 10, 18, 2); p(GOLD, 14, 9, 4, 4); p('#ffffff', 15, 10); p(OUTLINE, 10, 30, 12, 6); p(GOLD, 11, 31, 10, 5); p(GOLD_LIGHT, 11, 31, 10); p('#d8322a', 14, 32, 4, 3); } },      // Meistergürtel
  regret: { skin: 4, hair: ['#1c1018', '#4a2a2a', '#0c080c'], cut: 'long', jaw: 'fine', trim: ['#ff7a2a', '#ffe07a'], coat: ['#2a2024', '#4a3a40', '#140e10'], shirt: ['#3a2a2a', '#5a4444', '#1c1214'], eyes: '#ff7a2a', brow: 'angry', mouth: 'none',
    extra({ p }) { p('#8a3a34', 14, 21, 4); for (const [x, y] of [[21, 13], [22, 15], [21, 17], [22, 19], [20, 21]]) { p('#ff7a2a', x, y, 1, 2); p('#ffe07a', x, y); } for (const [x, y] of [[4, 8], [27, 5], [7, 3], [25, 12], [2, 16]]) p(y % 2 ? '#ff8a2a' : '#ffe07a', x, y, 1, 2); for (let n = 0; n < 5; n++) p('#ff7a2a', 7 + n, 30 + n % 2, 1, 3); } },      // glühende Risse
  whalefall: { skin: 1, hair: ['#4a6a80', '#7a9ab0', '#2c4256'], cut: 'dreads', jaw: 'broad', trim: ['#dff0f4', '#ffffff'], coat: ['#4a7a90', '#7ab0c4', '#2c4c5c'], shirt: ['#c9b48a', '#e8d8b0', '#96825a'], eyes: '#1f86a8', mouth: 'none',
    extra({ p, rows }) { rows(OUTLINE, 19, [8, 9, 9, 9, 9, 8, 7, 6, 4]); rows('#4a6a80', 19, [7, 8, 8, 8, 8, 7, 6, 4]); p('#7a9ab0', 9, 20, 3, 5); p('#8a3a34', 13, 21, 6); p('#f8f0e0', 10, 25, 2, 3); p('#f8f0e0', 20, 25, 2, 3); for (let n = 0; n < 5; n++) p('#fbf3dc', 9 + n * 3, 30, 2, 4); } },      // Zahnkette
  leaf: { skin: 0, hair: ['#e8ecf0', '#ffffff', '#b0b8c4'], cut: 'knot', jaw: 'fine', trim: ['#d8322a', '#ff9a8a'], coat: ['#efe6d0', '#ffffff', '#c0b494'], shirt: ['#7a8a6a', '#a8b890', '#566448'], eyes: '#3a5a2a', brow: 'calm', mouth: 'calm',
    extra({ p, both }) { both(OUTLINE, 10, 16, 4); both(SKINS[0][0], 11, 14, 3, 2); p('#a89c8c', 11, 19, 2); p('#a89c8c', 19, 19, 2); stamp(p, '#e2402c', 21, 3, ['..#..', '#####', '.###.', '#.#.#']); } },
};
tune('portraitArt', (art, name) => {
  const id = BLADE_IDS.find(id => BLADES[id].bearer.name === name);
  if (!id) return art;
  const key = 'bearer_' + id;
  if (!legendArts.has(key)) legendArts.set(key, drawLegend(id, BEARER_LOOKS[id], { ...BLADES[id].bearer, weapon: newBlade(id) }));
  return legendArts.get(key);
});

// ---------- Segel ----------
const BEARER_SAILS = {
  gull: { sail: ['#ffffff', '#e8f2fa', '#a8c4d8'], flag: '#5fa8d8', trim: '#8cc4ff', mark: '#2f7fd8', emblem: ['.......', '#.....#', '##...##', '.##.##.', '..###..', '...#...', '.......'], hull: ['#ffffff', '#2f5a80', '#7ab0d8', '#5f94bc', '#24425c'] },
  patience: { sail: ['#c8a47a', '#a8825a', '#745638'], flag: '#7a5a34', trim: '#c9a468', mark: '#4a2c17', emblem: ['#######', '.#####.', '..###..', '...#...', '..#.#..', '.#.#.#.', '#######'], hull: ['#8a6a44', '#33220f', '#6a4a28', '#583c20', '#241608'] },
  needle: { sail: ['#ffd8e4', '#f0a0b8', '#b8607c'], flag: '#d8322a', trim: '#ff9ab0', mark: '#c8202a', emblem: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'], hull: ['#ffd0dc', '#5a1828', '#a84860', '#8a3a50', '#3c101c'] },
  verdict: { sail: ['#4a4a58', '#2c2c38', '#14141c'], flag: '#ffffff', trim: '#ffffff', mark: '#ffffff', emblem: ['...#...', '#######', '#..#..#', '##.#.##', '...#...', '...#...', '..###..'], hull: ['#e8e8f0', '#0c0c14', '#2c2c38', '#22222c', '#08080c'] },
  noon: { sail: ['#a470e0', '#7a4bb8', '#4a2c7a'], flag: '#ffb03a', trim: '#ffe07a', mark: '#ffe07a', emblem: ['#..#..#', '.#...#.', '..###..', '#.###.#', '..###..', '.#...#.', '#..#..#'], hull: ['#ffe07a', '#2e1a50', '#6a3fa0', '#54308a', '#201038'] },
  heron: { sail: ['#a83048', '#7a1a30', '#480c1c'], flag: '#f8f0e0', trim: '#e8d8c8', mark: '#ffffff', emblem: ['.##....', '#.#....', '..#....', '..####.', '..#####', '...##..', '...#...'], hull: ['#e8d8c8', '#22060c', '#5a1424', '#48101c', '#160408'] },
  answer: { sail: ['#c4ccc8', '#98a49c', '#66726a'], flag: '#5c9a4a', trim: '#a0f0b0', mark: '#2f7a3a', emblem: ['..###..', '.#####.', '##...##', '##...##', '##...##', '.#####.', '..###..'], hull: ['#c4ccd6', '#2c3430', '#6c7a6a', '#586458', '#1e2622'] },
  stillwind: { sail: ['#3a58b8', '#24388a', '#121e54'], flag: '#ffe14d', trim: '#8fb4ff', mark: '#ffe14d', emblem: ['....##.', '...##..', '..##...', '.#####.', '...##..', '..##...', '.##....'], hull: ['#c8dcff', '#0c1438', '#2a4080', '#203268', '#080e28'] },
  victory: { sail: ['#f04a38', '#c8281e', '#821410'], flag: '#ffe07a', trim: GOLD, mark: '#ffe07a', emblem: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'], hull: ['#ffe07a', '#4a0c08', '#a8281c', '#8a2018', '#300806'] },
  regret: { sail: ['#3a2c30', '#241a1e', '#120c0e'], flag: '#ff7a2a', trim: '#ff7a2a', mark: '#ff7a2a', emblem: ['.##.##.', '#######', '###.###', '##.####', '.##.##.', '..###..', '...#...'], hull: ['#6a4a44', '#0c080a', '#33262a', '#261c20', '#080506'],
    extra(p, o, t, level) { const y = t + [21, 21, 49][level]; for (let n = 0; n < (level ? 48 : 22); n++) if (n % 5 < 3) p(n % 2 ? '#ff5a18' : '#ffb03a', o + 5 + n, y + Math.round(Math.sin(n) * 1.4)); } },
  whalefall: { sail: ['#d8f0f6', '#a4d0de', '#6898ac'], flag: '#2c6a84', trim: '#dff0f4', mark: '#24566c', emblem: ['.....#.', '#...###', '##...#.', '.#####.', '#######', '######.', '.####..'], hull: ['#dff0f4', '#1c3440', '#4a7a90', '#3c6678', '#12242c'] },
  leaf: { sail: ['#fffaf0', '#f0e6cc', '#bcae8c'], flag: '#d8322a', trim: '#e2402c', mark: '#d8322a', emblem: ['...#...', '.#.#.#.', '#######', '.#####.', '#######', '..#.#..', '...#...'], hull: ['#f1dfb4', '#4a3418', '#c9a468', '#ae8a52', '#33220f'] },
};
for (const id of BLADE_IDS) shipArts['bearer_' + id] = SHIPS.map((_, level) => ({ side: drawShipSide(BEARER_SAILS[id], level) }));
tune('shipOwner', (owner, ship) => ship.bearer && ship.crew ? 'bearer_' + ship.bearer : owner);

// ---------- Was der Stil im Kampf zeigt ----------
// Ein Schnitt von (x0, y0) nach (x1, y1): erst wächst er, dann verblasst er
function bladeCut(g, color, x0, y0, x1, y1, age, wide = 5) {
  if (age <= 0 || age >= 1) return;
  const grown = Math.min(1, age * 3.2), gone = 1 - phase(age, .45, 1), n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2));
  g.globalAlpha = gone;
  for (let s = 0; s <= n * grown; s++) { const u = s / n, w = Math.max(1, Math.round(Math.sin(Math.min(1, u) * Math.PI) * wide * gone) + 1); dot(g, color, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, w + 4); }
  for (let s = 0; s <= n * grown; s++) { const u = s / n, w = Math.max(1, Math.round(Math.sin(Math.min(1, u) * Math.PI) * wide * gone)); dot(g, '#ffffff', x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, w); }
  g.globalAlpha = 1;
}
// Was um den Gegner fliegt: paint malt ein Teilchen
function bladeDrift(g, at, age, count, salt, paint) {
  for (let n = 0; n < count; n++) { const u = phase(age, .25 + chanceOf(n, 1, salt) * .25, .95), a = chanceOf(n, 2, salt) * Math.PI * 2, r = 14 + u * (30 + chanceOf(n, 3, salt) * 44); if (u > 0 && u < 1) { g.globalAlpha = 1 - u; paint(at.foe.x + Math.cos(a) * r, at.line - 34 + Math.sin(a) * r * .7 + u * u * 16, n, u); } }
  g.globalAlpha = 1;
}
const glint = (g, at, age, color) => { if (age > 0 && age < 1) impactStar(g, at.ours.x + at.ours.w * .3, at.line - 42, age, 24, [color, '#ffffff', '#ffffff']); };
const flyArt = (g, id, x, y, angle, size, alpha = 1) => { const art = bladeArt(id); g.save(); g.globalAlpha = alpha; g.translate(Math.round(x), Math.round(y)); g.rotate(angle); g.drawImage(art, -BLADE_W / 2 * size, -BLADE_H / 2 * size, BLADE_W * size, BLADE_H * size); g.restore(); };
const petal = (g, c, x, y, n, u) => { const flip = Math.sin(u * 9 + n) > 0; dot(g, c, x, y, flip ? 6 : 3, flip ? 3 : 6); dot(g, '#ffffff', x, y, 2, 1); };
Object.assign(MOVE_EFFECTS, {
  gull(g, at, age, { blade }) { glint(g, at, phase(age, 0, .2), blade); bladeCut(g, blade, at.ours.x, at.line - 30, at.foe.x + 70, at.line - 44, phase(age, .05, .6), 4); bladeDrift(g, at, age, 12, 71, (x, y, n, u) => petal(g, n % 2 ? '#ffffff' : '#a8d8f4', x, y, n, u)); },
  patience(g, at, age, { blade }) { const wait = phase(age, 0, .4); if (wait < 1) { g.globalAlpha = wait; for (let n = 0; n < 3; n++) pixelRing(g, blade, at.ours.x + 20, at.line - 34, 34 * (1 - wait) + n * 9, 3, 1); flyArt(g, 'patience', at.ours.x + 24, at.line - 44, -.9, 1.1, wait); } bladeCut(g, blade, at.foe.x - 56, at.line - 74, at.foe.x + 56, at.line - 4, phase(age, .4, 1), 9); },
  needle(g, at, age, { blade }) { for (let n = 0; n < 5; n++) { const y = at.line - 58 + n * 12, x = at.foe.x + (n % 2 ? 16 : -16); bladeCut(g, blade, x - 26, y, x + 26, y + (n % 2 ? -10 : 10), phase(age, .1 + n * .1, .55 + n * .1), 2); } bladeDrift(g, at, age, 14, 73, (x, y) => dot(g, '#d8203a', x, y, 2, 5)); },
  verdict(g, at, age, { blade }) { const u = phase(age, .12, .42) ** 3; if (age < .8) flyArt(g, 'verdict', at.foe.x, at.line - 104 + u * 66, Math.PI / 2, 1.3, 1 - phase(age, .6, .8)); if (u >= 1) { g.globalAlpha = 1 - phase(age, .5, 1); dot(g, blade, at.foe.x, at.line - 44, 5, 100); dot(g, '#ffffff', at.foe.x, at.line - 44, 2, 100); } impactStar(g, at.foe.x, at.line - 14, phase(age, .4, .9), 50, ['#3c3c4c', blade, '#ffffff']); },
  noon(g, at, age) { bladeCut(g, '#ffc83a', at.foe.x - 56, at.line - 70, at.foe.x + 52, at.line - 10, phase(age, .1, .65), 6); bladeCut(g, '#8a4fe0', at.foe.x + 56, at.line - 70, at.foe.x - 52, at.line - 10, phase(age, .3, .9), 6); bladeDrift(g, at, age, 16, 75, (x, y, n) => dot(g, n % 2 ? '#ffe07a' : '#c48aff', x, y, 4)); },
  heron(g, at, age, { blade }) { bladeCut(g, blade, at.foe.x - 50, at.line - 18, at.foe.x + 50, at.line - 62, phase(age, .05, .6), 6); for (let n = 0; n < 16; n++) { const u = phase(age, .25 + n * .02, .7 + n * .02); if (u > 0 && u < 1) { g.globalAlpha = Math.sin(u * Math.PI); const x = at.foe.x + (at.ours.x - at.foe.x) * u, y = at.line - 36 - Math.sin(u * Math.PI) * (14 + n % 4 * 9); dot(g, '#6a1428', x, y, 6); dot(g, n % 3 ? '#ff5a7a' : '#ffd0d8', x, y, 4); } } g.globalAlpha = 1; },
  answer(g, at, age, { blade }) { shieldWall(g, at.ours, at.line + 4, Math.min(phase(age, 0, .15), 1 - phase(age, .4, .55)), age, ['#4d5666', '#8c98a8', '#a0ffb8']); bladeCut(g, blade, at.ours.x + 30, at.line - 30, at.foe.x + 60, at.line - 34, phase(age, .45, 1), 8); impactStar(g, at.foe.x, at.line - 32, phase(age, .55, 1), 44, ['#4d5666', blade, '#ffffff']); },
  stillwind(g, at, age, { blade }) { for (let n = 0; n < 3; n++) { const u = phase(age, .05 + n * .12, .35 + n * .12); if (u > 0 && u < 1) { g.globalAlpha = 1 - u * .7; zigzag(g, at.foe.x - 30 + n * 32, 0, at.foe.x - 14 + n * 16, at.line - 20, n + 5 + Math.floor(age * 18), ['#1c2c6a', blade, '#ffffff'], 3); } } bladeCut(g, blade, at.ours.x + 10, at.line - 58, at.foe.x + 60, at.line - 22, phase(age, .35, 1), 6); for (let n = 0; n < 2; n++) { g.globalAlpha = Math.sin(age * Math.PI) * .7; pixelRing(g, '#dff0ff', at.ours.x, at.line - 20, 34 + n * 10 + Math.sin(age * 12) * 3, 2, .5); } g.globalAlpha = 1; },
  victory(g, at, age, { blade }) { bladeCut(g, '#ff4a30', at.foe.x - 60, at.line - 24, at.foe.x + 60, at.line - 54, phase(age, .1, .7), 7); impactStar(g, at.foe.x, at.line - 38, phase(age, .25, .9), 62, ['#d8322a', blade, '#fff6c0']); for (let n = 0; n < 34; n++) { const u = phase(age, chanceOf(n, 1, 77) * .3, 1); g.globalAlpha = 1 - u; dot(g, ['#ffe14d', '#ff5a4a', '#ffffff', '#5fd8f0'][n % 4], chanceOf(n, 2, 77) * 380, u * 96 + chanceOf(n, 3, 77) * 14, n % 2 ? 4 : 2, n % 2 ? 2 : 4); } g.globalAlpha = 1; },
  regret(g, at, age, { blade }) { bladeCut(g, '#ff5a18', at.foe.x - 58, at.line - 66, at.foe.x + 58, at.line - 16, phase(age, .1, .8), 8); const fire = phase(age, .25, .45) * (1 - phase(age, .75, 1)); if (fire > 0) elementCloud(g, 'fire', { ...at.foe, w: Math.min(100, at.foe.w) }, at.line, age * 2, fire); g.globalAlpha = 1; bladeDrift(g, at, age, 14, 79, (x, y, n) => dot(g, n % 2 ? blade : '#ffe07a', x, y, 3)); },
  whalefall(g, at, age, { blade }) { const u = phase(age, .08, .46) ** 2, sway = -1.5 + u * 1.9; if (age < .84) flyArt(g, 'whalefall', at.foe.x - 44 + u * 28, at.line - 96 + u * 62, sway, 2.2, 1 - phase(age, .66, .84)); impactStar(g, at.foe.x, at.line - 12, phase(age, .44, .95), 74, ['#2c6a84', blade, '#ffffff']); for (let n = 0; n < 22; n++) { const v = phase(age, .45, 1), side = (n - 10.5) / 10.5; if (v > 0) { g.globalAlpha = 1 - v; dot(g, n % 3 ? '#bfeaf4' : '#ffffff', at.foe.x + side * (20 + v * 64), at.line - Math.sin(v * Math.PI) * (30 + n * 7 % 34), 5 - n % 3); } } g.globalAlpha = 1; },
  leaf(g, at, age, { blade }) { bladeCut(g, blade, at.foe.x + 56, at.line - 62, at.foe.x - 56, at.line - 24, phase(age, .3, .85), 3); for (let n = 0; n < 18; n++) { const u = phase(age, n * .012, .75 + n * .012); if (u > 0 && u < 1) { g.globalAlpha = Math.sin(u * Math.PI); petal(g, n % 3 ? '#e2402c' : '#ffb03a', at.ours.x - 30 + u * (at.foe.x + 60 - at.ours.x), at.line - 66 + chanceOf(n, 1, 81) * 40 + Math.sin(u * 7 + n) * 9, n, u); } } g.globalAlpha = 1; },
});

// ---------- Klänge: leise, aus den Bausteinen von js/sound.js und js/chimes.js ----------
Object.assign(SOUNDS, {
  bladeMet(t) { const shift = musicShift(); bladeSound(t, .014); [62, 69].forEach((note, n) => pluckString(soundBus, t + .12 + n * .16, note + shift, .8, .05)); },
  bladeWon(t) { const shift = musicShift(); bladeSound(t, .018); [62, 69, 74, 78].forEach((note, n) => pluckString(soundBus, t + .14 + n * .1, note + shift, .8, .055)); bellTone(t + .56, 81 + shift, .9, .013); },
  gull(t) { bladeSound(t, .026); noise(t + .02, { freq: 1500, to: 2600, length: .12, volume: .04, attack: .02, type: 'bandpass', q: 1.2 }); },
  patience(t) { creakSound(t, .3, .05, .8); bladeSound(t + .34, .022); thump(t + .38, .13); },
  needle(t) { for (const at of [0, .1, .2, .3]) pluck(t + at, 83 + at * 20, .08, .018); bladeSound(t + .05, .01); },
  verdict(t) { bellTone(t, 50, .9, .03); thump(t + .3, .15); bladeSound(t + .28, .016); },
  noon(t) { bladeSound(t, .022); bladeSound(t + .2, .022); chime(t + .1, [76, 71], .2, .014, .4); },
  heron(t) { bladeSound(t, .018); airSound(t + .15, 900, 300, .4, .05, 1.6); heldTone(soundBus, t + .2, { note: 57, length: .3, volume: .018, type: 'sine', attack: .08, release: .25, slide: 200 }); },
  answer(t) { knock(t, 150, .1, .16); bladeSound(t + .28, .024); thump(t + .32, .12); },
  stillwind(t) { airSound(t, 300, 900, .3, .06); thump(t + .3, .14); bladeSound(t + .3, .02); },
  victory(t) { bladeSound(t, .02); thump(t + .06, .1); for (let n = 0; n < 9; n++) noise(t + .2 + n * .045 + randBetween(0, .02), { freq: randBetween(700, 1000), length: .04, volume: .08, attack: .005, type: 'bandpass', q: 1.2 }); },
  regret(t) { bladeSound(t, .016); airSound(t + .05, 260, 700, .5, .07); thump(t + .3, .1); },
  whalefall(t) { heldTone(soundBus, t, { note: 38, length: .4, volume: .04, type: 'sine', attack: .1, release: .3, slide: -250 }); thump(t + .36, .2); splashSound(t + .4, .06, .7); },
  leaf(t) { chime(t, [81, 78, 74], .1, .012, .5); bladeSound(t + .26, .014); },
});
