import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { formats: ["image/avif", "image/webp"] },
  // Artwork and receipt uploads go through server actions (Vercel caps requests at 4.5 MB).
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // Keep links to the old WordPress site working.
  async redirects() {
    return [
      { source: "/sevices", destination: "/services", permanent: true },
      { source: "/sevices/:path*", destination: "/services", permanent: true },
      { source: "/home", destination: "/", permanent: true },
      { source: "/feed", destination: "/", permanent: true },
      { source: "/wp-admin/:path*", destination: "/", permanent: false },
      { source: "/wp-login.php", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
