# UI and input (render/ui, input, settings)

**Purpose:** DOM HUD and windows over the game, and turning devices into an `InputSnapshot`.
**Never:** touch sim state (send `Command`s / input only); store game truth in the UI; hard-code colours or looks (use `content/hud.ts`).

## Look: materials and pieces (build every new window from these)
- `content/hud.ts`: `HUD` colours and `UI_LOOK`: **materials** (iron, brass, leather, parchment, cloth, oak, slate…: traits like grain, rust, wear, tears, rivets, stitch) and **pieces** (which material faces/rims each piece, sunk or raised, colour overrides such as dark ink on a page).
- `ui/materials.ts` paints materials into seamless tiles and border-image rims (small pieces: buttons, fields, tags); pieces with a `shape` (corners cut/round/bracket, torn or chipped edge, scroll/points/arch ends, `calm` grain under text) are painted whole at their own size by `ui/skins.ts`, so they never tile; `dressPieces()` in `ui/pieces.ts` repaints them on resize. Whole objects (`shape.form`, painted by `ui/skinForms.ts`): `.book` (open book: runebook as two leaves, journal in two columns), `.sack` (open bag: items lie in its mouth), `.belt` (quick keys: item pictures tucked in a strap with a buckle), `.shelf` (the flasks stand on it). Extra shaped pieces: `.note` (parchment slip: tips, log, speech), `.band` (pointed banner: compass, day, party, window titles), `.cradle` (arched: flasks), `.slab` (chipped stone: spell). Pieces: `.panel` (leather in iron), `.page` (parchment bound in leather: books, journal, map, talk, tips), `button` (+ `.on` = pressed), `.slot` (sunk hide), `.plate` (slate in iron, HUD parts), `input/select` (field), `kbd` (brass tag). A new window = an element with these classes + layout in `ui/layout.ts`; a new look = data only.
- `ui/movable.ts` `makeMovable(el, name)`: the one drag behaviour. Grab a frame, heading or `.grip` (`data-drag="all"`: anywhere); kept on screen, saved per screen in localStorage `aetherfell2.layout`; double-click a grip puts it back.
- HUD (`ui/hud.ts`): life/stamina/aether are see-through glass flasks on a shelf (`ui/vessels.ts`: level = share of full, quarter marks; a small wave sim per column sloshes with sideways acceleration, turning, jumps/landings and blows; bubbles rise as it refills; glass pulses red under a quarter; hover for numbers; the glass outline is worked out once, only the liquid is repainted); quick keys, spell slate, compass band, day and party plates, and a work band while making (`workProgress`: name, bar, paused when you walk away). All draggable. Making window (K): what you could make now comes first, in gold; inputs you lack in red.
- Speech bubbles (`ui/speechBubbles.ts`): glide after the speaker (smoothed world anchor, projected each frame) and type the line at the pace the voice says it (timing from audio; a fixed pace when unheard). The screen's page rect is measured only on resize, and styles are written only when they change, so bubbles never force a page layout.

- `ui/ui.ts` `GameUI`: owns the HUD and windows, opens/closes them, routes events. Runebook `runebook.ts`, map `mapWindow.ts`, talk + journal `pages.ts`, title screen `titleMenu.ts`. Callbacks go out through `UiCallbacks` to `main.ts`. Open windows free the mouse but you can still walk (only the title menu and settings hold you still); closing the runebook with B prepares the runes laid in.
- `ui/making.ts`: the making screen the title menu opens before New journey / Host / Join: skills, gear, look cyclers, and the paperdoll's `DollFigure` turning a traveller built by the sim's own `previewTraveller`. A chosen look is drawn by `artSprites.ts` (`lookDress`). UI shapes live in `uiTypes.ts`.
- `ui/bag.ts` (+ `bagParts.ts`): draggable bag window; layout saved per screen in localStorage, never in the sim.
- `ui/paperdoll.ts`: C key. The figure is the window: your own body sprite in your gear painted 3× finer (`paperdollFigure.ts`, `new ArtSprites(3)`); each pixel knows its body part (`Sprite.wear`, filled by bodyPaint from `ArtPart.wear`), so pointing lights the part and tips what is worn; drop bag items on a part to wear, on a hand to hold; double-click or drag off to remove; wheel or drag beside it to turn. Numbers on a page beside it (`paperdollStats.ts`). G throws the held item (look down: drop). R sheathes/draws it (`actor.sheathed`, swapped in `sim/rpg/gearHandling.ts`). `ui/settingsMenu.ts`: Esc/O, an open book (sections as ink links on the left page, options on the right), builds itself from
  `settings/settings.ts` data (add a setting = one entry there + where it is used) and the debug cheat tab. Tabs = `group`,
  left sub-menu = `section` (none: 'General'), `help` = the row's hover tip; tabs and footer never scroll.
- `ui/tooltip.ts`: one note for the page, shown ONLY on a single click (never on hover): put `data-tip="Heading\nlines"` on any element, the canvas too. Sock: no explaining text or hints in the UI; let players find things out, keep it clean and thematic.
- `ui/cursor.ts`: the game's pixel-art pointer from HUD colours; lit over clickable things and `canvas.grabbable`.
- `input/`: keyboard, pointer-lock mouse look, quick-use slots -> one `InputSnapshot` per tick; edge presses are latched. Looking (`look.ts`, checked by `lookSmoke.ts`): a mouse step up turns the view as far as one sideways at any field of view; the jump as the pointer is caught and lone huge spikes are dropped. The arrow keys turn every drawn frame, eased (`Input.turn`).
- `settings/`: player settings as data + localStorage store. Settings never reach the sim.

## Add / change
- New window: its own file under `render/ui/`, wired in `ui.ts`; draw from state + content only.
- New key/action: `types/input.ts` field + `input.ts` + the system that reads it.
- Video settings are staged in `settingsMenu.ts` and only stored when the Apply button is pressed (other tabs apply at once).

- Dialogue (`pages.ts`): header (name, trade, mood), a chat transcript (their lines left, yours right, newest bright), answers in two columns, leave/farewell on their own row. Its history is `.talk`, not `.log` (that class is the HUD message log, absolutely placed).

## Checks
No headless check; verify in a browser (`npm run dev`) or a Playwright screenshot of `play.html`.
