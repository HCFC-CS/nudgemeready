# Bank feed requirements

My money works without a bank. No provider is configured, and the connection is marked “Not available”.

A live feed needs:

- An approved open-banking provider, chosen before any integration is built.
- Explicit consent before a bank is contacted.
- Read-only access. The app does not start payments.
- Tokens kept and refreshed on a server, not in the app binary.
- Disconnect that deletes imported transactions from the phone.
- Idempotent import ids.
- A review step before a suggested repeat becomes a commitment.
- Matching to a commitment the person already saved.
- No forecast row created from a merchant name alone.

Until that exists, forecasts use only amounts and dates entered on this phone. Test fixtures are not written into My money.
