import { defineConfig } from "vite";

const base = process.env.GITHUB_ACTIONS === "true"
  ? "/discord-webhook.deleter/"
  : "/";

export default defineConfig({
  base,
  build: {
    target: "es2022",
    sourcemap: false
  }
});
