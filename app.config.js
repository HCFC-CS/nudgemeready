/**
 * App config with build variants.
 *
 * - Default / APP_VARIANT=v3 → "Nudge me Ready v3" (0.3.0) — new TestFlight track, can sit beside v2
 * - APP_VARIANT=v2 → original "Nudge me Ready" (0.2.0) identity — only rebuild from a v2 commit if needed
 *
 * Build v3:
 *   eas build --platform ios --profile v3
 */

const appJson = require("./app.json");

const variant = process.env.APP_VARIANT === "v2" ? "v2" : "v3";
const isV3 = variant === "v3";

const base = appJson.expo;

/** Build-time secrets. Empty app.json values stay empty unless the env var is set. */
function secretFromEnv(name) {
  const value = process.env[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function withSecrets(extra) {
  const injected = {
    passwordResetApiUrl: secretFromEnv("PASSWORD_RESET_API_URL"),
    passwordResetApiSecret: secretFromEnv("PASSWORD_RESET_API_SECRET"),
    alexaBridgeUrl: secretFromEnv("ALEXA_BRIDGE_URL"),
    alexaBridgeSecret: secretFromEnv("ALEXA_BRIDGE_SECRET"),
    revenueCatApiKeyIOS: secretFromEnv("REVENUECAT_API_KEY_IOS"),
    revenueCatApiKeyAndroid: secretFromEnv("REVENUECAT_API_KEY_ANDROID")
  };
  const next = { ...extra };
  for (const [key, value] of Object.entries(injected)) {
    if (value) {
      next[key] = value;
    }
  }
  return next;
}

module.exports = {
  ...base,
  name: isV3 ? "Nudge me Ready v3" : base.name,
  slug: base.slug,
  version: isV3 ? "0.3.0" : "0.2.0",
  scheme: isV3 ? "nudge-me-v3" : base.scheme,
  ios: {
    ...base.ios,
    bundleIdentifier: isV3 ? "com.helencunliffe.nudgeme.v3" : base.ios.bundleIdentifier,
    buildNumber: base.ios.buildNumber
  },
  android: {
    ...base.android,
    package: isV3 ? "com.helencunliffe.nudgeme.v3" : base.android.package,
    versionCode: base.android.versionCode
  },
  extra: withSecrets({
    ...base.extra,
    appVariant: variant
  })
};
