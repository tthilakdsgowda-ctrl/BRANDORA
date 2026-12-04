import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert, FileText, ArrowRight, Scale, ShieldCheck } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  LEGAL_DOCUMENT_TEMPLATES,
  type LegalDocumentTemplate,
} from "@/lib/security/trust";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Legal, Trust & Compliance Hub | BRANDORA",
  description:
    "Platform legal policies, brand verification standards, affiliate disclosures, advertising rules, and intellectual property complaint channels.",
};

export default async function LegalHubPage() {
  let docs: LegalDocumentTemplate[] = LEGAL_DOCUMENT_TEMPLATES;
  let source = "template";

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase
      .from("legal_documents")
      .select("*")
      .order("title", { ascending: true });
    if (data && data.length > 0) {
      const byKey = new Map(data.map((d) => [d.doc_key, d]));
      docs = LEGAL_DOCUMENT_TEMPLATES.map(
        (tpl) => (byKey.get(tpl.doc_key) as LegalDocumentTemplate | undefined) ?? tpl
      );
      source = "database";
    }
  }

  const hasDraftDocs = docs.some(
    (d) => d.review_status !== "counsel_reviewed_approved"
  );

  return (
    <div className="bg-[#FFFFFF]">
      <section className="border-b border-[#E5E7EB] bg-[#F5F7FA]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#6B7280]">
            <Link href="/" className="hover:text-[#0F172A]">
              Home
            </Link>
            <span>/</span>
            <span className="text-[#0F172A]">Legal &amp; Trust Hub</span>
          </div>

          <div className="mt-5 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#0F172A]">
                <Scale className="h-3.5 w-3.5 text-[#C9A227]" />
                Trust, Legal &amp; Compliance
              </div>
              <h1 className="mt-3 font-heading text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl">
                BRANDORA Legal &amp; Trust Center
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#6B7280] sm:text-base">
                Transparent platform governance covering privacy, acceptable use, advertising
                disclosures, affiliate attribution, brand verification, and intellectual property
                protection.
              </p>
            </div>

            <Link
              href="/legal/report-ip"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1E293B]"
            >
              <ShieldAlert className="h-4 w-4 text-[#C9A227]" />
              Report Copyright / Impersonation
            </Link>
          </div>

          {hasDraftDocs && (
            <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">
                  Notice: Draft Policies Pending Qualified Legal Counsel Review ({source})
                </p>
                <p className="mt-1">
                  One or more policy documents below are currently marked{" "}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                    draft_pending_legal_review
                  </code>
                  . Operational templates must be reviewed and approved by qualified legal counsel
                  before serving as final binding legal agreements.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {docs.map((doc) => {
            const approved = doc.review_status === "counsel_reviewed_approved";
            return (
              <Link
                key={doc.doc_key}
                href={`/legal/${doc.doc_key}`}
                className="group flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-6 transition hover:border-[#0F172A] hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="rounded-lg bg-[#F5F7FA] p-2 text-[#0F172A]">
                      <FileText className="h-4 w-4" />
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        approved
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {approved ? "Counsel Approved" : "Draft Pending Review"}
                    </span>
                  </div>

                  <h2 className="mt-4 font-heading text-lg font-semibold text-[#0F172A] group-hover:text-[#0F172A]">
                    {doc.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-[#6B7280]">
                    {doc.summary}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#E5E7EB] pt-4 text-xs text-[#6B7280]">
                  <span>
                    v{doc.version} · Updated {String(doc.updated_at).slice(0, 10)}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#0F172A] group-hover:translate-x-0.5 transition">
                    Read <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
