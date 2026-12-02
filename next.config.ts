import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  images: { unoptimized: true },
  // Markdown twins: /faq.md serves the markdown version of /faq.
  async rewrites() {
    return { beforeFiles: [{ source: "/:path*.md", destination: "/md/:path*" }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;

// Gives `next dev` a local R2 bucket.
void initOpenNextCloudflareForDev();
