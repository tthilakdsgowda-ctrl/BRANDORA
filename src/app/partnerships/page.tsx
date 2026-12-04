import type { Metadata } from "next";
import Link from "next/link";
import { Globe2, ShieldCheck, Layers } from "lucide-react";
import { PartnershipForm } from "@/components/PartnershipForm";
import { buildSeoMetadata } from "@/lib/seo/config";

export const metadata: Metadata = buildSeoMetadata({
  title: "International & Affiliate Partnerships | BRANDORA",
  description:
    "Partner with BRANDORA across global brand onboarding, approved affiliate merchant programs, media collaboration, and regional market expansion.",
  canonicalPath: "/partnerships",
});

export default function PartnershipsPage() {
  return (
    <div className="bg-[#FFFFFF]">
      <section className="border-b border-[#E5E7EB] bg-[#F5F7FA] py-12">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-xs text-[#6B7280]">
            <Link href="/" className="hover:text-[#0F172A]">Home</Link>
            <span>/</span>
            <span className="text-[#0F172A]">Partnerships</span>
          </div>
          <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
            BRANDORA Global Partnerships
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#6B7280] sm:text-base">
            Collaborate with BRANDORA across verified brand directories, compliant affiliate merchant
            networks, editorial guides, and localized international storefronts.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                icon: Globe2,
                title: "International Market Expansion",
                desc: "Launch country discovery collections tailored to India, US, UK, Japan, and Europe with localized currency pricing.",
              },
              {
                icon: Layers,
                title: "Merchant & Affiliate Integrations",
                desc: "All partner networks activate strictly after contractual approval and full disclosure compliance.",
              },
              {
                icon: ShieldCheck,
                title: "Transparent Review Workflow",
                desc: "Every application is logged, vetted by administrators, and audited for business legitimacy.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-xl border border-[#E5E7EB] bg-white p-5">
                  <Icon className="h-5 w-5 text-[#C9A227]" />
                  <h2 className="mt-3 font-heading text-sm font-bold text-[#0F172A]">
                    {item.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280]">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <PartnershipForm />
      </section>
    </div>
  );
}
