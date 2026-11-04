# Alexa voice (Nudge me Ready)

Opt-in Amazon Echo support for:

- “Alexa, open Nudge me Ready”
- “Alexa, ask Nudge me Ready what are my nudges”
- “Alexa, ask Nudge me Ready to add a nudge …”

## In the app

**More → Settings → Alexa → Alexa voice**

1. Turn on Alexa voice (shows a six-digit link code).
2. Say: **Alexa, open Nudge me Ready** then **link with code …**
3. Use list / add phrases above.

Alexa-added nudges import when you next open the phone app.

## Operator setup

See `workers/alexa-bridge/README.md` for deploying the Cloudflare worker and creating the Alexa skill from `workers/alexa-bridge/skill/interactionModel.en-GB.json`.

Set in `app.json` → `expo.extra`:

- `alexaBridgeUrl` — worker base URL
- `alexaBridgeSecret` — optional shared secret (must match worker `APP_API_SECRET`)
