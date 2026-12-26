/**
 * Next.js settings. Two builds exist: the full server (default) and an export of
 * plain files (WILDPILE_EXPORT=1) that the Windows folder and phone app ship.
 */
import { networkInterfaces } from 'node:os';

// Dev only: lets phones on the same network load the development version.
const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((net) => net && net.family === 'IPv4' && !net.internal)
  .map((net) => net.address);

const isExport = process.env.WILDPILE_EXPORT === '1';

export default {
  reactStrictMode: true,
  poweredByHeader: false,
  allowedDevOrigins: lanAddresses,
  // An export always uses `.next` as its workspace, so the full build needs its own folder or it gets overwritten.
  ...(isExport ? { output: 'export', distDir: '.next-export' } : { distDir: '.next-server' }),
};
