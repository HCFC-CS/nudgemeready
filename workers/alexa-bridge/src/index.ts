/**
 * Cloudflare Worker: Alexa skill bridge for Nudge me Ready.
 *
 * Opt-in only. Stores a short open-nudge snapshot + Alexa-created pending items
 * so Echo can add / list nudges after the phone links with a one-time code.
 *
 * Deploy:
 *   cd workers/alexa-bridge
 *   npm install
 *   npx wrangler kv namespace create ALEXA_BRIDGE
 *   # paste id into wrangler.toml
 *   npx wrangler secret put APP_API_SECRET   # required shared secret for app calls
 *   npx wrangler deploy
 *
 * Then set app.json → expo.extra.alexaBridgeUrl to the worker URL.
 */

import { verifyAlexaRequestSignature } from "./verifyAlexaRequest";

type Env = {
  ALEXA_BRIDGE: KVNamespace;
  APP_API_SECRET?: string;
  SKILL_ID?: string;
};

type NudgeSnapshot = {
  id: string;
  title: string;
  type?: string;
  status?: string;
};

type PendingAdd = {
  id: string;
  title: string;
  createdAt: string;
  source: "alexa";
};

type BridgeAccount = {
  deviceToken: string;
  amazonUserId?: string;
  linkCode?: string;
  nudges: NudgeSnapshot[];
  pendingAdds: PendingAdd[];
  updatedAt: string;
};

type AlexaSlot = { value?: string; interpretations?: Array<{ interpretation?: { values?: Array<{ value?: { name?: string } }> } }> };
type AlexaIntent = {
  name: string;
  slots?: Record<string, AlexaSlot | undefined>;
};
type AlexaRequestBody = {
  version?: string;
  session?: { user?: { userId?: string }; new?: boolean };
  context?: { System?: { application?: { applicationId?: string }; user?: { userId?: string } } };
  request?: {
    type: string;
    intent?: AlexaIntent;
    reason?: string;
  };
};

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, X-Nudge-Secret"
};

const LINK_TTL_SECONDS = 15 * 60;
const ACCOUNT_TTL_SECONDS = 60 * 60 * 24 * 90;

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders }
  });
}

function alexaSpeech(text: string, shouldEndSession = true, reprompt?: string) {
  const output: Record<string, unknown> = {
    version: "1.0",
    response: {
      outputSpeech: { type: "PlainText", text },
      shouldEndSession
    }
  };
  if (reprompt) {
    (output.response as Record<string, unknown>).reprompt = {
      outputSpeech: { type: "PlainText", text: reprompt }
    };
  }
  return new Response(JSON.stringify(output), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}

function randomToken(bytes = 24) {
  const array = new Uint8Array(bytes);
  crypto.getRandomValues(array);
  return [...array].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomLinkCode() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 100_000_000;
  return String(n).padStart(8, "0");
}

function slotValue(intent: AlexaIntent | undefined, name: string) {
  const slot = intent?.slots?.[name];
  if (!slot) {
    return "";
  }
  if (typeof slot.value === "string" && slot.value.trim()) {
    return slot.value.trim();
  }
  const nested =
    slot.interpretations?.[0]?.interpretation?.values?.[0]?.value?.name ?? "";
  return String(nested).trim();
}

function bearerToken(request: Request) {
  const header = request.headers.get("Authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1]?.trim() ?? "";
}

function openNudges(account: BridgeAccount) {
  return account.nudges.filter((item) => (item.status ?? "open") !== "done" && (item.status ?? "open") !== "cancelled");
}

function listSpeech(account: BridgeAccount) {
  const open = openNudges(account);
  if (!open.length) {
    return "You don’t have any open nudges right now. You can say: Alexa, ask Nudge me Ready to add a nudge.";
  }
  const top = open.slice(0, 5).map((item) => item.title);
  if (open.length === 1) {
    return `You have one open nudge: ${top[0]}.`;
  }
  if (open.length <= 5) {
    const last = top[top.length - 1];
    const rest = top.slice(0, -1).join(", ");
    return `You have ${open.length} open nudges: ${rest}, and ${last}.`;
  }
  return `You have ${open.length} open nudges. The first ones are ${top.join(", ")}, and more on your phone.`;
}

async function loadAccountByDevice(env: Env, deviceToken: string) {
  const raw = await env.ALEXA_BRIDGE.get(`device:${deviceToken}`);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as BridgeAccount;
  } catch {
    return null;
  }
}

async function saveAccount(env: Env, account: BridgeAccount) {
  account.updatedAt = new Date().toISOString();
  await env.ALEXA_BRIDGE.put(`device:${account.deviceToken}`, JSON.stringify(account), {
    expirationTtl: ACCOUNT_TTL_SECONDS
  });
  if (account.amazonUserId) {
    await env.ALEXA_BRIDGE.put(`amazon:${account.amazonUserId}`, account.deviceToken, {
      expirationTtl: ACCOUNT_TTL_SECONDS
    });
  }
}

async function loadAccountByAmazon(env: Env, amazonUserId: string) {
  const deviceToken = await env.ALEXA_BRIDGE.get(`amazon:${amazonUserId}`);
  if (!deviceToken) {
    return null;
  }
  return loadAccountByDevice(env, deviceToken);
}

function requireAppAuth(request: Request, env: Env) {
  if (!env.APP_API_SECRET) {
    return false;
  }
  const secret = request.headers.get("X-Nudge-Secret") ?? "";
  return secret === env.APP_API_SECRET;
}

async function handleRegister(request: Request, env: Env) {
  if (!requireAppAuth(request, env)) {
    return json(401, { error: "Unauthorized" });
  }
  const deviceToken = randomToken();
  const linkCode = randomLinkCode();
  const account: BridgeAccount = {
    deviceToken,
    linkCode,
    nudges: [],
    pendingAdds: [],
    updatedAt: new Date().toISOString()
  };
  await saveAccount(env, account);
  await env.ALEXA_BRIDGE.put(
    `link:${linkCode}`,
    JSON.stringify({ deviceToken, expiresAt: Date.now() + LINK_TTL_SECONDS * 1000 }),
    { expirationTtl: LINK_TTL_SECONDS }
  );
  return json(200, {
    deviceToken,
    linkCode,
    expiresInSeconds: LINK_TTL_SECONDS,
    invokePhrase: "Alexa, open Nudge me Ready",
    linkPhrase: `link with code ${linkCode.split("").join(" ")}`
  });
}

async function handleSync(request: Request, env: Env) {
  if (!requireAppAuth(request, env)) {
    return json(401, { error: "Unauthorized" });
  }
  const deviceToken = bearerToken(request);
  if (!deviceToken) {
    return json(401, { error: "Missing device token" });
  }
  const account = await loadAccountByDevice(env, deviceToken);
  if (!account) {
    return json(404, { error: "Unknown device" });
  }
  let body: { nudges?: NudgeSnapshot[] };
  try {
    body = (await request.json()) as { nudges?: NudgeSnapshot[] };
  } catch {
    return json(400, { error: "Invalid JSON" });
  }
  const nudges = Array.isArray(body.nudges)
    ? body.nudges
        .filter((item) => item && typeof item.id === "string" && typeof item.title === "string")
        .slice(0, 40)
        .map((item) => ({
          id: item.id.slice(0, 80),
          title: item.title.trim().slice(0, 120),
          type: typeof item.type === "string" ? item.type.slice(0, 40) : undefined,
          status: typeof item.status === "string" ? item.status.slice(0, 40) : "open"
        }))
    : [];
  account.nudges = nudges;
  await saveAccount(env, account);
  return json(200, {
    ok: true,
    linked: Boolean(account.amazonUserId),
    openCount: openNudges(account).length,
    pendingAdds: account.pendingAdds.length
  });
}

async function handlePending(request: Request, env: Env) {
  if (!requireAppAuth(request, env)) {
    return json(401, { error: "Unauthorized" });
  }
  const deviceToken = bearerToken(request);
  if (!deviceToken) {
    return json(401, { error: "Missing device token" });
  }
  const account = await loadAccountByDevice(env, deviceToken);
  if (!account) {
    return json(404, { error: "Unknown device" });
  }
  return json(200, {
    linked: Boolean(account.amazonUserId),
    pendingAdds: account.pendingAdds,
    openCount: openNudges(account).length
  });
}

async function handlePendingAck(request: Request, env: Env) {
  if (!requireAppAuth(request, env)) {
    return json(401, { error: "Unauthorized" });
  }
  const deviceToken = bearerToken(request);
  if (!deviceToken) {
    return json(401, { error: "Missing device token" });
  }
  const account = await loadAccountByDevice(env, deviceToken);
  if (!account) {
    return json(404, { error: "Unknown device" });
  }
  let body: { ids?: string[] };
  try {
    body = (await request.json()) as { ids?: string[] };
  } catch {
    return json(400, { error: "Invalid JSON" });
  }
  const ids = new Set((body.ids ?? []).filter((id) => typeof id === "string"));
  account.pendingAdds = account.pendingAdds.filter((item) => !ids.has(item.id));
  await saveAccount(env, account);
  return json(200, { ok: true, remaining: account.pendingAdds.length });
}

async function handleUnlink(request: Request, env: Env) {
  if (!requireAppAuth(request, env)) {
    return json(401, { error: "Unauthorized" });
  }
  const deviceToken = bearerToken(request);
  if (!deviceToken) {
    return json(401, { error: "Missing device token" });
  }
  const account = await loadAccountByDevice(env, deviceToken);
  if (account?.amazonUserId) {
    await env.ALEXA_BRIDGE.delete(`amazon:${account.amazonUserId}`);
  }
  await env.ALEXA_BRIDGE.delete(`device:${deviceToken}`);
  return json(200, { ok: true });
}

async function handleRefreshLinkCode(request: Request, env: Env) {
  if (!requireAppAuth(request, env)) {
    return json(401, { error: "Unauthorized" });
  }
  const deviceToken = bearerToken(request);
  if (!deviceToken) {
    return json(401, { error: "Missing device token" });
  }
  const account = await loadAccountByDevice(env, deviceToken);
  if (!account) {
    return json(404, { error: "Unknown device" });
  }
  const linkCode = randomLinkCode();
  account.linkCode = linkCode;
  await saveAccount(env, account);
  await env.ALEXA_BRIDGE.put(
    `link:${linkCode}`,
    JSON.stringify({ deviceToken, expiresAt: Date.now() + LINK_TTL_SECONDS * 1000 }),
    { expirationTtl: LINK_TTL_SECONDS }
  );
  return json(200, {
    linkCode,
    expiresInSeconds: LINK_TTL_SECONDS,
    linkPhrase: `link with code ${linkCode.split("").join(" ")}`
  });
}

async function handleAlexa(request: Request, env: Env) {
  let body: AlexaRequestBody;
  try {
    body = (await request.json()) as AlexaRequestBody;
  } catch {
    return alexaSpeech("Sorry, something went wrong. Please try again in a moment.");
  }

  if (env.SKILL_ID) {
    const appId =
      body.context?.System?.application?.applicationId ??
      (body as { session?: { application?: { applicationId?: string } } }).session?.application?.applicationId;
    if (appId && appId !== env.SKILL_ID) {
      return alexaSpeech("This skill is not available.");
    }
  }

  const amazonUserId =
    body.session?.user?.userId ?? body.context?.System?.user?.userId ?? "";
  const type = body.request?.type ?? "";
  const intent = body.request?.intent;

  if (type === "LaunchRequest") {
    const account = amazonUserId ? await loadAccountByAmazon(env, amazonUserId) : null;
    if (!account) {
      return alexaSpeech(
        "Welcome to Nudge me Ready. To connect your phone, open Settings in the app, turn on Alexa, then say: link with code, followed by the eight digits shown on your phone.",
        false,
        "Say link with code, then your eight digit code."
      );
    }
    return alexaSpeech(
      "Welcome back. You can say: what are my nudges, or: add a nudge.",
      false,
      "You can say what are my nudges, or add a nudge."
    );
  }

  if (type === "SessionEndedRequest") {
    return alexaSpeech("", true);
  }

  if (type !== "IntentRequest" || !intent) {
    return alexaSpeech("You can say: what are my nudges, or: add a nudge.");
  }

  if (intent.name === "AMAZON.HelpIntent") {
    return alexaSpeech(
      "You can say: what are my nudges, to hear open nudges from your phone. Or say: add a nudge, then tell me the title. To connect a new phone, say: link with code, then the eight digits from Settings.",
      false,
      "What would you like to do?"
    );
  }

  if (
    intent.name === "AMAZON.CancelIntent" ||
    intent.name === "AMAZON.StopIntent"
  ) {
    return alexaSpeech("Okay. Take care.");
  }

  if (intent.name === "LinkAccountIntent") {
    const code = slotValue(intent, "code").replace(/\s+/g, "");
    if (!/^\d{8}$/.test(code)) {
      return alexaSpeech(
        "Please say your eight digit code from the Nudge me Ready app. For example: link with code one two three four five six seven eight.",
        false,
        "What is your eight digit code?"
      );
    }
    const linkRaw = await env.ALEXA_BRIDGE.get(`link:${code}`);
    if (!linkRaw) {
      return alexaSpeech(
        "That code isn’t available. Open Alexa in Nudge me Ready Settings to get a fresh code, then try again.",
        false,
        "Say link with code, then your six digits."
      );
    }
    let link: { deviceToken?: string; expiresAt?: number };
    try {
      link = JSON.parse(linkRaw) as { deviceToken?: string; expiresAt?: number };
    } catch {
      return alexaSpeech("That code looks broken. Please get a new one in the app.");
    }
    if (!link.deviceToken || (link.expiresAt && Date.now() > link.expiresAt)) {
      return alexaSpeech("That code has expired. Please get a new one in the app Settings.");
    }
    const account = await loadAccountByDevice(env, link.deviceToken);
    if (!account) {
      return alexaSpeech("I couldn’t find that phone link. Please turn Alexa on again in the app.");
    }
    if (account.amazonUserId && account.amazonUserId !== amazonUserId) {
      return alexaSpeech(
        "That phone is already linked to another Alexa account. Unlink Alexa in the app first, then try again."
      );
    }
    account.amazonUserId = amazonUserId;
    account.linkCode = undefined;
    await saveAccount(env, account);
    await env.ALEXA_BRIDGE.delete(`link:${code}`);
    return alexaSpeech(
      "You’re linked. You can say: what are my nudges, or: add a nudge.",
      false,
      "What would you like to do?"
    );
  }

  const account = amazonUserId ? await loadAccountByAmazon(env, amazonUserId) : null;
  if (!account) {
    return alexaSpeech(
        "Your Alexa isn’t linked to Nudge me Ready yet. Open Settings in the app, turn on Alexa, then say: link with code, followed by the eight digits.",
        false,
        "Say link with code, then your eight digit code."
    );
  }

  if (intent.name === "ListNudgesIntent") {
    return alexaSpeech(listSpeech(account));
  }

  if (intent.name === "AddNudgeIntent") {
    const title = slotValue(intent, "title");
    if (!title) {
      return alexaSpeech(
        "Okay. What should I call this nudge?",
        false,
        "Tell me the title for your nudge."
      );
    }
    const pending: PendingAdd = {
      id: `alexa-${randomToken(8)}`,
      title: title.slice(0, 120),
      createdAt: new Date().toISOString(),
      source: "alexa"
    };
    account.pendingAdds = [...account.pendingAdds, pending].slice(-30);
    account.nudges = [
      { id: pending.id, title: pending.title, type: "reminder", status: "open" },
      ...account.nudges.filter((item) => item.id !== pending.id)
    ].slice(0, 40);
    await saveAccount(env, account);
    return alexaSpeech(
      `I’ve added “${pending.title}”. It will show on your phone when Nudge me Ready opens next. You can say: what are my nudges.`
    );
  }

  return alexaSpeech("You can say: what are my nudges, or: add a nudge.");
}

export default {
  async fetch(request: Request, env: Env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "GET" && (path === "/" || path === "/health")) {
      return json(200, { ok: true, service: "nudgemeready-alexa-bridge" });
    }

    if (request.method === "POST" && path === "/alexa") {
      const rawBody = await request.text();
      const authentic = await verifyAlexaRequestSignature(request, rawBody);
      if (!authentic) {
        return json(400, { error: "Invalid Alexa signature" });
      }
      const signed = new Request(request.url, {
        method: "POST",
        headers: request.headers,
        body: rawBody
      });
      return handleAlexa(signed, env);
    }

    if (request.method === "POST" && path === "/v1/register") {
      return handleRegister(request, env);
    }
    if (request.method === "POST" && path === "/v1/sync") {
      return handleSync(request, env);
    }
    if (request.method === "GET" && path === "/v1/pending") {
      return handlePending(request, env);
    }
    if (request.method === "POST" && path === "/v1/pending/ack") {
      return handlePendingAck(request, env);
    }
    if (request.method === "POST" && path === "/v1/unlink") {
      return handleUnlink(request, env);
    }
    if (request.method === "POST" && path === "/v1/link-code") {
      return handleRefreshLinkCode(request, env);
    }

    return json(404, { error: "Not found" });
  }
};
