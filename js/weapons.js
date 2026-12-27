// ---------- Waffen und Potions: Kauf im Shop, Vergabe über das Inventar ----------
// Eine Waffe ist { name, atk, rare } und liegt entweder als { weapon } in game.inventory oder als member.weapon bei jemandem.
// Ihr Bonus kommt wie der einer Teufelsfrucht nach dem Haki dazu und zählt nie zur eigenen ATK.
function randomWeapon(area) {
  const { atk: range, names } = WEAPONS[area], atk = randInt(...range);
  const weapon = Math.random() < RARE_WEAPON_CHANCE ? { name: pick(RARE_WEAPON_NAMES), atk: atk * RARE_WEAPON_ATK, rare: true } : { name: pick(names), atk };
  return { weapon, price: weaponPrice(area, weapon) };
}
function weaponPrice(area, { atk, rare }) {
  const { atk: [minAtk, maxAtk], price: [minPrice, maxPrice] } = WEAPONS[area], luck = .9 + Math.random() * .2;
  const share = (atk / (rare ? RARE_WEAPON_ATK : 1) - minAtk) / (maxAtk - minAtk);
  return Math.round((minPrice + (maxPrice - minPrice) * share) * (rare ? RARE_WEAPON_PRICE : 1) * luck / 10000) * 10000;
}
// Gibt manchen eine eigene Waffe. Sie macht einen Teil der bisherigen ATK aus, insgesamt bleibt jemand also gleich stark.
// Wer so jemanden aufnimmt und degradiert, behält die Waffe.
function armSome(people) {
  for (const person of people) {
    const factor = 2 ** person.haki.length, power = person.atk * factor;
    if (person.weapon || power < ARMED_MIN_ATK || Math.random() >= ARMED_CHANCE) continue;
    const rare = Math.random() < RARE_WEAPON_CHANCE, [min, max] = rare ? ARMED_RARE_SHARE : ARMED_SHARE;
    person.atk = Math.max(1, Math.round(person.atk * (1 - min - (max - min) * Math.random())));
    const atk = power - person.atk * factor;
    const area = Object.keys(WEAPONS).reverse().find(a => atk >= WEAPONS[a].atk[0]) || 'ocean';
    person.weapon = rare ? { name: pick(RARE_WEAPON_NAMES), atk, rare } : { name: pick(WEAPONS[area].names), atk };
  }
  return people;
}
// island.shopWeapon ist { weapon, price } oder null
function stockWeapon(island) {
  island.shopWeapon = tuned('shopWeapon', island.services.includes('shop') && Math.random() < SHOP_WEAPON_CHANCE ? randomWeapon(islandArea(island)) : null, island);
}

function buyWeapon(island) {
  const offer = island.shopWeapon;
  if (!offer || game.berry < offer.price || bagIsFull()) return;
  playSound('coin');
  game.berry -= offer.price;
  game.inventory.push({ weapon: offer.weapon });
  island.shopWeapon = null;
  showToast(`${offer.weapon.name} is now in your inventory.`);
  afterDeal();
  openCrewPart('inventory');
}
function buyPotion() {
  if (game.potions >= POTIONS_MAX || game.berry < POTION_PRICE) return;
  playSound('coin');
  game.berry -= POTION_PRICE;
  game.potions++;
  afterDeal();
}
// Im Ernstfall rettet der Doctor die Crew mit Potions, ohne selbst zu sterben
const canUsePotions = () => hasRole('doctor') && game.potions >= POTIONS_PER_RESCUE;

function weaponTag(weapon) {
  const tag = element('span', weapon.rare ? 'weapon rare' : 'weapon');
  tag.append(icon(tuned('weaponIcon', 'weapon', weapon)), weapon.name);
  tag.title = `${weapon.name}: +${weapon.atk} ATK`;
  return tuned('weaponTag', tag, weapon);
}
function shopOffer(name, atk, text, price, enabled, buy) {
  const head = element('div', 'personHead'), deal = element('div', 'deal');
  head.append(name, ...(atk ? [element('div', 'atk', atk)] : []));
  deal.append(button(`Buy: ${formatBerry(price)}`, enabled && game.berry >= price, buy));
  return [head, ...(text ? [element('p', '', text)] : []), deal];
}
function weaponOffer(island) {
  const { weapon, price } = island.shopWeapon;
  return shopOffer(weaponTag(weapon), `+${weapon.atk} ATK`, weapon.rare ? 'A rare weapon with a name of its own.' : '', price, !bagIsFull(), () => buyWeapon(island));
}
function potionOffer() {
  const name = element('span', 'personName', 'Potion');
  name.prepend(icon('potion'), ' ');
  return shopOffer(name, `${game.potions} of ${POTIONS_MAX}`, `Equipment for your Doctor: ${POTIONS_PER_RESCUE} potions save you from one game over, and your Doctor survives.`,
    POTION_PRICE, game.potions < POTIONS_MAX, buyPotion);
}

function askWhoGets(n) {
  releaseKeys();
  const { weapon } = game.inventory[n], list = element('ul', 'members');
  // Wer noch keine Waffe hat, steht oben
  list.append(...byStrength(game.crew.members).sort((a, b) => !!a.weapon - !!b.weapon).map(member => {
    const row = memberRow(member, member === game.crew.members[0]);
    row.append(button(member.weapon ? 'Swap' : 'Give', true, () => { giveWeapon(n, member); $('dialog').close(); }));
    return row;
  }));
  ask({
    title: `Who should carry ${weapon.name}?`,
    text: `+${weapon.atk} ATK. ${tuned('weaponRule', '', weapon)}Everybody can carry one weapon. You always get it back if they leave your crew.`,
    content: list,
    buttons: [{ label: 'Keep it for now' }],
  });
}
function giveWeapon(n, member) {
  const [{ weapon }] = game.inventory.splice(n, 1);
  dropWeapon(member);
  member.weapon = weapon;
  playSound('magic');
  showToast(`${member.name} now carries ${weapon.name}.`);
  afterDeal();
}
// Waffe zurück ins Inventar: beim Tauschen, Degradieren und wenn der Träger stirbt
function dropWeapon(member) {
  if (!member.weapon) return;
  game.inventory.push({ weapon: member.weapon });
  delete member.weapon;
}
const weaponKept = ({ weapon }) => weapon ? ` You keep ${weapon.name}.` : '';
function takeOffWeapon(member) {
  showToast(`${member.weapon.name} is back in your inventory.`);
  dropWeapon(member);
  afterDeal();
}
