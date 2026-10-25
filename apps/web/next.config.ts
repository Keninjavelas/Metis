import type { NextConfig } from "next";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

function websocketOrigin(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol === "https:" ? "wss" : "ws"}://${parsed.host}`;
  } catch {
    return "ws://localhost:8000";
  }
}

const apiWsOrigin = websocketOrigin(apiBaseUrl);

const nextConfig: NextConfig = {
  output: "standalone",
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "Content-Security-Policy",
            value: [
              `default-src 'self' ${apiBaseUrl}`,
              `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${apiBaseUrl} https://assets.lemonsqueezy.com https://app.lemonsqueezy.com`,
              `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://assets.lemonsqueezy.com`,
              `img-src 'self' data: blob: ${apiBaseUrl} https://assets.lemonsqueezy.com https://app.lemonsqueezy.com`,
              `font-src 'self' data: https://fonts.gstatic.com https://assets.lemonsqueezy.com`,
              `connect-src 'self' ${apiBaseUrl} ${apiWsOrigin} https://api.lemonsqueezy.com https://app.lemonsqueezy.com`,
              `frame-src https://app.lemonsqueezy.com https://*.lemonsqueezy.com`,
            ].join("; ") + ";",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
