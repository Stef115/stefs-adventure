// ---------- Eigene Piratenflagge: Zeichen und Farben für Segel, Wimpel und die Flaggen auf eigenen Inseln ----------
// game.flag = { symbol, color, ink, sail }. Jedes Zeichen ist 7 Pixel breit.
const SYMBOLS = {
  star: { name: 'Star', rows: ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'] },
  skull: { name: 'Skull', rows: SKULL },
  bones: { name: 'Crossbones', rows: ['#.....#', '.#.#.#.', '..###..', '..#.#..', '..###..', '.#.#.#.', '#.....#'] },
  anchor: { name: 'Anchor', rows: ['..###..', '..#.#..', '..###..', '...#...', '#..#..#', '##.#.##', '.#####.'] },
  heart: { name: 'Heart', rows: ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'] },
  flame: { name: 'Flame', rows: ['...#...', '..##...', '..###.#', '#.#####', '#######', '##.#.##', '.##.##.'] },
  moon: { name: 'Moon', rows: ['..###..', '.##....', '##.....', '##.....', '##.....', '.##...#', '..####.'] },
  crown: { name: 'Crown', rows: ['#..#..#', '#..#..#', '##.#.##', '#######', '#######', '.......', '#######'] },
  wave: { name: 'Wave', rows: ['..###..', '.##..#.', '##.....', '##.....', '###...#', '.######', '#######'] },
  cat: { name: 'Cat', rows: ['#.....#', '##...##', '#######', '#.###.#', '#######', '.##.##.', '..###..'] },
  swords: { name: 'Swords', rows: ['#.....#', '##...##', '.##.##.', '..###..', '..###..', '##...##', '#.....#'] },
  bolt: { name: 'Lightning', rows: ['...###.', '..###..', '.###...', '.######', '...##..', '..##...', '.##....'] },
  crab: { name: 'Crab', rows: ['#.....#', '##...##', '.#.#.#.', '.#####.', '#######', '.#####.', '#.#.#.#'] },
  eye: { name: 'Eye', rows: ['..###..', '.#...#.', '#..#..#', '#.###.#', '#..#..#', '.#...#.', '..###..'] },
};
const FLAG_COLORS = { red: '#d8322a', black: '#24212b', blue: '#2f62cf', green: '#2b9a52', purple: '#7c3fb5', orange: '#e67a22', pink: '#e0559a', teal: '#1f9a9a', gold: '#d9a520', white: '#eef2f6' };
const SAILS = {
  cream: ['#fffaf0', '#efe3c8', '#d3c19b'], black: ['#4a4654', '#35323d', '#23212a'], sky: ['#d7efff', '#a9d4f2', '#7bb0d8'], rose: ['#ffdfe6', '#f3b7c5', '#d98ea2'],
  sand: ['#f6d99a', '#e3bb6c', '#bd9147'], mint: ['#d8f7e2', '#a8e0bd', '#78bd95'], violet: ['#e2d4fa', '#c0a7e8', '#9779c9'], blood: ['#d0524a', '#a83630', '#7d2420'],
};
const DEFAULT_FLAG = { symbol: 'star', color: 'red', ink: 'white', sail: 'cream' };
const randomFlag = () => {
  const [color, ink] = [Object.keys(FLAG_COLORS), Object.keys(FLAG_COLORS)].map(pick);
  return ink === color ? randomFlag() : { symbol: pick(Object.keys(SYMBOLS).filter(symbolIsFree)), color, ink, sail: pick(Object.keys(SAILS)) };
};
// Manche Zeichen muss man sich erst verdienen: tune('lockedSymbols') gibt { zeichen: 'Bedingung' } zurück
const lockedSymbols = () => tuned('lockedSymbols', {});
const symbolIsFree = symbol => !(symbol in lockedSymbols());

const darker = (color, factor) => '#' + [1, 3, 5].map(n => Math.round(parseInt(color.slice(n, n + 2), 16) * factor).toString(16).padStart(2, '0')).join('');
function flagLook({ symbol, color, sail }) {
  const tones = SAILS[sail], main = FLAG_COLORS[color];
  // Auf dem Segel steht das Zeichen in der Farbe der Flagge, solange man es dort erkennt
  const light = c => [1, 3, 5].reduce((sum, n) => sum + parseInt(c.slice(n, n + 2), 16), 0);
  const mark = Math.abs(light(main) - light(tones[0])) > 170 ? main : light(tones[0]) > 380 ? '#24212b' : '#eef2f6';
  return { sail: tones, flag: main, trim: '#d8a93a', emblem: SYMBOLS[symbol].rows, mark };
}
const flagFrames = ({ symbol, color, ink }) => makeFlag(FLAG_COLORS[color], darker(FLAG_COLORS[color], .82), p => stamp(p, FLAG_COLORS[ink], 4, SYMBOLS[symbol].rows.length > 6 ? 2 : 3, SYMBOLS[symbol].rows));
const shipArtOf = (look, level) => ({ side: drawShipSide(look, level), up: drawShipFront(look, level, true), down: drawShipFront(look, level, false) });

function applyFlag(flag) {
  const plain = flagLook(flag), look = tuned('shipLook', plain), arts = l => SHIPS.map((_, level) => shipArtOf(l, level));
  shipArts.fleet = arts(plain);      // Schiffe der Divisions: ohne Trophäen
  shipArts.player = tuned('ownShips', look === plain ? shipArts.fleet : arts(look), look);
  FLAGS.own = flagFrames(flag);
}
const validFlag = f => !!f && [[SYMBOLS, 'symbol'], [FLAG_COLORS, 'color'], [FLAG_COLORS, 'ink'], [SAILS, 'sail']].every(([list, part]) => Object.hasOwn(list, f[part]));
on('game', g => { if (!validFlag(g.flag)) g.flag = { ...DEFAULT_FLAG }; });
on('newGame', (g, options) => { if (options.flag) g.flag = { ...options.flag }; });
on('start', () => applyFlag(game.flag));
saveChecks.push(g => validFlag(g.flag));

// ---------- Editor: beim Start eines neuen Spiels und später im Crew-Fenster ----------
// flag wird direkt verändert
function flagEditor(flag, level = 1) {
  const box = element('div', 'flagEditor'), preview = makeCanvas(150, 84), g = preview.getContext('2d');
  preview.className = 'flagPreview';
  preview.setAttribute('aria-hidden', 'true');
  const locked = lockedSymbols();
  const group = (name, key, options, paint) => {
    const row = element('div', 'swatches');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', name);
    for (const [id, title] of options) {
      const b = button('', !(key === 'symbol' && id in locked), () => { flag[key] = id; draw(); });
      b.title = key === 'symbol' && id in locked ? `${title}. Locked: ${locked[id]}` : title;
      b.setAttribute('aria-label', b.title);
      b.dataset.id = id;
      paint(b, id);
      row.append(b);
    }
    row.dataset.key = key;
    box.append(element('div', 'label', name), row);
  };
  const capital = id => id[0].toUpperCase() + id.slice(1);
  box.append(preview);
  group('Symbol', 'symbol', Object.entries(SYMBOLS).map(([id, { name }]) => [id, name]), (b, id) =>
    b.append(copyCanvas(sprite(p => stamp(p, id in locked ? '#7b8a99' : '#ffffff', 0, 0, SYMBOLS[id].rows), 7, 7), 'symbolIcon')));
  group('Flag', 'color', Object.keys(FLAG_COLORS).map(id => [id, capital(id)]), (b, id) => { b.style.background = FLAG_COLORS[id]; });
  group('Symbol color', 'ink', Object.keys(FLAG_COLORS).map(id => [id, capital(id)]), (b, id) => { b.style.background = FLAG_COLORS[id]; });
  group('Sails', 'sail', Object.keys(SAILS).map(id => [id, capital(id)]), (b, id) => { b.style.background = SAILS[id][1]; });
  box.append(button('Surprise me', true, () => { Object.assign(flag, randomFlag()); draw(); }));
  function draw() {
    for (const b of box.querySelectorAll('.swatches button')) {
      const chosen = flag[b.parentNode.dataset.key] === b.dataset.id;
      b.classList.toggle('chosen', chosen);
      b.setAttribute('aria-pressed', chosen);
    }
    const ship = tuned('flagShip', drawShipSide(flagLook(flag), level), flagLook(flag), level), [banner] = flagFrames(flag);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 150, 84);
    g.drawImage(waterTile('ne'), 0, 0);
    g.drawImage(banner, 8, 12, FLAG_W * 2, FLAG_H * 2);
    g.drawImage(ship, 62, 80 - ship.height);
  }
  draw();
  return box;
}
setupSteps.push({
  title: 'Design your flag',
  content(options) {
    options.flag ||= randomFlag();
    return [flagEditor(options.flag)];
  },
});
function changeFlag() {
  releaseKeys();
  const flag = { ...game.flag };
  ask({
    title: 'Your flag',
    content: flagEditor(flag, game.shipLevel),
    buttons: [{ label: 'Hoist it', action: () => { game.flag = flag; applyFlag(flag); emit('flag'); afterDeal(); } }, { label: 'Cancel' }],
  });
}
on('crewWindow', () => {
  const b = button('Change flag', true, changeFlag);
  b.className = 'demote flagButton';
  $('crewTitle').append(b);
});
