/** @type {import('next').NextConfig} */
const nextConfig = {
  // MuPDF ships a WASM binary; keep it external so it loads correctly
  // in the serverless function instead of being bundled.
  serverExternalPackages: ["mupdf"],
  outputFileTracingIncludes: {
    "/api/ingest": ["./node_modules/mupdf/dist/**"],
  },
};
export default nextConfig;
