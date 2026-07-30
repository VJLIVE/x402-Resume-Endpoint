import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow the API route to receive large PDF uploads (up to 10 MB)
  api: {
    bodyParser: false,
  },
};

export default nextConfig;
