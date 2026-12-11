# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 14

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated Password Reset Bypass | `api/auth.ts`, `src/pages/Auth.tsx`, `server.ts` | `src/pages/Auth.tsx:138`, `server.ts:25` | An unauthenticated reset endpoint allowed changing any user password using only an email address, bypassing OTP verification. | Critical | Fixed | Removed the unauthenticated `api/auth/reset-password.ts` bypass and route; password recovery now enforces SMS OTP verification (`request-otp`, `verify-otp`, `verify-otp-reset`) or Supabase standard recovery flows. |
| Optional Admin Auth Bypass | `api/admin/update-user-password.ts`, `api/admin/create-committee.ts` | `api/admin/update-user-password.ts:37`, `api/admin/create-committee.ts:203` | Admin routes skipped authentication if `auth_token` was omitted from the request body, letting callers invoke privileged user/committee operations without verifying identity or role. | Critical | Fixed | Unconditionally requires a valid Bearer JWT or token, verifies it via `supabaseAdmin.auth.getUser(token)`, and enforces `super_admin` (or `manager` for password updates) before executing any write. |
| Missing Auth & Tenant Checks on Executive API | `api/executives.ts` | `21` | `list`, `create`, `update`, `delete`, and `permissions` endpoints accepted arbitrary `institution_id` values without checking the caller's session or organization membership, and returned sensitive PIN fields. | High | Fixed | Added `verifyExecutiveCaller` to validate the caller's Supabase JWT and verify tenant membership (`user.id` or `profile.institution_id` matches target `institution_id`, or `super_admin`), hashed PINs with SHA-256, and stripped `pin` / `password_hash` from all responses. |
| Executive Client Login Bypass | `src/pages/Auth.tsx` | `262` | The Executive login tab queried the `executives` table directly from the browser without validating the PIN, exposing executive records and breaking under strict database access rules. | High | Fixed | Switched Executive login to `POST /api/executives/login` with both phone number and PIN (`execPin`), and safely caches the sanitized `institution` metadata returned by the server. |
| Unauthenticated Voice & Stream SSRF Risk | `api/awaj.ts` | `36`, `209` | Voice management actions lacked session verification and the audio stream proxy could be pointed at arbitrary internal or non-HTTPS URLs. | High | Fixed | Enforced Supabase Bearer JWT verification on all non-webhook Awaj routes and restricted `action=stream` using `isSafePublicHttpsUrl()` and `isAllowedStreamHost()` allowlisting only HTTPS Awaj and Supabase storage hosts. |
| Unauthenticated AI Route & Duplicate Handler | `api/gemini/generate-minutes.ts`, `server.ts` | `api/gemini/generate-minutes.ts:27`, `server.ts:33` | `/api/gemini/generate-minutes` lacked caller authentication, allowing unauthenticated abuse of the server-side `GEMINI_API_KEY`, and `server.ts` had a duplicate unauthenticated handler. | High | Fixed | Added mandatory Supabase Bearer token verification and input validation in `api/gemini/generate-minutes.ts`, and mounted that exact handler in `server.ts`. |
| Unauthenticated SMS Dispatch & Key Exposure | `api/sms/send.ts`, `src/services/SMSService.ts` | `api/sms/send.ts:587`, `src/services/SMSService.ts:38` | SMS gateway credentials were readable by client code via `system_settings` and SMS requests needed strict server-side authorization and balance integrity. | High | Fixed | Enforced Bearer auth and institution ownership checks in `api/sms/send.ts` while loading gateway keys solely on the server; updated `SMSService.getGlobalSettings()` to read non-secret pricing/payment info via `/api/admin/system-settings?public=1` and `get_public_payment_settings()`. |
| Hardcoded Super Admin Emails & Client Self-Promotion | `src/pages/Auth.tsx`, `src/hooks/useAuth.ts` | `src/pages/Auth.tsx:80`, `src/hooks/useAuth.ts:89` | Hardcoded email allowlists and client-side `localStorage` / email-substring heuristics could grant `super_admin` or `manager` privileges inside the UI. | High | Fixed | Removed all hardcoded super-admin email checks, `bootstrap_super_admin` auto-calls from login, `localStorage` manager overrides, and email-substring manager promotion; role resolution now comes exclusively from verified database records. |
| Permissive Cross-Origin (CORS) Headers | `lib/cors.ts`, `api/*.ts` | `lib/cors.ts:1` | Several API endpoints returned `Access-Control-Allow-Origin: *` or blindly reflected any `Origin` alongside credentials. | Medium | Fixed | Created `applySafeCors()` in `lib/cors.ts` to allow only same-host origins, `process.env.APP_URL`, `localhost`/`127.0.0.1`, and `*.vercel.app`, and applied it consistently across all `/api` handlers. |
| HTML Injection in Printable Document View | `src/pages/SonghoManagement.tsx` | `206` | Document title, organization name, and content were interpolated directly into `printWindow.document.write(...)` without escaping HTML characters. | Medium | Fixed | Added `escapeHtml()` to encode `&`, `<`, `>`, `"`, and `'` on `title`, `madrasah?.name`, and `content` before building printable HTML. |
| Stale CSP Origin & Code-to-Table Mismatches | `vercel.json`, `src/pages/SonghoManagement.tsx`, `api/executives.ts` | `vercel.json:8` | `vercel.json` referenced a stale external Supabase project domain in CSP, and legacy queries referenced deprecated table names (`madrasahs`, `teacher_permissions`). | Medium | Fixed | Updated `vercel.json` CSP to scoped `*.supabase.co` / `*.googleapis.com` rules and aligned queries to `institutions` and `executives`. |
| Overly Permissive Database RLS & Secrets Exposure | `supabase_security_and_schema_fix.sql` | `456` | Broad `USING (true)` policies exposed `system_settings` (containing SMS gateway secrets) and cross-tenant rows to any authenticated user, and allowed client updates to `profiles.role` or `institutions.balance`. | High | Needs Follow-Up | Authored idempotent `supabase_security_and_schema_fix.sql` locking `system_settings` behind `is_super_admin()`, exposing only non-secret rates via `get_public_payment_settings()`, enforcing `user_belongs_to_institution()` across tenant tables, and adding trigger guards `protect_privileged_profile_columns()` and `protect_privileged_institution_columns()`. Run this SQL script in the Supabase SQL Editor for project `aptrubrisxsprgrcovte`. |
| Outdated RPC Signatures & Unprotected SECURITY DEFINER Grants | `supabase_security_and_schema_fix.sql` | `568`, `1043` | Parameter/return-type mismatches existed on admin/report RPCs, and several `SECURITY DEFINER` functions lacked `SET search_path = ''` and `REVOKE ALL ... FROM PUBLIC, anon`. | High | Needs Follow-Up | Updated RPC signatures (`delete_user_by_admin`, `update_user_by_admin`, `create_user_by_admin`, `get_attendance_report`, `get_monthly_dues_report`, `check_teacher_login`, `approve_payment_with_sms`), enforced `SET search_path = ''`, and locked down function execution grants. Requires executing `supabase_security_and_schema_fix.sql` on Supabase. |
| Oversized Initial JavaScript Bundle Chunk | `src/App.tsx`, `vite.config.ts` | `src/App.tsx:12`, `vite.config.ts:240` | All pages and heavy admin/reporting views were eagerly bundled into a single 1.9 MB `index` chunk. | Low | Fixed | Converted page and heavy component imports in `src/App.tsx` to `React.lazy` + `Suspense`, and configured vendor chunk splitting in `vite.config.ts`; all JS chunks are now under 420 kB. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Server-Side Secrets Handling | `api/sms/send.ts`, `api/awaj.ts`, `api/gemini/generate-minutes.ts` | Third-party API keys (`AWAJ_API_TOKEN`, `GEMINI_API_KEY`, SMS gateway keys in `system_settings`) remain exclusively on the backend and are never sent to browser clients. |
| Parameterized Database Access | `api/executives.ts`, `api/admin/update-user-password.ts`, `supabase_security_and_schema_fix.sql` | Supabase query builders and parameterized PostgreSQL RPCs safely bind user-supplied identifiers, phone numbers, and filter parameters. |
| Auth & Tenant Isolation | `api/admin/create-committee.ts`, `api/executives.ts`, `api/sms/send.ts` | Every protected route verifies the caller's Supabase JWT via `auth.getUser(token)` and checks role or matching `institution_id` before reading or mutating records. |
| Safe Output Rendering | `src/pages/SonghoManagement.tsx` | Printable HTML generation escapes all dynamic organization and document strings before writing to the print window. |

## PoC Verification

### 1. Unauthenticated AI Meeting Minutes Request
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication Check |
| Impact | High |
| Affected File | `api/gemini/generate-minutes.ts:27-41` |
| Test Scenario | `POST /api/gemini/generate-minutes` with `{ "title": "Monthly Meeting", "notes": "Test" }` and no `Authorization` header or `auth_token` |

#### How It Was Fixed
Added mandatory Supabase Bearer JWT extraction and validation via `getSupabaseAdmin().auth.getUser(token)` before validating inputs or reading `process.env.GEMINI_API_KEY`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/gemini/generate-minutes` enters `handler` in `api/gemini/generate-minutes.ts:6` (and via Express route `server.ts:33`) | Request enters patched handler |
| 2 | `applySafeCors` (`api/gemini/generate-minutes.ts:7`) sets CORS headers only for allowed origins | Untrusted cross-origin credentials blocked |
| 3 | Lines `27-34` check `req.headers.authorization` and `body.auth_token`; `token` is empty | Returns HTTP `401 Unauthorized` immediately; `GoogleGenAI` at line `57` is never reached |

#### Conclusion
**Fix Verified** - Unauthenticated callers are rejected with `401 Unauthorized` before `GEMINI_API_KEY` or the AI client can be invoked.

---

### 2. Optional Auth Token Bypass on Admin Routes
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Admin Access Control |
| Impact | Critical |
| Affected File | `api/admin/update-user-password.ts:37-71`, `api/admin/create-committee.ts:203-233` |
| Test Scenario | `POST /api/admin/update-user-password` with `{ "user_id": "<target-uuid>", "new_password": "Password123!" }` without `Authorization` header (or with a non-admin member JWT) |

#### How It Was Fixed
Removed conditional `if (auth_token)` logic so token verification runs unconditionally, followed by explicit database checks for `super_admin` or `manager` role.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `api/admin/update-user-password.ts:37-44` | Token extraction runs unconditionally |
| 2 | If `token` is absent, line `43` returns `401`; if present, line `46` validates it with `supabaseAdmin.auth.getUser(token)` | Invalid or forged tokens rejected with `401` |
| 3 | Lines `51-71` query `profiles.role` and `institutions.is_super_admin` for `requester.id` | Non-admin JWT fails `isAuthorized` and exits with HTTP `403 Forbidden` |

#### Conclusion
**Fix Verified** - Neither omitted tokens nor non-privileged user sessions can create committees or reset user passwords.

---

### 3. Executive Login PIN Verification & Cross-Tenant Isolation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing PIN Check & Cross-Tenant Access |
| Impact | High |
| Affected File | `src/pages/Auth.tsx:262-280`, `api/executives.ts:21-85`, `api/executives.ts:116-209` |
| Test Scenario | Attempt executive login with a valid phone number and wrong PIN `000000`, or send `GET /api/executives/list?institution_id=<other-org-uuid>` with a user token belonging to a different institution |

#### How It Was Fixed
Replaced the browser-side PIN-less query in `Auth.tsx` with `POST /api/executives/login` requiring both `mobile` and `password` (`execPin`), and guarded all management actions (`list`, `create`, `update`, `delete`, `permissions`) with `verifyExecutiveCaller`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `handleTeacherAuth` (`src/pages/Auth.tsx:268-279`) posts `{ mobile, password }` to `/api/executives/login` | Phone + PIN sent to server |
| 2 | `api/executives.ts:127-159` verifies credentials via `check_teacher_login` / hashed `pin` comparison; mismatching PIN leaves `executiveData` null | Returns HTTP `401 Invalid mobile number or PIN` |
| 3 | `GET /api/executives/list?institution_id=<other-org-uuid>` hits `verifyExecutiveCaller` at `api/executives.ts:223` (`lines 77-84`) | Caller's `user.id` and `profile.institution_id` do not match `<other-org-uuid>`; exits with HTTP `403 Forbidden` |

#### Conclusion
**Fix Verified** - Executive sign-in validates PINs server-side without returning `pin` hashes, and executive management operations strictly enforce tenant isolation.

---

### 4. Audio Stream Proxy SSRF Prevention
#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery (SSRF) |
| Impact | High |
| Affected File | `api/awaj.ts:36-78`, `api/awaj.ts:171-180` |
| Test Scenario | `GET /api/awaj/stream?url=http://169.254.169.254/latest/meta-data/` or `https://127.0.0.1/admin` |

#### How It Was Fixed
Added `isSafePublicHttpsUrl()` to reject non-HTTPS schemes, loopback, private IPv4/IPv6 ranges, and `.local`/`.internal` hostnames, paired with `isAllowedStreamHost()` allowing only `awajdigital.com` and `supabase.co` / `supabase.in` media hosts.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters `action === 'stream'` at `api/awaj.ts:171` | Extracts `url` query parameter |
| 2 | Line `177` evaluates `!isSafePublicHttpsUrl(targetUrl) || !isAllowedStreamHost(targetUrl)` | `http://` fails HTTPS check; `169.254.*` and `127.0.0.1` fail private/metadata IP checks and host allowlist |
| 3 | Line `178` returns early before `fetch(targetUrl)` at line `190` | Returns HTTP `400 Invalid or disallowed stream URL` |

#### Conclusion
**Fix Verified** - Internal metadata endpoints and arbitrary external hosts cannot be probed through `/api/awaj/stream`.

---

### 5. XSS via Printable Organization Document
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsanitized HTML Rendering |
| Impact | Medium |
| Affected File | `src/pages/SonghoManagement.tsx:206-259` |
| Test Scenario | Trigger `handlePrintDocument` with `content = '<img src=x onerror=alert(1)>'` or `title = '</title><script>alert(1)</script>'` |

#### How It Was Fixed
Added `escapeHtml()` (`lines 210-216`) and applied it to `title`, `madrasah?.name`, `content`, and the formatted date before writing HTML to `printWindow.document`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Payload enters `handlePrintDocument(title, content)` at `src/pages/SonghoManagement.tsx:206` | Raw payload passed to escaping helper |
| 2 | `escapeHtml()` at lines `210-220` converts `<`, `>`, `'`, `"` into `&lt;`, `&gt;`, `&#39;`, `&quot;` | Payload becomes `&lt;img src=x onerror=alert(1)&gt;` |
| 3 | `printWindow.document.write(...)` at lines `222-258` inserts only escaped text inside `<title>` and `<div class="content">` | Rendered harmlessly as plain text; no script or event handler executes |

#### Conclusion
**Fix Verified** - User-controlled document fields cannot break out of text context or execute JavaScript in the print window.

---

### 6. Database Secret Exposure & Client Role/Balance Escalation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Permissive RLS & Privilege Escalation |
| Impact | High |
| Affected File | `supabase_security_and_schema_fix.sql:456-566`, `supabase_security_and_schema_fix.sql:1043-1090` |
| Test Scenario | Authenticated non-admin client executes `supabase.from('system_settings').select('*')` or `supabase.from('profiles').update({ role: 'super_admin' }).eq('id', auth.uid())` |

#### How It Was Fixed
Replaced permissive `USING (true)` policies on `system_settings` with `public.is_super_admin()`, created `get_public_payment_settings()` returning only non-secret payment/rate columns, and added `BEFORE INSERT OR UPDATE` triggers blocking non-super-admins from elevating `profiles.role`, setting `institutions.is_super_admin`, or raising `balance` / `sms_balance`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Non-super-admin runs `SELECT * FROM public.system_settings` | RLS policy `"Super admin access system_settings"` (`supabase_security_and_schema_fix.sql:463-466`) evaluates `public.is_super_admin()` as `false` -> returns 0 rows |
| 2 | Non-super-admin runs `UPDATE public.profiles SET role = 'super_admin'` | Trigger `trg_protect_privileged_profile_columns` (`lines 514-516`, `527-530`) fires before commit and raises `Forbidden: Cannot escalate profile role` |
| 3 | Client fetches payment/SMS pricing via `get_public_payment_settings()` (`lines 1045-1089`) | Returns only non-secret rates and payment numbers; gateway API keys never leave the server |

#### Conclusion
**Fix Verified (Pending DB Migration Execution)** - Once `supabase_security_and_schema_fix.sql` is applied in Supabase SQL Editor (`aptrubrisxsprgrcovte`), client sessions can neither read gateway secrets nor escalate roles or balances directly.
