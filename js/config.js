// ---------- Einstellungen: hier kannst du herumspielen ----------
const VERSION = '0.075';

const MAP_W = 321, MAP_H = 249;      // Kartengröße in Tiles (ungerade, damit es eine Mitte gibt)
const TILE = 32;                     // Tile-Größe in Pixeln
const STEP_MS = 110;                 // Dauer eines Schritts (kleiner = schneller)
const ISLAND_STOP_MS = 500;          // so lange bleibt man beim Anlegen an einer Insel stehen
const START_BERRY_MAX = 1000000;     // Startgeld: zufällig zwischen 0 und diesem Wert
const RED_HALF = 5;                  // Red Line: 5 Tiles links und rechts der Mitte
const GRAND_HALF = 17;               // Grand Line: 17 Tiles über und unter der Mitte
const CALM = 4;                      // Dicke des Calm Belts
const EDGE_RED = 6;                  // Red Line am linken und rechten Kartenrand (nur an der Grand Line)
const ISLANDS_PER_OCEAN = 60;
const ROUTE_LANES = [-14, -5, 5, 14];  // Routen der Grand Line: Abstand zur Mitte in Tiles
const ROUTE_NAMES = ['Top route', 'Upper middle route', 'Lower middle route', 'Bottom route'];
const ROUTE_LENGTH = 9;              // Inseln pro Route und Hälfte
const ROUTE_STEP = 15;               // Abstand zwischen zwei Inseln einer Route
const OFF_COURSE_START = 4;          // ab so vielen Tiles neben der Route wird es grau ...
const OFF_COURSE_FULL = 10;          // ... und ab hier ist es ganz grau
const ISLAND_GAP = 5;                // Mindestabstand zwischen Inseln
const ISLAND_SIZES = [1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 4, 4, 6];     // Größe in Tiles, wird zufällig gezogen

const NAMES = {
  nw: 'North Blue', ne: 'East Blue', sw: 'West Blue', se: 'South Blue',
  grand: 'Grand Line', newWorld: 'New World', pass: 'Reverse Mountain',
  gate: 'Bubblegrove Archipelago',      // hier treffen sich alle Routen der ersten Hälfte
  deep: 'Merrow Deep',                  // Insel im Tunnel unter der Red Line
  final: 'Last Laugh Island',          // letzte Insel, hier enden alle Routen der New World
};
const OCEAN = 0, GRAND = 1, CALM_BELT = 2, RED = 3, PASS = 4, TUNNEL = 5;
const COLORS = ['#2f86d6', '#123f8c', '#c4ecfb', '#b5532f', '#2fb3bd', '#0a1f3d'];

// ---------- Bausteine für Inselnamen (im Spiel ist alles Englisch) ----------
const ISLAND_SINGLE = [
  'Karabasta', 'Morgania', 'Zanpuro', 'Tortellia', 'Kurohama', 'Bellamira', 'Drumhold', 'Syrupia',
  'Ohanami', 'Portacielo', 'Rakuzan', 'Mokomoa', 'Gyojima', 'Alubarra', 'Zephyria', 'Taijara',
  'Lunaria', 'Wanokami', 'Punkoro', 'Dressalia', 'Skypeira', 'Enigma', 'Logdown', 'Baratello',
  'Kokoyama', 'Amazuri', 'Thrillhaven', 'Jayara', 'Elbara', 'Totoland Reef', 'Hachinoko', 'Vespera',
];
const ISLAND_FRONT = [
  'Fog', 'Thunder', 'Coconut', 'Skull', 'Lantern', 'Coral', 'Rum', 'Seagull', 'Cannon', 'Pearl',
  'Bone', 'Crescent', 'Sugar', 'Monkey', 'Anchor', 'Ember', 'Seashell', 'Raven', 'Orange', 'Walrus',
  'Barrel', 'Copper', 'Dolphin', 'Feather', 'Ginger', 'Hammock', 'Ivory', 'Jade', 'Kettle', 'Lemon', 'Mango', 'Needle',
  'Oyster', 'Pepper', 'Quartz', 'Ribbon', 'Salt', 'Turtle', 'Umbrella', 'Velvet',
];
const ISLAND_BACK = [
  'Harbor', 'Reef', 'Atoll', 'Bay', 'Island', 'Rock', 'Watch', 'Village', 'Cape', 'Isle', 'Garden', 'Keep', 'Cove', 'Hollow', 'Landing', 'Peak',
];
const ISLAND_OF = [
  'a Thousand Bells', 'Sleeping Giants', 'Lost Hats', 'Singing Crabs', 'the Seven Winds',
  'Tired Pirates', 'Red Sails', 'Dancing Skeletons', 'Forgotten Kings', 'Flying Fish',
  'Hungry Seagulls', 'Silent Drums', 'the Last Lantern', 'Laughing Monkeys', 'Broken Swords',
];

// ---------- Schiffe: Größe in Tiles, Plätze in der Crew, Preis in der Werft ----------
const SHIPS = [
  { name: 'Sloop', w: 1, h: 1, crew: 5 },
  { name: 'Caravel', w: 2, h: 1, crew: 10, price: 20e6 },
  { name: 'Galleon', w: 2, h: 2, crew: 20, price: 100e6, notInOceans: true },      // erst ab der Grand Line zu kaufen
];

// ---------- Leute und Kampf ----------
const CAPTAIN_ATK = 10;
// Preis zum Anheuern: starke Leute kosten überproportional mehr (10 ATK ~160k, 50 ~1,8 Mio, 100 ~5 Mio, 400 ~40 Mio)
const hirePrice = atk => Math.round(5000 * atk ** 1.5 * (.8 + Math.random() * .4) / 1000) * 1000;
// ATK [von, bis] am Anfang und am Ende eines Gebiets, dazwischen steigt es gleichmäßig
const ATK_RANGES = {
  ocean: { start: [5, 50], end: [5, 50] },
  grand: { start: [40, 60], end: [70, 100] },
  newWorld: { start: [80, 120], end: [180, 260] },
};
const PEOPLE_BY_SIZE = { 1: [1, 2], 2: [2, 3], 3: [3, 4], 4: [4, 5], 6: [6, 8] };     // Anzahl Leute je Inselgröße
const FAMILY_NAMES = [
  'Kurogane', 'Arashi', 'Tsukino', 'Hayase', 'Shirogami', 'Kazehara', 'Onimaru', 'Takanami', 'Isonami',
  'Kumagiri', 'Raijima', 'Shiomura', 'Tetsuba', 'Hoshizaki', 'Minazuki', 'Oborozuki', 'Sazanami', 'Yamikawa',
  'Kitsunebi', 'Amagiri', 'Fujinami', 'Umigami', 'Samejima', 'Tatsumaki', 'Kagemori', 'Hinokawa',
];
const GIVEN_NAMES = [
  'Haruto', 'Renji', 'Sora', 'Kaito', 'Daichi', 'Ryoma', 'Shiro', 'Genta', 'Takeru', 'Hibiki', 'Jinta',
  'Goro', 'Kanata', 'Masaru', 'Raizo', 'Tenma', 'Akane', 'Hinata', 'Yuzuki', 'Sayuri', 'Kohana', 'Mio',
  'Natsumi', 'Rin', 'Tsubaki', 'Chiyo', 'Ayame', 'Kaede', 'Botan', 'Umeko',
];
const CHANCE_OF_D = .06;             // so oft trägt jemand ein geheimnisvolles D. im Namen

// ---------- Fremde Schiffe ----------
const OCCUPIED_CHANCE = .15;          // so viele Inseln sind von Piraten eingenommen (rot), in der New World alle
const SHIPS_PER_OCEAN = 26, SHIPS_PER_GRAND_HALF = 28;
const SHIP_CREW = [[1, 5], [4, 10], [8, 20]];        // Crewgröße [von, bis] je Schiffstyp (Reihenfolge wie SHIPS)
const SHIP_TYPES = { ocean: [0, 0, 0, 1], grand: [0, 1, 1, 2], newWorld: [1, 2, 2] };      // wird zufällig gezogen
const SHIP_BERRY = { ocean: [0, 10e6], grand: [1e6, 50e6], newWorld: [10e6, 100e6] };
const BERRY_RARITY = 3;              // je höher, desto seltener sind große Beträge (1 = alles gleich wahrscheinlich)
const PIRATES_FRONT = [
  'Crimson', 'Black', 'Golden', 'Howling', 'Drunken', 'Silent', 'Rusty', 'Laughing', 'Cursed', 'Iron',
  'Wandering', 'Hungry', 'Burning', 'Frozen', 'Lucky', 'Midnight',
  'Roaring', 'Velvet', 'Bitter', 'Smiling', 'Broken', 'Scarlet', 'Hollow', 'Grinning', 'Stormy', 'Barefoot', 'Moonlit', 'Thirsty',
];
const PIRATES_BACK = [
  'Crab', 'Lantern', 'Fox', 'Anchor', 'Shark', 'Crane', 'Tiger', 'Lotus', 'Kraken', 'Raven', 'Dragon', 'Skull',
  'Barrel', 'Dagger', 'Hyena', 'Octopus', 'Parrot', 'Scorpion', 'Serpent', 'Walrus', 'Wolf', 'Hook',
];

// ---------- Steckbriefe und Marine-Jagd ----------
// Kopfgeld = BASE * ATK ^ EXPONENT * Glück: 10 ATK ~0,8 Mio, 50 ~9 Mio, 100 ~25 Mio, 400 ~200 Mio, 1000 ~800 Mio
const BOUNTY_BASE = 25000, BOUNTY_EXPONENT = 1.5;
const BOUNTY_LUCK = [.67, 1.33];     // so weit liegen zwei Leute mit gleicher ATK höchstens auseinander
const REWARD_SHARE = .02;            // Anteil, den die Marine auszahlt; Anheuern muss immer teurer bleiben (siehe hirePrice)
const HUNT_MS = [45e3, 90e3];        // Spielzeit zwischen zwei Überfällen, auch das Anlegen an Inseln zählt mit
const FIRST_HUNT_MS = 12e3;          // so schnell kommt der erste, nachdem der Captain seinen Steckbrief hat
const HUNT_STEP_CHANCE = .12;        // ist die Zeit um: Chance je gefahrenem Tile, damit es nicht immer beim Ablegen passiert
const ESCAPE_COST = .1;              // Anteil des eigenen Geldes, den eine Flucht kostet
const ENCOUNTER_MS = 750;            // Dauer des Übergangs, bevor sich das Kampffenster öffnet

// ---------- Nachschub ----------
// Alle paar Minuten Spielzeit [von, bis] kommt im aktuellen Meer ein Schiff zurück und auf einer besuchten Insel jemand Neues an
const RESPAWN_MS = { ship: [60e3, 2 * 60e3], people: [80e3, 160e3], attack: [3 * 60e3, 5 * 60e3] };      // attack: Angriff auf ein eigenes Gebiet
const RESPAWN_RETRY_MS = 20e3;       // gerade kein Platz außerhalb des Bildschirms: bald noch einmal versuchen

// ---------- Schiffskampf ----------
const BATTLE_MS = 2600;              // Dauer der Kampfanimation
const DEATH_CHANCE = .2;             // so oft stirbt nach einer Niederlage ein Mitglied (nie der Captain)
// Wie stark ein ATK-Vorteil zählt: 1,2-mal so stark gewinnt zu 71 %, 1,5-mal zu 88 %, ab doppelt so stark immer (SAFE_WIN), außer gegen eine Bedrohung ohne Konter (js/threats.js). Kaiser sind nie so viel schwächer (js/empires.js)
const FIGHT_EXPONENT = 5;
// Wie wenig man von Schwächeren lernt: halb so starke Gegner bringen (1/2)^2 = ein Viertel ihrer ATK
const LEARN_EXPONENT = 3;
const WIN_CHANCE_LIMITS = [.01, .99];
const SAFE_WIN = 2;                  // ab so viel mal mehr ATK gewinnt man immer, siehe aber js/threats.js
// Chance, dass ein besiegter Pirat mitkommen will: stark = selten (5 ATK 57 %, 50 ATK 36 %, 100 ATK 22 %, 200 ATK 8 %, 400 ATK 1 %)
const joinChance = atk => .6 * Math.exp(-atk / 100);
const HOME_ADVANTAGE = .25;          // so viel stärker kämpfen Piraten auf ihrer eingenommenen Insel

// ---------- Poneglyphs ----------
// Auf der Grand Line hat jede Route einen Poneglyph, dabei kommt jede Fähigkeit vor. In der New World gibt es jede einmal. Sie wirkt nur, solange einem die Insel
// gehört und ein Archaeologist den Stein einmal gelesen hat. Neue Fähigkeiten hier eintragen, die Wirkung prüft hasPoneglyph(name).
const PONEGLYPHS = {
  fruits: { name: 'Knowledge of the Devil Fruits', ability: 'You can identify unknown Devil Fruits in your inventory: their name and what they can do.' },
  hideout: { name: 'Secret Hideout', ability: 'The marines cannot hunt you in this sea.' },
  wealth: { name: 'Blessing of Wealth', ability: 'All your islands in this sea earn 25% more Berry.' },
};

const WEALTH_BONUS = .25;            // so viel mehr bringen Gebiete mit dem Poneglyph wealth

// ---------- Haki ----------
// Jede Art verdoppelt die ATK einer Person (alle drei zusammen also mal 8).
const HAKI_NAMES = { armament: 'Armament', observation: 'Observation', conqueror: 'Conqueror\'s' };
const HAKI_CHANCE = { ocean: .005, grand: .03, newWorld: .2 };      // je einzeln für Armament und Observation
const CONQUEROR_CHANCE = .05;        // nur für Leute, die schon beide anderen haben ...
const CONQUEROR_MIN_ATK = 100;       // ... und mindestens so viel eigene ATK (ohne Haki)

// ---------- Teufelsfrüchte ----------
// Jede Person kann höchstens eine haben. Der Bonus kommt nach dem Haki dazu, wird also nicht verdoppelt.
const FRUITS = {
  zoan: { name: 'Zoan', atk: 50, weight: 40 },
  paramecia: { name: 'Paramecia', atk: 50, weight: 45 },
  logia: { name: 'Logia', atk: 100, weight: 15 },
};
const FRUIT_CHANCE = { ocean: .01, grand: .05, newWorld: .12 };
const SHOP_FRUIT_CHANCE = .06;       // so viele Shops verkaufen eine unbekannte Frucht
const SHOP_FRUIT_PRICE = [8e6, 12e6];

// ---------- Waffen und Potions ----------
const SHOP_WEAPON_CHANCE = .5;       // so viele Shops verkaufen eine Waffe
// Preise: etwa das Dreifache von jemandem mit derselben ATK (hirePrice), denn eine Waffe braucht keinen Platz auf dem Schiff
const WEAPONS = {
  ocean: { atk: [10, 20], price: [.5e6, 1.5e6], names: ['Iron Sword', 'Old Cutlass', 'Boarding Axe', 'Harpoon', 'Flintlock Pistol'] },
  grand: { atk: [30, 60], price: [2.5e6, 7e6], names: ['Steel Katana', 'Twin Sabers', 'War Hammer', 'Long Rifle', 'Battle Spear'] },
  newWorld: { atk: [80, 150], price: [11e6, 28e6], names: ['Black Blade', 'Storm Halberd', 'Seastone Club', 'Dragon Bow', 'Titan Axe'] },
};
const RARE_WEAPON_CHANCE = .12;      // seltene Waffen haben einen eigenen Namen
const RARE_WEAPON_ATK = 2, RARE_WEAPON_PRICE = 2.5;        // so viel mal stärker und teurer
const RARE_WEAPON_NAMES = [
  'Moonrender', 'Tidesplitter', 'Crimson Vow', 'Whisper of the Deep', 'Last Sunset', 'Kagerou', 'Shirayuki', 'Thunderroot',
  'Widow\'s Lantern', 'Oathkeeper', 'Akatsuki', 'The Ninth Wave',
];
const ARMED_CHANCE = .15;            // so viele Piraten und Leute auf Inseln tragen eine eigene Waffe
const ARMED_SHARE = [.3, .5], ARMED_RARE_SHARE = [.5, .65];      // Anteil der Waffe an ihrer ATK, bei seltenen mehr
const ARMED_MIN_ATK = 10;            // Schwächere haben keine
const POTION_PRICE = 2e6, POTIONS_MAX = 10, POTIONS_PER_RESCUE = 10;

// ---------- Eigene Gebiete ----------
const TERRITORY_INCOME = { ocean: 100e3, grand: 400e3, newWorld: 600e3 };      // Berry je Tile und Minute Spielzeit
const PEACEFUL_INCOME = .5;           // freie Inseln, auf denen man nur die Flagge hisst, bringen weniger als eroberte
const TERRITORIES_PER_ATTACK = 5;    // je so viele Gebiete ist ein Angriff gleichzeitig möglich
const CLAIM_ATK = { ocean: 150, grand: 500, newWorld: 2000 };      // so viel ATK braucht man, bevor man auf freien Inseln seine Flagge hissen darf
const TERRITORY_LUCK = [.8, 1.2];    // einmalige Streuung je Insel
const TERRITORY_SAFE = { ocean: [60, 60], grand: [250, 250], newWorld: [500, 1000] };      // ab so viel ATK der Wache herrscht Ruhe [Anfang, Ende]
const GUARD_DECKHAND_FACTOR = 10;    // Lower tier members zählen als Wache so viel mal
const RAIDER_STRENGTH = [.8, 1.2];   // Angreifer im Vergleich zu TERRITORY_SAFE
const INCOME_EVERY_MS = 5000;        // so oft wird das Einkommen gutgeschrieben

// ---------- Die vier Kaiser ----------
// atk ist die Stärke im Kampf mit Heimvorteil und allen Außenposten (ohne sie bis zu 30 % weniger, siehe js/empires.js), von Westen nach Osten
const EMPERORS = [
  { name: 'Marrow Queen Ysolde', crew: 'Pale Court Pirates', atk: 7500, berry: 100e6 },
  { name: 'Gorvan the Tidebreaker', crew: 'Tidebreaker Pirates', atk: 12500, berry: 150e6 },
  { name: 'Hollow-Eyed Tenzai', crew: 'Thousand Lantern Pirates', atk: 17500, berry: 200e6 },
  { name: 'Ashen King Dragomir', crew: 'Black Sun Pirates', atk: 22000, berry: 250e6 },
];
const EMPEROR_COMMANDERS = 14;

// ---------- Lower tier members (im Code: deckhands) ----------
// Degradierte Mitglieder: nur noch eine Anzahl mit wenig ATK, brauchen keinen Platz auf dem Schiff und lernen nichts dazu
const deckhandAtk = atk => (atk >= 100 ? 3 : atk >= 40 ? 2 : 1);

// ---------- Wildlife ----------
// Auf jeder Insel, lässt sich beliebig oft bekämpfen. Level [von, bis] am Anfang und am Ende eines Gebiets.
// most: mit jedem Sieg steigt das Level dort um 1, höchstens bis hier (36 = 4.000 ATK). Höher wäre reines Klicken später das beste Training.
const WILDLIFE_LEVELS = {
  ocean: { start: [1, 10], end: [1, 10] },
  grand: { start: [11, 13], end: [18, 20] },
  newWorld: { start: [21, 23], end: [28, 30], most: 36 },
};
// ATK auf dem niedrigsten und höchsten Level je Gebiet, dazwischen gleichmäßig ansteigend
const WILDLIFE_ATK = { ocean: [10, 150], grand: [200, 600], newWorld: [700, 2000] };
// Ein Sieg über gleich starkes Wildlife bringt diesen Anteil seiner ATK, über schwächeres weniger (LEARN_EXPONENT)
const WILDLIFE_GAIN = .015;
const WILDLIFE_NAMES = {
  ocean: ['Wild Boars', 'Coconut Crabs', 'Angry Monkeys', 'Giant Seagulls', 'Island Wolves', 'Striped Tigers'],
  grand: ['Desert Lizards', 'Horned Gorillas', 'Snow Bears', 'Giant Scorpions', 'Jungle Raptors', 'Swamp Crocodiles'],
  newWorld: ['Lava Serpents', 'Thunder Lions', 'Armored Rhinos', 'Storm Eagles', 'Ancient Mammoths', 'Lesser Dragons'],
};

// ---------- Rollen ----------
// Alle ohne Eintrag in role sind einfache Kämpfer. Mehrere mit derselben Rolle zählen nur einmal.
const ROLES = {
  archaeologist: { name: 'Archaeologist', ability: 'can read Poneglyphs' },
  shipwright: { name: 'Shipwright', ability: 'ship upgrades cost 20% less' },
  doctor: { name: 'Doctor', ability: 'nobody dies after a lost battle in the oceans, and saves you from one game over' },
  cook: { name: 'Cook', ability: 'raises the ATK of everybody else by 5%' },
};
const ROLE_CHANCE = .06;             // je Rolle, der Rest sind Kämpfer
const COOK_BONUS = .05;
const SHIPWRIGHT_DISCOUNT = .2;

// ---------- Rote Poneglyphs und der große Schatz ----------
const RED_PONEGLYPHS = 4;            // alle in der New World, auf verschiedenen Inseln
const TREASURE_BERRY = 500e6;

// ---------- Marine ----------
const MARINE_CHANCE = 1 / 3;         // so viele Schiffe und eingenommene Inseln gehören der Marine
const MARINES_FRONT = ['Steel', 'Silver', 'Loyal', 'Northern', 'Southern', 'Royal', 'White', 'Thunder', 'Stern', 'Proud', 'Vigilant', 'Marble', 'Eastern', 'Western', 'Granite', 'Honest', 'Crystal', 'Watchful'];
const MARINES_BACK = ['Falcon', 'Harbor', 'Shield', 'Gull', 'Bastion', 'Compass', 'Hound', 'Trident', 'Lighthouse', 'Eagle', 'Cannon', 'Whale', 'Anchor', 'Harpoon', 'Rampart', 'Osprey', 'Sentinel', 'Beacon'];
