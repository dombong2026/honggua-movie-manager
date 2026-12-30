# Bambodia integration

The existing Laravel source was inspected on 2026-12-30:
- `routes/web.php`: GET /account/orders/new/{listing}, /account/orders, /account/licenses.
- `routes/api.php`: POST /api/v1/licenses/device/{activate,validate,deactivate}.
- `app/Http/Controllers/Api/ProductUpdateApiController.php`: request/response rules.

The only API origin is https://bambodia.com. Device requests require:
- Authorization: Bearer BAM- followed by 48 uppercase hex digits
- X-Bambodia-Product: official nine-digit product public ID
- X-Bambodia-Installation-Key: randomly generated 64 lower-case hex characters

The main process makes the POST with TLS and redirects disabled. It checks valid,
status and product ID (except deactivation, which does not return a product ID).
A rejected or unavailable service is not reported as an active entitlement.
Keys are not logged, added to URLs, or stored in the media database. The desktop
app stores the key and random device secret in OS-encrypted storage; where
encryption is unavailable the feature refuses activation. An ambiguous network
failure retains the encrypted device credentials so validation/deactivation can
be retried. No license gate applies to GPL media features.

## Production configuration and tests

1. Bambodia administrator creates/publishes a real service listing associated with
   Honggua Movie Manager and confirms the nine-digit public ID.
2. Configure that ID in Marketplace and verify the hosted order page routes to
   the correct listing. Bambodia controls actual enabled methods, fees, receipts
   and refunds, including any available KHQR/Bakong/Baray/Stripe/bank transfer.
3. Obtain an authorized test entitlement; activate, validate, deactivate, and
   verify revoked, wrong-product, device-limit, timeout and network error behavior.
4. Verify a real paid service is not recognized until the Bambodia server confirms
   it. No payment webhook, settlement or secret handling occurs in the desktop client.
5. Verify GPL features work without a key regardless of marketplace status.

The automated tests use mock API responses. There has been no live transaction
or production data change. No API secret, test license or product ID is committed.
