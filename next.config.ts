import type { NextConfig } from "next";

// Versão do deploy: o app compara com /versao.json e recarrega sozinho quando sai versão nova.
const VERSAO = process.env.VERCEL_GIT_COMMIT_SHA || "dev";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_VERSAO: VERSAO },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
