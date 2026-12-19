// Builds the whole site into dist/. Content lives in data/, so most edits never touch this file.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { build } from 'esbuild';

const read = p => JSON.parse(readFileSync(p, 'utf8'));
const site = read('data/site.json');
const bodies = read('data/bodies.json');
const OUT = process.env.OUT || 'dist';
const opt = process.env.OPTION || 'b';
const countries = readdirSync('data/countries').filter(f => f.endsWith('.json'))
  .map(f => read(`data/countries/${f}`)).sort((a, b) => a.name.localeCompare(b.name));

// Set "repo" to "owner/name" in data/site.json to show the "Suggest a group" buttons.
const repo = site.repo || '';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const url = u => { if (!/^https:\/\//.test(u)) throw new Error(`Links must start with https:// (got "${u}")`); return esc(u); };
const issue = title => `https://github.com/${repo}/issues/new?template=add-group.yml&title=${encodeURIComponent(title)}`;
const date = new Date(site.checked + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const groupCount = n => `${n} ${n === 1 ? 'group' : 'groups'}`;

const slugs = new Set();
for (const c of countries) {
  for (const k of ['slug', 'name', 'mapId', 'pin', 'intro', 'groups', 'policy', 'compute', 'diplomacy'])
    if (!c[k]) throw new Error(`${c.name || 'A country file'} is missing "${k}"`);
  if (slugs.has(c.slug)) throw new Error(`Two country files use the slug "${c.slug}"`);
  slugs.add(c.slug);
}

const page = ({ title, description, root, path, body, script = '' }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="https://${site.domain}/${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="https://${site.domain}/${path}">
<meta name="theme-color" content="#009edb">
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
<link rel="preload" href="${root}font.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}style.css">
</head>
<body class="opt-${opt}">
<a class="skip" href="#main">Skip to content</a>
${body}
<footer class="foot wrap">
  <p>${esc(site.name)} is an independent directory. A listing is not an endorsement.</p>
  <p>Last reviewed ${date}.</p>
</footer>
${script}
</body>
</html>
`;

const addBox = (heading, title) => `
<section class="add wrap" aria-labelledby="add-h">
  <h2 id="add-h">${heading}</h2>
  <div>
    <p>We list groups that are open to new members and whose organizers are happy to be found here. Private chats and personal contact details stay off the site.</p>
    ${repo ? `<p><a class="button" href="${esc(issue(title))}">Suggest a group</a></p>` : ''}
  </div>
</section>`;

const src = b => `<a class="src" href="${url(b.url)}" rel="noopener">${esc(b.source)}</a>`;
const sidebar = `<aside class="side" aria-labelledby="side-h"><h2 id="side-h">Where international bodies stand</h2><ul>${bodies.map((b, i) => `<li><details name="body"${i ? '' : ' open'}><summary>${esc(b.name)}</summary><div class="body"><p>${esc(b.position)}</p><p>${esc(b.latest)} ${src(b)}</p></div></details></li>`).join('')}</ul></aside>`;
const table = `<section class="bodies wrap" aria-labelledby="bodies-h"><h2 id="bodies-h">Where international bodies stand</h2><p class="intro">What each body wants, what force its work carries, and what happened most recently.</p><table><thead><tr><th scope="col">Body</th><th scope="col">Force</th><th scope="col">Position</th><th scope="col">Latest</th></tr></thead><tbody>${bodies.map(b => `<tr><th scope="row">${esc(b.name)}</th><td class="st">${esc(b.status)}</td><td class="po">${esc(b.position)}</td><td>${esc(b.latest)} ${src(b)}</td></tr>`).join('')}</tbody></table></section>`;
const tabsTop = `<div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="true" aria-controls="p-countries">Countries</button><button type="button" role="tab" aria-selected="false" aria-controls="p-bodies" data-bodies="1">International bodies</button></div>`;
const bodyPanel = `<div id="p-bodies" role="tabpanel" hidden><ul class="blist">${bodies.map(b => `<li><button type="button" aria-expanded="false"${b.members ? ` data-members="${b.members}" data-view="${b.view}"` : ''}><b>${esc(b.name)}</b><span>${esc(b.status)}</span></button><div class="detail" hidden><p>${esc(b.position)}</p><p>${esc(b.latest)} ${src(b)}</p></div></li>`).join('')}</ul></div>`;

const home = page({
  title: `${site.name}: AI safety groups by country`,
  description: 'Find public group chats and organizations for people interested in AI safety, organized by country.',
  root: './', path: '',
  script: `<script type="application/json" id="countries">${JSON.stringify(countries.map(c => ({ slug: c.slug, name: c.name, mapId: c.mapId, pin: c.pin }))).replace(/</g, '\\u003c')}</script>
<script src="./globe.js" defer></script>`,
  body: `
<div class="hero">
  <header class="top wrap"><a class="brand" href="./">${esc(site.name)}</a></header>
  <main id="main" class="hero-grid wrap">
    <div class="pitch">
      <h1>Find AI safety groups in your country</h1>
      <p class="lede">A public directory of group chats and organizations for people who work on AI safety or want to. Each country page also covers local AI law, computing power and diplomacy.</p>
      ${opt === 'c' ? tabsTop : ''}
      <nav aria-label="Countries" id="p-countries"${opt === 'c' ? ' role="tabpanel"' : ''}>
        <ul class="index">
          ${countries.map(c => `<li><a href="./${c.slug}/" data-slug="${c.slug}"><span class="n">${esc(c.name)}${c.native ? ` <span lang="${c.lang}" class="native">${esc(c.native)}</span>` : ''}</span><span class="c">${groupCount(c.groups.length)}</span></a></li>`).join('\n          ')}
        </ul>
      </nav>
      ${opt === 'c' ? bodyPanel : ''}
    </div>
    <div class="globe" id="globe" hidden>
      <div class="stage">
        <canvas aria-hidden="true"></canvas>
        <div class="pins" aria-hidden="true"></div>
      </div>
      <div class="controls">
        <p class="status" role="status">Drag to turn. Choose a yellow country to open its page.</p>
        <div class="turn">
          <button type="button" data-turn="-40" aria-label="Turn globe west"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6"/></svg></button>
          <button type="button" data-turn="40" aria-label="Turn globe east"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7.5 4 6 6-6 6"/></svg></button>
        </div>
      </div>
    </div>
    ${opt === 'a' ? sidebar : ''}
  </main>
</div>
${opt === 'b' ? table : ''}
<section class="online wrap" aria-labelledby="online-h">
  <h2 id="online-h">No page for your country yet?</h2>
  <div>
    <p>These communities meet online and welcome people from anywhere.</p>
    <ul class="rows">
      ${site.online.map(g => `<li><h3>${esc(g.name)}</h3><p>${esc(g.about)}</p><p><a href="${url(g.link.url)}" rel="noopener">${esc(g.link.label)}</a></p></li>`).join('\n      ')}
    </ul>
  </div>
</section>
${addBox('Know a group we should list?', 'Add a group: ')}`
});

const facts = (id, heading, items) => `
<section class="block wrap" id="${id}" aria-labelledby="${id}-h">
  <h2 id="${id}-h">${heading}</h2>
  <ul class="facts">
    ${items.map(i => `<li>${esc(i.text)} <a class="src" href="${url(i.url)}" rel="noopener">${esc(i.source)}</a></li>`).join('\n    ')}
  </ul>
</section>`;

const country = c => page({
  title: `AI safety in ${c.the ? 'the ' : ''}${c.name}: groups, policy and compute`,
  description: c.intro, root: '../', path: `${c.slug}/`,
  body: `
<div class="hero small">
  <header class="top wrap"><a class="brand" href="../">${esc(site.name)}</a><a href="../">All countries</a></header>
  <div class="wrap title">
    <h1>${esc(c.name)}${c.native ? ` <span lang="${c.lang}" class="native">${esc(c.native)}</span>` : ''}</h1>
    <p class="lede">${esc(c.intro)}</p>
    <nav aria-label="On this page"><ul class="jump"><li><a href="#groups">Groups</a></li><li><a href="#policy">Laws and policy</a></li><li><a href="#compute">Compute</a></li><li><a href="#diplomacy">Diplomacy</a></li></ul></nav>
  </div>
</div>
<main id="main">
<section class="block wrap" id="groups" aria-labelledby="groups-h">
  <h2 id="groups-h">Groups and organizations</h2>
  <ul class="rows">
    ${c.groups.map(g => `<li><h3>${esc(g.name)}</h3><p class="meta">${esc(g.kind)}, ${esc(g.place)}</p><p>${esc(g.about)}</p><p class="links">${g.links.map(l => `<a href="${url(l.url)}" rel="noopener">${esc(l.label)}</a>`).join(' ')}</p></li>`).join('\n    ')}
  </ul>
</section>
${facts('policy', 'AI laws and policy', c.policy)}
${facts('compute', 'Compute and data centers', c.compute)}
${facts('diplomacy', 'Treaties and diplomacy', c.diplomacy)}
${addBox(`Missing a group in ${c.the ? 'the ' : ''}${esc(c.name)}?`, `Add a group (${c.name}): `)}
</main>`
});

const notFound = page({
  title: `Page not found: ${site.name}`, description: 'This page does not exist.', root: '/', path: '404.html',
  body: `<div class="hero small"><header class="top wrap"><a class="brand" href="/">${esc(site.name)}</a></header><main id="main" class="wrap title"><h1>There is no page here</h1><p class="lede">The country may not be listed yet. <a href="/">See all countries</a>.</p></main></div>`
});

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);
writeFileSync(OUT + '/index.html', home);
writeFileSync(OUT + '/404.html', notFound);
for (const c of countries) { mkdirSync(`${OUT}/${c.slug}`); writeFileSync(`${OUT}/${c.slug}/index.html`, country(c)); }
writeFileSync(OUT + '/robots.txt', `User-agent: *\nAllow: /\nSitemap: https://${site.domain}/sitemap.xml\n`);
writeFileSync(OUT + '/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...countries.map(c => c.slug + '/')].map(p => `<url><loc>https://${site.domain}/${p}</loc></url>`).join('')}</urlset>\n`);
copyFileSync('src/style.css', OUT + '/style.css');
copyFileSync('src/favicon.svg', OUT + '/favicon.svg');
copyFileSync('node_modules/@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2', OUT + '/font.woff2');
await build({ entryPoints: ['src/globe.js'], bundle: true, minify: true, outfile: OUT + '/globe.js', target: 'es2020', loader: { '.json': 'json' } });
console.log(`Built ${countries.length} country pages into dist/`);
