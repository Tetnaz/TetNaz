import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { formats: ["image/avif", "image/webp"] },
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
