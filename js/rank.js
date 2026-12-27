// ---------- Kopfgeld als Rang: vom Rookie bis zum King of the Pirates ----------
// game.rank = höchster erreichter Rang (Nummer in RANKS), er sinkt nie. Andere Dateien lesen ihn nur als (game.rank || 0).
// Kopfgeld des Captains = 10.000 * K ^ 1,5 + Taten, K = seine ATK ohne Waffe + ein Zehntel der übrigen Crew. Auch das sinkt nie.
// game.fame = Kopfgeld aus Taten · game.bestBounty = höchstes bisher · game.famous = Taten, die nur einmal zählen: ['treasure', '<Legende>:beaten', ...]
// game.deeds = die letzten Taten, neueste zuerst: [{ kind, text, amount }], kind aus HEADLINES · game.rankNews: Aufstieg, den der Spieler noch nicht gesehen hat (alter Rang)
// Andere Dateien können über tune('rankGifts', (lines, rank) => ...) eigene Zeilen zu dem ergänzen, was ein Rang freischaltet.
const RANKS = [
  { name: 'Rookie', from: 0, gifts: [], talk: '' },
  { name: 'Troublemaker', from: 5e6, gifts: ['Notables: now and then, somebody much stronger than the others waits under People for hire.'], talk: 'They spelled your name right. Almost.' },
  { name: 'Notorious Pirate', from: 35e6, gifts: ['Three of four shops now sell a weapon.'], talk: 'My mother sent me your poster. She is not amused.' },
  { name: 'Supernova', from: 100e6, gifts: ['Notables come twice as often.'], talk: 'Whole harbors go quiet when we land.' },
  { name: 'Sea Terror', from: 300e6, gifts: ['More weapons in shops are rare and have a name of their own.'], talk: 'Children play "us against the marines" now. We win.' },
  { name: 'Warlord', from: 700e6, gifts: ['Notables always bring Haki.'], talk: 'I slept badly. Somebody kept saluting at my door.' },
  { name: 'Emperor\'s Rival', from: 1.8e9, gifts: ['When you beat an Emperor, the strongest commander asks to join you.'], talk: 'The Emperors asked for our poster. All of them.' },
  { name: 'Emperor', from: 3e9, gifts: ['Notables bring two kinds of Haki.', 'Most weapons in shops are rare.'], talk: 'So this is what the top of the world smells like. Fish.' },
  { name: 'King of the Pirates', from: 6e9, gifts: ['Every shop sells a rare weapon.'], talk: 'Remember the first day? One small ship, and you.' },
];
// Kopfgeld je Tat. ship gilt für Gegner, die mindestens halb so stark sind wie man selbst, siehe deedStrength.
// Inseln zählen immer voll, denn jede lässt sich nur einmal einnehmen. flag: freie Insel, auf der man nur die Flagge hisst.
const DEED_FAME = {
  ocean: { ship: .5e6, island: 2e6, flag: .2e6 },
  grand: { ship: 4e6, island: 15e6, flag: 2e6 },
  newWorld: { ship: 12e6, island: 30e6, flag: 5e6 },
};
const MARINE_FAME = 1.5;             // die Marine nimmt es persönlich
const EMPEROR_FAME = [400e6, 600e6, 800e6, 1200e6], TREASURE_FAME = 1500e6;      // Kaiser von Westen nach Osten
const LEGEND_FAME = { met: .01, joined: .05, beaten: .1 };      // Anteil am Kopfgeld der Legende ...
const LEGEND_FAME_LIMITS = [2e6, 200e6];                   // ... und Grenzen dafür
const PLAYER_BOUNTY_BASE = 10000, CREW_FAME_SHARE = .1;
const DEEDS_MAX = 3, DEED_TEXT = 90;
// Spielstände ohne Rang: so viel hat man ungefähr gesammelt, wenn man ein Gebiet erreicht
const FAME_ON_ARRIVAL = { ocean: 0, grand: 25e6, newWorld: 200e6 };

// Je Rang (Rookie zuerst)
const NOTABLE_CHANCE = [0, .1, .1, .2, .2, .2, .2, .2, .2];           // so viele der neuen Leute kommen wegen des Kopfgelds
const NOTABLE_ATK = [1, 1.5, 1.5, 1.5, 1.5, 1.25, 1.25, 1, 1];        // so viel stärker als andere dort, dazu das Haki
const NOTABLE_HAKI = [0, 0, 0, 0, 0, 1, 1, 2, 2];
const DEALER_CHANCE = [0, 0, .75, .75, .75, .75, .75, .75, 1];        // so viele Shops haben eine Waffe, siehe auch SHOP_WEAPON_CHANCE
const DEALER_RARE = [0, 0, 0, 0, .3, .3, .3, .6, 1];
const COMMANDER_RANK = 6;            // ab hier will ein Kommandeur jedes besiegten Kaisers mitkommen
const DIVISION_PLACES = [1, 1, 1, 2, 2, 3, 3, 3, 3];                  // Divisions baut js/divisions.js. Der erste Platz ist von Anfang an da.
// Marinejäger ab der Grand Line: mindestens dieser Anteil der eigenen ATK. In den vier Ozeanen bleibt alles beim Alten.
const HUNTER_SHARE = [0, .35, .45, .55, .6, .65, .7, .75, .8], HUNTER_LUCK = [.9, 1];
const HUNTER_PAUSE = [1, 1, .95, .9, .9, .85, .8, .75, .7];           // Zeit zwischen zwei Überfällen
const HUNTER_TITLES = [[5, 'Vice Admiral'], [3, 'Marine Captain']];   // [ab Rang, Titel]
const HUNTER_LEADER = .4, HUNTER_LESSON = 1.5;                        // Anteil des Anführers · so viel mal mehr als von Wildlife lernt man (ab 8 wie beim Seekönig wächst die Crew ohne Ende)

function rankDangers(rank) {
  if (!rank) return [];
  const [, title] = HUNTER_TITLES.find(([from]) => rank >= from) || [];
  return [`Beyond the four oceans, marine hunters have about ${Math.round(HUNTER_SHARE[rank] * 100)}% of your ATK or more${HUNTER_PAUSE[rank] < 1 ? ', and they come more often' : ''}.`,
    ...(title ? [`${title}s now hunt you by name. You can still escape.`] : [])];
}
// Weitere Divisions nur versprechen, wenn es sie im Spiel schon gibt (DIVISIONS_MAX aus js/divisions.js)
function rankGifts(rank) {
  const places = DIVISION_PLACES[rank], more = places > DIVISION_PLACES[rank - 1] && typeof DIVISIONS_MAX !== 'undefined' && DIVISIONS_MAX >= places;
  return tuned('rankGifts', [...(more ? [`You can lead a ${places === 2 ? 'second' : 'third'} Division.`] : []), ...RANKS[rank].gifts], rank);
}

// ---------- Regeln ----------
const rankFor = bounty => RANKS.filter(({ from }) => bounty >= from).length - 1;
const isPlayer = person => !!game && person === game.crew.members[0];
const rankTitle = rank => { const { name } = RANKS[rank]; return `${name.startsWith('King') ? 'the' : name.startsWith('E') ? 'an' : 'a'} ${name}`; };
const plainNumber = n => n.toLocaleString('en-US');
const roundFame = n => { const step = 10 ** Math.max(4, Math.floor(Math.log10(Math.max(1, n))) - 1); return Math.round(n / step) * step; };
// Ohne die Waffe, sonst ließe sie sich zum Angeben herumreichen
function playerBounty({ crew: { members: [captain, ...others], deckhands }, fame }) {
  const known = fullAtk({ ...captain, weapon: null }) + CREW_FAME_SHARE * (sumAtk(others) + deckhands.atk);
  return roundFame(PLAYER_BOUNTY_BASE * known ** BOUNTY_EXPONENT) + fame;
}
const ownBounty = () => Math.max(game.bestBounty, playerBounty(game));
tune('bounty', (bounty, person) => isPlayer(person) ? ownBounty() : bounty);

// Wie sehr ein Sieg zählt: unter halber eigener Stärke schnell fast nichts, stärkere Gegner bis zum Anderthalbfachen
const deedStrength = strength => Math.min(1, strength * 2) ** 2 * Math.max(1, Math.min(1.5, strength));

// Trägt eine Tat ein und gibt zurück, um wie viel das Kopfgeld steigt (0 = zu klein)
function addDeed(kind, text, fame) {
  const amount = roundFame(fame);
  if (!amount) return 0;
  game.bestBounty = (game.wanted ? ownBounty() : 0) + amount;
  game.fame += amount;
  game.deeds = [{ kind, text: text.slice(0, DEED_TEXT), amount }, ...game.deeds].slice(0, DEEDS_MAX);
  unsaved = true;
  updateHud();
  if (!$('crewPanel').hidden) showCrew(game);
  return amount;
}
const deedLine = ({ text, amount }) => `+${plainNumber(amount)} for ${text}`;

// Verteidigte Inseln und Jäger zählen nicht, sie kämen sonst endlos wieder
on('win', ({ place, enemy, view, defended, strength }) => {
  if (defended || place.hunter) return;
  const marine = enemy.faction === 'marines', fame = DEED_FAME[place.crew ? hereArea() : islandArea(place)], times = marine ? MARINE_FAME : 1;
  const [kind, text, value] = enemy.faction === 'emperor' ? ['emperor', `beating the Emperor ${enemy.crew[0].name}`, EMPEROR_FAME[Math.max(0, EMPERORS.findIndex(e => e.name === enemy.crew[0].name))]]
    : place.crew ? ['ship', `beating the ${enemy.name}`, fame.ship * times * deedStrength(strength)]
    : [marine ? 'base' : 'island', marine ? `taking the marine base on ${place.name}` : `taking ${place.name} from pirates`, fame.island * times];
  const amount = addDeed(kind, text, value);
  const line = amount ? element('p', 'deed', `Your bounty: ${deedLine({ text, amount })}`) : element('p', 'label', 'They were too weak to raise your bounty.');
  view.querySelector('.battleResult')?.after(line);
});
on('flagRaised', island => {
  const amount = addDeed('island', `raising your flag on ${island.name}`, DEED_FAME[islandArea(island)].flag);
  if (amount) showToast(`Your bounty rises by ${plainNumber(amount)}.`);
});
on('deal', () => {
  if (!game.treasure || game.famous.includes('treasure')) return;
  game.famous.push('treasure');
  addDeed('treasure', 'finding the great treasure', TREASURE_FAME);
});
on('legend', ({ person, what }) => {
  const id = `${person.legend}:${what}`;
  if (!LEGEND_FAME[what] || game.famous.includes(id)) return;
  game.famous.push(id);
  const [min, max] = LEGEND_FAME_LIMITS, text = `${{ met: 'meeting', joined: 'winning over', beaten: 'beating' }[what]} the legend ${person.name}`;
  const amount = addDeed('legend', text, Math.max(min, Math.min(max, bountyOf(person) * LEGEND_FAME[what])));
  if (!$('dialog').open) showToast(`Your bounty: ${deedLine({ text, amount })}`, 6000);
});

// ---------- Spielstand ----------
// Ältere Spielstände: aus dem, was man noch sehen kann. Hier gibt es noch kein game, deshalb nur mit g rechnen.
function estimateFame(g) {
  const sea = world[key(g.ship.x, g.ship.y)] === OCEAN ? 'ocean' : seaAt(g.ship.x) === 1 ? 'newWorld' : 'grand';
  const taken = g.islands.filter(i => i.visited && islandArea(i) === sea && (i.own || !i.enemy));
  const fallen = g.islands.filter(i => i.red).sort((a, b) => a.x - b.x)
    .reduce((sum, i, n) => sum + (i.visited && i.emperorDue === undefined && i.enemy?.faction !== 'emperor' ? EMPEROR_FAME[n] || 0 : 0), 0);
  return roundFame(FAME_ON_ARRIVAL[sea] + taken.length * DEED_FAME[sea][sea === 'newWorld' ? 'island' : 'flag'] + fallen + (g.treasure ? TREASURE_FAME : 0));
}
on('game', g => {
  g.deeds ??= [];
  g.famous ??= g.treasure ? ['treasure'] : [];
  g.fame ??= estimateFame(g);
  g.bestBounty ??= g.wanted ? Math.max(atkBounty(g.crew.members[0]), playerBounty(g)) : 0;
  if (g.rank !== undefined) return;
  g.rank = g.wanted ? rankFor(g.bestBounty) : 0;
  if (g.rank) g.rankNews = 0;        // ein Fenster für alles zusammen
});
saveChecks.push((g, { num, text, list }) => !!RANKS[g.rank] && (g.rankNews === undefined || !!RANKS[g.rankNews]) && num(g.fame) && num(g.bestBounty)
  && list(g.famous) && g.famous.every(text) && list(g.deeds) && g.deeds.length <= DEEDS_MAX
  && g.deeds.every(d => !!d && text(d.text) && d.text.length <= DEED_TEXT && num(d.amount) && Object.hasOwn(HEADLINES, d.kind)));

// ---------- Was ein Rang bringt ----------
const rankNow = () => game?.rank || 0;         // beim Laden und Anlegen eines Spiels gibt es noch kein game

tune('newPerson', (person, island) => Math.random() < NOTABLE_CHANCE[rankNow()] ? makeNotable(island, person.role) : person);
function makeNotable(island, role) {
  const rank = rankNow(), [min, max] = islandAtkRange(island), times = NOTABLE_ATK[rank];
  const fighter = randomFighter(islandArea(island), [Math.round((min + max) / 2 * times), Math.round(max * times)]);
  for (const haki of Math.random() < .5 ? ['armament', 'observation'] : ['observation', 'armament'])
    if (fighter.haki.length < NOTABLE_HAKI[rank] && !fighter.haki.includes(haki)) fighter.haki.push(haki);
  return { ...fighter, role, price: hirePrice(fullAtk(fighter)), notable: rank };
}
tune('shopWeapon', (offer, island) => {
  const rank = rankNow(), area = islandArea(island), extra = (DEALER_CHANCE[rank] - SHOP_WEAPON_CHANCE) / (1 - SHOP_WEAPON_CHANCE);
  if (!island.services.includes('shop') || !DEALER_CHANCE[rank]) return offer;
  const found = !offer && Math.random() < extra;
  offer ||= found ? randomWeapon(area) : null;
  if (!offer) return null;
  if (offer.weapon.rare || Math.random() >= DEALER_RARE[rank]) return found ? { ...offer, rank } : offer;
  const weapon = { name: pick(RARE_WEAPON_NAMES), atk: offer.weapon.atk * RARE_WEAPON_ATK, rare: true };
  return { weapon, price: weaponPrice(area, weapon), rank };
});
tune('joiners', (people, enemy) => enemy.faction === 'emperor' && rankNow() >= COMMANDER_RANK ? [enemy.crew.slice(1).reduce((a, b) => fullAtk(b) > fullAtk(a) ? b : a)] : people);
tune('divisionPlaces', () => DIVISION_PLACES[rankNow()]);

// Im Inselfenster steht dabei, was es nur wegen des Rangs gibt
tune('service', (content, service, island) => {
  if (service === 'people') {
    const rows = content.filter(row => row.className === 'person');
    island.people.forEach((person, n) => { if (person.notable) rows[n]?.querySelector('.personName')?.append(element('div', 'fresh notable', `Notable: came to meet ${rankTitle(person.notable)}`)); });
  }
  if (service === 'shop' && island.shopWeapon?.rank) content.unshift(element('p', 'fresh', `"I keep this one for ${rankTitle(island.shopWeapon.rank)}," whispers the dealer.`));
  return content;
});

// ---------- Marinejäger ----------
tune('huntPause', ms => tileAt(game.ship) === OCEAN ? ms : Math.round(ms * HUNTER_PAUSE[rankNow()]));
tune('hunter', ship => {
  const rank = rankNow(), [low, high] = HUNTER_LUCK, wanted = crewAtk() * HUNTER_SHARE[rank] * (low + (high - low) * Math.random());
  const [leader, ...others] = ship.crew, title = HUNTER_TITLES.find(([from]) => rank >= from)?.[1];
  if (!isDeadly(ship) || sumAtk(ship.crew) >= wanted) return ship;
  const setAtk = (member, full, haki) => {
    member.haki = [...new Set([...haki, ...member.haki])];
    member.atk = Math.max(1, Math.round((full - (member.fruit ? FRUITS[member.fruit].atk : 0)) / 2 ** member.haki.length));
  };
  const lead = !others.length ? wanted : title ? HUNTER_LEADER * wanted : fullAtk(leader) / sumAtk(ship.crew) * wanted, scale = (wanted - lead) / sumAtk(others);
  for (const member of others) setAtk(member, fullAtk(member) * scale, []);
  setAtk(leader, lead, title === 'Vice Admiral' ? ['armament', 'observation'] : title ? ['armament'] : []);
  if (title) { ship.title = title; leader.name = `${title} ${leader.name}`; }
  ship.elite = true;
  return ship;
});
tune('huntText', (text, ship) => ship.title ? `${text}${ship.crew[0].name} leads them, sent to catch ${rankTitle(rankNow())}. ` : text);
// Verstärkte Jäger dürfen keine Quelle für ATK sein, sonst wäre gejagt zu werden das beste Training
tune('battleGain', (gain, place, share) => place.elite ? () => train(wildlifeGain(defenseAtk(place)) * HUNTER_LESSON * share) : gain);

// ---------- Aufstieg ----------
const HEADLINES = {
  ship: () => 'Panic at sea!', island: ({ name }) => `Where will ${name} strike next?`, base: () => 'Marine base lost!', legend: () => 'Two legends meet!',
  emperor: () => 'An Emperor falls!', treasure: () => 'The great treasure is found!',
};
function checkRank() {
  const rank = rankFor(bountyOf(game.crew.members[0])), before = game.rankNews ?? game.rank;
  if (rank <= game.rank && game.rankNews === undefined || !quietNow()) return;
  delete game.rankNews;
  if (rank > game.rank) { game.rank = rank; emit('rank', rank); }
  const news = welcomeRank();
  releaseKeys();
  afterDeal();
  showRise(before, news);
}
// Was sofort zu sehen ist: Shops, die man kennt, werden neu beliefert, und jemand wartet schon
function welcomeRank() {
  const known = game.islands.filter(i => i.visited && i.services && !i.enemy && inMySea(i)), here = placeUnderShip(), news = [];
  const shops = known.filter(i => i.services.includes('shop') && !i.shopWeapon);
  shops.forEach(stockWeapon);
  const stocked = shops.filter(i => i.shopWeapon).length;
  if (stocked) news.push(`${plural(stocked, 'shop')} you know ${stocked === 1 ? 'has' : 'have'} a new weapon for sale.`);
  const free = known.filter(i => i !== here && i.services.includes('people') && i.people.length < maxPeople(i));
  if (free.length) {
    const island = pick(free);
    island.people.push(makeNotable(island, randomRole()));
    island.newPeople = (island.newPeople || 0) + 1;
    news.push(`A notable already waits for you on ${island.name}.`);
  }
  return news;
}
const titledList = (title, className, lines) => lines.length ? [element('b', '', title), rankList(className, lines)] : [];
function rankList(className, lines) {
  const list = element('ul', `rankList ${className}`);
  list.append(...lines.map(line => element('li', '', line)));
  return list;
}
function showRise(before, news) {
  const { rank, crew, deeds: [deed] } = game, captain = crew.members[0];
  const gained = RANKS.map((_, n) => n).filter(n => n > before && n <= rank), view = element('div', 'rise'), paper = element('div', 'newspaper');
  paper.append(element('div', 'paperName', 'The Morning Gull'), element('div', 'paperHead', deed ? HEADLINES[deed.kind](crew) : `Who are the ${crew.name}?`),
    element('div', 'paperText', deed ? `Captain ${captain.name} is wanted for ${deed.text.replace('your flag', 'a flag')}.` : `Everybody talks about Captain ${captain.name}.`));
  // Der alte Steckbrief hängt noch da, der neue wird darübergenagelt
  const wall = element('div', 'posterWall'), old = element('div', 'poster oldPoster'), fresh = posterView(captain, { captain: true });
  old.append(element('div', 'posterWanted', 'WANTED'));
  wall.append(old, fresh, element('div', 'rankStamp', RANKS[rank].name));
  const mate = crew.members.length > 1 ? pick(crew.members.slice(1)).name : 'an old sailor';
  view.append(paper, wall, ...titledList('New for you', 'gain', [...gained.flatMap(rankGifts), ...news]), ...titledList('The marines answer', 'danger', rankDangers(rank)),
    element('p', 'dockTalk', `"${RANKS[rank].talk}" (${mate})`), element('p', 'label', nextRankText()));
  playSound('win');
  ask({ title: `You are ${rankTitle(rank)} now!`, content: view, buttons: [{ label: 'Set sail' }, { label: 'Show the crew', action: () => showCrew(game) }] });
  // Die Summe zählt hoch
  const sum = fresh.querySelector('.posterBounty'), end = bountyOf(captain), start = performance.now();
  if (calmMotion.matches || !sum) return;
  (function count() {
    const t = Math.max(0, Math.min(1, (performance.now() - start - 500) / 1100));
    sum.textContent = formatBerry(t < 1 ? Math.round(end * (.5 + t / 2) / 1e4) * 1e4 : end);
    if (t < 1 && sum.isConnected) requestAnimationFrame(count);
  })();
}
on('idle', checkRank);

// ---------- Anzeige: Steckbrief, Crew-Fenster und oben rechts ----------
const nextRankText = () => { const next = RANKS[game.rank + 1]; return next ? `Next: ${next.name} at ${plainNumber(next.from)}` : 'There is no higher rank.'; };
function rankBar() {
  const { from } = RANKS[game.rank], next = RANKS[game.rank + 1], text = element('p', 'label', nextRankText());
  if (!next) return [text];
  const bar = element('div', 'trainingBar'), fill = element('div');
  fill.style.width = Math.max(0, Math.min(100, (bountyOf(game.crew.members[0]) - from) / (next.from - from) * 100)) + '%';
  bar.append(fill);
  return [bar, text];
}
tune('poster', (poster, person) => {
  if (!isPlayer(person)) return poster;
  poster.classList.add('ofRank' + game.rank);
  poster.querySelector('.posterName')?.after(element('div', 'posterRank', RANKS[game.rank].name));
  return poster;
});
tune('posterWindow', (view, person) => {
  if (!isPlayer(person)) return view;
  const box = element('div', 'ownPoster');
  box.append(view, element('p', 'label', nextRankText()));
  return box;
});

const rankBox = element('div', 'rank');
$('crewStats').after(rankBox);
let rankOpen = false;                // bleibt offen, wenn das Fenster neu aufgebaut wird
on('crewWindow', () => {
  const { rank, deeds } = game, bounty = bountyOf(game.crew.members[0]), next = RANKS[rank + 1], parts = [element('div', 'label', 'Your bounty')];
  if (!bounty) parts.push(element('p', '', 'None yet. Win a fight, and the marines print your first wanted poster.'));
  else {
    const head = element('div', 'personHead');
    head.append(element('b', 'rankName', RANKS[rank].name), element('b', 'rankBounty', plainNumber(bounty)));
    parts.push(head, ...rankBar());
    const all = sumBounty(tuned('crewPeople', game.crew.members));
    if (all > bounty) parts.push(element('p', 'label', `Your whole crew together: ${plainNumber(all)}`));
  }
  const more = element('details'), title = element('summary', '', 'What ranks do');
  more.open = rankOpen;
  title.onclick = () => { rankOpen = !more.open; };
  more.append(title, element('p', '', 'Your bounty rises with your ATK, a little with the ATK of your crew, and most of all with your deeds. It never falls.'),
    ...titledList('Unlocked', 'gain', RANKS.slice(1, rank + 1).flatMap((_, n) => rankGifts(n + 1))), ...titledList('In return', 'danger', rankDangers(rank)),
    ...(next ? titledList(`As ${rankTitle(rank + 1)}`, 'gain', rankGifts(rank + 1)) : []));
  more.hidden = !shows('ranks');
  rankBox.replaceChildren(...parts, ...deeds.map(deed => element('p', 'deed', deedLine(deed))), more);
});
on('hud', () => {
  if (!game.wanted) return;
  game.bestBounty = ownBounty();
  $('hudCaptain').append(element('div', 'bounty', `${RANKS[game.rank].name} · ${plainNumber(game.bestBounty)}`));
});
