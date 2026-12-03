/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack(config, { dev, isServer, webpack }) {
    if (dev && !isServer) {
      // Next's inline Webpack source maps evaluate module code, which the site's CSP blocks.
      config.plugins = config.plugins.filter(
        plugin => plugin?.constructor?.name !== 'EvalSourceMapDevToolPlugin',
      );
      config.plugins.push(new webpack.SourceMapDevToolPlugin({ filename: '[file].map' }));
    }
    return config;
  },
};

export default nextConfig;
