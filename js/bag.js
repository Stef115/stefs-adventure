// ---------- Begrenztes Inventar: Platz kaufen, Items verkaufen und wegwerfen ----------
// game.bag = so viele Items passen hinein. island.shopBag: ob der Shop dort gerade mehr Platz verkauft.
// Berühmte Klingen (weapon.blade) gibt es nur einmal. Sie brauchen keinen Platz und lassen sich nicht hergeben.
// Beim Kaufen muss Platz sein. Alles andere (Beute, abgelegte Waffen) kommt immer an, danach fragt askToTidy, was weg soll.
const BAG_START = 3, SHOP_BAG_CHANCE = .4;
const BAGS = [
  { size: 5, price: 1e6, area: 'ocean' }, { size: 10, price: 6e6, area: 'ocean' },
  { size: 15, price: 25e6, area: 'grand' }, { size: 20, price: 75e6, area: 'grand' },
  { size: 30, price: 250e6, area: 'newWorld' },
];
const BAG_AREAS = ['ocean', 'grand', 'newWorld'], BAG_PLACES = { grand: 'on the Grand Line', newWorld: 'in the New World' };
const SELL_SHARE = .15, SELL_FRUIT_SHARE = .1, SELL_UNKNOWN_FRUIT = 1.5e6;      // Anteil am Ladenpreis, weniger als beim Einschmelzen daheim

const needsSpace = item => !item.weapon?.blade;
const bagUsed = (g = game) => g.inventory.filter(needsSpace).length;
const bagIsFull = () => bagUsed() >= game.bag;
const nextBag = () => BAGS.find(({ size }) => size > game.bag);
// Alte Spielstände: alles, was schon da ist, behält seinen Platz
on('game', g => {
  if (g.bag !== undefined) return;
  const used = bagUsed(g);
  g.bag = used <= BAG_START ? BAG_START : BAGS.find(({ size }) => size >= used)?.size || used;
});
saveChecks.push(g => Number.isInteger(g.bag) && g.bag >= BAG_START && g.bag <= 1e4);

// ---------- Mehr Platz ----------
const rollBag = island => { island.shopBag = !!island.services?.includes('shop') && Math.random() < SHOP_BAG_CHANCE; };
tune('shopWeapon', (offer, island) => { rollBag(island); return offer; });      // neue Ware
function bagOffer(island) {
  if (island.shopBag === undefined) { rollBag(island); unsaved = true; }
  const next = nextBag();
  if (!island.shopBag || !next) return [];
  if (BAG_AREAS.indexOf(next.area) > BAG_AREAS.indexOf(islandArea(island))) return [element('p', 'label', `A bigger inventory is only sold ${BAG_PLACES[next.area]}.`)];
  const name = element('span', 'personName', 'Bigger inventory');
  name.prepend(icon('shop'), ' ');
  return shopOffer(name, `${game.bag} to ${next.size}`, `Room for ${next.size} items instead of ${game.bag}. Not every shop sells this.`, next.price, true, () => buyBag(island));
}
function buyBag(island) {
  const next = nextBag();
  if (!island.shopBag || !next || game.berry < next.price || BAG_AREAS.indexOf(next.area) > BAG_AREAS.indexOf(islandArea(island))) return;
  playSound('coin');
  game.berry -= next.price;
  game.bag = next.size;
  island.shopBag = false;
  showToast(`Your inventory now has room for ${next.size} items!`);
  afterDeal();
}

// ---------- Verkaufen und wegwerfen ----------
function sellPrice({ weapon, fruit, known, power }) {
  if (fruit) return known ? Math.round(MARKET_FRUIT_PRICE[fruit] * (power ? MARKET_NAMED : 1) * SELL_FRUIT_SHARE / 1000) * 1000 : SELL_UNKNOWN_FRUIT;
  const { rare, unforged = weapon.atk } = weapon, atk = unforged / (rare ? RARE_WEAPON_ATK : 1);
  const { atk: [min, max], price: [low, high] } = WEAPONS[BAG_AREAS.findLast(area => atk >= WEAPONS[area].atk[0]) || 'ocean'];
  return Math.round((low + (high - low) * Math.max(0, Math.min(1, (atk - min) / (max - min)))) * (rare ? RARE_WEAPON_PRICE : 1) * SELL_SHARE / 1000) * 1000;
}
const itemName = item => item.weapon ? item.weapon.name : item.known ? fruitName(item) : UNKNOWN_FRUIT;
// Der Shop, in dem man gerade steht
function shopHere() {
  const place = placeUnderShip();
  return place && !place.crew && !place.enemy && place.services?.includes('shop') ? place : null;
}
function loseItem(item) {
  if (!needsSpace(item) || !game.inventory.includes(item)) return false;
  game.inventory = game.inventory.filter(other => other !== item);
  return true;
}
function sellItem(item) {
  const price = sellPrice(item);
  if (!shopHere() || !loseItem(item)) return;
  game.berry += price;
  playSound('coin');
  showToast(`You sold ${itemName(item)} for ${formatBerry(price)}.`);
  afterDeal();
}
function throwAway(item) {
  if (!loseItem(item)) return;
  playSound('click');
  showToast(`You threw ${itemName(item)} away.`);
  afterDeal();
}
// Zweiter Klick zur Sicherheit: beim Wegwerfen immer, beim Verkaufen nur bei Seltenem und Früchten
let sureItem = null, sureHow = '';
function sureButton(item, how, label, ask, action, redraw) {
  const sure = sureItem === item && sureHow === how;
  const b = button(sure ? 'Really?' : label, true, () => {
    if (ask && !sure) { [sureItem, sureHow] = [item, how]; return redraw(); }
    sureItem = null;
    action(item);
    redraw();
  });
  b.setAttribute('aria-label', `${sure ? 'Really? ' : ''}${label}: ${itemName(item)}`);
  return b;
}
const throwButton = (item, redraw) => sureButton(item, 'throw', 'Throw away', true, throwAway, redraw);
const sellButton = (item, redraw) => sureButton(item, 'sell', `Sell: ${formatBerry(sellPrice(item))}`, !!item.fruit || !!item.weapon.rare, sellItem, redraw);
function itemRow(item, ...buttons) {
  const row = element('div', 'bagItem'), deal = element('div', 'bagButtons'), name = element('span', 'personName');
  if (item.weapon) name.append(weaponTag(item.weapon)); else name.append(item.known ? fruitIcon(item.fruit, 24, item.power) : fruitIcon(), ' ', itemName(item));
  const atk = item.weapon ? item.weapon.atk : item.known && FRUITS[item.fruit].atk;
  deal.append(...buttons);
  row.append(name, ...(atk ? [element('span', 'atk', `+${atk} ATK`)] : []), deal);
  return row;
}
const bagText = () => `${bagUsed()} of ${game.bag}`;
const sellables = () => game.inventory.filter(needsSpace).sort((a, b) => sellPrice(a) - sellPrice(b));
tune('service', (content, service, island) => {
  if (service !== 'shop') return content;
  const items = sellables(), redraw = () => showPlace(island);
  return [...(bagIsFull() ? [element('p', 'warning', `Your inventory is full (${bagText()}). Sell something below, or give it to your crew.`)] : []), ...content, ...bagOffer(island),
    element('h3', '', `Sell (inventory: ${bagText()})`), ...(items.length ? items.map(item => itemRow(item, sellButton(item, redraw))) : [element('p', 'label', 'You have nothing to sell.')])];
});

// ---------- Zu viel dabei: entscheiden, was weg soll ----------
function askToTidy() {
  const giveTo = item => { const n = game.inventory.indexOf(item); if (item.weapon) askWhoGets(n); else askWhoEats(n); };
  const redraw = () => {
    if (bagUsed() > game.bag) return redrawDialog(show);
    dialogAnswered = true;
    $('dialog').close();
  };
  function show() {
    const over = bagUsed() - game.bag, view = element('div', 'tidyBag'), shop = shopHere(), items = game.inventory.filter(needsSpace).reverse();      // Neues zuerst
    view.append(...items.map((item, n) => {
      const row = itemRow(item, button(item.weapon ? 'Give' : 'Eat', true, () => giveTo(item)), ...(shop ? [sellButton(item, redraw)] : []), throwButton(item, redraw));
      if (n < over) row.querySelector('.personName').append(element('span', 'newItem', 'New'));
      return row;
    }));
    ask({
      title: 'Your inventory is full', mustChoose: true, content: view,
      text: `You have ${bagUsed()} items, but room for only ${game.bag}. Give something to your crew${shop ? ', sell it' : ''} or throw it away.${nextBag() ? ' Some shops sell a bigger inventory.' : ''}`,
      buttons: [{ label: over < 3 ? `Throw away ${sellables().slice(0, over).map(itemName).join(' and ')}` : `Throw away the ${over} cheapest items`, action: () => {
        const gone = sellables().slice(0, over).filter(loseItem);
        showToast(`You threw ${gone.map(itemName).join(', ')} away.`);
        afterDeal();
      } }],
    });
  }
  releaseKeys();
  sureItem = null;
  show();
}
on('tick', () => { if (bagUsed() > game.bag && !$('dialog').open) askToTidy(); });
