# Honggua Movie Manager v0.0.1

**English | ខ្មែរ**

A GPL-3.0-compliant adapted Windows desktop media manager for files you own or are authorized to download. Maintained by **Ton Samith** · [tonsamith.com](https://tonsamith.com) · [Bambodia](https://bambodia.com).

កម្មវិធីកុំព្យូទ័រ Windows សម្រាប់គ្រប់គ្រងឯកសារមេឌៀដែលអ្នកជាម្ចាស់ ឬមានការអនុញ្ញាតឱ្យទាញយក។ អ្នកថែទាំ៖ **Ton Samith**។

## Features | មុខងារ

- Original browse-grid UI, category/genre filtering, local media import, collection search and episode drawer — រូបរាងរកមើលដើម តម្រងប្រភេទ នាំចូលមេឌៀ ស្វែងរកបណ្តុំ និងផ្ទាំងភាគ។
- Numbered episode selections, quick first/last selections, invert, range and batch queue — ជ្រើសលេខភាគ ជ្រើសដំបូង/ចុង បញ្ច្រាស ចន្លោះ និងជួរទាញយកជាក្រុម។
- Batch authorized direct HTTPS downloads with concurrency, pause, retry and progress — ទាញយកតំណ HTTPS ផ្ទាល់ជាក្រុម ផ្អាក បន្ត និងបង្ហាញវឌ្ឍនភាព។
- Built-in local playback, collection picker, episode grid, next/previous, saved position and compatibility mode — ចាក់មេឌៀ បញ្ជីចាក់ ចាក់បន្ត និងចងចាំទីតាំងចាក់។
- FFmpeg fast concatenation, merge history and H.264 conversion for compatible clips — បញ្ចូលវីដេអូ និងបម្លែងទៅ H.264 សម្រាប់ឯកសារដែលសមគ្នា។
- Catalog removal that preserves imported originals; explicit trash for owned downloads/exports — ដកធាតុពីបណ្ណាល័យដោយរក្សាឯកសារដើម និងផ្លាស់ឯកសារដែលបានទាញយកទៅធុងសំរាម។
- English and Khmer interface, light and dark themes — ភាសាអង់គ្លេស និងខ្មែរ ជាមួយរូបរាងភ្លឺ និងងងឹត។
- Browser-hosted Bambodia checkout and optional desktop service entitlement activation/verification — ទូទាត់តាម Bambodia និងផ្ទៀងផ្ទាត់សិទ្ធិសេវាបន្ថែម។

This edition imports the GPL upstream stylesheet and icons, and adapts the original screen layouts for authorized media. See [upstream migration record](docs/UPSTREAM-MIGRATION.md) for the exact imported and replaced modules. It does **not** include protected-platform browsing, decryption, scraping, key extraction, artificial engagement or repost automation. It is not affiliated with the original video platform. Media rights remain with the relevant owners.

កម្មវិធីនេះកែសម្រួលពីគម្រោង GPL ដើម សម្រាប់មេឌៀដែលមានការអនុញ្ញាត។ មិនមានមុខងាររំលងប្រព័ន្ធការពារ ទាញយកទិន្នន័យដោយគ្មានសិទ្ធិ ឬបង្កើនចំនួនទស្សនាសិប្បនិម្មិតទេ។

## Development | ការអភិវឌ្ឍ

Install Node.js 24 and npm. Install FFmpeg/FFprobe from a trusted distribution and put them on PATH, or set HONGGUA_FFMPEG to the absolute executable path.

```sh
npm ci
npm start
npm run check
npx playwright install chromium
npm run test:ui
npm run test:desktop
npm run build:win -- --publish never
```

ដំឡើង Node.js 24, npm និង FFmpeg/FFprobe ជាមុន។ ដំណើរការពាក្យបញ្ជាខាងលើ ដើម្បីសាកល្បង និងបង្កើតកម្មវិធីដំឡើងសម្រាប់ Windows x64។

- Desktop smoke test requires a usable graphical Electron runtime (or Linux headless Ozone with platform support).
- Fast merge requires matching codecs/stream layouts; conversion requires compatible streams. The app does not overwrite an existing output.
- Direct download must have a supported media extension, public HTTPS host and media response content type. Redirects and private network addresses are rejected. Paused jobs restart from the beginning. NTFS is recommended for the download directory.
- FFmpeg is not bundled; it is installed separately. Browser codec availability varies by platform.
- Application state is stored under Electron userData; activation credentials are handled separately with OS-backed encryption.

## Bambodia

The app uses the existing verified API contract from the Bambodia Laravel repository, not a fabricated payment endpoint. Enter the actual nine-digit published listing ID in Marketplace, then use hosted checkout. Payment options are controlled by Bambodia. No card data or payment secret is processed by this desktop application.

The GPL application remains usable without purchase or activation. Activation only verifies eligibility for optional separate services, not permission to run or redistribute this software. See [integration notes](docs/BAMBODIA.md). No live purchase or activation is claimed until tested against a published listing and authorized test license.

## Release status | ស្ថានភាពចេញផ្សាយ

v0.0.1 is a development candidate. CI audits the pinned dependency tree, builds a Windows installer and stores it as a test artifact only after checks. No automatic publication or unsigned auto-updater is enabled. A generated installer can be tested from the Actions artifact associated with its exact source commit. Release requires target Windows installer QA, signing and verification of the actual Bambodia listing.

## License | អាជ្ញាបណ្ណ

GPL-3.0-only. See [LICENSE](LICENSE), [NOTICE](NOTICE), and [third-party notices](THIRD-PARTY-NOTICES.md). GPL redistribution, modification, source availability and other rights are preserved. Paid optional services do not restrict those rights.
