import Image from "next/image";
import Header from "@/components/Header";
import Gallery from "@/components/Gallery";
import QuoteForm from "@/components/QuoteForm";
import { ArrowIcon, MailIcon, PhoneIcon, PinIcon, WhatsAppIcon } from "@/components/Icons";
import { business, clients, nav, process, services, values, whatsappLink } from "@/lib/content";

export default function Home() {
  const quickQuote = whatsappLink("Hi Tetnaz Grafix, I'd like a quote.");

  return (
    <>
      <Header />

      <main id="top">
        {/* HERO */}
        <section className="hero">
          <div className="container hero__inner">
            <div className="hero__copy">
              <p className="eyebrow">
                <span className="cmyk" aria-hidden="true">
                  <i /><i /><i /><i />
                </span>
                Design · Print · Brand · Nairobi
              </p>
              <h1>
                We breathe life into <span className="hl">print.</span>
              </h1>
              <p className="lead">
                Signage, banners, branded apparel, cups, gifts and business print. Designed, produced and installed by one
                team, for companies that want to be seen.
              </p>
              <div className="hero__ctas">
                <a className="btn btn--primary btn--lg" href={quickQuote} target="_blank" rel="noopener">
                  <WhatsAppIcon /> Get a quote on WhatsApp
                </a>
                <a className="btn btn--ghost btn--lg" href="#work">
                  See our work <ArrowIcon />
                </a>
              </div>
              <dl className="hero__stats">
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
              </dl>
            </div>

            <div className="hero__collage" aria-hidden="true">
              <div className="tile tile--a">
                <Image src="/work/lit-3d-sign.webp" alt="" fill priority sizes="(max-width: 900px) 60vw, 30vw" />
              </div>
              <div className="tile tile--b">
                <Image src="/work/hoodies.webp" alt="" fill priority sizes="(max-width: 900px) 40vw, 20vw" />
              </div>
              <div className="tile tile--c">
                <Image src="/work/printed-cups.webp" alt="" fill sizes="(max-width: 900px) 40vw, 20vw" />
              </div>
              <div className="tile tile--d">
                <Image src="/work/vehicle-branding.webp" alt="" fill sizes="(max-width: 900px) 60vw, 30vw" />
              </div>
            </div>
          </div>
        </section>

        {/* CLIENTS */}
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

        {/* SERVICES */}
        <section id="services" className="section">
          <div className="container">
            <div className="section__head">
              <p className="eyebrow">What we do</p>
              <h2>Everything your brand prints, under one roof.</h2>
              <p className="section__sub">From one business card to a full branding rollout with signage, uniforms and gifts.</p>
            </div>
            <ul className="services">
              {services.map((s) => (
                <li className="service" key={s.title}>
                  <div className="service__img">
                    <Image src={s.image} alt={s.title} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" />
                  </div>
                  <div className="service__body">
                    <h3>{s.title}</h3>
                    <ul>
                      {s.items.map((i) => (
                        <li key={i}>{i}</li>
                      ))}
                    </ul>
                    <a href={whatsappLink(`Hi Tetnaz Grafix, I'd like a quote for ${s.title.toLowerCase()}.`)} target="_blank" rel="noopener" className="service__link">
                      Ask for a quote <ArrowIcon size={16} />
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* WORK */}
        <section id="work" className="section section--alt">
          <div className="container">
            <div className="section__head section__head--row">
              <div>
                <p className="eyebrow">Our work</p>
                <h2>Recent projects.</h2>
              </div>
              <p className="section__sub">Real jobs from our studio. Tap any image to see it larger.</p>
            </div>
            <Gallery />
          </div>
        </section>

        {/* PROCESS */}
        <section id="process" className="section">
          <div className="container">
            <div className="section__head">
              <p className="eyebrow">How it works</p>
              <h2>From idea to installed in four steps.</h2>
            </div>
            <ol className="process">
              {process.map((p) => (
                <li key={p.step}>
                  <span className="process__step">{p.step}</span>
                  <h3>{p.title}</h3>
                  <p>{p.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ABOUT */}
        <section id="about" className="section section--alt">
          <div className="container about">
            <div className="about__img">
              <Image src="/work/large-format.webp" alt="Large format printing in the Tetnaz Grafix studio" fill sizes="(max-width: 900px) 100vw, 45vw" />
            </div>
            <div className="about__copy">
              <p className="eyebrow">About Tetnaz</p>
              <h2>A Nairobi print house corporate clients rely on.</h2>
              <p>
                Over five years Tetnaz Grafix has grown into a respected printing company and a preferred supplier to
                businesses large and small. We keep up with the latest print technology and regulations, so your brand
                always looks its best.
              </p>
              <ul className="values">
                {values.map((v) => (
                  <li key={v.title}>
                    <h3>{v.title}</h3>
                    <p>{v.body}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* QUOTE + CONTACT */}
        <section id="contact" className="section quote">
          <div className="container quote__inner">
            <div className="quote__copy">
              <p className="eyebrow">Get a quote</p>
              <h2>Let&apos;s build a brand people remember.</h2>
              <p className="section__sub">Tell us what you need and we&apos;ll reply on WhatsApp with a price and turnaround time.</p>
              <ul className="contact-list">
                <li>
                  <PhoneIcon /> <a href={`tel:${business.phoneE164}`}>{business.phoneDisplay}</a>
                </li>
                <li>
                  <MailIcon /> <a href={`mailto:${business.email}`}>{business.email}</a>
                </li>
                <li>
                  <PinIcon />{" "}
                  <a href={business.mapUrl} target="_blank" rel="noopener">
                    {business.address}
                  </a>
                </li>
              </ul>
            </div>
            <QuoteForm />
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer__inner">
          <div>
            <Image src="/brand/logo.png" alt="Tetnaz Grafix" width={120} height={44} />
            <p>{business.tagline}.</p>
          </div>
          <nav aria-label="Footer">
            {nav.map((n) => (
              <a key={n.href} href={n.href}>
                {n.label}
              </a>
            ))}
          </nav>
          <div className="footer__social">
            <a href={business.socials.facebook} target="_blank" rel="noopener">Facebook</a>
            <a href={business.socials.instagram} target="_blank" rel="noopener">Instagram</a>
            <a href={business.socials.x} target="_blank" rel="noopener">X</a>
          </div>
        </div>
        <p className="container footer__copy">© {new Date().getFullYear()} {business.name}. All rights reserved.</p>
      </footer>

      <a className="wa-float" href={quickQuote} target="_blank" rel="noopener" aria-label="Chat on WhatsApp">
        <WhatsAppIcon size={28} />
      </a>
    </>
  );
}
