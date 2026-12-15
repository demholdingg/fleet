/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone", // image Docker kecil: hanya berkas yang dibutuhkan untuk menjalankan
  experimental: {
    // driver PostgreSQL berjalan di server dan tidak ikut di-bundle
    serverComponentsExternalPackages: ["pg"],
  },
};
export default nextConfig;
