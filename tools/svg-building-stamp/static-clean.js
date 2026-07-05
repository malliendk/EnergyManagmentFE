#!/usr/bin/env node
// Static SVG cleaner: turns a staged isometric "scene" SVG into a bare,
// map-ready building stamp.
//
// Background: the building art in src/assets/photos comes in two shapes.
//  - Some files embed a <script>//<![CDATA[ ... ]]></script> that draws the
//    scene procedurally; those are handled by the separate engine.js/manifest
//    pipeline (run the script in a fake DOM, capture created elements, keep the
//    building subtree).
//  - The rest are already-static SVGs with no script. This tool is for those.
//
// It removes everything that fights in-game placement on a map tile:
//   1. the *environment* -- ground plane / farm fields / water / paths / trees
//      / bushes / cast shadows / ground grid lines -- identified by the shared
//      art palette these assets were authored with (see ENV_* below), leaving
//      only the building itself;
//   2. the fixed root width/height, so the stamp scales to whatever tile size
//      the map hands it via viewBox;
//   3. the <title>/<desc> metadata, which would otherwise surface as hover
//      tooltips / a11y noise.
// Finally it crops the viewBox tight to the surviving building so the stamp
// sits at its own origin with no dead canvas where the ground used to be.
//
// Usage:
//   node static-clean.js <input.svg> [output.svg]     # writes output (or stdout)
//   node static-clean.js --in-place <file.svg> ...     # overwrite in place (makes .bak)
//   node static-clean.js --check <file.svg>            # print kept/dropped counts only
//
// Adding a new asset: run static-dump.js on it first to list every element with
// its fill/stroke, confirm which colours are ground vs building, and extend the
// palettes below if it introduces a new environment colour. Then re-run.
'use strict';

const fs = require('fs');
const path = require('path');

// ---- Environment palette (drop) --------------------------------------------
// Every colour below was confirmed via static-dump.js to belong ONLY to
// ground/decor across the static assets -- never to a building surface.
const ENV_FILLS = new Set([
  '#90BC5F', // grass base
  '#96C167', // grass / farm field rows
  '#82AEC0', // sea base
  '#D9CDB2', // tan pad / stepping-stone path
  '#E2D8C0', // pad extension
  '#CFC9BC', // substation gravel pad
  '#4F7A34', '#5E8B3C', '#74A44C', '#618E3E', // tree / bush foliage
  '#7A5B38', // tree trunk (when drawn as a filled shape)
  '#8A8172', '#9A9182', // sea rocks / buoys
].map((s) => s.toLowerCase()));

const ENV_STROKES = new Set([
  '#7FA84E', '#C4B694', '#74A0B2', '#CFC3A5', '#BBB5A8', // ground / pad edges
  '#3F642A', '#4C7230', '#456B2E', // foliage edges
  '#A9CCD8', // sea ripple highlights
  '#6F675A', // sea-rock edges
  '#7A5B38', // tree trunks drawn as <line> (foliage is a fill, trunk a stroke)
  'rgba(90,85,75,0.16)', 'rgba(120,105,80,0.18)', // ground grid lines
  'rgba(244,241,234,0.35)', // sea reflection glints below turbines
].map((s) => s.toLowerCase().replace(/\s+/g, '')));

// Any translucent earthy/watery fill is a cast shadow / foam -> drop.
const SHADOW_FILLS = new Set([
  'rgba(35,48,22,0.2)', 'rgba(40,55,25,0.18)',
  'rgba(38,66,80,0.25)', 'rgba(244,241,234,0.5)',
].map((s) => s.toLowerCase().replace(/\s+/g, '')));

const DRAW_TAGS = ['polygon', 'polyline', 'rect', 'ellipse', 'circle', 'line', 'path', 'image', 'use', 'text'];

function attr(attrs, name) {
  const m = attrs.match(new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"', 'i'));
  return m ? m[1] : '';
}
function norm(v) { return (v || '').toLowerCase().replace(/\s+/g, ''); }

function isEnvironment(attrs) {
  const fill = attr(attrs, 'fill');
  const stroke = attr(attrs, 'stroke');
  if (fill && fill.toLowerCase() !== 'none') {
    if (ENV_FILLS.has(norm(fill))) return true;
    if (SHADOW_FILLS.has(norm(fill))) return true;
    return false; // filled building surface -> keep, ignore stroke
  }
  // fill none/absent: it's a line/outline -> decide by stroke
  return !!(stroke && ENV_STROKES.has(norm(stroke)));
}

// ---- bbox parsing ----------------------------------------------------------
function numbers(s) { return (s.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number); }

function pointsOf(tag, attrs) {
  const pts = [];
  const push = (x, y) => { if (isFinite(x) && isFinite(y)) pts.push([x, y]); };
  if (tag === 'polygon' || tag === 'polyline') {
    const n = numbers(attr(attrs, 'points'));
    for (let i = 0; i + 1 < n.length; i += 2) push(n[i], n[i + 1]);
  } else if (tag === 'line') {
    push(+attr(attrs, 'x1'), +attr(attrs, 'y1'));
    push(+attr(attrs, 'x2'), +attr(attrs, 'y2'));
  } else if (tag === 'rect') {
    const x = +attr(attrs, 'x'), y = +attr(attrs, 'y');
    const w = +attr(attrs, 'width'), h = +attr(attrs, 'height');
    push(x, y); push(x + (w || 0), y + (h || 0));
  } else if (tag === 'circle') {
    const cx = +attr(attrs, 'cx'), cy = +attr(attrs, 'cy'), r = +attr(attrs, 'r') || 0;
    push(cx - r, cy - r); push(cx + r, cy + r);
  } else if (tag === 'ellipse') {
    const cx = +attr(attrs, 'cx'), cy = +attr(attrs, 'cy');
    const rx = +attr(attrs, 'rx') || +attr(attrs, 'r') || 0;
    const ry = +attr(attrs, 'ry') || +attr(attrs, 'r') || 0;
    push(cx - rx, cy - ry); push(cx + rx, cy + ry);
  } else if (tag === 'path') {
    const n = numbers(attr(attrs, 'd'));
    for (let i = 0; i + 1 < n.length; i += 2) push(n[i], n[i + 1]);
  }
  return pts;
}

/**
 * Clean one static SVG string. Returns { svg, keptCount, dropped, viewBox }.
 */
function cleanStaticString(raw) {
  const open = raw.match(/<svg\b[^>]*>/i);
  if (!open) throw new Error('no <svg> root element found');
  if (/<script>\s*\/\/<!\[CDATA\[/.test(raw)) {
    throw new Error('this SVG embeds a <script> block -- use the engine.js/manifest pipeline instead');
  }

  const tagRe = new RegExp('<(' + DRAW_TAGS.join('|') + ')\\b([^>]*?)/?>', 'gi');
  const kept = [];
  let dropped = 0, m;
  while ((m = tagRe.exec(raw))) {
    const tag = m[1].toLowerCase();
    const attrs = m[2];
    if (isEnvironment(attrs)) { dropped++; continue; }
    kept.push({ tag, attrs: attrs.trim() });
  }

  // Tight bbox over surviving building geometry.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const el of kept) {
    for (const [x, y] of pointsOf(el.tag, el.attrs)) {
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x > maxX) maxX = x; if (y > maxY) maxY = y;
    }
  }
  const pad = 6;
  let viewBox;
  if (isFinite(minX)) {
    const x = Math.floor(minX - pad), y = Math.floor(minY - pad);
    const w = Math.ceil(maxX + pad) - x, h = Math.ceil(maxY + pad) - y;
    viewBox = `${x} ${y} ${w} ${h}`;
  } else {
    const vb = open[0].match(/viewBox\s*=\s*"([^"]*)"/i);
    viewBox = vb ? vb[1] : '0 0 100 100';
  }

  const body = kept.map((el) => `  <${el.tag} ${el.attrs}/>`).join('\n');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">\n<g id="building">\n${body}\n</g>\n</svg>\n`;
  return { svg, keptCount: kept.length, dropped, viewBox };
}

function cleanStatic(svgPath) {
  return cleanStaticString(fs.readFileSync(svgPath, 'utf8'));
}

module.exports = { cleanStatic, cleanStaticString, ENV_FILLS, ENV_STROKES, SHADOW_FILLS };

// ---- CLI -------------------------------------------------------------------
if (require.main === module) {
  const argv = process.argv.slice(2);
  const inPlace = argv.includes('--in-place');
  const checkOnly = argv.includes('--check');
  const files = argv.filter((a) => !a.startsWith('--'));

  if (files.length === 0) {
    console.error('usage: node static-clean.js [--in-place|--check] <input.svg> [output.svg]');
    process.exit(1);
  }

  if (checkOnly) {
    for (const f of files) {
      const r = cleanStatic(f);
      console.log(`${path.basename(f).padEnd(34)} kept ${r.keptCount}  dropped ${r.dropped}  vb="${r.viewBox}"`);
    }
  } else if (inPlace) {
    for (const f of files) {
      const r = cleanStaticString(fs.readFileSync(f, 'utf8'));
      fs.copyFileSync(f, f + '.bak');
      fs.writeFileSync(f, r.svg);
      console.log(`cleaned ${path.basename(f)}  (backup: ${path.basename(f)}.bak)  kept ${r.keptCount} dropped ${r.dropped}`);
    }
  } else {
    // single input -> optional output path, else stdout
    const [input, output] = files;
    const r = cleanStatic(input);
    if (output) { fs.writeFileSync(output, r.svg); console.log(`wrote ${output}`); }
    else process.stdout.write(r.svg);
  }
}
