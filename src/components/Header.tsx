"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Heart,
  LayoutDashboard,
  Menu,
  Search,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useFavorites } from "@/context/FavoritesContext";
import { Button, LinkButton } from "@/components/ui/Button";

const NAV_LINKS = [
  { href: "/discover", label: "Discover" },
  { href: "/brands", label: "Explore Brands" },
  { href: "/products", label: "Products" },
  { href: "/categories", label: "Categories" },
  { href: "/trending", label: "Trending" },
  { href: "/deals", label: "Deals" },
  { href: "/community", label: "Community" },
  { href: "/business-network", label: "B2B Network" },
  { href: "/advertise", label: "Advertise" },
];

const DASHBOARD_LINKS = [
  { href: "/dashboard/customer", label: "Customer Dashboard" },
  { href: "/dashboard/brand", label: "Brand Dashboard" },
  { href: "/dashboard/business", label: "B2B Console" },
  { href: "/dashboard/advertising", label: "Advertising Dashboard" },
  { href: "/dashboard/admin", label: "Admin Dashboard" },
];

export function Header() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dashOpen, setDashOpen] = useState(false);
  const { savedProducts, hydrated } = useFavorites();
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-50 border-b border-[#ECEEF2] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-[70px] max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-7">
        {/* Left: Logo & Desktop Nav */}
        <div className="flex items-center gap-7">
          <Link
            href="/"
            aria-label="BRANDORA Home"
            className="flex shrink-0 items-center focus-ring rounded-lg"
          >
            <img
              src="/logos/brandora-primary-light.svg"
              alt="BRANDORA"
              className="h-8 w-auto"
            />
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {NAV_LINKS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-ring ${
                    active
                      ? "bg-[#F5F6F8] font-semibold text-[#111111]"
                      : "text-[#6B7280] hover:bg-[#F5F6F8] hover:text-[#111111]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Search, Saved, Dashboards, Auth, Mobile Toggle */}
        <div className="flex items-center gap-2.5">
          <Link
            href="/search"
            aria-label="Search BRANDORA"
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E5EB] bg-white text-[#111111] transition-colors hover:border-[#CBD0D9] hover:bg-[#F5F6F8] focus-ring"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>

          <Link
            href="/dashboard/customer"
            aria-label="Saved products and Customer Dashboard"
            className="relative flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E5EB] bg-white text-[#111111] transition-colors hover:border-[#CBD0D9] hover:bg-[#F5F6F8] focus-ring"
          >
            <Heart className="h-4 w-4" aria-hidden="true" />
            {hydrated && savedProducts.length > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#315CF5] px-1 text-[10px] font-semibold text-white">
                {savedProducts.length}
              </span>
            )}
          </Link>

          {/* Desktop Dashboards Menu */}
          <div className="relative hidden lg:block">
            <button
              type="button"
              onClick={() => setDashOpen((v) => !v)}
              aria-expanded={dashOpen}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#E2E5EB] bg-white px-3 text-[13px] font-medium text-[#111111] transition-colors hover:border-[#CBD0D9] hover:bg-[#F5F6F8] focus-ring"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-[#6B7280]" aria-hidden="true" />
              Dashboards
              <ChevronDown className="h-3.5 w-3.5 text-[#6B7280]" aria-hidden="true" />
            </button>

            {dashOpen && (
              <div
                className="absolute right-0 mt-2 w-56 rounded-xl border border-[#E2E5EB] bg-white p-1.5 shadow-card"
                onMouseLeave={() => setDashOpen(false)}
              >
                {DASHBOARD_LINKS.map((d) => (
                  <Link
                    key={d.href}
                    href={d.href}
                    onClick={() => setDashOpen(false)}
                    className="block rounded-lg px-3 py-2 text-[13px] font-medium text-[#111111] hover:bg-[#F5F6F8] focus-ring"
                  >
                    {d.label}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-2">
            {user ? (
              <>
                <span className="rounded-lg bg-[#F5F6F8] px-2.5 py-1.5 text-xs font-medium text-[#111111]">
                  {user.email} ({user.role})
                </span>
                <Button variant="outline" size="sm" onClick={() => logout()}>
                  Logout
                </Button>
              </>
            ) : (
              <LinkButton href="/auth" variant="primary" size="sm">
                Sign In
              </LinkButton>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E2E5EB] bg-white text-[#111111] lg:hidden focus-ring"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#ECEEF2] bg-white px-5 py-4 lg:hidden">
          <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-2">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg border border-[#E2E5EB] bg-[#F5F6F8] px-3 py-2 text-center text-[13px] font-medium text-[#111111] hover:bg-[#ECEEF2]"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/pricing"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg border border-[#E2E5EB] bg-[#F5F6F8] px-3 py-2 text-center text-[13px] font-medium text-[#111111]"
            >
              Pricing
            </Link>
            <Link
              href="/search"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg border border-[#E2E5EB] bg-[#F5F6F8] px-3 py-2 text-center text-[13px] font-medium text-[#111111]"
            >
              Search
            </Link>
          </nav>

          <div className="mt-3 border-t border-[#ECEEF2] pt-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Account Dashboards
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DASHBOARD_LINKS.map((d) => (
                <Link
                  key={d.href}
                  href={d.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg border border-[#E2E5EB] px-3 py-2 text-xs font-medium text-[#111111] hover:bg-[#F5F6F8]"
                >
                  {d.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-3">
            <LinkButton
              href="/auth"
              variant="primary"
              size="md"
              className="w-full"
            >
              Sign In / Register
            </LinkButton>
          </div>
        </div>
      )}
    </header>
  );
}
