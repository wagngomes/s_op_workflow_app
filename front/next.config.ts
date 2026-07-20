import type { NextConfig } from 'next'
import path from 'path'

const nextConfig: NextConfig = {
  output: 'standalone',
  // Raiz do monorepo — o standalone espelha essa estrutura.
  // server.js ficará em .next/standalone/front/server.js
  outputFileTracingRoot: path.resolve(__dirname, '..'),
}

export default nextConfig
