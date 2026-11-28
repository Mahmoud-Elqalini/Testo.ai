import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Development-only origins for accessing the Next.js dev server over the local network.
  allowedDevOrigins: ["127.0.0.1", "192.168.1.7", "172.19.128.1"],
};

export default nextConfig;
