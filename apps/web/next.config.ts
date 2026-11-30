import type { NextConfig } from 'next';

const config: NextConfig = {
  // Workspace packages ship TypeScript source.
  // tariff-data is imported only through its driver-free subpath, @notice-exorcist/tariff-data/line.
  transpilePackages: ['@notice-exorcist/duty-engine', '@notice-exorcist/notice-extract', '@notice-exorcist/tariff-data'],
};

export default config;
