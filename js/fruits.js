// ---------- Teufelsfrüchte: Symbole, Kauf und Inventar ----------
const UNKNOWN_FRUIT = 'Unknown Devil Fruit';
const FRUIT_COLORS = { zoan: '#3f8f46', paramecia: '#8a4fc0', logia: '#d07a16', unknown: '#5b6b80' };
const FRUIT_SYMBOLS = {
  // Pfote
  zoan: `<g fill="#fff"><ellipse cx="12" cy="19.5" rx="4.2" ry="3.3"/><circle cx="6.8" cy="15.5" r="1.7"/>
    <circle cx="10.2" cy="12.6" r="1.7"/><circle cx="13.8" cy="12.6" r="1.7"/><circle cx="17.2" cy="15.5" r="1.7"/></g>`,
  // Körper
  paramecia: `<circle cx="12" cy="11.5" r="2.3" fill="#fff"/>
    <path d="M12 14v5M7.5 15.5h9M12 19l-3 4.5M12 19l3 4.5" stroke="#fff" stroke-width="2" fill="none"/>`,
  // Blitz
  logia: '<path d="M14 8.5L7 17.5h4.2L9.5 24.5 17 14.8h-4.4z" fill="#fff"/>',
  unknown: '<text x="12" y="21.5" text-anchor="middle" font-size="16" font-weight="bold" fill="#fff">?</text>',
};
// Frucht mit Stiel und Kringeln, darauf das Symbol der Art; ohne Art mit Fragezeichen
function fruitIcon(type = 'unknown', size = 24) {
  const icon = element('span', 'fruitIcon');
  icon.innerHTML = `<svg width="${size}" height="${size * 28 / 24}" viewBox="0 0 24 28" aria-hidden="true">
    <path d="M12 6c0-3 2-5 5-5" stroke="#8fbf4d" stroke-width="2.4" fill="none"/>
    <path d="M12 6C5 3.5 1 9 2 16c1 7 6 11 10 11s9-4 10-11c1-7-3-12.5-10-10z" fill="${FRUIT_COLORS[type]}"/>
    <path d="M4 12c0-3 3-4 4-2M20 12c0-3-3-4-4-2M4.5 20c2 0 2 2 1 3M19.5 20c-2 0-2 2-1 3" stroke="#fff" stroke-opacity=".45" fill="none"/>
    ${FRUIT_SYMBOLS[type]}</svg>`;
  return icon;
}

function buyFruit(island) {
  if (!island.fruitPrice || game.berry < island.fruitPrice) return;
  playSound('coin');
  game.berry -= island.fruitPrice;
  delete island.fruitPrice;
  game.inventory.push({ fruit: randomFruit() });
  showToast('The Devil Fruit is now in your inventory.');
  afterDeal();
  openCrewPart('inventory');
}

// Inventar im Crew-Fenster: { fruit, known? } ist eine Teufelsfrucht, ohne known kennt der Spieler die Art noch nicht.
// { weapon } ist eine Waffe (js/weapons.js).
function inventoryRows() {
  const reds = redsRead() || game.newWorldSeen ? [element('p', '', `Red Poneglyphs read: ${redsRead()} of ${RED_PONEGLYPHS}`)] : [];
  if (game.potions) reds.push(element('p', '', `Potions for your Doctor: ${game.potions} of ${POTIONS_MAX}`));
  if (!game.inventory.length) return reds.length ? reds : [element('p', '', 'Empty')];
  // Erst die Früchte, dann die Waffen, die stärksten oben. n bleibt der Platz in game.inventory.
  const sorted = game.inventory.map((item, n) => [item, n]).sort(([a], [b]) => !!a.weapon - !!b.weapon || (a.weapon ? b.weapon.atk - a.weapon.atk : !!b.known - !!a.known));
  return reds.concat(sorted.map(([item, n]) => {
    const row = button('', true, () => item.weapon ? askWhoGets(n) : askWhoEats(n));
    row.className = 'item';
    if (item.weapon) {
      row.append(weaponTag(item.weapon), element('span', 'atk', `+${item.weapon.atk} ATK`));
      return row;
    }
    if (item.known) row.append(fruitIcon(item.fruit), element('span', '', `${FRUITS[item.fruit].name} Devil Fruit`), element('span', 'atk', `+${FRUITS[item.fruit].atk} ATK`));
    else row.append(fruitIcon(), element('span', '', UNKNOWN_FRUIT));
    return row;
  }));
}

function askWhoEats(n) {
  releaseKeys();
  const item = game.inventory[n], fruit = FRUITS[item.fruit], canIdentify = !item.known && hasPoneglyph('fruits');
  const list = element('ul', 'members');
  // Wer schon eine hat, kommt ans Ende
  list.append(...byStrength(game.crew.members).sort((a, b) => !!a.fruit - !!b.fruit).map(member => {
    const row = memberRow(member, member === game.crew.members[0]);
    row.append(button('Give', !member.fruit, () => eatFruit(n, member)));
    return row;
  }));
  ask({
    title: `Who should eat the ${item.known ? fruit.name : 'Devil'} Fruit?`,
    text: (item.known ? `It adds ${fruit.atk} ATK.` : canIdentify ? 'Your Poneglyph can tell you what it is.' : 'You will only find out what it is afterwards.') + ' Nobody can eat more than one.',
    content: list,
    buttons: [...(canIdentify ? [{ label: 'Identify', action: () => identifyFruit(n) }] : []), { label: 'Keep it for now' }],
  });
}

function identifyFruit(n) {
  const item = game.inventory[n];
  if (!item?.fruit || !hasPoneglyph('fruits')) return;
  item.known = true;
  playSound('magic');
  afterDeal();
  const { name, atk } = FRUITS[item.fruit], view = element('div', 'eaten');
  view.append(fruitIcon(item.fruit, 72), element('b', '', name), element('span', '', `+${atk} ATK`));
  ask({ title: 'The Poneglyph reveals your Devil Fruit!', content: view, buttons: [{ label: 'Give it to somebody', action: () => askWhoEats(n) }, { label: 'Keep it for now' }] });
}

function eatFruit(n, member) {
  const item = game.inventory[n];
  if (member.fruit || !item?.fruit) return;
  game.inventory.splice(n, 1);
  playSound('magic');
  member.fruit = item.fruit;
  const { name, atk } = FRUITS[member.fruit];
  afterDeal();
  const view = element('div', 'eaten');
  view.append(fruitIcon(member.fruit, 72), element('b', '', name), element('span', '', `+${atk} ATK`));
  ask({ title: `${member.name} ate the Devil Fruit!`, content: view, buttons: [{ label: 'Continue' }] });
}
