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
  game.inventory.push('fruit');
  showToast('The Devil Fruit is now in your inventory.');
  afterDeal();
  showCrew(game);
}

// Inventar im Crew-Fenster; bisher gibt es nur unbekannte Früchte
function inventoryRows() {
  if (!game.inventory.length) return [element('p', '', 'Empty')];
  return game.inventory.map((item, n) => {
    const row = button('', true, () => askWhoEats(n));
    row.className = 'item';
    row.append(fruitIcon(), element('span', '', UNKNOWN_FRUIT));
    return row;
  });
}

function askWhoEats(n) {
  releaseKeys();
  const list = element('ul', 'members');
  list.append(...game.crew.members.map((member, m) => {
    const row = memberRow(member, m === 0);
    row.append(button('Give', !member.fruit, () => eatFruit(n, member)));
    return row;
  }));
  ask({
    title: 'Who should eat the Devil Fruit?',
    text: 'You will only find out what it is afterwards. Nobody can eat more than one.',
    content: list,
    buttons: [{ label: 'Keep it for now' }],
  });
}

function eatFruit(n, member) {
  if (member.fruit || game.inventory[n] !== 'fruit') return;
  game.inventory.splice(n, 1);
  playSound('magic');
  member.fruit = randomFruit();
  const { name, atk } = FRUITS[member.fruit];
  afterDeal();
  const view = element('div', 'eaten');
  view.append(fruitIcon(member.fruit, 72), element('b', '', name), element('span', '', `+${atk} ATK`));
  ask({ title: `${member.name} ate the Devil Fruit!`, content: view, buttons: [{ label: 'Continue' }] });
}
