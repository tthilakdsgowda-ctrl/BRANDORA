import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Check,
  Globe2,
  Megaphone,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { PartnershipForm } from "@/components/PartnershipForm";
import { buildSeoMetadata } from "@/lib/seo/config";
import { DEFAULT_SUBSCRIPTION_PLANS } from "@/lib/payments/providerRouter";

export const metadata: Metadata = buildSeoMetadata({
  title: "List & Grow Your Brand Globally | BRANDORA for Brands",
  description:
    "Join BRANDORA with free brand registration, domain verification, product catalogs, brand analytics, and transparent sponsored placements.",
  canonicalPath: "/join",
});

export default function BrandAcquisitionLandingPage() {
  return (
    <div className="bg-[#FFFFFF]">
      {/* Hero */}
      <section className="border-b border-[#E5E7EB] bg-[#0F172A] text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-[#C9A227]">
              <Sparkles className="h-3.5 w-3.5" />
              BRANDORA Business Growth Platform
            </span>
            <h1 className="mt-4 font-heading text-4xl font-bold tracking-tight sm:text-5xl">
              Connect Your Official Storefront With High-Intent Global Shoppers
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#CBD5E1] sm:text-lg">
              Register your brand free, earn a verified badge tied to your official domain,
              measure outbound clicks with transparent analytics, and scale across international
              discovery hubs.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/brands/register"
                className="inline-flex items-center gap-2 rounded-xl bg-[#C9A227] px-6 py-3 text-sm font-semibold text-[#0F172A] transition hover:opacity-95"
              >
                Register Your Brand Free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/advertise"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Explore Advertising
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Core Benefits */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="font-heading text-2xl font-bold text-[#0F172A] sm:text-3xl">
          Why Global Brands Choose BRANDORA
        </h2>
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: ShieldCheck,
              title: "Domain & Business Verification",
              desc: "Distinguish your authentic brand from counterfeiters with manual verification badges and 365-day renewal governance.",
            },
            {
              icon: BarChart3,
              title: "Brand & Outbound Analytics",
              desc: "Track real profile views, product impressions, and high-intent direct store clicks inside your Brand Dashboard.",
            },
            {
              icon: Megaphone,
              title: "Moderated Ad Placements",
              desc: "Launch clearly labeled SPONSORED homepage banners and featured placements settled securely via Stripe or Razorpay.",
            },
            {
              icon: Globe2,
              title: "International Discovery Hubs",
              desc: "Surface your products across country-specific discovery pages in India, the US, UK, Japan, and Germany.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-6"
              >
                <Icon className="h-6 w-6 text-[#C9A227]" />
                <h3 className="mt-4 font-heading text-base font-bold text-[#0F172A]">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#6B7280]">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Subscription Plans Summary */}
      <section className="border-y border-[#E5E7EB] bg-[#F5F7FA] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-heading text-2xl font-bold text-[#0F172A] sm:text-3xl">
                Transparent Plans: Start Free, Upgrade Anytime
              </h2>
              <p className="mt-2 text-sm text-[#6B7280]">
                Compare Free brand onboarding with Pro and Business tiers. Billing supports USD and
                eligible Indian INR payments.
              </p>
            </div>
            <Link
              href="/pricing"
              className="text-sm font-semibold text-[#0F172A] underline hover:opacity-80"
            >
              View Full Pricing &amp; Ad Rates →
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {DEFAULT_SUBSCRIPTION_PLANS.map((plan) => (
              <div
                key={plan.plan_key}
                className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-lg font-bold text-[#0F172A]">
                      {plan.name}
                    </h3>
                    <span className="font-heading text-xl font-bold text-[#0F172A]">
                      ${Math.round(plan.monthly_price_cents / 100)}
                      <span className="text-xs font-normal text-[#6B7280]">/mo</span>
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#6B7280]">{plan.description}</p>
                  <ul className="mt-4 space-y-2 text-xs text-[#374151]">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/brands/register"
                  className="mt-6 block rounded-xl bg-[#0F172A] px-4 py-2.5 text-center text-xs font-semibold text-white hover:bg-[#1E293B]"
                >
                  Get Started With {plan.name}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Partnership Form */}
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-6 text-center">
          <h2 className="font-heading text-2xl font-bold text-[#0F172A]">
            Need Custom Onboarding or International Partnership Terms?
          </h2>
          <p className="mt-2 text-sm text-[#6B7280]">
            Submit a direct partnership proposal for enterprise multi-brand catalogs, regional
            distribution, or affiliate integrations.
          </p>
        </div>
        <PartnershipForm />
      </section>
    </div>
  );
}
