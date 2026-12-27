// ---------- Inherited Will: nach einem Game Over oder dem großen Schatz fährt ein Erbe in einer neuen Welt weiter ----------
// Der Erbe bekommt genau ein Erbstück: eine Waffe, einen Schüler oder einen gelesenen Poneglyph. Der alte Spielstand bleibt
// unangetastet, bis das neue Spiel wirklich losgeht (startGame am Ende der Einrichtung).
// game.ancestors = [{ captain, crew, over, sea, treasure, gift }], der neueste zuerst. over: wer ihn besiegt hat, oder null.
// game.generation: der wievielte Captain der Linie das ist.
// Eine geerbte Waffe hat zusätzlich full, ihre volle ATK. atk ist immer der Wert, der im aktuellen Meer zählt. So rechnet
// das ganze Spiel überall mit demselben Wert und muss von Erbstücken nichts wissen.
const HEIR_WEAPON_CAPS = { ocean: 20, grand: 60, newWorld: Infinity };
const STUDENT_ATK = 25;
const ANCESTORS_MAX = 5;
const ANCESTOR_TEXT = 60;            // so lang darf ein Text im Stammbaum höchstens sein

const isEnded = g => !!(g.over || g.treasure);

// ---------- Geerbte Waffen ----------
function weaponCap({ ship: { x, y } }) {
  const sea = world[key(x, y)];
  if (sea === OCEAN || sea === PASS) return HEIR_WEAPON_CAPS.ocean;
  return sea === GRAND && seaAt(x) === 1 ? HEIR_WEAPON_CAPS.newWorld : HEIR_WEAPON_CAPS.grand;
}
const allWeapons = g => [...(g.inventory || []), ...ownPeople(g)].map(owner => owner.weapon).filter(Boolean);
// Passt die Erbstücke an das aktuelle Meer an und gibt die geänderten zurück
function wakeHeirlooms(g) {
  const cap = weaponCap(g), changed = allWeapons(g).filter(w => w.full !== undefined && (w.unforged ?? w.atk) !== Math.min(w.full, cap));
  for (const weapon of changed) { weapon.atk = Math.min(weapon.full, cap); delete weapon.unforged; }
  return changed;
}
on('hud', () => {                    // kommt nach jedem Schritt, also auch beim Wechsel in ein anderes Meer
  const [weapon] = wakeHeirlooms(game);
  if (!weapon) return;
  unsaved = true;
  updateHud();
  if (!$('crewPanel').hidden) showCrew(game);
  showToast(`${weapon.name} grows stronger: ${weapon.atk < weapon.full ? `${weapon.atk} of ${weapon.full}` : weapon.full} ATK!`, 6000);
});
tune('weaponTag', (tag, { name, atk, full }) => {
  if (full === undefined) return tag;
  if (atk < full) tag.append(element('span', 'sealed', `(${atk} of ${full} ATK)`));
  tag.title = `${name}, an heirloom: +${atk} ATK${atk < full ? `. ${heirloomRule(full)}` : ''}`;
  return tag;
});
function heirloomRule(full) {
  const { ocean, grand } = HEIR_WEAPON_CAPS;
  if (full <= ocean) return `It gives ${full} ATK.`;
  return `It gives ${ocean} ATK in the four oceans, ${full > grand ? `${grand} on the Grand Line and its full ${full} in the New World` : `and its full ${full} from the Grand Line on`}.`;
}

// ---------- Was sich vererben lässt ----------
// Jedes Erbstück: { name, detail, picture?, text, give(g) }. give trägt es in das neue Spiel ein.
function legacyWeapons(saved) {
  return allWeapons(saved).map(({ name, atk, rare, blade, unforged = atk, full = unforged }) => ({ name, full, rare, blade, dark: saved.blades?.[blade]?.dark })).sort((a, b) => b.full - a.full).map(({ name, full, rare, blade, dark }) => ({
    name, detail: `${full} ATK`, picture: icon(tuned('weaponIcon', 'weapon', { blade })), text: heirloomRule(full),
    give: g => g.inventory.push({ weapon: { name, atk: full, ...(rare && { rare }), ...(blade && { blade }), ...(dark && { dark }), full } }),
  }));
}
function legacyStudents(saved) {
  return tuned('students', [...saved.crew.members.slice(1), ...divisionPeople(saved)], saved).filter(p => !p.legend).sort((a, b) => !!b.role - !!a.role || fullAtk(b) - fullAtk(a)).map(({ name, role = null }) => ({
    name, detail: role ? ROLES[role].name : 'Fighter', picture: portrait({ name, role }),
    text: `They join you with ${STUDENT_ATK} ATK${role ? ` as your ${ROLES[role].name}` : ''}, but without Haki, Devil Fruit or weapon.`,
    give: g => g.crew.members.push({ name, atk: STUDENT_ATK, role, haki: [], fruit: null }),
  }));
}
function legacyStones(saved) {
  const read = Object.keys(PONEGLYPHS).filter(name => saved.islands.some(i => i.poneglyph === name && i.poneglyphRead));
  const stones = read.map(name => ({
    name: PONEGLYPHS[name].name, detail: 'Poneglyph', picture: icon('poneglyph'),
    text: `You need no Archaeologist to read this kind of stone. You still have to find one and own its island. ${PONEGLYPHS[name].ability}`,
    give: g => { for (const i of g.islands) if (i.poneglyph === name) i.poneglyphRead = i.inherited = true; },
  }));
  if (saved.islands.some(i => i.red === 'read')) stones.unshift({
    name: 'Red Poneglyph', detail: `1 of ${RED_PONEGLYPHS}`, picture: icon('redPoneglyph'),
    text: `One of the ${RED_PONEGLYPHS} red Poneglyphs counts as read. You still have to read the other ${RED_PONEGLYPHS - 1}, and an Emperor guards each of them.`,
    // Immer genau einer, egal wie viele der Vorgänger gelesen hat: der beim stärksten Kaiser (ganz im Osten, siehe crownEmperors).
    // Bei einem anderen würde es nichts bringen, weil man den stärksten dann trotzdem schlagen müsste.
    give: g => Object.assign(g.islands.filter(i => i.red).reduce((a, b) => b.x > a.x ? b : a), { red: 'read', inherited: true }),
  });
  return stones;
}

// ---------- Ablauf ----------
// Alles läuft im Hauptmenü. source: Slot des Vorgängers, target: Slot für den Erben
function chooseLegacy(source, target = source) {
  const { status, game: saved } = readSlot(source);
  if (status !== 'ok' || !isEnded(saved)) return;
  const captain = saved.crew.members[0].name, groups = [
    ['Weapon', 'weapon', legacyWeapons(saved)], ['Student', 'people', legacyStudents(saved)], ['Poneglyph', 'poneglyph', legacyStones(saved)],
  ].filter(([, , gifts]) => gifts.length);
  const box = element('div', 'legacy');
  box.append(...groups.map(([label, picture, gifts]) => {
    const section = element('details'), title = element('summary', '', `${label} (${gifts.length})`);
    title.prepend(icon(picture));
    section.name = 'legacy';
    section.open = groups.length === 1;      // sonst verdeckt die lange Liste die anderen Arten
    section.append(title, ...gifts.map(gift => {
      const row = button('', true, () => { $('dialog').close(); confirmLegacy(source, target, saved, gift); });
      row.className = 'item';
      row.append(gift.picture, element('span', 'personName', gift.name), element('span', 'atk', gift.detail));
      return row;
    }));
    return section;
  }));
  const replaced = target !== source ? '' : saved.over ? ' The new game takes the place of this finished one once you set sail.' : ' Your current game stays until the heir sets sail.';
  ask({
    title: 'Inherited Will',
    text: (groups.length ? `An heir of ${captain} sails out into a new world and takes exactly one thing along. What shall it be?`
      : `An heir of ${captain} sails out into a new world. There is nothing left to take along but the name.`) + replaced,
    content: box,
    buttons: [
      ...(groups.length ? [] : [{ label: 'Start as the heir', action: () => setUpHeir(target, saved, null) }]),
      { label: 'Cancel' },
      ...(saved.over ? [{ label: 'Start fresh, without an heir', action: () => startSetup(target) }] : []),
    ],
  });
}
function confirmLegacy(source, target, saved, gift) {
  ask({
    title: `Take ${gift.name} along?`,
    text: gift.text + ' Everything else stays behind.',
    buttons: [{ label: 'Yes, start as the heir', action: () => setUpHeir(target, saved, gift) }, { label: 'Choose again', action: () => chooseLegacy(source, target) }],
  });
}
// Ganz normale Einrichtung, aber schon ausgefüllt
function setUpHeir(target, saved, gift) {
  startSetup(target, saved.crew.name.slice(0, 24), heirName(saved.crew.members[0].name), { flag: { ...saved.flag }, legacy: { saved, gift } });
}
// "Stef" -> "Stef II" -> "Stef III"
const ROMAN = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const roman = n => ROMAN.reduce((text, [value, sign]) => { while (n >= value) { text += sign; n -= value; } return text; }, '');
function heirName(name) {
  const numbers = Array.from({ length: 38 }, (_, n) => roman(n + 2)), [, base, sign] = name.match(/^(.+) ([IVX]+)$/) || [, name];
  const next = ' ' + (numbers[numbers.indexOf(sign) + 1] || 'II');       // ohne Zahl ist indexOf -1, also II
  return base.slice(0, 24 - next.length).trimEnd() + next;
}

const ancestorText = text => String(text).slice(0, ANCESTOR_TEXT);
on('newGame', (g, { legacy }) => {
  if (!legacy) return;
  const { saved, gift } = legacy, { over, treasure, ship, crew } = saved;
  g.ancestors = [{
    captain: ancestorText(crew.members[0].name), crew: ancestorText(crew.name), over: over ? ancestorText(over) : null, sea: regionName(ship.x, ship.y), treasure: !!treasure, gift: gift ? ancestorText(gift.name) : null,
  }, ...saved.ancestors].slice(0, ANCESTORS_MAX);
  g.generation = saved.generation + 1;
  if (gift) gift.give(g);
  wakeHeirlooms(g);
  playSound('heir');
});
on('game', g => {
  g.ancestors ??= [];
  g.generation ??= 1;
  wakeHeirlooms(g);
});
saveChecks.push((g, { num, text, list }) => {
  const isShort = t => text(t) && t.length <= ANCESTOR_TEXT, maybe = t => t === null || isShort(t);
  return Number.isInteger(g.generation) && g.generation > 0 && list(g.ancestors) && g.ancestors.length <= ANCESTORS_MAX
    && g.ancestors.every(a => !!a && isShort(a.captain) && isShort(a.crew) && isShort(a.sea) && maybe(a.over) && maybe(a.gift))
    && allWeapons(g).every(w => w.full === undefined || num(w.full));
});

// ---------- Einstiege: Game Over, beendeter Slot, großer Schatz ----------
function leaveForHeir(target) {
  const source = currentSlot;
  leaveGame();
  if (!game) chooseLegacy(source, target);       // sonst ließ sich nicht speichern
}
tune('gameOverButtons', buttons => [{ label: 'Start as an heir', action: () => leaveForHeir() }, ...buttons]);
tune('treasureButtons', buttons => [...buttons, { label: 'Hand over to an heir', action: askToHandOver }]);
on('slot', (slot, saved, open, info) => {
  if (!saved.over) return;
  open.disabled = false;
  open.classList.add('ended');
  info.textContent += '. Click to start as an heir.';
  open.onclick = () => chooseLegacy(slot);
});
// Der laufende Spielstand geht nur verloren, wenn man es hier ausdrücklich wählt und den Erben danach auch startet
function askToHandOver() {
  releaseKeys();
  const free = Array.from({ length: SLOTS }, (_, n) => n + 1).find(slot => readSlot(slot).status === 'empty');
  ask({
    title: 'Hand over to an heir?',
    text: 'You found the great treasure. An heir can now start in a new world and take one thing of yours along. '
      + (free ? `The heir can use the empty save slot ${free}, so you can still play this game. Or the heir replaces this game, and it is gone for good.`
        : 'All save slots are full, so the heir replaces this game, and it is gone for good. To keep it, cancel and free a slot first.'),
    buttons: [
      { label: 'Keep sailing' },
      ...(free ? [{ label: `Use slot ${free}, keep this game`, action: () => leaveForHeir(free) }] : []),
      { label: 'Replace this game', action: () => leaveForHeir() },
    ],
  });
}

// ---------- Stammbaum im Crew-Fenster ----------
const ancestorBox = element('details', 'ancestors');
$('crewRoom').parentNode.before(ancestorBox);
function ancestorRow({ captain, crew, over, sea, treasure, gift }) {
  const row = element('li'), box = element('div', 'personName', captain);
  const end = over && `${treasure ? 'later beaten' : 'Beaten'} by the ${over} (${sea})`;
  box.append(element('div', 'label', crew), element('div', '', [treasure && 'Found the great treasure', end].filter(Boolean).join(', ')));
  if (gift) box.append(element('div', 'label', `Passed on: ${gift}`));
  row.append(portrait({ name: captain }, { captain: true }), box);
  return row;
}
on('crewWindow', () => {
  const { ancestors, generation } = game, parts = [];
  ancestorBox.hidden = !ancestors.length && !game.treasure;
  if (ancestors.length) {
    const list = element('ul', 'members');
    list.append(...ancestors.map(ancestorRow));
    parts.push(element('p', '', `${game.crew.members[0].name} is captain number ${generation} of this line.${generation - 1 > ancestors.length ? ` The last ${ancestors.length} before:` : ''}`), list);
  }
  if (game.treasure) {
    const deal = element('div', 'deal');
    deal.append(button('Hand over to an heir', true, askToHandOver));
    parts.push(deal);
  }
  const summary = element('summary');
  summary.append(icon('heir'), ` Inherited Will${ancestors.length ? ` (${ancestors.length})` : ''}`);
  ancestorBox.replaceChildren(summary, ...parts);
});
