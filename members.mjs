// Turns the country names in data/bodies.json into map numbers, and stops the build if a list is wrong.
import { readFileSync } from 'node:fs';
import { geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';

const load = f => { const w = JSON.parse(readFileSync(`node_modules/world-atlas/${f}`, 'utf8')); return feature(w, w.objects.countries).features; };

// The map shortens some names. These are the full ones.
const FULL = {
  '840': 'United States', '180': 'DR Congo', '732': 'Western Sahara', '214': 'Dominican Republic', '238': 'Falkland Islands',
  '260': 'French Southern Territories', '140': 'Central African Republic', '226': 'Equatorial Guinea', '748': 'Eswatini', '792': 'Türkiye',
  '090': 'Solomon Islands', '070': 'Bosnia and Herzegovina', '807': 'North Macedonia', '728': 'South Sudan', '584': 'Marshall Islands',
  '670': 'Saint Vincent and the Grenadines', '659': 'Saint Kitts and Nevis', '028': 'Antigua and Barbuda', '132': 'Cabo Verde'
};
// On the map, but not UN member states.
const NOT_UN = new Set(['158', '275', '732', '304', '630', '540', '238', '260', '010']);
// UN members too small for the globe's outlines. They are drawn as dots.
const SMALL = ['583', '584', '776', '702', '690', '678', '674', '882', '670', '662', '659', '585', '520', '492', '480', '470', '462', '438', '296', '308', '212', '174', '132', '052', '048', '028', '020'];

export function resolveMembers(bodies) {
  const outlines = load('countries-110m.json'), detailed = load('countries-50m.json');
  const nameOf = new Map(), small = [];
  for (const f of outlines) if (f.id) nameOf.set(f.id, FULL[f.id] || f.properties.name);
  for (const id of SMALL) {
    const f = detailed.find(x => x.id === id);
    nameOf.set(id, FULL[id] || f.properties.name);
    small.push([id, geoCentroid(f).map(n => +n.toFixed(2))]);
  }
  nameOf.set('798', 'Tuvalu'); small.push(['798', [179.2, -8.52]]);

  const idOf = new Map([...nameOf].map(([id, name]) => [name, id]));
  const eu = bodies.find(b => b.id === 'eu').members;
  for (const b of bodies) {
    b.ids = b.id === 'un' ? [...nameOf.keys()].filter(id => !NOT_UN.has(id))
      : b.members.map(n => idOf.get(n) || (() => { throw new Error(`${b.name}: "${n}" is not a country name on the map`); })());
    if (new Set(b.ids).size !== b.count) throw new Error(`${b.name} should have ${b.count} members but the list has ${new Set(b.ids).size}`);
    // "split" sorts countries by their real status: own, via (through the EU), no (member, not signed), out (signed, not a member).
    b.groups = {};
    const find = n => idOf.get(n) || (() => { throw new Error(`${b.name}: "${n}" is not a country name on the map`); })();
    for (const [kind, g] of Object.entries(b.split || {})) if (kind !== 'own')
      b.groups[kind] = (g.countries === 'EU' ? eu : g.countries).map(find);
    if (b.split) {
      const { via = [], no = [], out = [] } = b.groups;
      const direct = b.ids.filter(id => !no.includes(id) && !(b.id === 'coe' && via.includes(id)));
      b.groups = { own: direct, ...b.groups };
      if (b.id === 'network') b.groups.via = via.filter(id => !direct.includes(id));
      if (no.some(id => !b.ids.includes(id))) throw new Error(`${b.name}: "no" lists a country that is not a member`);
      if (out.some(id => b.ids.includes(id))) throw new Error(`${b.name}: "out" lists a country that is a member`);
      for (const [kind, g] of Object.entries(b.split)) if (b.groups[kind].length !== g.count)
        throw new Error(`${b.name}: "${kind}" should have ${g.count} countries but has ${b.groups[kind].length}`);
    } else b.groups = { own: b.ids };
    b.names = b.ids.map(id => nameOf.get(id)).sort((x, y) => x.localeCompare(y));
  }
  return { small, nameOf };
}
