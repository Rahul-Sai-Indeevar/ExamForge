import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@examforge/core", "@examforge/db", "@examforge/ui"],
  typescript: {
    ignoreBuildErrors: false,
  },
};

export default nextConfig;
