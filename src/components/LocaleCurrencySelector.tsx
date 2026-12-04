"use client";

import { useEffect, useState } from "react";
import { Globe } from "lucide-react";
import {
  SUPPORTED_CURRENCIES,
  SUPPORTED_LANGUAGES,
  type SupportedCurrency,
  type SupportedLanguage,
} from "@/lib/growth/i18n";

export function LocaleCurrencySelector() {
  const [lang, setLang] = useState<SupportedLanguage>("en");
  const [currency, setCurrency] = useState<SupportedCurrency>("USD");

  useEffect(() => {
    try {
      const savedLang = window.localStorage.getItem("brandora_language") as SupportedLanguage | null;
      const savedCur = window.localStorage.getItem("brandora_currency") as SupportedCurrency | null;
      if (savedLang && SUPPORTED_LANGUAGES.some((l) => l.code === savedLang)) {
        setLang(savedLang);
      }
      if (savedCur && savedCur in SUPPORTED_CURRENCIES) {
        setCurrency(savedCur);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function updateLanguage(next: SupportedLanguage) {
    setLang(next);
    const meta = SUPPORTED_LANGUAGES.find((l) => l.code === next);
    if (meta) {
      setCurrency(meta.defaultCurrency);
      try {
        window.localStorage.setItem("brandora_currency", meta.defaultCurrency);
        document.cookie = `brandora_currency=${meta.defaultCurrency}; path=/; max-age=31536000; SameSite=Lax`;
      } catch {
        // ignore
      }
    }
    try {
      window.localStorage.setItem("brandora_language", next);
      document.cookie = `brandora_locale=${next}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // ignore
    }
  }

  function updateCurrency(next: SupportedCurrency) {
    setCurrency(next);
    try {
      window.localStorage.setItem("brandora_currency", next);
      document.cookie = `brandora_currency=${next}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // ignore
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <Globe className="h-3.5 w-3.5 text-[#9CA3AF]" aria-hidden="true" />
      <label className="sr-only" htmlFor="brandora-lang-select">
        Language &amp; Region
      </label>
      <select
        id="brandora-lang-select"
        value={lang}
        onChange={(e) => updateLanguage(e.target.value as SupportedLanguage)}
        className="rounded-lg border border-[#2A303E] bg-[#131722] px-2.5 py-1 text-xs text-white focus:outline-none"
      >
        {SUPPORTED_LANGUAGES.map((opt) => (
          <option key={opt.code} value={opt.code}>
            {opt.label}
          </option>
        ))}
      </select>

      <label className="sr-only" htmlFor="brandora-currency-select">
        Display Currency
      </label>
      <select
        id="brandora-currency-select"
        value={currency}
        onChange={(e) => updateCurrency(e.target.value as SupportedCurrency)}
        className="rounded-lg border border-[#2A303E] bg-[#131722] px-2.5 py-1 text-xs text-white focus:outline-none"
      >
        {Object.values(SUPPORTED_CURRENCIES).map((c) => (
          <option key={c.code} value={c.code}>
            {c.label}
          </option>
        ))}
      </select>
    </div>
  );
}
