import type { Metadata } from "next";
import QuoteForm from "@/components/QuoteForm";
import { Faq, PageHero } from "@/components/Blocks";
import { MailIcon, PhoneIcon, PinIcon, WhatsAppIcon } from "@/components/Icons";
import { business, generalFaqs, mapEmbedUrl, mapUrl, whatsappLink } from "@/lib/content";

export const metadata: Metadata = {
  title: "Contact & quotes",
  description: "Get a quote from Tetnaz Grafix. Call or WhatsApp +254 112 514527, or visit us at Machagucha Building, Kweria Rd, Nairobi.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <>
      <PageHero
        eyebrow="Contact"
        title={<>Let&apos;s talk about <span className="hl">your next job.</span></>}
        intro="Request a quote below, or reach us directly. We usually reply the same working day."
      />

      <section className="section section--tight" id="quote">
        <div className="container quote__inner">
          <div>
            <ul className="contact-cards">
              <li>
                <a href={whatsappLink("Hi Tetnaz Grafix, I'd like a quote.")} target="_blank" rel="noopener">
                  <WhatsAppIcon size={22} />
                  <span><strong>WhatsApp</strong>{business.phoneDisplay}</span>
                </a>
              </li>
              <li>
                <a href={`tel:${business.phoneE164}`}>
                  <PhoneIcon size={22} />
                  <span><strong>Call</strong>{business.phoneDisplay}</span>
                </a>
              </li>
              <li>
                <a href={`mailto:${business.email}`}>
                  <MailIcon size={22} />
                  <span><strong>Email</strong>{business.email}</span>
                </a>
              </li>
              <li>
                <a href={mapUrl} target="_blank" rel="noopener">
                  <PinIcon size={22} />
                  <span><strong>Visit</strong>{business.address}</span>
                </a>
              </li>
            </ul>
            <p className="hours">Open {business.hours}</p>
          </div>
          <QuoteForm />
        </div>
      </section>

      <section className="map">
        <iframe title="Map showing Tetnaz Grafix on Kweria Road, Nairobi" src={mapEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      </section>

      <section className="section">
        <div className="container split">
          <div>
            <p className="eyebrow">FAQ</p>
            <h2>Before you ask.</h2>
          </div>
          <Faq items={generalFaqs} />
        </div>
      </section>
    </>
  );
}
