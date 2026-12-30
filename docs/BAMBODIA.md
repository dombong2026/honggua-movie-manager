# Bambodia integration — commercial edition

Verified source contract in the owner's Bambodia Laravel repository,
inspected 2026-12-31:
- POST https://bambodia.com/api/v1/licenses/device/activate
- POST https://bambodia.com/api/v1/licenses/device/validate
- POST https://bambodia.com/api/v1/licenses/device/deactivate
- Hosted checkout /account/orders/new/{product}, account orders and licenses.

Device API headers: Authorization Bearer BAM- plus 48 uppercase hexadecimal
characters; X-Bambodia-Product (developer-configured nine-digit public ID);
X-Bambodia-Installation-Key (persistent random 64-character hex ID).
Activation/validation status must be activated/active, valid true, and the
same product ID. Successful server response supplies check_again_after_seconds
(21600 in inspected controller); commercial client caps this at six hours.
Deactivation status must be deactivated. HTTP explicit rejection clears grants;
network failures do not extend cached verified access. All network calls use
TLS, no redirects, a fixed host and a bounded timeout. The renderer never
receives the key or device ID. Checkout is hosted, no payment credentials.

No published listing ID was provided. src/commercial-config.json intentionally
has an empty productId; purchase and activation fail closed. The config may
be filled only in a new developer build after actual listing verification.
No server endpoints were invented. The inspected device API has no anonymous
trial issuance route. The client has a local encrypted trial for test use;
the production one-trial-per-device or account policy requires a separately
implemented Bambodia server entitlement (signed, expiring grant, server UTC,
device/account binding, rate limiting, privacy/abuse controls). No server
migration or production transaction has been performed.

Test with a real configured listing: payment receipt → issuance → activation,
wrong-product, revoked/refunded, expired, invalid key, device-limit, deactivation,
reactivation, time and network behavior. Use an authorized QA account and key;
never commit credentials.
