/** @type {import('next').NextConfig} */
const nextConfig = {
  // Disabling static export to stabilize development routing
  // Removed withPWA to eliminate service worker interference during debugging
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    unoptimized: true,
  },
};

module.exports = nextConfig;
