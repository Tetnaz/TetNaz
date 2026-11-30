import type { Metadata } from "next";
import { CtaBand, Faq, PageHero, ProcessSteps, ServiceCard } from "@/components/Blocks";
import { generalFaqs, services } from "@/lib/content";

export const metadata: Metadata = {
  title: "Services",
  description: "Signage, large format printing, apparel, cups and bottles, gifts, business print, staff IDs and vehicle branding in Nairobi.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <>
      <PageHero
        eyebrow="Services"
        title={<>Design, print &amp; branding, <span className="hl">all in-house.</span></>}
        intro="Eight service lines, one team. From a box of business cards to a full rollout of signage, uniforms and corporate gifts."
      />
      <section className="section section--tight">
        <div className="container">
          <ul className="services">
            {services.map((s) => (
              <ServiceCard key={s.slug} s={s} />
            ))}
          </ul>
        </div>
      </section>
      <section className="section section--alt">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">How it works</p>
            <h2>From idea to installed in four steps.</h2>
          </div>
          <ProcessSteps />
        </div>
      </section>
      <section className="section">
        <div className="container split">
          <div>
            <p className="eyebrow">FAQ</p>
            <h2>Common questions.</h2>
          </div>
          <Faq items={generalFaqs} />
        </div>
      </section>
      <CtaBand />
    </>
  );
}
