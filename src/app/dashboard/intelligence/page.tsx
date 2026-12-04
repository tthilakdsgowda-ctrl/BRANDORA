"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { DashboardShell } from "@/components/DashboardShell";
import { BrandIntelligencePanel } from "@/components/BrandIntelligencePanel";
import { LinkButton } from "@/components/ui/Button";

export default function IntelligenceWorkspacePage() {
  const { user, configured, loading: authLoading } = useAuth();
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([]);
  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [loadingBrands, setLoadingBrands] = useState(true);

  useEffect(() => {
    if (!configured || !user) {
      setLoadingBrands(false);
      return;
    }
    fetch("/api/brands?mine=true")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { brands?: { id: string; name: string }[] } | null) => {
        const list = json?.brands ?? [];
        setBrands(list);
        if (list.length > 0) setSelectedBrandId(list[0].id);
      })
      .finally(() => setLoadingBrands(false));
  }, [configured, user]);

  const activeBrand = brands.find((b) => b.id === selectedBrandId);

  return (
    <DashboardShell
      eyebrow="BRANDORA BI Suite"
      title="Global Brand Intelligence & Competitor Analytics"
      subtitle="Aggregated traffic telemetry, product performance, country/category/search intelligence, competitor discovery, and CSV/PDF reporting."
    >
      {!authLoading && (!configured || !user) ? (
        <div className="rounded-2xl border border-[#C9A45C]/45 bg-[#FAF6EE] p-6 text-sm text-[#6B532B]">
          Sign in with your BRANDORA Brand Owner or Administrator account to access brand intelligence reports.
        </div>
      ) : loadingBrands ? (
        <div className="rounded-2xl border border-[#E2E5EB] bg-white p-8 text-sm text-[#6B7280]">
          Loading brand portfolio...
        </div>
      ) : !activeBrand ? (
        <div className="space-y-4 rounded-2xl border border-[#E2E5EB] bg-white p-8">
          <p className="text-sm text-[#6B7280]">
            No registered brands found for your account yet. Register your brand to unlock Brand Intelligence &amp; Benchmarking.
          </p>
          <LinkButton href="/brands/register" variant="primary" size="sm">
            Register Your Brand →
          </LinkButton>
        </div>
      ) : (
        <div className="space-y-5">
          {brands.length > 1 && (
            <div className="flex items-center gap-3 text-xs">
              <span className="font-semibold text-[#111111]">Select Brand:</span>
              <select
                value={selectedBrandId}
                onChange={(e) => setSelectedBrandId(e.target.value)}
                className="h-9 rounded-lg border border-[#E2E5EB] bg-white px-3"
              >
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <BrandIntelligencePanel
            brandId={activeBrand.id}
            brandName={activeBrand.name}
          />
        </div>
      )}
    </DashboardShell>
  );
}
