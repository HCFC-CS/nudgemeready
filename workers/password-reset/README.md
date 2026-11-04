# Password reset + crew-assisted unlock worker

Sends automated password-reset emails and handles remote captain/guardian unlock
approvals — all from `support@nudgemeready.app` via [Resend](https://resend.com).

## Routes

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/reset` | Send password-reset email (existing) |
| POST | `/request-unlock` | Locked phone asks captain to approve |
| GET | `/check-unlock?t=TOKEN` | Locked phone polls for approval |
| GET | `/approve?t=TOKEN` | Captain opens approval page in browser |
| POST | `/approve-unlock` | Captain's page submits approval |

## One-time setup

### 1. Resend

1. Verify `nudgemeready.app` and `support@nudgemeready.app` in [Resend](https://resend.com).
2. Create an API key.

### 2. Cloudflare KV (for crew unlock tokens)

```bash
cd workers/password-reset
npx wrangler kv namespace create CREW_UNLOCK
```

Copy the `id` from the output and paste it into `wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "CREW_UNLOCK"
id = "PASTE_YOUR_ID_HERE"
```

### 3. Deploy

```bash
npm install
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put APP_API_SECRET
npx wrangler deploy
```

Copy the worker URL (e.g. `https://nudgemeready-password-reset.workers.dev`)
and put it in the app:

`app.json` → `expo.extra.passwordResetApiUrl` = `https://<worker>.workers.dev`  
`app.json` → `expo.extra.passwordResetApiSecret` = the same `APP_API_SECRET`

App register/reset/unlock POSTs are rejected without that secret. Rebuild the app (EAS / TestFlight) so the URL and secret are baked in.

---

## How crew-assisted unlock works

```
Locked phone → POST /request-unlock → worker emails captain → captain opens /approve
     ↑                                                                     ↓
polls GET /check-unlock every 5s ← ← ← ← captain taps Approve button → worker marks approved
     ↓
sees "approved" → opens reset UI → user sets new PIN/password
```

- Tokens expire after **15 minutes**.
- After approval the token is kept for **5 more minutes** so the phone can pick it up.
- Nothing is stored permanently — KV auto-expires all keys.
- Captain approval only allows the reset UI to open; it does not share any user data.

## Cost

All within Cloudflare and Resend free tiers at typical Nudge me Ready scale:

| Service | Free tier |
|---------|-----------|
| Cloudflare Workers | 100,000 req/day |
| Cloudflare KV | 100,000 reads + 1,000 writes/day |
| Resend | 3,000 emails/month |
