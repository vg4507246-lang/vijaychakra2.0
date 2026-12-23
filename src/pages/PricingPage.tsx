import { useState } from 'react';
import { Check, AlertCircle, Loader2, ExternalLink } from 'lucide-react';
import { COMPARISON_ROWS, PRICING_PLANS } from '../data/plans';
import { useWorkspace } from '../context/WorkspaceContext';
import type { AppRoute } from '../components/Navbar';
import PRISM_BARS from '../assets/images/prism_tile_bars_1797765997336.jpg';

export function PricingPage({ navigate }: { navigate: (next: AppRoute) => void }) {
  const { user, privateInfo, profile, billingStatus, showToast } = useWorkspace();
  const [interval, setInterval] = useState<'monthly' | 'annual'>('monthly');
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [stripeNotice, setStripeNotice] = useState<{ title: string; body: string } | null>(null);

  const handleCheckout = async (planId: 'free' | 'pro' | 'business' | 'enterprise') => {
    if (planId === 'free') {
      navigate({ page: 'dashboard' });
      return;
    }
    if (planId === 'enterprise') {
      navigate({ page: 'help' });
      return;
    }

    setLoadingPlan(planId);
    setStripeNotice(null);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId,
          interval,
          ...(privateInfo?.email ? { customerEmail: privateInfo.email } : {}),
          ...(user?.uid ? { userId: user.uid } : {}),
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string; code?: string };
      if (res.ok && data.url) {
        window.location.assign(data.url);
      } else if (data.code === 'STRIPE_NOT_CONFIGURED') {
        setStripeNotice({
          title: 'Stripe Setup Required',
          body: 'Live Stripe Checkout is wired on the server (/api/billing/checkout & /api/billing/webhook), but STRIPE_SECRET_KEY is not configured yet in Settings > Secrets. Add your Stripe secret key (and optionally STRIPE_WEBHOOK_SECRET and price IDs) to activate real subscriptions.',
        });
      } else {
        showToast(data.error || 'Could not start Stripe checkout.', 'error');
      }
    } catch {
      showToast('Network error while connecting to Stripe checkout route.', 'error');
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <div className="relative">
      {/* Subtle architectural dark backdrop echoing ascending smoked glass bars */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden dark:block absolute inset-x-0 top-0 h-[360px] overflow-hidden opacity-30"
      >
        <img
          src={PRISM_BARS}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050608]/25 via-[#050608]/75 to-[#050608]" />
      </div>

      <div className="relative max-w-[1280px] mx-auto px-6 py-14 space-y-14">
        <div className="text-center max-w-2xl mx-auto space-y-4">
          <h1 className="text-3xl sm:text-5xl font-bold font-display tracking-tight text-zinc-900 dark:text-white [text-wrap:balance]">
            Simple pricing for every workspace
          </h1>
          <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
            All 14 browser-native tools are free with zero sign-up required. Upgrade via Stripe for larger AI quotas, saved cloud projects, and team controls.
          </p>

          {/* Monthly / Annual Segmented Toggle */}
          <div className="pt-2 inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-200/80 dark:bg-[#0B0D12] border border-zinc-300/70 dark:border-white/10">
            <button
              type="button"
              onClick={() => setInterval('monthly')}
              className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                interval === 'monthly'
                  ? 'bg-white dark:bg-[#1E2128] text-zinc-900 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setInterval('annual')}
              className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                interval === 'annual'
                  ? 'bg-white dark:bg-[#1E2128] text-zinc-900 dark:text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {billingStatus.stripeConfigured
              ? 'Stripe Checkout active · Switch or cancel anytime'
              : 'Stripe Checkout ready for activation · Free native tools remain unlimited'}
          </p>
        </div>

        {stripeNotice && (
          <div className="max-w-3xl mx-auto rounded-xl border border-sky-400/40 bg-sky-50 dark:bg-sky-950/25 p-5 flex items-start gap-3 text-sm text-sky-950 dark:text-sky-100">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <div className="font-semibold font-display">{stripeNotice.title}</div>
              <p className="text-xs leading-relaxed opacity-90">{stripeNotice.body}</p>
              <p className="text-xs font-mono opacity-80 pt-1">
                Required: STRIPE_SECRET_KEY · Optional: STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_PRO_MONTHLY, STRIPE_PRICE_PRO_ANNUAL
              </p>
            </div>
          </div>
        )}

        {/* Plan Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {PRICING_PLANS.map((plan) => {
            const isCurrent = profile?.planTier === plan.id;
            const displayPrice =
              plan.monthlyPrice === null
                ? 'Custom'
                : interval === 'annual'
                  ? `$${plan.annualMonthlyEquivalent}`
                  : `$${plan.monthlyPrice}`;

            return (
              <div
                key={plan.id}
                className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 ${
                  plan.highlighted
                    ? 'border-sky-500/75 dark:border-sky-400/70 bg-white dark:bg-[#0D111A] shadow-lg dark:shadow-[0_0_0_1px_rgba(125,211,252,0.18)]'
                    : 'border-zinc-200 dark:border-white/10 bg-white dark:bg-[#0B0D12]'
                }`}
              >
                <div className="space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold font-display text-zinc-900 dark:text-white">{plan.name}</h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{plan.audience}</p>
                  </div>

                  <div>
                    <div className="text-4xl font-bold font-display tabular-nums text-zinc-900 dark:text-white">
                      {displayPrice}
                      {plan.monthlyPrice !== null && (
                        <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400"> / mo</span>
                      )}
                    </div>
                    {plan.annualPrice !== null && plan.annualPrice > 0 && interval === 'annual' && (
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                        Billed ${plan.annualPrice} annually
                      </div>
                    )}
                  </div>

                  <ul className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 text-xs text-zinc-600 dark:text-zinc-300">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={loadingPlan === plan.id || isCurrent}
                  onClick={() => handleCheckout(plan.id)}
                  className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${
                    plan.highlighted
                      ? 'bg-zinc-950 hover:bg-zinc-800 text-white dark:bg-sky-300 dark:hover:bg-sky-200 dark:text-zinc-950'
                      : 'border border-zinc-300 dark:border-white/15 text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  {loadingPlan === plan.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {isCurrent ? 'Current Plan' : plan.ctaLabel}
                  {(plan.id === 'pro' || plan.id === 'business') && !isCurrent && loadingPlan !== plan.id && (
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Numeric Comparison Matrix */}
        <div className="space-y-4">
          <h2 className="text-xl font-bold font-display text-zinc-900 dark:text-white">
            Concrete plan limits
          </h2>
          <div className="overflow-x-auto rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#0B0D12]">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="border-b border-zinc-200 dark:border-white/10 text-zinc-500 dark:text-zinc-400">
                <tr>
                  <th className="py-3.5 px-5 font-medium">Capability</th>
                  <th className="py-3.5 px-5 font-medium">Free</th>
                  <th className="py-3.5 px-5 font-medium">Pro</th>
                  <th className="py-3.5 px-5 font-medium">Business</th>
                  <th className="py-3.5 px-5 font-medium">Enterprise</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 tabular-nums">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.label} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40">
                    <td className="py-3.5 px-5 font-medium text-zinc-900 dark:text-white">{row.label}</td>
                    <td className="py-3.5 px-5 text-zinc-600 dark:text-zinc-300">{row.free}</td>
                    <td className="py-3.5 px-5 text-zinc-900 dark:text-white font-medium">{row.pro}</td>
                    <td className="py-3.5 px-5 text-zinc-600 dark:text-zinc-300">{row.business}</td>
                    <td className="py-3.5 px-5 text-zinc-600 dark:text-zinc-300">{row.enterprise}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
