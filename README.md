# NickB926's Valenced plugins

My Kettu plugins, ported to [Valenced](https://valenced.app/).

## Install

In Discord: **Settings → Valenced → Plugins → [+]**, add this repository:

```
https://nickb926.github.io/valenced-plugins/index.json
```

Then install the plugins you want from it. Updates come through the same repository.

## Plugins

| Plugin | What it does |
| --- | --- |
| **Instagram Embed Fix** | Rewrites instagram.com links you send to your embed server (default `instaview-embed.vercel.app`, changeable in settings) so they show proper previews. |
| **Hide Chat Buttons** | Hides the gift button, the microphone (voice message) button, custom typing indicators and call buttons at the top of DMs and on profiles, and Quest banners. Each can be switched back on in settings. |
| **Clean Channel Names** | Shows channel names in Discord's normal font and removes emojis and decorations (💬・𝓰𝓮𝓷𝓮𝓻𝓪𝓵 → general). Only changes what you see. |
| **Full Quality Images** | Long-press a server or user → "View server icon / banner / avatar" opens it in full quality (4096px, animated if it is). Needs the community "action sheet patcher" library. |
| **Toast Fix** | Converts old-style pop-ups to the format newer Discord (359+) expects, so code that still uses the old format doesn't crash the app. |
| **Free Stickers** | Unlocks every sticker in the picker. Stickers you couldn't normally send are posted as an image link (shows as a picture in chat). Animated Lottie stickers can't be sent this way. |
| **Themes+ Loader** | Loads a Kettu/Vendetta theme from its link the way Kettu did: translates old color names for new Discord, fixes GitHub image links, and applies its Themes+ icon colors. |
| **AutoCompress** | Keeps uploads under a size limit (default 20MB). Oversized files go to [Gofile](https://gofile.io) with a progress bar, and the link is posted in chat. Blocks Discord's file size pop-up. |

Valenced's own *Better Chat Buttons* plugin also hides the gift/mic buttons, so you don't need both.

## Building

```sh
bun install
bun run release        # build → dist/pool/<id>@<version>.zip + dist/index.json
bun run serve          # test the repository on your phone over the LAN
```

Pushing to `main` builds and publishes everything to GitHub Pages (`.github/workflows/deploy.yml`).
Bump a plugin's `version` in its `manifest.json` to ship an update.

AutoCompress keeps its original logic; `plugins/auto-compress/js/kettu.ts` maps the Kettu APIs it used
(`findByProps`, `instead`/`before`, `storage`, `showToast`) onto Valenced.

## Themes

**Tipsy Halo** (plum night, rosé pink, champagne gold). Install the community **Legacy Themes** plugin, then import:

```
https://nickb926.github.io/valenced-plugins/themes/tipsy-halo.json
```

**Ataraxia** (by ft.vodka): paste its link into **Themes+ Loader** and pick it under Appearance; import the font pack below in Legacy Themes for its fonts.

```
https://nickb926.github.io/valenced-plugins/themes/ataraxia-fonts.json
```
