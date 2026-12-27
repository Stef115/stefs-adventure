// ---------- Lords of the Deep: sieben Seekönige mit Namen, Narben und Trophäen ----------
// Sie tauchen als Sichtung auf (Art 'lord_' + Schlüssel aus LORDS). Vor dem Kampf wählt man das Körperteil, auf das man zielt. Bricht es, bleibt die Narbe für immer:
// dieser Angriff tut weniger weh, und hängt die Eigenheit an dem Teil, ist sie weg. Von Wunden heilt nur die Hälfte. So kommt man mit jedem Versuch weiter.
// Ein Sieg bringt die Trophäe, je Narbe einen Stern. Sie hängt am eigenen Schiff und wirkt immer. ATK gibt es hier nie.
// Wer in einem Meer nicht besiegt wurde, folgt einem in die nächsten. Deshalb bleibt keiner unerreichbar.
// game.lords = { schlüssel: { met, heard, wins, stars, scars: [züge], health, berry, rest, now? } }
//   stars: Sterne der Trophäe · berry: verschlucktes Geld · rest: Spielzeit bis er wieder auftauchen kann · now: Stand des laufenden Kampfs { health, scars }, falls die Seite zugeht
// game.lordIn: Spielzeit bis zum nächsten Lord.
const LORD_ATK = { ocean: 400, grand: 3000, newWorld: 25000 };            // mehr hat dort keiner
const LORD_SHARE = { ocean: .7, grand: .8, newWorld: .85 };               // Anteil an der ATK der eigenen Crew, also nie stärker als sie ...
const LORD_GROWTH = .05, LORD_SHARE_MAX = 1;                              // ... auch wenn er nach jeder Niederlage zorniger zurückkommt
const PART_HEALTH = 50;              // so viel Schaden hält ein Körperteil aus
const SCAR_GUARD = .3;               // so viel weniger tut ein Angriff mit einem gebrochenen Teil weh
const LORD_STARS = 3;
const LORD_TOLL = .2, LORD_RETREAT = .5;             // Anteil am Berry bei einer Niederlage · ein Rückzug kostet nur halb so viel wie sonst
const LORD_FIRST_MS = 6 * 60e3, LORD_OLD_SAVE_MS = 90e3, LORD_PAUSE_MS = [3 * 60e3, 5 * 60e3], LORD_RETRY_MS = 15e3, LORD_LIFE_MS = 3 * 60e3;
const LORD_REST_MS = { won: 6 * 60e3, lost: 2 * 60e3 };
const LORD_LURE = .5;                // ein besiegter gewöhnlicher Seekönig verkürzt die Wartezeit auf so viel
const LORD_FAME = { ocean: 2e6, grand: 15e6, newWorld: 30e6 };            // Kopfgeld für jede erste Trophäe
const LORD_AREAS = ['ocean', 'grand', 'newWorld'], LORD_SEA_NAMES = ['The four oceans', 'Grand Line', 'New World'];
const LORD_ODDS_FIGHTS = 500;
// Zahlen der Eigenheiten
const TOW = 4, SEEN_BEFORE = .5, RAGE = 1.4, RAGE_FROM = 50, BREATH_ROUNDS = [2, 5, 8, 11, 14, 17, 20];

// parts: Körperteil je Zug, er spuckt (cannons), rammt (board) oder taucht (cover). from: Zug, an dessen Teil die Eigenheit hängt, null = keiner
// trait: wie in THREATS (js/threats.js), dazu fight = was der Kampf davon wissen muss
// trophy: values je Stern, text(wert) für Anzeige und Erklärung
const LORDS = {
  grumble: {
    name: 'Old Grumbletide', sea: 0, hint: 'Something in the four oceans snores louder than a storm.', from: null,
    parts: { cannons: 'Throat', board: 'Tusks', cover: 'Tail' },
    trait: { name: 'Sulks', short: 'When your cannons win a clash, it sulks and dives next.', met: () => true, answer: () => 'So board right after that.' },
    trophy: { name: 'Grumble Tusks', values: [4, 8, 12], text: n => `Your ship sails ${n}% faster.` },
  },
  lantern: {
    name: 'Lanternmaw', sea: 1, hint: 'A second moon shines on the Grand Line. It has teeth.', from: 'cannons',
    parts: { cannons: 'Lantern', board: 'Jaw', cover: 'Tail fin' },
    trait: { name: 'Blinding light', short: 'Your lookout is right only 38% of the time.', fight: { quirk: { blind: .38 } }, met: () => fighters().some(m => m.haki?.includes('observation')),
      answer: () => 'With your Observation Haki, it is 55%.', missing: 'Break the Lantern, or bring Observation Haki.' },
    trophy: { name: 'Maw Lantern', values: [10, 20, 30], text: n => `Things to find at sea appear ${n}% faster.` },
  },
  anvil: {
    name: 'Anvilback', sea: 1, hint: 'Sailors on the Grand Line landed on an island. It swam away.', from: 'cover',
    parts: { cannons: 'Beak', board: 'Claws', cover: 'Shell' },
    trait: { name: 'Thick shell', short: 'Cannons, Board and Take cover deal 30% less damage.', soft: .3, breaks: ['armament'], opens: ['archaeologist'],
      counters: own => own.filter(id => id === 'armament' || id === 'archaeologist'), met: own => own.includes('armament') || own.includes('archaeologist'),
      answer: own => THREATS.logia.answer(own), missing: 'Break the Shell, or bring Armament Haki or an Archaeologist.' },
    trophy: { name: 'Anvil Plates', values: [20, 35, 50], text: n => `In a round-by-round fight, the first hit above 20 does ${n}% less damage.` },
  },
  tow: {
    name: 'Mother Undertow', sea: 2, hint: 'In the New World, ships drift backwards when she wakes up.', from: 'board',
    parts: { cannons: 'Ink sac', board: 'Long arms', cover: 'Mantle' },
    trait: { name: 'Undertow', short: `You lose ${TOW} health in every round in which you do not win the clash.`, met: own => own.length > 0,
      answer: () => 'Special moves stop it for a round, too.', missing: 'Win clashes, or break the Long arms.' },
    trophy: { name: 'Undertow Arm', values: [20, 35, 50], text: n => `Escaping and retreating cost ${n}% less Berry.` },
  },
  twins: {
    name: 'Quarrel and Spite', sea: 2, hint: 'Two voices argue under the waves of the New World.', from: 'cannons',
    parts: { cannons: 'Spite, the second head', board: 'Fangs', cover: 'Tail' },
    trait: { name: 'Two heads', short: 'If you use the same basic move twice in a row, the second time hits only half as hard.', met: () => true, answer: () => 'So keep changing your moves.' },
    trophy: { name: 'Twin Fangs', values: [15, 30, 45], text: n => `Marine hunters wait ${n}% longer before they come after you.` },
  },
  storm: {
    name: 'Stormlung', sea: 2, hint: 'When the wind in the New World stops, something is breathing in.', from: 'cannons',
    parts: { cannons: 'Air sac', board: 'Skull', cover: 'Back fin' },
    trait: { name: 'Deep breath', short: 'A huge attack in round 2 and in every third round after that.', fight: { charges: BREATH_ROUNDS }, met: () => true, answer: () => 'Take cover in those rounds.' },
    trophy: { name: 'Storm Fin', values: [3, 5, 7], text: n => `Each time Take cover beats an attack, you restore ${n} health.` },
  },
  last: {
    name: 'The Last Tide', sea: 2, hint: 'White as bone, older than the maps. Nobody in the New World says its name twice.', from: 'cover',
    parts: { cannons: 'Throat', board: 'Crown of horns', cover: 'Heart scales' },
    trait: { name: 'Rage', short: `Below ${RAGE_FROM} health, it hits ${Math.round((RAGE - 1) * 100)}% harder.`, met: own => own.some(id => SPECIALS[id].heal || SPECIALS[id].take <= .3),
      answer: () => 'Save your healing and protecting moves for the end.', missing: 'Stay healthy until then, or break the Heart scales.' },
    trophy: { name: 'Crown of the Deep', values: [10, 20, 30], text: n => `Beaten pirates join you ${n}% more often.` },
  },
};
const LORD_IDS = Object.keys(LORDS), PART_ATTACKS = { cannons: 'spitting', board: 'ramming', cover: 'diving' };
const lordKind = id => 'lord_' + id, isLordKind = kind => kind.startsWith('lord_');
const freshLord = () => ({ met: false, heard: false, wins: 0, stars: 0, scars: [], health: 100, berry: 0, rest: 0 });

on('game', g => {
  g.lords ??= {};
  for (const id of LORD_IDS) g.lords[id] = { ...freshLord(), ...g.lords[id] };
  g.lordIn ??= LORD_OLD_SAVE_MS;
});
on('newGame', g => { g.lordIn = LORD_FIRST_MS; });
saveChecks.push((g, { num, list }) => {
  const health = n => Number.isInteger(n) && n > 0 && n <= 100, scars = l => list(l) && l.length <= LORD_STARS && new Set(l).size === l.length && l.every(move => Object.hasOwn(MOVES, move));
  return Number.isFinite(g.lordIn) && !!g.lords && Object.keys(g.lords).every(id => Object.hasOwn(LORDS, id)) && LORD_IDS.every(id => {
    const r = g.lords[id];
    return Number.isInteger(r.wins) && r.wins >= 0 && [0, 1, 2, 3].includes(r.stars) && scars(r.scars) && health(r.health) && num(r.berry) && Number.isFinite(r.rest)
      && (r.now === undefined || !!r.now && health(r.now.health) && scars(r.now.scars));
  });
});

// ---------- Auftauchen ----------
const seaReached = () => LORD_AREAS.indexOf(hereArea());
const lordsHere = () => LORD_IDS.filter(id => LORDS[id].sea <= seaReached());
// Wer keine Trophäe hat, kommt eher. Mit allen Sternen kommen sie nur noch, wenn sonst keiner mehr will.
function nextLord() {
  const free = lordsHere().filter(id => game.lords[id].rest <= 0), open = free.filter(id => game.lords[id].stars < LORD_STARS), pool = open.length ? open : lordsHere().some(id => game.lords[id].stars < LORD_STARS) ? [] : free;
  return pool.length ? pick(pool.flatMap(id => game.lords[id].stars ? [id] : [id, id, id])) : null;
}
on('tick', passed => {
  for (const id of LORD_IDS) if (game.lords[id].rest > 0) game.lords[id].rest -= passed;
  game.lordIn -= passed;
  if (game.lordIn > 0) return;
  const id = !game.sightings.some(s => isLordKind(s.kind)) && nextLord();
  game.lordIn = LORD_RETRY_MS;
  if (!id || !spawnSighting(lordKind(id))) return;
  game.sightings.at(-1).left = LORD_LIFE_MS;
  game.lords[id].heard = true;
  game.lordIn = randInt(...LORD_PAUSE_MS);
  playSound('seaKing');
});
on('seaKing', () => { game.lordIn *= LORD_LURE; });
for (const id of LORD_IDS) SIGHTINGS[lordKind(id)] = { get name() { return game.lords[id].met ? LORDS[id].name : 'a Lord of the Deep'; }, weight: 0, open: ({ x, y }) => meetLord(id, x, y) };

// ---------- Regeln im Kampf ----------
// fight.lord Schlüssel · scars gebrochene Teile · aim Zug, auf dessen Teil man zielt · hurt Schaden an diesem Teil · tame Eigenheit ist weg · before letzter normaler Zug
// fight.plates: so viel Prozent weniger tut der erste harte Treffer weh, 0 = verbraucht · fight.fin: so viel heilt eine gewonnene Deckung
const trophyValue = id => (game?.lords[id].stars ? LORDS[id].trophy.values[game.lords[id].stars - 1] : 0);
const isTame = (id, scars) => !!LORDS[id].from && scars.includes(LORDS[id].from);
const traitWorks = (fight, id) => fight.lord === id && !fight.tame;
const partName = (id, move) => LORDS[id].parts[move].split(',')[0];
tune('fight', (setup, place) => {
  const more = { ...setup, plates: trophyValue('anvil'), fin: trophyValue('storm') };
  if (!place.lord) return more;
  const { scars } = game.lords[place.lord], tame = isTame(place.lord, scars), { quirk = {}, charges } = tame ? {} : LORDS[place.lord].trait.fight || {};
  return { ...more, lord: place.lord, scars: [...scars], aim: place.aim, hurt: 0, tame, before: null, quirk, charges, charger: charges ? place.name : null, foeHealth: place.health };
});
tune('moveValues', ([deal, take], fight, move) => {
  if (!fight.lord) return [deal, take];
  if (!fight.charging && fight.scars.includes(fight.plan)) take *= 1 - SCAR_GUARD;
  if (traitWorks(fight, 'twins') && fight.before === move) deal *= SEEN_BEFORE;
  if (traitWorks(fight, 'last') && fight.foe < RAGE_FROM) take *= RAGE;
  return [deal, take];
});
tune('hit', (hit, fight, move, result) => {
  if (fight.plates && hit.taken > 20) {
    hit.taken = Math.round(hit.taken * (1 - fight.plates / 100));
    fight.plates = 0;
    fight.news.push('Your Anvil Plates soften the blow.');
  }
  if (fight.fin && move === 'cover' && ['win', 'braced'].includes(result) && fight.us - hit.taken < 100) hit.healed = Math.min(hit.healed + fight.fin, 100 - fight.us + hit.taken);
  if (!fight.lord) return hit;
  if (traitWorks(fight, 'grumble') && move === 'cannons' && result === 'win' && !fight.force?.length) { fight.force = ['cover']; fight.lull = false; fight.news.push('It sulks.'); }
  if (traitWorks(fight, 'tow') && ['lose', 'tie'].includes(result)) {
    const pulled = Math.min(TOW, Math.max(0, fight.us - hit.taken - 1));
    hit.taken += pulled;
    if (pulled) fight.news.push(`The undertow takes ${pulled} health.`);
  }
  fight.before = SPECIALS[move] ? null : move;
  fight.hurt += Math.min(hit.dealt, fight.foe);
  if (fight.aim && fight.hurt >= PART_HEALTH && !fight.scars.includes(fight.aim)) breakPart(fight);
  return hit;
});
function breakPart(fight) {
  const { lord, aim } = fight, { from, trait } = LORDS[lord];
  fight.scars = [...fight.scars, aim];
  fight.news.push(`${partName(lord, aim)} broken!`);
  if (aim !== from) return;
  Object.assign(fight, { tame: true, quirk: {}, charges: [], threat: fight.threat && { ...fight.threat, soft: 0, breaks: [], opens: [], gone: true, short: 'gone for good.' } });
  fight.news.push(`No more ${trait.name.toLowerCase()}.`);
}
// Steht im Kampf unten: wie weit das Ziel schon ist
tune('fightFoot', (parts, fight) => {
  if (!fight.lord || !fight.aim) return parts;
  const broken = fight.scars.includes(fight.aim), name = partName(fight.lord, fight.aim);
  return [element('span', `lordTarget ${broken ? 'win' : ''}`, broken ? `${name}: broken!` : `Your target, ${name}: ${Math.min(fight.hurt, PART_HEALTH)} of ${PART_HEALTH} damage`), ...parts];
});
// Der laufende Kampf, Runde für Runde. Der Stand liegt auch im Spielstand, falls jemand die Seite schließt.
let lordFight = null;
for (const event of ['planned', 'rewound']) on(event, fight => {
  if (!fight.lord || fight.trial) return;
  lordFight = fight;
  game.lords[fight.lord].now = { health: Math.max(1, fight.foe), scars: [...fight.scars] };
  unsaved = true;                      // sonst fehlt nach dem Neuladen die letzte Runde
});

// ---------- Gewinnchance: einfach ausprobieren ----------
// So oft gewinnt eine Crew, die dem Ausguck folgt. Genau mit dieser Chance entscheidet sich auch der schnelle Kampf.
function plainMove(fight, picks) {
  const ready = picks.filter(id => !SPECIALS[id].auto && !fight.used.includes(id) && fight.spirit >= specialCost(fight, id));
  if (fight.charging) return ready.find(id => SPECIALS[id].take === 0) || 'cover';
  const special = ready.find(id => fight.threat?.breaks?.includes(id)) || ready.find(id => SPECIALS[id].heal && fight.us < 50) || ready.find(id => SPECIALS[id].deal >= 1.2 || SPECIALS[id].next);
  return special || MOVE_LIST.find(move => MOVES[move].beats === fight.hint);
}
function tryLordFight(place, picks) {
  const [captain] = place.crew, setup = tuned('fight', { ours: crewAtk(), theirs: captain.atk, love: fightLoves(place), charger: null, quirk: {}, observation: fighters().some(m => m.haki?.includes('observation')), specials: picks.length, threat: place.threat }, place, picks);
  const fight = newFight({ ...setup, trial: true });
  while (fight.us && fight.foe) playRound(fight, plainMove(fight, picks));
  return !fight.foe;
}
function lordOdds(place, fights = LORD_ODDS_FIGHTS) {
  if (crewAtk() >= place.crew[0].atk * SAFE_WIN) return 1;
  const picks = suggestPicks(place.threat, ownSpecials());
  pemaDish = null;                     // das Gericht vom letzten Kampf zählt nicht mehr
  let won = 0;
  for (let n = 0; n < fights; n++) won += tryLordFight(place, picks);
  const [min, max] = WIN_CHANCE_LIMITS;
  return Math.max(min, Math.min(max, Math.round(won / fights * 100) / 100));
}
tune('battleChance', (chance, place) => place.lord ? place.odds : chance);

// ---------- Begegnung ----------
const lordAtk = id => Math.max(1, Math.round(Math.min(LORD_ATK[hereArea()], crewAtk() * Math.min(LORD_SHARE_MAX, LORD_SHARE[hereArea()] + LORD_GROWTH * game.lords[id].wins))));
const openParts = id => MOVE_LIST.filter(move => !game.lords[id].scars.includes(move));
function lordThreat(id) {
  const { trait } = LORDS[id];
  return isTame(id, game.lords[id].scars) ? null : { counters: () => [], ...trait, text: () => trait.short, id: lordKind(id), who: '' };
}
function lordPlace(id, x, y, aim) {
  const r = game.lords[id], { name } = LORDS[id];
  const place = { x, y, level: 2, name, crew: [{ name, atk: lordAtk(id), role: null, haki: [], fruit: null }], berry: r.berry, plans: SEA_KING_PLANS,
    lord: id, aim, health: r.health, threat: lordThreat(id), art: lordArt(id, () => lordFight?.lord === id ? lordFight.scars : r.scars), finish: (won, view) => endLordFight(place, won, view) };
  return place;
}
const starText = (n, most = LORD_STARS) => '★'.repeat(n) + '☆'.repeat(most - n);
function meetLord(id, x, y, first = true) {
  const r = game.lords[id], { name, from, parts } = LORDS[id], open = openParts(id), places = new Map();
  r.met = r.heard = true;
  unsaved = true;
  lordFight = null;
  if (first) playSound('seaKing');
  let aim = open.includes(from) && lordThreat(id).met(ownSpecials()) === false ? from : open[0] || null;
  const placeFor = move => {
    if (!places.has(move)) { const place = lordPlace(id, x, y, move); place.odds = lordOdds(place); places.set(move, place); }
    return places.get(move);
  };
  reopenFight = () => show();
  function show(focus) {
    const place = placeFor(aim), view = element('div', 'lordMeet'), list = element('div', 'picks lordParts'), percent = Math.round(place.odds * 100);
    list.append(...MOVE_LIST.map(move => {
      const broken = r.scars.includes(move), b = button('', !broken, () => { aim = move; playSound('pick'); show(move); }), head = element('b', '', parts[move]);
      if (move === from && !broken) head.append(element('span', 'counterTag', LORDS[id].trait.name));
      b.className = move === aim ? 'picked' : '';
      b.setAttribute('aria-pressed', move === aim);
      b.append(head, element('span', '', broken ? `Scarred: ${PART_ATTACKS[move]} hurts ${SCAR_GUARD * 100}% less.` : `Break it: ${PART_ATTACKS[move]} hurts ${SCAR_GUARD * 100}% less${move === from ? `, and no more ${LORDS[id].trait.name.toLowerCase()}` : ''}.`));
      b.dataset.move = move;
      return b;
    }));
    const facts = [r.health < 100 && `Still wounded: it starts with ${r.health} health.`, r.berry && `It swallowed ${formatBerry(r.berry)} of yours. Win and you get it back.`].filter(Boolean);
    view.append(copyCanvas(lordArt(id, () => r.scars), 'lordPicture'), ...facts.map(text => element('p', 'fresh', text)), ...threatBox(place),
      ...(open.length ? [element('p', 'lordAim', `Choose your target. It breaks after ${PART_HEALTH} damage, or when you win:`)] : [element('p', 'lordAim', 'You have broken every part of it.')]), list);
    ask({
      title: `${name} rises!`,
      text: `${r.wins ? 'It remembers you. ' : ''}This Lord of the Deep has ${place.crew[0].atk.toLocaleString('en-US')} ATK, your crew has ${crewAtk().toLocaleString('en-US')}. ${chanceText(percent)}\nWin and you get ${trophyPromise(id)} If you lose, it swallows ${Math.round(berryLost(LORD_TOLL * 100))}% of your Berry, but nobody dies.`,
      content: view,
      buttons: [...fightButtons(place, 'Fight'), { label: 'Turn around', action: () => { r.rest = LORD_REST_MS.lost; } }],
      mustChoose: true,
    });
    if (focus) list.querySelector(`[data-move=${focus}]`).focus({ preventScroll: true });
  }
  show();
}
function trophyPromise(id) {
  const { stars, scars } = game.lords[id], { name } = LORDS[id].trophy, next = Math.min(LORD_STARS, scars.length + 1);
  if (stars >= LORD_STARS) return 'Berry. You already have its best trophy.';
  return stars ? `a better ${name}: ${starText(Math.max(stars, next))}.` : `its trophy, the ${name}.`;
}
function restLord(id, ms) { game.lords[id].rest = ms; delete game.lords[id].now; }
function endLordFight(place, won, view) {
  const id = place.lord, r = game.lords[id], { name, trophy } = LORDS[id], area = hereArea(), before = r.scars.length;
  if (lordFight) r.scars = [...lordFight.scars];
  if (won && place.aim && !r.scars.includes(place.aim)) r.scars.push(place.aim);
  const fresh = r.scars.slice(before).map(move => element('p', 'fresh', `New scar: ${partName(id, move)}. ${capitalOf(PART_ATTACKS[move])} hurts ${SCAR_GUARD * 100}% less from now on.`));
  view.prepend(element('div', `battleResult ${won ? 'win' : 'loss'}`, won ? 'Win' : 'Loss'));
  if (!won) {
    const lost = roundBerry(berryLost(game.berry * LORD_TOLL));
    game.berry -= lost;
    r.berry += lost;
    if (lordFight) r.health = halfHealed(lordFight.foe);
    restLord(id, LORD_REST_MS.lost);
    lordFight = null;
    playSound('lose');
    view.append(...fresh);
    afterDeal();
    return ask({ title: `${name} dives away`, text: `${lost ? `It swallowed ${formatBerry(lost)}. ` : ''}Everybody is alive. It will be back${r.health < 100 ? `, and starts with only ${r.health} health` : ''}.`, content: view, buttons: [{ label: 'Continue' }], mustChoose: true });
  }
  const loot = lootIn(SEA_LOOT[area].crate) * 4, first = !r.stars, stars = Math.max(r.stars, Math.min(LORD_STARS, r.scars.length)), better = stars > r.stars;
  game.berry += r.berry + loot;
  const paid = r.berry + loot;
  Object.assign(r, { wins: r.wins + 1, stars, health: 100, berry: 0 });
  restLord(id, LORD_REST_MS.won);
  lordFight = null;
  if (better) applyFlag(game.flag);
  if (first) { const amount = addDeed('ship', `beating the Sea King ${name}`, LORD_FAME[LORD_AREAS[LORDS[id].sea]]); if (amount) view.append(element('p', 'deed', `Your bounty: +${plainNumber(amount)} for beating the Sea King ${name}`)); }
  view.append(...fresh);
  if (better) view.append(trophyCard(id, first ? 'New trophy on your ship' : 'Your trophy got better'));
  if (first && LORD_IDS.every(other => game.lords[other].stars)) view.append(element('p', 'win masterful', 'You wear all seven trophies. The sea itself makes way for you!'));
  playSound('win');
  if (better) playSound('magic', .6);
  afterDeal();
  ask({ title: `You beat ${name}!`, text: `You find ${formatBerry(paid)} in its belly. ${stars < LORD_STARS ? 'It dives away with its scars. Break another part next time, and its trophy gets better.' : 'It bows its scarred head and dives away.'}`, content: view, buttons: [{ label: 'Continue' }], mustChoose: true });
}
const capitalOf = text => text[0].toUpperCase() + text.slice(1);
const halfHealed = health => Math.max(1, Math.min(100, Math.round((health + 100) / 2)));
function trophyCard(id, label) {
  const { trophy: { name, text }, } = LORDS[id], card = element('div', 'trophyCard'), box = element('div');
  box.append(element('div', 'label', label), element('b', '', `${name} ${starText(game.lords[id].stars)}`), element('p', '', text(trophyValue(id))));
  card.append(trophyShipPicture(), box);
  return card;
}

// ---------- Rückzug, auch durch Schließen der Seite ----------
tune('retreatCost', (share, place) => place?.lord ? share * LORD_RETREAT : share);
// Ilsabet Thorne: ihr Lesezeichen hält auch einen Lord in der Nähe
function lordGotAway(id, health, scars, berry) {
  const r = game.lords[id];
  Object.assign(r, { health: halfHealed(health), scars: [...scars], berry });
  restLord(id, legendAboard('ilsabet') ? 0 : LORD_REST_MS.lost);
  if (legendAboard('ilsabet')) game.lordIn = Math.min(game.lordIn, LORD_RETRY_MS);
  lordFight = null;
  unsaved = true;
}
on('retreat', ({ place, enemy, health }) => { if (place.lord) lordGotAway(place.lord, health, lordFight?.scars || game.lords[place.lord].scars, enemy.berry); });
const lordRetreatText = ({ lord }) => ` It will be back, and starts with only ${game.lords[lord].health} health.`;
on('leftFight', name => {
  const id = LORD_IDS.find(id => LORDS[id].name === name);
  if (!id) return;
  const r = game.lords[id], lost = Math.floor(game.berry * retreatCost({ lord: id })), now = r.now || r;
  game.berry -= lost;
  lordGotAway(id, now.health, now.scars, r.berry + lost);
  updateHud();
  showToast(`You left in the middle of a fight, so it counts as a retreat.${lost ? ` It cost you ${formatBerry(lost)}.` : ''}`, 7000);
});
on('start', () => { lordFight = null; for (const id of LORD_IDS) delete game.lords[id].now; });

// ---------- Was die Trophäen bewirken ----------
const withTrophy = (id, change) => (value, ...data) => { const n = trophyValue(id); return n ? change(value, n / 100, ...data) : value; };
tune('stepMs', withTrophy('grumble', (ms, n) => ms / (1 + n)));
tune('sightingSpeed', withTrophy('lantern', (speed, n) => speed * (1 + n)));
tune('retreatCost', withTrophy('tow', (share, n) => share * (1 - n)));
tune('escapeCost', withTrophy('tow', (share, n) => share * (1 - n)));
tune('huntPause', withTrophy('twins', (ms, n) => Math.round(ms * (1 + n))));
tune('joinChance', withTrophy('last', (chance, n) => chance * (1 + n)));

// ---------- Logbuch im Crew-Fenster ----------
const lordsTitle = element('summary'), lordBook = element('div', 'legendBox');
lordsTitle.id = 'lordsTitle';
{
  const part = element('details');
  part.append(lordsTitle, lordBook);
  $('rooms').before(part);
}
on('crewWindow', () => {
  const won = LORD_IDS.filter(id => game.lords[id].stars), grid = element('div', 'albumGrid lordGrid');
  lordsTitle.parentNode.hidden = !shows('lords');
  lordsTitle.textContent = `Lords of the Deep (${won.length} of ${LORD_IDS.length} trophies)`;
  grid.append(...LORD_IDS.map(id => {
    const r = game.lords[id], b = button('', true, () => showLord(id));
    b.className = `albumCard ${r.met ? 'met' : ''} ${r.stars ? 'crew' : ''}`;
    b.append(lordHead(id, r.met), element('b', '', r.met ? LORDS[id].name : '???'), element('span', '', r.stars ? starText(r.stars) : r.met ? 'Not beaten' : 'Unknown'));
    return b;
  }));
  lordBook.replaceChildren(element('p', 'label', 'Seven Sea Kings with a name. Beat normal Sea Kings to lure them closer. Click one to learn more.'), ...won.map(id => {
    const line = element('p', '');
    line.append(element('b', 'trophyName', `${LORDS[id].trophy.name}: `), LORDS[id].trophy.text(trophyValue(id)));
    return line;
  }), grid);
});
function showLord(id) {
  const r = game.lords[id], { name, sea, hint, parts, trait, trophy } = LORDS[id], view = element('div', 'lordMeet'), here = game.sightings.some(s => s.kind === lordKind(id));
  if (!r.met) {
    view.append(lordShadow(id), element('p', 'fresh', hint), element('p', '', sea > seaReached() ? `Lives in the ${LORD_SEA_NAMES[sea]}.` : 'It can appear near your ship at any time. Lords follow you into new seas, so you cannot miss one.'));
  } else {
    const next = trophy.values.map((n, star) => element('li', star < r.stars ? 'done' : '', `${starText(star + 1)} ${trophy.text(n)}`)), list = element('ul', 'legendTerms');
    list.append(...next);
    view.append(copyCanvas(lordArt(id, () => r.scars), 'lordPicture'), element('p', here ? 'fresh' : '', here ? 'It swims near you right now!' : r.stars === LORD_STARS ? 'It has bowed to you.' : r.rest > 0 ? 'It licks its wounds and will be back.' : 'It can appear near your ship at any time.'),
      element('p', '', `Beaten ${r.wins} ${r.wins === 1 ? 'time' : 'times'}. Scars: ${r.scars.length ? r.scars.map(move => parts[move].split(',')[0]).join(', ') : 'none yet'}.${r.health < 100 ? ` Still wounded: ${r.health} health.` : ''}${r.berry ? ` ${formatBerry(r.berry)} of yours in its belly.` : ''}`),
      element('p', '', isTame(id, r.scars) ? `${trait.name}: gone for good.` : `${trait.name}: ${trait.short}`), element('b', 'trophyName', `Trophy: ${trophy.name}, one star for each scar when you beat it`), list);
  }
  ask({ title: r.met ? name : 'Unknown Lord', content: view, buttons: [{ label: 'Close' }] });
}

// ---------- Bilder der Lords ----------
// Jeder ist 144 x 100 groß, schaut nach rechts und steht mit der Unterkante im Wasser. Das Maul liegt etwa bei x 128, y 38, dort sammelt er im Kampf Kraft.
// draw(t, scarred, beat, roar): t = Malwerkzeuge, scarred(zug) = ist das Teil gebrochen? · scars: hier sitzen die Narben, die jeder zeigt · head: Ausschnitt für das Logbuch
const LORD_W = 144, LORD_H = 100;
function lordTools(p) {
  const ell = (c, x, y, rx, ry) => { for (let dy = -Math.floor(ry); dy <= ry; dy++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2))); p(c, Math.round(x) - w, Math.round(y) + dy, w * 2 + 1); } };
  const line = (c, x0, y0, x1, y1, w = 2, h = w) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0))); for (let s = 0; s <= n; s++) p(c, Math.round(x0 + (x1 - x0) * s / n), Math.round(y0 + (y1 - y0) * s / n), w, h); };
  // Körper mit Umriss, Licht oben links und Schatten unten
  const blob = (x, y, rx, ry, [dark, mid, light, belly]) => { ell(OUTLINE, x, y, rx + 2, ry + 2); ell(dark, x, y, rx, ry); ell(mid, x - 1, y - 2, rx - 2, ry - 3); ell(light, x - rx * .2, y - ry * .3, rx * .66, ry * .56); ell(mid, x - rx * .14, y - ry * .16, rx * .7, ry * .58); if (belly) ell(belly, x + rx * .3, y + ry * .62, rx * .5, ry * .3); };
  // Schlauch entlang von Punkten [x, y], wide(u) = halbe Dicke, bauchseitig hell
  const tube = (points, wide, [dark, mid, light, belly], side = 1, bands = 0) => {
    const last = points.length - 1, at = points.map(([x, y], n) => [x, y, wide(n / last), n]);
    for (const [x, y, r] of at) ell(OUTLINE, x, y, r + 1.6, r + 1.6);
    for (const [x, y, r] of at) ell(dark, x, y, r, r);
    for (const [x, y, r, n] of at) ell(bands && n % bands < bands / 2 ? light : mid, x - side * r * .2, y - r * .12, r * .76, r * .76);
    for (const [x, y, r, n] of at) { if (belly) p(n % 4 ? belly : dark, Math.round(x + side * r * .45), Math.round(y), Math.max(1, Math.round(r * .42)), 1); if (n % 3 === 0) p(light, Math.round(x - side * r * .7), Math.round(y - r * .3), 2, 2); }
  };
  const curve = (x0, y0, x1, y1, x2, y2, n = 40) => Array.from({ length: n + 1 }, (_, k) => { const u = k / n, v = 1 - u; return [v * v * x0 + 2 * v * u * x1 + u * u * x2, v * v * y0 + 2 * v * u * y1 + u * u * y2]; });
  const arch = (cx, r, high, n = 40) => Array.from({ length: n + 1 }, (_, k) => { const a = Math.PI * k / n; return [cx - Math.cos(a) * r, LORD_H + 4 - Math.sin(a) * high]; });
  const eye = (x, y, color, w = 7, h = 5) => { p(OUTLINE, x - 1, y - 1, w + 2, h + 2); p(color, x, y, w, h); p('#ffffff', x, y, 2, 2); p('#12080c', x + w - 3, y, 2, h); };
  const brow = (x, y, w, c = OUTLINE) => { for (let n = 0; n < w; n++) p(c, x + n, y + Math.round(n * .35), 1, 3); };
  const teeth = (x0, x1, y, long, down = 1, step = 5, c = '#ffffff') => { for (let x = x0; x <= x1; x += step) for (let r = 0; r < long; r++) p(r > long - 2 ? '#c8ccd4' : c, x + (r >> 1), y + r * down, Math.max(1, step - 2 - r), 1); };
  const spikes = (points, long, c, out) => points.forEach(([x, y], n) => { if (n % 4 === 1) for (let r = 0; r < long; r++) { const w = Math.max(1, 4 - Math.floor(r / long * 4)); p(OUTLINE, Math.round(x + out[0] * r) - 1, Math.round(y + out[1] * r) - 1, w + 2, 3); } }) || points.forEach(([x, y], n) => { if (n % 4 === 1) for (let r = 0; r < long - 1; r++) p(c, Math.round(x + out[0] * r), Math.round(y + out[1] * r), Math.max(1, 4 - Math.floor(r / long * 4)), 2); });
  return { p, ell, line, blob, tube, curve, arch, eye, brow, teeth, spikes };
}
// Genähte Narbe
function lordScar(p, x, y) {
  for (let n = 0; n < 15; n++) { const sx = x - 7 + n, sy = y - 5 + Math.round(n * .7); p('#5c0f1a', sx - 1, sy - 1, 3, 4); }
  for (let n = 0; n < 15; n++) { const sx = x - 7 + n, sy = y - 5 + Math.round(n * .7); p('#ff9a9a', sx, sy, 1, 2); if (n % 4 === 1) { p('#fff2dc', sx + 2, sy - 4, 1, 3); p('#fff2dc', sx + 1, sy - 1, 1, 2); p('#fff2dc', sx, sy + 1, 1, 2); p('#fff2dc', sx - 1, sy + 3, 1, 2); } }
}
const LORD_LOOKS = {
  grumble: { head: [88, 26], scars: { cannons: [104, 86], board: [102, 60], cover: [22, 72] }, back: ['#5f7f95', '#93b4c6'],      // Walross, groß wie ein Hügel
    draw({ p, ell, line, blob, eye, brow }, broken, beat, roar) {
      const skin = ['#2c4256', '#54748a', '#86a8bc', '#c9d6d2'];
      for (const side of broken('cover') ? [-1] : [-1, 1]) { ell(OUTLINE, 20 + side * 11, 60 + beat, 14, 8); ell('#2c4256', 20 + side * 11, 60 + beat, 12, 6); ell('#54748a', 19 + side * 11, 58 + beat, 9, 4); }
      line(OUTLINE, 14, 62 + beat, 22, 98, 14, 3); line('#54748a', 16, 62 + beat, 24, 98, 10, 3);
      blob(58, 92, 44, 44, skin); blob(104, 62 + beat, 28, 32, skin);
      for (const [x, y, r] of [[34, 66, 4], [46, 58, 3], [56, 62, 5], [66, 54, 3], [42, 78, 3]]) { ell('#23303c', x, y, r + 1, r + 1); ell('#d8d2ba', x, y, r, r); ell('#6d6a58', x, y, r - 2, r - 2); }
      if (roar) { ell(OUTLINE, 122, 80 + beat, 13, 12); ell('#7a1a28', 122, 81 + beat, 10, 9); ell('#e0607a', 120, 86 + beat, 7, 4); }
      for (const [x, short] of [[111, false], [125, broken('board')]]) for (let n = 0; n < (short ? 8 : 28); n++) { const w = Math.max(3, 8 - (n >> 2)); p(OUTLINE, x - 1 + (n >> 3), 68 + n + beat, w + 2, 2); p(n % 5 ? '#fbf3dc' : '#dccfae', x + (n >> 3), 68 + n + beat, w, 1); }
      ell(OUTLINE, 122, 62 + beat, 16, 11); ell('#a9c0c8', 122, 62 + beat, 14, 9); ell('#d5e2e2', 119, 59 + beat, 9, 4); ell(OUTLINE, 131, 54 + beat, 5, 4); ell('#3a2a34', 131, 53 + beat, 3, 2);
      for (let n = 0; n < 6; n++) { if (n % 3 !== 1) line('#f6f2e4', 114 + n * 4, 66 + beat, 108 + n * 6, 72 + n % 2 * 3 + beat, 2); p('#8a97a0', 114 + n * 4, 60 + n % 2 * 3 + beat, 2, 2); }
      eye(107, 42 + beat, roar ? '#ff7a4a' : '#ffe07a', 7, 5); brow(103, 35 + beat, 14, '#e8ecec'); p('#e8ecec', 103, 38 + beat, 9, 3);
    } },
  lantern: { head: [84, 2], scars: { cannons: [88, 18], board: [112, 88], cover: [22, 66] }, back: ['#3a2a66', '#ffe36a'],      // Anglerfisch
    draw({ p, ell, line, blob, tube, curve, eye, brow, teeth }, broken, beat, roar) {
      const skin = ['#1c1238', '#3a2a66', '#6a52a0'], dark = broken('cannons');
      for (let n = -3; n <= (broken('cover') ? 0 : 3); n++) { line(OUTLINE, 34, 72, 6 + Math.abs(n) * 3, 66 + n * 10 + beat, 6); line(n % 2 ? '#8a5ab0' : '#5a3f8c', 34, 73, 8 + Math.abs(n) * 3, 67 + n * 10 + beat, 4); }
      for (let n = 0; n < 6; n++) { line(OUTLINE, 58 + n * 7, 44, 48 + n * 7, 18 + n * 2 + beat, 4); line('#c05a9a', 59 + n * 7, 44, 49 + n * 7, 20 + n * 2 + beat, 2); }
      blob(78, 70, 48, 38, skin);
      for (const [x, y] of [[52, 50], [62, 62], [48, 70], [70, 48], [58, 80]]) { ell('#8a72c8', x, y, 2, 2); }
      const open = roar ? 13 : 7, my = 66;      // Maul über den halben Körper
      for (let n = 0; n < 56; n++) { const h = Math.round(Math.sin(Math.min(1, n / 40) * Math.PI / 2) * open); p(OUTLINE, 76 + n, my - h - 2, 1, h * 2 + 5); }
      for (let n = 3; n < 56; n++) { const h = Math.round(Math.sin(Math.min(1, n / 40) * Math.PI / 2) * open); p(n > 30 ? '#8c1f3a' : '#4a0e22', 76 + n, my - h, 1, h * 2 + 1); }
      tube(curve(78, 78, 112, 100, 132, my + open + 4), u => 7 - u * 2, skin); 
      teeth(92, 128, my - open + 1, roar ? 13 : 10, 1, 6, '#f4f0d8'); teeth(95, broken('board') ? 108 : 128, my + open + 1, roar ? 12 : 9, -1, 6, '#f4f0d8');
      eye(100, 40, roar ? '#ff5a6a' : '#c8fff0', 9, 7); brow(96, 34, 16);
      const lamp = [126, 15 + beat]; tube(curve(76, 36, 92, -14, ...lamp, 34), () => 2, ['#3a2a66', '#6a52a0', '#8a72c8']);
      if (!dark) for (const [r, c] of [[14, 'rgba(255, 236, 130, .16)'], [11, 'rgba(255, 236, 130, .24)']]) ell(c, ...lamp, r, r);
      ell(OUTLINE, ...lamp, 8, 8); ell(dark ? '#3a3a48' : '#ffb52e', ...lamp, 6, 6); ell(dark ? '#565668' : '#ffe36a', lamp[0] - 1, lamp[1] - 1, 4, 4); if (!dark) ell('#ffffff', lamp[0] - 2, lamp[1] - 2, 2, 2);
      else { line('#14141c', lamp[0] - 4, lamp[1] - 4, lamp[0] + 4, lamp[1] + 3, 1); line('#14141c', lamp[0] + 3, lamp[1] - 4, lamp[0] - 1, lamp[1] + 1, 1); }
    } },
  anvil: { head: [90, 18], scars: { cannons: [124, 52], board: [108, 88], cover: [56, 62] }, back: ['#5a6a58', '#b0b8a0'],      // Schildkröte mit Panzer aus Eisen
    draw({ p, ell, line, blob, tube, curve, eye, brow }, broken, beat, roar) {
      const skin = ['#3a4a2a', '#64803e', '#9ab45a', '#dfe0a8'];
      tube(curve(88, 92, 104, 74, 112, 50 + beat), u => 15 - u * 3, skin);
      ell(OUTLINE, 102, 96, 24, 12); ell('#64803e', 102, 96, 22, 10); ell('#9ab45a', 98, 92, 15, 4);
      for (let n = 0; n < (broken('board') ? 1 : 3); n++) { line(OUTLINE, 112 + n * 6, 90, 118 + n * 6, 99, 6); line('#f1e8d0', 113 + n * 6, 90, 119 + n * 6, 99, 4); }
      ell(OUTLINE, 54, 98, 54, 66); ell('#2e3634', 54, 98, 52, 64); ell('#56635c', 53, 96, 49, 60); ell('#7d8b80', 44, 84, 36, 42); ell('#56635c', 47, 90, 37, 44);
      for (const [x, y, r] of [[54, 52, 13], [30, 66, 11], [78, 66, 11], [54, 80, 13], [20, 90, 9], [88, 90, 9]]) { ell('#2e3634', x, y, r + 1, r); ell('#8d9a8c', x, y, r - 1, r - 2); ell('#b9c2ae', x - 2, y - 3, r - 5, r - 6); ell('#6d7a6e', x + 1, y + 1, r - 4, r - 5); }
      for (const [x, y] of [[54, 38], [30, 47], [79, 47], [12, 68]]) { for (let r = 0; r < 12; r++) { const w = Math.max(2, 9 - r); p(OUTLINE, x - (w >> 1) - 1, y - r, w + 2, 1); p(r % 3 ? '#c4ccd6' : '#8c98a8', x - (w >> 1), y - r, w, 1); } }
      p('#5fb04a', 8, 88, 12, 4); p('#a4d86a', 10, 86, 6, 3); p('#5fb04a', 70, 78, 8, 3);
      if (broken('cover')) { for (const [a, b, c, d] of [[46, 34, 52, 52], [52, 52, 42, 68], [42, 68, 58, 90], [52, 52, 68, 62]]) { line('#12100e', a, b, c, d, 4); line('#ff8a4a', a + 1, b, c + 1, d, 1); } }
      ell(OUTLINE, 114, 40 + beat, 18, 16); ell('#64803e', 114, 40 + beat, 16, 14); ell('#9ab45a', 111, 34 + beat, 11, 6);
      const gap = roar ? 7 : 0;
      for (let n = 0; n < (broken('cannons') ? 8 : 16); n++) { const h = Math.round(13 * (1 - (n / 16) ** 2)); p(OUTLINE, 124 + n, 36 + beat + (n >> 1), 1, h + 2); p(n % 5 === 4 ? '#c9a24a' : '#e8c86a', 124 + n, 37 + beat + (n >> 1), 1, Math.max(1, h - 2)); }
      if (gap) { ell('#7a1a28', 124, 53 + beat, 9, 4); } ell(OUTLINE, 122, 54 + gap + beat, 12, 5); ell('#c9a24a', 122, 54 + gap + beat, 10, 3);
      eye(112, 34 + beat, roar ? '#ff5a3a' : '#ffd84a', 7, 5); brow(107, 28 + beat, 15, '#3a4a2a');
    } },
  tow: { head: [58, 26], scars: { cannons: [72, 84], board: [122, 58], cover: [64, 26] }, back: ['#b03a52', '#ff9a8a'],      // Riesenkrake
    draw({ p, ell, line, blob, tube, curve, eye }, broken, beat, roar) {
      const skin = ['#6a1630', '#b03a52', '#e86a70', '#ffd0b8'], arm = (points, thick, side = 1) => tube(points, u => thick * (1 - u * .72), skin, side);
      arm(curve(44, 100, 8, 96, 12, 48 + beat, 46), 9, 1); arm(curve(12, 48 + beat, 14, 24, 32, 30 + beat, 24), 3.6, 1);
      arm(curve(30, 104, 34, 70, 22, 74 - beat, 30), 7, 1);
      blob(70, 46, 32, 42, skin); ell('#b03a52', 58, 10, 10, 8); ell('#e86a70', 56, 8, 6, 4);
      for (const [x, y, r] of [[54, 22, 4], [74, 14, 3], [84, 30, 4], [50, 44, 3], [66, 36, 3]]) { ell('#6a1630', x, y, r, r); ell('#ff9a8a', x, y, r - 1, r - 1); }
      for (const [x, w] of [[60, 11], [84, 11]]) { ell(OUTLINE, x, 62, w - 1, 9); ell(roar ? '#ffb03a' : '#fff0b8', x, 62, w - 3, 7); p('#12080c', x - 6, 60, 13, 5); p('#ffffff', x - 4, 57, 3, 3); }
      line(OUTLINE, 50, 49, 68, 56, 4); line(OUTLINE, 95, 49, 78, 56, 4);
      ell(OUTLINE, 74, 84, 13, roar ? 12 : 9); ell('#4a0e22', 74, 85, 10, roar ? 9 : 5); p('#f4e2b0', 69, 79, 10, 4); p('#c9a24a', 72, 83, 4, 3);
      if (broken('board')) { arm(curve(92, 100, 116, 94, 118, 66, 34), 10, -1); ell('#ffd0b8', 118, 62, 5, 3); ell('#c04a5a', 118, 62, 3, 2); }
      else { arm(curve(92, 100, 126, 92, 126, 48 + beat, 50), 10, -1); arm(curve(126, 48 + beat, 126, 20, 108, 26 + beat, 26), 4, -1); }
      arm(curve(100, 104, 134, 104, 138, 74 - beat, 34), 7, -1);
      for (const [x, y] of [[122, 70], [124, 60], [118, 82], [16, 74], [14, 62]]) if (x < 100 || !broken('board') || y > 68) { ell(OUTLINE, x, y, 2.6, 2.6); ell('#ffd0b8', x, y, 1.6, 1.6); }
    } },
  twins: { head: [66, 0], scars: { cannons: [78, 20], board: [122, 50], cover: [20, 78] }, back: ['#1f8a7a', '#ffa04a'],      // zwei Hälse, zwei Launen
    draw({ p, ell, line, tube, curve, arch, eye, brow, teeth, spikes }, broken, beat, roar) {
      const skin = ['#0f4a48', '#1f8a7a', '#58c8a8', '#f0eec0'];
      const tail = curve(6, 60 + beat, 14, 84, 30, 104, 26); tube(tail, u => 3 + u * 6, skin, 1); for (const s of broken('cover') ? [1] : [-1, 1]) { line(OUTLINE, 7, 62 + beat, 7 + s * 9, 46 + beat, 4); line('#ffa04a', 8, 62 + beat, 8 + s * 9, 48 + beat, 2); }
      const hump = arch(40, 13, 34); spikes(hump, 8, '#ffa04a', [-.3, -1]); tube(hump, () => 9, skin, 1, 8);
      const a = curve(56, 106, 44, 56, 62, 18 + beat, 60), b = curve(82, 108, 86, 84, 100, 56 - beat, 40);
      const head = (x, y, crest, mood, open) => {
        for (let n = 0; n < 5; n++) { line(OUTLINE, x - 6 + n * 4, y - 6, x - 14 + n * 4, y - 17 + n * 2, 4); line(crest, x - 5 + n * 4, y - 6, x - 13 + n * 4, y - 15 + n * 2, 2); }
        const jaw = open ? 8 : 2; ell(OUTLINE, x + 16, y + 7 + jaw, 19, 5); ell('#0f4a48', x + 16, y + 7 + jaw, 17, 3); if (open) { p('#7a1a28', x + 8, y + 4, 24, jaw); p('#e0607a', x + 10, y + 2 + jaw, 14, 3); }
        ell(OUTLINE, x, y, 14, 12); ell(OUTLINE, x + 18, y + 1, 18, 8); ell('#1f8a7a', x, y, 12, 10); ell('#1f8a7a', x + 18, y + 1, 16, 6); ell('#58c8a8', x - 1, y - 4, 9, 4); ell('#58c8a8', x + 17, y - 2, 11, 2);
        p(OUTLINE, x + 30, y - 2, 2, 2); eye(x + 3, y - 4, mood, 7, 5); brow(x, y - 9, 12);
      };
      spikes(a, 7, '#ffa04a', [-1, -.2]); tube(a, u => 11 - u * 4, skin, 1); head(62, 15 + beat, '#ffa04a', broken('cannons') ? '#8a97a0' : '#ffd84a', roar && !broken('cannons'));
      teeth(68, 94, 19 + beat, 5, 1, 6);
      if (broken('cannons')) { p('#fff2dc', 58, 5 + beat, 18, 4); p('#d8c8a8', 58, 8 + beat, 18, 1); }      // Spite trägt einen Verband und schweigt
      spikes(b, 7, '#5a8ae0', [-1, -.2]); tube(b, u => 12 - u * 4, skin, 1); head(103, 46 - beat, '#5a8ae0', roar ? '#ff5a3a' : '#c8f0ff', roar);
      teeth(109, broken('board') ? 118 : 135, 50 - beat, broken('board') ? 4 : 9, 1, 6);
    } },
  storm: { head: [84, 6], scars: { cannons: [96, 70], board: [112, 26], cover: [34, 70] }, back: ['#6a5ac8', '#ffe14d'],      // Luftsack, Rückensegel und Funken
    draw({ p, ell, line, tube, curve, arch, eye, brow, teeth }, broken, beat, roar) {
      const skin = ['#241f5a', '#4a44a8', '#8a86e8', '#d8e8ff'];
      for (let n = 0; n < 9; n++) { if (broken('cover') && n > 2 && n < 6) continue; const x = 12 + n * 7, high = Math.round(Math.sin((n + 1) / 10 * Math.PI) * 66); for (let s = 0; s < 7; s++) p(s < 2 ? '#fff2a0' : n % 2 ? '#e8c83a' : '#c89a2a', x + s, 92 - high + Math.abs(3 - s) + beat, 1, high); line(OUTLINE, x, 92, x - 1, 90 - high + beat, 2); }
      const back = arch(42, 32, 34, 60); tube(back, u => 8 + Math.sin(u * Math.PI) * 5, skin, -1);
      const neck = curve(78, 108, 74, 60, 98, 34 + beat, 56); tube(neck, u => 14 - u * 3, skin, 1);
      const full = broken('cannons') ? .6 : roar ? 1.12 : 1 + beat * .05;      // der Luftsack
      ell(OUTLINE, 104, 68, 26 * full + 2, 25 * full + 2); ell('#b06a1e', 104, 68, 26 * full, 25 * full); ell('#f0b03a', 103, 66, 24 * full, 22 * full); ell('#ffe88a', 98, 58, 14 * full, 10 * full); ell('#f0b03a', 100, 62, 14 * full, 9 * full);
      for (let n = -2; n <= 2; n++) for (let r = 0; r < 36 * full; r += 2) p('#c87a22', Math.round(104 + n * 9 * Math.cos((r / (36 * full) - .5) * 2.2)), Math.round(68 - 18 * full + r), 1, 2);
      const x = 104, y = 28 + beat, jaw = roar ? 9 : 2;
      ell(OUTLINE, x + 16, y + 9 + jaw, 19, 6); ell('#241f5a', x + 16, y + 9 + jaw, 17, 4); if (roar) { p('#7a1a28', x + 6, y + 6, 28, jaw); p('#e0607a', x + 9, y + 4 + jaw, 15, 3); }
      ell(OUTLINE, x, y, 17, 14); ell(OUTLINE, x + 20, y + 2, 17, 9); ell('#4a44a8', x, y, 15, 12); ell('#4a44a8', x + 20, y + 2, 15, 7); ell('#8a86e8', x - 2, y - 5, 11, 4); ell('#8a86e8', x + 18, y - 2, 10, 2);
      for (let n = 0; n < (broken('board') ? 1 : 4); n++) { line(OUTLINE, x - 10 + n * 7, y - 8, x - 18 + n * 7, y - 22 + n * 3, 5); line('#ffe14d', x - 9 + n * 7, y - 8, x - 17 + n * 7, y - 20 + n * 3, 3); }
      teeth(x + 12, x + 32, y + 8, roar ? 8 : 5, 1, 5); eye(x + 3, y - 5, roar ? '#ffffff' : '#ffe14d', 8, 5); brow(x, y - 10, 14);
      for (const [a, b] of roar ? [[70, 20], [134, 70], [60, 44], [136, 12]] : [[70, 24 + beat * 3], [134, 66]]) { p('#ffffff', a, b, 2, 4); p('#ffe14d', a + 2, b + 3, 2, 4); p('#ffffff', a, b + 6, 2, 4); }
    } },
  last: { head: [84, 6], scars: { cannons: [92, 84], board: [106, 34], cover: [72, 66] }, back: ['#d8d0b8', '#ff4a4a'],      // weiß wie Knochen, ein Wrack im Rücken
    draw({ p, ell, line, tube, curve, arch, eye, brow, teeth, spikes }, broken, beat, roar) {
      const skin = ['#7d745f', '#d8d0b8', '#fffaea', '#b8485a'];
      p('#2a1a10', 24, 10 + beat, 5, 62); p('#6a4a30', 25, 10 + beat, 2, 62); line('#2a1a10', 10, 26 + beat, 42, 22 + beat, 3); for (let n = 0; n < 22; n++) p(n % 5 ? '#4a4452' : '#332e3c', 13 + n, 28 + beat, 1, 14 + (n * 7) % 11);      // Mast mit zerrissenem Segel
      const one = arch(24, 17, 42), two = arch(58, 14, 30); spikes(one, 11, '#fffaea', [-.2, -1]); tube(one, () => 11, skin, -1, 6); spikes(two, 8, '#fffaea', [-.1, -1]); tube(two, () => 9, skin, -1, 6);
      const neck = curve(82, 110, 66, 66, 98, 38 + beat, 60); spikes(neck, 13, '#fffaea', [-1, -.35]); tube(neck, u => 19 - u * 6, skin, 1);
      for (let n = 0; n < 5; n++) { const x = 76 + n % 2 * 7, y = 92 - n * 9; ell('#7d745f', x, y, 5, 4); ell(broken('cover') ? '#4a4452' : '#ff4a4a', x, y, 3, 2); if (!broken('cover')) p('#ffd0c0', x - 1, y - 1, 2, 1); }      // Herzschuppen glühen
      const x = 106, y = 34 + beat, jaw = roar ? 12 : 3;
      const horns = [[-12, -4, -34, -22], [-8, -9, -24, -33], [-1, -11, -8, -34], [7, -10, 10, -32]];
      horns.forEach(([a, b, c, d], n) => { const cut = broken('board') && n > 0 && n < 3 ? .35 : 1; line(OUTLINE, x + a, y + b, x + a + (c - a) * cut, y + b + (d - b) * cut, 6); line('#c8a45a', x + a + 1, y + b, x + a + 1 + (c - a) * cut, y + b + 1 + (d - b) * cut, 4); line('#ffe9a8', x + a + 1, y + b, x + a + 1 + (c - a) * cut, y + b + 1 + (d - b) * cut, 1); });
      ell(OUTLINE, x + 12, y + 12 + jaw, 24, 6); ell('#d8d0b8', x + 12, y + 12 + jaw, 22, 4); if (roar) { p('#4a0e18', x + 2, y + 8, 32, jaw + 1); p('#ff5a3a', x + 6, y + 6 + jaw, 20, 3); }
      ell(OUTLINE, x, y, 18, 15); ell(OUTLINE, x + 20, y + 3, 17, 10); ell('#d8d0b8', x, y, 16, 13); ell('#d8d0b8', x + 20, y + 3, 15, 8); ell('#fffaea', x - 1, y - 5, 12, 5); ell('#fffaea', x + 18, y - 1, 11, 3);
      p('#4a4030', x + 31, y - 1, 3, 3); for (const n of [8, 14, 20]) line('#a89d84', x + n, y - 2, x + n + 3, y + 5, 1);
      teeth(x + 6, x + 34, y + 10, roar ? 11 : 7, 1, 5); if (roar) teeth(x + 8, x + 30, y + 8 + jaw, 6, -1, 6);
      ell(OUTLINE, x + 4, y - 1, 7, 5); eye(x + 1, y - 3, roar ? '#ffd0a0' : '#ff2a3a', 7, 4); brow(x - 4, y - 9, 16, '#7d745f');
    } },
};
const lordPoses = {};
function lordPose(id, scars, beat = 0, roar = false) {
  const { draw, scars: spots } = LORD_LOOKS[id];
  return lordPoses[[id, [...scars].sort(), beat, roar]] ||= sprite(p => { draw(lordTools(p), move => scars.includes(move), beat, roar); for (const move of scars) lordScar(p, ...spots[move]); }, LORD_W, LORD_H);
}
// Das Bild fragt bei jedem Malen nach den Narben, so sieht man im Kampf sofort, was gerade gebrochen ist
function lordArt(id, scars) {
  const art = copyCanvas(lordPose(id, scars()), '');
  art.pose = (mood, beat) => lordPose(id, scars(), beat, mood === 3);
  return art;
}
function lordHead(id, met) {
  const [x, y] = LORD_LOOKS[id].head, c = makeCanvas(56, 56), g = c.getContext('2d');
  c.className = 'lordHead';
  c.setAttribute('aria-hidden', 'true');
  g.drawImage(met ? lordPose(id, game.lords[id].scars) : lordShadow(id), -x, -y);
  return c;
}
function lordShadow(id) {
  const c = copyCanvas(lordPose(id, []), 'lordPicture unknown'), g = c.getContext('2d');
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#0b1c30';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---------- Auf der Karte: Rücken und Kopf brechen durch das Wasser ----------
const lordBacks = {};
const lordBack = id => lordBacks[id] ||= sprite(p => {
  const { ell, line } = lordTools(p), [main, extra] = LORD_LOOKS[id].back, dark = darker(main, .5), hump = (x, rx, ry) => { ell(OUTLINE, x, 32, rx + 1, ry + 1); ell(dark, x, 32, rx, ry); ell(main, x - 1, 31, rx - 2, ry - 2); };
  if (id === 'anvil') { hump(28, 22, 20); for (const x of [16, 28, 40]) { ell(dark, x, 24, 4, 4); ell(extra, x, 23, 2, 2); } hump(56, 7, 11); }
  else if (id === 'tow') for (const [x, h] of [[8, 16], [20, 22], [50, 24], [61, 14]]) { line(OUTLINE, x, 32, x + (x < 30 ? -4 : 4), 32 - h, 7); line(main, x + 1, 32, x + 1 + (x < 30 ? -4 : 4), 33 - h, 5); p(extra, x + 2, 20, 2, 2); p(extra, x + 2, 27, 2, 2); }
  else if (id === 'twins') { hump(14, 9, 11); for (const x of [32, 52]) { line(OUTLINE, x, 32, x, 8 + x % 3 * 3, 8); line(main, x + 1, 32, x + 1, 9 + x % 3 * 3, 6); ell(OUTLINE, x + 6, 10 + x % 3 * 3, 8, 5); ell(main, x + 6, 10 + x % 3 * 3, 6, 3); } }
  else { hump(12, 9, 11); hump(32, 12, 17); hump(55, 11, 15); }
  if (id === 'tow') hump(36, 12, 15);
  if (id === 'storm') for (let n = 0; n < 6; n++) line(extra, 24 + n * 3, 18, 21 + n * 3, 6 + Math.abs(n - 3), 2);
  if (id === 'lantern') { line(OUTLINE, 50, 18, 60, 5, 2); ell(extra, 62, 6, 4, 4); ell('#ffffff', 61, 5, 1.5, 1.5); }
  if (id === 'last') { p('#6a4a30', 11, 4, 2, 20); p('#4a4452', 6, 7, 12, 7); for (const x of [48, 54, 60]) line('#c8a45a', x, 20, x - 4, 9, 3); }
  if (id === 'grumble') for (const x of [57, 63]) p('#fbf3dc', x, 26, 3, 7);
  const eyeX = id === 'twins' ? 60 : id === 'tow' ? 38 : 58; p(OUTLINE, eyeX - 1, id === 'twins' ? 14 : 22, 6, 5); p(id === 'last' ? '#ff2a3a' : '#ffe14d', eyeX, id === 'twins' ? 15 : 23, 4, 3); p('#12080c', eyeX + 2, id === 'twins' ? 15 : 23, 1, 3);
}, 70, 33);
for (const id of LORD_IDS) seaArt[lordKind(id)] = makeCanvas(1, 1);      // gemalt wird er hier unten, denn er ist viel größer als alles andere, was treibt
on('drawMap', (g, camX, camY, now) => {
  for (const s of game.sightings) {
    if (!isLordKind(s.kind)) continue;
    const id = s.kind.slice(5), x = Math.round(s.x * TILE - camX + 16), y = Math.round(s.y * TILE - camY + 24), lift = Math.round(Math.sin(now / 900 + s.x) * 3);
    if (x < -80 || y < -80 || x > canvas.width + 80 || y > canvas.height + 80 || s.left < 8000 && now % 600 < 260) continue;
    g.fillStyle = 'rgba(4, 10, 34, .4)';
    g.beginPath(); g.ellipse(x, y + 3, 50, 17, 0, 0, Math.PI * 2); g.fill();
    g.drawImage(lordBack(id), 0, 0, 70, 30 + lift, x - 35, y - 30 - lift, 70, 30 + lift);      // hebt und senkt sich, die Wasserlinie bleibt
    g.fillStyle = 'rgba(255, 255, 255, .85)';
    for (let n = 0; n < 14; n++) if ((n * 5 + Math.floor(now / 170)) % 4) g.fillRect(x - 40 + n * 6, y - 1 + (n + Math.floor(now / 260)) % 3, 5, 2);
  }
});
on('drawMini', (g, now) => {
  if (now % 800 < 500) for (const s of game.sightings) if (isLordKind(s.kind)) { g.fillStyle = '#000'; g.fillRect(s.x - 3, s.y - 3, 8, 8); g.fillStyle = '#ff5a4a'; g.fillRect(s.x - 2, s.y - 2, 6, 6); }
});

// ---------- Trophäen am eigenen Schiff ----------
// Je Schiffsgröße die festen Punkte im Bild: Bug, Heck, Reling, Kiel, Mitte des Rumpfs und Spitze des Hauptmasts, gerechnet ab der Ecke des Rumpfs
const TROPHY_SPOTS = [
  { bow: [29, 18], stern: [1, 18], rail: 20, keel: 29, mid: 15, mast: [15, -14], prow: [33, 14] },
  { bow: [60, 16], stern: [1, 14], rail: 19, keel: 29, mid: 31, mast: [42, -13], prow: [64, 11] },
  { bow: [61, 42], stern: [0, 36], rail: 46, keel: 61, mid: 31, mast: [33, -11], prow: [65, 38] },
];
// Mit allen Sternen bekommt eine Trophäe Gold
const trimOf = (id, plain) => (game.lords[id].stars >= LORD_STARS ? GOLD : plain);
function trophiesSide(p, o, t, level) {
  const { bow, stern, rail, keel, mid, mast, prow } = TROPHY_SPOTS[level], big = level === 2 ? 1 : 0, has = id => game.lords[id].stars, at = (c, x, y, w = 1, h = 1) => p(c, o + x, t + y, w, h);
  if (has('storm')) for (let n = 0; n < 4 + big; n++) {      // Rückenflosse am Heck
    const [x, y] = stern, high = 7 + big * 4 - n;
    for (let r = 0; r <= high; r++) { at(OUTLINE, x + n * 2 - 2 - (r >> 1), y - r + 1, 3); at(n % 2 ? trimOf('storm', '#c89a2a') : '#ffe14d', x + n * 2 - 1 - (r >> 1), y - r + 1, 1); }
  }
  if (has('anvil')) for (let n = 0; n < 3 + (level ? 2 : 0); n++) {      // Eisenplatten am Rumpf
    const x = mid - (level ? 13 : 6) + n * (level ? 6 : 5), y = rail + (big ? 6 : 4);
    at(OUTLINE, x - 1, y - 1, 6, 5 + big); at('#8d9a8c', x, y, 4, 3 + big); at('#d2dac6', x, y, 3); at(trimOf('anvil', '#56635c'), x + 1, y + 1, 2);
  }
  if (has('tow')) {      // Krakenarm um den Rumpf am Heck
    const x = level ? 9 : 5; for (let n = 0; n < keel - rail + 5; n++) { const dx = Math.round(Math.sin(n * .75) * 1.8); at(OUTLINE, x + dx - 1, rail - 5 + n, 5 + big); at(n % 3 ? '#b03a52' : '#e86a70', x + dx, rail - 5 + n, 3 + big); if (n % 3 === 1) at(trimOf('tow', '#ffd0b8'), x + dx + 1, rail - 5 + n, 1); }
    at(OUTLINE, x - 3, rail - 8, 5, 4); at('#e86a70', x - 2, rail - 7, 4, 2);
  }
  if (has('twins')) for (let n = 0; n < 3 + (level ? 2 : 0); n++) {      // Fangzähne an der Reling vor dem Bug
    const x = bow[0] - 5 - n * 4, y = rail + (n < 1 ? -1 : 0);
    at(OUTLINE, x - 1, y - 1, 4, 2); for (let r = 0; r < 4 + big; r++) { at(OUTLINE, x - 1, y + r, 4 - (r >> 1)); at(r ? '#ffffff' : trimOf('twins', '#d8c8a8'), x, y + r, 2 - (r > 2 ? 1 : 0)); }
  }
  if (has('grumble')) for (const lift of [0, 4]) for (let n = 0; n < 8 + big * 2; n++) {      // Stoßzähne unter dem Bugspriet
    const x = bow[0] - 1 - lift + n, y = bow[1] + 6 + lift - Math.round((n / 4) ** 2 * .8); at(OUTLINE, x, y - 1, 1, 4 - (n >> 3)); at(n > 5 ? trimOf('grumble', '#fbf3dc') : '#fbf3dc', x, y, 1, 2 - (n >> 3));
  }
  if (has('lantern')) { const [x, y] = prow; at(OUTLINE, x - 1, y, 1, 2); at('rgba(255, 236, 130, .3)', x - 4, y + 1, 8, 7); at(OUTLINE, x - 3, y + 2, 6, 5); at(trimOf('lantern', '#ffb52e'), x - 2, y + 2, 4, 5); at('#fff6c0', x - 1, y + 3, 2, 3); }
  if (has('last')) trophySkull(p, o + mast[0], t + mast[1] + (big ? 4 : 5));
}
// Schädel mit Hörnern, x = Mitte
function trophySkull(p, x, y) {
  const horn = trimOf('last', '#c8a45a');
  for (const side of [-1, 1]) for (let n = 0; n < 5; n++) { p(OUTLINE, x + side * (4 + n) - 1, y - n - 1, 3, 3); }
  for (const side of [-1, 1]) for (let n = 0; n < 5; n++) p(horn, x + side * (4 + n), y - n, 1, 2);
  p(OUTLINE, x - 5, y - 1, 11, 7); p(OUTLINE, x - 3, y + 5, 7, 4); p('#fffaea', x - 4, y, 9, 5); p('#fffaea', x - 2, y + 5, 5, 2); p('#d8d0b8', x - 4, y + 4, 9); p('#d02030', x - 3, y + 2, 2, 2); p('#d02030', x + 2, y + 2, 2, 2); p(OUTLINE, x - 1, y + 6); p(OUTLINE, x + 1, y + 6);
}
function trophiesFront(p, { x, half, top, bottom, mast, lamp = .28 }, fromBehind) {
  const has = id => game.lords[id].stars, both = (c, dx, y, w, h = 1) => { p(c, x + dx, y, w, h); p(c, x - dx - w, y, w, h); }, hull = bottom - top;
  if (has('storm') && fromBehind) for (let n = -2; n <= 2; n++) { const high = 8 - Math.abs(n) * 2; p(OUTLINE, x + n * 3 - 1, top + 5 - high, 3, high); p(n % 2 ? trimOf('storm', '#c89a2a') : '#ffe14d', x + n * 3, top + 6 - high, 1, high - 1); }
  if (has('anvil')) for (const y of [.45, .65]) { both(OUTLINE, half - 5, top + Math.round(hull * y) - 1, 4, 5); both('#8d9a8c', half - 4, top + Math.round(hull * y), 3, 3); both('#d2dac6', half - 4, top + Math.round(hull * y), 2); }
  if (has('tow')) for (let n = 0; n < hull * .7; n++) { const dx = Math.round(Math.sin(n * .8) * 1.5); p(OUTLINE, x - half - 2 + dx, top + 2 + n, 5); p(n % 3 ? '#b03a52' : '#e86a70', x - half - 1 + dx, top + 2 + n, 3); if (n % 3 === 1) p(trimOf('tow', '#ffd0b8'), x - half + dx, top + 2 + n); }
  if (has('twins')) for (let c = 2; c < half - 2; c += 4) { both(OUTLINE, c - 1, top + Math.round(hull * .35), 4, 5); both('#ffffff', c, top + Math.round(hull * .35) + 1, 2, 2); both('#ffffff', c, top + Math.round(hull * .35) + 3, 1); }
  if (has('grumble') && !fromBehind) for (let n = 0; n < 8; n++) { both(OUTLINE, 3 + (n >> 1), top + Math.round(hull * .55) + n, 4 - (n >> 2)); both(n > 5 ? trimOf('grumble', '#fbf3dc') : '#fbf3dc', 4 + (n >> 1), top + Math.round(hull * .55) + n, 2 - (n >> 2)); }
  if (has('lantern') && !fromBehind) { const y = top + Math.round(hull * lamp); p('rgba(255, 236, 130, .3)', x - 5, y - 2, 10, 9); p(OUTLINE, x - 3, y - 1, 6, 7); p(trimOf('lantern', '#ffb52e'), x - 2, y, 4, 5); p('#fff6c0', x - 1, y + 1, 2, 3); }
  if (has('last')) trophySkull(p, x, Math.max(4, mast + 5));
}
tune('shipLook', look => game && LORD_IDS.some(id => game.lords[id].stars) ? { ...look, extra: trophiesSide, extraFront: trophiesFront } : look);
function trophyShipPicture() {
  const c = copyCanvas(shipArts.player[game.shipLevel].side, 'trophyShip');
  return c;
}
