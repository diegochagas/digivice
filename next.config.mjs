/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  // Runs src/instrumentation.ts at boot (config validation). Stable from Next 15.
  experimental: { instrumentationHook: true },
};

export default nextConfig;
