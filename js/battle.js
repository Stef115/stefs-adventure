// ---------- Kampf gegen Piraten: auf einem fremden Schiff oder einer eingenommenen Insel ----------
// place ist das Schiff oder die Insel auf der Karte, enemy die Piraten dort
const piratesAt = place => place && (place.crew ? place : place.enemy);
// ATK der Piraten im Kampf: auf ihrer Insel mit Heimvorteil, auf dem Schiff ohne
const defenseAtk = place => tuned('defense', Math.round(sumAtk(piratesAt(place).crew) * (place.crew || place.own ? 1 : 1 + HOME_ADVANTAGE)), place);
// Auf der eigenen Insel kämpfen die Divisions mit, die gerade Wache halten
const attackAtk = place => crewAtk() + (place.own ? guardAtk() : 0);
// Wer gewonnen hat (Piraten oder Leute auf Inseln), kämpft erst wieder, wenn die eigene Crew stärker ist als damals
const canRematch = foe => foe.lostAtk === undefined || fullCrewAtk() > foe.lostAtk;
function canBattle(place) {
  const enemy = piratesAt(place);
  return !!enemy && canRematch(enemy);
}

// Gewinnchance: ATK der ganzen Crew gegen die der Gegner. Nie ganz aussichtslos, ab doppelter Stärke ganz sicher.
function winChance(theirAtk, ourAtk = crewAtk()) {
  if (ourAtk >= theirAtk * SAFE_WIN) return 1;
  const [min, max] = WIN_CHANCE_LIMITS;
  return Math.max(min, Math.min(max, 1 / (1 + (theirAtk / ourAtk) ** FIGHT_EXPONENT)));
}

// Marineschiffe haben kein Geld, außer sie haben es einem vorher abgenommen
const lootText = ({ berry }) => berry ? `Win and you take their ${formatBerry(berry)}.` : 'They carry no money, but winning makes your crew stronger.';
// Was eine Niederlage kostet, die man überlebt: normalerweise alles
const berryLost = (amount = game.berry) => tuned('berryLost', amount);
const berryAtRisk = () => tuned('berryAtRisk', 'all your Berry');
function lossWarning(place, chance) {
  if (chance === 1) return '';      // 100% steht schon da
  const special = tuned('lossWarning', '', place);
  if (special) return special;
  if (isDeadly(place) && canUsePotions()) return ` Lose and they take ${berryAtRisk()}, and your Doctor needs ${POTIONS_PER_RESCUE} potions to save you.`;
  if (isDeadly(place)) return hasRole('doctor')
    ? ` Lose and they take ${berryAtRisk()}, and your Doctor dies to save you. Without a Doctor, the game would be over!`
    : ' This is not the four oceans anymore: lose and the game is over!';
  return ` Lose and they take ${berryAtRisk()}${game.crew.members.length > 1 && !nobodyDies() ? ', and one of your crew may die' : ''}.`;
}
// Was die Crew nach einer tödlichen Niederlage rettet: 'potions', 'doctor', etwas aus einer anderen Datei oder null = Game Over
const rescueBy = () => tuned('rescue', canUsePotions() ? 'potions' : hasRole('doctor') ? 'doctor' : null);
const nobodyDies = () => tuned('nobodyDies', hasRole('doctor'));      // nach einer Niederlage in den Ozeanen
// Auf der Grand Line und in der New World ist nach einer Niederlage gegen Piraten oder die Marine das Spiel vorbei
const isDeadly = place => world[key(place.x, place.y)] !== OCEAN && !place.bearer;      // Träger berühmter Klingen (js/blades.js) beenden das Spiel nie

const chanceText = percent => `Your chance to win ${percent < 100 ? 'a quick battle ' : ''}is ${percent}%.`;
let reopenFight = null;              // öffnet das Fenster vor dem Kampf noch einmal, für "Back" in der Auswahl der Züge
function askForBattle(place) {
  if (tuned('askForBattle', false, place)) return;       // eigene Begegnung statt der üblichen Nachfrage
  releaseKeys();
  reopenFight = () => askForBattle(place);
  const enemy = piratesAt(place), atk = defenseAtk(place), ours = attackAtk(place), chance = battleChance(place);
  ask({
    title: place.crew ? `Attack the ${enemy.name}?` : place.own ? `Defend ${place.name}?` : isEmperor(place) ? `Challenge ${enemy.crew[0].name}?` : `${isMarine(place) ? 'Capture' : 'Free'} ${place.name}?`,
    text: (place.crew ? '' : place.own ? `The ${enemy.name} are attacking your island. ` : isEmperor(place) ? `${enemy.crew[0].name} is one of the four Emperors and rules this island with the ${enemy.name}. ` : `The ${enemy.name} ${isMarine(place) ? 'run a marine base on' : 'have taken'} this island. `)
      + `Your crew has ${ours.toLocaleString('en-US')} ATK${ours > crewAtk() ? ` together with ${yourDivisions()}` : ''}, theirs has ${atk.toLocaleString('en-US')}${place.crew || place.own ? '' : ' with their home advantage'}. ${tuned('battleText', '', place)}${chanceText(Math.round(chance * 100))}\n`
      + `${lootText(enemy)}${lossWarning(place, chance)}`,
    content: tuned('battleContent', chance < 1 ? threatBox(place)[0] : undefined, place),
    buttons: [...fightButtons(place, 'Yes, attack'), { label: 'No, leave them' }],
  });
  if (chance < 1 && threatOf(place)) playSound('threat', .5);
}

// Alle Arten zu kämpfen, andere Dateien können über tune('fightButtons') welche ergänzen
const fightButtons = (place, label) => tuned('fightButtons', [{ label, action: () => startBattle(place) }], place);

function startBattle(place) {
  const enemy = piratesAt(place);
  const chance = battleChance(place), won = Math.random() < chance;
  if (chance < 1 && !place.noRetreat) { game.fighting = enemy.name; unsaved = true; }      // wer jetzt die Seite schließt, hat sich zurückgezogen (js/tactics.js)
  const { view, draw } = battleView(place);
  playSound('battle');
  ask({ title: 'Battle!', content: view, buttons: [], mustChoose: true });
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : BATTLE_MS;
  const start = performance.now();
  (function frame() {
    if (!view.isConnected) return;     // in einem zweiten Fenster weitergespielt: hier ist das Spiel zu
    const t = duration ? Math.min(1, (performance.now() - start) / duration) : 1;
    draw(t, won);
    if (t < 1) requestAnimationFrame(frame);
    else endBattle(place, won, view);
  })();
}
// place.finish: Kämpfe mit eigenem Ausgang, z. B. gegen den Rivalen
function endBattle(place, won, view, share = 1) {
  const enemy = piratesAt(place);
  delete game.fighting;
  if (place.finish) place.finish(won, view, share);
  else if (won) winBattle(place, view, share);
  else if (isDeadly(place) && !rescueBy()) gameOver(enemy, view, place);
  else loseBattle(enemy, view, isDeadly(place), place);
}

// ---------- Kampfszene: beide Seiten fahren aufeinander zu, beschießen sich, der Verlierer sinkt oder brennt ----------
const SCENE_W = 380, SCENE_H = 120;
const SCENE_LINE = 104;                // Höhe der Wasserlinie der Schiffe
const SHOT_FLIGHT = .055;              // Flugzeit einer Kugel als Anteil des Kampfs
// Schüsse: at = Zeitpunkt, ours = von uns, miss = geht ins Wasser
const SCENE_SHOTS = [
  { at: .26, ours: true, miss: true }, { at: .32, ours: false }, { at: .39, ours: true }, { at: .45, ours: false, miss: true },
  { at: .51, ours: true }, { at: .56, ours: false }, { at: .62, ours: true, miss: true }, { at: .67, ours: false },
];
function battleScene(place) {
  const canvas = makeCanvas(SCENE_W, SCENE_H), g = canvas.getContext('2d');
  canvas.className = 'battleScene';
  canvas.style.maxWidth = '100%';
  canvas.setAttribute('aria-hidden', 'true');
  g.imageSmoothingEnabled = false;
  const kind = tuned('sceneKind', waterKind(place.x, place.y) || 'grand', place), atSea = !!(place.crew || place.art);
  const ship = shipArts.player[game.shipLevel].side;
  // Himmel und Meer passen zur Tageszeit und zum Wetter. Inseln sieht man von oben, deshalb liegt der Horizont dort höher.
  const mood = tuned('sceneMood', isEmperor(place) || place.dread ? 'dread' : skyMood(), place), horizon = atSea ? 64 : 24, back = scenery(mood, kind, SCENE_W, SCENE_H, horizon);
  const rainy = mood === 'storm' && !calmMotion.matches, dim = { night: 'rgba(12, 20, 66, .3)', storm: 'rgba(24, 32, 44, .2)', dusk: 'rgba(120, 40, 70, .12)' }[mood];
  const foe = place.art || (place.crew ? shipArts[tuned('shipOwner', isMarine(place) ? 'marines' : 'pirates', place)][place.level].side : islandArt(place).land);
  // Kleine Inseln doppelt so groß, große gerade so, dass sie ins Bild passen
  const foeScale = place.crew ? 1 : Math.min(2, (SCENE_H - 14) / foe.height, 150 / foe.width);
  const foeW = foe.width * foeScale, foeH = foe.height * foeScale, foeY = Math.min(SCENE_H - foeH - 2, Math.round((SCENE_H + 8 - foeH) / 2)), life = place.crew ? null : islandArt(place);
  const ourEnd = 164 - ship.width, foeEnd = place.crew ? 216 : 372 - foeW;
  // Vor der Insel eines Kaisers liegt sein Flaggschiff (js/effects.js). Meerestiere speien aus dem Maul.
  const flagship = isEmperor(place) ? emperorShip(emperorNumber(place)) : null, look = threatLook(place);
  const muzzle = { ours: [ourEnd + ship.width - 12, SCENE_LINE - 10], theirs: place.art ? [foeEnd + 14, SCENE_LINE - 62] : place.crew || flagship ? [(flagship ? 214 : foeEnd) + 12, SCENE_LINE - 10] : [foeEnd + foeW * .42, foeY + foeH / 2 - 4] };

  // Rauch oder Funken: ein Haufen Quadrate, die mit age (0 bis 1) aufsteigen und verblassen
  function puff(x, y, age, size, color, rise = 14) {
    if (age < 0 || age > 1) return;
    g.fillStyle = color;
    for (let n = 0; n < 6; n++) {
      const angle = n * 2.4, far = size * (.3 + age), s = Math.max(1, Math.round(size * .55 * (1 - age * .6)));
      g.globalAlpha = (1 - age) * .75;
      g.fillRect(Math.round(x + Math.cos(angle) * far - s / 2), Math.round(y + Math.sin(angle) * far * .6 - age * rise - s / 2), s, s);
    }
    g.globalAlpha = 1;
  }
  function flames(x, y, w, time, strength) {
    for (let n = 0; n < 7; n++) {
      const h = Math.round((5 + 6 * Math.abs(Math.sin(time * 40 + n * 2.1))) * strength), fx = Math.round(x + (n + .5) * w / 7);
      g.fillStyle = '#e2501c'; g.fillRect(fx - 2, y - h, 5, h);
      g.fillStyle = '#ffb52e'; g.fillRect(fx - 1, y - Math.round(h * .65), 3, Math.round(h * .65));
      g.fillStyle = '#fff0a8'; g.fillRect(fx, y - Math.round(h * .3), 1, Math.round(h * .3));
    }
  }
  // Wassersäule: schießt hoch, fällt in Tropfen zurück, unten breitet sich ein Ring aus
  function splash(x, y, age) {
    if (age < 0 || age > 1) return;
    const high = Math.sin(Math.min(1, age * 1.5) * Math.PI * .75) * 26 * (1 - age * .5);
    for (let r = 0; r < high; r += 2) {
      const wide = Math.max(1, Math.round(5 * (1 - r / 34) * (1 - age * .6)));
      g.globalAlpha = (1 - age) * .9;
      g.fillStyle = '#e9f8ff';
      g.fillRect(Math.round(x - wide + Math.sin(r * 1.7) * age * 2), Math.round(y - r), wide * 2, 2);
      g.fillStyle = '#a9d8f2';
      g.fillRect(Math.round(x + wide * .4), Math.round(y - r), Math.ceil(wide * .6), 2);
    }
    g.fillStyle = '#f6fcff';
    for (let n = 0; n < 12; n++) {
      const side = (n - 5.5) / 5.5, drop = Math.sin(Math.min(1, age * 1.15) * Math.PI) * (16 + n * 5 % 14);
      g.globalAlpha = 1 - age;
      g.fillRect(Math.round(x + side * (4 + age * 20)), Math.round(y - drop), 2, 2);
    }
    g.globalAlpha = (1 - age) * .8;
    const ring = Math.round(5 + age * 16);
    g.fillRect(Math.round(x - ring), y, ring * 2, 1); g.fillRect(Math.round(x - ring * .6), y + 2, Math.round(ring * 1.2), 1);
    g.globalAlpha = 1;
  }
  // Treffer: heller Blitz, Feuerball und fliegende Planken
  function blast(x, y, age) {
    if (age < 0 || age > 1) return;
    if (age < .22) {
      g.fillStyle = '#ffffff'; g.fillRect(Math.round(x - 6), Math.round(y - 6), 12, 12);
      g.fillStyle = '#ffe9a0'; g.fillRect(Math.round(x - 11), Math.round(y - 1), 22, 3); g.fillRect(Math.round(x - 1), Math.round(y - 10), 3, 20);
    }
    puff(x, y, age * 1.7, 12, '#ff8a2e', 5); puff(x, y, age * 2.2, 8, '#ffe08a', 4); puff(x + 2, y - 3, age, 12, '#3f3a44', 20);
    for (let n = 0; n < 8; n++) {
      const side = (n - 3.5) / 3.5, px = x + side * age * 34, py = y - Math.sin(age * 2.6) * (20 + n * 7 % 13) + age * age * 34;
      if (py > SCENE_LINE + 4) continue;
      g.globalAlpha = Math.min(1, (1 - age) * 2);
      g.fillStyle = n % 3 ? '#8f592d' : '#d39a5b';
      if ((n + Math.floor(age * 14)) % 2) g.fillRect(Math.round(px), Math.round(py), 4, 1); else g.fillRect(Math.round(px), Math.round(py), 1, 4);
    }
    g.globalAlpha = 1;
  }
  // sunk: 0 = schwimmt, 1 = fast ganz untergegangen; alles unter der Wasserlinie ist unsichtbar
  function drawBoat(image, x, y, mirrored, sunk, t) {
    // Spiegelbild, von den Wellen verzerrt
    g.globalAlpha = .26 * (1 - sunk);
    for (let r = 0; r < SCENE_H - SCENE_LINE; r += 2) {
      const row = image.height - 4 - r * 2.2;
      if (row < 0) break;
      g.save();
      g.translate(Math.round(x + image.width / 2 + Math.sin(t * 22 + r * .7) * (1 + r * .12)), SCENE_LINE + 1 + r);
      if (mirrored) g.scale(-1, 1);
      g.drawImage(image, 0, row, image.width, 1, -Math.floor(image.width / 2), 0, image.width, 2);
      g.restore();
    }
    g.globalAlpha = 1;
    g.save();
    if (sunk > 0) { g.beginPath(); g.rect(0, 0, SCENE_W, SCENE_LINE - 2); g.clip(); }
    g.translate(Math.round(x + image.width / 2), Math.round(y - image.height / 2 + sunk * image.height * .5));
    if (mirrored) g.scale(-1, 1);
    g.rotate(-sunk * .38);
    g.drawImage(image, -Math.floor(image.width / 2), -Math.floor(image.height / 2));
    g.restore();
    g.fillStyle = 'rgba(255, 255, 255, .8)';         // Gischt an der Wasserlinie
    for (let n = 3; n < image.width - 6; n += 5) if ((n * 3 + Math.floor(t * 30)) % 4) g.fillRect(Math.round(x + n), SCENE_LINE - 2 + (n + Math.floor(t * 18)) % 3, 4, 1);
    if (sunk > .05 && sunk < 1) for (let n = 0; n < 9; n++) {      // aufsteigende Blasen
      const rise = (t * 6 + n / 9) % 1;
      g.fillRect(Math.round(x + image.width * (.15 + n * .085)), Math.round(SCENE_LINE + 4 - rise * 8), 2, 2);
    }
  }

  return {
    canvas, g, muzzle,
    draw(t, won) {
      this.paint(t, { won, end: Math.max(0, (t - .76) / .24), come: 1 - (1 - Math.min(1, t / .25)) ** 2, shots: SCENE_SHOTS });
    },
    // t läuft weiter, solange die Szene zu sehen ist (1 = eine Kampfdauer). push schiebt die Schiffe aufeinander zu.
    // foeDive: 0 bis 1, so tief taucht der Gegner ab. effect: der Zug dieser Runde und effectAge, wie weit er ist. foeState: siehe fightAura.
    // Schüsse mit unseen sieht man nicht, sie erschüttern nur das Bild.
    paint(t, { won = false, end = 0, come = 1, shots = [], ourPush = 0, foePush = 0, foeDive = 0, effect = null, effectAge = 1, foeState }) {
      g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
      drawScenery(g, back, t * BATTLE_MS, 26);
      // Jeder Treffer erschüttert kurz das ganze Bild
      const quake = calmMotion.matches ? 0 : shots.reduce((sum, s) => { const age = (t - s.at - SHOT_FLIGHT) / .07; return s.miss || age < 0 || age > 1 ? sum : Math.max(sum, 1 - age); }, 0);
      if (quake) { g.translate(Math.round(Math.sin(t * 900) * 2.4 * quake), Math.round(Math.cos(t * 1130) * 1.8 * quake)); drawScenery(g, back, t * BATTLE_MS, 26); }

      emit('battleBack', g, place, t);
      // Treffer lassen das Ziel kurz wackeln
      const shake = ours => shots.reduce((sum, s) => {
        const age = (t - s.at - SHOT_FLIGHT) / .05;
        return s.ours === ours || s.miss || age < 0 || age > 1 ? sum : sum + Math.sin(age * 18) * 3 * (1 - age);
      }, 0);
      const bob = n => Math.round(Math.sin(t * 16 + n) * 1.2);
      const ourX = -ship.width + (ourEnd + ship.width) * come + shake(true) + ourPush;
      const foeX = place.crew ? SCENE_W + (foeEnd - SCENE_W) * come + shake(false) - foePush : foeEnd + shake(false) * .6;
      const posed = (art, n, wind = 2) => (art.pose ? art.pose(wind, Math.floor(t * 15 + n) % 2) : art), roars = place.art && !end && (foeState?.charging || foePush > 3 || shots.some(s => !s.ours && t >= s.at && t < s.at + .12));
      const flagX = SCENE_W + (214 - SCENE_W) * come + shake(false) - foePush, foeSpot = flagship ? { x: flagX + flagship.width / 2, w: flagship.width, h: flagship.height } : { x: foeX + foeW / 2, w: foeW, h: Math.min(foeH, 80), ...(place.art && { focus: { x: foeX + 16, y: SCENE_LINE - 60 } }) };
      const at = { ours: { x: ourX + ship.width / 2, w: ship.width, h: ship.height }, foe: foeSpot, line: SCENE_LINE };
      if (place.crew) drawBoat(posed(foe, 1, roars ? 3 : 2), foeX, SCENE_LINE + bob(2) * (won && end ? 0 : 1), true, won ? end : foeDive, t);
      else {
        const off = SHELF_PAD - ISLAND_PAD;
        g.save();                          // flaches Wasser nur bis zum Horizont
        g.beginPath(); g.rect(0, horizon, SCENE_W, SCENE_H); g.clip();
        g.drawImage(life.shelf, Math.round(foeX - off * foeScale), Math.round(foeY - off * foeScale), Math.round(life.shelf.width * foeScale), Math.round(life.shelf.height * foeScale));
        g.restore();
        g.drawImage(foe, Math.round(foeX), Math.round(foeY), Math.round(foeW), Math.round(foeH));
        g.globalAlpha = .6 + .3 * Math.sin(t * 7);
        g.drawImage(life.foam, Math.round(foeX), Math.round(foeY), Math.round(foeW), Math.round(foeH));
        g.globalAlpha = 1;
      }
      if (flagship) drawBoat(posed(flagship, 1), flagX, SCENE_LINE + bob(2) * (won && end ? 0 : 1), true, won ? end : 0, t);
      drawBoat(posed(ship, 0), ourX, SCENE_LINE + bob(0) * (won || !end ? 1 : 0), false, won ? 0 : end, t);
      if (come < 1 || ourPush > 2) {       // Bugwelle, solange das Schiff Fahrt macht
        g.fillStyle = '#ffffff';
        for (let n = 0; n < 8; n++) { const u = (t * 9 + n / 8) % 1; g.globalAlpha = 1 - u; g.fillRect(Math.round(ourX + ship.width - 12 + u * (6 + n)), Math.round(SCENE_LINE - Math.sin(u * Math.PI) * (4 + n % 3 * 3)), 2, 2); g.fillRect(Math.round(ourX + 8 - u * 26), SCENE_LINE + n % 4, 5, 1); }
        g.globalAlpha = 1;
      }
      if (dim) { g.fillStyle = dim; g.fillRect(-4, -4, SCENE_W + 8, SCENE_H + 8); }

      if (!(won && end)) fightAura(g, at, t, look, foeState);
      for (const { at, ours, miss, unseen } of shots) {
        const age = t - at, [x0, y0] = ours ? muzzle.ours : muzzle.theirs, side = ours ? 1 : -1, wet = !ours && !!place.art;
        if (age < 0 || unseen) continue;
        if (age < .018 && !wet) {              // Mündungsfeuer
          g.fillStyle = 'rgba(255, 200, 90, .3)'; g.fillRect(Math.round(x0 - 14), Math.round(y0 - 9), 28, 18); g.fillRect(Math.round(x0 - 9), Math.round(y0 - 13), 18, 26);
          g.fillStyle = '#ffb52e'; g.fillRect(Math.round(x0 - 5 + side * 2), Math.round(y0 - 4), 10, 8); g.fillRect(Math.round(x0 - 3 + side * 9), Math.round(y0 - 2), 7, 4);
          g.fillStyle = '#fff6c8'; g.fillRect(Math.round(x0 - 2 + side * 3), Math.round(y0 - 2), 7, 4);
        }
        puff(x0 + side * 4, y0, age / .13, 9, wet ? '#8fd8f0' : '#e8edf2');
        const [tx, ty] = ours ? muzzle.theirs : muzzle.ours, x1 = miss ? tx - side * 26 : tx + side * 14, y1 = miss ? SCENE_LINE + 4 : ty - 8;
        const fly = age / SHOT_FLIGHT;
        if (fly < 1) {
          const ball = u => [Math.round(x0 + (x1 - x0) * u), Math.round(y0 + (y1 - y0) * u - Math.sin(Math.PI * u) * 20)];
          for (let n = 1; n < 6; n++) {    // Rauchspur hinter der Kugel
            if (fly - n * .06 < 0) break;
            const [px, py] = ball(fly - n * .06);
            g.fillStyle = `rgba(236, 240, 244, ${(.5 - n * .08).toFixed(2)})`;
            g.fillRect(px - 1, py - 1, 3, 3);
          }
          const [px, py] = ball(fly);
          if (wet) for (let n = 5; n >= 0; n--) { const [wx, wy] = ball(Math.max(0, fly - n * .05)); g.fillStyle = ['#ffffff', '#c8f2ff', '#8fd8f0', '#5fb8dc', '#3f96c0', '#2f7fa8'][n]; g.fillRect(wx - 5 + (n >> 1), wy - 4 + (n >> 1), 10 - n, 9 - n); }      // Wasserstrahl
          else {
            g.fillStyle = '#15151a'; g.fillRect(px - 2, py - 1, 5, 3); g.fillRect(px - 1, py - 2, 3, 5);
            g.fillStyle = '#7b8290'; g.fillRect(px - 1, py - 1, 1, 1);
          }
        } else {
          const hit = (age - SHOT_FLIGHT) / .1;
          if (miss || wet) splash(x1, y1 + (wet && !miss ? 12 : 0), hit * .8);
          else blast(x1, y1, hit * .9);
        }
      }

      if (effect && !end) moveEffect(g, at, effectAge, effect);
      if (end > 0 && !(won && place.gentle)) {      // gentle: der Verlierer taucht nur ab, statt zu brennen
        const x = won ? foeX : ourX, w = won ? foeW : ship.width, onLand = won && !place.crew;
        const base = onLand ? foeY + foeH / 2 + 8 : SCENE_LINE - 4, strength = Math.min(1, end * 2.5);
        // Auf der Insel brennt nur das Fort auf dem ersten Tile
        const [fx, fy] = onLand ? islandTiles(place)[0] : [0, 0], box = onLand ? islandBox(place) : null;
        const fireX = onLand ? x + (ISLAND_PAD + (fx - box.x) * 32 + 6) * foeScale : x + w * .28;
        const fireW = onLand ? 18 * foeScale : w * .4;
        const fireY = onLand ? foeY + (ISLAND_PAD + (fy - box.y) * 32 + 25) * foeScale : base;
        flames(fireX, Math.round(fireY), fireW, t, strength);
        for (let n = 0; n < 5; n++) puff(fireX + fireW * (.2 + n * .15), fireY - 8, (t * 5 + n * .2) % 1 * strength, 12, n % 2 ? '#3a3640' : '#5a5560', 44);
      }
      if (rainy) {
        g.fillStyle = 'rgba(206, 228, 246, .45)';
        for (let n = 0; n < 70; n++) { const y = (luckAt(n, 1, 61) * 160 + t * 620) % 150 - 20; for (let s = 0; s < 2; s++) g.fillRect(Math.round((luckAt(n, 2, 61) * 460 + y * .3) % 420 - 20 + s), Math.round(y + s * 4), 1, 4); }
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}

// Beide ATK zählen hoch, dann schwankt der Balken hin und her, bis eine Seite ihn ganz füllt
function battleView(place) {
  const enemy = piratesAt(place);
  const view = element('div', 'battle');
  const scene = battleScene(place);
  const sides = element('div', 'battleSides');
  const numbers = [
    [game.crew.name, attackAtk(place), place.own && guardAtk() ? `ATK with ${yourDivisions()}` : 'Total ATK'],
    [enemy.name, defenseAtk(place), place.crew ? 'Total ATK' : 'ATK at home'],
  ].map(([name, atk, label]) => {
    const side = element('div'), number = element('div', 'battleAtk', '0');
    side.append(element('div', '', name), number, element('div', 'label', label));
    sides.append(side);
    return { number, atk };
  });
  const bar = element('div', 'battleBar'), ours = element('div');
  bar.append(ours);
  view.append(scene.canvas, sides, bar);

  function draw(t, won) {
    scene.draw(t, won);
    const count = Math.min(1, t / .4);
    for (const { number, atk } of numbers) number.textContent = Math.round(atk * count).toLocaleString('en-US');
    const clash = Math.max(0, Math.min(1, (t - .4) / .4)), end = Math.max(0, (t - .8) / .2);
    const swing = 50 + Math.sin(clash * Math.PI * 5) * 30 * Math.sin(clash * Math.PI);
    ours.style.width = swing + ((won ? 100 : 0) - swing) * end + '%';
  }
  return { view, draw };
}

// Nach einer Niederlage stirbt manchmal ein zufälliges Mitglied, aber nie der Captain (members[0]) und niemand mit einem Doctor in der Crew
function loseMember() {
  const mates = fighters().filter(member => member !== game.crew.members[0] && !member.legend);
  if (!mates.length || nobodyDies() || Math.random() >= DEATH_CHANCE) return null;
  const dead = pick(mates);
  game.crew.members = game.crew.members.filter(member => member !== dead);
  dropWeapon(dead);
  return dead;
}

// Ein Doctor rettet die Crew ein Mal vor dem Game Over und stirbt dabei. In den Ozeanen passiert ihm nichts.
function sacrificeDoctor() {
  const doctors = game.crew.members.filter(member => member.role === 'doctor'), doctor = doctors.find(member => !member.legend) || doctors[0];
  game.crew.members = game.crew.members.filter(member => member !== doctor);
  dropWeapon(doctor);
  return doctor;
}

function loseBattle(enemy, view, deadly = false, place = null) {
  playSound('lose');
  const toll = place?.bearer && BEARER_TOLL, lost = toll ? roundBerry(berryLost(game.berry * toll)) : berryLost(), atkBefore = fullCrewAtk(), rescue = deadly ? rescueBy() : null;
  enemy.berry += lost;            // wer sie später besiegt, holt sich alles zurück
  game.berry -= lost;
  enemy.lostAtk = fullCrewAtk();
  const healed = rescue === 'potions';
  if (healed) game.potions -= POTIONS_PER_RESCUE;
  const dead = toll ? null : !deadly ? loseMember() : rescue === 'doctor' ? sacrificeDoctor() : null;
  const deadAtk = dead && atkBefore - fullCrewAtk();
  afterDeal();
  view.prepend(element('div', 'battleResult loss', 'Loss'));
  if (dead) view.append(element('p', 'death', `${dead.name} ${deadly ? 'saved your life, but did not survive' : 'died in the battle'}. You lose ${deadAtk.toLocaleString('en-US')} ATK.`));
  if (healed) view.append(element('p', '', `Your Doctor used ${POTIONS_PER_RESCUE} potions and saved everybody.`));
  emit('lose', { place, enemy, view, dead, rescue, over: false });
  ask({
    title: `The ${enemy.name} beat you`,
    text: lost && toll ? `They took ${formatBerry(lost)}, but nobody died. Win the next time, and you get it back.` : lost ? tuned('lossText', `They took all your money: ${formatBerry(lost)}.`, lost) : 'You had no Berry left to lose.',
    content: view,
    mustChoose: true,
    buttons: [{ label: 'Continue' }],
  });
}

// Der Spielstand bleibt als "Game over" im Menü stehen, lässt sich aber nicht mehr laden
function gameOver(enemy, view, place = null) {
  playSound('lose');
  game.over = enemy.name;
  unsaved = true;
  saveNow();
  view.prepend(element('div', 'battleResult loss', 'Game over'));
  emit('lose', { place, enemy, view, over: true });
  const done = game.islands.filter(i => i.visited).length;
  ask({
    title: `The ${enemy.name} beat you`,
    text: `Your adventure with ${game.crew.name} ends here. You reached ${fullCrewAtk().toLocaleString('en-US')} ATK and visited ${done} ${done === 1 ? 'island' : 'islands'}.`,
    content: view,
    mustChoose: true,
    buttons: tuned('gameOverButtons', [{ label: 'Back to the menu', action: leaveGame }]),
  });
}

// share: Anteil an der sonst gelernten ATK, wer besonders gut gekämpft hat, bekommt mehr
function winBattle(place, view, share = 1) {
  playSound('win');
  const enemy = piratesAt(place), marine = isMarine(place), defended = !!place.own, strength = defenseAtk(place) / attackAtk(place);
  game.berry += enemy.berry;
  const gained = tuned('battleGain', () => gainAtk(enemy.crew, share), place, share)();
  if (place.crew) {              // besiegtes Schiff verschwindet von der Karte
    removeShip(place);
  } else {                       // befreite Insel lässt sich ab jetzt nutzen
    delete place.enemy;
    if (!defended) claimIsland(place);
    if (!defended && enemy.faction !== 'emperor') playSound('outpost', 1.6);
    markVisited(place);
    bringArchaeologist(place);
    showPlace(place);
  }
  afterDeal();
  view.prepend(element('div', 'battleResult win', 'Win'));
  const captives = tuned('captives', enemy.crew, enemy);
  if (!marine) view.append(offerList(tuned('joiners', enemy.faction === 'emperor' ? [] : captives.filter(member => Math.random() < tuned('joinChance', joinChance(fullAtk(member)))), enemy), captives, tuned('certainOffer', '', enemy, share), enemy,
    tuned('winOffers', [], { place, enemy, strength }).filter(({ person }) => captives.includes(person))));
  emit('win', { place, enemy, gained, view, marine, defended, strength });
  ask({
    title: `You beat the ${enemy.name}`,
    text: `${enemy.berry ? `You took ${formatBerry(enemy.berry)} and your` : 'Your'} crew gained ${gained.toLocaleString('en-US')} ATK.${place.crew ? '' : defended ? ` ${place.name} is safe again!` : ` ${place.name} is yours now and earns ${formatBerry(islandIncome(place))} per minute!`}`,
    content: view,
    mustChoose: true,
    buttons: [{ label: 'Continue' }],
  });
}

// Besiegte Piraten, die mitkommen wollen: als richtiges Mitglied (braucht Platz) oder als Lower tier member.
// Bei voller Crew lässt sich gleich hier jemand degradieren. Bestätigt wird mit einem zweiten Klick,
// weil eine eigene Rückfrage das Siegfenster ersetzen würde.
// certain: Text, wenn man sich einen der anderen Besiegten aussuchen darf, der dann sicher mitkommt
// prisoners: alle Besiegten, sie lassen sich an die Marine ausliefern. Marineleute kommen nie mit und haben diese Liste nicht.
// enemy: die besiegte Bande. Andere Dateien können über tune('otherChoices') für manche davon mehr anbieten: [{ label, result, add(person) }],
// auch für jemanden, der nicht mitkommen will. Mit atOnce passiert es sofort und ohne Klick.
// extras: weitere Angebote einzelner Besiegter, { person, text, picture?, choices() => [{ label, result, take(person) }] }
function offerList(people, prisoners, certain = '', enemy = null, extras = []) {
  const list = element('div', 'offers');
  const decided = new Map();     // Person -> Ergebnis als Text
  let confirming = null;         // Mitglied, dessen Degradierung noch bestätigt werden muss
  const choicesFor = person => enemy ? tuned('otherChoices', [], person, enemy, people.includes(person)) : [];
  for (const person of prisoners) {
    const choice = !extras.some(extra => extra.person === person) && choicesFor(person).find(({ atOnce }) => atOnce);      // wer einen Schwur anbietet, wartet auf die Antwort
    if (!choice) continue;
    decided.set(person, choice.result);
    choice.add(person);
    afterDeal();
  }
  const others = prisoners.filter(p => !people.includes(p) && (decided.has(p) || choicesFor(p).length));
  function decide(person, result, add) {
    decided.set(person, result);
    confirming = null;
    add(person);
    afterDeal();
    draw();
  }
  function row(person, ...content) {
    const box = element('div', 'person'), head = element('div', 'personHead'), deal = element('div', 'deal');
    head.append(portrait(person));
    head.append(personName(person), personAtk(person));
    deal.append(...content);
    box.append(head, deal);
    return box;
  }
  const choiceButtons = person => choicesFor(person).map(({ label, result, add }) => button(label, true, () => decide(person, result, add)));
  const extraFor = person => extras.find(extra => extra.person === person);
  function withExtra(person, ...buttons) {
    const extra = extraFor(person), box = row(person, ...buttons, ...(extra ? extra.choices().map(({ label, result, take }) => button(label, true, () => decide(person, result, take))) : []));
    if (!extra) return box;
    const text = element('p', 'label extra', extra.text);
    if (extra.picture) text.prepend(extra.picture);
    box.querySelector('.deal').before(text);
    return box;
  }
  const offerRow = person => decided.has(person)
    ? row(person, element('span', 'label', decided.get(person)))
    : withExtra(person,
      button('Join', !crewIsFull(), () => decide(person, 'Joined your crew', addMember)),
      button(`Lower tier: ${lowerTierAtk(person)} ATK`, true, () => decide(person, `Joined as a lower tier member.${weaponKept(person)}`, addDeckhand)), ...choiceButtons(person));
  function otherBox() {
    const rest = others.filter(p => !people.includes(p) && !extraFor(p) && (decided.has(p) || choicesFor(p).length));
    return tuned('otherBox', rest.map(p => row(p, ...(decided.has(p) ? [element('span', 'label', decided.get(p))] : choiceButtons(p)))), rest.filter(p => !decided.has(p)), draw);
  }
  function demoteRow(member) {
    const now = fullAtk(member), then = lowerTierAtk(member), sure = confirming === member;
    const box = row(member, button(sure ? 'Really?' : `Demote: ${now.toLocaleString('en-US')} to ${then} ATK`, true, () => {
      confirming = sure ? null : member;
      if (sure) demote(member);
      draw();
    }));
    if (sure) box.append(element('p', 'warning', 'They cannot be promoted again.' + demoteLoss(member)));
    return box;
  }
  // Alle ausliefern, die nicht mitgekommen sind
  let paid = 0;
  function handOver() {
    const rest = prisoners.filter(p => !decided.has(p));
    paid = payReward(rest);
    for (const person of rest) decided.set(person, 'Handed over to the marines');
    confirming = null;
    draw();
  }
  function handOverBox() {
    if (paid) return [element('p', 'berry', `The marines paid you ${formatBerry(paid)}.`)];
    const rest = prisoners.filter(p => !decided.has(p));
    if (!rest.length) return [];
    const deal = element('div', 'deal'), reward = rest.reduce((sum, p) => sum + rewardFor(p), 0);
    deal.append(button(`Hand over ${rest.length === 1 ? '1 pirate' : `${rest.length} pirates`}: ${formatBerry(reward)}`, true, handOver));
    return [element('p', '', `The marines pay for everybody who does not join you${rewardNote()}:`), deal];
  }
  function chooseBox() {
    const rest = certain ? prisoners.filter(p => !people.includes(p) && !decided.has(p)) : [];
    return rest.length ? [element('p', 'fresh', certain), ...rest.map(p => row(p, button('Choose', true, () => { people.push(p); certain = ''; draw(); })))] : [];
  }
  const extraRows = () => extras.filter(({ person }) => !people.includes(person)).map(({ person }) => decided.has(person) ? offerRow(person) : withExtra(person, ...choiceButtons(person)));
  function draw() {
    if (!people.length) return list.replaceChildren(...(extras.length ? [] : [element('p', '', 'Nobody wants to join your crew.')]), ...extraRows(), ...otherBox(), ...chooseBox(), ...handOverBox());
    list.replaceChildren(...extraRows(), element('p', '', 'They want to join your crew:'), ...people.map(offerRow), ...otherBox(), ...chooseBox(), ...handOverBox());
    if (!crewIsFull() || people.every(p => decided.has(p))) return;
    list.append(element('p', 'warning', 'Your crew is full. Demote somebody to make room:'), ...game.crew.members.slice(1).filter(m => !m.legend).map(demoteRow));
  }
  draw();
  return list;
}
