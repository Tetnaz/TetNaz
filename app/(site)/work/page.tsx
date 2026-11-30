import type { Metadata } from "next";
import Gallery from "@/components/Gallery";
import { ClientMarquee, CtaBand, PageHero } from "@/components/Blocks";
import { work } from "@/lib/content";

export const metadata: Metadata = {
  title: "Our work",
  description: "Portfolio of signage, apparel, drinkware, gifts and print produced by Tetnaz Grafix in Nairobi.",
  alternates: { canonical: "/work" },
};

export default function WorkPage() {
  return (
    <>
      <PageHero
        eyebrow="Portfolio"
        title={<>Work we&apos;re <span className="hl">proud of.</span></>}
        intro="Real jobs from our studio, from illuminated signs to personalised bottles. Filter by type and tap any image to see it larger."
      />
      <section className="section section--tight">
        <div className="container">
          <Gallery items={work} />
        </div>
      </section>
      <ClientMarquee />
      <CtaBand title="Want something like this?" />
    </>
  );
}
