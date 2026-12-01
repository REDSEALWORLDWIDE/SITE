import type { NextConfig } from "next";

// The backend (backend/optum). Every path this site has no page or file for goes there:
// /api/auth/*, and everything the game client and the Xbox 360 player ask the site for
// (/session/v1, /Game/PlaceLauncher.ashx, /asset/?id=...). Same host, so they share the
// session cookie.
const backend = process.env.OPTUM_BACKEND ?? "http://127.0.0.1:5026";

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      // Backend paths under a folder the site has pages in (/games/[id]): sent there first.
      beforeFiles: [
        {
          source: "/games/:name(list-json|default-sorts|moreresultsuncached-json|list-users-games-json)",
          destination: `${backend}/games/:name`,
        },
      ],
      afterFiles: [],
      fallback: [
        {
          source: "/:path*",
          destination: `${backend}/:path*`,
        },
      ],
    };
  },
  experimental: {
    agentFeedback: true,
  },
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
