import type { Metadata } from "next";
import { Inter, Manrope } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { FavoritesProvider } from "@/context/FavoritesContext";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { AIShoppingAssistant } from "@/components/AIShoppingAssistant";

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

export const metadata: Metadata = {
  title: "BRANDORA — Discover. Compare. Connect. Shop.",
  description:
    "Global brand discovery and shopping platform. Discover brands, explore products, compare verified offers, and visit official brand websites.",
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
        <AuthProvider>
          <FavoritesProvider>
            <Header />
            <main className="min-h-[70vh]">{children}</main>
            <Footer />
            <AIShoppingAssistant />
          </FavoritesProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
