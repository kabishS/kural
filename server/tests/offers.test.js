import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { signSuperAdminToken } from '../src/services/superAdminService.js';
import { validateAndResolveOfferForPlan } from '../src/services/offerService.js';
import { localStore } from '../src/storage/localStore.js';

let server;
let baseUrl;
let adminCookie;

before(async () => {
  localStore.enableMemoryMode();
  await localStore.init();
  const token = signSuperAdminToken('admin@kural.company');
  adminCookie = `voxly_super_admin=${token}`;
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Super Admin Offers Management CRUD, auto date-based activation/expiry, and checkout validation', async () => {
  // 1. RBAC blocks unauthenticated access
  const unauth = await fetch(`${baseUrl}/api/super-admin/offers`);
  assert.equal(unauth.status, 401);

  const now = Date.now();
  const iso = (offsetMs) => new Date(now + offsetMs).toISOString();

  // 2. Reject invalid dates & invalid price
  const badDates = await fetch(`${baseUrl}/api/super-admin/offers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      name: 'Invalid Window',
      applicablePlan: 'Business',
      discountType: 'fixed_price',
      discountValue: 100,
      startDate: iso(3600_000),
      endDate: iso(-3600_000),
    }),
  });
  assert.equal(badDates.status, 400);

  const badPrice = await fetch(`${baseUrl}/api/super-admin/offers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      name: 'Too Expensive',
      applicablePlan: 'Starter',
      discountType: 'fixed_price',
      discountValue: 500,
      startDate: iso(-3600_000),
      endDate: iso(3600_000),
    }),
  });
  assert.equal(badPrice.status, 400);

  // 3. Create active lifetime offer, scheduled future offer, and expired past offer
  const activeRes = await fetch(`${baseUrl}/api/super-admin/offers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      name: 'New Year Special – ₹100 for Lifetime Business Plan',
      description: 'Limited-time lifetime access to Kural Business.',
      applicablePlan: 'Business',
      discountType: 'fixed_price',
      discountValue: 100,
      isLifetime: true,
      isEnabled: true,
      startDate: iso(-3600_000),
      endDate: iso(7 * 86400_000),
    }),
  });
  assert.equal(activeRes.status, 201);
  const { offer: activeOffer } = await activeRes.json();
  assert.equal(activeOffer.status, 'active');
  assert.equal(activeOffer.offerPriceInr, 100);
  assert.equal(activeOffer.amountPaise, 10000);
  assert.equal(activeOffer.isLifetime, true);

  const schedRes = await fetch(`${baseUrl}/api/super-admin/offers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      name: 'Future Growth Promo',
      applicablePlan: 'Growth',
      discountType: 'percentage',
      discountValue: 50,
      isLifetime: false,
      isEnabled: true,
      startDate: iso(86400_000),
      endDate: iso(5 * 86400_000),
    }),
  });
  assert.equal(schedRes.status, 201);
  assert.equal((await schedRes.json()).offer.status, 'scheduled');

  const expRes = await fetch(`${baseUrl}/api/super-admin/offers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({
      name: 'Expired Starter Promo',
      applicablePlan: 'Starter',
      discountType: 'flat_off',
      discountValue: 100,
      isLifetime: false,
      isEnabled: true,
      startDate: iso(-5 * 86400_000),
      endDate: iso(-86400_000),
    }),
  });
  assert.equal(expRes.status, 201);
  assert.equal((await expRes.json()).offer.status, 'expired');

  // 4. Public /api/billing/offers returns ONLY active offers
  const pubRes = await fetch(`${baseUrl}/api/billing/offers`);
  assert.equal(pubRes.status, 200);
  const pubData = await pubRes.json();
  assert.equal(pubData.offers.length, 1);
  assert.equal(pubData.offers[0].offerId, activeOffer.offerId);

  // 5. Backend checkout offer validation enforces plan match & active status
  const resolved = await validateAndResolveOfferForPlan(activeOffer.offerId, 'Business');
  assert.equal(resolved.amountPaise, 10000);
  await assert.rejects(
    () => validateAndResolveOfferForPlan(activeOffer.offerId, 'Starter'),
    /applies only to the Business plan/
  );

  // 6. Toggle deactivate hides from public endpoint immediately
  const togOff = await fetch(`${baseUrl}/api/super-admin/offers/${activeOffer.offerId}/toggle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ isEnabled: false }),
  });
  assert.equal(togOff.status, 200);
  assert.equal((await togOff.json()).offer.status, 'inactive');
  const pubAfterOff = await (await fetch(`${baseUrl}/api/billing/offers`)).json();
  assert.equal(pubAfterOff.offers.length, 0);

  await assert.rejects(
    () => validateAndResolveOfferForPlan(activeOffer.offerId, 'Business'),
    /no longer active/
  );

  // 7. Edit & delete work cleanly
  const editRes = await fetch(`${baseUrl}/api/super-admin/offers/${activeOffer.offerId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    body: JSON.stringify({ discountValue: 199 }),
  });
  assert.equal(editRes.status, 200);
  assert.equal((await editRes.json()).offer.offerPriceInr, 199);

  const delRes = await fetch(`${baseUrl}/api/super-admin/offers/${activeOffer.offerId}`, {
    method: 'DELETE',
    headers: { Cookie: adminCookie },
  });
  assert.equal(delRes.status, 200);
});
