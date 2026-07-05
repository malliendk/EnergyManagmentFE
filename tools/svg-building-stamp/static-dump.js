#!/usr/bin/env node
// Static SVG inspector -- companion to static-clean.js.
//
// Lists every drawable element in document order with its tag, fill, stroke and
// a coordinate hint, so you can see exactly which colours are ground/decor vs
// building before (or after) cleaning. Run this on any new asset first, then
// extend the ENV_* palettes in static-clean.js if it introduces a new
// environment colour.
//
// Usage: node static-dump.js <file.svg>
'use strict';

const fs = require('fs');

const file = process.argv[2];
if (!file) { console.error('usage: node static-dump.js <file.svg>'); process.exit(1); }

const raw = fs.readFileSync(file, 'utf8');

const open = raw.match(/<svg\b[^>]*>/i);
console.log('ROOT:', open ? open[0] : '(none)');
const grabRoot = (name) => {
  const m = open && open[0].match(new RegExp(name + '\\s*=\\s*"([^"]*)"', 'i'));
  return m ? m[1] : '(none)';
};
console.log('viewBox:', grabRoot('viewBox'), '| width:', grabRoot('width'), '| height:', grabRoot('height'));
console.log('---');

const TAGS = ['polygon', 'polyline', 'rect', 'ellipse', 'circle', 'line', 'path', 'text', 'g', 'defs', 'title', 'desc', 'image', 'use'];
const tagRe = new RegExp('<(' + TAGS.join('|') + ')\\b([^>]*?)/?>', 'gi');

let m, i = 0;
while ((m = tagRe.exec(raw))) {
  const tag = m[1].toLowerCase();
  const attrs = m[2];
  const grab = (name) => {
    const mm = attrs.match(new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"', 'i'));
    return mm ? mm[1] : '';
  };
  const fill = grab('fill');
  const stroke = grab('stroke');
  let coord = '';
  const pts = grab('points');
  if (pts) coord = pts.split(/\s+/).slice(0, 1).join(' ');
  else if (attrs.match(/\bcx=/)) coord = 'c(' + grab('cx') + ',' + grab('cy') + ') r=' + (grab('r') || grab('rx'));
  else if (attrs.match(/\bx=/)) coord = '(' + grab('x') + ',' + grab('y') + ')';
  else if (attrs.match(/\bx1=/)) coord = '(' + grab('x1') + ',' + grab('y1') + ')';
  console.log(String(i).padStart(3), tag.padEnd(8), 'fill=' + (fill || '-').padEnd(22), 'stroke=' + (stroke || '-').padEnd(20), coord);
  i++;
}
console.log('TOTAL', i);
