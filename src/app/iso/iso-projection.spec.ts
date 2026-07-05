import {
  BLOCKS_PER_PARCEL,
  BLOCK_HALF_H,
  BLOCK_HALF_W,
  GRID_COLS,
  GRID_ROWS,
  PARCEL_COLS,
  depthKey,
  diamondPoints,
  footprintAnchor,
  parcelAt,
  parcelOrigin,
  project,
  stampBox,
  unproject,
} from './iso-projection';

describe('iso-projection', () => {

  it('unproject inverts project at ground level', () => {
    const samples: [number, number][] = [[0, 0], [12.5, 3.25], [GRID_COLS, GRID_ROWS], [7, 31]];
    for (const [u, v] of samples) {
      const p = project(u, v);
      const inverted = unproject(p.x, p.y);
      expect(inverted.u).toBeCloseTo(u, 6);
      expect(inverted.v).toBeCloseTo(v, 6);
    }
  });

  it('projects one block east as an isometric half-step', () => {
    const origin = project(10, 10);
    const east = project(11, 10);
    expect(east.x - origin.x).toBe(BLOCK_HALF_W);
    expect(east.y - origin.y).toBe(BLOCK_HALF_H);
  });

  it('maps parcel ids onto the block grid and back', () => {
    expect(parcelOrigin(0)).toEqual({u: 0, v: 0});
    expect(parcelOrigin(PARCEL_COLS)).toEqual({u: 0, v: BLOCKS_PER_PARCEL});
    expect(parcelOrigin(11)).toEqual({u: BLOCKS_PER_PARCEL, v: BLOCKS_PER_PARCEL});
    // every block of parcel 37 (col 7, row 3) resolves to parcel 37
    const {u, v} = parcelOrigin(37);
    for (let du = 0; du < BLOCKS_PER_PARCEL; du++) {
      for (let dv = 0; dv < BLOCKS_PER_PARCEL; dv++) {
        expect(parcelAt(u + du + 0.5, v + dv + 0.5)).toBe(37);
      }
    }
  });

  it('returns null for coordinates outside the map', () => {
    expect(parcelAt(-0.1, 5)).toBeNull();
    expect(parcelAt(5, -0.1)).toBeNull();
    expect(parcelAt(GRID_COLS, 5)).toBeNull();
    expect(parcelAt(5, GRID_ROWS)).toBeNull();
  });

  it('centers footprints inside their parcel, snapped to blocks', () => {
    // 5×5 fills the parcel exactly
    expect(footprintAnchor(0, 5, 5)).toEqual({u: 0, v: 0});
    // 2×2 in a 5-block parcel: floor((5-2)/2) = 1
    expect(footprintAnchor(0, 2, 2)).toEqual({u: 1, v: 1});
    // asymmetric 4×3
    expect(footprintAnchor(0, 4, 3)).toEqual({u: 0, v: 1});
    // anchored in the right parcel
    const anchor = footprintAnchor(11, 2, 2);
    expect(anchor).toEqual({u: BLOCKS_PER_PARCEL + 1, v: BLOCKS_PER_PARCEL + 1});
  });

  it('keeps a footprint entirely inside its parcel', () => {
    for (const [w, d] of [[1, 1], [2, 2], [3, 2], [4, 3], [5, 2], [5, 5]] as [number, number][]) {
      const {u, v} = footprintAnchor(23, w, d);
      const origin = parcelOrigin(23);
      expect(u).toBeGreaterThanOrEqual(origin.u);
      expect(v).toBeGreaterThanOrEqual(origin.v);
      expect(u + w).toBeLessThanOrEqual(origin.u + BLOCKS_PER_PARCEL);
      expect(v + d).toBeLessThanOrEqual(origin.v + BLOCKS_PER_PARCEL);
    }
  });

  it('scales stamps by fill and maps the art base corner onto the footprint bottom vertex', () => {
    const stamp = {viewBoxWidth: 260, viewBoxHeight: 200, anchorX: 0.4, anchorY: 0.9, fill: 1.2, sink: 3};
    const box = stampBox(10, 10, 2, 2, stamp);
    expect(box.width).toBeCloseTo((2 + 2) * BLOCK_HALF_W * 1.2, 6);
    expect(box.height).toBeCloseTo(box.width * 200 / 260, 6);
    const bottom = project(12, 12);
    // the anchor point (anchorX·width, anchorY·height into the box) lands on
    // the bottom vertex, shifted down by sink
    expect(box.x + stamp.anchorX * box.width).toBeCloseTo(bottom.x, 6);
    expect(box.y + stamp.anchorY * box.height).toBeCloseTo(bottom.y + stamp.sink, 6);
  });

  it('centers a symmetric default stamp on the footprint', () => {
    const stamp = {viewBoxWidth: 100, viewBoxHeight: 100, anchorX: 0.5, anchorY: 1, fill: 1, sink: 0};
    const box = stampBox(10, 10, 2, 2, stamp);
    const bottom = project(12, 12);
    expect(box.x + box.width / 2).toBeCloseTo(bottom.x, 6);
    expect(box.y + box.height).toBeCloseTo(bottom.y, 6);
  });

  it('orders sprites back-to-front by footprint bottom corner', () => {
    const back = depthKey(0, 0, 2, 2);
    const front = depthKey(0, 5, 2, 2);
    const rightOfBack = depthKey(5, 0, 2, 2);
    expect(front).toBeGreaterThan(back);
    expect(rightOfBack).toBeGreaterThan(back);
  });

  it('emits four-corner diamonds', () => {
    const points = diamondPoints(0, 0, 1, 1).split(' ');
    expect(points.length).toBe(4);
    const top = project(0, 0);
    expect(points[0]).toBe(`${top.x},${top.y}`);
  });
});
