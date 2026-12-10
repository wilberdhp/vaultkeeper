import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sin configuración especial por ahora; las cabeceras de seguridad se
  // aplican en src/middleware.ts (CSP con nonce — SECURITY.md SEC-05).
  poweredByHeader: false,
};

export default nextConfig;
