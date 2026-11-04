# Alexa bridge (Nudge me Ready)

Opt-in bridge so Amazon Echo can talk to Nudge me Ready:

- “Alexa, open Nudge me Ready”
- “Alexa, ask Nudge me Ready what are my nudges”
- “Alexa, ask Nudge me Ready to add a nudge …”

The phone app stays local-first. When Alexa is enabled, a short **open-nudge snapshot** and Alexa-created drafts sync through this Cloudflare Worker. Nothing syncs until the user opts in.

## 1. Deploy the worker

```bash
cd workers/alexa-bridge
npm install
npx wrangler kv namespace create ALEXA_BRIDGE
```

Paste the KV namespace id into `wrangler.toml`, then:

```bash
npx wrangler secret put APP_API_SECRET   # required for app register/sync
npx wrangler secret put SKILL_ID         # Alexa skill application id
npx wrangler deploy
```

Copy the worker URL, e.g. `https://nudgemeready-alexa-bridge.<account>.workers.dev`.

The worker **rejects** app calls when `APP_API_SECRET` is missing, and **rejects** Alexa POSTs that fail Amazon signature verification.

## 2. Point the app at the worker

In `app.json` → `expo.extra`:

```json
"alexaBridgeUrl": "https://nudgemeready-alexa-bridge.<account>.workers.dev",
"alexaBridgeSecret": "<same value as APP_API_SECRET>"
```

Rebuild the app (EAS / TestFlight).

## 3. Create the Alexa skill

1. [Amazon Developer Console](https://developer.amazon.com/alexa/console/ask) → Create Skill → **Custom** → **Provision your own**.
2. Invocation name: **nudge me ready**
3. Build → Interaction Model → JSON Editor → paste `skill/interactionModel.en-GB.json` (and duplicate for `en-US` if needed).
4. Endpoint → HTTPS → `{alexaBridgeUrl}/alexa`  
   (SSL certificate: Cloudflare / My domain)
5. Save, Build model, then copy the Skill ID into the worker `SKILL_ID` secret.
6. Test in the Alexa simulator, then enable on your Echo account.

## 4. Link a phone

1. In the app: **More → Settings → Alexa** → turn on **Alexa voice**.
2. Note the **eight-digit code**.
3. Say: **“Alexa, open Nudge me Ready”** then **“link with code …”** (speak each digit).
4. Try: **“what are my nudges”** or **“add a nudge buy milk”**.

Alexa-added nudges appear on the phone the next time the app is opened (imported as reminders).

## Privacy

- Off by default.
- Only open nudge titles/types sync while linked.
- Unlink in Settings removes the device token from the bridge (best-effort).
- Full Alexa request signatures are verified (`SignatureCertChainUrl` + `Signature`). Unverified requests are rejected.
