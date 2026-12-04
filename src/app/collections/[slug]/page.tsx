import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Globe2 } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shared BRANDORA Collection",
  description: "Publicly shared brand and product wishlist curated on BRANDORA.",
};

export default async function PublicSharedCollectionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) notFound();

  const { data: collection } = await supabase
    .from("collections")
    .select(
      "id, name, description, is_public, share_slug, created_at, collection_items(id, brands(slug, name, country), products(slug, title, price_cents, currency))"
    )
    .eq("share_slug", slug)
    .eq("is_public", true)
    .maybeSingle();

  if (!collection) notFound();

  const items = Array.isArray(collection.collection_items)
    ? collection.collection_items
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-[#0F172A]">
          <Globe2 className="h-3.5 w-3.5 text-[#C9A227]" />
          Public Shared Collection
        </span>
        <h1 className="mt-3 font-heading text-3xl font-bold text-[#0F172A]">
          {collection.name}
        </h1>
        {collection.description && (
          <p className="mt-2 text-sm text-[#6B7280]">{collection.description}</p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.length === 0 ? (
          <p className="text-sm text-[#6B7280]">No items added to this collection yet.</p>
        ) : (
          items.map((item: Record<string, unknown>) => {
            const b = item.brands as { slug?: string; name?: string; country?: string } | null;
            const p = item.products as { slug?: string; title?: string; price_cents?: number; currency?: string } | null;
            if (p?.slug) {
              return (
                <Link
                  key={String(item.id)}
                  href={`/products/${p.slug}`}
                  className="rounded-xl border border-[#E5E7EB] bg-white p-4 hover:border-[#315CF5]"
                >
                  <p className="font-semibold text-[#0F172A]">{p.title}</p>
                  <p className="mt-1 text-xs text-[#315CF5]">
                    ${((p.price_cents ?? 0) / 100).toFixed(2)} {p.currency ?? "USD"}
                  </p>
                </Link>
              );
            }
            if (b?.slug) {
              return (
                <Link
                  key={String(item.id)}
                  href={`/brands/${b.slug}`}
                  className="rounded-xl border border-[#E5E7EB] bg-white p-4 hover:border-[#315CF5]"
                >
                  <p className="font-semibold text-[#0F172A]">{b.name}</p>
                  <p className="mt-1 text-xs text-[#6B7280]">{b.country}</p>
                </Link>
              );
            }
            return null;
          })
        )}
      </div>
    </div>
  );
}
