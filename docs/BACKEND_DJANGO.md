# Building the Orbyt backend in Django

The mobile app is built against **`api/openapi.yaml`**: the generated types in `src/api/schema.d.ts`
and the Prism mock. The backend's job is to implement that contract exactly. This guide maps the
architecture (docs/ARCHITECTURE.md) onto Django and explains how to prove conformance.

> ARCHITECTURE.md was written before the Django decision and mentions Supabase in places
> (RLS, Edge Functions, pg_cron, Supabase Realtime). §9 below maps each of those to its Django
> equivalent. The data model, state machines, matching and fare logic are unchanged.

## 1. Stack

| Concern             | Choice                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime             | Python 3.12+, Django 5.x, **ASGI** (uvicorn/daphne)                                                                                   |
| API                 | Django REST Framework + **drf-spectacular** (emits OpenAPI for diffing against the contract)                                          |
| DB                  | PostgreSQL 16 + **PostGIS** via GeoDjango (`django.contrib.gis`), `btree_gist` extension                                              |
| Auth                | `djangorestframework-simplejwt` with `ROTATE_REFRESH_TOKENS=True` and `BLACKLIST_AFTER_ROTATION=True`; access 15 min, refresh 30 days |
| Realtime            | **Django Channels** + `channels-redis` (protocol: docs/api/REALTIME.md)                                                               |
| Jobs                | **Celery** + Redis, `django-celery-beat` (replaces pg_cron)                                                                           |
| Storage             | S3-compatible (`django-storages`) for photos/documents, private by default, signed URLs                                               |
| Payments            | Paystack REST (top-ups, transfers, bank resolve); webhook at `/api/v1/webhooks/paystack`                                              |
| SMS / OTP           | Termii (DND route) + WhatsApp fallback                                                                                                |
| Push                | Expo Push API (`exponent_server_sdk`)                                                                                                 |
| Maps                | Google Directions / Places / Roads, **server-side only** (the app never sees the key for these)                                       |
| Admin / ops console | Django admin for v1 internal ops; org-admin console API is a later spec (`/api/v1/console/*`)                                         |

## 2. Project layout (suggested)

```
backend/
  orbyt/                 settings (base/dev/prod), asgi.py, urls.py (/api/v1/, /ws/v1/)
  common/                problem+json exception handler, idempotency, cursor pagination, money utils
  accounts/              User (phone), Profile, OTP, devices, emergency contacts, saved places, KYC, blocks
  organizations/         Organization, Membership, invites, domain verification
  drivers/               DriverProfile, Vehicle, documents, PayoutAccount
  geo/                   ServiceArea, Stop, places proxy, Directions client, polyline utils
  routes_trips/          Route, Trip, trip generation, trip state machine (T1–T6), location pings
  matching/              search service (ARCHITECTURE §5), match_token signing
  bookings/              Booking, BookingEvent, transitions (B1–B17), PIN, chat, ratings, plans
  payments/              Wallet, Hold, LedgerTransaction/Entry, Paystack client + webhook, payouts
  fares/                 FareConfig (versioned), quote_fare() (pure), AppSettings
  safety/                SOS, Incident, ShareLink, route-deviation monitor
  notifications/         Outbox, push/SMS senders, templates
  realtime/              Channels consumer, ticket auth, group helpers
```

## 3. Implementing the contract's conventions

| Contract rule                                     | Django implementation                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/v1` base                                    | `path('api/v1/', include(...))`. One router per app                                                                                                                                                                                                                                                                             |
| Errors are `application/problem+json` with `code` | A custom `EXCEPTION_HANDLER` that maps DRF `ValidationError` to `code=validation_error` with `errors={field: [..]}`. Domain errors subclass `OrbytError(code, status, **extra)`, for example `SeatUnavailable` → 409 `seat_unavailable`. The app's `ApiError` also tolerates DRF's default `{detail}` while this is being built |
| `Idempotency-Key` on state-changing POSTs         | Middleware or decorator: store `(user_id, key) → (status, body)` for 24 h (Redis or a table). Replay returns the stored response. Same key with a different body → 422                                                                                                                                                          |
| Cursor pagination `{results, next_cursor}`        | `CursorPagination` subclass that renames `next` to an opaque `next_cursor` and drops `previous`                                                                                                                                                                                                                                 |
| Money in kobo                                     | `BigIntegerField` everywhere. Never `DecimalField` or `FloatField` for money. Serializers use `IntegerField(min_value=0)`                                                                                                                                                                                                       |
| Timestamps with offset                            | `USE_TZ=True`, `TIME_ZONE='Africa/Lagos'`. DRF renders ISO 8601 with offset                                                                                                                                                                                                                                                     |
| `LatLng {lat,lng}`                                | A serializer field converting to/from `Point(lng, lat, srid=4326)`. **Watch the order**: GEOS is (x=lng, y=lat)                                                                                                                                                                                                                 |
| Encoded polylines                                 | `polyline` package. Store `LineStringField(geography=True)` plus a `polyline_utm` geometry (SRID 32632) maintained in `save()`                                                                                                                                                                                                  |
| `can` objects on Booking/Trip                     | Computed by the same transition table the services use, so the buttons can never disagree with the server                                                                                                                                                                                                                       |
| `viewer_role`, PIN visibility                     | The serializer takes `request.user`. `pin` is only for the rider from `accepted` until `picked_up`. `pin_attempts_left` is only for the driver                                                                                                                                                                                  |
| Masked plate until accepted                       | The serializer masks unless the caller has an accepted+ booking on that trip, or is the driver                                                                                                                                                                                                                                  |

## 4. State machines

- Model the allowed transitions as data, one module per machine:
  `TRANSITIONS = {(from, to): {"actors": {...}, "guard": fn, "effects": fn}}`.
- **One service function per endpoint**, for example `bookings.services.accept(booking_id, actor)`:
  1. `with transaction.atomic():` then `Booking.objects.select_for_update().get(...)` (and the Trip,
     when seats change: `Trip.objects.filter(id=…, seats_available__gte=n).update(seats_available=F(…)-n)`
     and check the row count).
  2. Check the transition and its guards. Raise `InvalidTransition(current_status=…)` → 409.
  3. Apply the ledger effects (payments service) in the same transaction.
  4. Append a `BookingEvent` and bump `version`.
  5. Write the outbox rows, then `transaction.on_commit(...)` for realtime.
- Clients never set `status`. The serializers mark it read-only.
- Timers (request expiry B4, missed trip T4, auto-complete B17/T5, T+1 earnings clearing) run as
  Celery beat tasks every 30–60 s, using `select_for_update(skip_locked=True)` so workers don't collide.

## 5. Money (ARCHITECTURE §2.5, §6)

- `fares.quote_fare(input, config) -> FareQuote` must be **bit-for-bit identical** to the
  TypeScript spec in ARCHITECTURE §6.2. Share a JSON file of test vectors (`api/fixtures/fare_vectors.json`,
  to be added) that both test suites assert against.
- Double-entry ledger: `LedgerTransaction` plus ≥ 2 `LedgerEntry` rows summing to 0. Enforce this
  with a deferred constraint trigger (migration `RunSQL`) and test it. Wallet balances are a cache,
  reconciled nightly against the ledger and Paystack settlements.
- Paystack webhook: verify `x-paystack-signature` (HMAC-SHA512 of the raw body with the secret key).
  Then **re-query** `GET /transaction/verify/:reference` before crediting. Make it idempotent on
  `reference`.

## 6. Matching (ARCHITECTURE §5)

Run the §5.3 SQL through `Trip.objects.raw()` or a `connection.cursor()`. GeoDjango's ORM can
express `ST_DWithin` (`polyline__dwithin=(point, D(m=600))` on a geography field), but
`ST_LineLocatePoint` on the UTM column is cleaner in raw SQL. Bind the literals from `AppSettings`.
`match_token` is `django.core.signing.dumps({...}, salt='match')` with a 5-min max age, and
`createBooking` must reject tampered or expired tokens with `match_expired`.

## 7. Proving the backend matches the contract

1. **Schema diff:** `python manage.py spectacular --file /tmp/django.yaml`, then
   `npx oasdiff breaking api/openapi.yaml /tmp/django.yaml`. Run it in CI and fail on any breaking difference.
2. **Contract tests:** run [Schemathesis](https://schemathesis.readthedocs.io/) against a running
   dev server with a seeded test user:
   ```bash
   schemathesis run api/openapi.yaml --url http://localhost:8000/api/v1 \
     -H "Authorization: Bearer $TEST_ACCESS_TOKEN" --checks all
   ```
3. **App-side:** point the app at Django (`EXPO_PUBLIC_API_URL=http://<LAN-IP>:8000/api/v1`).
   The app is typed against the same spec, so drift shows up as `ApiError`s at runtime (steps 1–2
   are there to catch it before that). Re-run `npm run api:types` whenever the spec changes.

**Change process:** edit `api/openapi.yaml` first → `npm run api:lint` → `npm run api:types`
(commit the regenerated `src/api/schema.d.ts`) → implement in Django → contract tests green.
Additive changes are fine within v1. Removing or renaming fields, or tightening validation, needs `/api/v2`.

## 8. Environment (backend)

```
DJANGO_SECRET_KEY, DATABASE_URL (postgis://…), REDIS_URL, ALLOWED_HOSTS, CORS_ALLOWED_ORIGINS
JWT_SIGNING_KEY (separate from SECRET_KEY)
PAYSTACK_SECRET_KEY, PAYSTACK_PUBLIC_KEY
TERMII_API_KEY, TERMII_SENDER_ID
GOOGLE_MAPS_SERVER_KEY            # Directions/Places/Roads — never shipped to the app
EXPO_ACCESS_TOKEN                 # Expo push
KYC_PROVIDER, KYC_API_KEY         # Smile ID / Dojah / Prembly
AWS_STORAGE_BUCKET_NAME, AWS_S3_ENDPOINT_URL, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
SENTRY_DSN
```

## 9. ARCHITECTURE.md terms → Django

| In ARCHITECTURE.md                      | In Django                                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------------ |
| Supabase Auth (phone OTP)               | `accounts` OTP endpoints + simplejwt                                                 |
| RLS policies                            | DRF permission classes + queryset scoping (`get_queryset` filters by `request.user`) |
| `SECURITY DEFINER` transition functions | Service functions with `select_for_update` (§4)                                      |
| Edge Functions                          | DRF views + Celery tasks                                                             |
| pg_cron jobs                            | Celery beat                                                                          |
| Supabase Realtime / `realtime.send`     | Django Channels groups (docs/api/REALTIME.md)                                        |
| `notification_outbox` worker            | Celery task draining the outbox (`skip_locked`)                                      |
| pgsodium encryption (PIN, NIN refs)     | `django-cryptography` / Fernet fields with a key from env or KMS                     |
| Supabase Storage                        | S3-compatible bucket via django-storages                                             |

## 10. Endpoint → app ownership

| Tag in openapi.yaml  | Django app                                        |
| -------------------- | ------------------------------------------------- |
| auth, account, users | `accounts`                                        |
| organizations        | `organizations`                                   |
| driver               | `drivers` (earnings/payouts read from `payments`) |
| routes, trips        | `routes_trips`                                    |
| search               | `matching`                                        |
| places               | `geo`                                             |
| bookings, plans      | `bookings`                                        |
| wallet, webhooks     | `payments`                                        |
| safety               | `safety`                                          |
| config               | `fares` (+ `AppSettings`)                         |
| realtime             | `realtime`                                        |
