import type { Metadata } from "next";
import "./admin-base.css";
import "./admin.css";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Admin · Tetnaz Grafix" },
  robots: { index: false, follow: false },
};

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <div className="admin-root">{children}</div>;
}
