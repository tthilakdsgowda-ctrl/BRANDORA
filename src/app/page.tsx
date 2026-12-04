import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import {
  BRANDS,
  CATEGORIES,
  DEALS,
  PRODUCTS,
  getBrandById,
} from "@/data/catalog";
import { SearchBar } from "@/components/SearchBar";
import { CategoryCard } from "@/components/CategoryCard";
import { BrandCard } from "@/components/BrandCard";
import { ProductCard } from "@/components/ProductCard";
import { SponsoredPlacement } from "@/components/SponsoredPlacement";
import { SponsoredAdSlot } from "@/components/SponsoredAdSlot";
import { NewsletterForm } from "@/components/NewsletterForm";
import { PersonalizedHomepageSections } from "@/components/PersonalizedHomepageSections";
import { LinkButton } from "@/components/ui/Button";
import { DealBadge, GoldBadge, SponsoredBadge } from "@/components/ui/Badge";

export default function HomePage() {
  const trendingBrands = BRANDS.filter((b) => b.isTrending).slice(0, 4);
  const featuredProducts = PRODUCTS.filter((p) => p.isFeatured).slice(0, 4);
  const newBrands = BRANDS.filter((b) => b.isNew).slice(0, 3);
  const sponsoredBrands = BRANDS.filter((b) => b.isSponsored);
  const trendingDeals = DEALS.slice(0, 3);

  return (
    <div>
      {/* 1. Hero Section + Large Search Bar */}
      <section
        className="border-b border-[#ECEEF2] py-16 sm:py-20"
        style={{
          background:
            "radial-gradient(850px 380px at 85% -10%, rgba(49,92,245,0.08), transparent 65%), radial-gradient(540px 280px at 10% 105%, rgba(201,164,92,0.08), transparent 65%)",
        }}
      >
        <div className="mx-auto max-w-[1280px] px-5 sm:px-7">
          <div className="max-w-3xl">
            <div className="mb-5">
              <GoldBadge>Global Brand Discovery &amp; Direct Shopping Platform</GoldBadge>
            </div>
            <h1 className="mb-5 font-heading text-4xl font-bold leading-[1.08] tracking-[-0.03em] text-[#111111] sm:text-[54px]">
              Discover. Compare.
              <br />
              Connect. <span className="text-[#315CF5]">Shop.</span>
            </h1>
            <p className="mb-7 max-w-2xl text-base leading-relaxed text-[#6B7280] sm:text-lg">
              Explore global and emerging brands, compare verified product offers, and visit official brand websites — all from one clean, trustworthy platform.
            </p>

            <SearchBar className="mb-5 max-w-[680px]" />

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-[#6B7280]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#315CF5]" aria-hidden="true" />
                Direct Official Store Links
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#315CF5]" aria-hidden="true" />
                Unbiased Organic Search
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#315CF5]" aria-hidden="true" />
                Sample Illustrative Catalog
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Popular Categories */}
      <section className="py-12">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-7">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
                Explore by Sector
              </p>
              <h2 className="font-heading text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111]">
                Popular Categories
              </h2>
            </div>
            <LinkButton href="/categories" variant="secondary" size="sm">
              All 8 Categories →
            </LinkButton>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CATEGORIES.map((category) => (
              <CategoryCard key={category.id} category={category} />
            ))}
          </div>
        </div>
      </section>

      {/* 3. Trending Brands */}
      <section className="border-y border-[#ECEEF2] bg-[#F5F6F8] py-14">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-7">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
                Global Momentum
              </p>
              <h2 className="font-heading text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111]">
                Trending Brands
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                Organically ranked sample brands across global categories.
              </p>
            </div>
            <LinkButton href="/brands" variant="outline" size="sm">
              Explore All Brands →
            </LinkButton>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {trendingBrands.map((brand) => (
              <BrandCard key={brand.id} brand={brand} />
            ))}
          </div>
        </div>
      </section>

      {/* 4. Featured Products */}
      <section className="py-14">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-7">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
                Curated Selection
              </p>
              <h2 className="font-heading text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111]">
                Featured Products
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                Inspect specifications, compare available offers, and connect directly to brand stores.
              </p>
            </div>
            <LinkButton href="/products" variant="secondary" size="sm">
              Browse All Products →
            </LinkButton>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featuredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      {/* 5. New Brand Discovery */}
      <section className="border-y border-[#ECEEF2] bg-[#F5F6F8] py-12">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-7">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
                Fresh Arrivals
              </p>
              <h2 className="font-heading text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111]">
                New Brand Discovery
              </h2>
              <p className="mt-1 text-sm text-[#6B7280]">
                Independent studios and emerging houses added to the sample directory.
              </p>
            </div>
            <LinkButton href="/trending" variant="outline" size="sm">
              View Trending &amp; New →
            </LinkButton>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {newBrands.map((brand) => (
              <BrandCard key={brand.id} brand={brand} />
            ))}
          </div>
        </div>
      </section>

      {/* 6. Sponsored Brands (Visibly Badged & Isolated) */}
      <section className="py-12">
        <div className="mx-auto max-w-[1280px] space-y-6 px-5 sm:px-7">
          <SponsoredAdSlot placement="homepage" />
          <SponsoredPlacement brands={sponsoredBrands} />
        </div>
      </section>

      {/* 7. Trending Deals */}
      <section className="border-y border-[#ECEEF2] bg-[#F5F6F8] py-12">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-7">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
                Sample Savings
              </p>
              <h2 className="font-heading text-2xl sm:text-[28px] font-bold tracking-tight text-[#111111]">
                Trending Deals &amp; Offers
              </h2>
            </div>
            <LinkButton href="/deals" variant="outline" size="sm">
              All Deals &amp; Offers →
            </LinkButton>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {trendingDeals.map((deal) => {
              const product = PRODUCTS.find((p) => p.id === deal.productId);
              const brand = getBrandById(deal.brandId);
              if (!product || !brand) return null;
              return (
                <article
                  key={deal.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[#E2E5EB] bg-white p-5 transition-shadow hover:shadow-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <DealBadge>{deal.label}</DealBadge>
                    {deal.isSponsored && <SponsoredBadge />}
                  </div>
                  <Link
                    href={`/products/${product.slug}`}
                    className="font-heading text-base font-bold text-[#111111] hover:text-[#315CF5]"
                  >
                    {product.title}
                  </Link>
                  <p className="text-[13px] text-[#6B7280]">
                    {brand.name} · {deal.note}
                  </p>
                  <div className="mt-auto flex items-center justify-between border-t border-[#ECEEF2] pt-3 text-xs">
                    <span className="text-[#6B7280]">Expires {deal.expiresAt}</span>
                    <LinkButton
                      href={`/products/${product.slug}`}
                      variant="primary"
                      size="sm"
                    >
                      View Offer
                    </LinkButton>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <PersonalizedHomepageSections />

      {/* 8. AI Shopping Assistant Preview */}
      <section className="py-12">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-7">
          <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-[#2A3040] bg-[#0B0D12] p-8 text-white">
            <div className="max-w-xl">
              <p className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#C9A45C]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                BRANDORA Shopping Assistant
              </p>
              <h2 className="mb-2 font-heading text-2xl sm:text-[26px] font-bold text-white">
                Explore with the BRANDORA Assistant
              </h2>
              <p className="text-sm leading-relaxed text-[#9CA3AF]">
                Use the floating Discovery Assistant button in the bottom-right corner to compare brands, search products organically, and jump straight to official stores.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <LinkButton href="/search" variant="gold">
                Open Organic Search
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </LinkButton>
              <LinkButton href="/products" variant="outline">
                Browse Catalog
              </LinkButton>
            </div>
          </div>
        </div>
      </section>

      {/* 9. Advertise With Us & 10. Newsletter */}
      <section className="pb-6 pt-4">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-6 px-5 sm:px-7 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-7">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
              For Global Brands &amp; Businesses
            </p>
            <h2 className="mb-2.5 font-heading text-2xl font-bold text-[#111111]">
              Advertise &amp; Grow on BRANDORA
            </h2>
            <p className="mb-5 text-sm leading-relaxed text-[#6B7280]">
              Showcase products to discovery audiences across transparent, clearly marked SPONSORED slots while preserving organic search integrity.
            </p>
            <div className="flex flex-wrap gap-3">
              <LinkButton href="/advertise" variant="primary">
                Advertise With Us
              </LinkButton>
              <LinkButton href="/pricing" variant="outline">
                View Pricing Plans
              </LinkButton>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E5EB] bg-white p-7">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#C9A45C]">
              Weekly Editorial Dispatch
            </p>
            <h2 className="mb-2.5 font-heading text-2xl font-bold text-[#111111]">
              Subscribe to Brandora Edit
            </h2>
            <p className="mb-5 text-sm leading-relaxed text-[#6B7280]">
              Receive curated independent brand launches and seasonal catalog highlights.
            </p>
            <NewsletterForm />
          </div>
        </div>
      </section>
    </div>
  );
}
