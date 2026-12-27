// ---------- Zeichen auf der Karte: nachts beleuchtet, und wer mit der Maus darauf zeigt, liest, was es ist ----------
// light(x, y, r) brennt an dieser Stelle des Bildschirms ein Loch in die Dunkelheit (js/atmosphere.js)
const SIGN_LIGHT = 30;
on('signLights', (light, camX, camY) => {
  const at = (x, y, r = SIGN_LIGHT) => light(x * TILE - camX, y * TILE - camY, r);
  for (const i of islandsInView) {
    const [x, y] = islandTiles(i)[0];
    if (i.own) at(x, y - .5);
    if (i.own && i.enemy) at(x + .3, y - 1.2);
    if (i.newPeople || i.visited) at(x + 1, y - .1);
    if (i.enemy) at(x + .3, y - .3);
  }
  for (const s of game.ships) if (s.bearer) at(s.x + SHIPS[s.level].w / 2, s.y - 1, 48);
  for (const [, spot] of legendSpots()) { const [x, y] = spot.crew ? [spot.x + SHIPS[spot.level].w / 2, spot.y - 1] : [islandTiles(spot)[0][0] + .5, islandTiles(spot)[0][1] - .7]; at(x, y); }
  for (const s of game.sightings) if (isLordKind(s.kind)) at(s.x + .5, s.y + .4, 70); else if (s.kind === 'upfall') for (const up of [0, 1.6, 3.2]) at(s.x + .5, s.y - up, 64);
  for (const f of game.buster.forts) { at(f.x + FORT_W / 2, f.y + .4, 84); at(f.x + FORT_W / 2, f.y - .8, 36); }
  for (const [, spot] of divisionSpots()) at(spot.x + spot.w / 2, spot.y - .9, 34);
});

function signAt({ x, y, ship, place }) {
  if (ship) return `${game.crew.name}, your ship`;
  const division = divisionSpots().find(([, spot]) => x >= Math.floor(spot.x) && x < Math.ceil(spot.x + spot.w) && y >= spot.y - 1 && y < spot.y + spot.h);
  if (division) return `Your ${divisionName(division[0])}`;
  const s = game.sightings.find(s => Math.abs(s.x - x) <= (isLordKind(s.kind) ? 1 : 0) && s.y - y >= 0 && s.y - y <= (s.kind === 'upfall' ? 4 : isLordKind(s.kind) ? 1 : 0));
  if (s) { const { name } = SIGHTINGS[s.kind]; return name[0].toUpperCase() + name.slice(1); }
  const n = fortAt({ x, y });
  if (n >= 0) return `${BUSTER_FORTS[n].name}, ${fortWon(n) ? 'your fortress' : 'a marine fortress'}`;
  if (!place) return '';
  if (place.crew) return `${place.name}${place.bearer ? '\nA famous blade is aboard' : place.legend ? '\nThe ship of a legend' : ''}`;
  const lines = [isHome(place) ? `${game.home.name}, your home port` : place.name];
  if (place.own && place.enemy) lines.push('Your island, under attack');
  else if (place.own) lines.push('Your island');
  else if (isEmperor(place)) lines.push(`Home of ${place.enemy.crew[0].name}, one of the four Emperors`);
  else if (place.enemy) lines.push(isMarine(place) ? 'Marine base' : place.realm !== undefined ? `Outpost of ${EMPERORS[place.realm].name}` : 'Taken by pirates');
  if (legendsOn(place).length) lines.push('Golden flag: somebody famous is here');
  if (place.newPeople) lines.push('Exclamation mark: somebody new has arrived');
  if (place.visited && !place.enemy && !place.newPeople) lines.push(isFinished(place) ? 'Green flag: nothing left to do here' : 'White flag: you have been here');
  return lines.join('\n');
}
$('game').addEventListener('pointermove', e => { const text = game && !drag ? signAt(hitTest(e)) : ''; if (e.target.title !== text) e.target.title = text; });
$('minimap').title = 'Click to look around the map.\n\nYellow: not visited yet\nWhite: visited\nGreen: nothing left to do\nPink: somebody new has arrived\nRed: taken by pirates\nLight blue: marine base\nOrange: under attack, or something at sea\nPurple: an Emperor\nSmall house: your home port\nGold with a star: a legend\nCrossed lines: a famous blade';
