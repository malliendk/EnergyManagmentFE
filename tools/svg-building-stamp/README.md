# svg-building-stamp

Tools for turning the staged isometric "scene" SVGs in `src/assets/photos` into
bare, **map-ready building stamps** — just the building, cropped tight, scaling
to whatever tile size the map gives it.

The source art comes in two shapes:

| Shape | How to clean |
| --- | --- |
| Embeds a `<script>//<![CDATA[ … ]]></script>` that draws the scene procedurally | The `engine.js` / manifest pipeline (runs the script in a fake DOM and keeps the building subtree). |
| Already-static SVG, no script | **`static-clean.js`** in this folder. |

## What the cleaner strips

1. **Environment** — ground plane, farm fields, water, paths, trees, bushes,
   cast shadows and ground grid lines — identified by the shared art palette
   (see `ENV_FILLS` / `ENV_STROKES` / `SHADOW_FILLS` in `static-clean.js`).
   Only the building itself survives.
2. **Fixed root `width`/`height`** — removed so the stamp scales via `viewBox`.
3. **`<title>` / `<desc>`** — removed (they'd render as hover tooltips / a11y noise).

It then wraps the survivors in `<g id="building">` and crops the `viewBox` tight
to the building's bounding box (6px padding).

> Note: features that are genuinely *part* of a building are kept — e.g. the
> high-voltage substation keeps its perimeter fence, pylon and transmission
> lines. Because the viewBox is cropped to include them, they scale with the
> building and stay within the tile.

## Usage

```bash
# inspect an asset first — see every element's fill/stroke
node static-dump.js ../../src/assets/photos/kolencentrale_iso.svg

# preview counts without writing
node static-clean.js --check ../../src/assets/photos/kolencentrale_iso.svg

# write a cleaned copy elsewhere (or to stdout if no output path)
node static-clean.js in.svg out.svg

# clean in place (creates a .bak next to each file)
node static-clean.js --in-place ../../src/assets/photos/*.svg
```

## Adding a new asset

1. Run `static-dump.js` on it and read the element list.
2. Confirm which colours are ground/decor vs building. If it introduces a **new**
   environment colour not already covered, add it to the relevant palette in
   `static-clean.js` (fills for filled shapes, strokes for `fill="none"` lines,
   `SHADOW_FILLS` for translucent shadows).
3. Re-run and eyeball the result (macOS: `qlmanage -t -s 300 -o . out.svg`).

The palettes are intentionally explicit rather than heuristic, so cleaning is
deterministic and reviewable — no building surface shares a colour with the
environment set.
