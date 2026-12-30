import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Bottom-left would sit on the console sidebar footer.
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
