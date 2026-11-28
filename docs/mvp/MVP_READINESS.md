# Mashia MVP acceptance criteria

Audit date: 2026-11-28. Baseline: `develop` (working branch `codex/mvp-readiness`). QA owns this scope and release approval. Existing NestJS/Postgres/Redis API, React Native app and Next.js admin remain the architecture. No AGENTS.md exists; CLAUDE.md and current requirements/handbook were read.

## Existing product scope

The marketplace supports trader OTP authentication; profile/KYC submission and admin review; seller listings/media/certificates; buyer browsing, messaging and orders; seller acceptance and shipment; buyer delivery confirmation; escrow/dispute administration. Admin users authenticate with password and optional TOTP. Requirements explicitly permit an agreed order price. Real payment gateways and SMS sender registration were already deferred; this does not make an unimplemented production payment journey verified.

## Release gates

- Trader registration/login and token renewal work; trader login cannot bypass admin password/TOTP; wrong OTP attempts are bounded.
- Buyers submit national ID only; sellers/brokers submit ID plus selfie and optional business license. Status distinguishes an unsubmitted account from a pending review.
- Seller create/list/edit/delete and buyer feed/filter/detail consume the real API envelope and preserve authorization boundaries.
- Orders send valid delivery fields; lists/details consume actual response shapes; seller acceptance/shipment and buyer delivery/release/dispute follow the backend state machine.
- Messaging REST/WebSocket supports authorized parties, history and text; media upload/read works with configured object storage.
- Certificates remain private unless linked to an active listing the buyer can view; current certificate review governs the listing health state. Expiry and replacement cannot produce a false certified state.
- Admin login, review/moderation, orders and payments show reliable loading/error states; backend rejects unauthorized access and suspended accounts.
- Unit, integration, type/build/lint checks pass. Critical user flows require end-to-end evidence, including production configuration and native mobile device build.
- No unresolved P0/P1 issue, critical dependency vulnerability, unhandled data integrity defect or security bypass.
- Setup/migrations/environment instructions match the code. No production deployment or destructive database operation is authorized.

## Evidence rules

Mocks verify contracts/branches only. Test infrastructure is isolated local Postgres/Redis; no real customer data or production credentials. Native iOS/Android, external SMS, payment settlement and real cloud storage must be explicitly identified as untested unless separately exercised. A passing API suite alone is insufficient for READY.

## Initial audit

Existing docs overstate mobile completion. Listings, KYC and orders have concrete client/server mismatches; authentication has an admin OTP bypass and unbounded peek guesses. See BACKLOG.md for reproducible tasks and QA_REPORT.md for evidence and final verdict.

## Final gate assessment

Final QA verdict: **NOT READY**. Local backend476unit/44integration/3strictstorage and mobile26tests pass; production builds, mobile typing/lint and Android production JS bundling pass; real admin browser and API/storage smoke pass. The known Next critical/mobile high dependency findings, production SMS/payment funding, deployment runtime endpoints/origins and native end-to-end gates remain blocked. See QA_REPORT.md for exact evidence and limitations; BACKLOG.md is authoritative for task status.
