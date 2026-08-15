# Mock Stripe upgrade demo (server + frontend)

This branch adds a minimal demo that implements a test-mode Stripe upgrade flow and a mock mode that doesn't call Stripe at all.

Files added:
- server.js — Express server with /api/upgrade, /api/webhook, and /api/me (demo auth via x-user-email header).
- frontend/UpgradeButton.jsx — Tiny React component that calls /api/upgrade.
- .env.example — configuration template.

Quickstart
1. Copy `.env.example` -> `.env` and edit if needed. For local testing without Stripe, set `MOCK_STRIPE=true`.
2. Install dependencies:
   - npm install express body-parser dotenv
   - If you set `MOCK_STRIPE=false`, also: `npm install stripe`
3. Run the server: `node server.js`
4. Call the endpoints from your frontend or use `frontend/UpgradeButton.jsx` with a demo email.

Note: This demo uses an in-memory user store and a simple `x-user-email` header for auth. Replace with your real DB and auth before production.
