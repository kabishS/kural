import crypto from 'node:crypto';
import { PLANS } from '../config/constants.js';
import { localStore } from '../storage/localStore.js';
import { AppError } from '../utils/errors.js';

export const ALLOWED_OFFER_PLANS = ['Starter', 'Growth', 'Business'];
export const ALLOWED_DISCOUNT_TYPES = ['fixed_price', 'percentage', 'flat_off'];

function cleanText(val, maxLen) {
  return String(val ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function computeOfferStatus(offer, nowMs = Date.now()) {
  if (!offer?.isEnabled) return 'inactive';
  const startMs = new Date(offer.startDate).getTime();
  const endMs = new Date(offer.endDate).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 'inactive';
  if (nowMs < startMs) return 'scheduled';
  if (nowMs > endMs) return 'expired';
  return 'active';
}

export function computeOfferPricing({ applicablePlan, discountType, discountValue }) {
  const planMeta = PLANS[applicablePlan];
  if (!planMeta || !ALLOWED_OFFER_PLANS.includes(applicablePlan)) {
    throw new AppError(
      400,
      'Applicable plan must be Starter, Growth, or Business.',
      'VALIDATION_ERROR'
    );
  }

  const originalPriceInr = Number(planMeta.priceInr);
  const val = Number(discountValue);
  if (!Number.isFinite(val) || val <= 0) {
    throw new AppError(400, 'Enter a valid positive offer price or discount value.', 'VALIDATION_ERROR');
  }

  let offerPriceInr = originalPriceInr;
  let discountLabel = '';

  if (discountType === 'fixed_price') {
    if (val >= originalPriceInr) {
      throw new AppError(
        400,
        `Fixed offer price must be less than the ${applicablePlan} plan price (₹${originalPriceInr}).`,
        'VALIDATION_ERROR'
      );
    }
    offerPriceInr = Math.max(1, Math.round(val));
    discountLabel = `₹${offerPriceInr.toLocaleString('en-IN')} Special`;
  } else if (discountType === 'percentage') {
    if (val >= 100) {
      throw new AppError(400, 'Percentage discount must be between 1 and 99.', 'VALIDATION_ERROR');
    }
    offerPriceInr = Math.max(1, Math.round(originalPriceInr * (1 - val / 100)));
    discountLabel = `${Math.round(val)}% OFF`;
  } else if (discountType === 'flat_off') {
    if (val >= originalPriceInr) {
      throw new AppError(
        400,
        `Flat discount must be less than the ${applicablePlan} plan price (₹${originalPriceInr}).`,
        'VALIDATION_ERROR'
      );
    }
    offerPriceInr = Math.max(1, Math.round(originalPriceInr - val));
    discountLabel = `₹${Math.round(val).toLocaleString('en-IN')} OFF`;
  } else {
    throw new AppError(
      400,
      'Discount type must be fixed_price, percentage, or flat_off.',
      'VALIDATION_ERROR'
    );
  }

  return {
    originalPriceInr,
    offerPriceInr,
    amountPaise: offerPriceInr * 100,
    discountLabel,
    priceLabel: `₹${offerPriceInr.toLocaleString('en-IN')}`,
  };
}

function validateDates(startRaw, endRaw) {
  const startDate = new Date(startRaw);
  const endDate = new Date(endRaw);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    throw new AppError(400, 'Provide valid start and end dates for the offer.', 'VALIDATION_ERROR');
  }
  if (endDate.getTime() <= startDate.getTime()) {
    throw new AppError(400, 'Offer end date must be after the start date.', 'VALIDATION_ERROR');
  }
  return {
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
  };
}

export function decorateOffer(offer, nowMs = Date.now()) {
  const pricing = computeOfferPricing({
    applicablePlan: offer.applicablePlan,
    discountType: offer.discountType,
    discountValue: offer.discountValue,
  });
  const status = computeOfferStatus(offer, nowMs);
  return {
    offerId: offer.offerId,
    name: offer.name,
    description: offer.description || '',
    applicablePlan: offer.applicablePlan,
    discountType: offer.discountType,
    discountValue: Number(offer.discountValue),
    isLifetime: Boolean(offer.isLifetime),
    isEnabled: Boolean(offer.isEnabled),
    startDate: offer.startDate,
    endDate: offer.endDate,
    status,
    originalPriceInr: pricing.originalPriceInr,
    offerPriceInr: pricing.offerPriceInr,
    amountPaise: pricing.amountPaise,
    discountLabel: pricing.discountLabel,
    priceLabel: offer.isLifetime
      ? `${pricing.priceLabel} lifetime`
      : `${pricing.priceLabel}/month`,
    createdAt: offer.createdAt,
    updatedAt: offer.updatedAt,
  };
}

function buildValidatedOfferFields(payload, existing = null) {
  const name = cleanText(payload?.name ?? existing?.name, 120);
  if (name.length < 3) {
    throw new AppError(400, 'Offer name must be at least 3 characters.', 'VALIDATION_ERROR');
  }

  const description = cleanText(payload?.description ?? existing?.description ?? '', 400);
  const rawPlan = String(payload?.applicablePlan ?? existing?.applicablePlan ?? '').trim();
  const applicablePlan = ALLOWED_OFFER_PLANS.find(
    (p) => p.toLowerCase() === rawPlan.toLowerCase()
  );
  if (!applicablePlan) {
    throw new AppError(
      400,
      'Applicable plan must be Starter, Growth, or Business.',
      'VALIDATION_ERROR'
    );
  }

  const discountType = String(payload?.discountType ?? existing?.discountType ?? 'fixed_price').trim();
  if (!ALLOWED_DISCOUNT_TYPES.includes(discountType)) {
    throw new AppError(
      400,
      'Discount type must be fixed_price, percentage, or flat_off.',
      'VALIDATION_ERROR'
    );
  }

  const discountValueRaw =
    payload?.discountValue ?? payload?.offerPriceInr ?? existing?.discountValue;
  const discountValue = Number(discountValueRaw);
  const pricing = computeOfferPricing({ applicablePlan, discountType, discountValue });

  const { startDate, endDate } = validateDates(
    payload?.startDate ?? existing?.startDate,
    payload?.endDate ?? existing?.endDate
  );

  const isLifetime = Boolean(
    payload?.isLifetime !== undefined ? payload.isLifetime : existing?.isLifetime
  );
  const isEnabled = Boolean(
    payload?.isEnabled !== undefined ? payload.isEnabled : (existing?.isEnabled ?? true)
  );

  return {
    name,
    description,
    applicablePlan,
    discountType,
    discountValue,
    offerPriceInr: pricing.offerPriceInr,
    isLifetime,
    isEnabled,
    startDate,
    endDate,
  };
}

export async function listAllOffers(search = '') {
  const all = await localStore.readAll('offers');
  const nowMs = Date.now();
  const q = String(search || '').trim().toLowerCase();

  const decorated = all
    .map((o) => {
      try {
        return decorateOffer(o, nowMs);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .filter((o) => {
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.description.toLowerCase().includes(q) ||
        o.applicablePlan.toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  return decorated;
}

export async function listActiveOffers() {
  const all = await listAllOffers();
  return all.filter((o) => o.status === 'active');
}

export async function createOffer(payload) {
  const fields = buildValidatedOfferFields(payload);
  const now = new Date().toISOString();
  const record = {
    offerId: `off_${crypto.randomBytes(6).toString('hex')}`,
    ...fields,
    createdAt: now,
    updatedAt: now,
  };
  await localStore.insert('offers', record);
  return decorateOffer(record);
}

export async function updateOffer(offerId, payload) {
  const id = String(offerId || '').trim();
  const existing = await localStore.findOne('offers', (o) => o.offerId === id);
  if (!existing) {
    throw new AppError(404, 'Offer not found.', 'NOT_FOUND');
  }

  const fields = buildValidatedOfferFields(payload, existing);
  const updated = await localStore.updateOne(
    'offers',
    (o) => o.offerId === id,
    {
      ...fields,
      updatedAt: new Date().toISOString(),
    }
  );
  return decorateOffer(updated);
}

export async function toggleOfferStatus(offerId, isEnabled) {
  const id = String(offerId || '').trim();
  const existing = await localStore.findOne('offers', (o) => o.offerId === id);
  if (!existing) {
    throw new AppError(404, 'Offer not found.', 'NOT_FOUND');
  }

  const nextEnabled =
    typeof isEnabled === 'boolean' ? isEnabled : !Boolean(existing.isEnabled);
  const updated = await localStore.updateOne(
    'offers',
    (o) => o.offerId === id,
    {
      isEnabled: nextEnabled,
      updatedAt: new Date().toISOString(),
    }
  );
  return decorateOffer(updated);
}

export async function deleteOffer(offerId) {
  const id = String(offerId || '').trim();
  const deleted = await localStore.deleteWhere('offers', (o) => o.offerId === id);
  if (!deleted) {
    throw new AppError(404, 'Offer not found.', 'NOT_FOUND');
  }
  return { ok: true, offerId: id };
}

export async function validateAndResolveOfferForPlan(offerId, planName) {
  const id = String(offerId || '').trim();
  if (!id) return null;

  const existing = await localStore.findOne('offers', (o) => o.offerId === id);
  if (!existing) {
    throw new AppError(404, 'Selected promotional offer was not found.', 'OFFER_NOT_FOUND');
  }

  const decorated = decorateOffer(existing, Date.now());
  if (decorated.status !== 'active') {
    throw new AppError(
      400,
      `This offer is no longer active (current status: ${decorated.status}).`,
      'OFFER_INACTIVE'
    );
  }
  if (decorated.applicablePlan.toLowerCase() !== String(planName || '').trim().toLowerCase()) {
    throw new AppError(
      400,
      `This offer applies only to the ${decorated.applicablePlan} plan.`,
      'OFFER_PLAN_MISMATCH'
    );
  }
  return decorated;
}
