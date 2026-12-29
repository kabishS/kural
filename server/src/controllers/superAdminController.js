import { env } from '../config/env.js';
import { PLANS } from '../config/constants.js';
import { applyPlanToBusiness } from '../services/billingService.js';
import {
  createOffer,
  deleteOffer,
  listAllOffers,
  toggleOfferStatus,
  updateOffer,
} from '../services/offerService.js';
import { localStore } from '../storage/localStore.js';
import {
  clearSuperAdminCookie,
  deleteBusinessAccount,
  deleteContactInquiry,
  getSuperAdminAnalytics,
  getSystemUpdateStatus,
  listContactInquiries,
  listRegisteredBusinesses,
  setSuperAdminCookie,
  signSuperAdminToken,
  startSystemUpdate,
  stopSystemUpdate,
  updateBusinessAccountStatus,
  verifySuperAdminCredentials,
} from '../services/superAdminService.js';
import { AppError } from '../utils/errors.js';

export async function loginSuperAdmin(req, res) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    throw new AppError(400, 'Super Admin email and password are required.', 'VALIDATION_ERROR');
  }

  const valid = await verifySuperAdminCredentials(email, password);
  if (!valid) {
    throw new AppError(401, 'Invalid Super Admin credentials.', 'INVALID_CREDENTIALS');
  }

  const token = signSuperAdminToken(email);
  setSuperAdminCookie(res, token);

  res.status(200).json({
    superAdmin: {
      email,
      role: 'super_admin',
    },
    token,
  });
}

export async function logoutSuperAdmin(_req, res) {
  clearSuperAdminCookie(res);
  res.status(200).json({ ok: true });
}

export async function getSuperAdminMe(req, res) {
  res.status(200).json({
    superAdmin: req.superAdmin,
  });
}

export async function getRegisteredBusinesses(req, res) {
  const search = String(req.query?.search || '').trim();
  const businesses = await listRegisteredBusinesses(search);
  res.status(200).json({
    businesses,
    totalCount: businesses.length,
    updatedAt: new Date().toISOString(),
  });
}

export async function getAnalytics(req, res) {
  const range = String(req.query?.range || 'week').trim().toLowerCase();
  const analytics = await getSuperAdminAnalytics(range);
  res.status(200).json(analytics);
}

export async function getContactInquiries(req, res) {
  const search = String(req.query?.search || '').trim();
  const inquiries = await listContactInquiries(search);
  res.status(200).json({
    inquiries,
    totalCount: inquiries.length,
    updatedAt: new Date().toISOString(),
  });
}

export async function removeContactInquiry(req, res) {
  try {
    const result = await deleteContactInquiry(req.params.inquiryId);
    res.status(200).json(result);
  } catch (err) {
    throw new AppError(404, err.message || 'Contact message not found.', 'NOT_FOUND');
  }
}

export async function getAdminSystemUpdate(_req, res) {
  const status = await getSystemUpdateStatus();
  res.status(200).json(status);
}

export async function triggerSystemUpdate(req, res) {
  try {
    const status = await startSystemUpdate({
      title: req.body?.title,
      endTimeIst: req.body?.endTimeIst,
      adminEmail: req.superAdmin?.email,
    });
    res.status(200).json(status);
  } catch (err) {
    throw new AppError(400, err.message || 'Invalid update schedule.', 'VALIDATION_ERROR');
  }
}

export async function cancelSystemUpdate(_req, res) {
  const status = await stopSystemUpdate();
  res.status(200).json(status);
}

export async function changeBusinessStatus(req, res) {
  try {
    const updated = await updateBusinessAccountStatus({
      businessId: req.params.businessId,
      action: req.body?.action,
      duration: req.body?.duration,
      customEndTimeIst: req.body?.customEndTimeIst,
    });
    res.status(200).json({ business: updated });
  } catch (err) {
    const status = err.message?.includes('not found') ? 404 : 400;
    throw new AppError(status, err.message || 'Failed to update business status.', 'VALIDATION_ERROR');
  }
}

export async function removeBusinessAccount(req, res) {
  try {
    const result = await deleteBusinessAccount(req.params.businessId);
    res.status(200).json(result);
  } catch (err) {
    throw new AppError(404, err.message || 'Business not found.', 'NOT_FOUND');
  }
}

export async function changeBusinessPlan(req, res) {
  const businessId = String(req.params.businessId || '').trim();
  const requestedPlan = String(req.body?.plan || '').trim();
  const planKey = Object.keys(PLANS).find(
    (k) => k.toLowerCase() === requestedPlan.toLowerCase()
  );
  if (!planKey) {
    throw new AppError(
      400,
      'Invalid plan name. Choose Free, Starter, Growth, or Business.',
      'VALIDATION_ERROR'
    );
  }

  const business = await localStore.findOne('businesses', (b) => b.businessId === businessId);
  if (!business) {
    throw new AppError(404, 'Business not found.', 'NOT_FOUND');
  }

  const updatedBusiness = await applyPlanToBusiness(businessId, PLANS[planKey]);
  await localStore.updateMany(
    'payments',
    (p) => p.businessId === businessId && p.status === 'pending_admin_approval',
    { status: 'approved', updatedAt: new Date().toISOString() }
  );

  res.status(200).json({
    ok: true,
    plan: planKey,
    business: updatedBusiness,
    message: `Plan updated to ${planKey} for ${business.name || businessId}.`,
  });
}

export async function getOffers(req, res) {
  const search = String(req.query?.search || '').trim();
  const offers = await listAllOffers(search);
  res.status(200).json({
    offers,
    totalCount: offers.length,
    updatedAt: new Date().toISOString(),
  });
}

export async function addOffer(req, res) {
  const offer = await createOffer(req.body);
  res.status(201).json({ offer });
}

export async function editOffer(req, res) {
  const offer = await updateOffer(req.params.offerId, req.body);
  res.status(200).json({ offer });
}

export async function toggleOffer(req, res) {
  const offer = await toggleOfferStatus(req.params.offerId, req.body?.isEnabled);
  res.status(200).json({ offer });
}

export async function removeOffer(req, res) {
  const result = await deleteOffer(req.params.offerId);
  res.status(200).json(result);
}
