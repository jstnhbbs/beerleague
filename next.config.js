/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    trailingSlash: true,
    // The share images read their fonts from disk.
    experimental: { outputFileTracingIncludes: { '/share/**/*': ['./lib/assets/*'] } },
}

module.exports = nextConfig
