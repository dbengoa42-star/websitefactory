import type { NextConfig } from "next";

const fonts = ["./public/site-fonts/**"];
const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["sharp", "pg", "sanitize-html"],
  outputFileTracingIncludes: { "/**": fonts },
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
};
export default config;
