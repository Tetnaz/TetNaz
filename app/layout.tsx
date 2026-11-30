import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Inter } from "next/font/google";
import "./globals.css";

const display = Space_Grotesk({ subsets: ["latin"], variable: "--font-display", weight: ["500", "600", "700"] });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Tetnaz Grafix | Design, Print & Branding in Nairobi",
  description:
    "Signage, large format printing, branded apparel, cups, gifts and business print. Designed, printed and installed by Tetnaz Grafix in Nairobi.",
  icons: { icon: "/brand/logo.png" },
};

export const viewport: Viewport = { themeColor: "#0b0d0a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
