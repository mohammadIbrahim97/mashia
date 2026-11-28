# Mashia MVP readiness — final QA report

Audit date: 2026-11-28. Baseline commit: `3a7ff79` on `develop`. Working branch: `codex/mvp-readiness`. QA lead began first; frontend and backend engineers started only after the initial backlog. Engineers implemented production changes in separate file ownership areas; QA independently reviewed/reproduced fixes and owns this report/tests. No production deployment or merge was performed.

## 1. MVP readiness verdict: NOT READY

The existing application is substantially more functional and the reproduced local security/contract failures are repaired. **Release approval is withheld**: a critical Next.js dependency finding, high mobile dependency findings, production SMS/payment-provider gaps, deployment runtime configuration and native device verification remain unresolved. Passing local checks does not satisfy the complete release gates in MVP_READINESS.md.

## 2. Executive summary

The baseline backend tests were healthy but missed cross-client contracts and authentication races. Mobile had no tests and several core flows could not work against the actual API: the listing feed used a nested page as an array; listing details crashed on intentionally private seller fields; order creation/listing/detail and legal lifecycle actions disagreed with backend DTOs/state transitions; buyer KYC always included a forbidden selfie; valid refresh tokens were never used. QA reproduced these issues and verified focused repairs without replacing the application architecture.

Security reproduction also found admin password/TOTP bypass through trader OTP login, unbounded OTP-peek guessing, concurrent refresh-token redemption and concurrent reuse of a phone OTP. These now pass independent HTTP tests using real Redis. Certificate visibility/current-link/expiry integrity and persisted media expiry were repaired. Actual API+object-storage tests exposed an empty-body checksum in presigned uploads; the corrected signed requests now work against strict-signature storage.

## 3. Completed tasks and fixed bugs by priority

| Priority | Task | Verified result |
|---|---|---|
| P0 | SEC-001 | Trader OTP login rejects admin accounts before token issuance, including TOTP-enabled admins. |
| P0 | SEC-002 | Peek/login/register share bounded wrong-guess tracking; successful peek remains non-consuming. |
| P0 | SEC-005 | Redis atomically claims refresh redemption; parallel requests produce one201 and one401. |
| P0 | SEC-006 | Exact-code Lua consume rejects replay/rotation races; parallel OTP logins produce one201 and one400. |
| P0 | FE-007 | Actual public seller projection (`id`, `fullName`) renders without crashing or inventing private profile fields. |
| P0 | SEC-003 | Safe backend dependency hardening removes all audited critical/high production-tree findings; bcrypt6 still verifies an existing bcrypt5 hash. |
| P1 | FE-001 | Feed and own-listings unwrap pages correctly; pagination/errors/retry receive regression coverage. |
| P1 | FE-002 | Orders send valid delivery fields, consume pageSize/items/detail DTOs and display5% commission accurately. |
| P1 | FE-003 | Legal seller shipment, buyer delivery/escrow release and party dispute actions; wrong-order async payment lookup guarded. Independently retested delayed previous-order lookup; only the current order payment can be released. |
| P1 | FE-004 | Buyer national-ID-only and seller/broker ID+selfie workflows consume actual kycStatus/submitted state. |
| P1 | FE-005 | Coordinated token rotation/retry; terminal session invalidation; transient hydration failure keeps tokens and offers retry; sign-out races cannot restore auth. |
| P1 | FE-006 | Existing mobile type errors and duplicate admin JSX prop repaired; production checks remain enabled. |
| P1 | BE-003 | Buyers read only current active-listing certificates; historical/unattached docs remain private; old reviews cannot change replacement health; UTC expiry invalidation runs at startup/daily. |
| P1 | BE-004 | Authorized listing/certificate/chat/order reads renew trusted media URLs; private KYC/external/traversal paths are not signed. |
| P1 | BE-005 | Unknown-body upload presigning omits empty-bodyCRC32; SSE-AES256 remains signed; real nonempty uploads/readbacks work. |
| P2 | DOC-001 | README fixes root env-template path, individual DB/Redis variable names, required JWT expirations, migration command, local S3 and provider limitations. |

SEC-004 compatible frontend dependency updates were completed and tested, but the task remains BLOCKED because critical/high findings still remain.

## 4. Test and build results

Final checks use Node20.20.2, matching repository CI. The initial host runtime was Node24.22.3. Infrastructure is task-local Postgres16 on55432, Redis7 on56379, and LocalStack3; strict S3 on4567 uses `S3_SKIP_SIGNATURE_VALIDATION=0`. Test data is isolated from production.

| Check | Baseline | Final independent QA evidence |
|---|---|---|
| Backend unit/controller/service/security | 458 existing tests pass;2 new QA repros fail | **476 tests /35 suites PASS** |
| Backend HTTP/Postgres/Redis/WebSocket integration | 35/35 existing tests pass | **44 tests /5 suites PASS**, including6 independent HTTP auth/contract tests and real certificate integrity cases |
| Actual signed storage | Real presigned nonempty upload fails400 | **3/3 PASS** against strict S3: stale/tamperedURL403, fresh signedURL200, exact nonemptyPNG bytes for listing/certificate/chat prefixes |
| Mobile services/stores/screens/auth | No existing tests;3 contract +1 crash QA repros fail |**26 tests /8 suites PASS**, including final payment-identity race regression |
| Mobile TypeScript |3 existing errors | PASS |
| Mobile ESLint | New QA factory style corrected | PASS with0errors; existing/new warning-only debt remains |
| Android production JavaScript bundle | Not previously exercised | PASS with Metro; **this is not an APK/native-device verification** |
| Backend production build / nonmutating ESLint | Build passes | PASS /0errors |
| Admin production Next.js build | Duplicate JSX prop fails lint gate | PASS with lint/type validation enabled |
| Admin automated tests | No existing tests | No admin Jest tests added; real browser smoke used instead |
| Production dependency audit | See security table below | Residual findings prevent release |

Reproduction commands from their package directories:

```bash
# backend (with isolated DB_*/REDIS_* env and JWT secrets configured)
npm test -- --runInBand
npm run test:e2e
npm run build
./node_modules/.bin/eslint '{src,test}/**/*.ts'
S3_TEST_ENDPOINT=http://127.0.0.1:4567 npm run test:storage

# mobile
npm test -- --runInBand
npx tsc --noEmit
npm run lint
npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output /tmp/mashia-qa-android.bundle --assets-dest /tmp/mashia-qa-android-assets --max-workers 2

# admin
npm run build

# each package
npm audit --omit=dev --json
```

The retained QA HTTP harness initializes the real TransformInterceptor before app.init. Existing e2e helpers omit that envelope, explaining why their healthy baseline did not catch mobile contract failures. Existing e2e scripts use forceExit; they are not evidence that all open handles are clean.

### Independent browser and actual API/storage smoke

The orchestrator, separate from both implementers, ran a production-built admin app in Chromium against the real main Nest server and separate `mashia_smoke` database:

- Unauthenticated protected route redirects to login; actual password form signs in and dashboard renders.
- Users/listings/orders/payments/revenue/certificates pages each make successful real API requests;9 successful API responses, zero page exceptions and zero API4xx/5xx.
- Seeded pending KYC rows visually inspected; sign-out clears session and returns to login.

A separate actual main-API/strict-S3 smoke verified5 stories: buyer and seller registration→unsubmittedKYC→role-correct multipart uploads→submittedKYC→admin signed document read with exact bytes; Content-Type-only signed nonemptyPNG PUT/GET; tampered signature403; and admin-approved seller listing with persisted expired media URL regenerated on public detail read and read back successfully. Retained storage tests reproduce the signing contract without relying on temporary browser scripts.

Local run artifacts: `/tmp/mashia-qa-{backend-final,e2e-final,storage-final,mobile-final,admin-build-final}.log`, `/tmp/mashia-admin-browser-smoke-results.json`, `/tmp/mashia-api-s3-smoke-results.json`, `/tmp/mashia-admin-users-smoke.png`. These paths describe task-local evidence; durable reproduction tests and result summaries are committed in the repository.

## 5. Remaining bugs and known limitations

- **SEC-004 / P0 / BLOCKED:** Next14.2.35 retains a critical advisory; patched supported version reported by npm audit requires a major Next migration. Its bundled PostCSS remains high. No exploitability claim or exploit attempt was made; audit findings remain unresolved.
- **SEC-004 / P1 / BLOCKED:** ReactNavigation6→query-string→decode-uri-component chain remains high; a supported navigation major migration is required. Mobile image-size1.2.1 is Metro asset-build tooling with a high parser advisory; unsafe major override was avoided.
- **REL-001 / P1 / BLOCKED:** ConsoleSmsService is the only SMS provider. Production payments/initiate deliberately returns503; the development escrow stub does not prove funds were received. Real gateways were previously deferred, but no approved complete manual bank-transfer confirmation/settlement workflow exists in the present code.
- **REL-002 / P1 / BLOCKED:** No Android SDK/adb/emulator or Xcode/device environment is available. Signed Android/iOS artifacts, physical-device keychain/camera/network behavior and full native journeys remain unverified. The mobile API config uses emulator/local loopback and backend CORS permits localhost origins; deployment-specific HTTPS endpoints/origins must be configured and tested.
- Actual production SMS, bank settlement/escrow, AWS permissions/availability, native push/deep links, browser TOTP setup/verification, and all moderation/dispute action dialogs were not exercised end to end. Backend/unit/API coverage does not turn these into verified user journeys.
- Renewed media URLs expire after one hour; very long already-open screens may require reload. Certificate historical VERIFIED review state is preserved after expiry while current listing health becomes UNCHECKED; no new expiry enum was invented.
- Admin access token remains a JavaScript-readable cookie; HttpOnly transport/CSRF work is documented FOLLOW-001 (P2). No new XSS exploit was demonstrated here.
- Localization/RTL, push, remaining settings/audit interactions and roadmap polish are documented follow-up work, not silently reported complete.

## 6. Security findings

Independent final `npm audit --omit=dev` results:

| Package tree | Baseline critical/high/moderate/low | Final critical/high/moderate/low |
|---|---|---|
| backend |2 /12 /27 /2 |**0 /0 /15 /0** |
| admin |1 /7 /2 /0 |**1 /1 /0 /0** |
| mobile |1 /20 /4 /7 |**0 /8 /1 /7** |

The mobile high count contains several packages propagating one vulnerable navigation chain, not eight independently demonstrated attacks. `--omit=dev` still includes native build tooling pulled through React Native. Backend moderate findings remain in Nest10/transitive dependencies and require further supported-version assessment; they were not hidden or fixed with forced framework jumps.

Compatible dependency updates include axios1.21.1, socket.io-parser4.2.7, backend image-size2.1.0/AWS SDK updates and bcrypt6. Targeted backend overrides keep same-major compatible body-parser/multer/lodash/ws APIs; actual multipart upload and existing bcrypt hash checks passed. Existing issued tokens are not retroactively revoked by code changes; rotation/revocation planning is a deployment responsibility if past exposure is suspected.

## 7. Deployment prerequisites

1. Resolve Next/PostCSS and ReactNavigation/asset tooling security migration blockers and rerun this verification matrix on supported versions; use a supported Node LTS for the target deployment and validate it (Node20 was used here to match existing CI).
2. Supply registered SMS and approved real payment/manual-reconciliation behavior with auditable funding/settlement; retain production fail-closed payment behavior until then.
3. Configure production DB/Redis/S3, least-privilege credentials, HTTPS API/admin origins/CORS, strong distinct JWT secrets and explicit expirations; apply migrations with synchronize disabled and provision the first admin securely.
4. Provision hosting/health monitoring/backups and validate actual AWS/private media permissions and browser/native reachability.
5. Produce signed native builds and verify complete buyer/seller/admin journeys, TOTP, moderation/disputes and provider error paths in a production-like environment.

## 8. Recommended post-MVP work

HttpOnly admin session transport; a supported runtime/framework upgrade cadence; explicit lifecycle cleanup/open-handle checks; broader admin action browser automation; native release CI/emulator coverage; localization/RTL and push/deep links; roadmap settings/audit usability. These do not override unresolved release blockers.

## 9. Final QA sign-off

QA independently reproduced and closed the FE-003 previous-order payment race after a focused fix. Final mobile suite26/26PASS; TypeScript and ESLint0errorsPASS. Backend476unit,44real integration and3strict storage testsPASS; builds and browser smokePASS. All practical local code fixes in this iteration are verified; SEC-004, REL-001 and REL-002 remain explicitly BLOCKED. **Final release verdict: NOT READY.** Untested native/provider/moderation/TOTP end-to-end behavior is not approved.
