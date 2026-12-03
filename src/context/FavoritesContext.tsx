"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";

interface FavoritesContextValue {
  savedProducts: string[];
  favouriteBrands: string[];
  recentlyViewed: string[];
  recentlyViewedBrands: string[];
  interests: string[];
  hydrated: boolean;
  toggleSavedProduct: (productId: string) => void;
  toggleFavouriteBrand: (brandId: string) => void;
  recordProductView: (productId: string) => void;
  recordBrandView: (brandId: string) => void;
  clearViewingHistory: () => Promise<void>;
  setLocalInterests: (cats: string[]) => void;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);
const STORAGE_KEY = "brandora_user_preferences_v1";

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
  const { user, configured } = useAuth();
  const [savedProducts, setSavedProducts] = useState<string[]>([
    "veloce-h1-anc",
    "kanso-luminaire",
  ]);
  const [favouriteBrands, setFavouriteBrands] = useState<string[]>([
    "nordic-atelier",
    "kanso-living",
  ]);
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>([
    "veloce-h1-anc",
    "nordic-storm-trench",
    "chronos-01-ti",
  ]);
  const [recentlyViewedBrands, setRecentlyViewedBrands] = useState<string[]>([
    "veloce-audio",
    "nordic-atelier",
  ]);
  const [interests, setInterests] = useState<string[]>([
    "Electronics",
    "Fashion",
    "Home",
  ]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{
          savedProducts: string[];
          favouriteBrands: string[];
          recentlyViewed: string[];
          recentlyViewedBrands: string[];
          interests: string[];
        }>;
        if (Array.isArray(parsed.savedProducts)) setSavedProducts(parsed.savedProducts);
        if (Array.isArray(parsed.favouriteBrands)) setFavouriteBrands(parsed.favouriteBrands);
        if (Array.isArray(parsed.recentlyViewed)) setRecentlyViewed(parsed.recentlyViewed);
        if (Array.isArray(parsed.recentlyViewedBrands))
          setRecentlyViewedBrands(parsed.recentlyViewedBrands);
        if (Array.isArray(parsed.interests)) setInterests(parsed.interests);
      }
    } catch {
      // Ignore storage read errors.
    } finally {
      setHydrated(true);
    }
  }, []);

  // Sync favourites, interests & recently viewed from Supabase when authenticated
  useEffect(() => {
    if (!configured || !user) return;
    let cancelled = false;

    fetch("/api/favourites")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { favourites?: { brand_id?: string; product_id?: string }[] } | null) => {
        if (cancelled || !data?.favourites) return;
        setFavouriteBrands(
          data.favourites
            .map((f) => f.brand_id)
            .filter((id): id is string => Boolean(id))
        );
        setSavedProducts(
          data.favourites
            .map((f) => f.product_id)
            .filter((id): id is string => Boolean(id))
        );
      })
      .catch(() => {});

    fetch("/api/customer/recently-viewed")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { recentlyViewed?: { brand_id?: string; product_id?: string }[] } | null) => {
        if (cancelled || !data?.recentlyViewed) return;
        const prods = data.recentlyViewed
          .map((r) => r.product_id)
          .filter((id): id is string => Boolean(id));
        const brs = data.recentlyViewed
          .map((r) => r.brand_id)
          .filter((id): id is string => Boolean(id));
        if (prods.length > 0) setRecentlyViewed(prods);
        if (brs.length > 0) setRecentlyViewedBrands(brs);
      })
      .catch(() => {});

    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { profile?: { interests?: string[] } } | null) => {
        if (cancelled || !data?.profile?.interests) return;
        setInterests(data.profile.interests);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [configured, user]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          savedProducts,
          favouriteBrands,
          recentlyViewed,
          recentlyViewedBrands,
          interests,
        })
      );
    } catch {
      // Ignore storage write errors.
    }
  }, [
    savedProducts,
    favouriteBrands,
    recentlyViewed,
    recentlyViewedBrands,
    interests,
    hydrated,
  ]);

  const toggleSavedProduct = (productId: string) => {
    const exists = savedProducts.includes(productId);
    setSavedProducts((prev) =>
      exists ? prev.filter((id) => id !== productId) : [productId, ...prev]
    );
    if (configured && user) {
      if (exists) {
        fetch(`/api/favourites?productId=${encodeURIComponent(productId)}`, {
          method: "DELETE",
        }).catch(() => {});
      } else {
        fetch("/api/favourites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId }),
        }).catch(() => {});
      }
    }
  };

  const toggleFavouriteBrand = (brandId: string) => {
    const exists = favouriteBrands.includes(brandId);
    setFavouriteBrands((prev) =>
      exists ? prev.filter((id) => id !== brandId) : [brandId, ...prev]
    );
    if (configured && user) {
      if (exists) {
        fetch(`/api/favourites?brandId=${encodeURIComponent(brandId)}`, {
          method: "DELETE",
        }).catch(() => {});
      } else {
        fetch("/api/favourites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ brandId }),
        }).catch(() => {});
      }
    }
  };

  const recordProductView = (productId: string) => {
    setRecentlyViewed((prev) =>
      [productId, ...prev.filter((id) => id !== productId)].slice(0, 12)
    );
    if (configured && user) {
      fetch("/api/customer/recently-viewed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      }).catch(() => {});
    }
  };

  const recordBrandView = (brandId: string) => {
    setRecentlyViewedBrands((prev) =>
      [brandId, ...prev.filter((id) => id !== brandId)].slice(0, 12)
    );
    if (configured && user) {
      fetch("/api/customer/recently-viewed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId }),
      }).catch(() => {});
    }
  };

  const clearViewingHistory = async () => {
    setRecentlyViewed([]);
    setRecentlyViewedBrands([]);
    if (configured && user) {
      await fetch("/api/customer/recently-viewed", { method: "DELETE" }).catch(
        () => {}
      );
    }
  };

  return (
    <FavoritesContext.Provider
      value={{
        savedProducts,
        favouriteBrands,
        recentlyViewed,
        recentlyViewedBrands,
        interests,
        hydrated,
        toggleSavedProduct,
        toggleFavouriteBrand,
        recordProductView,
        recordBrandView,
        clearViewingHistory,
        setLocalInterests: setInterests,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error("useFavorites must be used inside FavoritesProvider");
  }
  return ctx;
}
