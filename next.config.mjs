/** @type {import('next').NextConfig} */
const nextConfig = {
  // Menghasilkan server mandiri (.next/standalone) agar image Docker kecil.
  output: "standalone",
};
export default nextConfig;
