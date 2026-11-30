import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Inter } from "next/font/google";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { WhatsAppIcon } from "@/components/Icons";
import { business, siteUrl, whatsappLink } from "@/lib/content";
import "./globals.css";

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

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  name: business.name,
  description: "Design, printing, signage and branding company in Nairobi, Kenya.",
  url: siteUrl,
  telephone: business.phoneE164,
  email: business.email,
  image: `${siteUrl}/work/lit-3d-sign.webp`,
  logo: `${siteUrl}/brand/logo.png`,
  address: {
    "@type": "PostalAddress",
    streetAddress: "Machagucha Building, Kweria Rd",
    addressLocality: business.city,
    addressCountry: business.country,
  },
  areaServed: "Kenya",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <a className="skip" href="#main">Skip to content</a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
        <a className="wa-float" href={whatsappLink("Hi Tetnaz Grafix, I'd like a quote.")} target="_blank" rel="noopener" aria-label="Chat on WhatsApp">
          <WhatsAppIcon size={28} />
        </a>
      </body>
    </html>
  );
}
