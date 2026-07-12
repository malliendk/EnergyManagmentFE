# Isometric city-builder style spec

Paste this whole document at the start of a new chat, then ask for a building.
Prompt template: "Using the style spec below, build a static isometric SVG model
of [building type] with [key distinguishing features]. Model only — no map, no
drag interaction, no explanation inside the SVG."

## 1. Projection (2:1 dimetric, fixed camera)

All geometry lives on a grid with coordinates (u, v) and height z (in px).
Screen position of a grid point:

```
x = OX + (u - v) * HW
y = OY + (u + v) * HH - z
```

- Map scale: HW = 28, HH = 14 (one tile = 56 x 28 px). Use when placing
  buildings together on one map.
- Showcase scale: HW = 40 to 44, HH = HW / 2. Use for single-model renders
  with more detail.
- HH is always exactly half of HW. Never rotate text or shapes.

Two faces of every box are visible:
- LEFT face: the wall at v = depth, facing lower-left. Parameterize points as
  F(u, z) = point(u, depth, z). This is the "front" with most detail.
- RIGHT face: the wall at u = width, facing lower-right. Parameterize as
  G(v, z) = point(width, v, z). Fewer details, darker shade.

## 2. Construction recipe (draw order matters)

1. Optional grass pad: diamond polygon ~0.5 units larger than footprint,
   fill #90BC5F, stroke #7FA84E at 0.5px.
2. Ground props behind the building (paths, hedges on far edges).
3. Shadow: footprint quad expanded ~0.12 units, fill rgba(35,48,22,0.2).
4. LEFT wall base rectangle, then all left-face details (doors, windows,
   slabs, ivy) drawn on top of it.
5. RIGHT wall base rectangle, then right-face details.
6. Fascia/eave trim band at the top of both walls.
7. Roof (flat quad, or pitched slope + gable triangle).
8. Rooftop elements: chimneys, penthouse, roof trim.
9. Foreground props (trees, shrubs at higher u+v than the building).

Shading rule: the RIGHT face always uses a tone roughly 15 percent darker
than the LEFT face. Every wall/roof polygon gets a 0.5px stroke in a darker
shade of its own fill. Interior detail lines may be thicker (1 to 2.5px).

Pitched roofs: ridge runs along u at v = depth/2 (approx). Visible slope is
the quad from the eave line (v slightly beyond depth, z just below wall top,
for overhang) up to the ridge line. The gable end is a triangle on the right
face: (width, depth, wallTop) - (width, 0, wallTop) - (width, ridgeV, ridgeZ).
Add a 2 to 2.5px ridge highlight line and, on gables, 2px cream bargeboard
lines along both slope edges.

## 3. Shared palette (hardcoded hex, never CSS theme variables)

Environment
- Grass checker: #8DB85C / #96C167, stroke #7FA84E. Pad grass: #90BC5F
- Water: #82AEC0, stroke #74A0B2, ripple lines #A9CCD8, lily pads #7FA34F
- Path/gravel: #D9CDB2, stroke #C4B694
- Shadow: rgba(35,48,22,0.2 to 0.22)

Materials
- Blond timber: left #D8BC8E, right #B99C6F, pillar/mullion #8A6F4B (2.4px)
- Brick: left tones #B97653 #AD6B48 #C08059, right #96583C, dark #7A4630
- Cream plaster: left #EFE6D2, right #DCCFB2, gable #E6D9BC
- Dark timber base band: #6B5138 (right side #5A432D), z = 0 to 6

Glass and frames
- Glass, left face: #4F6B7C or #55707F. Right face: #455D6C (always darker)
- Glass highlight strip: #7C99A8
- Window/door frames: #F2EEE4 (right face #E4DFD2), mullions 1 to 1.2px white
- Railing: fill rgba(255,255,255,0.32), stroke rgba(255,255,255,0.75) 0.6px

Trim and roofs
- Balcony slab: #F2EEE4, stroke #D8D2C2. Fascia/eave: #EFE6D2, stroke #D9CDB2
- Flat roof: #E6DCC6, stroke #CFC3A5. Penthouse roof: #F5F2E9
- Slate roof: #575C63, stroke #43474D, ridge #6E747C
- Terracotta roof: #C06A3A, stroke #9C5028, ridge #A85A30
- Roof tile lines: verticals rgba(255,255,255,0.10-0.16) every 0.2-0.25u,
  2-3 horizontal course lines
- Chimney: #8F5238 / #7A4630, cap #D8D2C2

Greenery and accents
- Ivy strip: #5E8438 (right #527431), leaf dots r=3-4 cycling
  #7FA548, #4F7A2E, #C06A2E, #6E9440
- Trees: trunk #7A5B38, canopies #4F7A34 #5E8B3C #618E3E #74A44C,
  willow #9DBE6A #B0CC7E, autumn #C97B3D #D89A55
- Door colors (pick per unit): #2F5D50 green, #C05B2E terracotta,
  #34557E navy, #8A6F2F ochre

## 4. Category material code (housing)

Every building must differ from its siblings on at least TWO of: material,
roofline, facade rhythm, footprint/height. Existing assignments:

| Type | Material | Roof | Footprint (map units) | Wall height |
|---|---|---|---|---|
| Appartementencomplex | blond timber + white balcony bands + ivy columns | flat, set-back penthouse | 4 x 2 | 104 + 24 penthouse |
| Rijtjeshuis | brick, 4 repeating bays, colored doors | slate pitched, 2 chimneys | 4 x 1.4 | 68, ridge 96 |
| Twee-onder-een-kap | (reserved: gray brick or dark timber) | pitched, mirrored symmetric | ~3 x 1.6 | between rijtjeshuis and vrijstaand |
| Vrijstaand huis | cream plaster + dark timber base | terracotta pitched, 1 chimney | 2.4 x 1.8 + garden margin | 56, ridge 88 |

Heights listed are at showcase scale; halve-ish proportionally at map scale.
New categories (commercial, industrial, civic) should claim their own
signature material + roof combo and reuse the accent greens/terracotta.

## 5. Detail conventions

- Windows: white frame polygon, inset glass polygon 2px smaller, one or more
  1px white mullion lines. Lintel/sill: cream band 3 to 3.5px tall.
- Apartment floors (26px each): glass band z+3 to z+19, mullions every 0.62u,
  railing overlay z+3 to z+11, white slab band z+19 to z+25 extending 0.06u
  past the wall ends, occasional planter ellipse on the slab.
- Ivy column: vertical strip 0.25 to 0.3u wide, full wall height, with ~11
  leaf dots alternating small u-jitter, every third dot larger or autumn.
- Facade texture: brick gets horizontal rgba(255,255,255,0.12) lines every
  8px; unit dividers are 1px rgba(60,30,20,0.35) vertical lines.
- Grounding: freestanding buildings get grass pad + shadow; row/urban
  buildings just the shadow.

## 6. SVG technical rules

- Root: <svg width="100%" viewBox="0 0 680 H" role="img"> with <title> and
  <desc>. H sized to content + ~30px margin, typically 300 to 520.
- Generate geometry with a small script (helper functions P/F/G as above)
  rather than hand-writing coordinates; round to 1 decimal.
- Flat fills only: no gradients, no filters, no drop-shadow effects, no
  raster images. Depth comes from the two-tone face shading.
- No theme/CSS variables for scene colors; the palette above is fixed so the
  scene looks identical in light and dark mode.
- One model per SVG unless explicitly asked for a side-by-side lineup, in
  which case share one baseline (same OY, same scale) and space models at
  least 1 grid unit apart.
