/**
 * Cloudflare Worker: password-reset emails + crew-assisted unlock.
 *
 * Routes
 *   POST /reset          — send reset-link email (existing)
 *   POST /request-unlock — locked phone requests captain approval
 *   GET  /check-unlock   — locked phone polls for approval
 *   GET  /approve        — captain opens approval page in browser
 *   POST /approve-unlock — captain's page submits approval
 *
 * Deploy:
 *   cd workers/password-reset
 *   npx wrangler kv namespace create CREW_UNLOCK
 *   (paste the id into wrangler.toml [[kv_namespaces]])
 *   npx wrangler secret put RESEND_API_KEY
 *   npx wrangler deploy
 *
 * Env:
 *   RESEND_API_KEY  — Resend API key
 *   FROM_EMAIL      — default support@nudgemeready.app
 *   SUPPORT_NOTIFY  — optional BCC
 *   CREW_UNLOCK     — KV namespace binding (set in wrangler.toml)
 */

// ─── Types ────────────────────────────────────────────────────────────────────

type Env = {
  RESEND_API_KEY?: string;
  FROM_EMAIL?: string;
  SUPPORT_NOTIFY?: string;
  CREW_UNLOCK?: KVNamespace;
  APP_API_SECRET?: string;
};

type ResetBody = {
  to?: string;
  webLink?: string;
  appLink?: string;
  supportNotify?: string;
};

type RequestUnlockBody = {
  /** Captain/guardian name shown on the approval page. */
  captainName?: string;
  /** Captain/guardian email — approval notification is sent here. */
  captainEmail?: string;
  /** User's display name (shown in the email to the captain). */
  userName?: string;
  /** The reset web-link generated on the locked device. */
  webLink?: string;
  /** The reset app deep-link generated on the locked device. */
  appLink?: string;
};

type UnlockRecord = {
  status: "pending" | "approved" | "expired";
  captainEmail: string;
  captainName: string;
  userName: string;
  webLink: string;
  appLink: string;
  createdAt: number;
  approvedAt?: number;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, X-Nudge-Secret"
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders }
  });
}

function html(status: number, content: string) {
  return new Response(content, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", ...corsHeaders }
  });
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;
}

function isAllowedLink(value: string) {
  try {
    if (value.startsWith("nudge-me://recover") || value.startsWith("nudge-me-v3://recover")) {
      return true;
    }
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    return (
      (url.hostname === "nudgemeready.app" || url.hostname === "www.nudgemeready.app") &&
      url.pathname.startsWith("/recover")
    );
  } catch {
    return false;
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function requireAppAuth(request: Request, env: Env) {
  if (!env.APP_API_SECRET) {
    return false;
  }
  const secret = request.headers.get("X-Nudge-Secret") ?? "";
  return secret === env.APP_API_SECRET;
}

async function rateLimit(env: Env, key: string, limit: number, windowSeconds: number) {
  if (!env.CREW_UNLOCK) {
    return true;
  }
  const bucket = `rate:${key}:${Math.floor(Date.now() / (windowSeconds * 1000))}`;
  const current = Number((await env.CREW_UNLOCK.get(bucket)) ?? "0");
  if (current >= limit) {
    return false;
  }
  await env.CREW_UNLOCK.put(bucket, String(current + 1), { expirationTtl: windowSeconds + 60 });
  return true;
}

function clientIp(request: Request) {
  return request.headers.get("CF-Connecting-IP") ?? request.headers.get("x-forwarded-for") ?? "unknown";
}

function randomHex(bytes = 24) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

const TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes

// ─── Email sending ────────────────────────────────────────────────────────────

async function sendEmail(
  env: Env,
  to: string,
  subject: string,
  text: string,
  bcc?: string
): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  const from = env.FROM_EMAIL || "support@nudgemeready.app";
  const payload: Record<string, unknown> = { from: `Nudge me Ready <${from}>`, to: [to], subject, text };
  if (bcc && bcc !== to) payload.bcc = [bcc];

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  return response.ok;
}

// ─── Approval page HTML ───────────────────────────────────────────────────────

function approvalPage(token: string, record: UnlockRecord, workerUrl: string) {
  const age = Math.floor((Date.now() - record.createdAt) / 1000);
  const remaining = TOKEN_TTL_SECONDS - age;
  const expired = remaining <= 0;

  if (expired) {
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Link expired — Nudge me Ready</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:system-ui,sans-serif;max-width:480px;margin:48px auto;padding:0 24px;color:#333}
h1{font-size:1.4rem}p{line-height:1.6}</style></head>
<body><h1>Link expired</h1>
<p>This approval link has expired. Ask ${escapeHtml(record.userName)} to request a new reset from the app.</p>
</body></html>`;
  }

  const mins = Math.ceil(remaining / 60);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Approve unlock — Nudge me Ready</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{font-family:system-ui,sans-serif;max-width:480px;margin:48px auto;padding:0 24px;color:#333}
h1{font-size:1.4rem}p{line-height:1.6}
.card{background:#f9f5f0;border-radius:12px;padding:20px 24px;margin:20px 0}
button{background:#7fb3c8;color:#fff;border:none;border-radius:8px;padding:14px 28px;
font-size:1rem;font-weight:600;cursor:pointer;width:100%}
button:active{opacity:0.8}
.warn{color:#888;font-size:0.9rem}
</style></head>
<body>
<h1>Unlock request</h1>
<div class="card">
  <p><strong>${escapeHtml(record.userName)}</strong> has been locked out of Nudge me Ready and asked for your help.</p>
  <p>Tapping "Approve" lets them reset their PIN or password on their phone. It does <strong>not</strong> share any of their nudges or data with you.</p>
  <p class="warn">This link expires in ~${mins} minute${mins === 1 ? "" : "s"}. Only approve if you know this person and trust this request.</p>
</div>
<form method="POST" action="${escapeHtml(workerUrl)}/approve-unlock">
  <input type="hidden" name="token" value="${escapeHtml(token)}">
  <button type="submit">Approve unlock for ${escapeHtml(record.userName)}</button>
</form>
</body></html>`;
}

function approvedPage(userName: string) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Approved — Nudge me Ready</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:system-ui,sans-serif;max-width:480px;margin:48px auto;padding:0 24px;color:#333}
h1{font-size:1.4rem;color:#4a8a6f}p{line-height:1.6}</style></head>
<body><h1>Approved ✓</h1>
<p>${escapeHtml(userName)}'s phone should now be able to set a new PIN or password. You can close this page.</p>
</body></html>`;
}

// ─── Route handlers ───────────────────────────────────────────────────────────

async function handleReset(request: Request, env: Env) {
  if (!requireAppAuth(request, env)) {
    return json(401, { error: "Unauthorized" });
  }
  const ip = clientIp(request);
  if (!(await rateLimit(env, `reset-ip:${ip}`, 5, 3600))) {
    return json(429, { error: "Too many reset requests" });
  }

  let body: ResetBody;
  try {
    body = (await request.json()) as ResetBody;
  } catch {
    return json(400, { error: "Invalid JSON" });
  }

  const to = (body.to ?? "").trim().toLowerCase();
  const webLink = (body.webLink ?? "").trim();
  const appLink = (body.appLink ?? "").trim();
  const from = (env.FROM_EMAIL || "support@nudgemeready.app").trim();
  const notify = (body.supportNotify || env.SUPPORT_NOTIFY || from).trim().toLowerCase();

  if (!isValidEmail(to) || !isAllowedLink(webLink) || !isAllowedLink(appLink)) {
    return json(400, { error: "Invalid reset request" });
  }
  if (!(await rateLimit(env, `reset-email:${to}`, 3, 3600))) {
    return json(429, { error: "Too many reset requests" });
  }
  if (!env.RESEND_API_KEY) return json(503, { error: "Email service not configured" });

  const text = [
    "Hi,",
    "",
    "You asked to reset your Nudge me Ready PIN or password.",
    "Open one of these links on the phone where the app is installed:",
    "",
    webLink,
    "",
    "Or open this app link:",
    appLink,
    "",
    "This link works for 24 hours and can only be used once.",
    "If you didn't ask for this, you can ignore this email.",
    "",
    "— Nudge me Ready support"
  ].join("\n");

  const payload: Record<string, unknown> = {
    from: `Nudge me Ready <${from}>`,
    to: [to],
    bcc: notify && notify !== to ? [notify] : undefined,
    subject: "Reset your Nudge me Ready sign-in",
    text
  };

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const detail = await response.text();
    return json(502, { error: "Failed to send email", detail: detail.slice(0, 200) });
  }
  return json(200, { ok: true });
}

async function handleRequestUnlock(request: Request, env: Env) {
  if (!requireAppAuth(request, env)) {
    return json(401, { error: "Unauthorized" });
  }
  if (!env.CREW_UNLOCK) return json(503, { error: "Crew unlock not configured" });
  if (!(await rateLimit(env, `unlock-ip:${clientIp(request)}`, 5, 3600))) {
    return json(429, { error: "Too many unlock requests" });
  }

  let body: RequestUnlockBody;
  try {
    body = (await request.json()) as RequestUnlockBody;
  } catch {
    return json(400, { error: "Invalid JSON" });
  }

  const captainEmail = (body.captainEmail ?? "").trim().toLowerCase();
  const captainName = (body.captainName ?? "").trim().slice(0, 60) || "Captain";
  const userName = (body.userName ?? "").trim().slice(0, 60) || "Someone";
  const webLink = (body.webLink ?? "").trim();
  const appLink = (body.appLink ?? "").trim();

  if (!isValidEmail(captainEmail)) return json(400, { error: "Invalid captain email" });
  if (!isAllowedLink(webLink) || !isAllowedLink(appLink)) return json(400, { error: "Invalid reset links" });

  const token = randomHex(24);
  const record: UnlockRecord = {
    status: "pending",
    captainEmail,
    captainName,
    userName,
    webLink,
    appLink,
    createdAt: Date.now()
  };

  await env.CREW_UNLOCK.put(token, JSON.stringify(record), { expirationTtl: TOKEN_TTL_SECONDS + 60 });

  // Work out the worker's own URL for the approval link.
  const reqUrl = new URL(request.url);
  const workerUrl = `${reqUrl.protocol}//${reqUrl.host}`;
  const approveUrl = `${workerUrl}/approve?t=${token}`;

  const emailText = [
    `Hi ${captainName},`,
    "",
    `${userName} is locked out of Nudge me Ready and has asked you to approve a reset.`,
    "",
    "Tap the link below on your phone or computer to approve. This lets them set a new PIN or password — it does not share any of their personal nudges or data with you.",
    "",
    approveUrl,
    "",
    `This link expires in 15 minutes. Only approve if you know ${userName} and trust this request.`,
    "",
    "If you don't recognise this, ignore this email.",
    "",
    "— Nudge me Ready"
  ].join("\n");

  const emailSent = await sendEmail(
    env,
    captainEmail,
    `${userName} needs help unlocking Nudge me Ready`,
    emailText
  );

  return json(200, { ok: true, emailSent, expiresIn: TOKEN_TTL_SECONDS, token });
}

async function handleCheckUnlock(request: Request, env: Env) {
  if (!env.CREW_UNLOCK) return json(503, { error: "Crew unlock not configured" });

  const url = new URL(request.url);
  const token = url.searchParams.get("t") ?? "";
  if (!token) return json(400, { error: "Missing token" });

  const raw = await env.CREW_UNLOCK.get(token);
  if (!raw) return json(200, { status: "expired" });

  const record = JSON.parse(raw) as UnlockRecord;
  const age = Date.now() - record.createdAt;
  if (age > TOKEN_TTL_SECONDS * 1000) {
    await env.CREW_UNLOCK.delete(token);
    return json(200, { status: "expired" });
  }

  return json(200, { status: record.status });
}

async function handleApprovalPage(request: Request, env: Env) {
  if (!env.CREW_UNLOCK) return html(503, "<p>Crew unlock not configured.</p>");

  const url = new URL(request.url);
  const token = url.searchParams.get("t") ?? "";
  if (!token) return html(400, "<p>Missing token.</p>");

  const raw = await env.CREW_UNLOCK.get(token);
  if (!raw) return html(410, "<p>This link has expired or already been used.</p>");

  const record = JSON.parse(raw) as UnlockRecord;
  const reqUrl = new URL(request.url);
  const workerUrl = `${reqUrl.protocol}//${reqUrl.host}`;
  return html(200, approvalPage(token, record, workerUrl));
}

async function handleApproveUnlock(request: Request, env: Env) {
  if (!env.CREW_UNLOCK) return html(503, "<p>Crew unlock not configured.</p>");

  let token: string;
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as { token?: string };
    token = (body.token ?? "").trim();
  } else {
    const form = await request.formData();
    token = (form.get("token") as string | null)?.trim() ?? "";
  }

  if (!token) return html(400, "<p>Missing token.</p>");

  const raw = await env.CREW_UNLOCK.get(token);
  if (!raw) return html(410, "<p>This link has expired or already been used.</p>");

  const record = JSON.parse(raw) as UnlockRecord;
  const age = Date.now() - record.createdAt;
  if (age > TOKEN_TTL_SECONDS * 1000) {
    await env.CREW_UNLOCK.delete(token);
    return html(410, "<p>This link has expired. Ask the user to request a new reset.</p>");
  }

  const updated: UnlockRecord = { ...record, status: "approved", approvedAt: Date.now() };
  // Keep for 5 minutes after approval so the locked phone can pick it up.
  await env.CREW_UNLOCK.put(token, JSON.stringify(updated), { expirationTtl: 300 });

  if (contentType.includes("application/json")) {
    return json(200, { ok: true });
  }
  return html(200, approvedPage(record.userName));
}

// ─── Main fetch ───────────────────────────────────────────────────────────────

export default {
  async fetch(request: Request, env: Env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");

    // Legacy route (POST /)
    if (request.method === "POST" && (path === "" || path === "/reset")) {
      return handleReset(request, env);
    }
    if (request.method === "POST" && path === "/request-unlock") {
      return handleRequestUnlock(request, env);
    }
    if (request.method === "GET" && path === "/check-unlock") {
      return handleCheckUnlock(request, env);
    }
    if (request.method === "GET" && path === "/approve") {
      return handleApprovalPage(request, env);
    }
    if (request.method === "POST" && path === "/approve-unlock") {
      return handleApproveUnlock(request, env);
    }

    return json(404, { error: "Not found" });
  }
};
