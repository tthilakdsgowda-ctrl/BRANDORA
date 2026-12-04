import React from "react";
import Link from "next/link";
import { LocaleCurrencySelector } from "@/components/LocaleCurrencySelector";

export function Footer() {
  return (
    <footer className="mt-16 bg-[#0B0D12] text-white">
      <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-7">
        <div className="grid grid-cols-1 gap-8 border-b border-[#1E2330] pb-10 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <img
              src="/logos/brandora-primary-dark.svg"
              alt="BRANDORA"
              className="mb-4 h-7 w-auto"
            />
            <p className="mb-3 max-w-xs text-[13.5px] leading-relaxed text-[#9CA3AF]">
              Discover. Compare. Connect. Shop. Global brand discovery and direct official storefront exploration.
            </p>
            <p className="text-xs text-[#6B7280]">
              Independent brand profiles, verified merchant storefronts, and transparent sponsored placement disclosures.
            </p>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-xs font-semibold uppercase tracking-wider text-white">
              Discovery
            </h3>
            <ul className="space-y-2 text-[13.5px] text-[#9CA3AF]">
              <li><Link href="/discover" className="hover:text-white">Discover Collections</Link></li>
              <li><Link href="/brands" className="hover:text-white">Explore Brands</Link></li>
              <li><Link href="/products" className="hover:text-white">Explore Products</Link></li>
              <li><Link href="/categories" className="hover:text-white">Categories</Link></li>
              <li><Link href="/countries" className="hover:text-white">Brands by Country</Link></li>
              <li><Link href="/guides" className="hover:text-white">Discovery Guides</Link></li>
              <li><Link href="/trending" className="hover:text-white">Trending</Link></li>
              <li><Link href="/deals" className="hover:text-white">Deals &amp; Offers</Link></li>
              <li><Link href="/community" className="hover:text-white">Community Feed</Link></li>
              <li><Link href="/community/creators" className="hover:text-white">BRANDORA Creators</Link></li>
              <li><Link href="/search" className="hover:text-white">Search</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-xs font-semibold uppercase tracking-wider text-white">
              Businesses
            </h3>
            <ul className="space-y-2 text-[13.5px] text-[#9CA3AF]">
              <li><Link href="/join" className="hover:text-white">Why Join BRANDORA</Link></li>
              <li><Link href="/business-network" className="hover:text-white">Business Network (B2B)</Link></li>
              <li><Link href="/business-network/opportunities" className="hover:text-white">B2B Opportunities</Link></li>
              <li><Link href="/dashboard/business" className="hover:text-white">B2B Console</Link></li>
              <li><Link href="/brands/register" className="hover:text-white">Register Your Brand</Link></li>
              <li><Link href="/partnerships" className="hover:text-white">Partnerships</Link></li>
              <li><Link href="/advertise" className="hover:text-white">Advertise With Us</Link></li>
              <li><Link href="/pricing" className="hover:text-white">Pricing Plans</Link></li>
              <li><Link href="/dashboard/brand" className="hover:text-white">Brand Dashboard</Link></li>
              <li><Link href="/dashboard/intelligence" className="hover:text-white">Brand Intelligence</Link></li>
              <li><Link href="/dashboard/advertising" className="hover:text-white">Advertising Console</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-xs font-semibold uppercase tracking-wider text-white">
              Accounts &amp; Ops
            </h3>
            <ul className="space-y-2 text-[13.5px] text-[#9CA3AF]">
              <li><Link href="/auth" className="hover:text-white">Login &amp; Register</Link></li>
              <li><Link href="/explore/global-brand-discovery" className="hover:text-white">Global Discovery</Link></li>
              <li><Link href="/dashboard/referrals" className="hover:text-white">Referral Program</Link></li>
              <li><Link href="/dashboard/customer" className="hover:text-white">Customer Dashboard</Link></li>
              <li><Link href="/dashboard/admin" className="hover:text-white">Admin Dashboard</Link></li>
              <li><Link href="/dashboard/affiliate" className="hover:text-white">Affiliate Console</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-xs font-semibold uppercase tracking-wider text-white">
              Legal &amp; Trust
            </h3>
            <ul className="space-y-2 text-[13.5px] text-[#9CA3AF]">
              <li><Link href="/legal" className="hover:text-white">Legal Hub</Link></li>
              <li><Link href="/legal/privacy-policy" className="hover:text-white">Privacy Policy</Link></li>
              <li><Link href="/legal/terms-and-conditions" className="hover:text-white">Terms &amp; Conditions</Link></li>
              <li><Link href="/legal/affiliate-disclosure" className="hover:text-white">Affiliate Disclosure</Link></li>
              <li><Link href="/legal/report-ip" className="hover:text-white">Report IP / Abuse</Link></li>
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-6 text-xs text-[#6B7280]">
          <span>© 2026 BRANDORA · Discover. Compare. Connect. Shop.</span>
          <LocaleCurrencySelector />
          <span>Paid placements are clearly marked SPONSORED · Organic search remains independent</span>
        </div>
      </div>
    </footer>
  );
}
