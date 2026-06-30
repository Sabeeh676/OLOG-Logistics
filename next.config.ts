import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker only — disabled for Netlify / serverless deploys
  // output: "standalone",
  async headers() {
    if (process.env.NODE_ENV !== "development") {
      return [];
    }

    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          {
            key: "Access-Control-Allow-Methods",
            value: "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          },
          {
            key: "Access-Control-Allow-Headers",
            value: "Content-Type, Authorization, x-tenant-id, x-csrf-token",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
