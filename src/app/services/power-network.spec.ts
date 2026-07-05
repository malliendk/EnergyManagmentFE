import {cablePath, deriveCables, derivePoles, POLE_HEIGHT} from './power-network.service';
import {BLOCKS_PER_PARCEL, parcelOrigin, project} from '../iso/iso-projection';

describe('power network derivation', () => {

  it('creates one pole per powered parcel, based at the parcel center', () => {
    const poles = derivePoles([0, 42]);
    expect(poles.length).toBe(2);
    const {u, v} = parcelOrigin(42);
    const expected = project(u + BLOCKS_PER_PARCEL / 2, v + BLOCKS_PER_PARCEL / 2);
    const pole42 = poles.find(p => p.tileId === 42)!;
    expect(pole42.x).toBe(expected.x);
    expect(pole42.y).toBe(expected.y);
    expect(pole42.id).toBe('pole-42');
  });

  it('connects orthogonally adjacent powered parcels exactly once', () => {
    // 11-12 horizontal pair, 12-22 vertical pair, 30 isolated
    const cables = deriveCables([11, 12, 22, 30]);
    const ids = cables.map(c => c.id).sort();
    expect(ids).toEqual(['cable-11-12', 'cable-12-22']);
  });

  it('does not wrap cable spans across row edges', () => {
    // 9 (row 0, col 9) and 10 (row 1, col 0) are consecutive ids but NOT adjacent
    const cables = deriveCables([9, 10]);
    expect(cables.length).toBe(0);
  });

  it('does not connect diagonal neighbours', () => {
    const cables = deriveCables([0, 11]);
    expect(cables.length).toBe(0);
  });

  it('spans run between pole tops with downward sag', () => {
    const cables = deriveCables([0, 1]);
    expect(cables.length).toBe(1);
    const a = parcelOrigin(0);
    const start = project(a.u + BLOCKS_PER_PARCEL / 2, a.v + BLOCKS_PER_PARCEL / 2);
    expect(cables[0].path.startsWith(`M ${start.x} ${start.y - POLE_HEIGHT} Q `)).toBeTrue();
  });

  it('cablePath drops the control point below the midpoint', () => {
    const path = cablePath({x: 0, y: 0}, {x: 100, y: 0}, 12);
    expect(path).toBe('M 0 0 Q 50 12 100 0');
  });
});
