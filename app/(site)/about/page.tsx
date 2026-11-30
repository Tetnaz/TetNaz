import type { Metadata } from "next";
import Image from "next/image";
import { ClientMarquee, CtaBand, PageHero, ProcessSteps } from "@/components/Blocks";
import { values } from "@/lib/content";

export const metadata: Metadata = {
  title: "About us",
  description: "Tetnaz Grafix is a Nairobi design and printing company trusted by corporate clients for quality signage, print and branding.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About Tetnaz"
        title={<>Five years of <span className="hl">bringing brands to life.</span></>}
        intro="Tetnaz Grafix has grown into a respected printing company and a preferred supplier to some of the largest corporate entities, as well as small businesses, schools and individuals."
      />

      <section className="section section--tight">
        <div className="container about">
          <div className="about__img">
            <Image src="/work/lit-3d-sign.webp" alt="Illuminated 3D sign made by Tetnaz Grafix" fill priority sizes="(max-width: 900px) 100vw, 45vw" />
          </div>
          <div className="about__copy">
            <p className="eyebrow">Our story</p>
            <h2>Design, print and installation under one roof.</h2>
            <p>
              We started with a simple belief: a company&apos;s signage and printed materials are its most visible advert,
              so they deserve to be done properly. Today our team designs, prints, engraves, embroiders, fabricates and
              installs, from our studio on Kweria Road in Nairobi.
            </p>
            <p>
              It is our policy to keep up with the latest print technology and regulations, so our clients always get
              work that looks sharp and lasts.
            </p>
          </div>
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">What we stand for</p>
            <h2>Our values.</h2>
          </div>
          <ul className="value-cards">
            {values.map((v) => (
              <li key={v.title}>
                <h3>{v.title}</h3>
                <p>{v.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <ClientMarquee />

      <section className="section">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">How we work</p>
            <h2>From idea to installed in four steps.</h2>
          </div>
          <ProcessSteps />
        </div>
      </section>

      <CtaBand title="Let's build a brand people remember." />
    </>
  );
}
