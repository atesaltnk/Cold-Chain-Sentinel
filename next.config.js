/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Keep libSQL's native bindings out of the bundle; required at runtime.
    serverComponentsExternalPackages: ["@libsql/client", "libsql"]
  }
};

module.exports = nextConfig;
