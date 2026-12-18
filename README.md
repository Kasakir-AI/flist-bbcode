# F-List BBCode Studio

Strictly F-List-compatible BBCode editor, any-combination style & color builder, 12-color rainbow text generator, and authentic live preview — built for [kasakir.dev](https://kasakir.dev).

## Features

- **Strict F-List BBCode Fidelity** — implements the tag set, parameter validation, and nesting rules from the [F-List BBCode Wiki](https://wiki.f-list.net/List_of_BBCode_tags) and `f-list/exported` (`CoreBBCodeParser`, `StandardBBCodeParser`, and `ChatBBCodeParser`).
- **12 Official Lowercase Colors Only** — `red`, `orange`, `yellow`, `green`, `cyan`, `blue`, `purple`, `pink`, `white`, `gray`, `brown`, `black` (never hex codes, RGB values, or uppercase color names).
- **Profiles & Forums vs. F-Chat Only Mode** — locks out profile-only tags (`[big]`, `[small]`, `[heading]`, `[left]`, `[center]`, `[right]`, `[justify]`, `[indent]`, `[quote]`, `[collapse]`, `[hr]`, `[row]`, `[col]`, `[img]`) in F-Chat mode, unlocks `[channel]` and `[session]`, displays live compatibility warnings, and offers a one-click **Strip Incompatible Tags** cleanup.
- **Any-Combination Style & Color Builder** — wraps the current selection or all text in canonical valid F-List nesting order and prevents invalid nesting (such as `[big]`/`[small]`/`[heading]` with `[sub]`/`[sup]`, or `[url]` inside `[sub]`/`[sup]`). A collapse title has `[` and `]` removed. A `[` or `]` in a URL is percent-encoded.
- **Plain Text** — removes F-List tags and common non-F-List tags such as `[size]`, including spaced forms like `[ b ]`, and leaves other brackets such as `[OOC]` and `[1]`.
- **Size and autosave** — the editor accepts 200,000 characters and the rainbow box accepts 5,000. An edit that would pass the editor limit is refused with "That edit would be too long", and the text stays put. Autosave waits briefly and, if browser storage is full, shows "Autosave is off: browser storage is full" once. Live avatar and eicon previews show at most 100 images, then the tag as text.
- **F-List Rainbow Text Generator** — 13 presets plus a custom sequence builder using strictly the 12 official lowercase colors, **Per Letter / Per Word / Compact Bands / Per Line**, **Loop / Wave / Reverse**, cycle offset slider, mode-safe extra formatting wrappers, and a live **F-Chat 50,000-byte** limit meter (messages and ads). Applying the rainbow again recolors the words and leaves existing tags in place.
- **Authentic Live F-List Preview** — switch between **Default**, **Dark**, and **Light** F-List themes (including official text outlines), click interactive `[spoiler]` and `[collapse]` elements, toggle optional live `static.f-list.net` avatars/eicons, and browse a searchable **Tag Reference** drawer.

## Development & Testing

Zero runtime dependencies and no build step required (Node ≥ 20 for tests):

```sh
npm run check   # syntax check all ES modules
npm test        # run unit tests (parser, nesting, combo builder, rainbow generator)
```

To preview locally, serve `public/` with any static HTTP server (for example `npx serve public` or `python3 -m http.server -d public 8080`).

## Deploying to kasakir.dev

Configured for `kasakir.dev` Cloudflare Workers Static Assets deployment via [`kas.json`](kas.json) (`assets: "public"`) and [`public/_headers`](public/_headers):

```sh
kas deploy              # → https://flist-bbcode.kasakir.dev
kas deploy --preview    # → https://flist-bbcode--<branch>.kasakir.dev
kas ship --public       # build/check, push to GitHub, deploy, and verify
```

## License

MIT — see [LICENSE](LICENSE).