# Whiteboard patterns

The `whiteboard` theme draws the explanation as marker ink on one framed board. Read this page before writing a whiteboard script, and choose each scene's `pattern` from the question that scene answers. A chapter may repeat one pattern for any number of scenes. Pattern count is not a quality rule.

## Board rules

Decide a scene before generating it. First write the one question, the things that answer it, and the one real sample line a document will show. Next choose parts and relative relations such as left of, above, joined to, and enclosed by. Only then give the set to the scene layout step; never hand-place a repair after generation.

- The box part is the only way to draw a card, slip, bar label, event box, or document. It measures its icon and text, keeps at least 10 px between an icon and its label, keeps at least 12 px of padding on every side, and returns its real outline. A caller never supplies its width or height.
- The scene layout step is the only way to place a pattern. A pattern supplies parts with relative positions and relations, never pixels. It keeps unrelated parts 60 px apart and enclosures 16 px from their contents, uses about 80% of the free board, centers the result, and uses two rows rather than text below 22 px. A scene has at most three top-level groups; split a larger scene before generating it. The step refuses the scene by name when the group limit or either arrangement fails.
- The connector is the only way to draw a line or arrow between parts. It meets the real edge of a circle, diamond, or rounded box, stops an arrowhead 10 to 16 px before its target, and routes around every unrelated part.
- A group mark is the only way to draw a ring or winner mark. It follows the group's returned outline with 16 px clearance, so it cannot cross a title.
- A person is drawn only when the scene's content needs one. The person part uses the board's pen weight for a head circle and a shoulder arc, then writes the person's name under it. It is never a picture or a standing cast member.
- The document form of the box part shows its title and either one content line or sample rows separated by ruled lines.

- Lay out the whole scene before drawing. Keep its visual center near the board center, preserve every object's aspect ratio, and leave at least 60 px between separate objects.
- Draw every line, frame, icon, and word one stroke at a time. Reveal the parts in the order the caption talks about them, one part at a time, so the board never shows the whole scene in its first second. The marker tip sits at the end of the active stroke. Use a pen icon for an object, never words written over an icon.
- Use no floating motion without meaning. A large scene change wipes the full board with the eraser; a continuing scene may keep and add to its drawing.
- Write for a reader new to the subject. Do not use an obscure term where plain words say the same thing.
- Keep a caption on screen for at least 5 s. Finish drawing at least 2.5 s before its caption ends, leaving that time for reading.
- Leave 16 px between a bracket or enclosing mark and its contents.
- The whiteboard has no cast. Its lines remain captions under the board. When a person matters to the explanation, draw that person as board content with the person part.
- Show material as material, not only as diamonds and part boxes. Use `thread` for messages, `paper` for a filled sheet, and `access` for who can and cannot open one document.
- A connector starts and ends on the real outline of the shapes it joins: the radius of a circle, the four sides of a diamond, or the rounded outline of a box. It never runs within 6 px along an outline for more than 40 px and never crosses a shape it does not join. It never loops, folds back, or crosses another connector.

## Choosing a pattern

| `pattern` | The question it answers | Shape rule |
|---|---|---|
| `chapterDoor` | What question does this chapter answer? | Put the chapter title and one question at the center, with a hand-drawn underline. |
| `roadmap` | Where are we in a fixed procedure? | Use only when the scene has `"procedure": true`; show at least three ordered stages and ring the current one. |
| `network` | What connects to what, or which route do we follow? | Draw five to seven round nodes, all links, and retrace the route that matters in color. |
| `zoom` | Which part of the whole are we discussing? | Ring one part of the overview with 16 px clearance, lead to a large detail frame with two spreading lines, and keep its label 16 px clear. |
| `comparison` | How do two designs differ? | Divide the board at its center, align the same questions by row, and mark the winning side. |
| `beforeAfter` | What changes? | Put the same subject before on the left and after on the right, with only the changed part in another ink. |
| `layers` | What sits on top of what? | Stack boxes from the bottom up with touching edges and draw the lower layer first. |
| `exploded` | What parts make one whole? | Put the whole at the center. Each leader starts and ends on the real edges of the shapes it joins. |
| `table` | How do several things compare on the same fields? | Use a heavier header rule and draw rows from top to bottom. |
| `bars` | Which measured value is larger? | Draw axes, make every bar proportional to its value, and put the value outside the bar end. |
| `scatter` | Which things are near or similar? | Draw both axes, at least five points, and one or more clusters whose labels stay 16 px outside their rings. |
| `branch` | Which of two routes follows a condition? | Start with a diamond question and use two orthogonal routes. |
| `cycle` | What work repeats? | Place the stages evenly around one ring, join each with a short line, and show at least one fixed arrowhead. |
| `timeline` | When did each event happen? | Put at least three dated ticks on one line and alternate event cards above and below it. |
| `dialogue` | Who asks and who answers? | Draw the two speakers as named person figures, one at each side. Keep each bubble beside its speaker, and end its tail of 40 px or less pointing at that person. |
| `balance` | Which side weighs more? | Use two ropes per pan, keep cards 16 px clear of the scale, and hang the heavier pan lower. |
| `decisionMatrix` | Which option passes the rules? | Put rules in columns, options in rows, checks and crosses in the cells, and the final decision in the last column. |
| `thread` | What did people say, and in what order? | Draw each message from top to bottom with a square speaker mark, the person's name and date, and the sample message text. |
| `paper` | What does the document actually contain? | Draw one folded-corner sheet with a title and sample rows separated by ruled lines. |
| `access` | Who can open the document? | Draw named person figures, an opened sheet for each person who can open it, and a closed sheet with a lock for each person who cannot. |

## Script fields

A whiteboard scene names a `pattern`, a `data` object for that pattern, and one or more `lines`. Each line becomes the caption band under the board for at least 5 s. `procedure` is `true` only for a chapter whose fixed steps must be followed in order. `data.document` holds `title` and `content`; the sheet shows both, and `content` is one short sample line from the material.

```json
{
  "chapter": "Choose a route",
  "pattern": "branch",
  "data": {
    "question": "Is it reserved?",
    "yes": {"text": "Give it to the reader", "icon": "person"},
    "no": {"text": "Return it to the shelf", "icon": "shelf"}
  },
  "lines": ["The reservation decides which of two routes the book follows."]
}
```

## Final confirmation

After the content, parts, relations, and layout are final, run `whiteboard.py` and then `play.py` as confirmation only:

```bash
python3 scripts/whiteboard.py page.html
python3 scripts/play.py page.html frames
```

The checks open the built page in the Chromium-based browser that `browser.py` finds. They confirm the laid-out SVG marks, paths, timing, and erase. They do not decide placement. A finding goes back to the content decision, a relation, or the shared part that admitted it, never to a coordinate adjustment for one scene. They connect to nothing and remove their throwaway browser profile.
