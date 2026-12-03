import React from "react";
import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-16 bg-[#0B0D12] text-white">
      <div className="mx-auto max-w-[1280px] px-5 py-14 sm:px-7">
        <div className="grid grid-cols-1 gap-8 border-b border-[#1E2330] pb-10 sm:grid-cols-2 lg:grid-cols-5">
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
              Sample frontend release ready for Phase 4 Supabase integration. All sample brands and offers are illustrative.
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
              <li><Link href="/trending" className="hover:text-white">Trending</Link></li>
              <li><Link href="/deals" className="hover:text-white">Deals &amp; Offers</Link></li>
              <li><Link href="/search" className="hover:text-white">Search</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-xs font-semibold uppercase tracking-wider text-white">
              Businesses
            </h3>
            <ul className="space-y-2 text-[13.5px] text-[#9CA3AF]">
              <li><Link href="/brands/register" className="hover:text-white">Register Your Brand</Link></li>
              <li><Link href="/advertise" className="hover:text-white">Advertise With Us</Link></li>
              <li><Link href="/pricing" className="hover:text-white">Pricing Plans</Link></li>
              <li><Link href="/dashboard/brand" className="hover:text-white">Brand Dashboard</Link></li>
              <li><Link href="/dashboard/advertising" className="hover:text-white">Advertising Console</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 font-heading text-xs font-semibold uppercase tracking-wider text-white">
              Accounts &amp; Ops
            </h3>
            <ul className="space-y-2 text-[13.5px] text-[#9CA3AF]">
              <li><Link href="/auth" className="hover:text-white">Login &amp; Register</Link></li>
              <li><Link href="/dashboard/customer" className="hover:text-white">Customer Dashboard</Link></li>
              <li><Link href="/dashboard/admin" className="hover:text-white">Admin Dashboard</Link></li>
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-6 text-xs text-[#6B7280]">
          <span>© 2026 BRANDORA · Discover. Compare. Connect. Shop.</span>
          <span>Paid placements are clearly marked SPONSORED · Organic search remains independent</span>
        </div>
      </div>
    </footer>
  );
}
