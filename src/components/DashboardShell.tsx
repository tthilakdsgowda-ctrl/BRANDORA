"use client";

import React from "react";
import { useAuth } from "@/context/AuthContext";

export interface DashboardTab {
  id: string;
  label: string;
  badge?: string | number;
}

interface DashboardShellProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  statusBadge?: React.ReactNode;
  tabs: DashboardTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  children: React.ReactNode;
}

export function DashboardShell({
  eyebrow,
  title,
  subtitle,
  statusBadge,
  tabs,
  activeTab,
  onTabChange,
  children,
}: DashboardShellProps) {
  const { configured } = useAuth();
  return (
    <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-7">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#315CF5]">
            {eyebrow}
          </p>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-[#111111]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-sm text-[#6B7280]">{subtitle}</p>
          )}
        </div>
        {statusBadge}
      </div>

      {!configured && (
        <div className="mb-7 rounded-xl border border-[#C9A45C]/40 bg-[#FAF6EE] px-4 py-3 text-xs sm:text-sm text-[#6B532B]">
          <strong>Preview Mode:</strong> Supabase credentials are not configured in this environment, so live database persistence is inactive.
        </div>
      )}

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[248px_1fr]">
        <aside
          aria-label="Dashboard navigation"
          className="rounded-2xl border border-[#E2E5EB] bg-[#F5F6F8] p-3 lg:sticky lg:top-24"
        >
          <div className="flex flex-col gap-1">
            {tabs.map((tab) => {
              const active = tab.id === activeTab;
              const { configured } = useAuth();
  return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-[13.5px] transition-colors focus-ring ${
                    active
                      ? "bg-white font-semibold text-[#111111] shadow-soft"
                      : "font-medium text-[#6B7280] hover:bg-[#ECEEF2] hover:text-[#111111]"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge !== "" && (
                    <span className="rounded-full border border-[#E2E5EB] bg-[#F5F6F8] px-2 py-0.5 text-[11px] font-semibold text-[#111111]">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
