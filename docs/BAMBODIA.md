# Bambodia licensing — Honggua Movie Manager

Product name: **Honggua Movie Manager**  
Bambodia public product ID: **210372609**

## Integration QA build (not a public sales release)

The desktop client uses Bambodia's official hosted checkout and desktop device
API. The product ID is pinned in the build and cannot be changed in the UI.
Bambodia decides whether the listing, release, buyer and payment qualify for
checkout and license issuance. The app does not accept payment data or mint
licenses. The integration QA build enables the actual endpoints for authorized
testing, but is not approved for sale or customer distribution.

1. Accept the bundled bilingual agreement. The local 168-hour trial begins once.
2. In License & billing, choose Purchase license, which opens
   https://bambodia.com/account/orders/new/210372609 in the browser.
3. Sign in as the buyer. Review the real price, tier and payment terms. Only
   verified payment (or explicitly authorized complimentary entitlement) can
   produce an eligible license. Seller accounts cannot purchase their own items.
4. Open https://bambodia.com/account/licenses, reveal the eligible product key
   privately, and paste it in the protected license field in the app.
5. Activation must return HTTP 200, valid=true, status=activated, matching
   product ID, supported tier and a positive check interval. The API uses
   Authorization: Bearer, X-Bambodia-Product and X-Bambodia-Installation-Key.
   Subsequent server validation and deactivation use the device routes; no
   redirects or other hosts receive the credentials.
6. The app stores the key and the random installation ID using OS protection.
   If activation is ambiguous, the saved encrypted key can be retried
   idempotently. A device-slot conflict, explicit denial or invalid format
   permits correction; a throttled response backs off. Offline access uses only
   an existing verified lease for at most 6 hours, and a definitive denial
   invalidates paid access immediately. Deactivation releases the slot;
   neither expiration nor deactivation removes user files.

## QA and launch gates

Automated tests use exact API response fixtures and synthetic media; no live
customer license or payment credential is stored or charged. The Windows
installer is tested with fresh-profile onboarding and device requests at its
actual renderer/IPC/client/storage boundary using simulated HTTPS responses.
An isolated server test does not certify a successful hosted payment or production license issuance. The production listing and provider remain separate launch gates.

Before selling: confirm published listing and approved Windows ZIP release,
correct active license definition, clean malware scan and rights review;
use an authorized test buyer/payment sandbox to complete checkout and validate
the issued key on the actual installed app; verify revocation and deactivation,
obtain legal approval for the owner-confirmed bilingual EULA, and deploy/verify the private
server-authoritative trial if required. The delivered local QA trial persists across
ordinary reinstalls preserving the profile but is not server-enforced against
profile deletion or OS reinstallation. No secrets, actual buyer keys or signing
material belong in the public repository, artifacts, chat, or CI logs.

## Repeatable, isolated payment sandbox

The Windows candidate workflow checks out Bambodia Laravel at immutable
commit `cd8a76b113e33a530cc413ddf9e0628abde7e8c5`. It creates a temporary
SQLite in-memory database and isolated file storage with synthetic actors,
product ID 210372609, USD 25.00 Regular License, version 0.0.1 and Windows x64.
No production environment, payment credentials, real licenses, or customer
records are used. Stripe transport is simulated, not connected to Stripe's
hosted test environment. The application verifies the webhook signature,
amount, currency and order binding, fulfills only verified payment, and
enforces idempotent single fulfillment and device slots. A sanitized report
from the actual API responses is required by the desktop and installed-app
tests. Test scripts and evidence are excluded from the installer.

For a genuine hosted payment sandbox, provision a separate HTTPS Bambodia
staging deployment with a new database, APP_KEY, storage, cache and queues.
Use a separate test-only buyer and seller, a test-only product with this public
ID (in the staging database only), Stripe test credentials and corresponding
test webhook endpoint/signing secret configured privately, or officially
supported test Bakong credentials. Keep live gateways disabled; never change
global production payment mode or reuse production buyer records. Verify
payment, fulfillment and activation from the staging host before promoting
any build. The current production client is pinned to bambodia.com; use a
separately labeled, explicitly allowlisted staging QA build to reach the
staging host, keeping customer builds pinned to production. Do not trust
an arbitrary endpoint supplied in settings or paste secret keys into chat.

## Marketplace draft checklist

- Exact display title: Honggua Movie Manager; author Ton Samith.
- Public ID: 210372609; product version 0.0.1; Windows x64; Regular License.
- Preserve the existing price; confirm USD 25.00 with listing owner before sale.
- Required static preview plus product description, support/contact information,
  trial disclosure, and approved bilingual EULA.
- Prepare a ZIP containing the final approved Setup.exe, SHA-256 manifest,
  license and third-party notices; obtain a clean malware scan. Windows Authenticode signing is deferred by the owner; disclose unsigned distribution.
- Record rights provenance and evidence based on actual review; upload the final
  immutable release, obtain administrative approval, verify sandbox and then
  publish only after all launch gates pass. The integration candidate
  is not the approved original product, independent of signing status.


## Server-authoritative trial mode and hosted staging handoff

The additive Bambodia branch `honggua-trial-api-v0.0.1` supplies an opt-in API
and migration, plus a real Laravel feature test. It does not change existing
payment processing, checkout or license behavior. The Windows client uses
a hashed MachineGuid, signed Ed25519 tokens, twenty-four-hour offline leases,
server-recorded seven-day start and end, and existing encrypted paid access.
A server-mode build has no local fallback. An unavailable service locks trial
features and offers a bilingual retry or paid activation. Existing media is not
deleted; a clean app profile receives the original server expiry.

See the full [Bambodia staging deployment instructions](https://github.com/bambodia168-sys/bambodialaravel/blob/honggua-trial-api-v0.0.1/docs/honggua-trial-staging.md).
No hosted staging instance is configured yet. In a disposable source checkout,
after setting up the separate HTTPS host and deploying the server branch:

1. Export the staging Ed25519 **public** key as SPKI PEM. Keep all secret keys
   and the device pepper only in the protected staging environment.
2. Run `node scripts/configure-staging.cjs https://YOUR-AUTHORIZED-STAGING-HOST public-key.pem`.
   The resulting stage build has a distinct Windows installer app ID/profile and
   artifact name; checkout, trial, validation and deactivation use that pinned HTTPS
   staging origin. Never use a production key or modify the production gateway mode.
3. Run `npm run check` and build with `npm run build:win -- --publish never`.
   Use an authorized dedicated test buyer on staging and the provider's test
   checkout; verify actual receipt, order, entitlement, device activation,
   refresh, deactivation, refund/revocation and a fresh profile after seven days.
4. After staging approval, create a new production configuration with the actual
   Bambodia production public key and the `production` channel pinned to
   `https://bambodia.com`, never a staging key. Publish only after marketplace
   rights/scan approvals and owner/legal review. Signing is deferred, not
   represented as performed. The existing downloadable local QA installer is
   deliberately not the production build.

CI checks actual Laravel trial signatures against Node verification and packages
a separate server-mode executable with an ephemeral test public key. It uses
synthetic signed HTTPS responses and the actual Windows registry-derived
fingerprint; the CI-only package and private test key are deleted. The published
Actions artifact is a private-use local QA installer, with redacted sandbox
reports only. Neither a test signing secret nor fixture code is installed.
