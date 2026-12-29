import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, CreditCard, Info, ShieldCheck, Tag } from 'lucide-react';
import { VOXLY_PLANS } from '../data/plans';
import { useVoxly } from '../context/VoxlyContext';
import { isApiConfigured, voxlyApi } from '../services/api';
import { AppShell } from '../components/AppShell';
import { Badge, Button } from '../components/Buttons';
import { Modal } from '../components/Modals';
import { CustomPlanBuilder, clearPendingCustomPlan } from '../components/CustomPlanBuilder';

export default function Billing() {
  const [searchParams] = useSearchParams();
  const requestedUpgrade = String(searchParams.get('upgrade') || '').toLowerCase();

  const { workspace, agents, upgradePlan, refreshWorkspaceData, showToast } = useVoxly();
  const [upgradingPlanId, setUpgradingPlanId] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [noticeModal, setNoticeModal] = useState(null); // { type: 'pre' | 'received' | 'error' | 'request', planLabel, target? }
  const [activeOffers, setActiveOffers] = useState([]);

  useEffect(() => {
    if (!isApiConfigured()) return undefined;
    let active = true;
    voxlyApi.billing
      .offers()
      .then((res) => {
        if (active && Array.isArray(res?.offers)) {
          setActiveOffers(res.offers);
        }
      })
      .catch(() => {
        // Ignore offer fetch errors and display standard plans
      });
    return () => {
      active = false;
    };
  }, []);

  const getBestOfferForPlan = (planName) => {
    const matches = activeOffers.filter(
      (o) => String(o.applicablePlan || '').toLowerCase() === String(planName || '').toLowerCase()
    );
    if (!matches.length) return null;
    return [...matches].sort((a, b) => Number(a.offerPriceInr) - Number(b.offerPriceInr))[0];
  };

  const usedMinutes = Number(workspace.usedVoiceMinutes || 0);
  const maxMinutes = Math.max(1, Number(workspace.maxVoiceMinutes || 10));
  const minutesPct = Math.min(100, Math.round((usedMinutes / maxMinutes) * 100));

  const usedTokens = Number(workspace.usedAiTokens || 0);
  const maxTokens = Math.max(1, Number(workspace.maxAiTokens || 10000));
  const tokensPct = Math.min(100, Math.round((usedTokens / maxTokens) * 100));

  const agentCount = agents.length;
  const agentLimit = Number(workspace.agentLimit || 1);
  const agentsPct = Math.min(100, Math.round((agentCount / Math.max(1, agentLimit)) * 100));

  const embedCount = (workspace.allowedDomains || []).length;
  const embedLimit = workspace.embedLimit;

  const runStandardCheckout = async (plan, offer = null) => {
    setUpgradingPlanId(plan.id);
    try {
      const verified = await upgradePlan(plan.name, null, offer?.offerId || null);
      if (verified) {
        const priceDesc = offer
          ? `${offer.priceLabel} — ${offer.name}`
          : `${plan.price}${plan.period}`;
        setNoticeModal({
          type: 'received',
          planLabel: `${plan.name} Plan (${priceDesc})`,
        });
      }
    } catch (err) {
      if (err?.message === 'PAYMENT_CANCELLED') {
        showToast('Razorpay checkout cancelled');
      } else {
        setNoticeModal({
          type: 'error',
          planLabel: `${plan.name} Plan (${offer ? offer.priceLabel : `${plan.price}${plan.period}`})`,
        });
      }
    } finally {
      setUpgradingPlanId(null);
    }
  };

  const runCustomCheckout = async (customCfg) => {
    setUpgradingPlanId('Custom');
    try {
      const verified = await upgradePlan('Custom', customCfg);
      if (verified) {
        clearPendingCustomPlan();
        setNoticeModal({ type: 'received', planLabel: 'Custom Plan' });
      }
    } catch (err) {
      if (err?.message === 'PAYMENT_CANCELLED') {
        showToast('Razorpay checkout cancelled');
      } else {
        setNoticeModal({ type: 'error', planLabel: 'Custom Plan' });
      }
    } finally {
      setUpgradingPlanId(null);
    }
  };

  const handleSwitchToFree = async () => {
    if (upgradingPlanId) return;
    setUpgradingPlanId('Free');
    try {
      const res = await voxlyApi.billing.switchFree();
      await refreshWorkspaceData();
      showToast(res?.message || 'Switched to the Free plan.');
    } catch (err) {
      showToast(err?.message || 'Unable to switch to the Free plan.', 'error');
    } finally {
      setUpgradingPlanId(null);
    }
  };

  const handleSelectPlan = (plan) => {
    if (workspace.plan?.toLowerCase() === plan.name.toLowerCase() || upgradingPlanId) return;
    if (plan.id === 'Free') {
      handleSwitchToFree();
      return;
    }
    const offer = getBestOfferForPlan(plan.name);
    setNoticeModal({
      type: 'pre',
      planLabel: offer
        ? `${plan.name} Plan (${offer.priceLabel} — ${offer.name})`
        : `${plan.name} Plan (${plan.price}${plan.period})`,
      target: { kind: 'standard', plan, offer },
    });
  };

  const handleContinueCustomPlan = (customCfg) => {
    if (upgradingPlanId) return;
    setNoticeModal({
      type: 'pre',
      planLabel: 'Custom Plan',
      target: { kind: 'custom', customCfg },
    });
  };

  const handleProceedToRazorpay = async () => {
    const target = noticeModal?.target;
    setNoticeModal(null);
    if (!target) return;
    if (target.kind === 'custom') {
      await runCustomCheckout(target.customCfg);
    } else if (target.plan) {
      await runStandardCheckout(target.plan, target.offer || null);
    }
  };

  return (
    <AppShell title="Plan & billing">
      {/* Current Plan & Usage Summary */}
      <section className="vox-card stack-md">
        <header className="flex-between flex-wrap">
          <div className="stack-xs">
            <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Active subscription &amp; usage
            </h2>
            <p className="text-body-md muted-text">
              Every workspace starts on the Free tier. Upgrade anytime via Razorpay.
            </p>
          </div>
          <Badge tone="info">{workspace.plan || 'Free'} Plan</Badge>
        </header>

        <div className="grid-4">
          <div className="vox-subpanel stack-xs">
            <span className="text-label-md muted-text">Voice minutes</span>
            <span className="text-title-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
              {usedMinutes.toLocaleString()} / {maxMinutes.toLocaleString()}
            </span>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${minutesPct}%` }} />
            </div>
          </div>

          <div className="vox-subpanel stack-xs">
            <span className="text-label-md muted-text">AI tokens</span>
            <span className="text-title-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
              {usedTokens.toLocaleString()} / {maxTokens.toLocaleString()}
            </span>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${tokensPct}%` }} />
            </div>
          </div>

          <div className="vox-subpanel stack-xs">
            <span className="text-label-md muted-text">Voice agents</span>
            <span className="text-title-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
              {agentCount} / {agentLimit}
            </span>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${agentsPct}%` }} />
            </div>
          </div>

          <div className="vox-subpanel stack-xs">
            <span className="text-label-md muted-text">Knowledge base files</span>
            <span className="text-title-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
              {workspace.maxDocuments || 15} max • {embedCount} /{' '}
              {embedLimit === null || embedLimit === undefined ? 'Multiple' : embedLimit} embeds
            </span>
            <span className="text-body-sm muted-text">Files &amp; authorized domains</span>
          </div>
        </div>
      </section>

      {/* 4-Tier Pricing Plans */}
      <section className="stack-md">
        <header className="flex-between flex-wrap">
          <div className="stack-xs">
            <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Choose your Kural plan
            </h2>
            <p className="text-body-md muted-text">
              Instant plan activation after Razorpay payment verification.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span
              className="text-body-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                borderRadius: '9999px',
                background: 'rgba(249, 115, 22, 0.12)',
                border: '1px solid rgba(249, 115, 22, 0.35)',
                color: '#C2410C',
                fontWeight: 600,
              }}
            >
              <Info size={14} aria-hidden="true" />
              <span>Test Mode — </span>
              <a
                href="/#contact"
                style={{ color: '#C2410C', textDecoration: 'underline' }}
              >
                Contact Kural
              </a>
            </span>
            <span
              className="text-body-sm muted-text"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <ShieldCheck size={16} className="primary-text" aria-hidden="true" />
              Secured by Razorpay
            </span>
          </div>
        </header>

        {activeOffers.length > 0 && (
          <div
            className="vox-card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              background: 'linear-gradient(135deg, rgba(0, 55, 176, 0.08), rgba(56, 189, 248, 0.1))',
              border: '1px solid rgba(0, 55, 176, 0.25)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Tag size={17} className="primary-text" aria-hidden="true" />
              <strong style={{ color: 'var(--color-primary)', fontSize: 15 }}>
                {activeOffers.length === 1 ? 'Active Special Offer' : `${activeOffers.length} Active Special Offers`}
              </strong>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
              {activeOffers.map((offer) => (
                <div
                  key={offer.offerId}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    background: 'var(--color-surface)',
                    border: '1px solid rgba(0, 55, 176, 0.18)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13.5, color: 'var(--color-on-surface)' }}>{offer.name}</strong>
                    <span className="badge badge--primary">{offer.discountLabel}</span>
                  </div>
                  {offer.description && (
                    <span className="text-body-sm muted-text">{offer.description}</span>
                  )}
                  <span className="text-body-sm" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                    {offer.applicablePlan} Plan: ₹{Number(offer.offerPriceInr).toLocaleString('en-IN')}
                    {offer.isLifetime ? ' (Lifetime Access)' : '/month'}{' '}
                    <span style={{ color: 'var(--color-on-surface-variant)', textDecoration: 'line-through', fontWeight: 400 }}>
                      ₹{Number(offer.originalPriceInr).toLocaleString('en-IN')}/mo
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid-4">
          {VOXLY_PLANS.map((plan) => {
            const isCurrent = workspace.plan?.toLowerCase() === plan.name.toLowerCase();
            const isRequested = requestedUpgrade === plan.name.toLowerCase() && !isCurrent;
            const isBusy = upgradingPlanId === plan.id;
            const planOffer = plan.id !== 'Free' ? getBestOfferForPlan(plan.name) : null;

            const isSelected = selectedPlanId === plan.id;

            return (
              <article
                key={plan.id}
                onClick={() => setSelectedPlanId(plan.id)}
                className={`vox-card plan-card-interactive ${isSelected ? 'is-selected' : ''}`}
                style={{
                  justifyContent: 'space-between',
                  gap: 20,
                  border: isCurrent
                    ? '2px solid var(--color-primary)'
                    : isRequested
                      ? '2px solid var(--color-primary-container)'
                      : undefined,
                }}
              >
                <div className="stack-md">
                  <div className="flex-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                    <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                      {plan.name}
                    </h3>
                    {isCurrent ? (
                      <Badge tone="success">Current</Badge>
                    ) : planOffer ? (
                      <span className="badge badge--primary">
                        {planOffer.isLifetime ? 'Lifetime Offer' : planOffer.discountLabel}
                      </span>
                    ) : (
                      plan.badge && (
                        <span className="badge plan-tier-badge" data-plan-tone={plan.badgeTone}>
                          {plan.badge}
                        </span>
                      )
                    )}
                  </div>

                  {planOffer ? (
                    <div className="stack-xs">
                      <p className="text-headline-lg tabular-nums" style={{ color: 'var(--color-primary)', margin: 0 }}>
                        ₹{Number(planOffer.offerPriceInr).toLocaleString('en-IN')}
                        <span className="text-body-md muted-text">
                          {planOffer.isLifetime ? ' lifetime' : '/month'}
                        </span>
                      </p>
                      <span className="text-body-sm muted-text" style={{ textDecoration: 'line-through' }}>
                        Regular {plan.price}{plan.period}
                      </span>
                    </div>
                  ) : (
                    <p className="text-headline-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
                      {plan.price}
                      <span className="text-body-md muted-text">{plan.period}</span>
                    </p>
                  )}

                  <ul className="stack-xs" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="text-body-md muted-text"
                        style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                      >
                        <CheckCircle2
                          size={15}
                          className="primary-text"
                          style={{ flexShrink: 0 }}
                          aria-hidden="true"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  variant={isCurrent ? 'secondary' : isSelected ? 'primary' : 'secondary'}
                  fullWidth
                  disabled={isCurrent || Boolean(upgradingPlanId)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPlanId(plan.id);
                    handleSelectPlan(plan);
                  }}
                >
                  {!isCurrent && plan.id !== 'Free' && <CreditCard size={15} aria-hidden="true" />}
                  <span>
                    {isCurrent
                      ? 'Active plan'
                      : isBusy
                        ? plan.id === 'Free'
                          ? 'Switching to Free...'
                          : 'Opening Razorpay...'
                        : plan.id === 'Free'
                          ? 'Switch to Free'
                          : planOffer
                            ? `Claim ₹${Number(planOffer.offerPriceInr).toLocaleString('en-IN')} Offer`
                            : `Pay ${plan.price} with Razorpay`}
                  </span>
                </Button>
              </article>
            );
          })}
        </div>

        {/* Fifth Plan: Custom Plan – Build Your Own Plan */}
        <CustomPlanBuilder
          initialConfig={workspace.customPlanConfig}
          isCurrentPlan={workspace.plan?.toLowerCase() === 'custom'}
          highlighted={requestedUpgrade === 'custom'}
          busy={upgradingPlanId === 'Custom'}
          ctaLabel="Continue with Custom Plan"
          onContinue={handleContinueCustomPlan}
        />
      </section>

      <Modal
        open={Boolean(noticeModal)}
        onClose={() => setNoticeModal(null)}
        title={
          noticeModal?.type === 'received'
            ? 'Payment Received (Test Mode)'
            : noticeModal?.type === 'pre'
              ? 'Test Mode Payment Notice'
              : 'Payment Notice'
        }
        subtitle={noticeModal?.planLabel}
      >
        <div className="stack-md">
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              padding: '14px 16px',
              borderRadius: 12,
              background: 'rgba(0, 55, 176, 0.06)',
              border: '1px solid rgba(0, 55, 176, 0.2)',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 32,
                height: 32,
                borderRadius: '9999px',
                background: 'var(--color-primary)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Info size={17} />
            </span>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <p
                className="text-body-md"
                style={{ margin: 0, color: 'var(--color-on-surface)', lineHeight: 1.55 }}
              >
                Payment is currently in Test Mode. If your payment fails, please contact the Kural Support Team.
              </p>
              <p className="text-body-sm muted-text" style={{ margin: 0, lineHeight: 1.5 }}>
                {noticeModal?.type === 'pre'
                  ? 'Click Continue to Razorpay to open checkout. Plans are activated only by Kural Super Admin after verification.'
                  : 'Your plan has not been activated automatically — only Kural Super Admin activates plans after verification.'}
              </p>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <Button variant="secondary" onClick={() => setNoticeModal(null)}>
              {noticeModal?.type === 'pre' ? 'Cancel' : 'Close'}
            </Button>
            <a
              href="/#contact"
              className={noticeModal?.type === 'pre' ? 'btn btn-secondary' : 'btn btn-primary'}
              onClick={() => setNoticeModal(null)}
            >
              Contact Kural
            </a>
            {noticeModal?.type === 'pre' && (
              <Button variant="primary" onClick={handleProceedToRazorpay}>
                <CreditCard size={15} aria-hidden="true" />
                <span>Continue to Razorpay</span>
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
