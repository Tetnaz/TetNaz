import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/Icon";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-page">
      <aside className="auth-brand" aria-hidden="true">
        <Image src="/brand/logo.png" alt="" width={600} height={221} loading="eager" className="auth-brand-logo" />
        <div>
          <span className="eyebrow">Staff portal</span>
          <h2>Run Tetnaz Grafix: orders, invoices and payments</h2>
          <ul>
            <li>
              <Icon name="box" size={18} /> Products, categories and blog posts
            </li>
            <li>
              <Icon name="inbox" size={18} /> Enquiries and quote requests
            </li>
            <li>
              <Icon name="star" size={18} /> Customer reviews
            </li>
            <li>
              <Icon name="wallet" size={18} /> Invoices and bookkeeping
            </li>
          </ul>
        </div>
        <small>We Know Comfort</small>
      </aside>
      <main className="auth-main">
        <div className="auth-card">
          <Link href="/" className="auth-logo">
            <Image src="/brand/logo-dark.png" alt="Tetnaz Grafix" width={600} height={221} loading="eager" />
          </Link>
          {children}
        </div>
        <Link href="/" className="auth-back">
          ← Back to website
        </Link>
      </main>
    </div>
  );
}
