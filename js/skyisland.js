// ---------- The Sea Above: Hushaven, die Insel über den Wolken ----------
// Auf der Rückseite jedes Poneglyphs steht der Weg. Wer einen gelesen hat, findet auf der Grand Line oder in der New World
// einen Wasserfall, der in den Himmel fällt. Oben warten drei Kämpfe, eine goldene Glocke und eine Entscheidung, die bleibt.
// Die Insel liegt nicht in game.islands. Deshalb wird sie nie angegriffen, zählt nicht als Gebiet und bleibt in jedem Meer.
// game.sky = { way: Weg bekannt, streamIn: Spielzeit bis zum nächsten Wasserfall, open: schon oben gewesen, atk: ATK, an der sich die drei Gegner messen,
//   won: gewonnene Kämpfe, rang: Glocke geläutet, choice: null | 'rule' | 'befriend', bell und kites: ms, bis beide wieder bereit sind, fighting?: Kampf läuft }
const SKY_FIRST_MS = 20e3, SKY_PAUSE_MS = [150e3, 240e3], SKY_RETRY_MS = 8e3, SKY_LIFE_MS = 150e3;
const SKY_ATK = { grand: [400, 3000], newWorld: [4000, 25000] };      // [mindestens, höchstens], je nachdem, von wo man zuerst aufsteigt
const SKY_TOLL = .1;                 // Anteil des Geldes, den eine Niederlage kostet
const SKY_FAME = { grand: 30e6, newWorld: 100e6 };
const BELL_MS = 600e3, BELL_FINDS = ['crate', 'bottle', 'wreck', 'castaway', 'merchant'];
const TRIBUTE_TILES = 2;             // Tribut: so viel wie so viele eroberte Tiles in diesem Meer
const SKY_GOODS = { ocean: 1, grand: 1, newWorld: 3 };                // Waren jeder Sorte für den Heimathafen
const KITES_MS = 1200e3, KITE_WIND = .1;

on('game', g => { g.sky = { way: false, streamIn: SKY_FIRST_MS, open: false, atk: 0, won: 0, rang: false, choice: null, bell: 0, kites: 0, ...g.sky }; });
// Wer erbt, kennt den Weg schon. Die Kämpfe und die Entscheidung gehören jeder Crew selbst.
on('newGame', (g, { legacy }) => { if (legacy?.saved.sky?.open) g.sky = { ...g.sky, way: true }; });
saveChecks.push((g, { num }) => {
  const s = g.sky;
  return !!s && typeof s === 'object' && [s.way, s.open, s.rang].every(b => typeof b === 'boolean') && Number.isFinite(s.streamIn) && [s.atk, s.bell, s.kites].every(num)
    && [0, 1, 2, 3].includes(s.won) && (s.choice === null || s.choice === 'rule' || s.choice === 'befriend') && (!s.choice || s.rang) && (!s.rang || s.won === 3) && (!s.won || s.open);
});

// ---------- Der Weg nach oben ----------
// Geerbte Steine zählen wie in der Library erst, wenn man bei ihnen war
const skyStone = () => readStones().length > 0 || game.islands.some(i => i.red === 'read' && (!i.inherited || i.visited));
const upfallNear = () => game.sightings.some(s => s.kind === 'upfall');
on('tick', passed => {
  const s = game.sky;
  if (s.choice === 'rule') game.income += skyTribute() * passed / 60e3;
  if (s.bell > 0) s.bell = Math.max(0, s.bell - passed);
  if (s.kites > 0 && !(s.kites = Math.max(0, s.kites - passed))) showToast('The Kitefolk watch over you again.');
  if (!skyPanel.hidden && skyState() !== skyShown) showSky();
  if (!s.way) { if (quietNow() && skyStone()) revealSky(); return; }
  if (s.open) return;
  s.streamIn -= passed;
  if (s.streamIn > 0) return;
  s.streamIn = SKY_RETRY_MS;
  if (upfallNear() || !SKY_ATK[hereArea()] || !spawnSighting('upfall')) return;
  game.sightings.at(-1).left = SKY_LIFE_MS;
  s.streamIn = randInt(...SKY_PAUSE_MS);
  playSound('upfall');
});
function revealSky() {
  Object.assign(game.sky, { way: true, streamIn: SKY_FIRST_MS });
  unsaved = true;
  releaseKeys();
  playSound('magic');
  ask({ title: 'The back of the stone', content: upfallPicture(), buttons: [{ label: 'Keep a lookout' }],
    text: 'Your crew takes another look at a Poneglyph. On its back, somebody carved a waterfall that falls into the sky, and a golden bell above the clouds. Look out for such a waterfall on the Grand Line and in the New World.' });
}
tune('service', (content, service) => service !== 'poneglyph' && service !== 'redPoneglyph' ? content
  : [...content, element('p', 'label', game.sky.open ? 'On its back: the way to Hushaven.' : game.sky.way ? 'On its back: a waterfall that falls into the sky.' : 'There is something carved on its back, too.')]);

SIGHTINGS.upfall = { name: 'a waterfall that falls into the sky', weight: 0, open: openUpfall, areas: ['grand', 'newWorld'] };
function openUpfall() {
  playSound('upfall');
  ask({ title: 'The Upfall', content: upfallPicture(), mustChoose: true,
    text: 'The sea roars, and then it falls upwards, straight through the clouds. Your ship already tilts its bow to the sky. Nothing up there can end your adventure.',
    buttons: [{ label: 'Ride it up!', action: arriveAbove }, { label: 'Not today', action: () => { game.sky.streamIn = SKY_PAUSE_MS[0]; } }] });
}
function arriveAbove() {
  const [min, max] = SKY_ATK[hereArea()] || SKY_ATK.grand;
  Object.assign(game.sky, { open: true, atk: Math.max(min, Math.min(max, crewAtk())) });
  unsaved = true;
  playSound('skySong');
  afterDeal();
  openSky();
  ask({ title: 'Hushaven', buttons: [{ label: 'Look around' }], content: skyStill(),
    text: 'A second sea, all of clouds, and an island in it. The Kitefolk live here, light people who fly wherever the wind goes. Above their roofs hangs the Dawnbell. It has been silent for a hundred years.\nYou tie a long rope to the island. From now on you can come up at any time, in any sea, with the Sky button.' });
}

// ---------- Die drei Gegner ----------
// Ihre ATK misst sich einmal an der Crew, die zum ersten Mal ankommt (share), und ändert sich danach nie mehr. Das steht auch im Fenster.
// rule: Eigenheit in Worten · now(fight): was gerade gilt, steht im Kampf · tip: grüne Zeile, was dagegen hilft
const WOOL_SOFT = .4, WOOL_LOAD = .6, WOOL_MAX = 2, ECHO_HARD = .5, WIND_LIFT = .5;
const SKY_FOES = {
  fleece: {
    name: 'Old Fleece', title: 'The ram at the gate', share: .8, trait: 'Thick Wool',
    text: 'A ram as big as a hill sleeps in the gate of Hushaven. It woke up in a bad mood.',
    rule: `Cannonballs get stuck in its wool: Cannons deal ${WOOL_SOFT * 100}% less damage. But every shot makes it heavy, and your next Board hits ${WOOL_LOAD * 100}% harder for each, up to ${WOOL_MAX} shots.`,
    tip: 'Load it with Cannons first, then Board.',
    now: fight => fight.skyLoad ? `${fight.skyLoad === 1 ? '1 shot is' : `${fight.skyLoad} shots are`} stuck in it. Your next Board hits ${Math.round(fight.skyLoad * WOOL_LOAD * 100)}% harder.` : `Cannons deal ${WOOL_SOFT * 100}% less, but each shot makes your next Board ${WOOL_LOAD * 100}% harder.`,
    plans: { cannons: ['snort a storm at you', 'snorted a storm', 'snorting'], board: ['charge with lowered horns', 'charged with lowered horns', 'charging'], cover: ['curl up in the wool', 'curled up in the wool', 'curling up'] },
    won: 'The old ram looks at you for a long time. Then it steps aside and starts to graze.',
  },
  murmur: {
    name: 'Murmur', title: 'The whale in the clouds', share: .86, trait: 'Echo',
    text: 'A whale swims in the clouds below the village. It sings back everything it hears.',
    rule: `It hits ${ECHO_HARD * 100}% harder in the first round. In the next, it repeats your last Cannons, Board or Take cover, so you know what comes. Then it starts over.`,
    tip: 'Protect yourself while it hits hard. You can always beat the echo.',
    now: fight => fight.skyEcho ? 'This round it repeats your last move.' : `This round it hits ${ECHO_HARD * 100}% harder. Next round it repeats your move.`,
    plans: { cannons: ['blow a storm of hail', 'blew a storm of hail', 'hailing'], board: ['leap over your ship', 'leaped at your ship', 'leaping'], cover: ['sink into the clouds', 'sank into the clouds', 'sinking'] },
    won: 'Murmur sings your own song back to you, very quietly. From now on it swims beside the island.',
  },
  ottoline: {
    name: 'Ottoline Vane', title: 'The keeper of the bell', share: .9, trait: 'Turning Wind',
    text: 'She guards the Dawnbell on a kite as wide as your deck. "Nobody rings it who cannot dance with the wind."',
    rule: `Every round the wind carries another move: Cannons, Board or Take cover. Whoever uses it hits ${WIND_LIFT * 100}% harder, you or she. She also gathers strength for huge attacks.`,
    tip: 'Use the move the wind carries, or beat the one she plans.',
    now: fight => `The wind carries ${MOVES[fight.skyWind]?.name || 'nobody'} this round: ${WIND_LIFT * 100}% harder for you and for her.`,
    plans: { cannons: ['throw a rain of darts', 'threw a rain of darts', 'throwing darts'], board: ['dive at your deck', 'dived at your deck', 'diving'], cover: ['hide behind her kite', 'hid behind her kite', 'hiding'] },
    won: '"You did not fight the wind," she says. "You listened." She puts the bell rope into your hand.',
  },
};
const SKY_ORDER = Object.keys(SKY_FOES);
const skyTrait = id => 'sky_' + id;
const skyAtk = id => Math.round(game.sky.atk * SKY_FOES[id].share);
function skyThreat(id) {
  const { trait, rule, tip } = SKY_FOES[id];
  return { id: skyTrait(id), who: '', name: trait, text: () => rule, short: rule, counters: () => [], met: () => true, answer: () => tip };
}
function skyPlace(id) {
  const { name, plans } = SKY_FOES[id], place = { x: game.ship.x, y: game.ship.y, level: 2, name, sky: id, crew: [{ name, atk: skyAtk(id), role: null, haki: [], fruit: null }], berry: 0,
    plans, noRetreat: true, gentle: true, art: skyFoeArt(id), threat: skyThreat(id), finish: (won, view, share = 1) => endSkyFight(place, won, view, share) };
  place.odds = lordOdds(place);      // ausprobiert wie bei den Lords of the Deep
  return place;
}
tune('battleChance', (chance, place) => place.sky ? place.odds : chance);
tune('sceneKind', (kind, place) => place.sky ? 'cloud' : kind);
tune('sceneMood', (mood, place) => place.sky ? skyAbove(mood) : mood);
const skyAbove = (mood = skyMood()) => mood === 'storm' ? (sky.night > .5 ? 'night' : 'day') : mood;      // über den Wolken regnet es nie
WATER_TONES.cloud = ['#a9c6e0', '#c2d8ea', '#dbe9f4', '#f0f7fc'];

// ---------- Regeln im Kampf ----------
// fight.sky Schlüssel · skyLoad Kugeln in der Wolle · skyLast letzter normaler Zug · skyEcho: diese Runde ist das Echo · skyWind: Zug, den der Wind trägt
// Alles einfache Werte, die ersetzt und nie verändert werden, damit das Zurückdrehen einer Runde sie mitnimmt.
tune('fight', (setup, place) => place.sky ? { ...setup, sky: place.sky, skyLoad: 0, skyLast: null, skyEcho: false, skyWind: null, charger: place.sky === 'ottoline' ? place.name : null } : setup);
tune('moveValues', ([deal, take], fight, move) => {
  if (fight.sky === 'fleece') {
    if (move === 'cannons') deal *= 1 - WOOL_SOFT;
    if (move === 'board') deal *= 1 + fight.skyLoad * WOOL_LOAD;
  }
  if (fight.sky === 'murmur' && !fight.skyEcho) take *= 1 + ECHO_HARD;
  if (fight.sky === 'ottoline') {
    if (move === fight.skyWind) deal *= 1 + WIND_LIFT;
    if (fight.plan === fight.skyWind && !fight.charging) take *= 1 + WIND_LIFT;
  }
  return [deal, take];
});
tune('hit', (hit, fight, move) => {
  if (fight.sky === 'fleece') {
    if (move === 'board' && fight.skyLoad) fight.news.push('The heavy wool pulls it down!');
    fight.skyLoad = move === 'cannons' ? Math.min(WOOL_MAX, fight.skyLoad + 1) : move === 'board' ? 0 : fight.skyLoad;
  }
  if (fight.sky === 'murmur') {
    if (!SPECIALS[move]) fight.skyLast = move;
    fight.skyEcho = !fight.skyEcho && !!fight.skyLast && !fight.force?.length;      // was eine Frucht erzwingt, geht vor
    if (fight.skyEcho) { fight.force = [fight.skyLast]; fight.lull = false; }
  }
  return hit;
});
on('planned', fight => {
  if (!fight.sky) return;
  if (fight.sky === 'ottoline') fight.skyWind = pick(MOVE_LIST.filter(move => move !== fight.skyWind));
  fight.threat = { ...fight.threat, short: SKY_FOES[fight.sky].now(fight) };
  if (!fight.trial && !game.sky.fighting) { game.sky.fighting = true; unsaved = true; }
});
// Das Echo hängt vom eigenen Zug ab, da hilft auch der beste Blick voraus nicht
tune('laterHidden', (hidden, fight) => hidden || fight.sky === 'murmur' && !fight.skyEcho);

function skyToll() {
  const lost = roundBerry(berryLost(game.berry * SKY_TOLL));
  game.berry -= lost;
  return lost;
}
// Wer die Seite mitten im Kampf schließt, hat ihn verloren
on('start', () => {
  if (!game.sky.fighting) return;
  delete game.sky.fighting;
  const lost = skyToll();
  unsaved = true;
  updateHud();
  showToast(`You left in the middle of a fight, so it counts as a loss.${lost ? ` It cost you ${formatBerry(lost)}.` : ''}`, 7000);
});
function askSkyFight() {
  const id = SKY_ORDER[game.sky.won], { name, text } = SKY_FOES[id], place = skyPlace(id);
  playSound(id === 'murmur' ? 'skySong' : 'seaKing');
  (reopenFight = () => {
    const view = element('div', 'skyMeet');
    view.append(copyCanvas(place.art, 'lordPicture'), ...threatBox(place));
    ask({ title: name, content: view, mustChoose: true, buttons: [...fightButtons(place, 'Fight'), { label: 'Not yet' }],
      text: `${text}\n${name} has ${skyAtk(id).toLocaleString('en-US')} ATK, your crew has ${crewAtk().toLocaleString('en-US')}. ${chanceText(Math.round(place.odds * 100))} If you lose, you drop ${Math.round(berryLost(SKY_TOLL * 100))}% of your Berry, but nobody dies and you can try again.` });
  })();
}
function endSkyFight(place, won, view, share) {
  const { name, won: words } = SKY_FOES[place.sky];
  delete game.sky.fighting;
  view.prepend(element('div', `battleResult ${won ? 'win' : 'loss'}`, won ? 'Win' : 'Loss'));
  if (!won) {
    const lost = skyToll();
    playSound('lose');
    afterDeal();
    return ask({ title: `${name} is too strong today`, content: view, buttons: [{ label: 'Continue' }], mustChoose: true,
      text: `The clouds catch your ship, and everybody is alive.${lost ? ` ${formatBerry(lost)} fell down to the sea.` : ''} ${name} never gets stronger, but your crew does.` });
  }
  const gained = train(wildlifeGain(place.crew[0].atk) * 8 * share);
  game.sky.won++;
  playSound('win');
  if (place.sky === 'murmur') playSound('skySong', .9);
  afterDeal();
  ask({ title: `You beat ${name}!`, content: view, buttons: [{ label: 'Continue' }], mustChoose: true, text: `${words}${gained ? `\nYour crew gained ${gained.toLocaleString('en-US')} ATK.` : ''}` });
}

// ---------- Die Glocke ----------
let skyRingAt = -1e9;
const RING_MS = 5200;
function ringDawnbell() {
  const s = game.sky, first = !s.rang;
  if (s.won < 3 || !first && s.bell > 0) return;
  skyRingAt = performance.now();
  playSound('dawnbell');
  if (!first) {
    if (spawnSighting(pick(BELL_FINDS))) s.bell = BELL_MS;
    else showToast('The sound fades away. Try again when there is more open sea around your ship.');
    unsaved = true;
    return showSky();
  }
  s.rang = true;
  s.bell = BELL_MS;
  const amount = addDeed('sky', 'ringing the Dawnbell of Hushaven', SKY_FAME[hereArea()] || SKY_FAME.grand);
  unsaved = true;
  afterDeal();
  showSky();
  const still = element('div');
  still.append(...(amount ? [element('p', 'deed', `Your bounty: +${plainNumber(amount)} for ringing the Dawnbell of Hushaven`)] : []));
  setTimeout(() => {
    if (!game || game.sky !== s || $('dialog').open) return;
    ask({ title: 'The Dawnbell rings!', content: still, buttons: [{ label: 'Listen' }],
      text: 'The sound rolls over the clouds and falls down to the sea like golden rain. Sailors on every ship look up. For the first time in a hundred years, the Kitefolk sing.\nNow they look at you. What will you be to them?' });
  }, calmMotion.matches ? 300 : 2600);
}
HEADLINES.sky = () => 'A bell in the sky!';

// ---------- Die Entscheidung ----------
const skyTribute = () => TRIBUTE_TILES * TERRITORY_INCOME[hereArea()];
const skyGoods = () => SKY_GOODS[hereArea()] || 1;
const SKY_CHOICES = {
  rule: {
    name: 'Rule Hushaven', done: 'You rule Hushaven', button: 'Rule', icon: 'skyRule',
    text: 'Your flag flies above the clouds, and the Kitefolk pay tribute.',
    gains: () => [`${formatBerry(TRIBUTE_TILES * TERRITORY_INCOME.grand)} per minute on the Grand Line, ${formatBerry(TRIBUTE_TILES * TERRITORY_INCOME.newWorld)} in the New World`, `Every kind of goods for your home port: ${SKY_GOODS.grand} on the Grand Line, ${SKY_GOODS.newWorld} in the New World`, 'Nobody can attack it, and it earns from the first minute in a new sea'],
    lacks: 'The Kitefolk obey you, but they will not fly for you.',
    after: 'Your flag rises over the roofs. The Kitefolk bow and bring the first baskets down to your ship.',
  },
  befriend: {
    name: 'Befriend the Kitefolk', done: 'The Kitefolk are your friends', button: 'Befriend', icon: 'skyKite',
    text: 'The island stays free, and its people fly beside your ship.',
    gains: () => [`Lose a deadly battle, and they carry your whole crew to safety. Nobody dies, no potions needed. Then they rest for ${KITES_MS / 60e3} minutes`, `Your ship sails ${Math.round(KITE_WIND * 100)}% faster in every sea, for good`],
    lacks: 'Friends pay no tribute: no Berry and no goods.',
    after: 'They tie a hundred small kites to your masts, all in your colors. Your ship feels lighter at once.',
  },
};
function askSkyChoice(id) {
  const { name, button: label, gains, lacks } = SKY_CHOICES[id], view = element('div'), list = element('ul', 'skyGains');
  list.append(...gains().map(text => element('li', '', text)));
  view.append(list, element('p', 'label', lacks), element('p', 'warning', 'This is final. You cannot change it later.'));
  ask({ title: `${name}?`, content: view, buttons: [{ label: `${label}, for good`, action: () => chooseSky(id) }, { label: 'Think about it' }] });
}
function chooseSky(id) {
  const s = game.sky;
  if (!s.rang || s.choice) return;
  s.choice = id;
  unsaved = true;
  playSound(id === 'rule' ? 'homeFound' : 'skyKites');
  afterDeal();
  showSky();
  ask({ title: SKY_CHOICES[id].done, content: skyStill(), text: SKY_CHOICES[id].after, buttons: [{ label: 'Continue' }] });
}
tune('goodsStock', stock => game.sky.choice === 'rule' ? stock + skyGoods() : stock);
tune('stepMs', ms => game.sky.choice === 'befriend' ? ms / (1 + KITE_WIND) : ms);
// Reihenfolge nach einer tödlichen Niederlage: Krankenstation, Kitefolk, Tränke, Doctor
const kitesReady = () => game.sky.choice === 'befriend' && game.sky.kites <= 0;
tune('rescue', by => by !== 'sickbay' && kitesReady() ? 'kites' : by);
tune('lossWarning', (text, place) => isDeadly(place) && rescueBy() === 'kites' ? ` Lose and they take ${berryAtRisk()}, but the Kitefolk carry everybody to safety. After that, they rest for ${KITES_MS / 60e3} minutes.` : text);
on('lose', ({ rescue, view }) => {
  if (rescue !== 'kites') return;
  game.sky.kites = KITES_MS;
  playSound('skyKites', 1);
  view.append(element('p', '', `A hundred kites drop out of the clouds. The Kitefolk carry everybody to safety. They need ${KITES_MS / 60e3} minutes of rest now.`));
  afterDeal();
});
const waitText = ms => `${Math.max(1, Math.ceil(ms / 60e3))} min`;

// ---------- Fenster ----------
const SKY_W = 344, SKY_H = 176;
const skyPanel = element('section', 'box panel'), skyContent = element('div'), skyPicture = makeCanvas(SKY_W * 2, SKY_H * 2);
skyPanel.id = 'skyPanel';
skyPanel.hidden = true;
skyPicture.className = 'townPicture';
skyPicture.setAttribute('role', 'img');
skyPicture.setAttribute('aria-label', 'Hushaven, an island in a sea of clouds, with a golden bell');
{
  const close = button('X', true, () => hideSky());
  close.className = 'close';
  close.setAttribute('aria-label', 'Close');
  skyPanel.append(close, skyContent);
  $('crewPanel').after(skyPanel);
}
let skyShown = '', skyPaintedAt = 0, skyBerry = null, skyChance = ['', 0];
function hideSky() { skyPanel.hidden = true; }
function openSky() {
  if (!game.sky.open) return;
  hideCrew(); hidePlace(); hideDivisions(); hideHome(); hideDream();
  skyPanel.hidden = false;
  showSky();
  skyPanel.scrollTop = 0;
}
const skyState = () => JSON.stringify([game.sky.won, game.sky.rang, game.sky.choice, game.sky.bell && waitText(game.sky.bell), game.sky.kites && waitText(game.sky.kites), crewAtk(), hereArea()]);
function refreshSky() {
  updateSkyButton();
  if (!skyPanel.hidden && skyState() !== skyShown) showSky();
}
function showSky() { if (!skyPanel.hidden) keepFocus(skyPanel, drawSkyPanel); }
const skyBerryText = () => `The Sea Above · You have ${formatBerry(game.berry)}`;
// Die Chance wird nur neu ausprobiert, wenn sich an der Crew etwas ändert
function skyChanceNow() {
  const id = SKY_ORDER[game.sky.won], state = [id, crewAtk(), ownSpecials(), fighters().length, game.sky.atk].join();
  if (skyChance[0] !== state) skyChance = [state, skyPlace(id).odds];
  return skyChance[1];
}
function drawSkyPanel() {
  const s = game.sky, deal = element('div', 'deal');
  skyBerry = element('p', 'label', skyBerryText());
  const parts = [skyBerry, element('h2', '', 'Hushaven'), skyPicture];
  if (s.won < 3) parts.push(element('p', '', 'The Kitefolk hide behind their shutters. Three guards stand between you and the golden bell.'), skySteps(), ...skyNextFight());
  else if (!s.rang) {
    deal.append(button('Ring the Dawnbell', true, ringDawnbell));
    parts.push(element('p', '', 'Nobody stands in your way anymore. The rope of the Dawnbell is warm from the sun. The whole village holds its breath.'), deal);
  } else {
    parts.push(...(s.choice ? skyLife() : skyOffer()));
    deal.append(button(s.bell > 0 ? `Ring the Dawnbell (in ${waitText(s.bell)})` : 'Ring the Dawnbell', s.bell <= 0, ringDawnbell), element('span', 'label', `Every ${BELL_MS / 60e3} minutes. Its sound makes something drift towards your ship.`));
    parts.push(deal);
  }
  skyContent.replaceChildren(...parts);
  skyShown = skyState();
  paintSkyWindow(performance.now());
  updateSkyButton();
}
function skySteps() {
  const row = element('div', 'dreamStages skySteps');
  row.append(...SKY_ORDER.map((id, n) => {
    const done = n < game.sky.won, now = n === game.sky.won, card = element('div', `building ${done ? 'done' : now ? '' : 'empty'}`), { name, title } = SKY_FOES[id];
    card.append(skyFace(id, done || now), element('b', '', done || now ? name : '???'), element('p', done ? 'levels' : 'label', done ? 'Beaten' : title));
    return card;
  }));
  return row;
}
function skyNextFight() {
  const id = SKY_ORDER[game.sky.won], { name, trait, rule } = SKY_FOES[id], percent = Math.round(skyChanceNow() * 100), box = element('div', 'chamberInfo'), deal = element('div', 'deal');
  box.append(element('b', '', `Next: ${name}`), element('p', '', `${skyAtk(id).toLocaleString('en-US')} ATK. Your crew has ${crewAtk().toLocaleString('en-US')}. ${chanceText(percent)}`), element('p', '', `${trait}: ${rule}`),
    element('p', 'label', 'The three took one look at your crew when you first came up. Their ATK stays the same from now on, so you can always come back stronger.'));
  deal.append(button(`Face ${name}`, true, askSkyFight));
  box.append(deal);
  return [box];
}
function skyOffer() {
  const grid = element('div', 'buildings');
  grid.append(...Object.entries(SKY_CHOICES).map(([id, { name, text, gains, lacks, icon: look, button: label }]) => {
    const card = element('div', 'building'), head = element('div', 'personHead'), list = element('ul', 'skyGains'), deal = element('div', 'deal');
    head.append(icon(look), element('b', 'personName', name));
    list.append(...gains().map(gain => element('li', '', gain)));
    deal.append(button(label, true, () => askSkyChoice(id)));
    card.append(head, element('p', '', text), list, element('p', 'label', lacks), deal);
    return card;
  }));
  return [element('p', '', 'The Kitefolk wait for your word. You choose once, and it stays that way in every sea.'), grid];
}
function skyLife() {
  const s = game.sky, { done, text, icon: look } = SKY_CHOICES[s.choice], box = element('div', 'chamberInfo'), head = element('div', 'personHead');
  head.append(icon(look), element('b', 'personName', done));
  const lines = s.choice === 'rule' ? [`Tribute here: ${formatBerry(skyTribute())} per minute`, `Goods for your home port here: ${skyGoods()} of every kind`]
    : [s.kites > 0 ? `The Kitefolk rest. They can save you again in ${waitText(s.kites)}.` : 'The Kitefolk watch over you: they save everybody in your next deadly defeat.', `Your ship sails ${Math.round(KITE_WIND * 100)}% faster.`];
  box.append(head, element('p', 'label', text), ...lines.map((line, n) => element('p', n || s.kites > 0 ? '' : 'win', line)));
  return [box];
}

const skyButton = button('Sky', true, () => { if (skyPanel.hidden) openSky(); else hideSky(); skyButton.blur(); });
skyButton.id = 'toSky';
skyButton.title = 'Hushaven, the island above the clouds';
dreamButton.after(skyButton);
function updateSkyButton() {
  const { open, won, rang, choice } = game.sky, waits = won === 3 && !(rang && choice);
  skyButton.hidden = !open;
  if (skyButton.textContent !== (waits ? 'Sky!' : 'Sky')) skyButton.textContent = waits ? 'Sky!' : 'Sky';
}
on('hud', refreshSky);
on('deal', refreshSky);
on('tick', () => { if (!skyPanel.hidden && skyBerry && skyBerry.textContent !== skyBerryText()) skyBerry.textContent = skyBerryText(); });
on('start', () => { hideSky(); skyRingAt = -1e9; skyChance = ['', 0]; updateSkyButton(); });
for (const event of ['close', 'step', 'crewWindow', 'place']) on(event, hideSky);
on('drawMini', (_, now) => {
  if (skyPanel.hidden) return;
  if (!homePanel.hidden || !divisionPanel.hidden || !dreamPanel.hidden) return hideSky();      // es ist immer nur ein Fenster offen
  if (now - skyPaintedAt > (calmMotion.matches ? 2000 : 70)) paintSkyWindow(now);
});
function paintSkyWindow(now) {
  skyPaintedAt = now;
  paintHushaven(skyPicture.getContext('2d'), now, skyAbove());
}
function skyStill() {
  const c = makeCanvas(SKY_W * 2, SKY_H * 2);
  c.className = 'townPicture';
  c.setAttribute('aria-hidden', 'true');
  paintHushaven(c.getContext('2d'), performance.now(), skyAbove());
  return c;
}

// ---------- Musik und Klänge ----------
let skySince = 0;
tune('mood', mood => {
  if (mood === 'menu' || skyPanel.hidden) { skySince = 0; return mood; }
  skySince ||= performance.now();
  return performance.now() - skySince > 1200 ? 'sky' : mood;
});
Object.assign(SOUNDS, {
  upfall(t) {                          // Rauschen, das nach oben steigt
    noise(t, { freq: 240, to: 1100, length: 1.5, volume: .06, attack: .6, type: 'bandpass' });
    [55, 62, 67, 74].forEach((note, n) => heldTone(soundBus, t + .2 + n * .22, { note: note + musicShift(), length: .45, volume: .016, type: 'flute', attack: .12, release: .4 }));
  },
  dawnbell(t) {                        // ein tiefer Schlag, der lange nachklingt, darüber zwei Antworten aus der Ferne
    const shift = musicShift();
    thump(t, .05);
    [[0, 48, 4.2, .05], [0, 60, 3.4, .034], [.02, 67, 2.8, .016], [1.5, 60, 2.6, .018], [2.9, 60, 2.2, .009]].forEach(([at, note, length, volume]) => bellTone(t + at, note + shift, length, volume));
    [72, 76, 79, 84].forEach((note, n) => bellTone(t + .7 + n * .16, note + shift, 1.4, .007));
  },
  skySong(t) {                         // Murmur singt, und die Wolken antworten
    const shift = musicShift();
    [[0, 55, .6, 220, .03], [.7, 59, .7, -150, .026], [1.7, 67, .6, 180, .01]].forEach(([at, note, length, slide, volume]) => heldTone(soundBus, t + at, { note: note + shift, length, volume, type: 'sine', attack: .2, release: .5, slide, vibrato: 4 }));
  },
  skyKites(t) {                        // Tuch im Wind, dann ein heller Akkord
    const shift = musicShift();
    [0, .1, .2, .32].forEach((at, n) => noise(t + at, { freq: 500 + n * 120, length: .1, volume: .04, attack: .03, type: 'bandpass' }));
    [67, 71, 74, 79].forEach((note, n) => pluckString(soundBus, t + .3 + n * .08, note + shift, .9, .05));
  },
});
Object.assign(ICONS, {
  sky_fleece: drawnIcon('....wwww....', '..wwwwwwww..', '.wwwlwwlwww.', '.wllwwwwllw.', 'gGwwnnnnwwGg', 'g.GnnffnnG.g', 'gGnnyffynnGg', '.g.nffffn.g.', '....nffn....', '....nkkn....', '.....nn.....', '............'),
  sky_murmur: drawnIcon('............', '..c..c......', '...cc.....C.', '...c.....CC.', '..CCCCC.CCC.', '.CCCCCCCCC..', 'CCkCCCCCCC..', 'CCCCCCCCC...', 'wwwwwCCC....', '.wlwlwC.....', '..wwww......', '............'),
  sky_ottoline: drawnIcon('............', '..wwwww.....', '.......w....', 'wwwwwwww....', '............', 'wwwwwwwwww..', '..........w.', '.wwwwwww..w.', '........w.w.', '...wwwwww.w.', '.........w..', '............'),
  skyRule: drawnIcon('.gg.........', '.grrrrr.....', '.grrrrrrrr..', '.grrwwrrrr..', '.grrwwrrr...', '.grrrrrrrr..', '.g...rrrrr..', '.g..........', '.g..........', 'wgww..www...', 'wwwwwwwwwww.', '.llllwwllll.'),
  skyKite: drawnIcon('.....r......', '....rry.....', '...rrryy....', '..rrrryyy...', '...oooCC....', '....ooC.....', '.....C......', '.....l......', '......l.r...', '.....l......', '..r.l.......', '...l........'),
});

// ---------- Bilder: Wolken ----------
// Haufen aus runden Ballen, von hinten nach vorne gemalt und rundum fortsetzbar. rows = [[Höhe, Anzahl, kleinster und größter Radius], ...], tones von hell nach dunkel
function cloudSheet(seed, w, h, rows, tones) {
  const random = seeded(seed), c = makeCanvas(w, h), g = c.getContext('2d'), image = g.createImageData(w, h), data = new Uint32Array(image.data.buffer), shades = tones.map(ink), last = shades.length - 1;
  const puffs = rows.flatMap(([y, count, from, to]) => Array.from({ length: count }, (_, n) => { const r = from + (to - from) * random(); return { x: (n + random() * .8) * w / count, y: y + random() * from * .7, r, squash: .7 + random() * .2 }; })).sort((a, b) => a.y - b.y);
  // Unter der obersten Reihe ist alles Wolke, sonst blieben Lücken
  const floor = Math.round(Math.max(...rows.slice(0, 2).map(([y]) => y)) + 6);
  for (let y = floor; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = shades[Math.max(1, Math.min(last, Math.round(last * .6 + dither(x, y))))];
  for (const { x, y, r, squash } of puffs) for (let dy = -Math.ceil(r * squash); y + dy < h && dy <= r; dy++) {
    const py = Math.round(y + dy), v = dy > 0 ? dy / r : dy / (r * squash);
    if (py < 0 || Math.abs(v) > 1) continue;
    const half = Math.round(r * Math.sqrt(1 - v * v));
    for (let dx = -half; dx <= half; dx++) {
      const px = ((Math.round(x) + dx) % w + w) % w, light = -v * .95 - dx / r * .4;
      data[py * w + px] = shades[Math.max(0, Math.min(last, Math.round((1 - light) / 2 * last + dither(px, py) * .8)))];
    }
  }
  g.putImageData(image, 0, 0);
  return c;
}
const skyCloudTones = (mood, far = 0) => {
  const [light, mid, dark] = MOODS[mood].clouds, air = MOODS[mood].sky.at(-1);
  return [light, mixColor(light, mid, .5), mid, mixColor(mid, dark, .5), dark].map(c => mixColor(c, air, far));
};
const SKY_LINE = 84;                 // hier beginnt das Wolkenmeer
const skyBacks = {};
// Alles, was sich je Tageszeit nicht ändert: Himmel, vier Schichten Wolken, die eingefärbte Insel
function skyBack(mood) {
  return skyBacks[mood] ||= (() => {
    const look = MOODS[mood], steps = [], random = seeded(77);
    for (let n = 0; n < look.sky.length - 1; n++) for (let s = 0; s < 4; s++) steps.push(ink(mixColor(look.sky[n], look.sky[n + 1], s / 4)));
    steps.push(ink(look.sky.at(-1)));
    const sunX = 52, sunY = mood === 'dawn' || mood === 'dusk' ? 72 : 26, [, , sunR, sunColor] = look.sun, back = pixelArt(SKY_W, SKY_LINE + 14, (x, y) => {
      const d = Math.hypot(x - sunX, y - sunY);
      if (d < sunR) return look.stars && Math.hypot(x - sunX - 4, y - sunY + 2) < sunR - 1.5 ? ink(mixColor(sunColor, look.sky[1], .12)) : ink(sunColor);
      return steps[Math.max(0, Math.min(steps.length - 1, Math.round(y / SKY_LINE * (steps.length - 1) + Math.max(0, 1 - d / (sunR * 7)) * 3 + dither(x, y) * .9)))];
    }), g = back.getContext('2d');
    if (look.stars) for (let n = 0; n < 150; n++) { g.fillStyle = `rgba(255, 255, 255, ${(.25 + random() * .7).toFixed(2)})`; g.fillRect(Math.floor(random() * SKY_W), Math.floor(random() ** 1.3 * SKY_LINE), random() < .1 ? 2 : 1, 1); }
    const isle = copyCanvas(hushavenArt(), ''), i = isle.getContext('2d');
    if (TOWN_TINTS[mood]) { i.globalCompositeOperation = 'source-atop'; i.fillStyle = TOWN_TINTS[mood]; i.fillRect(0, 0, SKY_W, SKY_H); }
    return { back, isle, night: !!look.stars, lamp: TOWN_LAMPS[mood] || 0, sunX,
      foam: sprite(p => { const { ell } = lordTools(p), tones = skyCloudTones(mood, .12); for (const [n, px, r] of [[0, 9, 5], [1, 21, 7], [2, 36, 6], [3, 51, 8], [4, 66, 7], [5, 79, 5]]) for (const [c, up, less] of [[tones[3], 0, 0], [tones[2], -1, 1], [tones[0], -2, 3]]) ell(c, px - less / 2, 13 + n % 2 * 2 + up, r + 4 - less, r - less); }, 90, 24),
      far: cloudSheet(5, 512, 60, [[17, 26, 4, 14], [24, 40, 4, 10], [31, 44, 4, 10], [39, 44, 5, 10], [47, 44, 5, 10], [55, 44, 5, 10]], skyCloudTones(mood, .55)),
      mid: cloudSheet(9, 512, 70, [[17, 20, 5, 16], [25, 32, 5, 12], [34, 36, 5, 13], [43, 36, 6, 13], [52, 36, 6, 13], [61, 36, 6, 13]], skyCloudTones(mood, .28)),
      near: cloudSheet(14, 512, 74, [[19, 17, 6, 18], [28, 28, 6, 14], [38, 30, 6, 16], [48, 30, 7, 16], [58, 30, 7, 16], [68, 30, 8, 16]], skyCloudTones(mood, .08)),
      front: cloudSheet(23, 512, 44, [[20, 14, 7, 19], [30, 26, 7, 15], [40, 26, 8, 17]], skyCloudTones(mood)) };
  })();
}

// ---------- Bilder: die Insel ----------
// Drei Terrassen aus hellem Stein: [links, rechts, hintere Kante, vordere Kante, Fuß]. Oben steht der Glockenturm.
const SKY_TIERS = [[104, 326, 104, 122, 152], [136, 296, 84, 98, 113], [180, 252, 66, 76, 91]];
const SKY_BELL = [216, 37];          // hier hängt die Glocke
const SKY_HUTS = [[124, 113, 0], [148, 119, 1], [176, 121, 2], [262, 120, 3], [288, 117, 0], [308, 112, 2], [150, 92, 2], [168, 96, 0], [258, 96, 1], [280, 92, 3], [190, 74, 3], [243, 74, 0]];
const SKY_ROOFS = [['#e8604a', '#b83a34', '#ff9a7a'], ['#3f8fc8', '#28608f', '#7cc0ea'], ['#e8b83e', '#a8761e', '#ffe28a'], ['#8a5fc0', '#5d3a8c', '#b894e4']];
let hushaven = null;
const hushavenArt = () => hushaven ||= sprite(p => {
  const noise = makeNoise(seeded(31), 48, 32), random = seeded(8), { ell, line } = lordTools(p);
  const grass = ['#a6d87c', '#86c266', '#68a856', '#4f8c4a'], stone = ['#f6efe0', '#e2d5be', '#c8b69c', '#a8947e', '#857262'];
  for (const [left, right, back, front, foot] of SKY_TIERS) {
    const mid = (left + right) / 2, half = (right - left) / 2, level = (back + front) / 2, deep = (front - back) / 2;
    for (let x = left; x <= right; x++) {
      const u = (x - mid) / half, k = Math.sqrt(Math.max(0, 1 - u * u)), top = Math.round(level - deep * k), edge = Math.round(level + deep * k), end = Math.round(edge + (foot - front) * (.45 + .55 * k) + (noise(x / 7, back / 8) - .5) * 9);
      for (let y = edge; y <= end; y++) {       // Felswand: Licht von links, waagerechte Schichten
        const n = 1.3 + u * 1.5 + (noise(x / 5, y / 9) - .5) * 2.4 + (y - edge) / 16 + ((y + Math.round(noise(x / 14, 3) * 5)) % 7 ? 0 : 1) + dither(x, y) * .7;
        p(stone[Math.max(0, Math.min(4, Math.round(n)))], x, y);
      }
      for (let y = top; y <= edge; y++) p(grass[Math.max(0, Math.min(3, Math.round(.7 + u * .8 + (noise(x / 6, y / 4) - .5) * 3 + dither(x, y) * .8)))], x, y);
      p('#d8f0a0', x, edge); p('#3f7440', x, edge + 1);
      if (noise(x / 3, 11) > .58) p('#4f8c4a', x, edge + 2, 1, 1 + Math.round(noise(x / 2, 5) * 5));      // Ranken über der Kante
    }
  }
  // Treppen von Terrasse zu Terrasse
  for (const [x, from, to] of [[214, 76, 98], [208, 97, 122]]) for (let y = from; y < to; y++) { const w = 9 + Math.round((y - from) / 7); p(y % 3 ? '#efe4cc' : '#a8947e', x - (w >> 1), y, w); p('#857262', x - (w >> 1) - 1, y); p('#857262', x + Math.ceil(w / 2), y); }
  // Wollbäume: Stämme mit Kronen aus rosa Wolle
  for (const [x, y, s] of [[114, 116, 1], [136, 118, 0], [236, 122, 1], [250, 119, 0], [318, 114, 0], [143, 96, 0], [184, 97, 1], [292, 93, 0], [237, 97, 0], [184, 73, 0], [250, 72, 0]]) {
    line('#8a6248', x, y - 7 - s * 2, x, y, 2, 1);
    for (const [c, dx, dy, r] of [['#b8748e', 0, 0, 6], ['#e6a0b4', -1, -1, 5], ['#f8c8d2', -1, -2, 3.4], ['#fff0f0', -2, -3, 1.6]]) ell(c, x + dx, y - 11 - s * 2 + dy, r + s, (r + s) * .8);
  }
  // Runde Hütten mit bunten Dächern
  for (const [x, y, tone] of SKY_HUTS) {
    const [roof, dark, light] = SKY_ROOFS[tone];
    p('#5c4a40', x - 7, y - 9, 14, 10); p('#fff8ea', x - 6, y - 9, 12, 9); p('#dcccb2', x + 2, y - 9, 4, 9);
    p('#6a4630', x - 2, y - 6, 4, 6); p('#8a5f40', x - 1, y - 5, 2, 5);
    for (const [px, w] of [[x - 5, 2], [x + 3, 2]]) p('#4a6a8a', px, y - 6, w, 3);
    for (let r = 0; r < 8; r++) { const w = Math.round(9 * Math.sqrt(1 - (r / 8) ** 2)); p('#4a2a2a', x - w - 1, y - 9 - r, w * 2 + 2); p(dark, x - w, y - 9 - r, w * 2); p(roof, x - w, y - 9 - r, Math.round(w * 1.4)); p(light, x - w + 1, y - 9 - r, Math.round(w * .45)); }
    p('#4a2a2a', x - 1, y - 21, 2, 4); p('#ffe28a', x - 1, y - 22, 2, 2);
  }
  // Steg für das Schiff, unten links
  p('#5d3a1e', 88, 121, 36, 5); p('#a8733c', 88, 121, 36, 2); for (let x = 90; x < 122; x += 6) { p('#7b4a24', x, 121, 1, 4); p('#5d3a1e', x + 2, 126, 2, 9); }
  p('#5d3a1e', 89, 114, 3, 8); p('#a8733c', 89, 114, 1, 8);
  // Der Glockenturm: vier Pfeiler, ein Bogen, eine vergoldete Kuppel. Die Glocke malt paintHushaven, weil sie schwingt.
  const [bx] = SKY_BELL;
  p('#6a5a4c', bx - 21, 65, 42, 9); p('#f6efe0', bx - 20, 65, 40, 3); p('#c8b69c', bx - 20, 68, 40, 5); for (let x = bx - 18; x < bx + 18; x += 7) p('#a8947e', x, 69, 1, 4);
  for (const x of [bx - 17, bx + 11]) { p('#6a5a4c', x - 1, 24, 8, 42); p('#fffaf0', x, 24, 3, 41); p('#e2d5be', x + 3, 24, 2, 41); p('#b8a58c', x + 5, 24, 1, 41); p('#e8b83e', x - 1, 31, 8, 2); p('#e8b83e', x - 1, 61, 8, 2); }
  for (let x = -16; x <= 16; x++) { const y = 23 + Math.round((x / 16) ** 2 * 7); p('#6a5a4c', bx + x, 18, 1, y - 17); p('#efe4cc', bx + x, 19, 1, y - 19); }
  p('#6a5a4c', bx - 23, 15, 46, 5); p('#fffaf0', bx - 22, 16, 44, 2); p('#c8b69c', bx - 22, 18, 44);
  for (let r = 0; r < 13; r++) { const w = Math.round(17 * Math.sqrt(1 - (r / 13) ** 2)); p('#6a4a14', bx - w - 1, 14 - r, w * 2 + 2); p('#b8801e', bx - w, 14 - r, w * 2); p('#e8b83e', bx - w, 14 - r, Math.round(w * 1.5)); p('#ffe89a', bx - w + 2, 14 - r, Math.round(w * .5)); }
}, SKY_W, SKY_H);
const skyBell = sprite(p => {        // 22 x 24, hängt an der Mitte der oberen Kante
  p('#5a3a0c', 9, 0, 4, 4); p('#e8b83e', 10, 1, 2, 3);
  for (let y = 3; y < 20; y++) { const w = Math.round(y < 7 ? 3 + (y - 3) * .9 : y < 15 ? 6.6 + (y - 7) * .12 : 7.6 + (y - 15) * .75); p('#5a3a0c', 10 - w, y, w * 2 + 2); p('#b8801e', 11 - w, y, w * 2); p('#e8b83e', 11 - w, y, Math.round(w * 1.55)); p('#ffe89a', 12 - w + (y < 7 ? 0 : 1), y, Math.max(1, Math.round(w * .5))); p('#fffbe0', 13 - w, y, 1); }
  p('#8a5a14', 4, 14, 14); p('#5a3a0c', 1, 20, 20); p('#5a3a0c', 9, 21, 4, 3); p('#ffe89a', 10, 21, 1, 2);
}, 22, 24);
const woolback = [0, 1].map(step => sprite(p => {      // Schafe aus Wolle, 13 x 9
  p('#7a6a78', 3, 7, 1, 2); p('#7a6a78', 5 + step, 7, 1, 2); p('#7a6a78', 9, 7, 1, 2); p('#9aa8c0', 1, 2, 10, 6); p('#ffffff', 1, 1, 9, 5); p('#ffffff', 3, 0, 5); p('#dbe6f2', 2, 5, 8, 2); p('#4a3a4a', 10, 2 + step, 3, 3); p('#ffffff', 11, 3 + step);
}, 13, 10));
const kiteArt = ([main, dark, light]) => sprite(p => {       // Drachen mit einem Menschen darunter, 15 x 22
  for (let n = 0; n < 8; n++) { p(main, 7 - n, n, n); p(dark, 7, n, n + 1); p(light, 7 - n, n, 1); }
  for (let n = 0; n < 4; n++) { p(main, 3 + n, 8 + n, 4 - n); p(dark, 7, 8 + n, 4 - n); }
  p('#3a2a30', 7, 0, 1, 12); p('rgba(60, 40, 50, .7)', 4, 11, 1, 3); p('rgba(60, 40, 50, .7)', 10, 11, 1, 3);
  p('#f6cfa8', 5, 13, 1, 2); p('#f6cfa8', 9, 13, 1, 2); p('#6a3a28', 6, 12, 3, 2); p('#f6cfa8', 6, 14, 3, 2); p('#fff8ea', 6, 16, 3, 3); p(main, 6, 17, 3, 1); p('#4a5a80', 6, 19, 1, 2); p('#4a5a80', 8, 19, 1, 3);
}, 15, 22);
const skyKites = SKY_ROOFS.map(kiteArt);

// Das ganze Bild in doppelter Größe
function paintHushaven(g, now, mood) {
  const { back, isle, foam, far, mid, near, front, night, lamp, sunX } = skyBack(mood), s = game.sky, still = calmMotion.matches, time = still ? 4000 : now;
  const ring = (performance.now() - skyRingAt) / RING_MS, ringing = ring >= 0 && ring < 1, [bx, by] = SKY_BELL;
  const layer = (art, y, speed, bob = 0) => { const shift = wrapAt(time * speed, 512); for (let x = -Math.round(shift); x < SKY_W; x += 512) g.drawImage(art, x, y + Math.round(Math.sin(time / 1900 + y) * bob)); };
  const glow = (kind, x, y, r, power) => { g.globalCompositeOperation = 'lighter'; g.globalAlpha = power; g.drawImage(GLOWS[kind], x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; };
  g.setTransform(2, 0, 0, 2, 0, 0);
  g.imageSmoothingEnabled = false;
  g.globalAlpha = 1;
  g.drawImage(back, 0, 0);
  if (night) {                         // Nordlicht über dem Turm, ein paar Sterne funkeln
    for (let x = 90; x < SKY_W; x += 2) { const u = Math.sin(x / 26 + time / 3800) + Math.sin(x / 11 - time / 5200) * .5, y = Math.round(22 + u * 7), long = Math.round(14 + Math.sin(x / 17 + time / 2600) * 7); g.fillStyle = x % 6 ? 'rgba(96, 240, 190, .13)' : 'rgba(170, 130, 255, .2)'; g.fillRect(x, y - long, 2, long); g.fillStyle = 'rgba(150, 255, 215, .22)'; g.fillRect(x, y, 2, 2); }
    for (let n = 0; n < 9; n++) if ((Math.floor(time / 420) + n * 3) % 7 === 0) { const x = 16 + n * 71 % 320, y = 8 + n * 29 % 48; g.fillStyle = '#ffffff'; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); }
  }
  layer(far, SKY_LINE - 22, .0016);
  g.fillStyle = MOODS[mood].sun[3];          // Lichtstraße auf den Wolken
  for (let y = 0; y < 60; y += 3) { const beat = Math.floor(time / 340 + y), w = 3 + luckAt(y, beat, 5) * (6 + y * .5); g.globalAlpha = .3 * luckAt(y, beat, 9); g.fillRect(Math.round(sunX - w / 2 + (luckAt(y, beat, 3) - .5) * y * .5), SKY_LINE + 4 + y, Math.round(w), 1); }
  g.globalAlpha = 1;
  layer(mid, SKY_LINE + 2, .0034, 1);
  // Fliegende Fische in der Ferne
  for (let n = 0; n < 3; n++) {
    const u = wrapAt(time / 5200 + n * .37, 1), leap = Math.sin(u * Math.PI * 3), x = Math.round(20 + n * 14 + u * 70);
    if (leap < .1) continue;
    g.fillStyle = night ? '#8fb8e8' : '#4a86b8'; g.fillRect(x, Math.round(114 - leap * 11), 5, 2); g.fillRect(x + 1, Math.round(113 - leap * 11), 2, 1); g.fillRect(x - 2, Math.round(113 - leap * 11), 2, 3);
  }
  // Murmur zieht seine Bahn, sobald er ein Freund ist
  if (s.won > 1) {
    const u = wrapAt(time / 46000, 1), x = Math.round(-70 + u * (SKY_W + 90)), up = Math.sin(time / 2300) * 5, art = skyFoeArt('murmur');
    g.save(); g.beginPath(); g.rect(0, 0, SKY_W, 114); g.clip(); g.drawImage(art, 0, 0, art.width, art.height, x, Math.round(82 - up), Math.round(art.width * .5), Math.round(art.height * .5)); g.restore();
    g.drawImage(foam, x - 8, 102);
    if (Math.sin(time / 2300) > .5) { g.fillStyle = 'rgba(255, 255, 255, .8)'; for (let n = 0; n < 8; n++) g.fillRect(x + 44 + Math.round(Math.sin(n * 2 + time / 200) * (1 + n * .5)), Math.round(80 - up - n * 2), 2, 2); }
  }
  layer(near, SKY_LINE + 24, .006, 1.5);
  // Das eigene Schiff am Steg, tief in den Wolken
  const base = shipArts.player[game.shipLevel].side, ship = base.pose ? base.pose(0, Math.floor(now / 520) % 2) : base, shipX = 90 - ship.width, shipY = Math.round(136 - ship.height + Math.sin(time / 800) * 1.5);
  if (night) g.filter = 'brightness(.6)';
  g.drawImage(ship, shipX, shipY);
  g.filter = 'none';
  if (lamp) glow('warm', shipX + 12, shipY + ship.height - 16, 18, lamp * .5);
  g.fillStyle = '#c8a878';             // das lange Seil
  for (let n = 0; n <= 20; n++) g.fillRect(Math.round(shipX + ship.width - 12 + n * (90 - shipX - ship.width + 12) / 20), Math.round(shipY + ship.height - 14 + (116 - shipY - ship.height + 14) * n / 20 + Math.sin(n / 20 * Math.PI) * 5), 1, 1);
  layer(near, SKY_LINE + 32, .008, 1.5);       // der Kiel steckt in den Wolken
  g.drawImage(isle, 0, 0);
  // Wolkenfall: weiße Schleier rinnen über die Kanten
  g.fillStyle = night ? '#8fa8d8' : '#ffffff';
  for (const [x, y, w, long] of [[160, 97, 6, 14], [272, 97, 5, 14], [196, 122, 7, 24], [300, 119, 6, 20]]) for (let r = 0; r < long; r++) for (let c = 0; c < w; c++) if ((c * 5 + r + Math.floor(-time / 90) + 4000000) % 7 < 5 - r / long * 2) { g.globalAlpha = .85 - r / long * .4; g.fillRect(x + c, y + r, 1, 1); }
  g.globalAlpha = 1;
  // Licht in den Fenstern und Laternen an der Treppe
  if (lamp) {
    g.fillStyle = '#ffd98a';
    for (const [x, y] of SKY_HUTS) { g.fillRect(x - 5, y - 6, 2, 3); g.fillRect(x + 3, y - 6, 2, 3); }
    for (const [x, y] of SKY_HUTS) glow('warm', x, y - 4, 13, lamp * .4);
    for (const [x, y] of [[203, 98], [225, 98], [196, 121], [221, 121], [91, 112]]) { g.fillStyle = '#fff0b8'; g.fillRect(x, y - 5, 2, 3); glow('warm', x + 1, y - 4, 11, lamp * .6); }
  }
  // Die Glocke schwingt beim Läuten immer schwächer aus
  const swing = ringing && !still ? Math.sin(ring * 34) * .5 * (1 - ring) : Math.sin(time / 2600) * .03;
  glow('warm', bx, by + 12, 30 + (ringing ? 20 * (1 - ring) : 0), s.rang ? .5 : .3);
  g.save(); g.translate(bx, by - 8); g.rotate(swing); g.drawImage(skyBell, -11, 0); g.restore();
  if (Math.floor(time / 260) % 13 < 2) { g.fillStyle = '#ffffff'; g.fillRect(bx - 6, by, 5, 1); g.fillRect(bx - 4, by - 2, 1, 5); }
  // Schafe aus Wolle, und Old Fleece, sobald er den Weg freigibt
  for (const [n, [x, y]] of [[166, 110], [232, 113], [274, 109], [196, 93], [264, 86]].entries()) { const walk = Math.round(Math.sin(time / 4200 + n * 2) * 7); g.save(); if (Math.cos(time / 4200 + n * 2) < 0) { g.translate(x + walk + 13, y); g.scale(-1, 1); } else g.translate(x + walk, y); g.drawImage(woolback[Math.floor(time / 360 + n) % 2], 0, 0); g.restore(); }
  if (s.won > 0) { const art = skyFoeArt('fleece'); g.drawImage(art, 0, 0, art.width, art.height, 280, 92, Math.round(art.width * .27), Math.round(art.height * .27)); }
  // Die Kitefolk: vor den Kämpfen nur zwei weit oben, danach das ganze Dorf
  const crowd = !s.won ? 2 : s.rang ? 8 : 2 + s.won;
  for (let n = 0; n < crowd; n++) {
    const a = time / (5200 + n * 830) + n * 2.3, wide = 26 + n * 17 % 60, x = Math.round(bx + Math.cos(a) * wide * 1.6 - 7 + (n % 3 - 1) * 24), y = Math.round(36 + Math.sin(a * 1.3) * 12 + n * 13 % 30);
    if (Math.abs(x + 7 - bx) < 26 && y < 66) continue;      // hinter dem Turm vorbei, die Glocke bleibt frei
    g.fillStyle = 'rgba(255, 255, 255, .28)';
    for (let k = 1; k < 9; k++) g.fillRect(Math.round(x + 7 + (bx + (n % 2 ? 26 : -26) - x - 7) * k / 9), Math.round(y + 21 + (76 - y - 21) * k / 9 + Math.sin(k / 9 * Math.PI) * 6), 1, 1);
    g.drawImage(skyKites[n % 4], x, y);
  }
  if (s.won > 2) { const x = bx + 27, y = 71; g.fillStyle = '#2f4a6a'; g.fillRect(x, y - 8, 4, 8); g.fillStyle = '#f6cfa8'; g.fillRect(x + 1, y - 11, 3, 3); g.fillStyle = '#e8ecf2'; g.fillRect(x, y - 13, 4, 2); g.fillRect(x - 1, y - 12, 1, 5); g.fillStyle = '#d8322a'; g.fillRect(x - 4 - Math.floor(time / 300) % 2, y - 8, 4, 1); }      // Ottoline neben ihrem Turm
  if (s.choice === 'rule') for (const [x, y] of [[178, 42], [98, 94], [292, 74]]) g.drawImage(FLAGS.own[Math.floor(now / 180 + x) % 4], x, y);
  if (s.choice === 'befriend') {       // eine Schnur aus kleinen Drachen vom Turm bis zum Schiff
    for (let n = 1; n < 15; n++) { const u = n / 15, x = Math.round(bx - 18 + (shipX + ship.width / 2 - bx + 18) * u), y = Math.round(26 + (shipY + 8 - 26) * u + Math.sin(u * Math.PI) * 22 + Math.sin(time / 420 + n) * 1.5); g.fillStyle = 'rgba(255, 255, 255, .5)'; g.fillRect(x - 6, y, 12, 1); g.fillStyle = SKY_ROOFS[n % 4][0]; g.fillRect(x - 1, y, 4, 2); g.fillRect(x, y + 2, 2, 2); g.fillRect(x, y - 1, 2, 1); }
  }
  layer(front, SKY_H - 40, .011, 1.5);
  // Klang als goldene Ringe, die über die Wolken laufen, dazu Goldstaub
  if (ringing) {
    for (let n = 0; n < 5; n++) { const u = ring * 1.7 - n * .16; if (u <= 0 || u >= 1) continue; g.globalAlpha = (1 - u) * .8; pixelRing(g, n % 2 ? '#fff4c0' : '#ffd766', bx, by + 6, 14 + u * 230, 2, .5); }
    g.globalAlpha = 1;
    if (!still) for (let n = 0; n < 70; n++) { const u = ring * 1.5 - luckAt(n, 1, 8) * .5; if (u <= 0 || u >= 1) continue; g.globalAlpha = 1 - u; g.fillStyle = n % 3 ? '#ffe89a' : '#ffffff'; g.fillRect(Math.round(bx + (luckAt(n, 2, 8) - .5) * 330 * u), Math.round(by + 8 - Math.sin(u * 2.6) * 34 * luckAt(n, 3, 8) + u * u * 110), n % 5 ? 1 : 2, n % 5 ? 1 : 2); }
    g.globalAlpha = 1;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------- Bilder: die drei Gegner, 144 x 100, Blick nach rechts, die Unterkante steckt in den Wolken ----------
const skyFoePoses = {};
const SKY_FOE_LOOKS = {
  fleece({ p, ell, line, eye }, beat, roar) {
    const wool = [['#7f8fb0', 0], ['#aebdd6', -1], ['#dbe6f2', -3], ['#ffffff', -5]], puffs = [[22, 62, 17], [40, 46, 20], [62, 38, 21], [84, 42, 19], [30, 80, 18], [56, 72, 24], [82, 72, 22], [18, 88, 15], [50, 92, 20], [80, 94, 20]];
    for (const [x, y, r] of puffs) ell(OUTLINE, x, y - beat, r + 2, r + 1);
    for (const [x, y, r] of puffs) for (const [n, [c, up]] of wool.entries()) ell(c, x - n, y + up - beat, r - n * 2.6, (r - n * 2.6) * .92);
    for (let n = 0; n < 16; n++) { const x = 14 + n * 37 % 78, y = 36 + n * 23 % 54; p('#9fb0cc', x, y - beat, 5, 1); p('#9fb0cc', x + 4, y - 2 - beat, 1, 2); }
    // Grasbüschel und Blumen, so lange hat er geschlafen
    for (const [x, y, c] of [[44, 26, '#ff8a9a'], [60, 17, '#ffe07a'], [74, 21, '#ff8a9a'], [30, 45, '#ffe07a']]) { line('#5a9a4a', x, y + 6 - beat, x - 2, y - beat, 1); line('#5a9a4a', x + 2, y + 6 - beat, x + 3, y + 1 - beat, 1); p(c, x - 3, y - 2 - beat, 3, 3); p(c, x + 3, y - 1 - beat, 2, 2); }
    const hy = 54 + (roar ? 3 : 0) - beat;
    ell(OUTLINE, 104, hy, 18, 21); ell('#4a3c50', 104, hy, 16, 19); ell('#66546c', 102, hy - 3, 13, 14); ell(OUTLINE, 117, hy + 14, 12, 10); ell('#7f6a80', 117, hy + 13, 10, 8); ell('#9c869a', 116, hy + 11, 7, 5);
    p(OUTLINE, 121, hy + 10, 3, 3); if (roar) { p('#2a1218', 110, hy + 18, 14, 6); p('#ffffff', 112, hy + 18, 3, 2); p('#ffffff', 118, hy + 18, 3, 2); } else p(OUTLINE, 112, hy + 19, 13, 1);
    for (const [c, r] of [['#8fa0c0', 12], ['#dbe6f2', 10], ['#ffffff', 7]]) ell(c, 98 - (12 - r) * .3, hy - 18 - (12 - r) * .4, r, r * .7);
    eye(107, hy - 6, roar ? '#ff8a3a' : '#ffd766', 8, 6); for (let n = 0; n < 12; n++) p(OUTLINE, 105 + n, hy - 10 + Math.round(n * .3), 1, 3);
    // Das Horn rollt sich zur Schnecke
    const spiral = (c, r, dx = 0) => { for (let k = 0; k < 90; k++) { const u = k / 90, a = -1.9 - u * 8.2, far = 25 * (1 - u * .82); ell(c, 88 + Math.cos(a) * far + dx, hy + 1 + Math.sin(a) * far + dx, r * (1 - u * .45), r * (1 - u * .45)); } };
    spiral(OUTLINE, 6.4); spiral('#8a5f2a', 5); spiral('#d8a850', 3.6, -1); spiral('#ffe2a0', 1.4, -2);
  },
  murmur({ p, ell, line, eye, teeth }, beat, roar) {
    const y = 58 - beat, tail = [[6, 26], [12, 34], [18, 44], [28, 54]];
    for (const [c, w] of [[OUTLINE, 9], ['#2c5f8c', 7], ['#4a8cbc', 4]]) { for (let n = 0; n < tail.length - 1; n++) for (let k = 0; k < 8; k++) ell(c, tail[n][0] + (tail[n + 1][0] - tail[n][0]) * k / 8, tail[n][1] + (tail[n + 1][1] - tail[n][1]) * k / 8 - beat, w + n * 2, w + n * 2); }
    for (const [c, r] of [[OUTLINE, 2], ['#3a76a6', 0]]) { for (let n = 0; n < 16; n++) { ell(c, 8 - n * .3 + n * 1.3, 24 - n * 1.1 - beat * 2, 4 + r, 3 + r); ell(c, 8 - n * .6, 26 - n * 1.3 - beat * 2, 3 + r, 4 + r); } }
    ell(OUTLINE, 78, y, 60, 36); ell('#24507a', 78, y, 58, 34); ell('#34709e', 76, y - 3, 56, 30); ell('#4a8cbc', 72, y - 9, 48, 21); ell('#74b0d8', 66, y - 16, 34, 11); ell('#a8d4ee', 60, y - 20, 18, 4);
    // Heller Bauch mit Furchen
    for (let r = 0; r < 26; r++) { const w = Math.round(52 * Math.sqrt(Math.max(0, 1 - ((r + 6) / 34) ** 2))); p(r % 5 ? '#e6eef4' : '#a8bccc', 84 - w + 6, y + 8 + r, w * 2 - 4); }
    p(OUTLINE, 92, y + 7, 44, 2); if (roar) { ell('#3a1a2a', 122, y + 12, 16, 9); teeth(108, 134, y + 5, 6, 1, 4, '#fff8e0'); }
    eye(108, y - 6, '#ffe9a0', 7, 5); p('#24507a', 106, y - 10, 12, 2);
    line(OUTLINE, 70, y + 18, 52, y + 42, 13, 5); line('#2c5f8c', 71, y + 18, 54, y + 40, 10, 3); line('#4a8cbc', 72, y + 18, 57, y + 36, 5, 2);
    // Auf dem Rücken wächst ein kleiner Garten, darüber der Blas
    for (const [x, up, c] of [[44, 29, '#f8c8d2'], [56, 33, '#ffffff'], [70, 34, '#f8c8d2'], [84, 32, '#ffffff']]) { ell('#8fa8c8', x, y - up + 2, 9, 5); ell(c, x - 1, y - up, 8, 5); ell('#ffffff', x - 3, y - up - 2, 4, 2); }
    for (const [x, h] of [[50, 8], [64, 11], [78, 7]]) { line('#7b5a40', x, y - 34, x, y - 34 - h, 2, 1); ell('#5a9a4a', x, y - 36 - h, 5, 4); ell('#8fd070', x - 1, y - 37 - h, 3, 2); }
    for (let n = 0; n < 9; n++) { p('#ffffff', 94 + Math.round(Math.sin(n + beat) * n * .8), y - 34 - n * 3, 3, 3); p('#d4eefb', 94 - Math.round(Math.cos(n) * n * .8), y - 33 - n * 3, 2, 3); }
    for (const [x, dy] of [[88, -14], [96, -20], [80, -6], [62, 0], [40, -4]]) p('#cfe8f6', x, y + dy, 2, 2);
  },
  ottoline({ p, ell, line }, beat, roar) {
    // Ein Drachen so breit wie ein Deck, mit Schwanz aus bunten Schleifen
    const top = 6 + beat * 2, half = 62;
    for (let n = 0; n <= 40; n++) { const w = n < 18 ? Math.round(half * n / 18) : Math.round(half * (1 - (n - 18) / 22 * .82)), y = top + n; p(OUTLINE, 72 - w - 1, y, w * 2 + 3); }
    for (let n = 1; n < 40; n++) {
      const w = (n < 18 ? Math.round(half * n / 18) : Math.round(half * (1 - (n - 18) / 22 * .82))) - 1, y = top + n;
      if (w < 1) continue;
      p('#c43a30', 72 - w, y, w); p('#8c2320', 73, y, w); p('#f4ecdf', 72 - Math.round(w * .62), y, Math.round(w * .3)); p('#c8b69c', 73 + Math.round(w * .32), y, Math.round(w * .3)); if (n < 18) p('#ef7a5a', 72 - w, y, 3);
    }
    ell('#6a4a14', 72, top + 18, 10, 9); ell('#e8b83e', 72, top + 18, 8, 7); ell('#ffe89a', 70, top + 16, 4, 3); p('#8a5a14', 71, top + 12, 2, 12); p('#8a5a14', 66, top + 17, 12, 2);      // Windrose
    line(OUTLINE, 72, top, 72, top + 40, 1); line(OUTLINE, 11, top + 18, 133, top + 18, 1);
    for (let n = 0; n < 9; n++) { const x = 50 - n * 5 + Math.round(Math.sin(n + beat * 2) * 3), y = top + 40 + n * 5; p('#5a4a4a', x + 3, y, 1, 5); p(['#e8b83e', '#3f8fc8', '#e8604a'][n % 3], x, y, 7, 3); p('#fff8ea', x + 1, y, 2, 1); }
    // Leinen und Griff
    line('#3a2a30', 40, top + 26, 74, 60, 1); line('#3a2a30', 104, top + 26, 88, 60, 1); p(OUTLINE, 66, 59, 30, 4); p('#a8733c', 67, 60, 28, 2);
    // Ottoline: weißer Zopf, Fliegerbrille, blauer Mantel, langer roter Schal
    const y = 58 + beat, lean = roar ? 4 : 0;
    line(OUTLINE, 70, 63, 78, y + 13, 5, 4); line('#2f5a88', 71, 63, 78, y + 12, 3, 3); line(OUTLINE, 92, 63, 86, y + 13, 5, 4); line('#24466c', 92, 63, 86, y + 12, 3, 3); p('#f6cfa8', 69, 60, 4, 3); p('#f6cfa8', 91, 60, 4, 3);
    p(OUTLINE, 73, y + 11, 18, 22); p('#2f5a88', 74, y + 12, 16, 20); p('#4a7cb0', 74, y + 12, 5, 20); p('#24466c', 86, y + 12, 4, 20); p('#e8b83e', 81, y + 13, 1, 18); p('#7b4a24', 74, y + 25, 16, 3); p('#ffe07a', 80, y + 25, 4, 3);
    for (let n = 0; n < 8; n++) { p(OUTLINE, 71 - n, y + 32 + n, 23 + n, 2); p('#2f5a88', 72 - n, y + 32 + n, 20 + n); }
    p(OUTLINE, 75 + lean, y + 38, 6, 7); p('#5d3a1e', 76 + lean, y + 38, 4, 6); p(OUTLINE, 85 + lean, y + 37, 6, 7); p('#5d3a1e', 86 + lean, y + 37, 4, 6);
    ell(OUTLINE, 82, y + 2, 9, 10); ell('#f6cfa8', 83, y + 3, 7, 8); p('#d9a67c', 86, y + 6, 4, 4); p('#ffffff', 74, y - 7, 16, 6); p('#dbe6f2', 74, y - 3, 5, 9); p('#ffffff', 76, y - 9, 11, 3); p('#c8d4e4', 74, y - 2, 14, 1);
    p(OUTLINE, 78, y - 1, 13, 6); p('#e8b83e', 79, y, 5, 4); p('#8fe6ff', 80, y + 1, 3, 2); p('#e8b83e', 86, y, 4, 4); p('#8fe6ff', 87, y + 1, 2, 2); p(roar ? '#8c2320' : '#b8745a', 85, y + 8, 4, roar ? 3 : 1);
    for (let n = 0; n < 14; n++) { const sy = y + 4 + n * 2 + Math.round(Math.sin(n * .9 + beat * 2) * 2); p('#dbe6f2', 72 - n, sy, 4, 3); if (n % 3 === 0) p('#9fb0cc', 72 - n, sy, 4, 1); }      // Zopf
    for (const [c, up, h, w] of [[OUTLINE, -1, 7, 4], ['#d8322a', 0, 5, 2], ['#ff7a6a', 0, 1, 2]]) for (let n = 0; n < 26; n++) p(c, 72 - n * 2 - (w >> 2), y + 11 + up + Math.round(Math.sin(n * .4 + beat * 1.6) * 3 - n * .2), w, h);
    p('#d8322a', 74, y + 10, 16, 4); p('#ff7a6a', 74, y + 10, 10, 1);
  },
};
const skyFoePose = (id, beat = 0, roar = false) => skyFoePoses[[id, beat, roar]] ||= sprite(p => SKY_FOE_LOOKS[id](lordTools(p), beat, roar), LORD_W, LORD_H);
const skyFoeArts = {};
const skyFoeArt = id => skyFoeArts[id] ||= Object.assign(copyCanvas(skyFoePose(id), ''), { pose: (mood, beat) => skyFoePose(id, beat, mood === 3) });
const SKY_FACES = { fleece: [80, 26], murmur: [84, 30], ottoline: [54, 42] };      // Ausschnitt für die Karten
function skyFace(id, known) {
  const [x, y] = SKY_FACES[id], c = makeCanvas(56, 48), g = c.getContext('2d');
  c.className = 'skyFace';
  c.setAttribute('aria-hidden', 'true');
  g.drawImage(skyFoePose(id), -x, -y);
  if (!known) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0b1c30'; g.fillRect(0, 0, 56, 48); }
  return c;
}

// ---------- Bilder: der Upfall ----------
function paintUpfallColumn(g, x, bottom, high, wide, now) {
  for (let r = 0; r < high; r++) {
    const u = r / high, w = Math.round(wide * (1.25 - u * .55 + Math.max(0, .12 - u) * 5) + Math.sin(r / 7 + now / 300) * 1.2);
    g.globalAlpha = Math.min(1, (1 - u) * 1.8);
    for (const [c, share] of [['#1f6fae', 1], ['#3f9ad4', .84], ['#8fd0f0', .5], ['#e9f8ff', .16]]) { g.fillStyle = c; const half = Math.round(w * share); g.fillRect(x - half, bottom - r, half * 2, 1); }
    for (let n = 0; n < 5; n++) if ((r + n * 13 + Math.floor(now / 22)) % 23 < 9) { g.fillStyle = n % 2 ? '#ffffff' : '#c8ecff'; g.fillRect(Math.round(x - w + (n + .5) * w * 2 / 5), bottom - r, 2, 1); }
  }
  g.globalAlpha = 1;
  g.fillStyle = '#ffffff';             // Gischt am Fuß
  for (let n = 0; n < 16; n++) { const u = wrapAt(now / 900 + n * .37, 1), side = (n - 7.5) / 7.5; g.globalAlpha = 1 - u; g.fillRect(Math.round(x + side * wide * (1.3 + u * 1.3)), Math.round(bottom + 2 - Math.sin(u * Math.PI) * (8 + n % 4 * 4)), 3, 2); }
  g.globalAlpha = 1;
}
function upfallPicture() {
  const c = makeCanvas(SKY_W, 150), g = c.getContext('2d'), mood = skyAbove();
  c.className = 'townPicture upfall';
  c.setAttribute('aria-hidden', 'true');
  const paint = now => {
    drawScenery(g, scenery(mood, waterKind(game.ship.x, game.ship.y) || 'grand', SKY_W, 150, 92), now, 12);
    paintUpfallColumn(g, 216, 122, 122, 17, now);
    const { front, near } = skyBack(mood), shift = Math.round(wrapAt(now * .004, 512));      // die Wolkendecke, in der er verschwindet, steht auf dem Kopf
    for (const [art, y, dx] of [[near, 40, 0], [front, 22, 160]]) { g.save(); g.scale(1, -1); g.globalAlpha = .96; for (const x of [-shift - dx, 512 - shift - dx]) g.drawImage(art, x, -y); g.restore(); }
    const ship = shipArts.player[game.shipLevel].side, art = ship.pose ? ship.pose(2, Math.floor(now / 300) % 2) : ship;
    g.save(); g.translate(120, 122 + Math.round(Math.sin(now / 500) * 2)); g.rotate(-.12); g.drawImage(art, -ship.width / 2, -ship.height + 4); g.restore();
  };
  paint(performance.now());
  const timer = setInterval(() => { if (!c.isConnected || !game) return clearInterval(timer); if (!calmMotion.matches) paint(performance.now()); }, 70);
  return c;
}
seaArt.upfall = makeCanvas(1, 1);      // gemalt wird er hier, denn er ist viel höher als alles andere auf dem Meer
on('drawMap', (g, camX, camY, now) => {
  for (const s of game.sightings) {
    if (s.kind !== 'upfall') continue;
    const x = Math.round(s.x * TILE - camX + 16), y = Math.round(s.y * TILE - camY + 24);
    if (x < -60 || y < -40 || x > canvas.width + 60 || y > canvas.height + 190 || s.left < 8000 && now % 600 < 260) continue;
    g.fillStyle = 'rgba(4, 20, 54, .35)';
    g.beginPath(); g.ellipse(x, y + 1, 40, 14, 0, 0, Math.PI * 2); g.fill();
    paintUpfallColumn(g, x, y, 170, 15, calmMotion.matches ? 0 : now);
  }
});
on('drawMini', (g, now) => {
  if (now % 800 < 500) for (const s of game.sightings) if (s.kind === 'upfall') { g.fillStyle = '#0a2a4a'; g.fillRect(s.x - 3, s.y - 3, 8, 8); g.fillStyle = '#e9f8ff'; g.fillRect(s.x - 2, s.y - 2, 6, 6); }
});
