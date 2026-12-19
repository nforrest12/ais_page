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
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const open = c => { location.href = `./${c.slug}/`; };

let size = 0, active = null, frame = 0, moving = 0;
let members = new Set();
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

function draw() {
  frame = 0;
  projection.rotate([-centre[0], -centre[1]]);
  ctx.clearRect(0, 0, size, size);
  const fill = (shape, colour) => { ctx.beginPath(); path(shape); ctx.fillStyle = colour; ctx.fill(); };
  const line = (shape, colour, width) => { ctx.beginPath(); path(shape); ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.stroke(); };
  fill(sphere, '#0b3d6e');
  line(grid, 'rgba(255,255,255,.16)', 1);
  for (const f of land) {
    const c = byMapId.get(f.id);
    fill(f, c ? (c === active ? '#ffe89a' : '#ffcf33') : members.has(f.id) ? '#ffffff' : '#aeb8c2');
  }
  line(borders, '#0b3d6e', 0.8);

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
    const clash = (members.size && p.c !== active) || taken.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
    p.a.classList.toggle('left', left);
    p.a.classList.toggle('bare', clash);
    p.a.classList.toggle('on', p.c === active);
    if (!clash) taken.push(box);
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
  const f = countryAt(e);
  if (!f) return;
  const c = byMapId.get(f.id);
  if (c) return open(c);
  status.textContent = `${f.properties.name} doesn’t have a page yet. Try the online groups below.`;
});
canvas.addEventListener('pointercancel', () => { drag = null; canvas.classList.remove('dragging'); });
canvas.addEventListener('pointerleave', () => { if (!drag) setActive(null); });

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

// Switch between countries and international bodies
const tabs = [...document.querySelectorAll('.tabs button')];
const panels = document.querySelectorAll('[role=tabpanel]');
const bodyButtons = [...document.querySelectorAll('.blist button')];
function openBody(b) {
  for (const x of bodyButtons) {
    const on = x === b;
    x.setAttribute('aria-expanded', on);
    x.nextElementSibling.hidden = !on;
  }
  members = new Set(b?.dataset.members ? b.dataset.members.split(',') : []);
  if (b?.dataset.view) turnTo(b.dataset.view.split(',').map(Number));
  status.textContent = members.size ? `Members of the ${b.querySelector('b').textContent} are in white. Yellow countries have a page.` : 'Drag to turn. Choose a yellow country to open its page.';
  redraw();
}
for (const t of tabs) t.addEventListener('click', () => {
  for (const x of tabs) x.setAttribute('aria-selected', x === t);
  for (const p of panels) p.hidden = p.id !== t.getAttribute('aria-controls');
  openBody(t.dataset.bodies ? bodyButtons[1] : null);
});
for (const b of bodyButtons) b.addEventListener('click', () => openBody(b.getAttribute('aria-expanded') === 'true' ? null : b));
