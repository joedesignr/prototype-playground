import type { NextConfig } from "next";

// cacheComponents stays off: the public route relies on `dynamicParams = false`
// so unknown or private slugs hard-404 instead of rendering at request time.
const nextConfig: NextConfig = {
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
