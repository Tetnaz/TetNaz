import Image from "next/image";
import Link from "next/link";
import { clients, processSteps, type Service, whatsappLink } from "@/lib/content";
import { ArrowIcon, WhatsAppIcon } from "./Icons";

export function PageHero({ eyebrow, title, intro, children }: { eyebrow: string; title: React.ReactNode; intro?: string; children?: React.ReactNode }) {
  return (
    <section className="page-hero">
      <div className="container">
        <p className="eyebrow">
          <span className="cmyk" aria-hidden="true"><i /><i /><i /><i /></span>
          {eyebrow}
        </p>
        <h1>{title}</h1>
        {intro && <p className="lead">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

export function ServiceCard({ s }: { s: Service }) {
  return (
    <li className="service">
      <Link href={`/services/${s.slug}`} className="service__img">
        <Image src={s.image} alt={s.title} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" />
      </Link>
      <div className="service__body">
        <h3>
          <Link href={`/services/${s.slug}`}>{s.title}</Link>
        </h3>
        <ul>
          {s.items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
        <Link href={`/services/${s.slug}`} className="service__link">
          Learn more <ArrowIcon size={16} />
        </Link>
      </div>
    </li>
  );
}

export function ClientMarquee() {
  return (
    <section className="clients" aria-label="Clients">
      <p className="container clients__label">Trusted by brands, businesses and institutions</p>
      <div className="marquee">
        <div className="marquee__track">
          {[...clients, ...clients].map((src, i) => (
            <div className="marquee__logo" key={i} aria-hidden={i >= clients.length}>
              <Image src={src} alt={i < clients.length ? "Client logo" : ""} width={140} height={70} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ProcessSteps() {
  return (
    <ol className="process">
      {processSteps.map((p) => (
        <li key={p.step}>
          <span className="process__step">{p.step}</span>
          <h3>{p.title}</h3>
          <p>{p.body}</p>
        </li>
      ))}
    </ol>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="faq">
      {items.map((f) => (
        <details key={f.q}>
          <summary>{f.q}</summary>
          <p>{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function CtaBand({ title = "Have a job in mind?", body = "Tell us what you need and we'll come back to you with a price and turnaround time." }: { title?: string; body?: string }) {
  return (
    <section className="cta-band">
      <div className="container cta-band__inner">
        <div>
          <h2>{title}</h2>
          <p>{body}</p>
        </div>
        <div className="cta-band__actions">
          <Link className="btn btn--dark btn--lg" href="/contact#quote">
            Request a quote <ArrowIcon />
          </Link>
          <a className="btn btn--outline-dark btn--lg" href={whatsappLink("Hi Tetnaz Grafix, I'd like a quote.")} target="_blank" rel="noopener">
            <WhatsAppIcon /> WhatsApp us
          </a>
        </div>
      </div>
    </section>
  );
}
