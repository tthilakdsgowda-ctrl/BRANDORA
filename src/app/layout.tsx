import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { FavoritesProvider } from "@/context/FavoritesContext";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { AIShoppingAssistant } from "@/components/AIShoppingAssistant";
import { JsonLd } from "@/components/JsonLd";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { getSiteUrl } from "@/lib/seo/config";
import {
  buildOrganizationSchema,
  buildWebSiteSchema,
} from "@/lib/seo/structuredData";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const siteUrl = getSiteUrl();
const gscVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "BRANDORA — Discover. Compare. Connect. Shop.",
    template: "%s",
  },
  description:
    "Global brand discovery and shopping platform. Discover verified brands, explore products, compare identical offers, and visit official brand websites.",
  alternates: {
    canonical: siteUrl,
  },
  openGraph: {
    type: "website",
    siteName: "BRANDORA",
    title: "BRANDORA — Global Brand Discovery & Shopping Platform",
    description:
      "Discover verified global brands, compare identical product offers, and connect directly with official storefronts.",
    url: siteUrl,
    images: [{ url: `${siteUrl}/logos/app-icon.svg`, alt: "BRANDORA" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "BRANDORA — Discover. Compare. Connect. Shop.",
    description:
      "Global brand discovery and shopping platform connecting shoppers with official brand stores worldwide.",
  },
  ...(gscVerification ? { verification: { google: gscVerification } } : {}),
  icons: {
    icon: "/logos/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${manrope.variable} ${inter.variable}`}>
      <body className="min-h-screen bg-white text-[#111111] antialiased">
        <JsonLd data={buildOrganizationSchema()} />
        <JsonLd data={buildWebSiteSchema()} />
        <AuthProvider>
          <FavoritesProvider>
            <Header />
            <main className="min-h-[70vh]">{children}</main>
            <Footer />
            <AIShoppingAssistant />
          </FavoritesProvider>
        </AuthProvider>
        <GoogleAnalytics />
      </body>
    </html>
  );
}
