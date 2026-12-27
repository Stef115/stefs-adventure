# Stefs Adventure

A simple 2D open-world sailing game for the browser, inspired by the world of One Piece.
Name your crew, set sail in one of four oceans and find your way to the Grand Line.

**Current version:** 0.03 ([patch notes](PATCH_NOTES.txt))

## Features

- **Open world:** a top-down map of 201 × 153 tiles with four oceans: North Blue, East Blue, West Blue and South Blue.
- **Red Line and Grand Line:** they split the oceans. The Red Line is solid rock, and nobody can cross the Calm Belt next to the Grand Line.
- **Reverse Mountain:** the turquoise passage in the middle of the map and the only way onto the Grand Line. Its current carries you east, and there is no way back.
- **Routes and Log Pose:** pick one of four routes on the Grand Line. Your Log Pose always points to the next island on it, and islands on the other routes turn grey.
- **Stay on course:** if you sail too far from your route, the sea turns grey and foggy and you get a warning.
- **Bubblegrove Archipelago:** the island at the eastern end, where all four routes meet, right in front of the Red Line.
- **Merrow Deep:** an island in a tunnel under the Red Line. The world is round, so the tunnel leaves the map on the right and comes out on the left, in the New World with four more routes.
- **Last Laugh Island:** the final island, where all routes of the New World meet.
- **191 islands:** almost all with random names and positions, new in every save. Islands are one to four tiles big, and your ship stops for a moment when it lands. Bigger islands have more to offer, and you can open each offer in the island window.
- **Your crew:** choose a crew name and create your main character, the captain.
- **People for hire:** pay them or fight them to make them join. The stronger they are, the more they cost. Fights compare the ATK of your whole crew with theirs, and the button shows your chance to win. You only get one try per person.
- **Lower tier members:** demote anyone except your captain in the crew window to make room for somebody stronger. They stay on board as lower tier members with 1 to 3 ATK each, depending on how strong they were. Lower tier members need no room on your ship, but they do not get stronger and cannot be promoted again. If your crew is full, people you beat on islands become lower tier members right away.
- **ATK:** your captain starts with 10. People in the four oceans have up to 50, on the Grand Line 40 to 100 and in the New World 80 to 200. They get stronger the further you sail. Win any fight and the ATK of everyone you beat is added to your crew, split evenly between its members. The weaker your opponents are compared to your crew, the less you gain.
- **Haki:** some people have Armament or Observation Haki, and each one doubles their ATK. Conqueror's Haki doubles it once more, but only people with both others and at least 100 ATK of their own can have it. Haki is extremely rare in the oceans, rare on the Grand Line and more common in the New World. Conqueror's Haki is rare everywhere. When you win a fight, you gain ATK without their Haki or Devil Fruit.
- **Devil Fruits:** they add ATK on top of everything else. Zoan (paw) and Paramecia (body) add 50, Logia (lightning) adds 100. Nobody can have more than one.
- **Inventory:** items you own are shown in the crew window. Click a Devil Fruit there to choose who eats it.
- **Shipyard:** upgrade your ship for more crew. The Sloop holds 5, the Caravel 10 (two tiles long, 20,000,000 Berry) and the Galleon 20 (2 × 2 tiles, 100,000,000 Berry).
- **Other ships:** pirate crews with red sails lie at anchor all over the map. Click them to see their crew, total ATK and Berry.
- **Ship battles:** sail onto another ship to attack it. The total ATK of both crews decides your chance to win: equal crews have a 50% chance, and being twice as strong wins about 97% of the time. Win and you take their Berry, and some of them may offer to join you, but strong pirates rarely do. Lose and they take all your Berry, and sometimes one of your crew dies (never the captain). They only fight you again once your crew has become stronger, and beating them gets you everything back.
- **Occupied islands:** red islands have been taken by pirates. Beat them to free the island, then you can use everything on it. They know the place, so they fight there with 25% more ATK.
- **Poneglyphs:** a few islands hide an ancient stone. Nobody can read them yet.
- **Shop:** very rarely sells an unknown Devil Fruit. You only find out what it is once somebody has eaten it.
- **Berry:** the currency. You start with a random amount between 0 and 1,000,000.
- **Sound and music:** soft sounds for clicks, sailing, landing and battles, and quiet background music. You can turn both off separately.
- **Three save slots:** the game saves automatically.
- **Visited islands:** a white flag shows where you have already been. Click such an island to look up what it has to offer, even from a distance. On the minimap, these islands are white.
- **Minimap:** shows your ship, all islands and your route.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` or arrow keys | Sail (hold to keep moving) |
| Sail onto an island | Land and open the island window to hire, fight or upgrade |
| Sail onto another ship or a red island | Choose whether to attack |
| Click an island or another ship | Open its window from a distance, as long as it is in the same sea as you |
| Click your ship | Open the crew window, where you can also demote members and use your inventory |
| `X` in a window | Close it |
| `Sound` and `Music` buttons | Turn them on or off, below the save slots or at the bottom left in the game |
| `Menu` button or `Escape` | Save and return to the save slots. Press `Escape` again to go back to your game |

## Installation

You need a computer with a keyboard and an up-to-date browser (Chrome, Edge or Firefox). There is nothing else to install, and the game works offline.

1. On the [GitHub page](https://github.com/Stef115/stefs-adventure), click **Code** and then **Download ZIP**.
2. Unzip the file. On Windows, right-click it and choose **Extract All**. The game does not start from inside the ZIP.
3. Open the extracted folder and double-click `index.html`.

If you use Git, you can clone the repository instead:

```
git clone https://github.com/Stef115/stefs-adventure.git
```

While the repository is private, you must be signed in to a GitHub account that has access to it.

### Updating

Download the ZIP again and replace the old files in the same folder. With Git, run `git pull`.

### Your saves

Saves are stored in the browser you play in. They do not move to another browser or computer, and clearing your browser data deletes them.
Keep the game in the same folder, because some browsers tie saves to the file location.
