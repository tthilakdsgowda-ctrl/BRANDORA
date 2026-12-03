"use client";

import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";
import { SampleVerifiedBadge, SponsoredBadge } from "@/components/ui/Badge";
import {
  DEFAULT_AD_PRICING,
  formatAdCurrency,
  type AdPricingConfig,
} from "@/lib/advertising/config";
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  type SubscriptionPlanConfig,
} from "@/lib/payments/providerRouter";

export default function PricingPage() {
  const [annual, setAnnual] = useState(false);
  const [subPlans, setSubPlans] = useState<SubscriptionPlanConfig[]>(
    DEFAULT_SUBSCRIPTION_PLANS
  );
  const [adPricing, setAdPricing] =
    useState<AdPricingConfig[]>(DEFAULT_AD_PRICING);

  useEffect(() => {
    Promise.all([
      fetch("/api/subscriptions/plans").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/advertising/pricing").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([subJson, adJson]) => {
        if (subJson?.plans && subJson.plans.length > 0) {
          setSubPlans(subJson.plans);
        }
        if (adJson?.pricing && adJson.pricing.length > 0) {
          setAdPricing(adJson.pricing);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="mx-auto max-w-[1280px] space-y-10 px-5 py-12 sm:px-7">
      <div className="mx-auto max-w-2xl text-center">
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
          Configurable SaaS Plans &amp; Ad Rates
        </p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#111111]">
          Simple Pricing for Global Brands
        </h1>
        <p className="mt-2 text-sm text-[#6B7280]">
          Start on Free (\$0/month), scale with Pro or Business plans billed via Stripe or Razorpay, or launch SPONSORED campaigns.
        </p>

        <div className="mt-5 inline-flex gap-1.5 rounded-full border border-[#E2E5EB] bg-[#F5F6F8] p-1">
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              !annual ? "bg-[#111111] text-white" : "text-[#6B7280]"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              annual ? "bg-[#111111] text-white" : "text-[#6B7280]"
            }`}
          >
            Annual (Save 20%)
          </button>
        </div>
      </div>

      {/* Live Subscription Plans Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {subPlans.map((plan) => {
          const priceCents = annual
            ? plan.annual_price_cents
            : plan.monthly_price_cents;
          const popular = plan.plan_key === "pro";
          return (
            <div
              key={plan.plan_key}
              className={`flex flex-col rounded-2xl bg-white p-6 ${
                popular
                  ? "border-2 border-[#315CF5] shadow-card"
                  : "border border-[#E2E5EB]"
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-heading text-[17px] font-bold text-[#111111]">
                  {plan.name}
                </h2>
                {popular && <SampleVerifiedBadge label="Popular" />}
              </div>
              <div className="font-heading text-3xl font-bold text-[#111111]">
                {formatAdCurrency(priceCents, plan.currency)}
                <span className="text-sm font-normal text-[#6B7280]">
                  {" "}
                  / {annual ? "year" : "month"}
                </span>
              </div>
              <p className="mb-5 mt-1 text-xs text-[#6B7280]">{plan.description}</p>
              <ul className="mb-6 space-y-2.5 text-[13.5px] text-[#6B7280]">
                {(plan.features ?? []).map((feat) => (
                  <li key={feat} className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#315CF5]"
                      aria-hidden="true"
                    />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <LinkButton
                href={plan.plan_key === "free" ? "/brands/register" : "/dashboard/brand"}
                variant={popular ? "primary" : plan.plan_key === "business" ? "dark" : "outline"}
                className="mt-auto w-full"
              >
                {plan.plan_key === "free" ? "Start Free" : `Choose ${plan.name}`}
              </LinkButton>
            </div>
          );
        })}
      </div>

      {/* Live Advertising Placements Rate Card */}
      <div className="overflow-x-auto rounded-2xl border border-[#E2E5EB] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E5EB] px-5 py-4">
          <div className="flex items-center gap-2">
            <SponsoredBadge />
            <h2 className="font-heading text-lg font-bold text-[#111111]">
              Configurable Advertising Placement Rates
            </h2>
          </div>
          <LinkButton href="/dashboard/advertising" variant="outline" size="sm">
            Build Campaign →
          </LinkButton>
        </div>
        <table className="w-full border-collapse text-left text-[13.5px]">
          <thead>
            <tr className="border-b border-[#E2E5EB] bg-[#F5F6F8] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              <th className="px-5 py-3.5">Advertising Format</th>
              <th className="px-5 py-3.5">Placement</th>
              <th className="px-5 py-3.5">Price</th>
              <th className="px-5 py-3.5">Description</th>
            </tr>
          </thead>
          <tbody>
            {adPricing.map((cfg) => (
              <tr
                key={cfg.format_key}
                className="border-b border-[#ECEEF2] last:border-none"
              >
                <td className="px-5 py-3.5 font-semibold text-[#111111]">
                  {cfg.label}
                </td>
                <td className="px-5 py-3.5 capitalize text-[#6B7280]">
                  {cfg.placement}
                </td>
                <td className="px-5 py-3.5 font-semibold text-[#315CF5]">
                  {cfg.is_custom
                    ? `Starting at ${formatAdCurrency(cfg.base_price_cents, cfg.currency)}`
                    : `${formatAdCurrency(cfg.base_price_cents, cfg.currency)} / ${cfg.billing_unit}`}
                </td>
                <td className="px-5 py-3.5 text-[#6B7280]">{cfg.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
