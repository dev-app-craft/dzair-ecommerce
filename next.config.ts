import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: false,
  outputFileTracingIncludes: {
    "/**": ["./node_modules/.prisma/client/**"],
  },
  allowedDevOrigins: ["127.0.0.1", "preview.vercel.run", "*.vercel.run", "preview.p4.mlaiworld.com", "*.mlaiworld.com"],
};

export default withNextIntl(nextConfig);
