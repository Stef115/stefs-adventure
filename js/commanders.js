// ---------- Commander: ihre Rolle bestimmt, was eine Division besonders gut kann, und Eroberungen machen sie berühmt ----------
// Alles hängt an der Person, nicht an der Division (members[0] führt): Holt man sie zurück, nimmt sie es mit.
//   person.renown: so viele Inseln hat ihre Division unter ihr erobert. Verteidigen und freie Inseln zählen nicht.
//   person.banner = { name, color }: eigenes Banner ab der ersten Stufe, color aus FLAG_COLORS, name darf leer sein
//   person.sworn = true: besiegter Captain, der Treue geschworen hat. Er dient nur in Divisions, nie auf dem eigenen Schiff.
// island.own.fort = true: befestigt · game.supplied: so viele Leute haben Versorgungsfahrten in diesem Meer schon gebracht
const FAME_BANNER = 2, FAME_SWIFT = 4, FAME_VICE = 7;        // so viele eroberte Inseln braucht ein Commander für die nächste Stufe
const FAME_STEPS = [[FAME_BANNER, 'their own banner'], [FAME_SWIFT, 'orders take 25% less time'], [FAME_VICE, 'a vice commander, whose role counts too']];
const RAIDER_TIME = 2 / 3, SWIFT_TIME = .75;                // Anteil der normalen Dauer
const HOSPITAL_REPAIR_MS = 40e3;
const FORTIFY_MS = 3 * 60e3, FORT_SAFE = .5;                // eine befestigte Insel braucht nur noch so viel Wache
const SUPPLY_MS = 3 * 60e3, SUPPLY_PEOPLE = 3, SUPPLY_MAX = 30, SUPPLY_ATK = { ocean: 1, grand: 2, newWorld: 3 };      // je Fahrt, je Meer, ATK je Person
const STONE_MS = 2 * 60e3;
const OATH_STRENGTH = .15, OATH_CHANCE = .5;                // so stark muss die Crew des Besiegten mindestens sein, und so oft will er dann schwören
const BANNER_NAME = 18;

// ---------- Was eine Rolle in der Division bewirkt ----------
const CALLINGS = {
  fighter: { name: 'Raider', text: 'Conquers islands in two thirds of the time.' },
  doctor: { name: 'Field Hospital', text: `Repairs take only ${HOSPITAL_REPAIR_MS / 1000} seconds.` },
  shipwright: { name: 'Fortress Builder', text: `Can fortify your islands: they need ${FORT_SAFE * 100}% less ATK to be safe.`, order: 'fortify' },
  cook: { name: 'Quartermaster', text: `Can fetch ${SUPPLY_PEOPLE} lower tier members at a time.`, order: 'supply' },
  archaeologist: { name: 'Stone Reader', text: 'Can read the Poneglyphs on your islands.', order: 'read' },
};
const callingOf = ({ role }) => role && Object.hasOwn(CALLINGS, role) ? role : 'fighter';
const renownOf = person => person?.renown || 0;
// Der Vice Commander ist der erste an Bord mit einer anderen Rolle, am liebsten einer besonderen
function viceOf({ members: [commander, ...others] }) {
  if (renownOf(commander) < FAME_VICE) return null;
  const different = others.filter(m => callingOf(m) !== callingOf(commander));
  return different.find(m => callingOf(m) !== 'fighter') || different[0] || null;
}
const callingsIn = division => [division.members[0], viceOf(division)].filter(Boolean).map(callingOf);
const swiftTime = (ms, division) => ms * (renownOf(division?.members[0]) >= FAME_SWIFT ? SWIFT_TIME : 1);
tune('conquerTime', (ms, division) => swiftTime(ms, division) * (division && callingsIn(division).includes('fighter') ? RAIDER_TIME : 1));
tune('divisionRepair', (ms, division) => callingsIn(division).includes('doctor') ? HOSPITAL_REPAIR_MS : ms);

// ---------- Besondere Befehle: höchstens einer zur Zeit, solange ist niemand auf Wache ----------
// targets(): passende eigene Inseln, die lohnendste zuerst · label: Knopf · none: warum es gerade nicht geht · done: am Ziel
const freeForOrder = island => !isTargeted(island) && !island.enemy;
const supplyLeft = () => SUPPLY_MAX - game.supplied;
const SPECIAL_ORDERS = {
  fortify: {
    ms: FORTIFY_MS, line: 'to fortify', doing: name => `Fortifying ${name}`, label: ({ name }) => `Fortify ${name}`,
    targets: () => myTerritories().filter(i => !i.own.fort && freeForOrder(i)).sort((a, b) => safeAtk(b) - safeAtk(a)),
    none: () => myTerritories().length ? 'All your islands here are fortified or busy.' : 'You need an island here before they can fortify it.',
    done(division, island) {
      island.own.fort = true;
      playSound('townBuilt');
      report(division, `Fortified ${island.name}. It needs only ${safeAtk(island).toLocaleString('en-US')} ATK to be safe now.`);
    },
  },
  supply: {
    ms: SUPPLY_MS, line: 'to get people', doing: () => 'Looking for people', label: () => `Fetch ${Math.min(SUPPLY_PEOPLE, supplyLeft())} people`,
    targets: () => supplyLeft() > 0 ? [null] : [], none: () => 'Nobody else in this sea wants to come along.',
    done(division) {
      const count = Math.min(SUPPLY_PEOPLE, supplyLeft());
      if (count < 1) return;
      game.supplied += count;
      division.deckhands.count += count;
      division.deckhands.atk += count * SUPPLY_ATK[hereArea()];
      playSound('coin');
      report(division, `Came back with ${plural(count, 'lower tier member')}. ${supplyLeft() ? `Up to ${supplyLeft()} more` : 'Nobody else'} can be found in this sea.`);
    },
  },
  read: {
    ms: STONE_MS, line: 'to read', doing: name => `Reading the Poneglyph on ${name}`, label: ({ name }) => `Read the Poneglyph on ${name}`,
    targets: () => myTerritories().filter(i => i.poneglyph && !i.poneglyphRead && freeForOrder(i)),
    none: () => 'There is no unread Poneglyph on your islands here.',
    done(division, island) {
      if (island.poneglyphRead) return report(division, `The Poneglyph on ${island.name} was already read.`);
      const { name, ability } = PONEGLYPHS[island.poneglyph];
      island.poneglyphRead = true;
      playSound('magic');
      showToast(`${divisionName(division)}: ${name}! ${ability}`, 8000);
      report(division, `Read the Poneglyph on ${island.name}: ${name}.`);
    },
  },
};
for (const [type, order] of Object.entries(SPECIAL_ORDERS)) ORDERS[type] = {
  locked: true, roams: type === 'supply',
  time: (island, division) => swiftTime(order.ms, division),
  line: () => order.line,
  run(division, passed) {
    const { target } = division.order, island = target && islandNamed(target);
    division.order.left -= passed;
    if (division.order.left > 0) return;
    division.order = guardOrder();
    if (target && !island?.own) report(division, `${target} is not yours anymore, so they came back.`);
    else order.done(division, island);
    afterDeal();
  },
  status(division) {
    const deal = element('div', 'deal'), { target } = division.order;
    deal.append(button('Call back', true, () => callBack(division)));
    return statusBox(clockLine('', () => `${order.doing(target)}: ${clockText(divisionLeft(division))}`), clockBar(division, ORDERS[type].time(null, division)), ...awayNote(division, 'Meanwhile'), deal);
  },
};
const canOrder = (division, type) => isOnGuard(division) && callingsIn(division).some(role => CALLINGS[role].order === type);
function giveSpecialOrder(division, type, island) {
  if (!canOrder(division, type) || !SPECIAL_ORDERS[type].targets().includes(island)) return;
  division.order = { type, target: island && island.name, left: ORDERS[type].time(island, division) };
  afterDeal();
}
const orderButton = (division, type, island, label = SPECIAL_ORDERS[type].label(island)) => button(`${label}: ${clockText(ORDERS[type].time(island, division))}`, true, () => giveSpecialOrder(division, type, island));
on('divisionOrders', (division, deal, parts) => {
  for (const { order } of callingsIn(division).map(role => CALLINGS[role])) {
    if (!order) continue;
    const [island] = SPECIAL_ORDERS[order].targets();
    if (island === undefined) parts.push(element('p', 'label', SPECIAL_ORDERS[order].none()));
    else deal.append(orderButton(division, order, island));
  }
});
// Auch direkt im Fenster der Insel, dort sucht man sich das Ziel selbst aus
tune('service', (content, service, island) => {
  const type = { territory: 'fortify', poneglyph: 'read' }[service];
  if (!type || !island.own) return content;
  const able = SPECIAL_ORDERS[type].targets().includes(island) ? game.divisions.filter(d => canOrder(d, type)) : [], deal = element('div', 'deal');
  deal.append(...able.map(d => orderButton(d, type, island, `${type === 'read' ? 'Read' : 'Fortify'} with your ${divisionName(d)}`)));
  return [...content, ...(type === 'fortify' && island.own.fort ? [element('p', 'fresh', `Fortified: it needs ${FORT_SAFE * 100}% less ATK to be safe.`)] : []), ...(able.length ? [deal] : [])];
});
tune('safeAtk', (atk, island) => island.own?.fort ? Math.round(atk * FORT_SAFE / 10) * 10 : atk);
on('leaveSea', () => { game.supplied = 0; });

// ---------- Ruhm ----------
on('divisionWon', division => {
  const [commander] = division.members, before = renownOf(commander);
  commander.renown = before + 1;
  const step = FAME_STEPS.find(([from]) => from === commander.renown);
  if (!step) return;
  if (step[0] === FAME_BANNER) commander.banner = { name: '', color: freeBannerColor() };
  playSound('commanderFame', .5);
  showToast(`${commander.name} is famous for ${commander.renown} conquered islands: ${step[1]}!`, 8000);
});
const bannerOf = division => division?.members[0]?.banner || null;
function freeBannerColor() {
  const used = game.divisions.map(d => bannerOf(d)?.color), free = Object.keys(FLAG_COLORS).filter(color => color !== 'blue' && !used.includes(color));
  return pick(free);
}

// ---------- Banner auf der Karte und im Fenster (gezeichnet in js/chimes.js) ----------
const bannerArts = new Map();
function commanderBanner({ color }, n) {
  const id = color + n;
  if (!bannerArts.has(id)) {
    const main = FLAG_COLORS[color], bright = ['gold', 'white'].includes(color);
    const light = '#' + [1, 3, 5].map(at => Math.min(255, parseInt(main.slice(at, at + 2), 16) + 60).toString(16).padStart(2, '0')).join('');
    bannerArts.set(id, drawDivisionBanner(n, [main, light, darker(main, .7), bright ? '#24212b' : '#ffffff', '#ffd84a']));
  }
  return bannerArts.get(id);
}
tune('divisionBanner', (art, n) => { const banner = bannerOf(game.divisions[n]); return banner ? commanderBanner(banner, n) : art; });
function changeBanner(division) {
  const [commander] = division.members, choice = { ...commander.banner }, n = game.divisions.indexOf(division);
  const box = element('div', 'bannerEditor'), input = element('input'), swatches = element('div', 'swatches'), preview = element('div', 'bannerPreview');
  input.maxLength = BANNER_NAME;
  input.value = choice.name;
  input.placeholder = 'Name of the Division';
  input.setAttribute('aria-label', 'Name of the Division');
  input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('dialogButtons').firstChild.click(); } };
  const draw = () => {
    preview.replaceChildren(copyCanvas(commanderBanner(choice, n)[0], ''));
    for (const b of swatches.children) { b.classList.toggle('chosen', b.dataset.id === choice.color); b.setAttribute('aria-pressed', b.dataset.id === choice.color); }
  };
  swatches.append(...Object.keys(FLAG_COLORS).map(id => {
    const b = button('', true, () => { choice.color = id; draw(); });
    b.dataset.id = id;
    b.title = id[0].toUpperCase() + id.slice(1);
    b.setAttribute('aria-label', b.title);
    b.style.background = FLAG_COLORS[id];
    return b;
  }));
  box.append(preview, input, swatches);
  releaseKeys();
  ask({ title: `The banner of ${commander.name}`, content: box, buttons: [{ label: 'Hoist it', action: () => {
    commander.banner = { name: input.value.trim().slice(0, BANNER_NAME).trim(), color: choice.color };
    afterDeal();
  } }, { label: 'Cancel' }] });
  draw();
  input.focus();
}

// ---------- Fenster der Division ----------
tune('divisionTitle', (title, division) => {
  const banner = bannerOf(division);
  if (banner?.name) title.append(element('span', 'bannerName', ` "${banner.name}"`));
  return title;
});
const callingLine = (person, title = '') => {
  const { name, text } = CALLINGS[callingOf(person)], line = element('p', 'calling');
  line.append(title, element('b', '', name), `: ${text}`);
  return line;
};
tune('commanderInfo', (parts, division) => {
  const vice = viceOf(division);
  return [...parts, callingLine(division.members[0]), ...(vice ? [callingLine(vice, `Vice commander ${vice.name}, `)] : [])];
});
// Vor der ersten Eroberung gibt es hier noch nichts zu sehen
tune('commanderInfo', (parts, division) => {
  const fame = renownOf(division.members[0]), banner = bannerOf(division), next = FAME_STEPS.find(([from]) => from > fame);
  if (!fame) return parts;
  const bar = element('div', 'trainingBar'), fill = element('div'), row = element('div', 'fameRow'), text = element('div');
  fill.style.width = (next ? fame / next[0] : 1) * 100 + '%';
  bar.append(fill);
  text.append(element('p', '', `Fame: ${plural(fame, 'conquered island')}`), bar, element('p', 'label', next ? `At ${next[0]}: ${next[1]}` : 'Everybody at sea knows this commander.'));
  if (banner) {
    const change = button('', true, () => changeBanner(division));
    change.append(copyCanvas(commanderBanner(banner, game.divisions.indexOf(division))[0], ''));
    change.title = 'Change the banner';
    change.setAttribute('aria-label', change.title);
    change.className = 'bannerButton';
    row.append(change);
  }
  row.append(text);
  return [...parts, row];
});
tune('commanderHint', () => ' Their role decides what the Division does best.');
on('commanderChoice', (person, row) => row.append(callingLine(person)));
on('divisionMember', (division, member, row, back) => {
  if (viceOf(division) === member) row.querySelector('.role').prepend('Vice commander, ');
  if (division.members[0] === member) row.querySelector('.renown')?.remove();      // steht schon darüber
  if (!member.sworn) return;
  const leave = button('Part ways', !isLocked(division), () => askToPart(division, member));
  leave.className = 'demote';
  back.replaceWith(leave);
});
tune('personName', (cell, person) => {
  if (person.renown) cell.append(element('div', 'fame renown', `Took ${plural(person.renown, 'island')} as commander`));
  if (person.sworn) cell.append(element('div', 'fame', 'Swore loyalty over sake'));
  return cell;
});
tune('demoteText', (text, { renown }) => renown ? ` Their fame as a commander is lost too.${text}` : text);

// ---------- Eine Schale Sake: besiegte Captains schwören Treue und führen selbst eine Division ----------
// Erst wenn der zweite Platz frei ist: Mit der ersten Division soll es einfach bleiben. Je Division einer, er braucht keinen der Plätze für Mitglieder.
tune('mayBoard', (may, member) => may && !member.sworn);
const canSwear = division => !isLocked(division) && !division.members.some(m => m.sworn);
function swearOath(division, { name, atk, role, haki, fruit, weapon, power }) {
  if (!canSwear(division)) return;
  division.members.unshift({ name, atk, role, haki, fruit, ...(weapon && { weapon }), ...(power && { power }), sworn: true });
  division.order ||= guardOrder();
  playSound('sakeOath');
}
tune('winOffers', (extras, { enemy, place, strength }) => {
  const [captain] = enemy.crew, ready = game.divisions.filter(canSwear);
  if (!ready.length || divisionPlaces() < 2 || enemy.faction === 'emperor' || place.legend || captain.legend || strength < OATH_STRENGTH || Math.random() >= OATH_CHANCE) return extras;
  return [...extras, {
    person: captain, picture: copyCanvas(sakeCup, 'sakeCup'),
    text: `${captain.name} offers you a cup of sake. They want to lead a Division for you, but will never serve on your own ship.${ready.some(d => d.members.length) ? ' Whoever leads it now stays as a member.' : ''}`,
    choices: () => ready.filter(canSwear).map(d => ({ label: `Lead the ${divisionName(d)}`, result: `Leads your ${divisionName(d)} now`, take: person => swearOath(d, person) })),
  }];
});
const sakeCup = sprite(p => {
  p('#5c1414', 1, 3, 14, 3); p('#c8352c', 2, 3, 12, 2); p('#fff6dd', 3, 3, 10, 1); p('#a82a22', 3, 6, 10, 2); p('#c8352c', 3, 6, 5, 1);
  p('#7d1d18', 5, 8, 6, 1); p('#5c1414', 5, 9, 6, 2); p('#e8c04a', 6, 9, 4, 1); p('#ffffff', 5, 3, 3, 1);
}, 16, 12);
function askToPart(division, member) {
  releaseKeys();
  ask({
    title: `Part ways with ${member.name}?`,
    text: `They leave for good.${member.weapon ? ` You keep ${member.weapon.name}.` : ''}${division.members.length === 1 && division.deckhands.count ? ' Without a commander, the lower tier members come back to your ship.' : ''}`,
    buttons: [{ label: 'No, stay together' }, { label: 'Yes, let them go', action: () => {
      if (isLocked(division) || !division.members.includes(member)) return;
      leaveDivision(division, member);
      dropWeapon(member);
      afterDeal();
    } }],
  });
}

// ---------- Klänge, so leise wie die in js/chimes.js ----------
Object.assign(SOUNDS, {
  commanderFame(t) {                   // zwei Trommeln, ein kleiner Aufstieg, das Tuch schlägt im Wind
    const shift = musicShift();
    [0, .12].forEach(at => thump(t + at, .045));
    [[.18, 67], [.28, 72], [.38, 76]].forEach(([at, note]) => pluckString(soundBus, t + at, note + shift, .7, .05));
    for (let n = 0; n < 3; n++) noise(t + .45 + n * .08, { freq: 620 + n * 90, length: .06, volume: .025, attack: .015, type: 'bandpass' });
  },
  sakeOath(t) {                        // Sake wird eingeschenkt, dann stoßen zwei Schalen an
    const shift = musicShift();
    for (let n = 0; n < 5; n++) tone(soundBus, t + n * .06, { freq: 420 + n * 45, to: 520 + n * 45, length: .05, volume: .02, type: 'sine', attack: .01 });
    [79, 84].forEach((note, n) => bellTone(t + .42 + n * .03, note + shift, .35, .016));
    [55, 60, 67].forEach((note, n) => pluckString(soundBus, t + .6 + n * .05, note + shift, 1, .05));
  },
});

// ---------- Rang und Spielstand ----------
tune('rankGifts', (lines, rank) => typeof DIVISION_PLACES !== 'undefined' && DIVISION_PLACES[rank] > 1 && DIVISION_PLACES[rank - 1] < 2 ? [lines[0], 'Beaten captains may swear loyalty and lead a Division for you.', ...lines.slice(1)] : lines);
on('game', g => { g.supplied ??= 0; });
saveChecks.push((g, { num, text }) => num(g.supplied) && [...g.crew.members, ...divisionPeople(g)].every(({ renown = 0, banner = null, sworn = true }) => num(renown) && sworn === true
  && (banner === null || !!banner && text(banner.name) && banner.name.length <= BANNER_NAME && Object.hasOwn(FLAG_COLORS, banner.color))));
