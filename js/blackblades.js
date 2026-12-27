// ---------- Schwarze Klingen: wer mit einer berühmten Klinge andere Träger besiegt, färbt sie Sieg für Sieg dunkler ----------
// Es zählt eine Klinge an Bord, deren Träger Armament Haki hat. Kommen mehrere infrage, wird eine dunkler, und der Spieler kann im Siegfenster eine andere wählen.
// Ganz schwarz trifft nur der Stil härter, die ATK bleibt gleich.
// game.blades[id].dark: Siege, 1 bis DARK_WINS (fehlt = 0). Eine geerbte Klinge bringt ihren Wert als weapon.dark mit, keepBlades (js/blades.js) übernimmt ihn.
const BLACK_EDGE = 1.3;                              // so viel mehr richtet der Stil einer schwarzen Klinge an
const BLACK_TEXT = `${Math.round((BLACK_EDGE - 1) * 100)}% harder`;
const isBlack = id => darkOf(id) >= DARK_WINS;
const darkDots = id => '●'.repeat(darkOf(id)) + '○'.repeat(DARK_WINS - darkOf(id));
saveChecks.push(g => BLADE_IDS.every(id => { const { dark } = g.blades[id]; return dark === undefined || Number.isInteger(dark) && dark >= 0 && dark <= DARK_WINS; }));

function setDark(id, dark) {
  game.blades[id].dark = dark;
  unsaved = true;
  afterDeal();
}
const darkBearers = () => game.crew.members.filter(m => isBlade(m.weapon?.blade) && game.blades[m.weapon.blade].state === 'won' && !isBlack(m.weapon.blade));
on('win', ({ place, view }) => {
  if (!place.bearer || !place.crew) return;
  const carried = darkBearers(), able = carried.filter(m => m.haki.includes('armament')), after = view.querySelector('.bladeWon') || view.querySelector('.battleResult');
  if (!able.length) {
    if (carried.length) after.after(element('p', 'label', `${carried[0].name}'s blade stays as it is. It only darkens in the hands of somebody with Armament Haki.`));
    return;
  }
  // Von selbst die dunkelste, bei Gleichstand die stärkste
  able.sort((a, b) => darkOf(b.weapon.blade) - darkOf(a.weapon.blade) || b.weapon.atk - a.weapon.atk);
  const box = element('div', 'bladeWon bladeDark'), before = Object.fromEntries(able.map(m => [m.weapon.blade, darkOf(m.weapon.blade)]));
  const choose = member => {
    const id = member.weapon.blade, { name, move } = BLADES[id];
    for (const other in before) if (darkOf(other) !== before[other]) setDark(other, before[other]);
    setDark(id, before[id] + 1);
    box.replaceChildren(element('b', '', isBlack(id) ? `${name} has turned black!` : `${name} grows darker`), bladePicture(id), element('div', 'darkDots', darkDots(id)),
      element('p', '', isBlack(id) ? `${member.name}'s blade is black forever. ${move.name} now hits ${BLACK_TEXT}.` : `${member.name} carried it to victory. ${DARK_WINS - darkOf(id)} more ${DARK_WINS - darkOf(id) === 1 ? 'win' : 'wins'} over famous bearers, and it turns black.`));
    if (able.length < 2) return;
    const deal = element('div', 'deal');
    deal.append(element('span', 'label', 'Darken another one:'), ...able.filter(m => m !== member).map(m => button(BLADES[m.weapon.blade].name, true, () => choose(m))));
    box.append(deal);
  };
  choose(able[0]);
  after.after(box);
});

// ---------- Wirkung im Kampf ----------
for (const id of BLADE_IDS) {
  const { text } = BLADES[id].move;
  Object.defineProperty(SPECIALS[id], 'text', { enumerable: true, get: () => game && isBlack(id) ? `${text} Black blade: ${BLACK_TEXT}.` : text });
}
tune('moveValues', ([deal, take], fight, move) => [isBlade(move) && isBlack(move) ? deal * BLACK_EDGE : deal, take]);
// Was nicht über den Schlag selbst läuft: Blutung und zurückgegebener Schaden
tune('hit', (hit, fight, move) => {
  if (!isBlade(move) || !isBlack(move)) return hit;
  const { reply, adds } = SPECIALS[move];
  if (reply) hit.dealt += Math.round(hit.taken * reply * (BLACK_EDGE - 1));
  if (adds?.[0].foeBurn) { const wound = fight.effects.findLast(e => e.foeBurn === adds[0].foeBurn); if (wound) wound.foeBurn = Math.round(wound.foeBurn * BLACK_EDGE); }
  return hit;
});

// ---------- Anzeige ----------
tune('weaponGlow', (color, { blade }) => isBlade(blade) && isBlack(blade) ? '#ff3048' : color);
tune('weaponTag', (tag, { blade }) => {
  if (!isBlade(blade) || !darkOf(blade) || game.blades[blade].state !== 'won') return tag;
  if (isBlack(blade)) tag.classList.add('black');
  tag.title += isBlack(blade) ? ` Black blade: ${BLACK_TEXT}.` : ` ${darkOf(blade)} of ${DARK_WINS} wins until it turns black.`;
  return tag;
});
