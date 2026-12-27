// ---------- Who Stays Ashore: die eigene Stadt lebt von Leuten, die man kennt ----------
// game.shore = { charter, residents, waiting, masters, auto, merchantIn, mapSold }
//   charter: Art der Stadt, Schlüssel aus CHARTERS, oder null, solange nichts gewählt ist
//   residents: wer dort wohnt. Besiegte Captains bleiben für immer (from = ihre alte Bande), Legenden (legend) können an Bord kommen
//   waiting: eigene Leute (mate), die dort auf einen Platz warten (js/waiting.js)
//   masters: { Gebäude: Person }, Leute aus der Crew, die ein Gebäude leiten und solange an Bord fehlen
//   auto: besiegte Captains siedeln sich ohne Nachfrage an · merchantIn: ms Spielzeit, bis am Free Port wieder ein Händler liegt · mapSold: Schatzkarte im Black Market ist weg
// Beim Wechsel ins nächste Meer reist die Liste ohne Stadt mit: siehe on('leaveTown'). game.oldHomes[n].folk = Gesichter derer, die dort geblieben sind.
// Alle gehören über tune('ownPeople') zu den eigenen Leuten: Früchte, Waffen und Legenden gibt es dadurch weiter nur einmal.
const RESIDENTS_NEEDED = [3, 6, 10];         // so viele angesiedelte Leute braucht Stufe 1, 2 und 3 eines Gebäudes, Crew und Legenden zählen nicht. Was schon steht, bleibt immer.
const RESIDENTS_MAX = 30;                    // danach fragt niemand mehr, eigene Leute und Legenden passen trotzdem immer hinein
const RESIDENTS_COME = 3, FACES_LEFT = 12;   // so viele Bewohner ziehen mit ins nächste Meer · so viele Gesichter behält eine alte Stadt
const HARBOR_MERCHANT_MS = 6 * 60e3, HARBOR_MAP_PRICE = 1.5;      // Preis der Karte wie beim Händlerboot
const MASTER_DISCOUNT = .1, MASTER_LUCK = .5, MELT_SHARE = .2;    // Anteil am Ladenpreis beim Einschmelzen
const CHARTERS = {
  freeport: { name: 'Free Port', text: `A merchant boat lies in your harbor every ${HARBOR_MERCHANT_MS / 60e3} minutes.` },
  fortress: { name: 'Fortress', text: 'Attackers are no stronger here than elsewhere, and do not pick your town more often.' },
  haven: { name: 'Pirate Haven', text: 'One more offer in the Black Market. Beaten captains can bring their strongest mate along.' },
};
// Was ein Master bringt. fits: wer das kann. Der letzte Eintrag ist für alle, auf die keiner davor passt. Legenden können alles, was in ihrem Gebäude geht.
const MASTER_WORK = {
  tavern: [
    { id: 'notables', fits: m => m.role === 'cook', wants: 'Cook', text: () => 'About every second guest is a notable.' },
    { id: 'kin', fits: m => !!m.role && m.role !== 'cook', wants: 'any other role', text: m => `About every second guest is ${/^[AEIOU]/.test(ROLES[m.role].name) ? 'an' : 'a'} ${ROLES[m.role].name}, too.` },
    { id: 'haggle', text: () => `Guests cost ${MASTER_DISCOUNT * 100}% less.` },
  ],
  market: [
    { id: 'maps', fits: m => m.role === 'archaeologist', wants: 'Archaeologist', text: () => 'A treasure map with every new set of offers.' },
    { id: 'fruits', fits: m => !!m.fruit, wants: 'Devil Fruit user', text: () => 'At least two offers are Devil Fruits.' },
    { id: 'bargains', text: () => `Everything costs ${MASTER_DISCOUNT * 100}% less.` },
  ],
  shipyard: [
    { id: 'wright', fits: m => m.role === 'shipwright', wants: 'Shipwright', text: () => `Still makes ship upgrades and rooms ${SHIPWRIGHT_DISCOUNT * 100}% cheaper, as if aboard.` },
    { id: 'repairs', text: () => 'Repairs of your Divisions take half the time.' },
  ],
  forge: [
    { id: 'blackened', fits: m => !!m.haki?.includes('armament'), wants: 'Armament Haki', text: () => 'Your weapons can hurt Logia users: a counter for your crew and your Divisions.' },
    { id: 'melting', text: () => 'Melts down plain weapons you do not need.' },
  ],
};
function masterWork(type, person) {
  const jobs = MASTER_WORK[type], fitting = jobs.filter(job => job.fits?.(person));
  if (person.legend) return jobs.filter(job => !job.fits || fitting.includes(job) || job.id !== 'kin');
  return fitting.length ? fitting : [jobs.at(-1)];
}

// ---------- Spielstand ----------
const newShore = () => ({ charter: null, residents: [], waiting: [], masters: {}, auto: false, merchantIn: 0, mapSold: false });
const shorePeople = g => g.shore ? [...Object.values(g.shore.masters), ...g.shore.residents, ...(g.shore.waiting || [])] : [];
const isSettler = person => !person.legend && !person.mate;      // bleibt für immer
on('game', g => {
  g.shore ??= newShore();
  if (g.shore.waiting) return;      // bis 0.076 wohnten eigene Leute zwischen den Bewohnern
  g.shore.waiting = g.shore.residents.filter(p => p.mate);
  g.shore.residents = g.shore.residents.filter(p => !p.mate);
});
saveChecks.push((g, { num, text, list, people }) => {
  const { shore, oldHomes } = g;
  return !!shore && (shore.charter === null || Object.hasOwn(CHARTERS, shore.charter)) && people(shore.residents) && people(shore.waiting) && shore.waiting.every(p => p.mate === true) && shore.residents.filter(isSettler).length <= RESIDENTS_MAX
    && shore.residents.every(p => p.from === undefined || text(p.from)) && !!shore.masters && !list(shore.masters) && Object.keys(shore.masters).every(type => Object.hasOwn(TOWN, type)) && people(Object.values(shore.masters))
    && [shore.auto, shore.mapSold].every(b => typeof b === 'boolean') && num(shore.merchantIn) && oldHomes.every(t => t.folk === undefined || people(t.folk) && t.folk.length <= FACES_LEFT);
});
tune('ownPeople', (people, g) => [...people, ...shorePeople(g)]);
tune('students', (people, g) => [...people, ...shorePeople(g).filter(p => !g.shore.residents.includes(p) || !isSettler(p))]);      // nur wer einmal zur Crew gehörte, hat etwas gelernt
tune('crewPeople', people => [...people, ...Object.values(game.shore.masters)]);

// ---------- Regeln ----------
const shoreCount = () => game.shore.residents.filter(isSettler).length;
const settlersFull = () => game.shore.residents.filter(isSettler).length >= RESIDENTS_MAX;
const residentsNeeded = level => RESIDENTS_NEEDED[level - 1] || 0;
tune('townReady', (ready, level) => ready && shoreCount() >= residentsNeeded(level));
const masterDoes = id => homeIsOpen() && Object.entries(game.shore.masters).some(([type, person]) => townLevel(type) && masterWork(type, person).some(job => job.id === id));

function settleDown(person, from) {
  const { name, atk, role = null, haki = [], fruit = null, power } = person;
  dropWeapon(person);
  game.shore.residents.push({ name, atk, role, haki, fruit, ...(power && { power }), from });
}
const goAshore = person => { person.mate = true; game.shore.waiting.push(person); };
// Nimmt jemanden aus der Stadt heraus, egal wo er dort steckt
function leaveShore(person) {
  const { shore } = game;
  shore.residents = shore.residents.filter(p => p !== person);
  shore.waiting = shore.waiting.filter(p => p !== person);
  for (const type of Object.keys(shore.masters)) if (shore.masters[type] === person) delete shore.masters[type];
}
function comeAboard(person) {
  if (isSettler(person) && !Object.values(game.shore.masters).includes(person) || !shorePeople(game).includes(person) || !mayBoard(person)) return;
  leaveShore(person);
  delete person.mate;
  game.crew.members.push(person);
  showToast(`${person.name} is back aboard!`);
  afterDeal();
}
// Der Captain bleibt an Bord, wer im Dojo ist auch, und einer muss noch kämpfen können
const masterCandidates = () => [...(fighters().length > 1 ? postable() : []), ...game.shore.residents.filter(p => !isSettler(p)), ...game.shore.waiting];
function appointMaster(type, person) {
  if (!townLevel(type) || !masterCandidates().includes(person)) return;
  const { masters } = game.shore, before = masters[type];
  if (game.crew.members.includes(person)) game.crew.members = game.crew.members.filter(m => m !== person);
  else leaveShore(person);
  delete person.mate;
  masters[type] = person;
  if (before && mayBoard(before)) game.crew.members.push(before);
  else if (before) goAshore(before);
  playSound('magic');
  showToast(`${person.name} now runs the ${TOWN[type].name}.${before ? ` ${before.name} is ${before.mate ? 'waiting in town' : 'back aboard'}.` : ''}`);
  afterDeal();
}
function relieveMaster(type) {
  const person = game.shore.masters[type];
  if (!person) return;
  if (mayBoard(person)) return comeAboard(person);
  leaveShore(person);
  goAshore(person);
  afterDeal();
}
function askToSendAway(person) {
  releaseKeys();
  ask({
    title: `Send ${person.name} away?`, text: `They leave ${game.home?.name || 'you'} for good.${person.power ? ` The ${POWERS[person.power].name} Fruit will turn up in a shop again.` : ''}`,
    buttons: [{ label: 'Yes, send them away', action: () => { leaveShore(person); afterDeal(); } }, { label: 'No, they can stay' }],
  });
}

// ---------- Nach einem Sieg: der Captain könnte bleiben ----------
// Pirate Haven: auch der Stärkste aus seiner Bande
function maySettle(person, { crew, faction }) {
  if (!game.home || settlersFull() || ['marines', 'emperor'].includes(faction)) return false;
  return person === crew[0] || game.shore.charter === 'haven' && crew.length > 1 && person === crew.slice(1).reduce((a, b) => fullAtk(b) > fullAtk(a) ? b : a);
}
// Eine Frucht mit Namen wäre mit ihm gebunden, darüber entscheidet immer der Spieler
tune('otherChoices', (choices, person, enemy, wantsToJoin) => maySettle(person, enemy) ? [...choices, {
  label: `Settle in ${game.home.name}`, result: `Lives in ${game.home.name} now.${weaponKept(person)}`, atOnce: game.shore.auto && !wantsToJoin && !person.power,
  add: p => settleDown(p, enemy.name),
}] : choices);
tune('otherBox', (rows, open, draw) => {
  if (!rows.length) return rows;
  const carrier = open.find(p => p.power);
  return [element('p', '', shoreCount() < RESIDENTS_NEEDED.at(-1) ? `Your town needs people (${plural(shoreCount(), 'resident')}):` : 'They could live in your town:'), ...rows, ...(carrier ? [element('p', 'label', `The ${POWERS[carrier.power].name} Fruit stays with ${carrier.name} for as long as they live there.`)] : []), autoSettle(draw)];
});
function autoSettle(changed) {
  const line = element('label', 'autoSettle'), box = element('input');
  box.type = 'checkbox';
  box.checked = game.shore.auto;
  box.onchange = () => { game.shore.auto = box.checked; unsaved = true; changed(); };
  line.append(box, ' Always settle beaten captains who do not want to join');
  line.title = 'Whoever carries a Devil Fruit with a name still waits for your decision.';
  return line;
}

// ---------- Legenden ----------
tune('legendButtons', (buttons, id) => game.home ? [...buttons, { label: `Settle in ${game.home.name}`, action: () => settleLegend(id) }] : buttons);
function settleLegend(id) {
  if (!game.home || !['here', 'away'].includes(game.legends[id].state) || !termsMet(id)) return;
  takeAboard(id, person => game.shore.residents.push(person));
  playSound('win');
  const view = element('div'), { name } = LEGENDS[id];
  view.append(legendPoster(id), element('p', '', `${name} can come aboard whenever you have room, or run a building. ${LEGENDS[id].gift} only works aboard.`));
  ask({ title: `${name} settles in ${game.home.name}!`, content: view, buttons: [{ label: 'Welcome home' }] });
}
tune('legendState', (text, id) => {
  const type = Object.keys(game.shore.masters).find(t => game.shore.masters[t].legend === id);
  return type ? `Runs the ${TOWN[type].name} in your town` : game.home ? `Lives in ${game.home.name}` : 'Travels with you to your next town';
});

// ---------- Art der Stadt ----------
const hasCharter = charter => !!game.home && game.shore.charter === charter;
tune('townDanger', danger => hasCharter('fortress') ? 1 : danger);
tune('market', ({ offers, fruits }) => ({ offers: offers + (hasCharter('haven') ? 1 : 0), fruits: masterDoes('fruits') ? 2 : fruits }));
const charterPrice = () => game.shore.charter ? TOWN_PRICES[homeArea()][0] : 0;
function setCharter(charter) {
  const price = charterPrice();
  if (!game.home || charter === game.shore.charter || game.berry < price) return;
  game.berry -= price;
  game.shore.charter = charter;
  playSound(price ? 'coin' : 'outpost');
  showToast(`${game.home.name} is a ${CHARTERS[charter].name} now!`);
  afterDeal();
}
function askForCharter(charter) {
  const price = charterPrice();
  if (!price) return setCharter(charter);
  releaseKeys();
  ask({
    title: `Turn ${game.home.name} into a ${CHARTERS[charter].name}?`, text: `${CHARTERS[charter].text} ${game.home.name} will no longer be a ${CHARTERS[game.shore.charter].name}. The change costs ${formatBerry(price)}.`,
    buttons: [...(game.berry >= price ? [{ label: 'Yes, change it', action: () => setCharter(charter) }] : []), { label: 'No, keep it' }],
  });
}
const merchantHere = () => hasCharter('freeport') && homeIsOpen() && !game.shore.merchantIn;
function visitMerchant() {
  if (!merchantHere() || !atHome()) return;
  game.shore.merchantIn = HARBOR_MERCHANT_MS;
  afterDeal();
  openMerchant();
}
on('tick', passed => {
  const { shore, divisions } = game;
  if (hasCharter('freeport') && homeIsOpen() && shore.merchantIn) {
    shore.merchantIn = Math.max(0, shore.merchantIn - passed);
    if (!shore.merchantIn) { unsaved = true; refreshHome(); }
  }
  // Den letzten Rest erledigt js/divisions.js, dort hängt mehr daran
  if (masterDoes('repairs')) for (const division of divisions) if (division.repair) division.repair = Math.max(1, division.repair - passed);
});
tune('townButtons', buttons => {
  if (!hasCharter('freeport')) return buttons;
  const b = button(merchantHere() ? 'Visit the merchant boat' : 'No merchant boat', merchantHere() && atHome(), visitMerchant), name = homeIsland().name;
  homeClocks.push(() => { b.title = !merchantHere() ? homeIsOpen() ? `The next one comes in ${clockText(game.shore.merchantIn)}.` : 'No merchant comes during an attack.' : atHome() ? '' : `Sail to ${name} first.`; });
  homeClocks.at(-1)();
  return [...buttons, b];
});

// ---------- Was die Masters bringen ----------
tune('guest', (guest, island) => {
  const master = game.shore.masters.tavern;
  if (masterDoes('kin') && Math.random() < MASTER_LUCK) guest.role = master.role;
  return masterDoes('notables') && Math.random() < MASTER_LUCK ? makeNotable(island, guest.role) : guest;
});
tune('guestPrice', price => masterDoes('haggle') ? price * (1 - MASTER_DISCOUNT) : price);
tune('marketPrice', price => masterDoes('bargains') ? price * (1 - MASTER_DISCOUNT) : price);
tune('hasRole', (has, role) => has || role === 'shipwright' && !!game.home && masterDoes('wright'));
on('newOffers', () => { game.shore.mapSold = false; });
tune('marketView', (parts, ready) => {
  if (!masterDoes('maps') || game.shore.mapSold) return parts;
  const price = Math.round(SEA_LOOT[homeArea()].box * HARBOR_MAP_PRICE), name = element('span', 'personName', 'Treasure map');
  return [...parts, ...shopOffer(name, '', game.maps.length < MAPS_MAX ? `${game.shore.masters.market.name} found it in an old book.` : 'You cannot carry more maps.', price, ready && game.maps.length < MAPS_MAX, () => {
    const map = game.berry >= price && !game.shore.mapSold && game.maps.length < MAPS_MAX && makeMap();
    if (!map) return;
    game.berry -= price;
    game.shore.mapSold = true;
    game.maps.push(map);
    playSound('coin');
    showToast(`The X is near ${map.from}. Open the map in your crew window.`);
    afterDeal();
  })];
});
// Geschwärzte Waffen treffen auch Logia: gilt als passende Antwort, ohne dass jemand an Bord Armament Haki haben muss
{
  const { met, answer } = THREATS.logia;
  THREATS.logia.met = own => met(own) || !!game && masterDoes('blackened');
  THREATS.logia.answer = own => masterDoes('blackened') ? 'The weapons from your Forge hit with full force.' : answer(own);
}
tune('fight', options => options.threat?.id === 'logia' && masterDoes('blackened') ? { ...options, threat: { ...options.threat, soft: 0, short: 'The weapons from your Forge hit with full force.' } } : options);
// Einschmelzen: nur gewöhnliche Waffen aus dem Inventar, nie seltene oder geerbte
const plainWeapons = () => game.inventory.filter(({ weapon }) => weapon && !weapon.rare && weapon.full === undefined);
function meltPrice({ weapon: { atk, unforged = atk } }) {
  const { atk: [min, max], price: [low, high] } = WEAPONS[Object.keys(WEAPONS).reverse().find(area => unforged >= WEAPONS[area].atk[0]) || 'ocean'];
  return Math.round((low + (high - low) * Math.max(0, Math.min(1, (unforged - min) / (max - min)))) * MELT_SHARE / 1000) * 1000;
}
function meltWeapons() {
  const items = plainWeapons(), paid = items.reduce((sum, item) => sum + meltPrice(item), 0);
  if (!items.length || !masterDoes('melting')) return;
  game.inventory = game.inventory.filter(item => !items.includes(item));
  game.berry += paid;
  playSound('coin');
  showToast(`${plural(items.length, 'weapon')} melted down for ${formatBerry(paid)}.`);
  afterDeal();
}

// ---------- Hafenfenster: Zeilen bei den Gebäuden ----------
tune('buildingNeeds', (lines, level) => {
  const needed = residentsNeeded(level), here = shoreCount();
  if (here >= needed) return lines;
  const line = element('p', 'goods warning', `Settled captains: ${here} of ${needed} `), b = button('Who can settle?', true, () => openHome('people'));
  line.prepend(icon('people'));
  b.className = 'mapLink';
  line.append(b);
  return [...lines, line];
});
tune('buildingLines', (lines, type) => {
  const person = game.shore.masters[type];
  if (!person) return lines;
  const line = element('p', 'masterLine'), text = element('span');
  text.append(element('b', '', `${person.name}: `), masterWork(type, person).map(job => job.text(person)).join(' '));
  line.append(portrait(person), text);
  if (type !== 'forge' || !masterDoes('melting') || !plainWeapons().length) return [...lines, line];
  const deal = element('div', 'deal'), items = plainWeapons();
  deal.append(button(`Melt ${plural(items.length, 'spare weapon')}: +${formatBerry(items.reduce((sum, item) => sum + meltPrice(item), 0))}`, true, meltWeapons));
  return [...lines, line, deal];
});
// Alles, was sich an den Knöpfen ändern kann, ohne dass sich die Stadt selbst ändert
tune('homeState', () => { const { merchantIn, ...shore } = game.shore; return [shore, !merchantIn, game.crew.members.map(m => [m.name, m.lesson]), game.divisions.map(canEnlist), crewIsFull(), plainWeapons().length, game.maps.length, game.shore.charter && game.home && game.berry >= charterPrice()]; });

// ---------- Hafenfenster: Leute ----------
HOME_VIEWS.people = { show: () => true, label: () => `People (${shoreCount()})`, picture: 'people', content: peopleView };
function peopleView() {
  const { shore, home } = game, next = RESIDENTS_NEEDED.findIndex(n => shoreCount() < n), built = Object.keys(TOWN).filter(townLevel);
  const kinds = element('div', 'picks charters'), masters = element('div', 'buildings');
  kinds.append(...Object.entries(CHARTERS).map(([id, { name, text }]) => {
    const b = button('', true, () => { if (id !== shore.charter) askForCharter(id); });
    b.className = id === shore.charter ? 'picked' : '';
    b.setAttribute('aria-pressed', id === shore.charter);
    b.append(element('b', '', name), element('span', '', text));
    return b;
  }));
  masters.append(...built.map(masterCard));
  return [
    element('p', '', next < 0 ? `${shoreCount()} settlers live here, enough for every building level.` : `${plural(shoreCount(), 'settler')}. With ${RESIDENTS_NEEDED[next]}, you can build ${next ? `level ${next + 1}` : 'your first building'}.`),
    element('h3', '', 'Kind of town'), ...(shore.charter ? [] : [element('p', 'fresh', `What shall ${home.name} become? The first choice is free.`)]), kinds,
    element('h3', '', 'Masters'), element('p', 'label', built.length ? 'Somebody from your crew runs a building. They are missing aboard, but need no room there.' : 'As soon as you have a building, somebody from your crew can run it.'), ...(built.length ? [masters] : []),
    ...waitingView(),
    element('h3', '', 'Residents'), ...(settlersFull() ? [element('p', 'label', 'Your town is full.')] : []), autoSettle(() => {}), ...residentList(),
  ];
}
function masterCard(type) {
  const person = game.shore.masters[type], card = element('div', person ? 'building' : 'building empty'), head = element('div', 'personHead'), deal = element('div', 'deal');
  head.append(person ? posterButton(person) : icon(type));
  if (person) {
    const name = element('div', 'personName', person.name);
    name.append(element('div', 'label', TOWN[type].name));
    head.append(name, element('div', 'atk', `${fullAtk(person).toLocaleString('en-US')} ATK`));
  } else head.append(element('b', 'personName', TOWN[type].name));
  card.append(head, ...(person ? masterWork(type, person).map(job => element('p', '', job.text(person))) : [element('p', 'label', `Best: ${MASTER_WORK[type].flatMap(job => job.wants || []).join(' or ')}.`)]));
  const choose = button(person ? 'Replace' : 'Choose a Master', masterCandidates().length > 0, () => askForMaster(type));
  choose.setAttribute('aria-label', `${choose.textContent}: ${TOWN[type].name}`);
  if (!masterCandidates().length) choose.title = 'Nobody aboard is free. Your captain always stays on your ship.';
  deal.append(choose);
  if (person) { const b = button(mayBoard(person) ? 'Back aboard' : 'Relieve', true, () => relieveMaster(type)); if (!mayBoard(person)) b.title = 'Your ship has no room, so they wait in town.'; deal.append(b); }
  card.append(deal);
  return card;
}
function residentList() {
  const { residents } = game.shore, list = element('div', 'residents');
  if (!residents.length) return [element('p', '', 'Beat pirates and let their captain settle here. Legends who are ready to join you can settle, too.')];
  // Wer an Bord kommen kann, steht oben, danach die Bekanntesten
  list.append(...[...residents].sort((a, b) => isSettler(a) - isSettler(b) || bountyOf(b) - bountyOf(a)).map(person => {
    const card = element('div', 'resident'), text = element('div', 'personName', person.name), stays = isSettler(person);
    text.append(element('div', person.legend ? 'legendTitle' : 'label', person.legend ? LEGENDS[person.legend].title : person.from || 'Settler'), element('div', 'bounty', formatBerry(bountyOf(person))));
    const b = stays ? button('Send away', true, () => askToSendAway(person)) : button('Come aboard', mayBoard(person), () => comeAboard(person));
    b.className = 'demote';
    b.setAttribute('aria-label', `${b.textContent}: ${person.name}`);
    if (b.disabled) b.title = crewIsFull() ? 'Your ship is full.' : `${LEGENDS_ABOARD} legends are aboard, and no ship holds more.`;
    card.append(posterButton(person), text, b);
    return card;
  }));
  return [list];
}
function askForMaster(type) {
  releaseKeys();
  const list = element('ul', 'members'), ours = crewAtk(), { crew, shore } = game, expert = m => masterWork(type, m).some(job => job.fits);
  list.append(...masterCandidates().sort((a, b) => expert(b) - expert(a) || strongestFirst(a, b)).map(person => {
    const row = memberRow(person, false), aboard = crew.members.includes(person), lost = aboard ? ours - crewAtk(fighters().filter(m => m !== person)) : 0, notes = element('div', 'masterNote');
    row.append(button('Choose', true, () => { $('dialog').close(); appointMaster(type, person); }));
    notes.append(element('p', expert(person) ? 'win' : '', masterWork(type, person).map(job => job.text(person)).join(' ')),
      element('p', 'label', aboard ? `Your ship loses ${lost.toLocaleString('en-US')} ATK.${person.role && !crew.members.some(m => m !== person && m.role === person.role) && !(type === 'shipyard' && person.role === 'shipwright') ? ` You have no other ${ROLES[person.role].name} aboard!` : ''}` : 'Lives in your town already.'));
    row.append(notes);
    return row;
  }));
  ask({ title: `Who should run the ${TOWN[type].name}?`, text: `They stay ashore until you call them back${shore.masters[type] ? `, and take over from ${shore.masters[type].name}` : ''}.`, content: list, buttons: [{ label: 'Cancel' }] });
}
// Wer an Bord fehlt, steht im Crew-Fenster unter der Zahl der Mitglieder
const ashoreLine = element('p', 'label');
$('crewRoom').after(ashoreLine);
on('crewWindow', () => {
  const names = [...Object.entries(game.shore.masters).map(([type, { name }]) => `${name} (${TOWN[type].name})`), ...game.shore.waiting.map(({ name }) => `${name} (waiting)`)];
  ashoreLine.hidden = !names.length;
  ashoreLine.textContent = `Ashore: ${names.join(', ')}`;
});

// ---------- Umzug ins nächste Meer ----------
// Niemand aus der Crew geht verloren: alle Masters, eigene Leute und Legenden kommen mit, dazu die bekanntesten Bewohner.
// Der Master des eingepackten Gebäudes leitet es dort weiter, die anderen wohnen mit in der neuen Stadt oder kommen vorher an Bord.
function movingFolk({ masters, residents, waiting }) {
  const settlers = residents.filter(isSettler).sort((a, b) => atkBounty(b) - atkBounty(a));
  return { own: [...Object.values(masters), ...waiting, ...residents.filter(p => !isSettler(p))], come: settlers.slice(0, RESIDENTS_COME), stay: settlers.slice(RESIDENTS_COME) };
}
on('leaveTown', (g, old) => {
  g.shore ??= newShore();
  const { shore, homePack } = g, { come, stay } = movingFolk(shore), masters = {};
  if (old && stay.length) old.folk = stay.slice(0, FACES_LEFT).map(({ name, atk, role, haki, fruit }) => ({ name, atk, role, haki, fruit }));
  shore.residents = [...shore.residents.filter(p => !isSettler(p)), ...come];
  for (const [type, person] of Object.entries(shore.masters)) {
    if (type === homePack?.type) masters[type] = person;
    else shore.waiting.push(Object.assign(person, { mate: true }));
  }
  Object.assign(shore, { masters, charter: null, merchantIn: 0, mapSold: false });
});
tune('leaveView', view => {
  const { own, come, stay } = movingFolk(game.shore);
  if (!own.length && !come.length) return view;
  const box = view || element('div', 'farewell'), names = [...own, ...come].map(p => p.name).join(', ');
  box.append(element('p', 'fresh', `From your town, these come with you: ${names}.`), ...(stay.length && game.home ? [element('p', '', `${plural(stay.length, 'resident')} ${stay.length === 1 ? 'stays' : 'stay'} in ${game.home.name}. Only your ${RESIDENTS_COME} best-known settlers move on with your crew and your legends.`)] : []));
  return box;
});
tune('homeWaiting', () => shorePeople(game).length > 0);
tune('foundingNotes', notes => {
  if (!shorePeople(game).length) return notes;
  const masters = Object.entries(game.shore.masters);
  return [...notes, element('p', 'fresh', 'These people travel with you and move into your next town:'), ...(masters.length ? [element('p', '', masters.map(([type, { name }]) => `${name} still runs your ${TOWN[type].name}.`).join(' '))] : []),
    ...masters.filter(([, person]) => mayBoard(person)).map(([, person]) => { const deal = element('div', 'deal'); deal.append(button(`Bring ${person.name} aboard`, true, () => comeAboard(person))); return deal; }), ...waitingList(), ...(game.shore.residents.length ? residentList() : [])];
});

// ---------- Bild der Stadt: bekannte Gesichter ----------
tune('townLook', (look, home) => {
  if (home !== game?.home) return { ...look, folk: home.folk || [], crowd: Math.floor((home.folk?.length || 0) / 3) };
  const { residents, masters, charter } = game.shore;
  return { ...look, folk: residents, masters, charter, crowd: Math.min(8, Math.floor(residents.length / 3)), merchant: merchantHere() };
});
// Die Art der Stadt sieht man am Kai: bunte Stände, Kanonen auf der Mauer oder schwarze Flaggen
on('townDecor', (p, fx, charter) => {
  if (charter === 'freeport') {
    for (const [x, color] of [[124, '#3f8f5a'], [190, '#d8a02a'], [252, '#3a78bc']]) { townTent(p, x, 106, 13, [color, '#fff6e0']); p('#c99458', x - 9, 103, 4, 3); }
  } else if (charter === 'fortress') {
    for (let x = 22; x < 324; x += 6) { p('#959daa', x, 104, 4, 3); p('#c2c8d0', x, 104, 4); p('#626a78', x, 107, 6, 1); }
    for (const x of [44, 128, 186, 248, 304]) { p('#15151a', x, 101, 9, 3); p('#4d5666', x, 101, 8); p('#7b522c', x + 1, 104, 5, 2); p('#15151a', x + 9, 100, 1, 5); }
  } else if (charter === 'haven') {
    for (const x of [36, 122, 192, 256, 316]) {
      p('#4a2c17', x, 82, 2, 25); p('#17131b', x + 2, 82, 14, 10); p('#3a3340', x + 2, 82, 14); p('#ffffff', x + 6, 84, 5, 3); p('#17131b', x + 7, 85); p('#17131b', x + 9, 85); p('#ffffff', x + 7, 87, 3); p('#ffffff', x + 5, 89, 7);
      p('#d8322a', x - 1, 97, 3, 4); fx.window(x - 1, 97, 3, 4, 'fire');
    }
  }
});
// Wer Platz hat, steht mit seinem Gesicht aus dem Steckbrief am Kai: Masters vor ihrem Gebäude, die anderen gehen spazieren und wechseln sich ab
const FOLK_SHOWN = 7, FOLK_SHIFT_MS = 14e3;
function townFigure(g, person, x, foot, stride, looksLeft) {
  const art = portraitArt(person), left = Math.round(x - 16), top = Math.round(foot - 42);
  g.fillStyle = 'rgba(10, 16, 30, .35)'; g.fillRect(left + 6, foot - 2, 20, 3);
  g.fillStyle = OUTLINE; g.fillRect(left + 8, foot - 7 - (stride ? 2 : 0), 6, 7); g.fillRect(left + 18, foot - 7 - (stride ? 0 : 2), 6, 7);
  g.save();
  g.translate(left + 16, top);
  if (looksLeft) g.scale(-1, 1);
  g.drawImage(art, -16, 0);
  g.restore();
}
on('townFolk', (g, { folk = [], masters = {} }, now, mood, { attacked } = {}) => {
  if (attacked || !folk.length && !Object.keys(masters).length) return;
  const shift = folk.length > FOLK_SHOWN ? Math.floor(now / FOLK_SHIFT_MS) * FOLK_SHOWN : 0, count = Math.min(FOLK_SHOWN, folk.length), figures = [];
  for (const [type, person] of Object.entries(masters)) figures.push([person, TOWN_SPOTS[type][0] * 2 + 4, TOWN_SPOTS[type][1] * 2 + 4, false, false]);
  for (let n = 0; n < count; n++) {
    const person = folk[(n + shift) % folk.length], luck = hashText(person.name) % 1000 / 1000, wide = 540 / count, walk = (now / (9000 + luck * 5000) + luck) % 2, there = walk < 1 ? walk : 2 - walk;
    const x = 74 + n * wide + there * Math.max(24, wide - 34), rests = there < .12 || there > .88;
    figures.push([person, x, 214 + n * 5 % 3 * 6, !rests && Math.floor(now / 230 + n) % 2 === 1, walk >= 1]);
  }
  g.save();
  g.filter = { night: 'brightness(.72) saturate(.9)', storm: 'brightness(.75)', dusk: 'brightness(.9)' }[mood] || 'none';
  for (const figure of figures.sort((a, b) => a[2] - b[2])) townFigure(g, ...figure);
  g.restore();
});
