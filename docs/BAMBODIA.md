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
A credential-free production route probe is independent of those deterministic
tests. It cannot certify a successful purchase, license issuance, or activation.

Before selling: confirm published listing and approved Windows ZIP release,
correct active license definition, clean malware scan and rights review;
use an authorized test buyer/payment sandbox to complete checkout and validate
the issued key on the actual installed app; verify revocation and deactivation,
finalize EULA, sign and verify the installer, and deploy/verify the private
server-authoritative trial if required. The current local trial persists across
ordinary reinstalls preserving the profile but is not server-enforced against
profile deletion or OS reinstallation. No secrets, actual buyer keys or signing
material belong in the public repository, artifacts, chat, or CI logs.
