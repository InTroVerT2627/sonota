import type { NextConfig } from "next";
import path from "path";

// Monorepo root (one level up from dashboard/)
const ROOT = path.resolve(process.cwd(), "..");

const nextConfig: NextConfig = {
  turbopack: {
    // Set the monorepo root so relative imports in interceptor/ and shared/
    // resolve correctly when Turbopack follows them from the dashboard.
    root: ROOT,

    resolveAlias: {
      // Allow dashboard code to import as "@shared/..." and "@interceptor/..."
      "@shared": path.join(ROOT, "shared"),
      "@interceptor": path.join(ROOT, "interceptor"),
    },

    resolveExtensions: [".tsx", ".ts", ".jsx", ".js", ".json"],
  },
};

export default nextConfig;
