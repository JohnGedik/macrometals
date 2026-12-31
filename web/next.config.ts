import type { NextConfig } from "next";
import { commoditySlugs } from "./src/lib/topic-path";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  async redirects() {
    return commoditySlugs.map((commodity) => ({
      source: `/tag/${commodity}`,
      destination: `/${commodity}`,
      permanent: true,
    }));
  },
  async rewrites() {
    return commoditySlugs.map((commodity) => ({
      source: `/${commodity}`,
      destination: `/tag/${commodity}`,
    }));
  },
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    "/*": ["./content/articles/**/*.md", "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
  },
  serverExternalPackages: ["pdfjs-dist", "@napi-rs/canvas"],
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
