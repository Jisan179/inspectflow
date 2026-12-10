import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() {
    return [
      { source: "/app/projects/:projectId/triage", destination: "/app/projects/:projectId/tickets?assigneeId=unassigned", permanent: false },
      { source: "/app/my-reports", destination: "/app/projects", permanent: false },
    ];
  },
};

export default config;
