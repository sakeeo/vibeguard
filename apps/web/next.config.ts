import type { NextConfig } from "next";

const config: NextConfig = {
  // Paket workspace diekspor sebagai sumber TypeScript.
  transpilePackages: [
    "@vibeguard/core",
    "@vibeguard/db",
    "@vibeguard/queue",
    "@vibeguard/net",
    "@vibeguard/collector",
    "@vibeguard/rules",
    "@vibeguard/scanner",
    "@vibeguard/worker",
    "@vibeguard/supabase",
  ],
  // Modul native / berat yang harus dimuat Node apa adanya.
  serverExternalPackages: ["better-sqlite3", "playwright-core", "undici", "postgres"],
  poweredByHeader: false,
  webpack(cfg, { isServer }) {
    // Sumber TS memakai import ".js" (gaya NodeNext) → arahkan ke file .ts.
    cfg.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    if (isServer) {
      // Diimpor dari paket workspace yang di-transpile → serverExternalPackages tidak berlaku; tandai eksplisit.
      const external = ["better-sqlite3", "playwright-core", "undici", "postgres"];
      cfg.externals = [...(Array.isArray(cfg.externals) ? cfg.externals : [cfg.externals]), Object.fromEntries(external.map((m) => [m, `commonjs ${m}`]))];
    }
    return cfg;
  },
};

export default config;
