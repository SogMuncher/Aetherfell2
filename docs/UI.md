# UI and input (render/ui, input, settings)

**Purpose:** DOM HUD and windows over the game, and turning devices into an `InputSnapshot`.
**Never:** touch sim state (send `Command`s / input only); store game truth in the UI; hard-code colours or looks (use `content/hud.ts`).

## Look: materials and pieces (build every new window from these)
- `content/hud.ts`: `HUD` colours and `UI_LOOK`: **materials** (iron, brass, leather, parchment, cloth, oak, slate…: traits like grain, rust, wear, tears, rivets, stitch) and **pieces** (which material faces/rims each piece, sunk or raised, colour overrides such as dark ink on a page).
- `ui/materials.ts` paints materials into seamless tiles and border-image rims; `ui/pieces.ts` turns pieces into CSS. Pieces: `.panel` (leather in iron), `.page` (parchment bound in leather: books, journal, map, talk, tips), `button` (+ `.on` = pressed), `.slot` (sunk hide), `.plate` (slate in iron, HUD parts), `input/select` (field), `kbd` (brass tag). A new window = an element with these classes + layout in `ui/layout.ts`; a new look = data only.
- `ui/movable.ts` `makeMovable(el, name)`: the one drag behaviour. Grab a frame, heading or `.grip` (`data-drag="all"`: anywhere); kept on screen, saved per screen in localStorage `aetherfell2.layout`; double-click a grip puts it back.
- HUD (`ui/hud.ts`): life/stamina/aether are glass flasks (`ui/vessels.ts`, level = share of full, quarter marks, slosh on change, rim pulses red under a quarter, hover for numbers); quick keys, spell slate, compass band, day and party plates. All draggable.

- `ui/ui.ts` `GameUI`: owns the HUD and windows, opens/closes them, routes events. Runebook `runebook.ts`, map `mapWindow.ts`, talk + journal `pages.ts`, title screen `titleMenu.ts`. Callbacks go out through `UiCallbacks` to `main.ts`.
- `ui/bag.ts` (+ `bagParts.ts`): draggable bag window; layout saved per screen in localStorage, never in the sim.
- `ui/paperdoll.ts`: C key, armour slots + a hand slot (drop anything on it to hold it); side panel in `paperdollStats.ts`; the figure is your own body sprite in your gear (`paperdollFigure.ts`, same assembler), mouse wheel turns it. G throws the held item (look down: drop). R sheathes/draws it (`actor.sheathed`, swapped in `sim/rpg/gearHandling.ts`). `ui/settingsMenu.ts`: Esc/O, builds itself from
  `settings/settings.ts` data (add a setting = one entry there + where it is used) and the debug cheat tab. Tabs = `group`,
  left sub-menu = `section` (none: 'General'), `help` = the row's hover tip; tabs and footer never scroll.
- `ui/tooltip.ts`: one hover tip for the page: put `data-tip="Heading\nlines"` (or a `title`) on any element, the canvas too.
- `ui/cursor.ts`: the game's pixel-art pointer from HUD colours; lit over clickable things and `canvas.grabbable`.
- `input/`: keyboard, pointer-lock mouse look, quick-use slots -> one `InputSnapshot` per tick; edge presses are latched.
- `settings/`: player settings as data + localStorage store. Settings never reach the sim.

## Add / change
- New window: its own file under `render/ui/`, wired in `ui.ts`; draw from state + content only.
- New key/action: `types/input.ts` field + `input.ts` + the system that reads it.
- Video settings are staged in `settingsMenu.ts` and only stored when the Apply button is pressed (other tabs apply at once).

## Checks
No headless check; verify in a browser (`npm run dev`) or a Playwright screenshot of `play.html`.
