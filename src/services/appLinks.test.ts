import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { APP_IDENTITIES, APPLE_TEAM_ID, ASSOCIATED_DOMAINS } from "./appLinks";

const require = createRequire(import.meta.url);

function loadVariant(variant: "v2" | "v3") {
  process.env.APP_VARIANT = variant === "v2" ? "v2" : "v3";
  const configPath = require.resolve("../../app.config.js");
  const appJsonPath = require.resolve("../../app.json");
  delete require.cache[configPath];
  delete require.cache[appJsonPath];
  const config = require("../../app.config.js") as {
    scheme: string;
    version: string;
    ios: { bundleIdentifier: string; associatedDomains?: string[] };
    android: { package: string };
  };
  return {
    scheme: config.scheme,
    version: config.version,
    bundleIdentifier: config.ios.bundleIdentifier,
    packageName: config.android.package,
    associatedDomains: config.ios.associatedDomains ?? []
  };
}

describe("app identities", () => {
    it("keeps v2 and v3 schemes, bundles, and associated domains", () => {
    const previous = process.env.APP_VARIANT;
    try {
      const v2 = loadVariant("v2");
      const v3 = loadVariant("v3");
      expect(v2).toMatchObject({
        scheme: "nudge-me",
        version: "0.2.0",
        bundleIdentifier: "com.helencunliffe.nudgeme",
        packageName: "com.helencunliffe.nudgeme"
      });
      expect(v3).toMatchObject({
        scheme: "nudge-me-v3",
        version: "0.3.0",
        bundleIdentifier: "com.helencunliffe.nudgeme.v3",
        packageName: "com.helencunliffe.nudgeme.v3"
      });
      for (const identity of [v2, v3]) {
        expect(identity.associatedDomains).toEqual([...ASSOCIATED_DOMAINS]);
      }
    } finally {
      if (previous === undefined) {
        delete process.env.APP_VARIANT;
      } else {
        process.env.APP_VARIANT = previous;
      }
    }
  });

  it("lists both app identities for invite and recover links", () => {
    const association = JSON.parse(
      readFileSync(new URL("../../website/.well-known/apple-app-site-association", import.meta.url), "utf8")
    ) as {
      applinks: { details: Array<{ appID: string; paths: string[] }> };
    };
    const expectedPaths = ["/invite", "/invite/*", "/recover", "/recover/*"];
    const appIds = association.applinks.details.map((entry) => entry.appID);
    for (const identity of APP_IDENTITIES) {
      const appID = `${APPLE_TEAM_ID}.${identity.bundleIdentifier}`;
      expect(appIds).toContain(appID);
      const entry = association.applinks.details.find((item) => item.appID === appID);
      expect(entry?.paths).toEqual(expectedPaths);
    }
  });
});
