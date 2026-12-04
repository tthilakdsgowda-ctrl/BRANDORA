import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, FileText, ShieldAlert } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  LEGAL_DOCUMENT_TEMPLATES,
  type LegalDocKey,
  type LegalDocumentTemplate,
} from "@/lib/security/trust";

export const dynamic = "force-dynamic";

interface LegalPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: LegalPageProps): Promise<Metadata> {
  const { slug } = await params;
  const tpl = LEGAL_DOCUMENT_TEMPLATES.find((d) => d.doc_key === slug);
  if (!tpl) {
    return { title: "Legal Document Not Found | BRANDORA" };
  }
  return {
    title: `${tpl.title} | BRANDORA Legal & Trust`,
    description: tpl.summary,
    alternates: { canonical: `/legal/${tpl.doc_key}` },
  };
}

export default async function LegalDocumentPage({ params }: LegalPageProps) {
  const { slug } = await params;
  const fallback = LEGAL_DOCUMENT_TEMPLATES.find((d) => d.doc_key === (slug as LegalDocKey));
  if (!fallback) {
    notFound();
  }

  let doc: LegalDocumentTemplate & { id?: string; counsel_reviewed_by?: string | null } = fallback;
  let versions: Array<{
    id: string;
    version: string;
    review_status: string;
    change_note: string | null;
    created_at: string;
  }> = [];

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data: dbDoc } = await supabase
      .from("legal_documents")
      .select("*")
      .eq("doc_key", slug)
      .maybeSingle();

    if (dbDoc) {
      doc = dbDoc as LegalDocumentTemplate & {
        id?: string;
        counsel_reviewed_by?: string | null;
      };
      const { data: history } = await supabase
        .from("legal_document_versions")
        .select("id, version, review_status, change_note, created_at")
        .eq("document_id", dbDoc.id)
        .order("created_at", { ascending: false })
        .limit(15);
      versions = history ?? [];
    }
  }

  const isApproved = doc.review_status === "counsel_reviewed_approved";

  return (
    <div className="bg-[#FFFFFF]">
      <section className="border-b border-[#E5E7EB] bg-[#F5F7FA]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
            <Link href="/" className="hover:text-[#0F172A]">Home</Link>
            <span>/</span>
            <Link href="/legal" className="hover:text-[#0F172A]">Legal &amp; Trust</Link>
            <span>/</span>
            <span className="text-[#0F172A]">{doc.title}</span>
          </div>

          <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#0F172A]">
                  Version {doc.version}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${
                    isApproved
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  {isApproved ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Counsel Reviewed
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Draft Pending Legal Counsel Review
                    </>
                  )}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[#6B7280]">
                  <Clock className="h-3.5 w-3.5" />
                  Updated {String(doc.updated_at).slice(0, 10)}
                </span>
              </div>

              <h1 className="mt-3 font-heading text-3xl font-bold tracking-tight text-[#0F172A]">
                {doc.title}
              </h1>
              <p className="mt-2 max-w-3xl text-sm text-[#6B7280]">{doc.summary}</p>
            </div>

            <Link
              href="/legal/report-ip"
              className="inline-flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#0F172A]"
            >
              <ShieldAlert className="h-4 w-4 text-[#C9A227]" />
              File IP or Abuse Report
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {!isApproved && (
              <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
                <p className="font-semibold">Legal Review Notice</p>
                <p className="mt-1">
                  This document is maintained in status{" "}
                  <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                    {doc.review_status}
                  </code>
                  . All statutory terms, jurisdiction clauses, and refund/privacy notices must be
                  reviewed by qualified legal professionals before formal publication.
                </p>
              </div>
            )}

            <article className="rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:p-8">
              <div className="whitespace-pre-wrap text-sm leading-7 text-[#1F2937]">
                {doc.content}
              </div>
            </article>

            {versions.length > 0 && (
              <div className="mt-8 rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-6">
                <h2 className="font-heading text-base font-semibold text-[#0F172A]">
                  Document Version History
                </h2>
                <div className="mt-4 space-y-3">
                  {versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#0F172A]">v{ver.version}</span>
                        {ver.change_note && (
                          <span className="ml-2 text-[#6B7280]">— {ver.change_note}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[#6B7280]">
                        <span className="rounded bg-[#F5F7FA] px-2 py-0.5 font-mono text-[11px]">
                          {ver.review_status}
                        </span>
                        <span>{String(ver.created_at).slice(0, 10)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <aside className="lg:col-span-4">
            <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-5">
              <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-[#0F172A]">
                <FileText className="h-4 w-4 text-[#C9A227]" />
                All BRANDORA Legal Policies
              </h2>
              <ul className="mt-4 space-y-1.5 text-xs">
                {LEGAL_DOCUMENT_TEMPLATES.map((item) => {
                  const active = item.doc_key === doc.doc_key;
                  return (
                    <li key={item.doc_key}>
                      <Link
                        href={`/legal/${item.doc_key}`}
                        className={`block rounded-lg px-3 py-2 font-medium transition ${
                          active
                            ? "bg-[#0F172A] text-white"
                            : "text-[#374151] hover:bg-white hover:text-[#0F172A]"
                        }`}
                      >
                        {item.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
