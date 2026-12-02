import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@spirillion/shared",
    "@spirillion/engine",
    "@spirillion/catalog",
    "@spirillion/db",
  ],
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

export default nextConfig;
