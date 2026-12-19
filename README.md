# internationalsafety.ai

A directory of public AI safety groups, organized by country. The homepage has a globe that opens each country's page.

## Put it online

The site runs on Cloudflare Workers, which rebuilds it on every push.

1. In `wrangler.jsonc`, set `name` to your Worker's exact name in the Cloudflare dashboard. The build fails if they differ.
2. Push these files to the root of the repository, on the branch the Worker builds from.
3. In the Worker's build settings, keep the deploy command as `npx wrangler deploy`. It also builds the site, so the build command can stay empty.
4. Add `internationalsafety.ai` to the Worker as a custom domain.

To show the "Suggest a group" buttons, set `repo` in `data/site.json` to `owner/name`. They open a GitHub issue form, so the repository must be public.

## Preview on your computer

You need Node 22 or later.

    npm install
    npm run dev

Then open http://localhost:4321.

## Add or edit a country

Each country is one file in `data/countries/`. Copy an existing file and change the values. The page, globe pin, homepage list and sitemap update on the next build.

- `slug`: the page address, so `japan` becomes `/japan/`
- `mapId`: the country's three-digit ISO 3166-1 number, which colors it on the globe (Japan is `392`)
- `pin`: longitude, then latitude
- `native` and `lang`: the local name and its language code, or leave `native` empty
- `the`: set to `true` for names that take "the", such as the United States
- `groups`, `policy`, `compute`, `diplomacy`: the lists shown on the page

Very small countries, such as Singapore, have no shape on this map but still get a pin.

To remove a country, delete its file. After checking the links, update `checked` in `data/site.json`.

## Edit the international bodies

They are in `data/bodies.json`. To change who belongs to a body, edit `members` (country names as the map spells them) and update `count` to match. The build stops if a name isn't recognized or the count is off. The UN list is worked out in `members.mjs`.

When membership alone would mislead, add `split` to sort countries by where they really stand, each with its own color: `own` (full member or signatory), `via` (through the EU), `no` (member that has not signed) and `out` (signed or follows, but not a member). `note` is the disclaimer shown under the color key. The Council of Europe entry uses all four.
