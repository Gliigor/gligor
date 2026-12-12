import { defineConfig } from "vitest/config";
import path from "path";

// Unit tests for the root site only (plannr/, gligor-admin/ and gligor-ai/ have their own).
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
