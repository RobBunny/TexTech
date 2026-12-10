# TexTech supplier foundation

React/Vite frontend, FastAPI backend, MongoDB (PyMongo async). This milestone adds
cookie sessions, one factory profile per supplier, a public directory/storefront,
a private supplier workspace, and a fabric catalogue (supplier management plus
public storefront listings and fabric detail pages). Products and transactions are
deferred.

## Offline verification (no MongoDB, SMTP or .env loading)

From PowerShell:

```powershell
cd C:\Users\hp\Desktop\TexTech\backend
.\venv\Scripts\python.exe -B -m unittest discover -s tests -p 'test_*.py' -q
```

In the frontend directory:

```powershell
cd C:\Users\hp\Desktop\TexTech\frontend
node --test
node node_modules/oxlint/bin/oxlint src tests
node node_modules/vite/bin/vite.js build
```

The usual `npm test`, `npm run lint`, and `npm run build` scripts also exist.
The commands above invoke Node directly because npm script execution exited
without diagnostics on this machine. Node 22.18 was used here.

## Safe browser sandbox

In one terminal:

```powershell
cd C:\Users\hp\Desktop\TexTech\backend
.\venv\Scripts\python.exe -B tests\offline_preview.py
```

In a second terminal:

```powershell
cd C:\Users\hp\Desktop\TexTech\frontend
node node_modules/vite/bin/vite.js --host 127.0.0.1
```

Open http://127.0.0.1:5173. This opt-in sandbox has two disposable, in-memory
accounts: `supplier@example.com` (Textile and fabric suppliers) and
`buyer@example.com` (Buying house). Both use the **test-only** password
`Local-preview-only-123`. These are not real credentials or real database records.
The directory starts empty. Registration, email, password-reset and database
health operations are blocked in this sandbox. Restarting it discards all profiles
and sessions. Never deploy this test entry point or use it for production.

Suggested walkthrough: sign in as supplier; create a name/slug draft; add a short
description, country and city; publish in Overview; open the directory/storefront;
reload to check session persistence; unpublish; log out; sign in as buyer and check
that `/supplier` is denied. Other dashboard sections honestly show later-phase states.

Fabric walkthrough: as supplier, publish your factory, open **Fabrics**, choose
**Add fabric**, try **Save draft** with empty fields (inline errors), then enter a
name, reference, category, construction and composition (plus any specifications or
commercial terms) and choose **Save and publish**. Open the storefront to see the
card, then the fabric page. Unpublish the factory and reload the fabric page: it
must be unavailable. Republish, edit the fabric to clear its composition (it returns
to draft), archive and restore it. Finally sign in as buyer and browse the fabric.

## Running against a development MongoDB

Use only a separately configured development database. `backend/database.py`
loads its existing local configuration. Do not point this command at production:

```powershell
cd C:\Users\hp\Desktop\TexTech\backend
.\venv\Scripts\python.exe -B -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The normal application creates indexes on startup and existing signup/reset flows
can send email when SMTP is configured. None of these service operations were used
for implementation verification. Install missing dependencies with
`python -m pip install -r requirements.txt` in your environment and `npm ci` in
`frontend` if needed; no new Python packages were introduced.

## Pages

- `/factories`: anonymous/buyer directory, name search, exact case-insensitive
  country/city/category/specialty filters, numbered pages of 12.
- `/factories/:slug`: published factory storefront, public details only.
- `/login`: existing signup, verification, login and recovery UI. Email links at
  `/#verify-email=…` and `/#reset-password=…` still work.
- `/supplier`: supplier-only overview, profile readiness, publish/unpublish.
- `/supplier/profile`: create/edit your one profile.
- `/factories/:slug/fabrics/:fabricId`: public fabric detail (gallery, specifications,
  supplier-provided commercial terms, link back to the factory).
- `/supplier/fabrics`: your fabric list (search, status filter, paging);
  `/supplier/fabrics/new` and `/supplier/fabrics/:fabricId`: create/edit form with
  publish, unpublish, archive and restore.
- `/products`, `/connections`, `/quotations`, `/orders`, `/payments` (each under
  `/supplier`): later-phase placeholders.

## API contracts

All browser writes require an `Origin` header matching `FRONTEND_ORIGINS`.
Non-browser clients must supply that header too. Responses use safe local error
messages; validation errors omit submitted input. Auth/supplier responses are
`Cache-Control: no-store`.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/auth/login` | Existing credential/verification checks, now sets session cookie |
| GET | `/api/auth/me` | Authenticated identity: user ID, name, account type, organization |
| POST | `/api/auth/logout` | Deletes current session and clears cookie (idempotent) |
| POST | `/api/supplier/factory` | Supplier creates draft (name and slug required) |
| GET | `/api/supplier/factory` | Supplier's own profile, or 404 |
| PUT | `/api/supplier/factory` | Full replacement of editable fields on own profile |
| PATCH | `/api/supplier/factory/publication` | `{"status":"published"}` or `{"status":"draft"}` |
| GET | `/api/factories` | Public published directory |
| GET | `/api/factories/{identifier}` | Published profile by slug or MongoDB ID |
| POST | `/api/supplier/fabrics` | Supplier with a factory creates a draft fabric |
| GET | `/api/supplier/fabrics` | Own fabrics; `q`, `status`, `page`, `page_size` (≤50) |
| GET | `/api/supplier/fabrics/{fabric_id}` | One own fabric, or 404 |
| PUT | `/api/supplier/fabrics/{fabric_id}` | Full replacement; body includes current `revision` |
| PATCH | `/api/supplier/fabrics/{fabric_id}/publication` | `{"status":"published"/"draft","revision":n}` |
| PATCH | `/api/supplier/fabrics/{fabric_id}/archive` | `{"revision":n}`; restore with publication `draft` |
| GET | `/api/factories/{identifier}/fabrics` | Published fabrics of a published factory; `q`, `category`, `construction`, paging |
| GET | `/api/fabrics/{fabric_id}` | One published fabric of a published factory, with a factory summary |

Directory query parameters: `q`, `country`, `city`, `specialty`,
`fabric_category`, `product_category`, `page` (1–10000), `page_size` (1–48,
default 12). Filters combine with AND; category/specialty filters match an array
entry. Name search is a literal, case-insensitive substring, never user regex.
Sorting is by name then ID. Responses contain `items`, `total`, `page`, `page_size`.

Editable factory fields are defined in `backend/factories.py:FactoryData`.
Only name/slug are mandatory for drafts. Publication additionally needs country,
city and short description. An edit that removes publication requirements returns
the profile to draft atomically. Publication uses an internal revision check to
reject a concurrent stale publish. All other provided fields are public on
publication: do not enter private addresses or contact information. Account email
and phone are never automatically copied into the profile.

Images are references to up to eight HTTPS URLs, not file uploads. The server does
not fetch these URLs; browsers load the images with no referrer. Certifications and
commercial terms are supplier-provided claims, not TexTech verification or payment
processing. Changing a slug changes the public URL; old slugs have no redirect.

Fabric fields are defined in `backend/fabrics.py:FabricData`. Drafts need only a
name and a reference code (unique per factory, ignoring letter case). Publishing
also needs category, construction and composition; removing one later returns the
fabric to draft. Every write carries the `revision` the client last saw and is
rejected with `409 stale_revision` if the fabric changed since. Fabric errors use
`{"detail": {"code": …, "message": …}}`; the frontend shows its own wording per
code. Commercial terms are an optional structured object (`price` with amount,
ISO currency and unit; `minimum_order`; `lead_time_days`; `samples_available`).
Omitted values stay `null` and are never displayed or defaulted. Prices are stored
as exact decimal strings. A fabric is public only when it **and** its factory are
published; this is checked on every public read, so unpublishing a factory hides
its fabrics without changing them. Fabric detail links use fabric IDs, so an old
factory slug in a fabric link redirects to the current one.

## Sessions, permissions and deployment

Sessions use 32 random bytes in an HTTP-only, SameSite=Lax host-only cookie named
`textech_marketplace_session` (`__Host-textech_marketplace_session` in production).
Only the SHA-256 hash is stored as the session document ID, in the
`marketplace_sessions` collection. Sessions expire after 24
hours, are rotated on login when an old cookie is present, and are removed on
logout. Expiry is checked on every request, independently of MongoDB TTL cleanup.
Each request loads the current user and checks email verification, current role,
and a password-hash fingerprint. A password reset invalidates previous sessions
without changing the existing reset-token workflow. Session secrets are never
returned in JSON or placed in browser storage.

Another TexTech implementation uses a `sessions` collection (different schema, with
its own `expires_at_1` and unique `token_hash_1` indexes) and a `textech_session`
cookie. The marketplace never reads, writes or indexes that collection, and its own
cookie name differs because browsers share cookies across ports on one host. The two
logins are therefore independent: a token from one app is not accepted by the other.

Supplier operations derive `owner_id` from this authenticated user. They accept no
owner or factory ID to edit. A unique owner index prevents duplicate creation,
including concurrent requests. Public serialization is an allowlist and never
joins user documents. Self-registration as `admin_authority` is rejected; login for
already-provisioned administrators remains supported. There is no public admin
provisioning API. Controlled administrator provisioning remains an operator task;
this milestone does not add a provisioning tool or business-verification process.

Local defaults: `APP_ENV=development`, allowed frontend origins
`http://localhost:5173,http://127.0.0.1:5173`, non-Secure cookie for local HTTP.
Vite proxies `/api` to `http://127.0.0.1:8000`, keeping cookies on the same host.
Prefer this proxy; if setting `VITE_API_URL`, use matching hosts (do not mix
localhost and 127.0.0.1).

Production: set **`APP_ENV=production`**, **`FRONTEND_ORIGINS`** to the exact HTTPS
frontend origin(s), and existing `FRONTEND_BASE_URL` to the correct email-link base.
The cookie becomes Secure with a `__Host-` name and no Domain attribute. Serve
frontend and `/api` behind the same HTTPS origin; this design intentionally does
not use cross-site third-party cookies. Configure SPA history fallback for frontend
routes, without forwarding API routes to `index.html`. Production mode rejects
non-HTTPS allowed origins. Configure HTTPS/proxy settings and database access
outside this application. Deploy `main:app`, never the offline test wrapper.

New collections/indexes:

- `marketplace_sessions`: hashed `_id` (MongoDB built-in unique index), `user_id`,
  `password_fingerprint`, creation/expiry timestamps. TTL index `session_expiry`
  and lookup index `session_user`.
- `factories`: ObjectId, unique `owner_id`, unique `slug`, profile fields,
  draft/published status, timestamps, internal revision. Unique indexes
  `one_factory_per_supplier`, `unique_factory_slug`. Separate compound indexes
  for `(status, name/country/city/specialties/fabric_categories/product_categories, _id)`;
  separate array indexes avoid MongoDB parallel-array compound-index errors.
- `fabrics`: ObjectId, `factory_id`, `owner_id` (both set by the server),
  `reference_key` (upper-cased reference, internal), fabric fields, `commercial`,
  draft/published/archived status, revision, timestamps. Indexes
  `unique_fabric_reference` (unique `factory_id`+`reference_key`),
  `supplier_fabrics` (`owner_id`, `updated_at`), `public_factory_fabrics`
  (`factory_id`, `status`, `name`, `_id`).
- Existing users and verification/reset indexes are preserved.

Indexes are declared at startup, not migrated by a separate command. Tests check
the declarations and simulate uniqueness; no live MongoDB/index behavior has been
verified. Case-insensitive regex search is suitable for this small foundation but
will need normalized search fields or a search service as directory scale grows.

## Deliberately deferred

Media uploads, product listings, garment cutouts/previews, price tiers and payment
terms (Phase 6), a cross-factory fabric search, buyer connections, quotations, orders, payment processing, analytics, real factory verification,
administrator management screens, email resend UI, and login rate limiting.
There are no seeded businesses or fabricated activity metrics in the application.

## Implementation file map

Created:

- `README.md`: setup, API contracts, security settings and limitations.
- `backend/sessions.py`: session creation, identity lookup, role dependency, logout.
- `backend/factories.py`: profile validation, management/directory routes and indexes.
- `backend/tests/marketplace_fakes.py`: offline Mongo operation model and HTTP harness.
- `backend/tests/test_factory_marketplace.py`: factory, ownership, session and security tests.
- `backend/tests/test_session_separation.py`: marketplace sessions stay apart from the other app's `sessions` and cookie.
- `backend/tests/offline_preview.py`: opt-in in-memory browser sandbox.
- `frontend/src/Router.jsx`: application routes and supplier access guard.
- `frontend/src/api.js`: cookie-aware API client and safe errors.
- `frontend/src/auth-context.js`, `frontend/src/auth.jsx`: authenticated identity state.
- `frontend/src/useResource.js`: cancellation and request-keyed loading/error/data state.
- `frontend/src/components/Marketplace.jsx`: marketplace navigation, cards and shared UI.
- `frontend/src/pages/Directory.jsx`, `Storefront.jsx`, `Supplier.jsx`: directory,
  public profile and private management screens (all three under `frontend/src/pages`).
- `frontend/src/marketplace.css`: responsive marketplace design.
- `frontend/tests/api.test.js`: API-client tests using Node's built-in test runner.

Modified:

- `backend/main.py`: attach routers, establish sessions on login, block administrator
  registration, sanitize validation errors, origin checks, startup indexes.
- `backend/database.py`: session and factory collection handles.
- `backend/package.json`, `backend/package-lock.json`: remove frontend routing dependency.
- `backend/tests/test_signup_email_verification.py`: extend offline database replacement.
- `backend/tests/test_auth_email_verification.py`: send allowed test Origin header.
- `frontend/package.json`, `frontend/package-lock.json`: routing dependency and test script.
- `frontend/src/App.jsx`: preserve auth screens, add cookies, navigation after login,
  remove administrator signup choice.
- `frontend/src/main.jsx`: mount application router.
- `frontend/vite.config.js`: same-origin development/preview API proxy.
