# Script format

A script is one JSON file that says what a video shows: who speaks, which things are on screen, what happens to them scene by scene, and the figures under the video that answer a question each.
Every word on screen comes from the script, and every picture from the theme or from the `images` of the script.
`examples/cache/script.json` and `examples/redelivery/script.json` are two whole scripts to start from.
`scripts/schema.py` lists every field below, and `build.py` refuses a field it does not list, naming the field.
The video waits at its start until at least half of the player comes into view, then plays once.
The play button shows a play, pause, or replay icon and keeps the matching word as its accessible name.

## The script

| Field | Needed | What it holds |
|---|---|---|
| `lang` | yes | `en` or `ja`, the language of the page and the accessible names of the player's controls |
| `title` | yes | The title of the video, shown at the top of the frame and the page |
| `subtitle` | no | A shorter line under the title in the frame |
| `lead` | no | One sentence above the video that says what it follows |
| `chapters` | no | `tabs` shows the named chapters as a Sakuga VFX tab bar at the top of the frame, whose tab slides to the chapter that plays; `bar` shows nothing at the top of the frame and marks the chapters on the time bar, and the things may use the top of the frame; the name of the chapter shows under the title when left out |
| `source` | no | Text files such as Markdown, text, JSON, or CSV, as paths from the script's folder. `build.py` checks that every date, amount, counted value, and marked person's name used in an example occurs in these files. Without this field it warns and continues |
| `cast` | no | The cast members by id, below |
| `images` | no | The pictures of this script alone by name, below |
| `objects` | no | The things on screen by id, below. An id holds no dot |
| `scenes` | yes | The scenes in order, below |
| `figures` | no | Up to eight figures under the video, below |

## `cast`

| Field | Needed | What it holds |
|---|---|---|
| `character` | yes | The id of a character of the theme |
| `label` | no | The name shown under the figure and before the line under the video |
| `tone` | no | The color of the name tag, a color name of the theme such as `primary` |
| `scale` | no | A size of this cast member alone; leave it out so the cast stands at one size |

The same character can be cast twice under two ids with two labels.

## `images`

| Field | Needed | What it holds |
|---|---|---|
| `file` | yes | The path of a PNG, WebP, JPEG, or SVG file, from the folder of the script |
| `px` | no | The longest side a raster picture is shrunk to, 4800 when left out, so a page zoomed in the 1920x1080 MP4 stays sharp |
| `quality` | no | The WebP quality of a raster picture, 82 when left out |

A name the theme already holds is refused, and an SVG drawing that runs a script or loads from outside is refused as in the theme.
Draw the states of a thing as separate pictures with one canvas size, such as `cache-empty.svg` and `cache-kept.svg`.

## `objects`

Every object has a `type`, one of the five below.
A beat names an object by its id, and a part of an object by the id of the object, a dot, and the id of the part, such as `card.pay` or `chart.boss`.

### `prop`: one picture with states

| Field | Needed | What it holds |
|---|---|---|
| `type` | yes | `prop` |
| `image` | yes | The picture shown first, its `base` state |
| `states` | no | Other pictures by state name, such as `{"kept": "cache-kept"}`; `swap` turns to one |
| `width` | no | The width in frame pixels, 160 when left out |
| `label` | no | The name of the thing, under the picture |

### `nodes`: things in rows, joined by lines

| Field | Needed | What it holds |
|---|---|---|
| `type` | yes | `nodes` |
| `title` | no | A name over the chart |
| `levels` | yes | The rows from the top, each a list of nodes |
| `edges` | no | `tree` (one trunk, one bus, one drop to each child), `string` (a tag hung from a thing by a string), or `false` for no lines; `tree` when left out |
| `gap` | no | The room between nodes in a row, 22 when left out |
| `rowGap` | no | The room between rows, 34 when left out |
| `size` | no | The picture size of every node, 86 when left out |

A node:

| Field | Needed | What it holds |
|---|---|---|
| `id` | no | The id a beat names the node by |
| `label` | no | The name under the picture |
| `sub` | no | A smaller second line of the name |
| `image` | no | The picture; a node without one shows a dashed box with a question mark until a state gives it one |
| `states` | no | Other pictures by state name |
| `hidden` | no | `true` keeps the node and its line out of sight until `show` |
| `tag` | no | `true` draws the node as a paper tag with a hole instead of a picture |
| `chip` | no | `true` draws the node as a large name alone |
| `float` | no | `true` puts the node beside the row instead of in it |
| `tone` | no | The color of the tag, a color name of the theme |
| `rot` | no | The tilt of a tag in degrees |
| `size` | no | The picture size of this node alone |
| `parent` | no | The id of a node of an earlier row it hangs from; the first node of the row above when left out |

The lines are measured from the layout, so a node popping in and a chart sliding into place keep the same lines as at rest.
A row whose nodes are all hidden takes no room, so a chart grows as its rows appear.

### `holder`: a rail, a folder, or a tray with things on it

| Field | Needed | What it holds |
|---|---|---|
| `type` | yes | `holder` |
| `back` | yes | The picture behind the things |
| `front` | no | A picture in front of them, such as the front of a folder |
| `anchor` | no | The anchor of `back` that gives the line, `hang` when left out |
| `line` | no | The line as a part of the height of `back`, when the picture has no anchor |
| `stand` | no | `true` stands the things on the line; they hang from it when left out |
| `width` | no | The width of `back` in frame pixels, 440 when left out |
| `itemWidth` | no | The width of every thing, 110 when left out |
| `labels` | no | `below` or `above`: where the names sit, on one level line for all things |
| `label` | no | The name of the holder itself |
| `items` | yes | The things, below |

A thing on a holder:

| Field | Needed | What it holds |
|---|---|---|
| `id` | no | The id a beat names it by |
| `image` | yes | The picture of the thing |
| `states` | no | Other pictures by state name, such as an empty hanger that later holds a suit |
| `x` | yes | Where it sits across the holder, from 0 at the left to 1 at the right |
| `width` | no | The width of this thing alone |
| `label` | no | Its name |
| `sub` | no | A smaller second line of the name |
| `hidden` | no | `true` keeps it out of sight until `show` |
| `tone` | no | The color of its tag |

### `screen`: the picture of a real page in a window

| Field | Needed | What it holds |
|---|---|---|
| `type` | yes | `screen` |
| `image` | yes | The capture of the page, as tall as the page is |
| `states` | no | Other captures by state name |
| `frame` | no | `browser` (a bar with an address) or `phone`, `browser` when left out |
| `address` | no | The address in the bar |
| `width` | no | The width of the window in frame pixels, 620 when left out |
| `view` | no | The height of the window over its width; a taller page shows its top and `focus` moves to the rest |
| `marks` | no | Places on the page by id, below |

A mark is a rect `[x, y, w, h]` in parts of the page, or an object:

| Field | Needed | What it holds |
|---|---|---|
| `rect` | yes | `[x, y, w, h]` in parts of the width and the height of the page |
| `kind` | no | `field` (a box that `type` writes into with a cursor) or `pill` (a round label); a plain outline when left out |

### `card`: a small screen or panel made of parts

| Field | Needed | What it holds |
|---|---|---|
| `type` | yes | `card` |
| `title` | no | The heading of the card |
| `note` | no | A smaller line after the heading |
| `band` | no | A color name: the heading becomes a colored band |
| `dot` | no | The color of the dot before the heading, `primary` when left out |
| `frame` | no | `browser` or `phone` around the card |
| `address` | no | The address in the bar of a `browser` frame |
| `width` | no | The width in frame pixels, 320 when left out |
| `parts` | no | The parts from the top, below |

Every part has `type`, an optional `id` that a beat names it by, and `hidden` to keep it out of sight until `show`.
An `image` part and a `button` part sit in the middle of the card at their own size, and the other parts start at its left edge; inside a `row`, the row places its parts.

| Part `type` | Fields | What it shows |
|---|---|---|
| `text` | `text`, `style` | Words; `style` is `title`, `lead`, `sub`, or `body`, `body` when left out. `**words**` makes them bold |
| `button` | `text`, `tone`, `look` | A button, `accent` when `tone` is left out |
| `row` | `parts`, `justify` | Parts side by side; `justify` is `start`, `center`, or `end` |
| `tags` | `items` | Pills, each with `id`, `text`, `tone`, and `hidden` |
| `checks` | `items`, `style`, `look` | A list of checks, each with `id` and `text`; `set` gives one the state `ok` or `ng`. `style` `plain` drops the boxes |
| `slots` | `count`, `cols`, `height`, `image`, `numbered` | Empty slots that `fill` fills with `image` one by one; `numbered` shows a number in each |
| `counter` | `start`, `total`, `unit`, `label`, `look` | A count such as 3/20; `count` and `fill` move it. `label` names the bar of the Sakuga look |
| `image` | `image`, `states`, `width`, `height` | A picture with states, 110 wide when `width` is left out and as tall as the shape of the picture at that width when `height` is left out; the picture shows whole inside its box |
| `field` | `label`, `placeholder` | An input box that `type` writes into |

`look` `sakuga` draws a `button`, `checks`, or `counter` part as a control of Sakuga VFX, which reacts with its own effects as the beats play.

| Part `type` | With `look` `sakuga` |
|---|---|
| `button` | `press` presses it with its impact, and `press` with `done` lands its check |
| `checks` | Each row is a checkbox that ticks when `set` gives it `ok`, and a row set `ng` shows a cross |
| `counter` | `count` and `fill` also fill a progress bar toward `total`, with `label` over it |

The page holds only the files of the controls its script uses, bundled unchanged in `vendor/sakuga-vfx`, and a jump in the player puts every control back as it started.

## `scenes`

A scene is what the frame shows between two cuts.
Scenes in a row with the same `chapter` make one step.
Its start is marked on the time bar under the video.

| Field | Needed | What it holds |
|---|---|---|
| `chapter` | no | The name of the step this scene belongs to, shown under the title |
| `id` | no | A stable id that `record.py --scene` and `capture.py scene` may use instead of the scene number |
| `procedure` | no | `true` when this chapter is a fixed procedure followed in order; required by the whiteboard `roadmap` pattern |
| `pattern` | whiteboard | One of the whiteboard pattern names in [the whiteboard reference](whiteboard.md) |
| `data` | no | The labels, values, icons, choices, and optional `document` the named whiteboard pattern lays out |
| `lines` | whiteboard | One or more caption lines; each stays under the board for at least 5 s with at least 2.5 s after drawing for reading |
| `cast` | no | The cast members on screen, by id or as `{"id": ..., "side": ...}` |
| `objects` | no | The objects on screen, one column each |
| `layout` | no | The objects as columns, each a list from the top, such as `[["browser"], ["cache", "origin"]]`; it wins over `objects` |
| `floor` | no | The id of a shown `holder` whose `stand` is `true`; a prop alone in its column stands its visible picture on that holder's line |
| `zoom` | no | The largest scale of the objects, 1.3 when left out |
| `gap` | no | The pause before the scene in milliseconds, 300 when left out |
| `links` | no | Arrows between the objects and the cast of the scene, below |
| `beats` | yes | What happens, in order, below |

A cast member in `cast`:

| Field | What it holds |
|---|---|
| `id` | The id of the cast member |
| `side` | `left` or `right`; the cast alternates from the left when left out |

The cast stands in columns at the left and right edges.
The objects sit at the middle of the frame, scaled to fit, and move off it only as far as the cast needs, so nothing overlaps.
A thing that arrives while a thing that stays slides to a new place fades in after the slide ends, so it never shows over the sliding one.
The whiteboard theme refuses `cast`. Its `lines` remain captions under the board. When the content needs a person, a pattern draws a head circle, shoulder arc, and name with the pen as board content.

For a whiteboard scene, `data.document` is an object with `title` and `content`. It draws one sheet with the short title and one real, short sample line from the material. The `paper` pattern instead accepts sample `rows`, and `thread` and `access` show messages and document access from their sample content.

A link in `links` draws an arrow from the edge of one box to the edge of another, so a viewer sees what goes where.
The arrow is a thick line and a notched head with an ink outline, and white dots flow along it and on into the head up to its tip while the video plays:

| Field | Needed | What it holds |
|---|---|---|
| `id` | yes | The id of the arrow, once in the script; `show` and `hide` name it |
| `from` | yes | The object or the cast member the arrow starts at |
| `to` | yes | The object or the cast member it points at |
| `label` | no | A short name that stands beside the middle of the line, about 10 pixels clear of the outline of the line and of its head, so the arrow stays whole even when the label is as wide as a short arrow |
| `tone` | no | The color of the arrow and its label, a color name of the theme, `sub` when left out |
| `dash` | no | `true` draws the arrow in a lighter color, for a side path such as a rule that is read |
| `hidden` | no | `true` keeps the arrow off until `show` names it |
| `overlap` | no | `true` tells `play.py` that this arrow may run across things and its label may touch an arrow, so neither is counted; leave it out, since such an overlap is wrong in almost every case |

An arrow grows in as its scene starts and goes off with its scene.
A label keeps its size while the things scale, so the gaps between the columns, and between the cast and the things, widen to hold the widest label of the scene, and the things shrink to make that room.
Keep two arrows or fewer in a scene, so the labels do not crowd the things.

## Boards

A script for `themes/whiteboard` draws on sheets when its scenes name `board`. Every scene of the script then names one. [The whiteboard rules](whiteboard.md#boards) say how to choose the sheets.

| Field of the script | Needed | What it holds |
|---|---|---|
| `sheets` | when a scene names a large sheet | Each large sheet by name, with its `arrangement`: `flow` for two to four parts in a row, `branch` for one part that leads to two, `compare` for two parts side by side, or `rows` for two parts one above the other |
| `icons` | no | Line icons of this script by name, each a list of SVG path strings drawn in a 100 x 100 box, in drawing order |
| `avoidWords` | no | Words that `whiteboard.py` reports when they are on a board |

| Field of a scene | Needed | What it holds |
|---|---|---|
| `board` | yes | `"small"`; `{"sheet": "ledger", "area": "record"}` for one part of a large sheet; or `{"sheet": "ledger", "view": "whole"}` for the last scene of that sheet, which has `lines` and no picture |
| `picture` | yes, except in a whole view | One picture of the table below |
| `data` | yes, except in a whole view | The fields of that picture |
| `link` | no | On a large sheet, the arrow to this scene from an earlier part: `from` is `area.thing`, `to` is the `id` of a thing of this scene, and `text` is a label of a few words |
| `lines` | yes | The captions under the board |

| `picture` | Fields of `data` |
|---|---|
| `chapterDoor` | `title` and `question`; only on a small sheet |
| `steps` | `things`, two to six joined by arrows in order |
| `split` | `from`, one thing; `to`, two or three things it divides into; and `into`, one thing they end in, if any |
| `compare` | `left` and `right`, each with a `title` and one or two `things` |
| `grid` | `things`, two to eight without an order |
| `formula` | `formula`, and up to four `terms` it is made of; the next scene must be a `reason` |
| `reason` | `example`, one thing; `without` and `with`, each with the `title` of a way of calculating and the result as `text` |

Every picture except `chapterDoor` also takes a `heading`. A thing holds its `text`, and may hold an `icon`, a `note` of a smaller line, a `color` (`ink`, `sub`, `teal`, `gold`, or `vermilion`), and an `id` that a link names. The engine's icons are the names in [`engine/icons.js`](../engine/icons.js).

`build.py` refuses `x`, `y`, `width`, `height`, and every other size or place in these fields.

## Beats

Every beat has `do`, the action, and may have these fields:

| Field | What it holds |
|---|---|
| `do` | The action, one of the table below |
| `wait` | The milliseconds after the beat before, which takes its natural time when left out |
| `hold` | How long this beat holds the screen, instead of its natural time |
| `fx` | An effect fired as the beat plays, below |
| `fxAt` | The object or part the effect fires at, instead of the target |

A beat fires its effect only when it plays.
A jump to a step, and a reader who asks for reduced motion, set the end state of each beat and fire no effect.

| Action | Fields | What it does |
|---|---|---|
| `say` | `who`, `text`, `face`, `act`, `emote` | The cast member says one short sentence in a speech bubble, with a face, a move, and a mark over the head |
| `caption` | `text` | Shows one line in the caption band of a pen theme; use `lines` for a whiteboard scene unless beat timing is needed |
| `face` | `who`, `face` | Changes the face, one of the faces of the character |
| `act` | `who`, `act` | Moves the figure: `hop`, `shake`, `write`, or `still` |
| `emote` | `who`, `emote` | Shows `!`, `?`, or `♪` over the head, or takes it off with `null`; a new scene takes it off |
| `enter` | `who`, `side` | Brings one cast member or a list of them on screen |
| `exit` | `who` | Takes one cast member or a list of them off screen |
| `show` | `target`, `column` | Shows a hidden part or arrow, or adds an object to the scene, in the column `column` or a new one |
| `hide` | `target` | Hides a part or an arrow, or takes an object out of the scene |
| `press` | `target`, `text`, `tone`, `done` | Presses a button, and may change its words and color; `done` `true` lands the check of a Sakuga button instead of pressing it |
| `set` | `target`, `state`, `items` | Gives a part a state such as `ok`, `ng`, `done`, or `need`; for slots, `items` names the slot numbers |
| `mark` | `target`, `on` | Highlights a part, or takes the highlight off with `on` `false` |
| `text` | `target`, `text`, `sub`, `tone` | Rewrites the words of a part, a node's name, or a mark |
| `swap` | `target`, `state` | Turns a thing to another state picture, or back with `base` |
| `clear` | `target` | Puts one part or a list of them back as they started |
| `shake` | `target` | Shakes an object or a part |
| `fly` | `text`, `image`, `width`, `from`, `to`, `at`, `tilt`, `lift`, `land` | Flies a picture, or a slip with words, from one object or cast member to another, and fires `land` where it lands. `at` is `[x, y]`, two numbers from 0 to 1: `x` is the part of the target picture's width and `y` is the part of its height, measured from its top left, where the flying picture's center lands; without `at`, it lands at the center of the target. `tilt` is the turn of the picture when it lands, from -45 to 45 degrees and 8 when left out; `tilt: 0` lands it upright, such as when it must match a picture it is swapped for. `lift: false` starts the picture at its landing angle and size, so it moves without shrinking or turning; when `lift` is left out or `true`, it starts turned -10 degrees and scaled to 0.8 |
| `stamp` | `target`, `text`, `image`, `tone` | Stamps words on an object, pressed by the picture `image`, `stamp` when the theme has one; on a card it sits on the top right corner. `tone` `ok` stamps in the color of a passed check |
| `focus` | `target`, `mark`, `rect`, `pad` | Moves and zooms a screen so a mark or a rect fills the window; without either it shows the top again |
| `tap` | `target` | Moves the pointer to a mark of a screen and clicks it |
| `fx` | `target` | Fires only its effect at the target |
| `fill` | `target`, `from`, `to`, `step`, `counter` | Fills slots one by one up to `to`, every `step` milliseconds, and moves the counter named by `counter` |
| `count` | `target`, `from`, `to`, `step`, `state`, `fxEvery` | Counts a counter up to `to`, gives it `state` at the end, and fires the effect every `fxEvery` numbers |
| `type` | `target`, `text`, `step` | Types the words into a field or a mark one character at a time |

## `fx`

`fx` is a word alone, such as `"don"`, or an object:

| Field | What it holds |
|---|---|
| `word` | A sound-effect word: `don`, `pon`, `kachi`, `shu`, `zuza`, or `gogo` |
| `size` | The size of the word, 88 when left out |
| `dx` | How far right of the center the word's first spot sits |
| `dy` | How far below the center the word's first spot sits, -46 when left out; give a negative number to put it over the thing |
| `rot` | The tilt of the word in radians, -0.12 when left out |
| `burst` | A burst with shards, `true` or its radius |
| `kira` | `true` adds a sparkle |
| `kdx` | How far right of the center the sparkle sits, 40 when left out |
| `puff` | `true` adds puffs of dust at both feet of the thing |
| `slash` | `true` adds a slash across the thing |
| `ring` | `true` surrounds the picture of the thing with a ring that starts 8 pixels outside it on every side, then grows outward by 12 pixels on every side as it fades. The ring follows the shape of the picture: a circle around a round picture, and a rounded rectangle that holds the corners of any other picture |

`dx` and `dy` give the word's first spot. If the word would cover a picture, text, a name tag, an edge line, or the cast there, it moves to the nearest free spot within two word widths and inside the stage. When no spot that near is free, it stays at its first spot.

## `figures`

A figure sits under the video and answers one question with one sentence, drawn from the same objects as the video.

| Field | Needed | What it holds |
|---|---|---|
| `kind` | yes | `still`, `flow`, `compare`, or `table` |
| `question` | yes | The question the figure answers |
| `answer` | yes | One sentence that answers it |

| Kind | Fields | What it draws |
|---|---|---|
| `still` | `scene`, `labels` | The frame at the end of the scene numbered `scene` (from 0), with numbered marks on the things `labels` names, and their labels in a list |
| `flow` | `steps` | Two to six pictures in a row with arrows, each a step with `target`, `state`, and `text` |
| `compare` | `sides` | Two sides, each with `title`, a picture from `target` and `state`, and `points` as a short list |
| `table` | `columns`, `rows` | A table of one to five columns and one to twelve rows |

`target` in a step or a side names an object or a part with a picture, and `state` one of its states.
