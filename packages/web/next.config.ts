/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@openclaw/shared'],
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

export default nextConfig;
