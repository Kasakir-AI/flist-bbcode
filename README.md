# F-List BBCode Studio

Write F-List BBCode with a live preview and rainbow text. Use it at [flist-bbcode.kasakir.dev](https://flist-bbcode.kasakir.dev).

## Features

- **Profiles, forums, and F-Chat.** Profile mode and F-Chat mode follow the tag set, parameter checks, and nesting rules from the [F-List BBCode Wiki](https://wiki.f-list.net/List_of_BBCode_tags) and `f-list/exported` (`CoreBBCodeParser`, `StandardBBCodeParser`, and `ChatBBCodeParser`). F-Chat mode locks profile-only tags (`[big]`, `[small]`, `[heading]`, `[left]`, `[center]`, `[right]`, `[justify]`, `[indent]`, `[quote]`, `[collapse]`, `[hr]`, `[row]`, `[col]`, `[img]`) and unlocks `[channel]` and `[session]`.
- **12 lowercase colors.** `red`, `orange`, `yellow`, `green`, `cyan`, `blue`, `purple`, `pink`, `white`, `gray`, `brown`, `black`. Hex codes, RGB values, and uppercase names are rejected.
- **Style builder.** Wrap the selection or all text in a valid nesting order. The builder blocks combinations F-List rejects, such as `[big]`, `[small]`, or `[heading]` with `[sub]` or `[sup]`, and `[url]` inside `[sub]` or `[sup]`. A collapse title has `[` and `]` removed. A `[` or `]` in a URL is percent-encoded.
- **Templates.** Starter layouts for a profile, a character sheet, writing preferences, lore, columns, art credits, relationships, a character hub, an update log, and F-Chat ads. Choosing one switches to the mode that template uses.
- **Share link.** Copy a link that holds the BBCode in the address hash. Opening it loads that text. The hash stays in the browser, so the BBCode is not sent to a server. A link cannot turn live avatars or eicons on.
- **Phone layout.** On a narrow screen the formatter shows either the editor or the preview, with a switch at the bottom. The style builder starts folded so the editor is on the first screen.
- **Plain text.** Removes F-List tags and common non-F-List tags such as `[size]`, including spaced forms like `[ b ]`, and leaves other brackets such as `[OOC]` and `[1]`.
- **Size and autosave.** The editor accepts 200,000 characters and the rainbow box accepts 5,000. An edit that would pass the editor limit is refused with "That edit would be too long", and the text stays put. Autosave waits briefly and, if browser storage is full, shows "Autosave is off: browser storage is full" once. Live avatar and eicon previews show at most 100 images, then the tag as text.
- **Rainbow text.** 13 presets plus a sequence you build from the 12 lowercase colors. Per letter, per word, compact bands, or per line. Loop, wave, or reverse, with a cycle offset. Applying the rainbow again recolors the words and leaves existing tags in place. A meter shows the 50,000-byte F-Chat limit for messages and ads.
- **Live preview.** Default, dark, and light themes, including the text outlines. Click `[spoiler]` and `[collapse]`. Turn on live `static.f-list.net` avatars and eicons when you want them. A tag reference drawer is searchable.

## Development and testing

No runtime dependencies and no build step (Node 20 or newer for tests):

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

MIT. See [LICENSE](LICENSE).
