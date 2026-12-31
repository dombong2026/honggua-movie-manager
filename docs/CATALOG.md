# Authorized catalog integration | ការភ្ជាប់កាតាឡុកដែលមានការអនុញ្ញាត

The desktop app opens Browse when access is active. It reads a saved provider
feed automatically; Browse, Ranking and New releases all use the same provider's
data. No licensed native catalog is embedded by default. The provider must have permission to
display titles and posters and offer direct downloads of the indicated episodes.
The GitHub reference is not a content license or a supported partner API.

## Connect a provider

1. Obtain a documented HTTPS JSON feed from the platform or a content partner
   with appropriate rights. An authorized Bambodia-hosted feed is also supported.
2. Open **Browse**. Enter the feed URL, confirm permission, and click **Connect
   catalog**. No password, API key, or signed query parameter belongs in the feed
   URL. A provider needing authentication requires a separate server-side
   integration; do not place private credentials in the desktop.
3. The saved URL is read on subsequent launches. Use **Refresh catalog** to
   refresh immediately or **Change source** to choose a different permitted feed.
   The app automatically refreshes an active catalog after its ten-minute
   freshness window. It shows a clear error if the provider is unavailable.
4. Click a title, select individual available episodes or all available episodes,
   and confirm the authorized download. Completed files are indexed in Library.
   Missing or non-downloadable episodes cannot be queued. Downloads already
   registered in Library or the queue are not duplicated.

## Browse the official Hongguo website without an API

Browse, Ranking and New releases now each provide a button that opens the
corresponding public page on https://hongguoduanju.com in an isolated window
owned by the desktop app. No API key or separate service is needed. The provider
controls the website, including its language, login and playback availability.
The second button opens the same fixed address in the system browser if the
embedded site fails. The native application remains English and Khmer.

The embedded browser has an in-memory session, sandboxed renderer, no Node
integration and no application bridge. Website popups, device permissions,
browser downloads and off-site top-level navigation are denied. It closes
when app access is revoked. It does not scrape titles, extract stream URLs,
decrypt protected content or feed website playback into the native queue.
The separate authorized catalog and direct-file download features are unchanged.
A live native Hongguo catalog requires a provider-approved feed and verification.

## JSON contract (synthetic example only)

Use HTTP status 200, Content-Type application/json, HTTPS port 443, no redirect.
JSON max 12 MiB, 5,000 titles, 1,000 episodes per title, up to 100,000 episodes
total. Stable ASCII IDs, localized titles, real provider dates/ranks. The app
sorts provider rankings rather than inventing popularity values. All dates
are UTC calendar dates in YYYY-MM-DD format.

```json
{
  "version": 1,
  "provider": "Example Authorized Provider",
  "titles": [
    {
      "id": "fictional-qa-title",
      "title": {"en": "Synthetic test title", "km": "រឿងសាកល្បង"},
      "description": {"en": "Generated test clip", "km": "វីដេអូសាកល្បង"},
      "genre": {"en": "Drama", "km": "រឿងភាគ"},
      "kind": "drama",
      "releaseDate": "2026-12-31",
      "rank": 1,
      "posterUrl": "https://media.example.org/authorized-test.png",
      "episodes": [
        {
          "number": 1,
          "title": {"en": "Episode one", "km": "ភាគទីមួយ"},
          "quality": "1080p",
          "downloadAllowed": true,
          "downloadUrl": "https://media.example.org/generated-test.mp4"
        },
        {
          "number": 2,
          "downloadAllowed": false
        }
      ]
    }
  ]
}
```

This is documentation, not an online source or a real title. Replace it with
actual **authorized** metadata. Supported kinds: movie, drama, series, animation.
Optional rank must be a positive integer or null; optional descriptions/genres
and episode titles may be omitted. Poster types: PNG, JPEG, WebP, max 2 MiB;
no SVG or HTML. Episodes with downloadAllowed true must provide a direct
downloadable video file URL, not a share page, streaming manifest, DRM key,
encrypted stream or private network URL.

Renderer receives normalized metadata and episode status but not direct
download URLs. HTTPS requests are made in the main process with public IPv4
DNS validation, size limits, abort timeout and no redirects. The catalog is
held in memory and the source URL is persisted. Provider errors may leave
previously loaded metadata visible, but new catalog-download requests fail
closed until refresh succeeds. Local downloads remain intact. The app trial
and license gates apply to all new catalog IPC and poster requests.

## QA scope

Unit tests use synthetic metadata and deterministic HTTPS responses.
The native Electron test runs the real catalog transport, IPC, selection,
download queue and library indexing on a generated silent video; it checks
duplicate prevention and saved-source recovery and that the app rejects
unlicensed operations. UI tests exercise EN/KH and multiple viewport sizes.
No copyrighted movies, provider secrets or production accounts are used.
