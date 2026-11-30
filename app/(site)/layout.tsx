import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { WhatsAppIcon } from "@/components/Icons";
import { business, siteUrl, whatsappLink } from "@/lib/content";
import "../globals.css";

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

// Public website: header, footer and the floating WhatsApp button.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <main id="main">{children}</main>
      <Footer />
      <a className="wa-float" href={whatsappLink("Hi Tetnaz Grafix, I'd like a quote.")} target="_blank" rel="noopener" aria-label="Chat on WhatsApp">
        <WhatsAppIcon size={28} />
      </a>
    </div>
  );
}
