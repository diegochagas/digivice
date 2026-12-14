/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  // src/instrumentation.ts (config validation at boot) runs without a flag since Next 15;
  // the old experimental.instrumentationHook option was removed.
};

export default nextConfig;
