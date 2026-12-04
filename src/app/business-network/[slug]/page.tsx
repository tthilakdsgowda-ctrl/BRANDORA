import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, ShieldCheck, Globe2, PackageCheck } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SAMPLE_B2B_DIRECTORY } from "@/lib/b2b/network";
import { BusinessDetailActions } from "@/components/BusinessDetailActions";
import { SponsoredBadge } from "@/components/ui/Badge";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const sample = SAMPLE_B2B_DIRECTORY.find((b) => b.slug === slug);
  if (sample) {
    return {
      title: `${sample.companyName} | BRANDORA Business Network`,
      description: sample.description,
      alternates: { canonical: `/business-network/${sample.slug}` },
    };
  }
  return {
    title: "B2B Business Profile | BRANDORA Business Network",
    description: "Verified B2B manufacturer, supplier, and distribution partner on BRANDORA.",
    alternates: { canonical: `/business-network/${slug}` },
  };
}

export default async function BusinessProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();

  let dbBiz: Record<string, unknown> | null = null;
  let dbProducts: Array<Record<string, unknown>> = [];
  let dbOpportunities: Array<Record<string, unknown>> = [];

  if (supabase) {
    const { data } = await supabase
      .from("business_profiles")
      .select("*")
      .eq("slug", slug)
      .eq("approval_status", "approved")
      .maybeSingle();
    if (data) {
      dbBiz = data;
      const [{ data: prods }, { data: opps }] = await Promise.all([
        supabase
          .from("business_products")
          .select("*")
          .eq("business_id", data.id)
          .eq("is_active", true),
        supabase
          .from("b2b_partnership_opportunities")
          .select("*")
          .eq("business_id", data.id)
          .eq("status", "open"),
      ]);
      dbProducts = prods ?? [];
      dbOpportunities = opps ?? [];
    }
  }

  const sample = !dbBiz ? SAMPLE_B2B_DIRECTORY.find((b) => b.slug === slug) : null;
  if (!dbBiz && !sample) notFound();

  const isSample = Boolean(sample && !dbBiz);
  const id = String(dbBiz?.id ?? sample?.id);
  const name = String(dbBiz?.company_name ?? sample?.companyName);
  const country = String(dbBiz?.country ?? sample?.country);
  const industry = String(dbBiz?.industry ?? sample?.industry);
  const categorySlug = String(dbBiz?.category_slug ?? sample?.categorySlug);
  const businessType = String(dbBiz?.business_type ?? sample?.businessType);
  const description = String(dbBiz?.description ?? sample?.description);
  const officialUrl = String(dbBiz?.official_url ?? sample?.officialUrl);
  const capabilities = String(dbBiz?.capabilities ?? sample?.capabilities);
  const moq = Number(dbBiz?.min_order_quantity ?? sample?.minOrderQuantity ?? 50);
  const moqUnit = String(dbBiz?.moq_unit ?? sample?.moqUnit ?? "units");
  const verStatus = String(dbBiz?.verification_status ?? sample?.verificationStatus ?? "unverified");
  const isSponsored = Boolean(dbBiz?.is_sponsored ?? sample?.isSponsored);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <nav className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
        <Link href="/" className="hover:text-[#0F172A]">Home</Link>
        <span>/</span>
        <Link href="/business-network" className="hover:text-[#0F172A]">Business Network</Link>
        <span>/</span>
        <span className="text-[#0F172A]">{name}</span>
      </nav>

      {/* Business Header Card */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {isSponsored && <SponsoredBadge />}
              {verStatus === "verified" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Verified Business
                </span>
              ) : (
                <span className="rounded-full bg-[#F5F7FA] px-3 py-1 text-xs font-medium text-[#6B7280]">
                  {isSample ? "Illustrative Sample Profile" : `Verification: ${verStatus}`}
                </span>
              )}
              <span className="rounded-full bg-[#EEF2FF] px-3 py-1 text-xs font-medium capitalize text-[#315CF5]">
                {categorySlug.replace(/-/g, " ")}
              </span>
            </div>

            <h1 className="mt-3 font-heading text-3xl font-bold text-[#0F172A]">
              {name}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-[#6B7280]">
              <span className="inline-flex items-center gap-1">
                <Globe2 className="h-4 w-4" />
                {country}
              </span>
              <span>· {industry}</span>
              <span>· {businessType}</span>
              <span className="font-semibold text-[#0F172A]">
                · MOQ: {moq} {moqUnit}
              </span>
            </p>
          </div>

          <a
            href={officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
          >
            Official Website
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[#374151]">{description}</p>

        {capabilities && (
          <div className="mt-5 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-4 text-xs">
            <p className="font-semibold text-[#0F172A]">Manufacturing &amp; Service Capabilities</p>
            <p className="mt-1 text-[#4B5563]">{capabilities}</p>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Products & Partnership Opportunities */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
            <h2 className="flex items-center gap-2 font-heading text-base font-bold text-[#0F172A]">
              <PackageCheck className="h-4 w-4 text-[#C9A227]" />
              Wholesale Products &amp; Services
            </h2>
            <div className="mt-4 space-y-3 text-xs">
              {(dbProducts.length > 0 ? dbProducts : sample?.products ?? []).map((p, idx) => {
                const title = String((p as Record<string, unknown>).title);
                const pType = String((p as Record<string, unknown>).product_type ?? (p as Record<string, unknown>).productType ?? "");
                const pMoq = Number((p as Record<string, unknown>).moq ?? moq);
                return (
                  <div key={idx} className="rounded-xl border border-[#E5E7EB] p-3.5">
                    <p className="font-semibold text-[#0F172A]">{title}</p>
                    <p className="mt-1 text-[#6B7280]">
                      {pType} · MOQ {pMoq} {moqUnit}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {dbOpportunities.length > 0 && (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6">
              <h2 className="font-heading text-base font-bold text-[#0F172A]">
                Open Partnership Opportunities
              </h2>
              <div className="mt-3 space-y-3 text-xs">
                {dbOpportunities.map((op) => (
                  <div key={String(op.id)} className="rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] p-3.5">
                    <p className="font-semibold text-[#0F172A]">{String(op.title)}</p>
                    <p className="mt-1 text-[#4B5563]">{String(op.description)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Wholesale Enquiry & B2B Chat */}
        <div className="lg:col-span-7">
          <BusinessDetailActions
            businessId={id}
            businessName={name}
            isSample={isSample}
          />
        </div>
      </div>
    </div>
  );
}
