export type SupportedCurrency = "USD" | "INR" | "GBP" | "EUR" | "JPY";
export type SupportedLanguage = "en" | "en-IN" | "en-GB" | "de" | "ja" | "fr";

export interface CurrencyConfig {
  code: SupportedCurrency;
  symbol: string;
  approxUsdMultiplier: number;
  label: string;
}

export const SUPPORTED_CURRENCIES: Record<SupportedCurrency, CurrencyConfig> = {
  USD: { code: "USD", symbol: "$", approxUsdMultiplier: 1, label: "USD ($)" },
  INR: { code: "INR", symbol: "₹", approxUsdMultiplier: 84, label: "INR (₹)" },
  GBP: { code: "GBP", symbol: "£", approxUsdMultiplier: 0.79, label: "GBP (£)" },
  EUR: { code: "EUR", symbol: "€", approxUsdMultiplier: 0.92, label: "EUR (€)" },
  JPY: { code: "JPY", symbol: "¥", approxUsdMultiplier: 150, label: "JPY (¥)" },
};

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  regionLabel: string;
  defaultCurrency: SupportedCurrency;
  heroTagline: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: "en",
    label: "English (Global)",
    regionLabel: "Global",
    defaultCurrency: "USD",
    heroTagline: "Discover. Compare. Connect. Shop.",
  },
  {
    code: "en-IN",
    label: "English (India)",
    regionLabel: "India",
    defaultCurrency: "INR",
    heroTagline: "Discover verified Indian and global storefronts.",
  },
  {
    code: "en-GB",
    label: "English (UK)",
    regionLabel: "United Kingdom",
    defaultCurrency: "GBP",
    heroTagline: "Explore British heritage and global flagship labels.",
  },
  {
    code: "de",
    label: "Deutsch / EN (DE)",
    regionLabel: "Germany & EU",
    defaultCurrency: "EUR",
    heroTagline: "Entdecken Sie verifizierte globale Marken & Stores.",
  },
  {
    code: "ja",
    label: "日本語 / EN (JP)",
    regionLabel: "Japan",
    defaultCurrency: "JPY",
    heroTagline: "世界の認定ブランドと公式ストアを発見。",
  },
  {
    code: "fr",
    label: "Français / EN (FR)",
    regionLabel: "France & EU",
    defaultCurrency: "EUR",
    heroTagline: "Découvrez des marques vérifiées dans le monde entier.",
  },
];

/**
 * Formats an integer cents USD amount into a localized currency estimate for international UX.
 * Storefront checkout always honors the merchant's official currency.
 */
export function formatLocalizedAmount(
  amountUsd: number,
  currency: SupportedCurrency = "USD"
): string {
  const cfg = SUPPORTED_CURRENCIES[currency] ?? SUPPORTED_CURRENCIES.USD;
  const converted = amountUsd * cfg.approxUsdMultiplier;
  if (currency === "JPY" || currency === "INR") {
    return `${cfg.symbol}${Math.round(converted).toLocaleString("en-US")}`;
  }
  return `${cfg.symbol}${converted.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
