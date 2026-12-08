import { copyFile } from "node:fs/promises";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const emulatorCspOrigins = env.VITE_USE_FIREBASE_EMULATORS === "true"
    ? " http://127.0.0.1:9099 http://localhost:9099 http://127.0.0.1:5000 http://localhost:5000"
    : "";

  return {
    // Relative URLs work both on the GitHub project URL and the custom domain.
    base: "./",
    plugins: [
      {
        name: "github-pages-spa-fallback",
        async closeBundle() {
          await copyFile("dist/index.html", "dist/404.html");
        },
      },
      {
        name: "firebase-emulator-csp",
        transformIndexHtml(html, context) {
          if (!context.server || !emulatorCspOrigins) return html;
          return html.replace(/(connect-src[^;]*)(;)/, `$1${emulatorCspOrigins}$2`);
        },
      },
    ],
  };
});
