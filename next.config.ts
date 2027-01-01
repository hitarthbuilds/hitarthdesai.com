import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      // Pictures and fonts in /public never change under the same name for long; let browsers and the CDN keep them a day and revalidate quietly after.
      { source: "/assets/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/media/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }] },
    ];
  },
  async redirects() {
    return [
      // Canonical host: www → apex, as the Netlify site did.
      { source: "/:path*", has: [{ type: "host", value: "www.hitarthdesai.com" }], destination: "https://hitarthdesai.com/:path*", permanent: true },
      // The pages of the site before this one, sent to where the same thing lives now.
      { source: "/services", destination: "/pricing", permanent: true },
      { source: "/notes", destination: "/blog", permanent: true },
      { source: "/projects", destination: "/work", permanent: true },
      { source: "/projects/shah-bv", destination: "/work/shahbv", permanent: true },
      { source: "/projects/:slug(seerflow|shott|fossae|barenature|reaxon)", destination: "/work/:slug", permanent: true },
      // The cost guides have no index of their own; Pricing is where they are listed.
      { source: "/cost", destination: "/pricing", permanent: false },
      // The open-source tools had case studies of their own; they are listed on Systems now.
      { source: "/projects/:slug", destination: "/systems", permanent: true },
    ];
  },
};

export default nextConfig;
