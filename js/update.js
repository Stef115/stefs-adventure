// Hinweis im Menü, wenn es auf GitHub eine neuere Version gibt, und ein Knopf, der sie gleich einspielt.
// Fragt nur nach der Nummer des neuesten Release. Ohne Internet passiert einfach nichts.
const REPO = 'Stef115/stefs-adventure', UPDATE_WAIT_MS = 8000, UPDATE_EVERY_MS = 3600e3;
const DOWNLOAD_URL = `https://github.com/${REPO}/releases/latest/download/Stefs-Adventure.zip`;
// Nur diese Dateien ersetzt der Knopf. Update.bat gehört nicht dazu, weil Browser solche Dateien sperren.
const GAME_FILE = /^(js\/[\w-]+\.js|index\.html|style\.css|[\w ]+\.txt)$/;
const gameFolder = () => decodeURIComponent(location.pathname).split('/').at(-2);
// Browser dürfen nur in einen Ordner schreiben, den der Spieler selbst auswählt (geht in Chrome und Edge)
const canUpdateHere = () => location.protocol === 'file:' && !!window.showDirectoryPicker;
let updateBox = null, updating = false;

async function fetchGitHub(url) {
  const answer = await fetch(url, { signal: AbortSignal.timeout(UPDATE_WAIT_MS * 4), credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!answer.ok) throw new Error('GitHub did not answer. Try again later.');
  return answer;
}

const exists = promise => promise.then(() => true, () => false);
async function checkFolder(folder) {
  if (await exists(folder.getDirectoryHandle('.git'))) throw new Error('This folder belongs to Git. Run git pull instead.');
  const js = await folder.getDirectoryHandle('js').catch(() => null);
  if (folder.name !== gameFolder() || !js || !await exists(js.getFileHandle('config.js')) || !await exists(folder.getFileHandle('index.html')))
    throw new Error(`That is not the game folder. Choose the folder "${gameFolder()}".`);
}

// Erst alles laden, dann alles schreiben: Bricht das Internet ab, bleibt das alte Spiel heil
async function installUpdate(folder, version, say) {
  await checkFolder(folder);
  const { tree, truncated } = await (await fetchGitHub(`https://api.github.com/repos/${REPO}/git/trees/v${version}?recursive=1`)).json();
  const paths = tree.filter(({ type, path }) => type === 'blob' && GAME_FILE.test(path)).map(({ path }) => path);
  if (truncated || !paths.includes('index.html') || !paths.includes('js/config.js')) throw new Error('The download is not complete.');
  let loaded = 0;
  const files = await Promise.all(paths.map(async path => {
    const data = await (await fetchGitHub(`https://raw.githubusercontent.com/${REPO}/v${version}/${encodeURI(path)}`)).arrayBuffer();
    say(`Loading: ${++loaded} of ${paths.length} files`);
    return { path, data };
  }));
  // config.js zuletzt: Geht beim Schreiben etwas schief, bietet das Spiel das Update wieder an
  files.sort((a, b) => (a.path === 'js/config.js') - (b.path === 'js/config.js'));
  say('Replacing the old files...');
  for (const { path, data } of files) {
    const parts = path.split('/'), name = parts.pop(), place = parts.length ? await folder.getDirectoryHandle(parts[0], { create: true }) : folder;
    const writer = await (await place.getFileHandle(name, { create: true })).createWritable();
    await writer.write(data);
    await writer.close();
  }
}

async function updateNow(version, say) {
  if (updating) return;
  updating = true;
  try {
    const folder = await window.showDirectoryPicker({ id: 'stefs-adventure', mode: 'readwrite' });
    // Nach einem Fehler melden sich noch laufende Downloads: die sollen die Meldung nicht überschreiben
    await installUpdate(folder, version, text => { if (updating) say(text); });
    say('Done! Restarting the game...');
    setTimeout(() => location.reload(), 900);
  } catch (error) {
    updating = false;
    say(error.name === 'AbortError' ? 'Nothing was changed.' : `The update did not work. ${error.message}`);
  }
}

function showUpdate(version) {
  const box = element('div', 'update'), state = element('p', 'label'), link = element('a', '', 'Download ZIP'), deal = element('div', 'row');
  state.setAttribute('role', 'status');
  link.href = DOWNLOAD_URL;
  const say = text => { state.textContent = text; };
  const windows = navigator.userAgent.includes('Windows');
  const how = canUpdateHere() ? `Click Update now, choose your game folder "${gameFolder()}" and allow the browser to change it.`
    : `${windows ? 'Close the game and double-click Update.bat in the game folder. Or download' : 'Download'} the ZIP file and replace the old files.`;
  if (canUpdateHere()) {
    const now = button('Update now', true, () => updateNow(version, say));
    now.type = 'button';
    deal.append(now);
    if (windows) say('If that does not work, double-click Update.bat in the game folder.');
  }
  deal.append(link);
  box.append(element('b', '', `Update available: ${version}`), element('p', '', `You have ${VERSION}. ${how} Your saves stay.`), deal, state);
  updateBox?.remove();
  updateBox = box;
  $('slotScreen').querySelector('h2').before(box);
}

async function lookForUpdate() {
  if (updating) return;
  try {
    const answer = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { signal: AbortSignal.timeout(UPDATE_WAIT_MS), credentials: 'omit', referrerPolicy: 'no-referrer' });
    // Nur eine echte Nummer wie v0.081 zählt. Versionen werden als Dezimalzahl verglichen.
    const version = answer.ok && /^v(\d+\.\d+)$/.exec((await answer.json()).tag_name)?.[1];
    if (version && parseFloat(version) > parseFloat(VERSION) && !updating) showUpdate(version);
  } catch { /* offline oder GitHub nicht erreichbar */ }
}
lookForUpdate();
setInterval(lookForUpdate, UPDATE_EVERY_MS);
