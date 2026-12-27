// ---------- Divisions: eigene Schiffe mit Leuten aus der Crew, geführt von einem Commander ----------
// game.divisions = [{ ship, members, deckhands: { count, atk }, order, repair, reports: [{ text, good }] }]
//   ship wie in SHIPS · members[0] ist der Commander · repair: Rest der Reparatur in ms · reports: der neueste zuerst
//   order = { type, target, left } oder null, solange niemand an Bord ist. type ist ein Eintrag aus ORDERS,
//   target der Name einer Insel oder null, left der Rest des Wegs in ms Spielzeit. Was die Rolle des Commanders ausmacht: js/commanders.js
// Es gilt immer genau ein Befehl. Ohne anderen Befehl hält eine Division Wache: Eine Wache gilt für alle eigenen Inseln im Meer.
// game.guardsMoved: Wachen aus einem alten Spielstand wurden umgezogen, das bekommt der Spieler einmal gesagt.
const DIVISIONS_MAX = 3;             // höchstens so viele. Wann der zweite und dritte Platz frei wird, steht in js/rank.js
const DIVISION_PRICES = [10e6, 100e6, 1e9];
const DIVISION_NAMES = ['1st Division', '2nd Division', '3rd Division'];
const DIVISION_RELIEF_MS = 20e3;     // so lange braucht eine Wache bis zu einer angegriffenen Insel
const DIVISION_CONQUER_MS = { ocean: 2 * 60e3, grand: 3 * 60e3, newWorld: 4 * 60e3 }, DIVISION_CLAIM_MS = 60e3;      // Claim: freie Insel
const DIVISION_REPAIR_MS = 2 * 60e3;
const DIVISION_LEARN = .5;           // so viel lernt sie im Vergleich zur eigenen Crew
const DIVISION_REPORTS = 5, REPORT_TEXT = 200;
const DIVISION_RISKY = .5;           // unter dieser Chance wird vor der Eroberung nachgefragt
const GUARDS_MOVED_MS = 10 * 60e3;   // Ruhe nach dem Umzug alter Wachen

// So viele darf man gerade haben: tune('divisionPlaces') gibt 1 bis 3 zurück. Der erste Platz ist immer offen, und wer schon mehr hat, behält sie.
const divisionPlaces = () => Math.min(DIVISIONS_MAX, Math.max(1, tuned('divisionPlaces', 1)));
const newDivision = () => ({ ship: 0, members: [], deckhands: { count: 0, atk: 0 }, order: null, repair: 0, reports: [] });
const guardOrder = () => ({ type: 'guard', target: null, left: 0 });
const divisionPeople = g => (g.divisions || []).flatMap(division => division.members);
const strongestFirst = (a, b) => fullAtk(b) - fullAtk(a);

// Alte Spielstände: Wachen standen auf den Inseln (island.own.guards). Sie bilden zusammen die erste Division, Lower tier members kommen an Bord.
// Läuft auch für die Liste der Spielstände, dann ist game noch null.
on('game', g => {
  g.divisions ??= [];
  const owned = g.islands.filter(i => i.own?.guards), people = owned.flatMap(i => i.own.guards.members).sort(strongestFirst);
  let returned = 0;
  for (const { own } of owned) {
    returned += own.guards.deckhands.count;
    g.crew.deckhands.count += own.guards.deckhands.count;
    g.crew.deckhands.atk += own.guards.deckhands.atk;
    delete own.guards;
  }
  if (people.length) {
    if (!g.divisions.length) g.divisions.push(newDivision());
    const [division] = g.divisions;
    division.members.push(...people);
    const fits = SHIPS.findIndex(ship => ship.crew >= division.members.length);
    division.ship = Math.max(division.ship, fits < 0 ? SHIPS.length - 1 : fits);      // mehr als 20 dürfen bleiben
    division.order ||= guardOrder();
  }
  if (!people.length && !returned) return;
  g.respawn.attack = Math.max(g.respawn.attack, GUARDS_MOVED_MS);
  g.guardsMoved = true;
});
saveChecks.push((g, { num, text, list, people }) => list(g.divisions) && g.divisions.length <= DIVISION_NAMES.length && g.divisions.every(d => {
  if (!d || !Object.hasOwn(SHIPS, d.ship) || !people(d.members) || !d.deckhands || !num(d.deckhands.count) || !num(d.deckhands.atk) || !num(d.repair)) return false;
  if (!list(d.reports) || d.reports.length > DIVISION_REPORTS || !d.reports.every(r => !!r && text(r.text) && r.text.length <= REPORT_TEXT && typeof r.good === 'boolean')) return false;
  if (!d.members.length || !d.order) return !d.members.length && d.order === null;
  const { type, target, left } = d.order;
  return Object.hasOwn(ORDERS, type) && num(left) && (target === null ? type === 'guard' || !!ORDERS[type].roams : g.islands.some(i => i.name === target));
}));

// ---------- Stärke ----------
const divisionName = division => DIVISION_NAMES[game.divisions.indexOf(division)];
const yourDivisions = () => `your Division${game.divisions.length > 1 ? 's' : ''}`;
// Als Wache zählen Lower tier members viel mehr, bei Eroberungen wie auf dem eigenen Schiff
const divisionAtk = ({ members, deckhands }, guarding = false) => sumAtk(members) + deckhands.atk * (guarding ? GUARD_DECKHAND_FACTOR : 1);
const isOnGuard = ({ order, repair }) => order?.type === 'guard' && !repair;
const isLocked = ({ order }) => !!order && ORDERS[order.type].locked;
// ATK aller Divisions, die gerade Wache halten. Sie hilft auch, wenn der Spieler eine Insel selbst verteidigt.
const guardAtk = () => game.divisions.filter(isOnGuard).reduce((sum, division) => sum + divisionAtk(division, true), 0);
const isRelieved = island => game.divisions.some(({ order }) => order?.type === 'guard' && order.target === island.name);
const othersGuard = division => game.divisions.some(d => d !== division && isOnGuard(d));
const repairTime = division => tuned('divisionRepair', DIVISION_REPAIR_MS, division);

// ---------- Befehle ----------
// run(division, ms) läuft in der Spielzeit. time(island, division): ganze Dauer. locked: solange kommt niemand an oder von Bord.
// Weitere Befehle trägt js/commanders.js ein: line(order) steht im HUD, status(division) im Fenster, roams: ohne Insel als Ziel.
const ORDERS = {
  guard: { run: runGuard, time: () => DIVISION_RELIEF_MS },
  conquer: { run: runConquer, time: conquerTime, locked: true, line: ({ target }) => `to ${target}`, status: conquerStatus },
};
const islandNamed = name => game.islands.find(i => i.name === name);
const isTargeted = island => game.divisions.some(({ order }) => order?.target === island.name);
on('tick', passed => {
  for (const division of game.divisions) {
    if (!division.order) continue;
    const before = divisionLeft(division);
    if (division.repair) {
      division.repair = Math.max(0, division.repair - passed);
      if (!division.repair) afterDeal();
    } else ORDERS[division.order.type].run(division, passed);
    if (Math.floor(before / 5000) !== Math.floor(divisionLeft(division) / 5000)) unsaved = true;
  }
  updateClocks();
});
const divisionLeft = ({ order, repair }) => repair || order?.left || 0;

function runGuard(division, passed) {
  const { order } = division, island = order.target && islandNamed(order.target);
  if (order.target && !(island?.own && island.enemy && inMySea(island))) {      // der Spieler war schneller
    division.order = guardOrder();
    return refreshDivisions();
  }
  if (!island) {
    const [next] = attackedIslands().filter(i => !isRelieved(i)).sort((a, b) => b.own.rate - a.own.rate);
    if (!next) return;
    Object.assign(order, { target: next.name, left: DIVISION_RELIEF_MS });
    return refreshDivisions();
  }
  order.left -= passed;
  if (order.left > 0) return;
  division.order = guardOrder();
  const { enemy } = island;
  if (Math.random() >= winChance(defenseAtk(island), divisionAtk(division, true)))
    return beatDivision(division, `Beaten by the ${enemy.name} while defending ${island.name}.`);
  delete island.enemy;
  game.berry += enemy.berry;         // haben sie nur, wenn sie vorher den Spieler besiegt haben
  report(division, `Defended ${island.name} against the ${enemy.name}.${enemy.berry ? ` You get back ${formatBerry(enemy.berry)}.` : ''}`);
  afterDeal();
}

// Alles in diesem Meer, was einem nicht gehört, außer den Sitzen der Kaiser und Merrow Deep
const canConquer = island => !island.crew && !island.own && island.kind !== 'deep' && emperorAt(island) < 0 && inMySea(island);
const maySend = island => canConquer(island) && (!!island.enemy || strongEnough(island));      // freie Inseln erst ab einer Mindest-ATK, zählt beim Losfahren
function conquerTime(island, division) { return tuned('conquerTime', island.enemy ? DIVISION_CONQUER_MS[islandArea(island)] : DIVISION_CLAIM_MS, division); }
const divisionSpecials = division => ownSpecials(division.members);
const conquerChance = (division, island) => island.enemy ? battleChance(island, divisionAtk(division), divisionSpecials(division)) : 1;
// Bedrohung, gegen die niemand in der Division eine Antwort hat
function openThreat(division, island) {
  const threat = island.enemy && threatOf(island);
  return threat && !threat.met(divisionSpecials(division)) ? threat : null;
}
const conquerTargets = division => game.islands.filter(i => maySend(i) && !isTargeted(i))
  .map(island => ({ island, chance: conquerChance(division, island), atk: island.enemy ? defenseAtk(island) : 0 }))
  .sort((a, b) => b.chance - a.chance || b.atk - a.atk);

function runConquer(division, passed) {
  const { order } = division, island = islandNamed(order.target);
  if (!island || !canConquer(island)) {
    division.order = guardOrder();
    report(division, `${order.target} was already taken, so they came back.`);
    return refreshDivisions();
  }
  order.left -= passed;
  if (order.left > 0) return;
  division.order = guardOrder();
  const { enemy } = island;
  if (enemy && Math.random() >= conquerChance(division, island)) return beatDivision(division, `Beaten by the ${enemy.name} on ${island.name}.`);
  let text = `Raised your flag on ${island.name}.`;
  if (enemy) {
    // Halb so viel wie die eigene Crew: Gemessen wird am Stärkeren von beiden, sonst wäre eine schwache Division eine Quelle für ATK
    const gained = gainAtk(enemy.crew, DIVISION_LEARN, division.members, Math.max(divisionAtk(division), fullCrewAtk()));
    game.berry += enemy.berry;
    delete island.enemy;
    text = `Took ${island.name} from the ${enemy.name}: ${enemy.berry ? `${formatBerry(enemy.berry)} and ` : ''}${gained} ATK.`;
  }
  claimIsland(island, enemy ? 1 : PEACEFUL_INCOME);
  markVisited(island);               // sonst weht dort keine Flagge
  report(division, text);
  playSound(enemy ? 'divisionWin' : 'coin');
  if (enemy) emit('divisionWon', division, island);
  afterDeal();                       // dabei werden auch die Kaiser neu berechnet
}

function beatDivision(division, text) {
  division.repair = repairTime(division);
  report(division, text, false);
  playSound('divisionLost');
  showToast(`${divisionName(division)}: ${text} Everybody lives, but their ship needs repairs.`, 7000);
  afterDeal();
}
const freshReports = new Set();      // Divisions mit einem Bericht, den der Spieler noch nicht gesehen hat
function report(division, text, good = true) {
  division.reports = [{ text: text.slice(0, REPORT_TEXT), good }, ...division.reports].slice(0, DIVISION_REPORTS);
  freshReports.add(division);
}

function sendToConquer(division, island) {
  if (!isOnGuard(division) || !maySend(island) || isTargeted(island)) return;
  division.order = { type: 'conquer', target: island.name, left: conquerTime(island, division) };
  divisionView = 'main';
  afterDeal();
}
function askToConquer(division, island) {
  const chance = conquerChance(division, island);
  if (chance >= DIVISION_RISKY) return sendToConquer(division, island);
  releaseKeys();
  ask({
    title: `Send them to ${island.name}?`,
    text: `The chance to win is only ${Math.round(chance * 100)}%. If they lose, nobody dies, but their ship needs repairs for ${clockText(repairTime(division))}.`,
    buttons: [{ label: 'No, stay here' }, { label: 'Yes, send them', action: () => sendToConquer(division, island) }],
  });
}
function callBack(division) {
  if (!isLocked(division)) return;
  division.order = guardOrder();
  afterDeal();
}
// Beim Wechsel in ein anderes Meer kommen alle mit, ihr Befehl endet
function recallDivisions() {
  for (const division of game.divisions) if (division.order) division.order = guardOrder();
}

// ---------- Gründen und besetzen ----------
function foundDivision() {
  const price = DIVISION_PRICES[game.divisions.length];
  if (game.divisions.length >= divisionPlaces() || game.berry < price) return;
  playSound('coin');
  playSound('divisionNew', .2);
  game.berry -= price;
  game.divisions.push(newDivision());
  shownDivision = game.divisions.length - 1;
  afterDeal();
}
// Ein Captain, der Treue geschworen hat (js/commanders.js), kommt dazu und braucht keinen Platz
const seatsTaken = ({ members }) => members.filter(m => !m.sworn).length;
const divisionIsFull = division => seatsTaken(division) >= SHIPS[division.ship].crew;
// Der Captain bleibt immer an Bord, wer im Dojo ist auch, und einer muss noch kämpfen können
const canPost = division => !isLocked(division) && !divisionIsFull(division) && fighters().length > 1;
const postable = () => fighters().filter(member => member !== game.crew.members[0]);
function postMember(division, member) {
  if (!canPost(division) || !postable().includes(member)) return;
  game.crew.members = game.crew.members.filter(m => m !== member);
  division.members.push(member);
  division.order ||= guardOrder();
  afterDeal();
}
const mayBoard = member => !crewIsFull() && tuned('mayBoard', true, member);
function fetchMember(division, member) {
  if (isLocked(division) || !mayBoard(member) || !division.members.includes(member)) return;
  leaveDivision(division, member);
  game.crew.members.push(member);
  afterDeal();
}
function leaveDivision(division, member) {
  const wasCommander = division.members[0] === member;
  division.members = division.members.filter(m => m !== member);
  if (!division.members.length) {    // ohne Commander fährt niemand
    const { deckhands } = division;
    game.crew.deckhands.count += deckhands.count;
    game.crew.deckhands.atk += deckhands.atk;
    division.deckhands = { count: 0, atk: 0 };
    division.order = null;
  } else if (wasCommander) {         // der Stärkste rückt nach
    const [next] = [...division.members].sort(strongestFirst);
    putInCommand(division, next);
  }
}
// Degradieren innerhalb der Division: aus dem Mitglied wird dort ein Lower tier member, die Waffe kommt ins Inventar.
// Einer muss sie weiter führen. Legenden und wer Treue geschworen hat, werden nie degradiert.
const canDemoteIn = (division, member) => !isLocked(division) && division.members.length > 1 && division.members.includes(member) && !member.legend && !member.sworn;
function demoteInDivision(division, member) {
  if (!canDemoteIn(division, member)) return;
  const kept = weaponKept(member), { deckhands } = division;
  leaveDivision(division, member);
  deckhands.count++;
  deckhands.atk += lowerTierAtk(member);
  dropWeapon(member);
  showToast(`${member.name} is now a lower tier member of your ${divisionName(division)}.${kept}`);
  afterDeal();
}
function askToDemoteIn(division, member) {
  const { members } = division, [next] = members.slice(1).sort(strongestFirst);
  releaseKeys();
  ask({
    title: `Demote ${member.name}?`,
    text: `They stay in your ${divisionName(division)} as a lower tier member: ${lowerTierAtk(member)} ATK instead of ${fullAtk(member).toLocaleString('en-US')}. They cannot be promoted again.${demoteLoss(member)}${member === members[0] ? ` ${next.name} takes command.` : ''}`,
    buttons: [{ label: 'Yes, demote', action: () => demoteInDivision(division, member) }, { label: 'No, keep them' }],
  });
}
// members[0] führt, wer bisher führte, bleibt als Mitglied an Bord
function putInCommand(division, member) { division.members = [member, ...division.members.filter(m => m !== member)]; }
function chooseCommander(division, member) {
  if (isLocked(division) || !division.members.includes(member)) return;
  putInCommand(division, member);
  afterDeal();
}
// So viel ATK haben n von ihnen zusammen (jeder hat 1 bis 3)
function deckhandShare({ count, atk }, n) {
  const rest = count - n;
  return Math.min(3 * n, atk - rest, Math.max(n, atk - 3 * rest, Math.round(atk * n / count)));
}
function moveDeckhands(from, to, n) {
  if (n < 1 || n > from.count) return;
  const atk = deckhandShare(from, n);
  from.count -= n; from.atk -= atk;
  to.count += n; to.atk += atk;
  afterDeal();
}

// ---------- Fenster ----------
// Kein ask(), denn eine offene Rückfrage hält die Spielzeit an. Es liegt rechts, dort wo sonst das Crew-Fenster ist.
const divisionPanel = element('section', 'box panel'), divisionContent = element('div');
divisionPanel.id = 'divisionPanel';
divisionPanel.hidden = true;
{
  const close = button('X', true, hideDivisions);
  close.className = 'close';
  close.setAttribute('aria-label', 'Close');
  divisionPanel.append(close, divisionContent);
  $('crewPanel').after(divisionPanel);
}
let shownDivision = 0;               // welche der Divisions das Fenster zeigt
let divisionView = 'main';           // 'main' oder 'targets'
let clocks = [];                     // laufende Anzeigen, nur ihr Text ändert sich: so geht kein Klick verloren
let postListHeight = 0;

function openDivisions(view = 'main', n = shownDivision) {
  divisionView = view;
  shownDivision = n;
  postListHeight = 0;
  hideCrew();
  divisionPanel.hidden = false;
  showDivisions();
  divisionPanel.scrollTop = 0;
}
function hideDivisions() { divisionPanel.hidden = true; }
function refreshDivisions() {
  unsaved = true;
  updateHud();
  if (!divisionPanel.hidden) showDivisions();
}
on('deal', () => { if (!divisionPanel.hidden) showDivisions(); });
on('start', () => { hideDivisions(); freshReports.clear(); shownDivision = 0; });

const clockText = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function clockBar(division, total) {
  const bar = element('div', 'trainingBar'), fill = element('div');
  bar.append(fill);
  clocks.push(() => { fill.style.width = Math.min(100, 100 - divisionLeft(division) / total * 100) + '%'; });
  return bar;
}
function clockLine(className, text) {
  const line = element('p', className);
  clocks.push(() => { const now = text(); if (line.textContent !== now) line.textContent = now; });
  return line;
}
function updateClocks() {
  if (!divisionPanel.hidden) for (const update of clocks) update();
  updateDivisionHud();
}

// Reiter gibt es erst, wenn es etwas auszuwählen gibt: die eigenen Divisions und den nächsten freien Platz
function divisionTabs() {
  const { length } = game.divisions, count = Math.min(length + 1, Math.max(length, divisionPlaces()));
  if (count < 2) return [];
  const tabs = element('div', 'divisionTabs');
  tabs.append(...Array.from({ length: count }, (_, n) => {
    const division = game.divisions[n], b = button(division ? DIVISION_NAMES[n].split(' ')[0] : `Found ${DIVISION_NAMES[n].split(' ')[0]}`, true, () => { if (n !== shownDivision) playSound('click'); openDivisions('main', n); });
    b.classList.toggle('chosen', n === shownDivision);
    b.setAttribute('aria-pressed', n === shownDivision);
    b.setAttribute('aria-label', division ? DIVISION_NAMES[n] : `Found your ${DIVISION_NAMES[n]}`);
    if (division) {
      const news = freshReports.has(division) && n !== shownDivision;
      b.append(clockLine(`label${division.repair ? ' warning' : ''}`, () => shortNow(division) + (news ? ' (new)' : '')));
    }
    return b;
  }));
  return [tabs];
}
function showDivisions() {
  shownDivision = Math.min(shownDivision, game.divisions.length, Math.max(game.divisions.length, divisionPlaces()) - 1);
  const division = game.divisions[shownDivision];
  if (!division || !isOnGuard(division)) divisionView = 'main';
  clocks = [];
  freshReports.delete(division);
  const tabs = divisionTabs();
  divisionContent.replaceChildren(...(tabs.length ? tabs : [element('div', 'label', 'Divisions')]), tuned('divisionTitle', element('h2', '', DIVISION_NAMES[shownDivision]), division),
    ...(!division ? foundingOffer() : divisionView === 'targets' ? targetList(division) : divisionDetails(division)));
  updateClocks();
}

function shipPicture({ ship }) {
  const picture = element('div', 'divisionShip'), name = element('div');
  picture.append(copyCanvas(shipArts.fleet[ship].side, ''), name);
  return { picture, name };
}
function foundingOffer() {
  const price = DIVISION_PRICES[game.divisions.length], deal = element('div', 'deal'), { picture, name } = shipPicture(newDivision());
  const found = button(`Found it: ${formatBerry(price)}`, game.berry >= price, foundDivision);
  clocks.push(() => { found.disabled = game.berry < price; });
  name.append(element('div', '', 'A crew of their own, led by a commander you choose.'));
  deal.append(found);
  return [
    picture,
    element('p', '', `They get their own ${SHIPS[0].name} with room for ${SHIPS[0].crew} and need no room on your ship.`),
    element('p', '', 'They guard all your islands in this sea, or sail out and conquer new ones for you.'),
    ...(shownDivision ? [element('p', '', 'Several Divisions guard together: their ATK adds up. While one is away, the others keep watch.')] : []), deal,
  ];
}

// Beim Verschieben bleibt die angeklickte Liste an ihrer Stelle, sonst trifft ein zweiter Klick jemand anderen
function keepListPlace(selector, change) {
  const top = () => divisionPanel.querySelector(selector)?.getBoundingClientRect().top, before = top();
  postListHeight = Math.max(postListHeight, divisionPanel.querySelector('.postList')?.offsetHeight || 0);
  change();
  const after = top();
  if (before !== undefined && after !== undefined) divisionPanel.scrollTop += after - before;
}
// extra(person, row) ergänzt die Zeile oder ersetzt den Knopf darin
function peopleList(className, list, label, enabled, action, extra = () => {}) {
  const ul = element('ul', `members ${className}`);
  ul.append(...list.map(member => {
    const row = memberRow(member, false), b = button(label, typeof enabled === 'function' ? enabled(member) : enabled, () => keepListPlace(`.${className}`, () => action(member)));
    b.className = 'demote';
    b.setAttribute('aria-label', `${label}: ${member.name}`);
    row.append(b);
    extra(member, row, b);
    return row;
  }));
  return ul;
}
function crewToPost(division, label) {
  const list = peopleList('postList', postable(), label, canPost(division), member => postMember(division, member), (member, row) => { if (!division.members.length) emit('commanderChoice', member, row); });
  list.style.minHeight = postListHeight + 'px';
  return list;
}

function divisionDetails(division) {
  const { ship, members, deckhands, repair, order } = division, { crew } = game, { picture, name } = shipPicture(division);
  const inTraining = crew.members.length > fighters().length ? ' Nobody in training can leave.' : '';
  name.append(element('b', '', SHIPS[ship].name), element('div', '', `${seatsTaken(division)} of ${SHIPS[ship].crew} members${seatsTaken(division) < members.length ? ' and a sworn captain' : ''}`));
  if (!members.length) return [
    picture, ...(repair ? [element('p', 'warning', 'The ship still needs repairs.')] : []),
    ...(crew.members.length > 1 ? [element('p', '', `Who should be the commander?${tuned('commanderHint', '')}${inTraining}`), crewToPost(division, 'Choose')]
      : [element('p', 'warning', 'You have nobody to lead it. Your captain always stays on your ship.')]),
    ...reportList(division),
  ];
  const locked = isLocked(division), full = divisionIsFull(division);
  name.append(element('div', '', `${divisionAtk(division).toLocaleString('en-US')} ATK${deckhands.count ? ` (${divisionAtk(division, true).toLocaleString('en-US')} on guard)` : ''}`));
  const crewRows = peopleList('divisionCrew', members, 'Send back', !locked && mayBoard, member => fetchMember(division, member), (member, row, back) => {
    if (member !== members[0]) {
      const lead = button('Lead', !locked, () => keepListPlace('.divisionCrew', () => chooseCommander(division, member)));
      lead.className = 'demote lead';
      lead.title = 'Make them the commander';
      lead.setAttribute('aria-label', `Lead: ${member.name}`);
      back.before(lead);
    }
    if (!member.legend && !member.sworn) {
      const down = button('Demote', canDemoteIn(division, member), () => askToDemoteIn(division, member));
      down.className = 'demote';
      down.setAttribute('aria-label', `Demote: ${member.name}`);
      if (members.length < 2) down.title = 'A Division needs somebody to lead it.';
      back.after(down);
    }
    emit('divisionMember', division, member, row, back);
    const deal = element('div', 'manageButtons');      // eigene Zeile, sonst bleibt für den Namen kein Platz
    deal.append(...row.querySelectorAll(':scope > .demote'));
    row.append(deal);
  });
  crewRows.querySelector('.role').prepend('Commander, ');
  const tierRow = (label, from, to) => {
    const row = element('div', `deal tier${label.replace(' ', '')}`), move = n => () => keepListPlace(`.${row.classList[1]}`, () => moveDeckhands(from, to, n));
    row.append(button(`${label} 1`, !locked && from.count > 0, move(1)), button(`${label} all`, !locked && from.count > 1, move(from.count)));
    return row;
  };
  const mates = postable();
  return [
    picture, ...(repair ? repairStatus(division) : (ORDERS[order.type].status || guardStatus)(division)), ...tuned('commanderInfo', [], division),
    element('h3', '', `Members: ${seatsTaken(division)} of ${SHIPS[ship].crew}${seatsTaken(division) < members.length ? ', sworn: 1' : ''}`),
    ...(locked ? [element('p', 'label', 'Nobody can join or leave until they are back.')] : crewIsFull() ? [element('p', 'label', 'Your own ship is full, so nobody can come back.')]
      : members.some(m => m.legend && !mayBoard(m)) ? [element('p', 'label', 'Your ship has no room for another legend, so the legends here cannot come back.')] : []),
    crewRows,
    ...(deckhands.count ? [element('p', '', `Lower tier members: ${deckhands.count} (${deckhands.atk.toLocaleString('en-US')} ATK, ${(deckhands.atk * GUARD_DECKHAND_FACTOR).toLocaleString('en-US')} on guard)`), tierRow('Send back', deckhands, crew.deckhands)] : []),
    element('h3', '', 'On your ship'),
    ...(crew.deckhands.count ? [element('p', '', `Lower tier members: ${crew.deckhands.count}. On guard, they count ${GUARD_DECKHAND_FACTOR} times.`), tierRow('Send', crew.deckhands, deckhands)] : []),
    ...(full ? [element('p', 'warning', 'The Division is full. Lower tier members need no room.')] : []),
    ...(mates.length ? [element('p', 'label', `In a Division, only the role of the commander counts.${inTraining}`)] : !crew.deckhands.count ? [element('p', 'label', 'Nobody left to send. Your captain always stays on board.')] : []),
    crewToPost(division, 'Send'),
    ...reportList(division),
  ];
}

const statusBox = (...content) => { const box = element('div', 'divisionStatus'); box.append(...content); return [box]; };
function repairStatus(division) {
  return statusBox(clockLine('warning', () => `Beaten. Repairs: ${clockText(division.repair)}`), clockBar(division, repairTime(division)),
    element('p', 'label', othersGuard(division) ? 'Your other Divisions keep watch.' : 'Nobody guards your islands until the ship is ready.'));
}
function conquerStatus(division) {
  const { order } = division, island = islandNamed(order.target), threat = openThreat(division, island), deal = element('div', 'deal');
  deal.append(button('Call back', true, () => callBack(division)));
  return statusBox(clockLine('', () => `On the way to ${island.name}: ${clockText(order.left)}`), clockBar(division, conquerTime(island, division)),
    element('p', '', island.enemy ? `Chance to win: ${Math.round(conquerChance(division, island) * 100)}%` : 'Nobody lives there who could stop them.'),
    ...(threat ? [element('p', 'warning', `${threat.name}: they have no counter.`)] : []),
    ...awayNote(division, 'Meanwhile'), deal);
}
const awayNote = (division, when) => myTerritories().length ? [element('p', 'label', othersGuard(division) ? `${when}, your other Divisions keep watch.` : `${when}, nobody guards your islands.`)] : [];
function guardStatus(division) {
  const { order } = division, islands = myTerritories(), deal = element('div', 'deal'), parts = [], targets = conquerTargets(division).length;
  if (order.target) parts.push(clockLine('fresh', () => `Defending ${order.target}: ${clockText(divisionLeft(division))}`), clockBar(division, DIVISION_RELIEF_MS));
  else parts.push(element('p', '', islands.length ? `On guard for ${islands.length === 1 ? 'your island' : `all your ${islands.length} islands`} here.` : 'On guard, but you own no islands here yet.'));
  if (islands.length) parts.push(...guardStrength(islands));
  deal.append(button('Conquer an island', targets > 0, () => { divisionView = 'targets'; showDivisions(); divisionPanel.scrollTop = 0; }));
  emit('divisionOrders', division, deal, parts);
  parts.push(deal);
  if (!targets) parts.push(element('p', 'label', 'There is nothing left to conquer in this sea.'));
  return statusBox(...parts);
}
// Wie gut die Wache reicht, auch im Fenster einer eigenen Insel
function guardStrength(islands = myTerritories()) {
  const atk = guardAtk(), needed = safeTotal(), bar = element('div', 'trainingBar'), fill = element('div');
  // Entlasten muss eine Division allein, auch wenn mehrere Wache halten
  const alone = Math.min(...game.divisions.filter(isOnGuard).map(d => divisionAtk(d, true))), worst = atk ? winChance(Math.max(...islands.map(safeAtk)) * RAIDER_STRENGTH[1], alone) : 0;
  fill.style.width = Math.min(100, atk / needed * 100) + '%';
  bar.append(fill);
  return [element('p', '', `${game.divisions.filter(isOnGuard).length > 1 ? 'All guards' : 'Guard'}: ${atk.toLocaleString('en-US')} / ${needed.toLocaleString('en-US')} ATK`), bar, element('p', 'label', atk >= needed ? 'Nobody dares to attack your islands.'
    : `The more ATK, the fewer attacks.${atk ? ` They beat even the strongest attackers ${Math.round(worst * 100)}% of the time.` : ''}`), ...tuned('guardNotes', [])];
}

function targetList(division) {
  const back = element('div', 'deal'), list = element('div', 'targets');
  back.append(button('Back', true, () => { divisionView = 'main'; showDivisions(); }));
  list.append(...conquerTargets(division).map(({ island, chance, atk }) => {
    const row = element('div', 'target'), text = element('div', 'personName', island.name), { enemy } = island, threat = openThreat(division, island);
    const b = button(`Go: ${Math.round(chance * 100)}%`, true, () => askToConquer(division, island));
    b.setAttribute('aria-label', `Send them to ${island.name}, chance to win ${Math.round(chance * 100)}%`);
    text.append(element('div', 'label', enemy ? `${isMarine(island) ? 'Marines' : 'Pirates'}, ${atk.toLocaleString('en-US')} ATK${enemy.berry ? `, ${formatBerry(enemy.berry)}` : ''}` : 'Free island, half the income'),
      ...(enemy && island.realm !== undefined && isOccupiedByPirates(island) ? [element('div', 'label', `Outpost of ${EMPERORS[island.realm].name}`)] : []),
      ...(threat ? [element('div', 'warning', `${threat.name}: they have no counter`)] : []), element('div', 'label', `Takes ${clockText(conquerTime(island, division))}`));
    row.append(text, b);
    return row;
  }));
  return [back, element('p', '', `Where should they go with ${divisionAtk(division).toLocaleString('en-US')} ATK? You get the loot, and they learn half as much as your own crew would.`),
    ...awayNote(division, 'While they are away'), list];
}
function reportList({ reports }) {
  const list = element('ul', 'reports');
  list.append(...reports.map(({ text, good }) => element('li', good ? '' : 'warning', text)));
  return [element('h3', '', 'Last reports'), reports.length ? list : element('p', 'label', 'None yet.')];
}

// ---------- Kurzfassung im HUD und im Crew-Fenster ----------
const divisionNow = division => {
  const { order, repair } = division, time = clockText(divisionLeft(division));
  if (!order) return 'no commander';
  if (repair) return `repairs ${time}`;
  return ORDERS[order.type].line ? `${time} ${ORDERS[order.type].line(order)}` : order.target ? `defends ${order.target}` : 'on guard';
};
const shortNow = division => { const { order, repair } = division; return order && !repair && order.target && !isLocked(division) ? 'defending' : order && !repair && isLocked(division) ? `away ${clockText(order.left)}` : divisionNow(division); };
// Bei mehreren Divisions öffnet ein Klick auf eine Zeile diese Division
const divisionHud = button('', true, event => {
  const { length } = game.divisions, { top, height } = divisionHud.getBoundingClientRect();
  const n = length > 1 && event.detail ? Math.max(0, Math.min(length - 1, Math.floor((event.clientY - top) / height * length))) : shownDivision;
  if (divisionPanel.hidden || n !== shownDivision) { playSound('click'); openDivisions('main', n); } else hideDivisions();
  divisionHud.blur();
});
divisionHud.id = 'divisionHud';
$('hudAlert').after(divisionHud);
function updateDivisionHud() {
  const text = game.divisions.length ? game.divisions.map(d => `${divisionName(d)}: ${divisionNow(d)}${freshReports.has(d) ? ' (new)' : ''}`).join('\n') : 'Found a Division';
  divisionHud.hidden = !game.divisions.length && (game.berry < DIVISION_PRICES[0] || !myTerritories().length);
  if (divisionHud.textContent !== text) divisionHud.textContent = text;
}
on('hud', () => {
  updateDivisionHud();
  if (guardAtk()) $('hudAlert').hidden = true;      // eine Wache kümmert sich schon darum, das steht im Knopf
});
on('crewWindow', () => {
  hideDivisions();
  divisionBox.hidden = !shows('divisions');
  const deal = element('div', 'deal'), { length } = game.divisions;
  divisionLabel.textContent = `Divisions (${length})`;
  deal.append(button(length ? `Command ${yourDivisions()}` : 'Found a Division', true, () => openDivisions()));
  divisionRows.replaceChildren(...(length ? game.divisions.map(division => element('p', '', `${DIVISION_NAMES[game.divisions.indexOf(division)]}: ${division.members.length
    ? `${plural(division.members.length, 'member')}${division.deckhands.count ? ` and ${division.deckhands.count} lower tier` : ''}, ${divisionAtk(division).toLocaleString('en-US')} ATK` : 'no commander yet'}`))
    : [element('p', '', 'None yet. A Division guards all your islands and conquers new ones.')]), deal);
});
const divisionBox = element('details'), divisionRows = element('div'), divisionLabel = element('summary');
divisionRows.id = 'divisionRows';
divisionBox.append(divisionLabel, divisionRows);
$('territories').closest('details').before(divisionBox);
tune('crewPeople', people => [...people, ...divisionPeople(game)]);      // für das Kopfgeld der ganzen Crew

// Direkt vom Fenster einer Insel aus losschicken
on('place', place => {
  if (place.crew || !maySend(place) || !place.enemy && placeUnderShip() === place) return;
  const ready = game.divisions.filter(division => isOnGuard(division) && !isTargeted(place));
  if (!ready.length) return;
  const deal = element('div', 'deal');
  if (ready.length > 1) deal.append(element('div', 'label sendLabel', 'Send a Division:'));
  deal.append(...ready.map(division => {
    const name = divisionName(division), b = button(`${ready.length > 1 ? name.split(' ')[0] : `Send your ${name}`}: ${Math.round(conquerChance(division, place) * 100)}%`, true, () => askToConquer(division, place));
    b.setAttribute('aria-label', `Send your ${name}, ${b.textContent}`);
    return b;
  }));
  if (place.enemy) $('placeInfo').firstChild.after(deal);
  else $('placeInfo').append(deal);
});

// Wo die Schiffe der Divisions gerade zu sehen sind: [[Division, { x, y, w, h }]] in Tiles
const divisionSpots = () => game.divisions.flatMap(division => {
  const { order, ship } = division, island = order?.target && islandNamed(order.target);
  if (!island) return [];
  const { x, y } = islandBox(island), { w, h } = SHIPS[ship], far = Math.min(1, order.left / ORDERS[order.type].time(island, division));
  return [[division, { x: x - w - far * 3, y, w, h }]];
});
// Das Schiff der Division liegt an der Insel, um die sie sich gerade kümmert, und kommt ihr dabei immer näher
on('drawMap', (g, camX, camY, now) => {
  for (const [division, { x, y, w }] of divisionSpots()) {
    const px = x * TILE - camX, py = y * TILE - camY;
    drawShip('fleet', division.ship, 'side', false, px, py, now, false, 2);
    emit('divisionShip', g, game.divisions.indexOf(division), px, py, w * TILE, now);
  }
});

on('idle', () => {
  if (!game.guardsMoved || !quietNow()) return;
  delete game.guardsMoved;
  unsaved = true;
  releaseKeys();
  const [division] = game.divisions;
  ask({
    title: division ? 'Your guards are now a Division!' : 'Guards have changed',
    text: division ? `Your old guards sail together as your ${DIVISION_NAMES[0]} now, led by ${division.members[0].name}. They guard all your islands in this sea at once, and they can conquer new ones for you. Lower tier members who stood guard are back on your ship.`
      : 'Your lower tier members are back on your ship. A Division now guards all your islands at once, and you can found one in the crew window.',
    buttons: [...(division ? [{ label: 'Show me', action: () => openDivisions() }] : []), { label: 'Continue' }],
  });
});
