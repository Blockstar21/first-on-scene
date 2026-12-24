# First on Scene

A 3D emergency command game seen from above. You run fire, medics and police in the city of Calder Bay. Twenty missions, each in its own place: a seaside road, a downtown block, a rail yard, a fairground pier, a snowy mountain pass, a flooded river town, a hillside neighborhood, an airport, a refinery, an earthquake downtown, a harbor with a burning ferry, sea cliffs, a cold store leaking gas, a road tunnel, an iced-over suburb, a market square, a stable, a festival field, an old street with a buried bomb and a round high-rise.

Everything in it (city, missions, people, vehicles, pictures, sounds) is original. The 3D library is three.js (MIT, in `vendor/`). The typeface is Barlow (SIL Open Font License, in `vendor/fonts/`).

## Play it

It is a plain web page with no build step. Serve this folder and open `index.html`, for example `python3 -m http.server`.

Missions open in order: the first is open from the start, and winning one opens the next. Missions already won in an older save stay open.

- **Phone:** one finger moves, pinch zooms, twist turns. Tap a crew, then tap a badge.
- **Keyboard and mouse:** WASD, Q and E, wheel, click, drag a box, right-click to order. 1 2 3 pick crews, T sends vehicles, F finds trouble, Space pauses.
- **Controller** and **Quest VR:** see How to play in the game.

## Saves

Progress is kept in the browser under `greater-alarm:save` (version 1). The game was first called Greater Alarm, and the key and the account id (`greater-alarm`) keep that name so nobody loses progress. Never rename them or drop fields: only add. Accounts use the shared kit in `game-accounts/` and switch on when `firebase-config.js` holds a real config.

## Folders

- `js/` the game: `main` (screens, camera), `sim` (what crews do), `sim2` (boats, helicopter, gas, live wires, horses and other later rules), `missions` to `missions3`, `maps` to `maps3`, `city`, `kit` and `kit2` (building pieces), `craft` (boat, helicopter, horses), `vehicles`, `people`, `fx`, `audio`, `input`, `vr`
- `art/` the logo art. `tools/make-icons.py` makes the icons, title logo and share picture from it
- `tools/` scripts that made the textures, people, pictures and icons
- `tools/test/` runs the real game in Node with a software 3D driver. Needs `gl`, `jsdom` and `@napi-rs/canvas` in the folder named by `GA_NM`. Try `node tools/test/play.mjs tools/test/ui.mjs 844 390`
