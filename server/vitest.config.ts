import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      // Tests act as the registered Android app (keys.ts appCheckOpts subject). ENV=dev unlocks the *ForTest RPCs.
      miniflare: { bindings: { ALLOWED_APP_IDS: "1:423665555857:android:abc123", ADMIN_UIDS: "uid-admin", ATLAS_SALT: "test-salt", ENV: "dev" } },
    }),
  ],
  test: { testTimeout: 120_000 },
});
