// ---------- Einstellungen: hier kannst du herumspielen ----------
const VERSION = '0.011';

const MAP_W = 201, MAP_H = 141;      // Kartengröße in Tiles (ungerade, damit es eine Mitte gibt)
const TILE = 32;                     // Tile-Größe in Pixeln
const STEP_MS = 110;                 // Dauer eines Schritts (kleiner = schneller)
const RED_HALF = 4;                  // Red Line: 4 Tiles links und rechts der Mitte
const GRAND_HALF = 4;                // Grand Line: 4 Tiles über und unter der Mitte
const CALM = 3;                      // Dicke des Calm Belts
const ISLANDS_PER_OCEAN = 35;
const ISLANDS_GRAND_LINE = 24;       // insgesamt, auf beide Hälften verteilt
const ISLAND_GAP = 4;                // Mindestabstand zwischen Inseln

const NAMES = {
  nw: 'North Blue', ne: 'East Blue', sw: 'West Blue', se: 'South Blue',
  grand: 'Grand Line', pass: 'Reverse Mountain',
};
const OCEAN = 0, GRAND = 1, CALM_BELT = 2, RED = 3, PASS = 4;
const COLORS = ['#2f86d6', '#123f8c', '#c4ecfb', '#b5532f', '#2fb3bd'];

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
];
const ISLAND_BACK = [
  'Harbor', 'Reef', 'Atoll', 'Bay', 'Island', 'Rock', 'Watch', 'Village', 'Cape', 'Isle', 'Garden', 'Keep',
];
const ISLAND_OF = [
  'a Thousand Bells', 'Sleeping Giants', 'Lost Hats', 'Singing Crabs', 'the Seven Winds',
  'Tired Pirates', 'Red Sails', 'Dancing Skeletons', 'Forgotten Kings', 'Flying Fish',
  'Hungry Seagulls', 'Silent Drums', 'the Last Lantern', 'Laughing Monkeys', 'Broken Swords',
];
