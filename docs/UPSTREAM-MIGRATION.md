# Upstream migration | ការផ្ទេរកូដប្រភព
Source: https://github.com/zhenyong97/hongguo-downloader
Inspected upstream tree: 85e024dba5e4187fbbc20ddcb173ba367a9840d7.
GPL-3.0; original upstream notice credits 327044572/hongguo-downloader.

## Exact original files | ឯកសារដើម
The eight original code files below are retained byte-for-byte (Git blob SHA):
- `src/index.css` — `784ca2edcabd71e2e31edbabd988006d93af94a3`
- `src/main.jsx` — `47742c1b1d9f51a2f7974d5d5b25e64c81c33afa`
- `src/components/Browse.css` — `bccb534cde473ea9903037d08f59bc7c7fb15d27`
- `src/components/DownloadManager.css` — `33e68a66a7d3fb7a3404f238bc41ba26cea6b491`
- `src/components/HongguoDownload.css` — `9e13f5c4f9fdc69d22dcb59b4d468e8915ea14c6`
- `src/components/Player.css` — `461efe7386f53770012ada70e0ab4f54990b1b51`
- `src/components/Settings.css` — `4d73d7e8fe11036917d39a628abd0f7cb58aeca6`
- `src/components/icons.jsx` — `e208d19bcebe7698995f797ed5baee3c13dbf793`

Original LICENSE retained; NOTICE and third-party notices archived unmodified
in docs/upstream, included in the installed product. Original source comments
and legal notices are intentionally not translated or stripped.

## Adapted modules | ម៉ូឌុលដែលបានកែសម្រួល
- App.jsx: original sidebar/main shell, branding and navigation; EN/KM.
- Browse.jsx: original category/genre tabs, pagination, cover grid, detail drawer
  and numbered episode selection. Catalog contains owned or authorized media only.
- HongguoDownload.jsx and SearchPanel.jsx: original search/direct-link tabs,
  series details, numbered episode selection and batch controls. Search is local
  catalog search; direct HTTPS links require explicit authorization.
- DownloadManager.jsx: original status summary, task cards, pause/retry, progress,
  multi-selection and merge activity. Ordered local merges.
- Player.jsx: original collection picker, episode grid and video stage;
  native player, resume, autoplay, missing-episode download, compatibility
  transcode, explicit recycle and optional owned-only auto-recycle.
- Settings.jsx: original settings cards, folder choice, name presets, 1–10
  concurrent jobs; language, theme, compatibility cache and Bambodia.
- Local generic helpers: byte-size formatter, episode range and batch selection
  adapted; geometry and visual tokens retained. Additional responsive/Khmer CSS.
- Main process, preload and store are secure authorized-media implementations,
  not unmodified upstream main.js/preload.js/src/native/hongguo.js/src/store.js.
- New modern pinned build scripts, NSIS, tests, licenses and original branding
  attribution. Windows candidate tested using a separate CI FFmpeg installation.

## Intentional differences | ភាពខុសគ្នា
No protected-platform API integration, embedded sniffing browser, protection
bypass/decryption, artificial traffic/view counts, account automation,
unlicensed screenshots/movie artwork, or copied platform credentials.
Direct links reject redirects, private hosts and non-media responses. Playback
requires a local imported or successfully downloaded file; no upstream
protected online streaming or progressive playback during download.
No custom proxy or upstream promotional/external launch features.
No upstream compiled binaries, brand icon, outdated dependency tree or
platform-specific build utilities. Separate installed FFmpeg is required for
merge and compatibility transcode; no unverified FFmpeg redistribution.
Metadata and labels entered by users remain their original text; built-in
visible UI strings are English and Khmer only.
Bambodia hosted payment and separately verified optional service entitlement
do not gate GPL application functions. Live listing ID and authorized
production test credentials are not configured.
