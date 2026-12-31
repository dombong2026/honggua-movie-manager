<?php

namespace Tests\Feature;

use App\Models\CommercePaymentMethod;
use App\Models\LicenseDefinition;
use App\Models\MarketplaceListing;
use App\Models\MarketplaceOrder;
use App\Models\MediaAsset;
use App\Models\ProductFileVersion;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Run only in the disposable CI checkout of Bambodia. The actual Laravel
 * checkout, payment verification, fulfillment and device API execute; Stripe
 * transport alone is replaced with a synthetic sandbox response. No merchant
 * credentials, real buyer records or payments are used.
 */
final class HongguaPurchaseSandboxTest extends TestCase
{
    use RefreshDatabase;

    private const PRODUCT = '210372609';
    private const PRICE = 2500;
    private const WEBHOOK = 'whsec_honggua_isolated_fixture';

    protected function setUp(): void
    {
        // Fail before Laravel runs any database migration unless explicitly
        // invoked in a disposable in-memory test database.
        if (getenv('HGM_ISOLATED_SANDBOX') !== '1'
            || getenv('APP_ENV') !== 'testing'
            || getenv('DB_CONNECTION') !== 'sqlite'
            || getenv('DB_DATABASE') !== ':memory:') {
            throw new \RuntimeException('Honggua sandbox requires an isolated in-memory database.');
        }
        parent::setUp();
        $this->assertTrue(app()->environment('testing'));
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        $this->assertFalse((bool)config('commerce.live_gateways'));
        config([
            'commerce.enabled' => true, 'commerce.payments_enabled' => true,
            'commerce.live_gateways' => false,
            'commerce.stripe.secret' => 'sk_test_honggua_isolated_fixture',
            'commerce.stripe.webhook_secret' => self::WEBHOOK,
        ]);
        Http::preventStrayRequests();
        Storage::fake('local');
        // The production rate limiter is covered by the Bambodia suite; repeat
        // calls in this single transaction intentionally exercise idempotency.
        $this->withoutMiddleware(ThrottleRequests::class);
    }

    private function actor(string $role): User
    {
        return User::query()->create([
            'name' => 'Isolated '.$role, 'email' => Str::uuid().'@example.test',
            'password' => 'hgm-isolated-qa-only-'.Str::random(24), 'role' => $role,
        ]);
    }

    private function fixtureProduct(User $seller, User $admin): array
    {
        $definition = LicenseDefinition::query()->create([
            'name' => 'Regular License', 'code' => 'HGM_SANDBOX_REGULAR',
            'version' => '1.0.0', 'tier' => 'regular', 'status' => 'active',
            'permissions' => 'One approved Windows installation (test fixture).',
            'restrictions' => 'No redistribution.', 'created_by' => $admin->id,
        ]);
        // Synthetic 1x1 PNG and ZIP, not representations of an actual approved
        // production artifact. Review metadata belongs to the test DB only.
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/n2kAAAAASUVORK5CYII=', true);
        $coverPath = 'test/honggua/cover.png';
        Storage::disk('local')->put($coverPath, $png);
        $cover = MediaAsset::query()->create([
            'user_id' => $seller->id, 'original_name' => 'cover.png', 'storage_path' => $coverPath,
            'mime_type' => 'image/png', 'bytes' => strlen($png), 'width' => 1, 'height' => 1,
            'rights_basis' => 'owned', 'alt_text' => 'Isolated Honggua fixture',
            'rights_holder' => $seller->name, 'review_status' => 'approved',
        ]);
        $product = new MarketplaceListing([
            'user_id' => $seller->id, 'type' => 'product', 'title' => 'Honggua Movie Manager',
            'description' => 'Isolated authorized media manager test fixture.',
            'currency' => 'USD', 'regular_price' => '25.00', 'software_version' => '0.0.1',
            'cover_media_id' => $cover->id, 'license_definition_id' => $definition->id, 'status' => 'draft',
        ]);
        $product->forceFill(['public_id' => (int)self::PRODUCT])->save();
        $this->assertSame(self::PRODUCT, (string)$product->public_id);
        $tmp = tempnam(sys_get_temp_dir(), 'hgm-zip-');
        $zip = new \ZipArchive();
        try {
            $this->assertTrue($zip->open($tmp, \ZipArchive::CREATE | \ZipArchive::OVERWRITE));
            $zip->addFromString('README.txt', 'Disposable Windows x64 test release; contains no real installer or user files.');
            $this->assertTrue($zip->close());
            $content = file_get_contents($tmp);
        } finally {
            @unlink($tmp);
        }
        $sha = hash('sha256', $content);
        $path = 'marketplace/originals/'.$seller->id.'/'.$product->id.'/'.$sha.'.zip';
        Storage::disk('local')->put($path, $content);
        $release = ProductFileVersion::query()->create([
            'marketplace_listing_id' => $product->id, 'uploaded_by' => $seller->id,
            'version' => '0.0.1', 'target' => 'windows-x64',
            'release_notes' => 'Isolated QA only.', 'original_filename' => 'Honggua-Movie-Manager-0.0.1-test.zip',
            'storage_path' => $path, 'file_type' => 'zip', 'byte_size' => strlen($content), 'sha256' => $sha,
            'status' => 'approved', 'reviewed_at' => now(), 'reviewed_by' => $admin->id,
            'rights_attested_at' => now(), 'rights_evidence' => 'Synthetic fixture generated by test.',
            'rights_review_status' => 'verified', 'rights_reviewed_at' => now(), 'rights_reviewed_by' => $admin->id,
            'rights_review_note' => 'Fixture only; not production approval.',
            'malware_scan_status' => 'clean', 'malware_scanned_sha256' => $sha,
            'malware_scan_engine' => 'ClamAV isolated fixture (not a production malware scan)', 'malware_scanned_at' => now(),
        ]);
        return [$product, $release];
    }

    private function sanitized(TestResponse $response): array
    {
        $body = $response->json();
        $allowed = ['valid', 'status', 'product_id', 'tier', 'check_again_after_seconds'];
        return ['status' => $response->getStatusCode(), 'body' =>
            is_array($body) ? array_intersect_key($body, array_flip($allowed)) : []];
    }

    public function test_honggua_purchase_and_device_activation_in_isolated_sandbox(): void
    {
        $buyer = $this->actor('customer');
        $seller = $this->actor('freelancer');
        $admin = $this->actor('super_admin');
        [$product, $release] = $this->fixtureProduct($seller, $admin);
        $checkout = route('account.orders.create', self::PRODUCT);
        $this->actingAs($buyer)->get($checkout)->assertNotFound();
        $product->update(['status' => 'published']); // disposable fixture, never a production listing change
        $release->update(['malware_scan_engine' => 'unrecognized fixture']);
        $this->get($checkout)->assertConflict(); // real release gate must reject an unrecognized scanner
        $release->update(['malware_scan_engine' => 'ClamAV isolated fixture (not a production malware scan)']);
        $stripe = CommercePaymentMethod::query()->where('provider', 'stripe')->sole();
        $stripe->update(['available' => true, 'instructions' => 'Synthetic sandbox only']);
        $offer = $this->get($checkout)->assertOk();
        $this->post(route('account.orders.store', self::PRODUCT), [
            'tier' => 'regular', 'request_key' => $offer->viewData('requestKey'),
            'quote' => $offer->viewData('quotes')['regular']['signature'],
        ])->assertRedirect()->assertSessionHasNoErrors();
        $order = MarketplaceOrder::query()->sole();
        $this->assertSame('25.00', (string)$order->total);
        $this->assertSame('USD', $order->currency);
        $this->assertDatabaseCount('product_licenses', 0);
        $this->assertDatabaseCount('product_entitlements', 0);

        // No network calls reach Stripe. Only approved URL/method pairs return
        // sandbox fixtures; the real application validates signed events,
        // order reference, amount, currency and payment status.
        $paid = false;
        $amount = self::PRICE - 1;
        Http::fake(function ($request) use ($order, &$paid, &$amount) {
            if ($request->method() === 'POST' && $request->url() === 'https://api.stripe.com/v1/checkout/sessions') {
                return Http::response(['id' => 'cs_test_honggua_fixture',
                    'url' => 'https://checkout.stripe.com/c/pay/honggua-fixture']);
            }
            if ($request->method() === 'GET' && $request->url() === 'https://api.stripe.com/v1/checkout/sessions/cs_test_honggua_fixture') {
                return Http::response([
                    'id' => 'cs_test_honggua_fixture', 'livemode' => false, 'mode' => 'payment', 'currency' => 'usd',
                    'amount_total' => $amount, 'client_reference_id' => $order->payments()->sole()->number,
                    'status' => $paid ? 'complete' : 'open', 'payment_status' => $paid ? 'paid' : 'unpaid',
                    'payment_intent' => 'pi_test_honggua_fixture',
                ]);
            }
            throw new \RuntimeException('Unexpected provider request in isolated sandbox.');
        });
        $this->post(route('account.orders.payment.start', $order->number), ['method' => $stripe->id])
            ->assertRedirect('https://checkout.stripe.com/c/pay/honggua-fixture');
        $attempt = $order->payments()->sole();
        $return = route('account.orders.payment.return', [$order->number, $attempt->number]);
        $verify = route('account.orders.payment.verify', [$order->number, $attempt->number]);
        $this->get($return)->assertRedirect();
        $this->assertSame('awaiting_payment', $order->fresh()->status);
        $this->assertDatabaseCount('product_licenses', 0);
        $paid = true;
        $this->post($verify)->assertConflict(); // mismatched amount, even if marked paid
        $this->assertDatabaseCount('product_licenses', 0);
        $this->assertDatabaseCount('product_entitlements', 0);
        $amount = self::PRICE;
        $body = json_encode(['livemode' => false, 'type' => 'checkout.session.completed',
            'data' => ['object' => ['id' => $attempt->remote_id]]], JSON_THROW_ON_ERROR);
        $time = time();
        $hook = route('commerce.webhook', 'stripe');
        $this->call('POST', $hook, [], [], [], ['HTTP_STRIPE_SIGNATURE'=>'t='.$time.',v1='.str_repeat('0',64)], $body)
            ->assertBadRequest();
        $this->assertDatabaseCount('product_licenses', 0);
        $signature = hash_hmac('sha256', $time.'.'.$body, self::WEBHOOK);
        $headers = ['HTTP_STRIPE_SIGNATURE' => "t=$time,v1=$signature"];
        $this->call('POST', $hook, [], [], [], $headers, $body)->assertNoContent();
        $this->assertSame('completed', $order->fresh()->status);
        $this->assertSame('paid', $attempt->fresh()->status);
        $receipt = $order->fresh()->receipt_number;
        $this->assertNotNull($receipt);
        $grant = $order->entitlement()->sole();
        $license = $grant->license()->sole();
        $this->assertSame('verified_purchase', $license->source);
        $this->assertSame($release->id, $grant->product_file_version_id);
        $this->assertSame(1, (int)$license->max_domains);
        $this->call('POST', $hook, [], [], [], $headers, $body)->assertNoContent();
        $this->assertSame($receipt, $order->fresh()->receipt_number);
        $this->assertDatabaseCount('product_licenses', 1);
        $this->assertDatabaseCount('product_entitlements', 1);
        $this->actingAs($buyer)->get(route('account.downloads.file', $grant))->assertDownload();
        $this->get(route('account.licenses.index'))->assertOk()->assertSee('Honggua Movie Manager')
            ->assertDontSee($license->key_ciphertext);
        Http::assertSent(fn ($request) => $request->method() === 'POST'
            && $request->hasHeader('Idempotency-Key', $attempt->number)
            && $request['line_items'][0]['price_data']['unit_amount'] === self::PRICE);

        $auth = ['Authorization' => 'Bearer '.$license->key_ciphertext, 'X-Bambodia-Product' => self::PRODUCT,
            'X-Bambodia-Installation-Key' => bin2hex(random_bytes(32))];
        $other = array_replace($auth, ['X-Bambodia-Installation-Key' => bin2hex(random_bytes(32))]);
        $base = '/api/v1/licenses/device/';
        $before = $this->postJson($base.'validate', [], $auth)->assertForbidden();
        $wrong = $this->postJson($base.'activate', [], array_replace($auth, ['X-Bambodia-Product'=>'210372608']))->assertForbidden();
        $activate = $this->postJson($base.'activate', [], $auth)->assertOk()
            ->assertJsonPath('valid', true)->assertJsonPath('status', 'activated')
            ->assertJsonPath('tier', 'regular')->assertJsonPath('check_again_after_seconds', 21600);
        $this->assertSame(self::PRODUCT, (string)$activate->json('product_id'));
        $this->postJson($base.'activate', [], $auth)->assertOk();
        $this->assertSame(1, $license->activations()->where('status', 'active')->count());
        $validate = $this->postJson($base.'validate', [], $auth)->assertOk()->assertJsonPath('status', 'active');
        $conflict = $this->postJson($base.'activate', [], $other)->assertConflict();
        $this->postJson($base.'validate', [], $other)->assertForbidden();
        $deactivate = $this->postJson($base.'deactivate', [], $auth)->assertOk()->assertJsonPath('status', 'deactivated');
        $this->postJson($base.'validate', [], $auth)->assertForbidden();
        $this->postJson($base.'activate', [], $other)->assertOk();
        $license->update(['status' => 'revoked', 'revoked_at' => now()]);
        $revoked = $this->postJson($base.'validate', [], $other)->assertForbidden();
        $this->assertDatabaseCount('product_licenses', 1);

        // These are actual server replies, stripped of identifiers, key,
        // installation secret, receipt, purchaser and other private data.
        $report = [
            'schema' => 1, 'productId' => self::PRODUCT, 'priceMinor' => self::PRICE, 'currency' => 'USD',
            'version' => '0.0.1', 'platform' => 'windows-x64',
            'isolation' => 'laravel-sqlite-memory-simulated-stripe',
            'checks' => ['draftRejected','unpaidRejected','wrongAmountRejected','forgedWebhookRejected',
                'paymentVerified','duplicateIdempotent','entitlementIssued','licenseIssued','downloadAuthorized',
                'wrongProductDenied','activationIdempotent','deviceConflict','deactivation','revocation'],
            'responses' => ['activate' => $this->sanitized($activate), 'validate' => $this->sanitized($validate),
                'deactivate' => $this->sanitized($deactivate), 'conflict' => $this->sanitized($conflict),
                'beforeActivation' => $this->sanitized($before), 'wrongProduct' => $this->sanitized($wrong),
                'revoked' => $this->sanitized($revoked)],
        ];
        $destination = getenv('HGM_SANDBOX_REPORT');
        $this->assertNotEmpty($destination);
        $this->assertNotFalse(file_put_contents($destination, json_encode($report, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR)."\n"));
        fwrite(STDOUT, "\nPASS: actual Bambodia Laravel checkout, verified simulated payment, single entitlement/license, desktop API activation, slot conflict, deactivation and revocation for product 210372609. No live charge.\n");
    }
}
