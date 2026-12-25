import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["sharp", "postgres", "onnxruntime-node"],
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "9mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Member, board and shop links carry their token in the path. Never leak it in a Referer.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default config;
