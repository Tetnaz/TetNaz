import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Inter } from "next/font/google";
import { business, siteUrl } from "@/lib/content";

const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700"] });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Tetnaz Grafix | Design, Print & Branding in Nairobi",
    template: "%s | Tetnaz Grafix",
  },
  description:
    "Signage, large format printing, branded apparel, cups, gifts and business print. Designed, printed and installed by Tetnaz Grafix in Nairobi.",
  icons: { icon: "/brand/logo.png" },
  openGraph: { type: "website", locale: "en_KE", siteName: business.name },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#0b0d0a" };

// Root layout: fonts only. The public site (app/(site)) and the admin (app/admin)
// each bring their own styles, so neither leaks into the other.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
