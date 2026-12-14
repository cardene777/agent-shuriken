# Changelog

Releases of the motion-explainer plugin, newest first.
Versions follow semantic versioning: a major release changes how the plugin is called or what it stores, a minor release adds behavior, and a patch release fixes behavior.

## [Unreleased]

- `scene_list.py` exports a chapter-by-chapter offline list with one still per spoken line and its caption below, in light or dark
- The hand-drawn whiteboard is now the default theme, with gradual one-part-at-a-time pen drawing, a marker tip, full-board erasing, pen-drawn people only where content needs them, sample threads, filled papers, document access, real-shape connector routing and checks, question-led scene patterns, caption timing, a browser frame check, and a 17-scene library-lending example; the pixel theme and its seven characters remain available when named
- Whiteboard scenes now allow at most three top-level groups, reject cast, and can name source files that `build.py` checks for every example date, amount, counted value, and marked person's name
- `record.py --scene` and `capture.py scene` reuse a standard-library scene range calculation to export only one scene at a chosen scale, including its last drawn frame, so the whole video is exported only once at the end
- A whiteboard script can draw on boards: small sheets that one eraser wipes row by row, and large sheets on which the camera moves between two to four parts, draws the links between them, shows the whole, and turns the page. `build.py` works out every step from the `board` of each scene and refuses coordinates
- Seven board pictures (`chapterDoor`, `steps`, `split`, `compare`, `grid`, `formula`, and `reason`), more than 30 line icons named by what they do, and icons of the script's own. A `formula` must be followed by a `reason` scene
- `whiteboard.py` checks pages drawn on boards for overlaps, gaps, arrows, text size after the camera, cut words, headings, and the order of erase, camera, and page turn, and `capture.py views` saves a still of every held view
- `chapterDoor` draws its title in teal with a wavy gold underline and its question in gold
- `examples/library-boards/` holds five library-lending scripts, one of which breaks the layout rules on purpose

## [2.5.0] - 2026-12-11

- A scene can name a standing holder as its `floor`, so a prop alone beside it stands on the same line

## [2.4.3] - 2026-12-02

- The ring now follows the shape of the picture: a round picture keeps a circle, and any other picture gets a rounded rectangle that holds its corners
- The ring now grows by 12 pixels on every side as it fades, for a small picture and a large one alike
- A chart that grows or shrinks by a row now moves its nodes on screen once, straight to their new place, instead of jumping with the chart and sliding back

## [2.4.2] - 2026-12-02

- A clamped row now puts the child nearest its parent under it, so the tree line between them stays straight
- An effect word now moves clear of a name tag as well as its letters

## [2.4.1] - 2026-12-02

- The `ring` effect now surrounds the picture of its thing instead of crossing its middle

## [2.4.0] - 2026-12-02

- A `fly` beat can set `lift: false` to start at its landing size and angle, so the picture moves without shrinking or turning

## [2.3.0] - 2026-12-02

- Effect words avoid what is drawn by moving to the nearest free spot near their first spot, while other effects stay where the script puts them

## [2.2.0] - 2026-12-02

- A `fly` beat can set `tilt` from -45 to 45 degrees for the turn of its picture when it lands; without `tilt`, the picture still lands turned 8 degrees, and `tilt: 0` lands it upright

## [2.1.1] - 2026-12-02

- A flying picture keeps its center at the start and landing while its data URI decodes

## [2.1.0] - 2026-12-02

- A `fly` beat can land its picture and effect at an `[x, y]` point measured across the target's picture; without `at`, it still lands at the target's center

## [2.0.5] - 2026-12-01

- The verdict stamp on a card now shows whole past the card's corner instead of being cut along the card's top and right edges

## [2.0.4] - 2026-12-01

- `SKILL.md` now tells the agent to show code, files, configurations, and commands as a picture with a short name instead of their lines, and to write every line for a reader who does not know the field, saying what a term means in everyday words where it first appears

## [2.0.3] - 2026-12-01

- The play button now stays in step with the clock when the page clicks its own Sakuga checkbox or chapter tab
- A video now starts the first time at least half of its player comes into view, so a video in a hidden frame waits at its start until the frame shows
- The play button now shows a play, pause, or replay icon, with the matching word as its accessible name

## [2.0.2] - 2026-12-01

- Each face is now kept at the width the 1920x1080 MP4 shows it, as a WebP at quality 80, in place of 3 times its width at quality 90, so the faces of a page take about half the bytes and look the same at the size they show at: 281134 to 130932 bytes for `examples/redelivery`

## [2.0.1] - 2026-12-01

- The time under the video reads `0:00` right after the video starts from its start. Before, it read `-1:-1`, since a browser can stamp the first frame of a play before the moment the play began, which put the clock a little below 0

## [2.0.0] - 2026-12-01

- The row under the video holds the play button, a time bar with a mark at the start of each step, the elapsed and total time, and a speed menu from 0.5 to 2 times, in place of the bar of steps inside the video. A click or a drag on the time bar moves the video to that point, the chosen speed moves the clock, the timers, and every running animation alike, and after a click on the player, Space plays and pauses and the left and right arrows move 5 seconds. The recorded MP4 still shows only the video
- `examples/rank-fusion` is a third example script in English, on how a search mixes two rankings into one list. Its chapters are questions, its first chapter goes from one running example through how it works and the name after its meaning to the source and how a product uses it, and every number made up for the example sits in a card that says so
- `themes/pixel` now casts seven characters drawn with an image model, `guide`, `glasses`, `engineer`, `fox`, `owl`, `robot`, and `adventurer`, each with the eight faces wait, explain, surprised, cheer, think, trouble, agree, and present. The `android` and `drone` of the earlier theme are gone, so a script that casts them names another character. Every character shows about 140 pixels tall, with `characterScale` 0.216, in a cast column and a bubble 150 pixels wide, so the busts and the full-body `adventurer` stand with their tops at one line and leave room for the things
- A character standing on the right is mirrored to face the middle, while its name tag and bubble read as they are
- The engine draws a 3-pixel rim around each character: white on a light background, and a gray a little lighter than a dark one
- `SKILL.md` casts `guide` as the narrator when the user and the calling skill name none, and says when to give each of the eight faces
- A scene can declare `links`, arrows between its things and its cast, each with a short label that stands beside the middle of its line. An arrow goes off with its scene, and `build.py` refuses a link to something the script does not hold
- The things of a scene sit at the middle of the frame and move off it only as far as the cast needs
- The parts `button`, `checks`, and `counter` take `look: "sakuga"`, and a script takes `chapters: "tabs"`. They use the button, checkbox, progress, and tabs controls of Sakuga VFX, bundled unmodified from commit 58e1fae with the sha256 of each file in `pin.json`. A page holds only the controls its script uses, and a jump in the player puts them back as they started
- `press` takes `done`, which lands the check of a Sakuga button, and `stamp` takes `tone`. A stamp on a card sits on its top right corner, and a failed row of Sakuga checks shows a cross
- A new speaker's bubble appears over them at once instead of sliding across the frame, and a thing that leaves fades out before the next one fades in. A thing that arrives while a thing that stays slides to a new place fades in after the slide ends. A progress bar stops drawing when its card leaves, and a number and the unit after it stay on one line
- `play.py <page.html> [<frames-folder>]` plays a page on the clock of `record.py`, as the MP4 does. It prints, with the scene and the seconds, each overlap among the arrow labels, the things, the cast, the bubble, and the tabs. It also prints each box outside the frame and each label left on screen after its arrow
- The pictures of the `flow` and `compare` figures fit whole inside their boxes and keep their shape. Before, a picture kept its own height and the box cut it, so a reader saw only the top of a truck or a house
- A page in Japanese breaks all its text between phrases with `word-break: auto-phrase`, so the bubble, the lead, the cards, and the figures keep each word on one line. A phrase longer than its box still wraps, and a page in English keeps its breaks between words
- The badge of a paused video sits small at the bottom right of the frame. Before, it sat larger at the bottom right of the frame and covered the picture of a cast member standing at the right edge
- The picture and the plain button of a card sit in its middle, as the Sakuga button already did, while the title, the text, and the checks keep their left edge. Before, a picture narrower than its card sat at the left and left an empty strip on its right
- An arrow is a thick line and a notched head with an ink outline and a shadow, as the Sakuga controls have, and white dots flow along it toward the head. Its line ends inside the head, where before the round end of a thin line poked out past the tip, and an arrow with `dash` draws the same shape in a lighter color
- A script takes `chapters: "bar"`, which shows nothing at the top of the frame and leaves the chapters to the marks of the time bar. `build.py` refuses another value of `chapters`, and with `tabs` the chosen tab keeps its words in line with the other tabs
- A row of Sakuga checks that a beat marks holds the box of its checkbox and the shadow of the box inside its color
- A card picture without `height` is as tall as the shape of its picture at its width, and every card picture shows whole inside its box. Before, the box was 80 pixels tall, and a picture taller than wide spilled out of it over the part below
- The gaps between the columns of a scene, and between the cast and the things, widen to hold the widest arrow label of the scene. Before, a gap was 80 pixels at the scale of the scene, and a wider label covered the things beside it. In a scene that shakes a thing, a gap also holds 16 pixels on each side of the label, the reach of the shake, so the shaking thing does not touch the label
- The white dots of an arrow flow on into its head up to 5 pixels short of its tip, drawn over the head, and a label stands 18 pixels from the middle of its line, about 10 pixels clear of the outline. A label that reaches over the head, as on a short arrow, stands 28 pixels out, so it stays about 10 pixels clear of the wings of the head too. Before, the dots stopped 12 pixels back from the tip and the border of a label touched the outline
- `play.py` also prints each label within 7 pixels of an arrow and each arrow that runs across a thing, a cast member, the bubble, or the tabs it does not join. A link with `overlap: true` is left out of these counts, with its label, for an overlap the script means

## [1.0.0] - 2026-11-28

- A video is now built from a theme folder and a script by `build.py <theme-folder> <script.json> <page.html>`, which replaces `motion_explainer.py check` and `render` and the spec format. The theme holds the colors, the font, the characters with their faces, and its pictures with their anchors; the script holds the cast, the things on screen, the scenes of beats, and the figures. `references/theme.md` and `references/script.md` describe every field
- The skill ships `themes/pixel`, the four pixel-art bodies (robot, android, guide, and drone) with the faces wait, explain, surprised, and cheer, and `build.py` takes the theme folder of another plugin
- The things on screen can be a picture with states, things in rows joined by lines that stay in place while nodes pop in, things hung on a rail or standing in a tray on the line of an anchor, a captured page that zooms to one rect, and a small screen made of buttons, checks, slots, counters, and fields. The engine places the cast at the edges and the things between them so nothing overlaps
- Each beat says what happens: a line in a speech bubble, a face, a move, a thing that turns to another state, a picture that flies, a stamp, a pointer that taps, and slots that fill. A beat can fire an effect from the core of Sakuga VFX by finktheartist, bundled unmodified under the MIT license; a jump and reduced motion fire none
- Scenes with the same chapter make one step, and the bar under the video has one segment per step that plays the step from its start. The play button pauses and plays again from the same moment, and at a phone width the current line shows under the video
- `build.py` refuses an unknown field, character, face, thing, or state, and a picture that loads from outside or runs a script, naming the field. It runs through `uv run --with Pillow==13.0.0`, and without `uv` it says how to install it
- `record.py <page.html> <video.mp4>` writes the page as a 1920x1080 MP4 at 30 frames per second, frame by frame on a virtual clock, showing the stage without the bar of steps and the pause badge. It drives the browser over the DevTools protocol with the Python standard library and encodes with the ffmpeg on `PATH`; without ffmpeg, it writes nothing and says how to install it
- `build.py` keeps each face of a character at 3 times the width it shows at, and a picture of a script at up to 4800 pixels, so the MP4 stays sharp; a theme picture should be drawn at about 3 times the size it shows at
- `build.py` encodes WebP pictures at method 4, the default of Pillow, instead of the slowest method 6, so a theme drawn at 3 times builds in seconds of CPU instead of minutes; the pictures grow by about 3 percent
- `capture.py scenes` saves the middle and the end of every scene, and `capture.py sheet` saves one picture with a frame every few hundred milliseconds; both print every error the page threw

## [0.1.0] - 2026-11-27

- The `motion-explainer` skill picks one running example that passes the whole mechanism, splits it into scenes that change one thing each, writes an art direction for the subject, and draws the narrator and every part as SVG in that direction, with every state of a drawing in one file
- `motion_explainer.py check` refuses a scene that names an unknown part or state, a scene without a line, a scene that changes nothing, a part placed past the edge of the stage, text wider than its limit, and art that would load from outside, run a script, restyle the page, or show a state its part does not declare, naming the field of each problem
- `motion_explainer.py render` writes one HTML page that loads nothing from the network: a player that plays the scenes once with play, pause, replay, and a chapter per scene that opens the scene at its end, marks only the parts that changed at the moment they change, and shows the narrator in the state of each scene with its line. A reader who asks for reduced motion sees each scene at its end without movement
- Figures under the player answer one question each, drawn from the same art: the stage at the end of a scene with numbered labels, the order of states joined by arrows, two cases side by side, and a table
- The page works at a phone width without sideways scroll, reads in light and dark, and names its colors and fonts after the keys of the shared theme file

[Unreleased]: https://github.com/cardene777/agent-shuriken/compare/motion-explainer--v2.4.2...HEAD
[2.4.2]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.4.2
[2.4.1]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.4.1
[2.4.0]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.4.0
[2.3.0]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.3.0
[2.2.0]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.2.0
[2.1.1]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.1.1
[2.1.0]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.1.0
[2.0.5]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.0.5
[2.0.4]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.0.4
[2.0.3]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.0.3
[2.0.2]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.0.2
[2.0.1]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.0.1
[2.0.0]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v2.0.0
[1.0.0]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v1.0.0
[0.1.0]: https://github.com/cardene777/agent-shuriken/releases/tag/motion-explainer--v0.1.0
