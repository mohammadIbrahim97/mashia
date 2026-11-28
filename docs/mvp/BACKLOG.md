# MVP task backlog

Lifecycle: OPEN → ASSIGNED → IN_PROGRESS → READY_FOR_QA → VERIFIED; additional REOPENED/BLOCKED/DEFERRED. QA alone marks VERIFIED. Production files: frontend owns mobile/admin; backend owns backend. QA owns docs/mvp and `*.qa.spec.ts` tests. No overlapping file modifications.

## SEC-001 — Prevent admin authentication through trader OTP

- Task ID: SEC-001
- Title: Prevent admin authentication through trader OTP
- Description: AuthService.login accepts any role and generates admin access/refresh tokens. Repair within the existing implementation.
- Assigned agent: Backend Engineer
- Priority: P0
- Affected components: backend auth service and tests
- Steps to reproduce: Create/find an admin account (TOTP enabled), supply a valid phone OTP to POST /auth/login.
- Expected behavior: Trader endpoint rejects admin accounts and issues no token.
- Actual behavior: AuthService.login accepts any role and generates admin access/refresh tokens.
- Acceptance criteria: QA regression denies admin login; normal buyer/seller/broker login and password/TOTP flow still pass.
- Dependencies: None
- Status: VERIFIED

## SEC-002 — Bound OTP peek guesses

- Task ID: SEC-002
- Title: Bound OTP peek guesses
- Description: peek compares strings without incrementing failure counts; correct code remains valid after unlimited wrong guesses. Repair within the existing implementation.
- Assigned agent: Backend Engineer
- Priority: P0
- Affected components: backend OTP service and tests
- Steps to reproduce: Generate OTP, send five wrong codes to /auth/otp/verify, then the correct code.
- Expected behavior: Wrong guesses invalidate the OTP at the configured limit without consuming a valid peek.
- Actual behavior: peek compares strings without incrementing failure counts; correct code remains valid after unlimited wrong guesses.
- Acceptance criteria: Independent QA regression passes; peek and login/register share bounded failures; successful peek still supports login/register.
- Dependencies: None
- Status: VERIFIED

## FE-001 — Repair listing feed and own-listing response handling

- Task ID: FE-001
- Title: Repair listing feed and own-listing response handling
- Description: Service returns outer envelope; stores assign inner page object to array state and lose totals. Repair within the existing implementation.
- Assigned agent: Frontend Engineer
- Priority: P1
- Affected components: mobile listings service/store/screens/tests
- Steps to reproduce: Call feed/mine against API with at least one listing; inspect state after envelope {statusCode,data:{data:[...],total,page,limit}}.
- Expected behavior: Feed and own listings receive arrays/counts and recover from load errors.
- Actual behavior: Service returns outer envelope; stores assign inner page object to array state and lose totals.
- Acceptance criteria: Tests use actual backend envelope; feed/mine show and paginate records; failures show retry/error rather than endless spinner.
- Dependencies: None
- Status: VERIFIED

## FE-002 — Align order create/list/detail contracts

- Task ID: FE-002
- Title: Align order create/list/detail contracts
- Description: Form omits country/city and sends forbidden currency/notes; list sends limit and expects data; detail renders absent party city/country and multiplies 5% by 100. Repair within the existing implementation.
- Assigned agent: Frontend Engineer
- Priority: P1
- Affected components: mobile order service/store/create/list/detail screens/tests
- Steps to reproduce: Place order with the existing form, then list and inspect orders against backend DTOs.
- Expected behavior: Valid country/city/address payload; pageSize/items contract and actual party/commission shapes.
- Actual behavior: Form omits country/city and sends forbidden currency/notes; list sends limit and expects data; detail renders absent party city/country and multiplies 5% by 100.
- Acceptance criteria: Valid form reaches POST successfully; page/detail show real API shape, proper 5% commission, errors/retry; contract tests and type checks pass.
- Dependencies: None
- Status: VERIFIED

## FE-003 — Complete legal order lifecycle actions

- Task ID: FE-003
- Title: Complete legal order lifecycle actions
- Description: No shipment action or in-transit confirmation; delivered buyer calls forbidden PATCH completed; failures are unhandled. Repair within the existing implementation.
- Assigned agent: Frontend Engineer
- Priority: P1
- Affected components: mobile OrderDetailScreen/payments service/tests
- Steps to reproduce: Accept order as seller; inspect paid order actions; inspect buyer delivery/completion action.
- Expected behavior: Seller marks paid→in_transit; buyer marks in_transit→delivered and separately releases escrow; parties can dispute where allowed.
- Actual behavior: No shipment action or in-transit confirmation; delivered buyer calls forbidden PATCH completed; failures are unhandled.
- Acceptance criteria: Role/party-specific legal transitions and escrow release work; API failures are shown; no PATCH completed; regression tests cover lifecycle.
- Dependencies: FE-002; payment gateway remains externally blocked
- Status: VERIFIED

QA verification: Initially REOPENED for delayed prior-order payment lookup; focused request-generation and orderId-match fix independently retested. All26mobile tests/typecheck/lint pass, including actual wrong-payment race regression.

## FE-004 — Repair role-specific KYC and submission status

- Task ID: FE-004
- Title: Repair role-specific KYC and submission status
- Description: UI requires buyer selfie rejected by API; uses missing status property and cannot display server pending/verified state accurately. Repair within the existing implementation.
- Assigned agent: Frontend Engineer
- Priority: P1
- Affected components: mobile KYC service/screen/tests
- Steps to reproduce: Open KYC as new buyer, select files, submit; reopen pending/verified account.
- Expected behavior: Buyer sends nationalId only; seller/broker ID+selfie; submitted distinguishes pending review; status uses kycStatus.
- Actual behavior: UI requires buyer selfie rejected by API; uses missing status property and cannot display server pending/verified state accurately.
- Acceptance criteria: Buyer/seller/broker payload/status tests; new pending-but-unsubmitted account can submit; submitted pending and verified screens correct.
- Dependencies: None
- Status: VERIFIED

## FE-005 — Restore mobile access-token renewal

- Task ID: FE-005
- Title: Restore mobile access-token renewal
- Description: API has no response refresh interceptor; hydration signs users out with valid refresh tokens. Repair within the existing implementation.
- Assigned agent: Frontend Engineer
- Priority: P1
- Affected components: mobile API/auth state/tests
- Steps to reproduce: Expire 15-minute access token while a valid refresh token remains, request protected data or hydrate.
- Expected behavior: Single coordinated refresh persists rotated pair and retries once; terminal auth failure clears session; no loops.
- Actual behavior: API has no response refresh interceptor; hydration signs users out with valid refresh tokens.
- Acceptance criteria: Concurrent-401, refresh-failure and retry tests; login OTP errors do not trigger refresh; app responds to terminal session loss.
- Dependencies: None
- Status: VERIFIED

## BE-003 — Keep certificate access and current health state consistent

- Task ID: BE-003
- Title: Keep certificate access and current health state consistent
- Description: Only owner/admin can fetch any certificate; reviewing old A blindly updates health of listing linked to B; past expiry may be approved as certified. Repair within the existing implementation.
- Assigned agent: Backend Engineer
- Priority: P1
- Affected components: backend certificate service/tests
- Steps to reproduce: Buyer opens linked listing certificate; upload certificate B after A then review A; inspect listing health; verify expired certificate.
- Expected behavior: Buyer can inspect current published listing certificate; private certificates remain protected; review of old/expired certificate cannot certify current listing.
- Actual behavior: Only owner/admin can fetch any certificate; reviewing old A blindly updates health of listing linked to B; past expiry may be approved as certified.
- Acceptance criteria: Authorization and replacement/expiry tests; preserve privacy for unattached/noncurrent certificates; current-link-only health updates; no false certified health.
- Dependencies: Frontend certificate read contract must remain compatible
- Status: VERIFIED

## REL-001 — Production payments and SMS provider readiness

- Task ID: REL-001
- Title: Production payments and SMS provider readiness
- Description: ConsoleSmsService is the only provider; production payments/initiate intentionally returns 503 pending escrow integration. Repair within the existing implementation.
- Assigned agent: Orchestrator / product owner
- Priority: P1
- Affected components: payments/SMS provider configuration, deployment
- Steps to reproduce: Start production configuration and attempt trader OTP delivery and accepted-order payment.
- Expected behavior: Real registered provider/approved manual reconciliation creates verifiable funds/OTP delivery.
- Actual behavior: ConsoleSmsService is the only provider; production payments/initiate intentionally returns 503 pending escrow integration.
- Acceptance criteria: Business/provider configuration and approved settlement/reconciliation workflow; production-like smoke test with evidence; never enable payment stub in production.
- Dependencies: External business registration/provider choices and credentials
- Status: BLOCKED

## QA-001 — Independent regression and release evidence

- Task ID: QA-001
- Title: Independent regression and release evidence
- Description: Baseline setup and audit in progress. Repair within the existing implementation.
- Assigned agent: QA Lead
- Priority: P1
- Affected components: docs/mvp, QA tests, local checks
- Steps to reproduce: Run repository baseline and retest all fixed cases using isolated services.
- Expected behavior: Every implementation independently reviewed/retested; report explicit environment gaps.
- Actual behavior: Baseline setup and audit in progress.
- Acceptance criteria: Required documentation complete; all fixes reviewed; test/build results, security/deployment gaps and final verdict recorded.
- Dependencies: Install dependencies; engineers deliver fixes
- Status: VERIFIED

## DOC-001 — Correct local setup and release instructions

- Task ID: DOC-001
- Title: Correct local setup and release instructions
- Description: backend/.env.example does not exist; README minimum config uses ignored URL variables and omits migrations. Repair within the existing implementation.
- Assigned agent: QA Lead
- Priority: P2
- Affected components: README.md / docs/mvp
- Steps to reproduce: Follow README backend setup: cd backend; cp .env.example .env; use DATABASE_URL/REDIS_URL settings.
- Expected behavior: Commands/env names match root .env.example and actual DB_*/REDIS_* configs; migrations documented.
- Actual behavior: backend/.env.example does not exist; README minimum config uses ignored URL variables and omits migrations.
- Acceptance criteria: Document tested commands, variables, migrations and provider limitations without implying production ready.
- Dependencies: Local startup verification
- Status: VERIFIED

## FE-006 — Repair existing frontend build and type gates

- Task ID: FE-006
- Title: Repair existing frontend build and type gates
- Description: Admin duplicate JSX prop fails build; mobile has photo quality, ChatTab navigation and Pressable-style type errors.
- Assigned agent: Frontend Engineer
- Priority: P1
- Affected components: admin Header.tsx; mobile CreateListingScreen, ListingDetailScreen, ChatScreen
- Steps to reproduce: Run admin npm run build and mobile npx tsc --noEmit
- Expected behavior: Build/type gates pass and no known critical production vulnerabilities remain.
- Actual behavior: Admin duplicate JSX prop fails build; mobile has photo quality, ChatTab navigation and Pressable-style type errors.
- Acceptance criteria: All existing build/type errors resolved with production checks enabled.
- Dependencies: None
- Status: VERIFIED

## SEC-003 — Remediate backend dependency vulnerabilities

- Task ID: SEC-003
- Title: Remediate backend dependency vulnerabilities
- Description: Baseline: 2 critical, 12 high, 27 moderate, 2 low (43 total). Includes image-size untrusted image parser DoS, Socket.IO/WS, Nest body-parser/multer, proxy-addr, tar via bcrypt install.
- Assigned agent: Backend Engineer
- Priority: P0
- Affected components: backend package.json/package-lock.json
- Steps to reproduce: Run npm audit --omit=dev --json
- Expected behavior: Build/type gates pass and no known critical production vulnerabilities remain.
- Actual behavior: Baseline: 2 critical, 12 high, 27 moderate, 2 low (43 total). Includes image-size untrusted image parser DoS, Socket.IO/WS, Nest body-parser/multer, proxy-addr, tar via bcrypt install.
- Acceptance criteria: Safe compatible fixes verified by tests/build; classify exact residual advisory reachability and document any required framework upgrade as blocked.
- Dependencies: SEC-001/SEC-002 first; no blind forced upgrades
- Status: VERIFIED

QA result: Compatible hardening verified; audit improved from2critical/12high to0critical/0high, with15moderate residual findings documented in QA_REPORT.md.

## SEC-004 — Remediate frontend dependency vulnerabilities

- Task ID: SEC-004
- Title: Remediate frontend dependency vulnerabilities
- Description: Baseline admin: 1 critical/7 high/2 moderate. Mobile: 1 critical/20 high/4 moderate/7 low; production tree includes native build tooling.
- Assigned agent: Frontend Engineer
- Priority: P0
- Affected components: admin/mobile package.json/package-lock.json
- Steps to reproduce: Run npm audit --omit=dev --json in both frontend apps
- Expected behavior: Build/type gates pass and no known critical production vulnerabilities remain.
- Actual behavior: Baseline admin: 1 critical/7 high/2 moderate. Mobile: 1 critical/20 high/4 moderate/7 low; production tree includes native build tooling.
- Acceptance criteria: Safe compatible fixes with tests/types/build; residual Next14 critical and navigation/tooling issues classified precisely; no blind major migrations.
- Dependencies: Frontend core tasks; major upgrades may require dedicated supported migration
- Status: BLOCKED

QA result: Compatible fixes verified, but Next14.2.35 retains1critical and bundledPostCSS1high. Mobile retains8high/1moderate/7low; supported Next/ReactNavigation/Metro migrations require dedicated validation. Release remains blocked; no forced major upgrades performed.

## SEC-005 — Make refresh-token redemption atomic

- Task ID: SEC-005
- Title: Make refresh-token redemption atomic
- Description: Concurrent refresh requests bypass single-use replay protection.
- Assigned agent: Backend Engineer
- Priority: P0
- Affected components: AuthService.refresh; auth tests; independent HTTP QA suite
- Steps to reproduce: Send two POST /auth/refresh requests simultaneously with one valid refresh token against real Redis.
- Expected behavior: One request returns 201 and the second 401.
- Actual behavior: Both return 201 because blacklist GET and SET are separate. Independently reproduced by QA.
- Acceptance criteria: Atomic Redis claim with correct remaining TTL, normal rotation and replay/expired/suspended tests pass.
- Dependencies: None; backend owns auth service/spec.
- Status: VERIFIED

## BE-004 — Refresh persisted media read URLs

- Task ID: BE-004
- Title: Refresh persisted media read URLs
- Description: Stored seven-day presigned GET URLs expire and make otherwise durable listing, certificate and chat media unreadable.
- Assigned agent: Backend Engineer
- Priority: P1
- Affected components: S3 trusted-path read helper; listings/certificates/messaging read responses and tests
- Steps to reproduce: Upload media, persist fileUrl, advance beyond seven-day signature expiry, fetch the record and use its stored URL.
- Expected behavior: Authorized reads return a fresh valid signed object URL derived from trusted stored object path.
- Actual behavior: Read services echo the expired signed URL.
- Acceptance criteria: Re-sign trusted uploaded media in relevant read responses while preserving existing URL/key compatibility and private-file authorization; tests reject untrusted URLs and cover expired stored signatures.
- Dependencies: BE-003; S3-compatible storage for real integration verification
- Status: VERIFIED

## SEC-006 — Consume OTP atomically during concurrent logins

- Task ID: SEC-006
- Title: Consume OTP atomically during concurrent logins
- Description: Independent QA reproduced two201 responses; compare and delete was not atomic and mismatched second GET still returned true
- Assigned agent: Backend Engineer
- Priority: P0
- Affected components: OTP service; auth tests; QA HTTP suite
- Steps to reproduce: POST /auth/login twice simultaneously using one phone/code against real Redis
- Expected behavior: One 201; second400; old/rotated/consumed code cannot authorize login
- Actual behavior: Independent QA reproduced two201 responses; compare and delete was not atomic and mismatched second GET still returned true
- Acceptance criteria: Exact-code atomic claim; QA race test passes unchanged; rotation/nonconsuming peek/failure-limit behavior intact
- Dependencies: SEC-002
- Status: VERIFIED

## BE-005 — Repair actual presigned nonempty upload contract

- Task ID: BE-005
- Title: Repair actual presigned nonempty upload contract
- Description: Independent API+LocalStack smoke fails400 invalid x-amz-checksum-crc32 because SDK presigned empty-body checksum
- Assigned agent: Backend Engineer
- Priority: P1
- Affected components: S3 client/presigned upload integration
- Steps to reproduce: POST /uploads/presigned-url; PUT nonempty PNG using only mobile Content-Type header; GET result
- Expected behavior: Valid signed PUT accepts bytes and signed GET returns same bytes
- Actual behavior: Independent API+LocalStack smoke fails400 invalid x-amz-checksum-crc32 because SDK presigned empty-body checksum
- Acceptance criteria: Correct unknown-body presigning; no disabled integrity/signature security; strict-signature LocalStack signedPUT/GET exact byte comparison passes
- Dependencies: BE-004; strict local S3 on4567
- Status: VERIFIED

## FE-007 — Render actual public listing seller safely

- Task ID: FE-007
- Title: Render actual public listing seller safely
- Description: TypeError reading seller.kycStatus.charAt because backend intentionally omits seller KYC/location
- Assigned agent: Frontend Engineer
- Priority: P0
- Affected components: ListingSeller type/card; listing detail QA screen regression
- Steps to reproduce: Render ListingDetailScreen using actual public seller {id,fullName}
- Expected behavior: Listing detail renders and buyer actions available without accessing private profile fields
- Actual behavior: TypeError reading seller.kycStatus.charAt because backend intentionally omits seller KYC/location
- Acceptance criteria: QA screen test passes unchanged; no fabricated profile facts or private data expansion; order/message remain usable
- Dependencies: FE-001
- Status: VERIFIED

## REL-002 — Verify native release build and production runtime configuration

- Task ID: REL-002
- Title: Verify native release build and production runtime configuration
- Description: No Android SDK/adb/emulator or Xcode available; mobile config currently points at emulator/local loopback; backend CORS allows localhost3001/8081 only; deployment resources/providers not supplied
- Assigned agent: Orchestrator / product owner
- Priority: P1
- Affected components: Android/iOS toolchain; app API origins; production hosting config
- Steps to reproduce: Build signed Android/iOS packages and exercise full journeys against approved production-like endpoint
- Expected behavior: Native app can reach HTTPS API; admin CORS configured for deployed origin; actual native flows pass
- Actual behavior: No Android SDK/adb/emulator or Xcode available; mobile config currently points at emulator/local loopback; backend CORS allows localhost3001/8081 only; deployment resources/providers not supplied
- Acceptance criteria: Approved runtime endpoints and origin allowlist configured; native signed builds and physical/emulator smoke evidence; keep untested marked unverified
- Dependencies: Hosting/provider setup; target endpoints; platform credentials/toolchains
- Status: BLOCKED

## FOLLOW-001 — Move admin access session to HttpOnly transport

- Task ID: FOLLOW-001
- Title: Move admin access session to HttpOnly transport
- Description: Admin access token remains a JavaScript-readable cookie; no new exploit demonstrated
- Assigned agent: Product owner / follow-up engineering
- Priority: P2
- Affected components: admin session/middleware/API auth transport
- Steps to reproduce: Inspect document.cookie after admin login
- Expected behavior: Reduce token exposure to client-side script with server-managed session and deliberate CSRF handling
- Actual behavior: Admin access token remains a JavaScript-readable cookie; no new exploit demonstrated
- Acceptance criteria: Dedicated server-session transport design and integration tests; do not silently migrate auth in this patch
- Dependencies: Server/browser auth contract design
- Status: DEFERRED

## FOLLOW-002 — Complete remaining roadmap usability features

- Task ID: FOLLOW-002
- Title: Complete remaining roadmap usability features
- Description: Localization/RTL/push and some admin settings/audit interactions remain incomplete in documented roadmap
- Assigned agent: Product owner / follow-up engineering
- Priority: P3
- Affected components: mobile/admin localization, push notifications, settings and audit log
- Steps to reproduce: Inspect current roadmap and language/settings/audit affordances
- Expected behavior: Roadmap features honestly reflect supported behavior and are implemented in future scoped work
- Actual behavior: Localization/RTL/push and some admin settings/audit interactions remain incomplete in documented roadmap
- Acceptance criteria: Product-prioritized roadmap with dedicated acceptance criteria; no claim these features were verified here
- Dependencies: Product scope and native/provider integration
- Status: DEFERRED
