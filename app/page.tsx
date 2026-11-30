import Image from "next/image";
import Link from "next/link";
import Gallery from "@/components/Gallery";
import { ClientMarquee, CtaBand, ProcessSteps, ServiceCard } from "@/components/Blocks";
import HeroSlider from "@/components/HeroSlider";
import { ArrowIcon } from "@/components/Icons";
import { services, values, work } from "@/lib/content";

export default function Home() {
  return (
    <>
      <HeroSlider />

      <section className="stats-strip" aria-label="Tetnaz at a glance">
        <dl className="container stats-strip__inner">
          <div>
            <dt>5+</dt>
            <dd>years printing in Nairobi</dd>
          </div>
          <div>
            <dt>8</dt>
            <dd>service lines under one roof</dd>
          </div>
          <div>
            <dt>In-house</dt>
            <dd>design, print &amp; installation</dd>
          </div>
          <div>
            <dt>17+</dt>
            <dd>brands &amp; institutions served</dd>
          </div>
        </dl>
      </section>


      <section className="section">
        <div className="container">
          <div className="section__head section__head--row">
            <div>
              <p className="eyebrow">What we do</p>
              <h2>Everything your brand prints, under one roof.</h2>
            </div>
            <Link href="/services" className="text-link">All services <ArrowIcon size={16} /></Link>
          </div>
          <ul className="services">
            {services.map((s) => (
              <ServiceCard key={s.slug} s={s} />
            ))}
          </ul>
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <div className="section__head section__head--row">
            <div>
              <p className="eyebrow">Our work</p>
              <h2>Recent projects.</h2>
            </div>
            <Link href="/work" className="text-link">View full portfolio <ArrowIcon size={16} /></Link>
          </div>
          <Gallery items={work.slice(0, 12)} filters={false} />
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">How it works</p>
            <h2>From idea to installed in four steps.</h2>
          </div>
          <ProcessSteps />
        </div>
      </section>

      <section className="section section--alt">
        <div className="container about">
          <div className="about__img">
            <Image src="/work/large-format.webp" alt="Large format printing in the Tetnaz Grafix studio" fill sizes="(max-width: 900px) 100vw, 45vw" />
          </div>
          <div className="about__copy">
            <p className="eyebrow">Why Tetnaz</p>
            <h2>A Nairobi print house corporate clients rely on.</h2>
            <p>
              Over five years Tetnaz Grafix has grown into a respected printing company and a preferred supplier to
              businesses large and small.
            </p>
            <ul className="values">
              {values.map((v) => (
                <li key={v.title}>
                  <h3>{v.title}</h3>
                  <p>{v.body}</p>
                </li>
              ))}
            </ul>
            <Link href="/about" className="text-link">More about us <ArrowIcon size={16} /></Link>
          </div>
        </div>
      </section>

      <ClientMarquee />

      <CtaBand />
    </>
  );
}
