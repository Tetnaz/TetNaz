import Link from "next/link";
import SiteLayout from "./(site)/layout";
import { services } from "@/lib/content";

export default function NotFound() {
  return (
    <SiteLayout>
    <section className="page-hero not-found">
      <div className="container">
        <p className="eyebrow">404</p>
        <h1>This page didn&apos;t make it to print.</h1>
        <p className="lead">The page you&apos;re looking for has moved or doesn&apos;t exist. Try one of these instead:</p>
        <div className="filters">
          <Link className="chip is-active" href="/">Home</Link>
          {services.slice(0, 4).map((s) => (
            <Link key={s.slug} className="chip" href={`/services/${s.slug}`}>{s.title}</Link>
          ))}
          <Link className="chip" href="/contact">Contact</Link>
        </div>
      </div>
    </section>
    </SiteLayout>
  );
}
