import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Globe2, ShieldCheck } from "lucide-react";
import { BRANDS, PRODUCTS } from "@/data/catalog";
import { BrandCard } from "@/components/BrandCard";
import { ProductCard } from "@/components/ProductCard";
import { SocialShareBar } from "@/components/SocialShareBar";
import { GrowthAttributionBeacon } from "@/components/GrowthAttributionBeacon";
import { CUSTOMER_ACQUISITION_PAGES } from "@/lib/growth/core";
import { COUNTRY_SEO_TARGETS, buildSeoMetadata } from "@/lib/seo/config";

export function generateStaticParams() {
  return CUSTOMER_ACQUISITION_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cfg = CUSTOMER_ACQUISITION_PAGES.find((p) => p.slug === slug);
  if (!cfg) {
    return buildSeoMetadata({
      title: "Discovery Hub Not Found | BRANDORA",
      description: "Requested discovery landing page was not found.",
      canonicalPath: `/explore/${slug}`,
      index: false,
    });
  }
  return buildSeoMetadata({
    title: `${cfg.title} — ${cfg.headline} | BRANDORA`,
    description: cfg.description,
    canonicalPath: `/explore/${cfg.slug}`,
  });
}

export default async function CustomerAcquisitionLandingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cfg = CUSTOMER_ACQUISITION_PAGES.find((p) => p.slug === slug);
  if (!cfg) notFound();

  const matchedBrands = cfg.categoryFilter
    ? BRANDS.filter(
        (b) => b.category.toLowerCase() === cfg.categoryFilter!.toLowerCase()
      )
    : BRANDS;

  const brandIds = new Set(matchedBrands.map((b) => b.id));
  const matchedProducts = PRODUCTS.filter((p) => brandIds.has(p.brandId)).slice(0, 6);

  return (
    <div className="bg-[#FFFFFF]">
      <GrowthAttributionBeacon landingPath={`/explore/${cfg.slug}`} />

      <section className="border-b border-[#E5E7EB] bg-[#F5F7FA] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#0F172A]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#C9A227]" />
                {cfg.title}
              </span>
              <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
                {cfg.headline}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#6B7280] sm:text-base">
                {cfg.description}
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={cfg.primaryCtaHref}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1E293B]"
                >
                  {cfg.primaryCtaLabel}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/auth"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-5 py-3 text-sm font-semibold text-[#0F172A] hover:border-[#0F172A]"
                >
                  Create Free Customer Account
                </Link>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <SocialShareBar path={`/explore/${cfg.slug}`} title={cfg.headline} />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:px-6 lg:px-8">
        <div>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-heading text-2xl font-bold text-[#0F172A]">
              Featured Brands in {cfg.title}
            </h2>
            <Link href="/brands" className="text-xs font-semibold text-[#0F172A] underline">
              All Brands →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {matchedBrands.slice(0, 6).map((brand) => (
              <BrandCard key={brand.id} brand={brand} />
            ))}
          </div>
        </div>

        {matchedProducts.length > 0 && (
          <div>
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-heading text-2xl font-bold text-[#0F172A]">
                Explore Products
              </h2>
              <Link href="/products" className="text-xs font-semibold text-[#0F172A] underline">
                Full Catalog →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {matchedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-6">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
            <Globe2 className="h-4 w-4 text-[#C9A227]" />
            <span>Explore International Country Directories</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {COUNTRY_SEO_TARGETS.map((c) => (
              <Link
                key={c.slug}
                href={`/countries/${c.slug}`}
                className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] hover:border-[#0F172A]"
              >
                {c.title} ({c.currency})
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
