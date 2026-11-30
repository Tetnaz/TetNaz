import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Gallery from "@/components/Gallery";
import QuoteForm from "@/components/QuoteForm";
import { Faq, PageHero } from "@/components/Blocks";
import { ArrowIcon, WhatsAppIcon } from "@/components/Icons";
import { getService, services, whatsappLink, work } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return services.map((s) => ({ slug: s.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = getService((await params).slug);
  if (!s) return {};
  return {
    title: `${s.title} in Nairobi`,
    description: s.short,
    alternates: { canonical: `/services/${s.slug}` },
    openGraph: { images: [s.image] },
  };
}

export default async function ServicePage({ params }: Props) {
  const s = getService((await params).slug);
  if (!s) notFound();
  const related = work.filter((w) => w.service === s.slug);
  const others = services.filter((o) => o.slug !== s.slug).slice(0, 4);

  return (
    <>
      <PageHero eyebrow={`Services / ${s.title}`} title={s.title} intro={s.intro}>
        <div className="hero__ctas">
          <a className="btn btn--primary btn--lg" href={whatsappLink(`Hi Tetnaz Grafix, I'd like a quote for ${s.title.toLowerCase()}.`)} target="_blank" rel="noopener">
            <WhatsAppIcon /> Quote on WhatsApp
          </a>
          <a className="btn btn--ghost btn--lg" href="#quote">Use the quote form</a>
        </div>
      </PageHero>

      <section className="section section--tight">
        <div className="container service-detail">
          <div className="service-detail__img">
            <Image src={s.image} alt={s.title} fill priority sizes="(max-width: 900px) 100vw, 45vw" />
          </div>
          <div>
            <p className="eyebrow">What we offer</p>
            <ul className="offer">
              {s.offer.map((o) => (
                <li key={o.title}>
                  <h3>{o.title}</h3>
                  <p>{o.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="section section--alt">
          <div className="container">
            <div className="section__head section__head--row">
              <div>
                <p className="eyebrow">Our work</p>
                <h2>{s.title} we&apos;ve produced.</h2>
              </div>
              <Link href="/work" className="text-link">Full portfolio <ArrowIcon size={16} /></Link>
            </div>
            <Gallery items={related} filters={false} />
          </div>
        </section>
      )}

      <section className="section" id="quote">
        <div className="container quote__inner">
          <div>
            <p className="eyebrow">Get a quote</p>
            <h2>Tell us about your {s.title.toLowerCase()} job.</h2>
            <p className="section__sub">We&apos;ll reply with a price and turnaround time.</p>
            {s.faqs.length > 0 && (
              <div className="mt">
                <Faq items={s.faqs} />
              </div>
            )}
          </div>
          <QuoteForm defaultService={s.title} />
        </div>
      </section>

      <section className="section section--alt">
        <div className="container">
          <div className="section__head">
            <p className="eyebrow">More services</p>
            <h2>Everything else we do.</h2>
          </div>
          <ul className="mini-services">
            {others.map((o) => (
              <li key={o.slug}>
                <Link href={`/services/${o.slug}`}>
                  <span className="mini-services__img"><Image src={o.image} alt="" fill sizes="80px" /></span>
                  <span>
                    <strong>{o.title}</strong>
                    <small>{o.short}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
