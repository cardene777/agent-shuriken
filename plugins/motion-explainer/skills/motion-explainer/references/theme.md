# Theme format

A theme is a folder that holds `theme.json` and the pictures it names, as paths from the folder.
It sets the look of every video built with it: the colors, the font, the characters with their faces, and the pictures of things the video shows.
The skill ships `themes/whiteboard`, the default hand-drawn board, and `themes/pixel`, with seven pixel-art characters; another plugin passes its own folder to `build.py`.
`scripts/schema.py` lists every field below and refuses a field it does not list.

## `theme.json`

| Field | Needed | What it holds |
|---|---|---|
| `name` | no | The name of the theme |
| `font` | yes | The CSS font list of the video, such as `"\"Hiragino Sans\", system-ui, sans-serif"` |
| `colors` | yes | The colors of the video, below |
| `fx` | no | The colors of the effects, below |
| `floorY` | yes | The line the cast stands on, in pixels of the 896 x 504 frame, from 1 to 504 |
| `mark` | no | The name of an image shown before the title, such as a logo |
| `characterScale` | no | How many frame pixels one pixel of a face picture takes, 1 when left out. Every character keeps this one scale, so the cast stands at one size |
| `pixelated` | no | `true` keeps the sharp pixels of pixel art: the faces are not smoothed, and they are stored without loss |
| `pen` | no | `true` uses the whiteboard pen engine: every mark is drawn one stroke at a time, the active marker follows its tip, and large scene changes use the eraser |
| `characters` | yes | The characters, by id, below |
| `images` | no | The pictures of things, by name, below |

## `colors`

Every color is a CSS color. The engine names each one as a CSS variable of the same name.

| Field | What it colors |
|---|---|
| `ink` | Text and outlines |
| `sub` | Quieter text, such as a placeholder or a caption |
| `line` | Thin lines and empty boxes |
| `paper` | Cards and the inside of screens |
| `bg` | The background of the frame |
| `panel` | The bar of a browser frame and the tray of slots |
| `slotLine` | The dashed outline of an empty slot or an empty picture |
| `primary` | The main color: step numbers, buttons, and chart lines when `edge` is left out |
| `primary2` | The shadow of `primary` |
| `primarySoft` | A pale `primary` for tags and pills |
| `accent` | The color of change: marks on a screen, stamps, the default button |
| `accent2` | The shadow of `accent` |
| `accentSoft` | A pale `accent` for a check that failed |
| `yellow` | Highlights, such as a node or a label being pointed at |
| `yellowSoft` | A pale highlight behind marked text |
| `ok` | A check that passed |
| `okSoft` | A pale `ok` behind a passed check |
| `edge` | The lines of a chart |

The Sakuga VFX controls of a script take their colors from these fields through their `--sk-*` variables.
Their text takes `ink`, their face `paper`, the button and the bar `primary`, the effects `accent`, their shadow `primarySoft`, a tick `ok`, quieter text `sub`, and the empty track `line`.

## `fx`

| Field | What it colors |
|---|---|
| `fill` | The inside of bursts and puffs |
| `shade` | The shade of bursts and puffs |
| `line` | The outline of bursts and shards |
| `ink` | The dark parts of an effect |
| `accent` | The bright parts of an effect |
| `sfx` | Two colors of a sound-effect word: its fill and its edge |

## `characters`

A character is one figure with several faces; the script casts it under an id of its own. A pen theme may cast transparent marker-drawn figures in the same way as a picture theme.
Every face of one character is cut by the box that holds all of them, so the faces swap without a jump.
A page holds only the characters its script casts, each with the faces the script names and its default face, so a theme can hold many characters without making every page heavy.
Draw every face turned to the right: the engine mirrors a character standing on the right so that it faces the middle, and keeps its name tag and bubble as they read.
Leave the rim out of the pictures: the engine draws a 3-pixel rim around each character, white on a light `bg` and a gray a little lighter than a dark `bg`.
Draw the faces of every character to one height, so the cast stands with their tops at one line; `themes/pixel` draws each face 648 pixels tall with `characterScale` 0.216, so every character shows about 140 pixels tall and leaves room for the things.

| Field | Needed | What it holds |
|---|---|---|
| `faces` | yes | Each face by name, as the path of a PNG, WebP, or JPEG with a transparent background |
| `default` | no | The face shown before any line, the first face when left out |
| `head` | no | Where the bubble sits, as a part of the character's height above its feet, 1 when left out |
| `scale` | no | A scale of this character alone, on top of `characterScale` |

The faces are the poses of the character too: the seven characters of `themes/pixel` have `wait`, `explain`, `surprised`, `cheer`, `think` (a hand on the chin), `trouble` (a sweat drop), `agree` (a thumbs-up and a nod), and `present` (an open palm held out).
The `themes/whiteboard` characters are `robot-a`, `robot-b`, and `robot-c`. The first two have `idle`, `thinking`, `troubled`, `happy`, and `talk`; `robot-c` has `idle`. Whiteboard robots stand 22 to 28% of the board height and hop once when they enter.

## `images`

| Field | Needed | What it holds |
|---|---|---|
| `file` | yes | The path of a PNG, WebP, JPEG, or SVG file |
| `px` | no | The longest side the picture is shrunk to, 200 when left out. Give about 3 times the size it shows at, so the 1920x1080 MP4 of `record.py` stays sharp |
| `crop` | no | `false` keeps the whole canvas; the picture is cut to what is visible when left out |
| `group` | no | A name shared by the layers of one thing, such as the back and the front of a folder; they are cut by one box so they stay in register |
| `jpeg` | no | `true` stores a large opaque picture, such as a background, as JPEG |

An image named `background` fills the frame behind everything, and images named `ok` and `ng` are the marks of passed and failed checks.
An SVG file is inlined as it is, and the build refuses one that runs a script, has an event handler, holds a `foreignObject`, or loads anything from outside.

### Anchors

A picture can name points on it in a JSON file next to it with the same name, such as `rail.json` next to `rail.png`.

| Field | What it holds |
|---|---|
| `anchors` | Each point by name, as `[x, y]` in pixels of the picture file |

A holder hangs its items from, or stands them on, the line of the anchor its `anchor` names, such as `hang` on a rail or `rim` on a folder.
The build turns the pixels into parts of the picture after it is cut.
