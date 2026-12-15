import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // small self-contained server for the Docker image (Vercel ignores this)
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
