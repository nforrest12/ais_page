import { geoOrthographic, geoPath, geoContains, geoDistance, geoGraticule10, geoInterpolate } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';

const root = document.getElementById('globe');
const listed = JSON.parse(document.getElementById('countries').textContent);
const canvas = root.querySelector('canvas');
const pinLayer = root.querySelector('.pins');
const status = root.querySelector('.status');
const ctx = canvas.getContext('2d');
root.hidden = false;

const land = feature(world, world.objects.countries).features;
const borders = mesh(world, world.objects.countries, (a, b) => a !== b);
const byMapId = new Map(listed.map(c => [c.mapId, c]));
const grid = geoGraticule10();
const sphere = { type: 'Sphere' };
const projection = geoOrthographic().clipAngle(90).precision(0.4);
const path = geoPath(projection, ctx);
const { bodies, small, names } = JSON.parse(document.getElementById('bodies').textContent);
// own: full member or signatory. via: through the EU. no: member that has not signed. out: signed, but not a member.
for (const b of bodies) {
  b.kind = new Map();
  for (const [kind, ids] of Object.entries(b.groups)) for (const id of ids) b.kind.set(id, kind);
}
const COLOUR = { own: '#5fd0ff', via: '#6fdcb0', no: '#ff9a4d', out: '#c3adff' };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const open = c => { location.href = `./${c.slug}/`; };

let size = 0, active = null, frame = 0, moving = 0;
const START = [115, 22];
let centre = still ? START : [-10, 24];

const pins = listed.map(c => {
  const a = document.createElement('a');
  a.href = `./${c.slug}/`; a.tabIndex = -1; a.draggable = false; a.className = 'pin';
  a.innerHTML = '<i></i><span></span>';
  a.querySelector('span').textContent = c.name;
  a.addEventListener('pointerenter', () => setActive(c));
  a.addEventListener('pointerleave', () => setActive(null));
  pinLayer.append(a);
  return { c, a, w: 0 };
});

// Which tab is open, and what is lit up in the international bodies tab.
let showBodies = false, openBody = null, overBody = null, overCountry = null, picked = null;
const OCEAN = '#0b3d6e';

function draw() {
  frame = 0;
  projection.rotate([-centre[0], -centre[1]]);
  ctx.clearRect(0, 0, size, size);
  const fill = (shape, colour) => { ctx.beginPath(); path(shape); ctx.fillStyle = colour; ctx.fill(); };
  const line = (shape, colour, width) => { ctx.beginPath(); path(shape); ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke(); };
  fill(sphere, OCEAN);
  line(grid, 'rgba(255,255,255,.16)', 1);
  if (showBodies) return drawBodies(fill, line);
  for (const f of land) {
    const c = byMapId.get(f.id);
    fill(f, c ? (c === active ? '#fff0b8' : '#ffcf33') : '#aeb8c2');
  }
  line(borders, OCEAN, 0.8);

  // Labels: hide those on the far side, and drop a label (not its dot) if it would cover another.
  const taken = [];
  const order = [...pins].sort((p, q) => (q.c === active) - (p.c === active) || geoDistance(p.c.pin, centre) - geoDistance(q.c.pin, centre));
  for (const p of order) {
    const seen = geoDistance(p.c.pin, centre) < 1.42;
    p.a.hidden = !seen;
    if (!seen) continue;
    const [x, y] = projection(p.c.pin);
    p.a.style.transform = `translate(${x}px,${y}px)`;
    p.w ||= p.a.querySelector('span').offsetWidth;
    const left = x + p.w + 22 > size;
    const box = [left ? x - p.w - 16 : x - 8, y - 15, left ? x + 8 : x + p.w + 16, y + 15];
    const clash = taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
    p.a.classList.toggle('left', left);
    p.a.classList.toggle('bare', clash);
    p.a.classList.toggle('on', p.c === active);
    if (!clash) taken.push(box);
  }
}

function drawBodies(fill, line) {
  for (const p of pins) p.a.hidden = true;
  const body = overBody || openBody, country = overCountry || picked;
  const colour = key => (country && key === country.key ? '#5fd0ff' : COLOUR[body?.kind.get(key)] || '#8e9cab');
  for (const f of land) fill(f, colour(keyOf(f)));
  line(borders, OCEAN, 0.8);
  const over = country && land.find(f => keyOf(f) === country.key);
  if (over) line(over, '#0a1f3d', 2);
  for (const [id, at] of small) {
    if (geoDistance(at, centre) > 1.5) continue;
    const [x, y] = projection(at), lit = colour(id) !== '#8e9cab';
    ctx.beginPath(); ctx.arc(x, y, lit ? 4.5 : 2.5, 0, 7); ctx.fillStyle = colour(id); ctx.fill();
    if (lit) { ctx.strokeStyle = OCEAN; ctx.lineWidth = 1; ctx.stroke(); }
  }
  tag.hidden = !country || geoDistance(country.at, centre) > 1.5;
  if (!tag.hidden) {
    const [x, y] = projection(country.at);
    tag.textContent = country.name;
    tag.style.transform = `translate(${Math.max(0, Math.min(size - tag.offsetWidth, x - tag.offsetWidth / 2))}px,${Math.max(0, y - 40)}px)`;
  }
}
const redraw = () => { frame ||= requestAnimationFrame(draw); };

function resize() {
  size = canvas.parentElement.clientWidth;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = canvas.height = size * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  projection.translate([size / 2, size / 2]).scale(size / 2 - 1);
  redraw();
}

function turnTo(target, ms = 600) {
  cancelAnimationFrame(moving);
  if (still) { centre = target; return redraw(); }
  const along = geoInterpolate(centre, target), from = performance.now();
  const step = now => {
    const t = Math.min(1, Math.max(0, (now - from) / ms));
    centre = along(1 - Math.pow(1 - t, 3));
    redraw();
    if (t < 1) moving = requestAnimationFrame(step);
  };
  moving = requestAnimationFrame(step);
}

// A country chosen from the list stays highlighted even if a pin slides under the mouse as the globe turns.
let held = null;
function hold(c) { held = c; setActive(c); }
function setActive(hovered) {
  const c = held || hovered;
  if (active === c) return;
  active = c;
  for (const a of document.querySelectorAll('.index a')) a.classList.toggle('on', !!c && a.dataset.slug === c.slug);
  redraw();
}

const keyOf = f => f.id || f.properties.name;
function countryAt(e) {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  if (Math.hypot(x - size / 2, y - size / 2) > size / 2) return null;
  const p = projection.invert([x, y]);
  return p && land.find(f => geoContains(f, p));
}

let drag = null;
canvas.addEventListener('pointerdown', e => {
  cancelAnimationFrame(moving);
  drag = { x: e.clientX, y: e.clientY, from: centre, moved: false };
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!drag && showBodies) return pointAtCountry(e.pointerType === 'mouse' ? memberAt(e) : null);
  if (!drag) {
    const f = countryAt(e), c = f && byMapId.get(f.id);
    canvas.style.cursor = c ? 'pointer' : '';
    return setActive(c || null);
  }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 5) drag.moved = true;
  if (!drag.moved) return;
  canvas.classList.add('dragging');
  const k = 115 / size;
  centre = [drag.from[0] - dx * k, Math.max(-70, Math.min(70, drag.from[1] + dy * k))];
  redraw();
});
canvas.addEventListener('pointerup', e => {
  const tap = drag && !drag.moved;
  drag = null; canvas.classList.remove('dragging');
  if (!tap) return;
  if (showBodies) { picked = memberAt(e); overCountry = null; return update(); }
  const f = countryAt(e);
  if (!f) return;
  const c = byMapId.get(f.id);
  if (c) return open(c);
  status.textContent = `${f.properties.name} doesn’t have a page yet. Try the online groups below.`;
});
canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('dragging'); });
canvas.addEventListener('pointerleave', () => { if (!drag) { setActive(null); pointAtCountry(null); } });

for (const b of root.querySelectorAll('[data-turn]'))
  b.addEventListener('click', () => turnTo([centre[0] + Number(b.dataset.turn), centre[1]], 450));

for (const a of document.querySelectorAll('.index a')) {
  const c = listed.find(x => x.slug === a.dataset.slug);
  const show = () => { hold(c); turnTo([c.pin[0], Math.max(-40, Math.min(40, c.pin[1] - 8))]); };
  a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
  a.addEventListener('focus', show);
  a.addEventListener('pointerleave', () => hold(null));
  a.addEventListener('blur', () => hold(null));
}

new ResizeObserver(resize).observe(canvas.parentElement);
document.fonts?.ready.then(() => { for (const p of pins) p.w = 0; redraw(); });
resize();
if (!still) turnTo(START, 2600);


// International bodies: point at a body to light its members, or at a country to light its bodies.
const tabs = [...document.querySelectorAll('.tabs button')];
const rows = [...document.querySelectorAll('.blist button')].map((el, i) => ({ el, body: bodies[i] }));
const tag = document.createElement('div');
tag.className = 'tag'; tag.hidden = true;
pinLayer.append(tag);
const key = root.querySelector('.key');
const OTHER = {
  '275': 'Palestine is a UN observer state, not a member of any of these bodies.',
  '304': 'Greenland is part of the Kingdom of Denmark, so it isn’t listed separately.',
  '630': 'Puerto Rico is a US territory, so it isn’t listed separately.',
  '540': 'New Caledonia is a French territory, so it isn’t listed separately.',
  '238': 'The Falkland Islands are a UK territory, so they aren’t listed separately.',
  '260': 'These islands are a French territory, so they aren’t listed separately.',
  '010': 'Antarctica has no government and belongs to none of these bodies.'
};

function memberAt(e) {
  const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const reach = e.pointerType === 'mouse' ? 7 : 14;
  let best = null, near = reach;
  for (const [id, at] of small) {
    if (geoDistance(at, centre) > 1.5) continue;
    const [px, py] = projection(at), d = Math.hypot(px - x, py - y);
    if (d < near) { near = d; best = { key: id, name: names[id], at }; }
  }
  if (best) return best;
  const f = countryAt(e);
  return f ? { key: keyOf(f), name: names[f.id] || f.properties.name, at: projection.invert([x, y]) } : null;
}

function pointAtCountry(c) {
  if (c?.key === overCountry?.key) return;
  overCountry = c;
  update();
}

function update() {
  const country = overCountry || picked, body = overBody || openBody;
  const mine = country ? bodies.filter(b => b.kind.has(country.key)) : [];
  for (const { el, body: b } of rows) {
    el.dataset.lit = country ? b.kind.get(country.key) || '' : '';
    el.classList.toggle('over', b === overBody);
    el.setAttribute('aria-expanded', b === openBody);
    el.nextElementSibling.hidden = b !== openBody;
  }
  if (!showBodies) status.textContent = 'Drag to turn. Choose a yellow country to open its page.';
  else if (country) {
    status.textContent = mine.length ? `${country.name}: ${mine.map(b => {
      const how = b.split?.[b.kind.get(country.key)]?.brief;
      return how ? `${b.short} (${how})` : b.short;
    }).join(', ')}.`
      : OTHER[country.key] || `${country.name} isn’t a member of any of these bodies.`;
    const page = byMapId.get(country.key);
    if (page && picked && !overCountry) {
      const a = document.createElement('a');
      a.href = `./${page.slug}/`; a.textContent = `Open the ${page.name} page`;
      status.append(' ', a);
    }
  } else if (body) status.textContent = body.split
    ? `${body.name}: ${body.total} member countries, colored by where each one stands.`
    : `${body.name}: ${body.total} member countries highlighted.${body.note ? ' ' + body.note : ''}`;
  else status.textContent = 'Point to a body to see its members, or to a country to see its bodies.';
  // Colour key and disclaimer, for bodies where membership alone would mislead.
  const shown = showBodies && !country && body?.split ? body : null;
  key.hidden = !shown;
  if (shown) {
    key.firstElementChild.replaceChildren(...Object.entries(shown.split).map(([kind, g]) => {
      const li = document.createElement('li'), swatch = document.createElement('i');
      swatch.dataset.kind = kind;
      li.append(swatch, `${g.label} (${shown.groups[kind].length})`);
      return li;
    }));
    key.lastElementChild.textContent = shown.note;
  }
  redraw();
}

let wait = 0;
function pointAtBody(b) {
  clearTimeout(wait);
  overBody = b;
  if (b) picked = null;
  if (b?.view) wait = setTimeout(() => turnTo(b.view), 160);
  update();
}
for (const { el, body } of rows) {
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pointAtBody(body); });
  el.addEventListener('pointerleave', () => pointAtBody(null));
  el.addEventListener('focus', () => { if (el.matches(':focus-visible')) pointAtBody(body); });
  el.addEventListener('blur', () => pointAtBody(null));
  el.addEventListener('click', () => {
    openBody = openBody === body ? null : body;
    picked = null;
    if (openBody?.view) turnTo(openBody.view);
    update();
  });
}
for (const t of tabs) t.addEventListener('click', () => {
  showBodies = t.dataset.panel === 'p-bodies';
  for (const x of tabs) {
    x.setAttribute('aria-pressed', x === t);
    document.getElementById(x.dataset.panel).hidden = x !== t;
  }
  openBody = overBody = overCountry = picked = null;
  tag.hidden = true; canvas.style.cursor = '';
  update();
});
