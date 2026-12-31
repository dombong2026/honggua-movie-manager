# Honggua Movie Manager — v0.0.1

**English | ខ្មែរ** · Ton Samith · [tonsamith.com](https://tonsamith.com) · [Bambodia](https://bambodia.com)

An independently authored, Windows x64 commercial trialware edition for media
you own or have permission to manage. This candidate is separate from the
GPL edition on the main branch.

កម្មវិធីពាណិជ្ជកម្ម Windows 64-bit សម្រាប់គ្រប់គ្រងមេឌៀដែលអ្នកជាម្ចាស់ ឬមានការអនុញ្ញាត។
កំណែនេះដាច់ដោយឡែកពីកំណែ GPL នៅសាខា main។

## Access model | សិទ្ធិប្រើប្រាស់
- Accept the bilingual owner-confirmed EULA draft to begin a seven-day (168-hour) trial.
- During the trial: authorized local media import, searchable library,
  folder scanning, collections/categories/episode numbers, watch status, filtered range selection,
  batch public HTTPS downloads with filename presets, queue pause/retry, collection playback and
  saved positions, ordered FFmpeg merging, MP4 conversion, processing history.
- After trial: protected media operations are locked in the main process.
  The user may still change language/theme, review terms, or open the
  existing download directory. Purchase opens Bambodia hosted checkout. Activation requires a server-verified
  eligible license. This integration QA build is not approved for commercial sale.
- Bambodia handles account, checkout and paid license issuance; this
  application never takes payment card details.
- Paid activation is specific to the configured official product and random
  installation ID. Verified access expires after at most six hours without a
  new successful verification. An explicit server rejection revokes the grant.
- Windows OS-encrypted trial and credentials persist across ordinary restarts
  and uninstall/reinstall retaining application data. Two copies detect or
  recover ordinary corruption. A high-water clock and monotonic elapsed time
  deter ordinary clock rollback. The private integration QA installer still uses local trial state for testing while staging is unavailable. The server-required mode implements signed 24-hour leases and the same seven-day initial date across clean app profiles on the same Windows installation. It fails closed without signed authorization; no local fallback. The Bambodia server branch and client must be configured together before staging or production. This is not hardware attestation.
- Expiration never deletes user media. Separate user-data directory and
  app ID prevent interference with the GPL edition.

## Catalog discovery | ការរុករកកាតាឡុក
The Browse, Ranking and New Releases views offer direct access to the corresponding
public Hongguo website in a sandboxed, isolated window (or the system browser),
without an API or separate service. The website retains its own language and
access rules. These views also automatically synchronize a saved
authorized provider feed. Search by title or ID, filter by kind and genre,
view the supplied poster and episode list, and queue explicitly permitted
episodes. Downloaded episodes are indexed in the local Library.
See [provider configuration and JSON contract](docs/CATALOG.md).
No licensed native Hongguo download feed is configured or verified; software source rights do
not grant content-download rights. The production listing is still private.

## Build & QA | ការបង្កើត និងធ្វើតេស្ត
Install Node.js 24 and FFmpeg/FFprobe. FFmpeg is NOT bundled. Use trusted
FFmpeg in PATH or choose ffmpeg.exe in Settings. The app detects FFmpeg and links to its official download instructions. Windows x64 is the target platform.

```sh
npm ci
npm run check
npx playwright install chromium
npm run test:ui
npm run test:desktop
npm run build:win -- --publish never
```

Tests use generated synthetic clips. The Windows candidate workflow first runs the actual pinned Bambodia Laravel server trial and checkout, verified simulated Stripe payment, fulfillment, and device licensing in a disposable database for product 210372609. It requires sanitized server responses for Windows native and installed-app QA, without real charges or merchant credentials. See [Bambodia integration and sandbox](docs/BAMBODIA.md). Native QA uses a separate
test launcher to control time; only on Linux it substitutes test encryption. Device endpoint responses are simulated in isolated QA, including requests made by the installed app.
Windows QA uses actual Electron OS encryption. The launcher is excluded
from the installer; there is no production clock override/test unlock switch.

## Commercial launch gates | លក្ខខណ្ឌចេញផ្សាយ
**This candidate is not ready for commercial sale.** The developer must:
1. The official Bambodia product ID 210372609 is pinned in
   `src/commercial-config.json`. Confirm listing publication and approved downloadable release; do not sell
   until the complete production flow has been independently verified. The desktop renderer cannot change the ID.
2. Verify hosted checkout and live activate/validate/deactivate/revocation,
   using authorized test licenses and the intended Bambodia plan.
3. Deploy the implemented server-authoritative trial to isolated staging and verify reinstalls, expiry,
   offline behavior, privacy and abuse controls in a private staging environment.
4. Obtain legal review of the bilingual owner-confirmed EULA draft, verify ownership of
   original source and third-party license compliance, and complete checkout terms.
5. Windows Authenticode signing is deferred by owner instruction. Test the installer on target hardware and disclose unsigned distribution; the deferment does not waive the marketplace scan/rights review.
6. Move commercial development to a private repository before sensitive
   commercial source or configuration is added. The current branch is public
   at the owner's express instruction; no keys, credentials or secrets are stored.

No changes to production payment settings, Bambodia main code, the GPL branch or existing customer records were performed. The Bambodia trial implementation is on a separate branch.
No release publication or auto-update is enabled.

## License and source provenance | អាជ្ញាបណ្ណ និងប្រភព
The commercial edition uses independently authored pre-upstream application
files from the project's prior original implementation (commit
`dbefb34f93c1a55ae47d39180744d13a8f2edd1b`), not source copied from
hongguo-downloader. Newly authored trial, access, UI and integration code
is specific to this edition. The existing GPL grants cannot be revoked.
See [LICENSE](LICENSE) (proposed proprietary EULA), [NOTICE](NOTICE), and
[third-party notices](THIRD-PARTY-NOTICES.md). Existing public GPL copies
and the main branch remain GPL; prior grants are not superseded.
