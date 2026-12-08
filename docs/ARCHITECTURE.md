# Orbyt — System Architecture (v0.1, design phase)

> Orbyt is a commute carpool app for Abuja (FCT) and its satellite towns. Drivers who already commute
> publish their daily route; riders going the same way book a seat and share the fuel cost.
> This document is the design contract for v1. **No app code is written in this phase.**

**Status:** draft for review · **Owner:** tsoji78 · **Date:** 2026-12-03

> **Update 2026-12-08: the backend is Django**, not Supabase. The API contract is
> [`api/openapi.yaml`](../api/openapi.yaml), the realtime protocol is
> [`docs/api/REALTIME.md`](api/REALTIME.md), and [`docs/BACKEND_DJANGO.md`](BACKEND_DJANGO.md) §9
> maps every Supabase term below (RLS, Edge Functions, pg_cron, Supabase Realtime) to its Django
> equivalent. The data model, state machines, matching and fare logic are unchanged.

---

## 0. Assumptions and conventions

These assumptions are not confirmed yet. The open ones are in §10.

| Area           | Decision (assumed)                                                                                                                                         | Why                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Mobile         | Expo (React Native) SDK latest, Expo Router (file-based), TypeScript strict                                                                                | Required by brief                                                              |
| Backend        | **Django** + DRF, PostgreSQL + **PostGIS** (GeoDjango), JWT phone-OTP auth, Django Channels (realtime), Celery (jobs) — _decided 2026-12-08, was Supabase_ | Team choice; contract in `api/openapi.yaml`, guide in `docs/BACKEND_DJANGO.md` |
| Maps / routing | Google Maps Platform (Directions, Places, Roads) on the server only; `react-native-maps` on the client                                                     | Best Abuja POI + live traffic coverage                                         |
| Payments       | Paystack (card / bank transfer / USSD top-up, transfers for payouts)                                                                                       | Licensed Nigerian PSP; Orbyt never holds raw card data                         |
| SMS            | Termii (OTP fallback + critical SMS when push fails)                                                                                                       | Nigerian DND-compliant sender routes                                           |
| Push           | Expo Push → FCM / APNs                                                                                                                                     |                                                                                |
| KYC            | NIN + selfie liveness + driver's licence check through a licensed verification vendor (e.g. Smile ID / Dojah / Prembly)                                    | NIMC/FRSC do not offer direct self-serve APIs                                  |
| Money          | Integer **kobo** (`bigint`) everywhere. No floats, ever. 1 NGN = 100 kobo                                                                                  |                                                                                |
| Time           | `timestamptz` in DB, displayed in `Africa/Lagos` (WAT, UTC+1, no DST)                                                                                      |                                                                                |
| Geo            | `geography(…, 4326)` for storage and radius queries. Projected **UTM 32N (EPSG:32632)** for along-line maths (Abuja ≈ 7.4°E, inside zone 32)               | Metre-accurate `ST_LineLocatePoint`                                            |
| Service area   | FCT + Mararaba/Nyanya/Karu (Nasarawa), Suleja/Madalla/Zuba (Niger) — enforced as a polygon in `service_areas`                                              | Safety + regulatory scope                                                      |

**Glossary**

- **Route**: a driver's reusable commute template (A→B, departure time, days of week, seats).
- **Trip**: one driver's run on one date in one direction. It is created from a Route, or ad hoc.
- **Booking**: one rider's seat(s) on one Trip, from a pickup point to a drop-off point.
- **Stop**: a curated, safe, recognisable pickup/drop-off point ("Berger Junction bus stop, by Total").
- **Hold**: money moved inside the Orbyt ledger from a wallet's _available_ balance to its _held_ balance. It is not a card authorisation.

---

## 1. Actors and user journeys

### 1.1 Actors

| Actor                 | Description                                                                                                                   | Surface                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| **Rider**             | Commuter who books seats. Any verified user.                                                                                  | Mobile app               |
| **Driver**            | A verified user who also has an approved driver profile and vehicle. One person can be both rider and driver (mode switch).   | Mobile app (driver mode) |
| **Org admin**         | Manages an organisation (employer, ministry/agency, estate, campus): members, org-only trips, optional fare subsidy, reports. | Console (web)            |
| **Ops**               | Orbyt staff with sub-roles `support`, `safety`, `finance`, `kyc_reviewer`, `superadmin`.                                      | Console (web)            |
| **System**            | Scheduled jobs (trip generation, expiries, auto-complete), the matcher, the notification worker.                              | Backend                  |
| **Emergency contact** | Passive actor. Receives an SMS share link and SOS alerts. No account needed.                                                  | SMS + public web page    |
| **External services** | Paystack, KYC vendor, Google Maps, Termii, Expo Push.                                                                         | Webhooks / APIs          |

### 1.2 Rider journeys

**R1. Sign-up and onboarding**

1. Open app → Welcome → enter Nigerian phone number (+234, E.164 validated).
2. Receive the OTP by SMS (WhatsApp OTP fallback) → verify. A Supabase Auth session is created.
3. Profile setup: full name, profile photo (face required), gender (used for the women-only feature), date of birth (18+ gate).
4. Identity: NIN entry + selfie liveness → vendor match → `kyc_status = verified` (**required before the first booking**; browsing is allowed before it).
5. Add an emergency contact (name + phone). Strongly prompted, skippable once.
6. Optional: join an organisation by work email (domain match → magic link) or by invite code.
7. Grant permissions: location (while using), notifications.
8. Save Home and Work places (these drive commute suggestions).

**R2. Fund wallet**

1. Wallet tab → Top up → choose an amount (preset ₦1,000 / ₦2,000 / ₦5,000 / custom ≥ ₦500).
2. Choose card / bank transfer / USSD → Paystack checkout (in-app browser) or dedicated virtual account.
3. The Paystack webhook (`charge.success`) is verified (HMAC signature + re-query of the transaction) → ledger `topup` → the available balance updates in realtime.
4. Receipt push.

**R3. Find and book a one-off ride**

1. Home → "Where to?" → pick origin (current location / saved place / search) and destination.
2. Pick the date and the desired **pickup time** (default: next half hour) and seats (1–2).
3. The matcher returns ranked trips (§5). Each card shows: driver first name, photo, rating, car make/colour/plate (last 3 chars masked until accepted), pickup stop + walk minutes, ETA at pickup, drop-off stop + walk, fare, same-org badge, women-only badge.
4. Open a trip → see the route on a map, the walk legs, the fare breakdown, the driver's profile and reviews.
5. Tap **Request seat**. If the available balance is below the fare, go to Top up (R2) and return.
6. Booking `requested`; the fare is **held**. Show "Waiting for driver (expires in mm:ss)".
7. Driver accepts → push "Seat confirmed" → the booking screen shows the full plate, **4-digit PIN**, pickup stop, ETA and chat.
   - Or the driver declines / the request expires → hold released → push → app offers the next-best matches.

**R4. Ride day (the live part)**

1. T−30 min: reminder push with the pickup stop and walk directions.
2. Driver starts the trip → booking `driver_en_route` → the live map shows the driver's car and ETA (realtime, §7).
3. The rider walks to the stop; they can tap "I'm at the stop" (shares rider location with the driver for 10 min).
4. Driver arrives (geofence) → booking `arrived` → push "Driver has arrived — show your PIN". The wait timer is visible to both.
5. Rider checks the plate and car, gets in, and **tells the driver the PIN**. Driver enters it → booking `picked_up`.
6. The in-ride screen shows the live route, a **Share trip** button (SMS link to the emergency contact; auto-shared if the setting is on), the **SOS** button, and the ETA to drop-off.
7. At drop-off the driver taps **Drop off** → booking `completed` → hold captured → receipt.
8. Rate the driver (1–5 stars + tags + optional comment). Optionally tip (phase 2).

**R5. Commute plan (standing booking)**

1. After a completed ride, or from a trip card: "Ride with {driver} every weekday?"
2. Choose days of week + date range (max 4 weeks; renewable).
3. A `standing_bookings` row is created; the driver approves the plan once.
4. Each evening, after trip generation (§3), the system auto-creates `requested` bookings for the next day (hold placed). They are auto-`accepted` because the driver approved the plan.
5. If the balance is insufficient at generation time → push "Top up to keep tomorrow's seat" with a 2-hour grace → otherwise the seat is released.
6. The rider can skip a single day (free if before the late-cancel window) or end the plan.

**R6. Cancel**

1. Booking screen → Cancel → the app shows the fee that applies _now_ (§2.4) before the rider confirms.
2. Confirm → booking `cancelled_by_rider` → hold released or partially captured → push to the driver.

**R7. Safety and support**

1. **SOS** (in-ride, long-press 2 s): creates an `sos_events` row with location → ops `safety` queue in realtime + SMS to the emergency contact with a live link + prompt to call 112 (FCT emergency).
2. **Report**: from a booking or receipt → category → description → photos → `incidents` row → ticket thread.
3. **Block** a user → never matched again (both directions).
4. **Lost item**: report from receipt → masked chat with the driver re-opened for 72 h.

**R8. Disputes and refunds**

1. Receipt → "Problem with this trip" → reason (charged but not picked up / wrong fare / driver no-show marked unfairly).
2. Ops reviews the booking events, GPS trail and PIN logs → full or partial refund (ledger `refund`), or rejection with a reason.

**R9. Account deletion / data export** (NDPA 2023): request → 30-day soft delete → anonymise the PII. The ledger and incident records are retained (legal retention).

### 1.3 Driver journeys

**D1. Become a driver**

1. Profile → "Drive with Orbyt" → eligibility explainer (cost-sharing only, not a taxi, commuting route only).
2. Driver's licence: number + photo front/back → vendor verification → expiry stored.
3. Vehicle: make, model, colour, year, **plate number**, seats (max 4 offered), photos (front with plate visible, side, interior), vehicle licence + proof of insurance (third-party minimum) with expiry dates.
4. Payout account: bank + account number → Paystack _Resolve Account_ → the name must fuzzy-match the NIN name → Paystack transfer recipient created.
5. Accept the driver code of conduct → `driver_profiles.status = pending_review`.
6. Ops KYC review (D-O1 below) → approved → push → driver mode unlocked.

**D2. Publish a commute route**

1. Driver mode → Routes → New.
2. Origin + destination (with suggested curated stops near each).
3. The server fetches up to 3 route alternatives (Directions API, traffic model `pessimistic` at the chosen time) → the driver picks one → polyline stored.
4. Departure time, days of week, seats offered (1–4, ≤ vehicle capacity − 1), preferences: women-only, org-only, auto-accept, allow small detours (door pickups within the detour budget), music/AC notes.
5. The fare per seat is previewed (§6). The driver cannot edit the price (cost-sharing rule).
6. Save → trips are generated for the next 7 days (rolling) by the nightly job.

**D3. Manage requests**

1. Push "New seat request from Amaka (4.8★) — Berger → Wuse 2".
2. Open the trip → request card: rider photo, rating, ride count, pickup/drop-off on the map, any detour added, fare.
3. Accept / Decline (decline reasons are optional and private). Auto-accept drivers skip this step.

**D4. Run the trip**

1. T−15 min: reminder push. Pre-trip screen: manifest (riders, pickup order, stops), vehicle check prompt.
2. Tap **Start trip** (allowed from departure − 20 min to departure + 30 min) → trip `in_progress` → all accepted bookings move to `driver_en_route` → location broadcast starts (§7).
3. In-trip screen: next stop card, turn-by-turn handoff to Google Maps/Waze (deep link), live list of riders.
4. Near a pickup (≤ 150 m geofence) → **Arrived** button enabled (auto-arrive when stationary for 20 s inside the geofence).
5. Rider boards → driver taps **Enter PIN** → 4-digit keypad → server verifies → `picked_up`.
   - Rider not there after the grace period (default 3 min) → **Mark no-show** enabled → `no_show`.
6. Near a drop-off → **Drop off {name}** → `completed`.
7. All bookings are terminal → **End trip** (or auto-end at the destination geofence) → trip `completed` → earnings summary.
8. Rate each rider.

**D5. Skip a day / change departure time**

1. Trip card → "I'm not driving tomorrow" → trip `cancelled` (free if > 12 h ahead and no accepted bookings; otherwise it is a driver cancellation that counts toward reliability).
2. Shift the departure by ≤ 15 min → riders are notified and can cancel for free.

**D6. Earnings and payouts**

1. Earnings tab: today / week / month, per-trip breakdown, platform fee shown.
2. Captured earnings become **available for payout after T+1** (fraud buffer, configurable).
3. Auto weekly payout (Friday) or manual "Withdraw" (≥ ₦1,000) → Paystack transfer → webhook → `paid`.

### 1.4 Org admin journeys

**O1. Onboard an organisation** (ops-assisted in v1): ops creates the org → invites the first admin by email → the admin sets up a console login (email + password + TOTP 2FA).
**O2. Verify membership channels**: add email domains (DNS TXT or ops attestation) and/or generate invite codes / CSV upload of staff emails.
**O3. Approve members**: join requests that do not match a domain → approve / reject.
**O4. Configure org policies**: org-only trips allowed, subsidy (e.g. org pays 50% of rider fare, monthly cap per member, monthly budget), allowed hours/days.
**O5. Fund the org wallet**: Paystack bank transfer to a dedicated virtual account → `topup` to the org wallet. Invoice/receipt downloadable.
**O6. Reports**: active members, trips, seats filled, spend, subsidy used, estimated km and CO₂ avoided; CSV export.
**O7. Remove a member / offboard** → membership `revoked` → org-only bookings in the future are cancelled (free) and the rider is notified.
**O8. Incidents involving members** (read-only summary; details stay with Orbyt safety for privacy).

### 1.5 Ops journeys

**P1. Driver KYC review**: queue → side-by-side NIN photo / selfie / licence / vehicle photos / plate → approve, reject (reason), or request resubmission. Licence and insurance expiry reminders at 30/7/0 days → auto-suspend driving on expiry.
**P2. Live operations**: map of in-progress trips, alerts (SOS, route deviation, long stationary stop with riders aboard, GPS lost > 3 min) → call rider/driver through the masked line → escalate to police / 112 using the incident playbook.
**P3. Incident management**: triage (severity S1–S4), assign, investigate (event log + GPS trail + chat), outcome (warning, suspension, ban, refund), close with notes. S1 (violence / sexual / robbery) → immediate suspension of the accused account pending review.
**P4. Disputes and refunds**: see R8. Every money action is double-entry and requires a reason; refunds above a threshold need a second approver (`finance`).
**P5. Payout review**: flagged payouts (new driver, velocity, collusion score) are held for manual release.
**P6. Config management**: edit the fare config, matching params and timers (§6.3) → new version with `effective_from` → audit log. Changes take effect for **new** quotes only.
**P7. User management**: search, view history, suspend/unsuspend, force logout, reset KYC, merge duplicates.
**P8. Org management**: create orgs, verify domains, set contract and subsidy limits.
**P9. Service area and stops**: curate the `stops` library (add, retire, mark unsafe at night), edit the service-area polygon.

---

## 2. Booking state machine

### 2.1 Diagram

```mermaid
stateDiagram-v2
    [*] --> requested : rider requests (hold placed)
    requested --> accepted : driver accepts / auto-accept
    requested --> declined : driver declines
    requested --> expired : system timer
    requested --> cancelled_by_rider : rider
    requested --> cancelled_by_driver : trip cancelled
    accepted --> driver_en_route : driver starts trip
    accepted --> cancelled_by_rider : rider (fee may apply)
    accepted --> cancelled_by_driver : driver / trip cancelled / trip missed
    driver_en_route --> arrived : driver at pickup geofence
    driver_en_route --> cancelled_by_rider : rider (late fee)
    driver_en_route --> cancelled_by_driver : driver
    arrived --> picked_up : driver enters correct PIN
    arrived --> no_show : driver, after grace period
    arrived --> cancelled_by_rider : rider (no-show fee)
    arrived --> cancelled_by_driver : driver
    picked_up --> completed : driver drops off / system auto-complete
    completed --> [*]
    declined --> [*]
    expired --> [*]
    cancelled_by_rider --> [*]
    cancelled_by_driver --> [*]
    no_show --> [*]
```

`declined` and `expired` are additions to the brief's list. Without them a pre-acceptance rejection would have to be recorded as `cancelled_by_driver`, which would wrongly count against the driver's reliability.

**Terminal states:** `completed`, `cancelled_by_rider`, `cancelled_by_driver`, `no_show`, `declined`, `expired`.
**Active states:** `requested`, `accepted`, `driver_en_route`, `arrived`, `picked_up`.

### 2.2 Rules that apply to every transition

- Clients **never** `UPDATE bookings.status` directly. RLS denies it. Every transition goes through one `SECURITY DEFINER` Postgres function, `transition_booking(booking_id, to_status, actor_id, payload)`, called from an Edge Function. The function:
  1. `SELECT … FOR UPDATE` on the booking (and on the trip row when seats change).
  2. Checks `(from_status, to_status, actor_role)` against the `booking_transitions` allow-list table and the guards below.
  3. Applies the wallet side-effects in the **same DB transaction** (ledger rows + hold update).
  4. Inserts a `booking_events` row (append-only audit) and a `notification_outbox` row.
  5. Bumps `bookings.version` (optimistic concurrency for clients).
- Push, SMS and realtime fan-out happen **after commit** through the outbox worker, so a crash never sends a notification for a rolled-back change.
- Every transition request carries an `idempotency_key`. A repeated key returns the original result.
- **Ops** can perform any transition on behalf of a rider or driver (`actor_role = 'ops'`, mandatory reason). The resulting status keeps the semantic owner (for example, ops cancelling for a stranded rider → `cancelled_by_driver` if the driver was at fault).

### 2.3 Transition table

Timers and fees refer to config keys in §6.3. "Release" means hold → available. "Capture" means hold → payees.

| #   | From → To                                      | Triggered by                                                                                         | Guards                                                                                                                                                                                                                                                                                                                                                | Side-effects                                                                                                                                                                                                                                                                                                      |
| --- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | ∅ → `requested`                                | Rider                                                                                                | KYC verified; not suspended; trip `scheduled` (or `in_progress` with the driver not yet past the pickup, §5); `seats_available ≥ seats`; no other active booking for this rider overlapping ±60 min; eligibility (org-only, women-only, blocks); fare quote ≤ 5 min old and the config version is unchanged, otherwise re-quote; payer balance ≥ fare | **Wallet hold** = `fare_total_kobo` (split rider/org if subsidised); `expires_at = min(now + request_ttl, est_pickup_at − request_cutoff)`; **push to driver** "New request"; realtime `user:{driver}`. If the trip is auto-accept → immediately run B2 as `system`.                                              |
| B2  | `requested` → `accepted`                       | Driver, or System (auto-accept / standing plan)                                                      | `now < expires_at`; atomic `UPDATE trips SET seats_available = seats_available − n WHERE seats_available ≥ n` succeeds; for detour bookings, a re-check that the cumulative detour is still within budget                                                                                                                                             | **Seats decremented**; **PIN generated** (4 digits, CSPRNG, stored as an HMAC hash plus encrypted plaintext readable only by the rider via RLS); **push to rider** "Seat confirmed"; plate unmasked for the rider; chat channel opened; reminder jobs scheduled (T−30 min).                                       |
| B3  | `requested` → `declined`                       | Driver                                                                                               | —                                                                                                                                                                                                                                                                                                                                                     | **Release hold**; **push to rider** with the next-best matches link; no reliability penalty.                                                                                                                                                                                                                      |
| B4  | `requested` → `expired`                        | System (pg_cron every 30 s)                                                                          | `now ≥ expires_at`                                                                                                                                                                                                                                                                                                                                    | **Release hold**; push to the rider; the driver's response-rate metric is decremented.                                                                                                                                                                                                                            |
| B5  | `requested` → `cancelled_by_rider`             | Rider                                                                                                | —                                                                                                                                                                                                                                                                                                                                                     | **Release hold** (always free); realtime update to the driver (no push).                                                                                                                                                                                                                                          |
| B6  | `requested`/`accepted` → `cancelled_by_driver` | System (cascade from a trip cancellation, §3)                                                        | —                                                                                                                                                                                                                                                                                                                                                     | **Release hold**; seats restored if accepted; **push to rider** + offer alternative matches; when the booking was `accepted` and inside the late window → **rider goodwill credit** (`driver_cancel_credit_kobo`, platform-funded) + driver reliability strike.                                                   |
| B7  | `accepted` → `driver_en_route`                 | System, when the driver starts the trip (T2)                                                         | Trip moved to `in_progress`                                                                                                                                                                                                                                                                                                                           | **Push to rider** "Driver is on the way · ETA hh:mm"; rider subscribed to `trip:{id}` location stream; share link auto-sent to the emergency contact if the setting is on.                                                                                                                                        |
| B8  | `accepted` → `cancelled_by_rider`              | Rider                                                                                                | —                                                                                                                                                                                                                                                                                                                                                     | If `now < est_pickup_at − late_cancel_window` → **release hold** (free). Otherwise → **capture `late_cancel_fee`** (`fare × late_cancel_fee_bps`, min `late_cancel_fee_min_kobo`), split driver/platform like a fare, and release the remainder. **Seats restored**; **push to driver**.                          |
| B9  | `accepted` → `cancelled_by_driver`             | Driver                                                                                               | —                                                                                                                                                                                                                                                                                                                                                     | **Release hold** (full refund to the payer); **seats restored**; **push to rider** + rematch offer; inside the late window → rider goodwill credit + driver strike; outside it → no strike.                                                                                                                       |
| B10 | `driver_en_route` → `arrived`                  | Driver (button), or System (auto: driver stationary ≥ 20 s within `arrive_geofence_m` of the pickup) | Server-side check: the driver's last location is ≤ `arrive_geofence_m` (default 150 m) from the pickup point and ≤ 60 s old. Manual override without location → allowed but flagged `geo_unverified`                                                                                                                                                  | `arrived_at` recorded; **wait timer** starts (`wait_grace_s`, default 180 s, counted from `max(arrived_at, est_pickup_at)` so an early driver can't no-show a punctual rider); **push to rider** "Your driver has arrived · {plate} · show PIN"; SMS fallback if the rider's last socket heartbeat is > 60 s old. |
| B11 | `driver_en_route` → `cancelled_by_rider`       | Rider                                                                                                | —                                                                                                                                                                                                                                                                                                                                                     | **Capture late-cancel fee**; release the remainder; seats restored; **push to driver** (the route card skips this stop).                                                                                                                                                                                          |
| B12 | `driver_en_route` → `cancelled_by_driver`      | Driver                                                                                               | Reason required                                                                                                                                                                                                                                                                                                                                       | **Release hold**; seats restored; **push to rider** + goodwill credit + **driver strike**; an ops alert if the driver has ≥ 2 such cancellations in 7 days.                                                                                                                                                       |
| B13 | `arrived` → `picked_up`                        | Driver enters the PIN                                                                                | `HMAC(pin) = pin_hash`; `pin_attempts < 5` (a 5th failure locks it → the rider must tap "Confirm I'm in the car" in their app, or ops support); driver location within `arrive_geofence_m` × 2 of the pickup                                                                                                                                          | `picked_up_at`; **push to rider** "Ride started" (also confirms to the rider they are in the right car); emergency-contact share link moves to "in ride" mode; route-deviation monitoring starts for this rider (§9.3). The **hold stays** (no capture until completion).                                         |
| B14 | `arrived` → `no_show`                          | Driver                                                                                               | `now ≥ max(arrived_at, est_pickup_at) + wait_grace_s`; the driver's GPS trail shows them within the geofence for ≥ 80% of the grace period; the rider has not tapped "I'm here" in the last 60 s (if they have, the button is disabled and both parties are asked to call each other via the masked line)                                             | **Capture no-show fee** (`fare × no_show_fee_bps`, default 50%), split driver/platform; release the remainder; seats are **not** restored (the car has passed); `riders.no_show_count++` (3 in 30 days → temporary booking suspension); **push to rider** with a dispute link.                                    |
| B15 | `arrived` → `cancelled_by_rider`               | Rider                                                                                                | —                                                                                                                                                                                                                                                                                                                                                     | Treated as a no-show for money: **capture no-show fee**; release the remainder; push to the driver. Not counted as a no-show strike.                                                                                                                                                                              |
| B16 | `arrived` → `cancelled_by_driver`              | Driver                                                                                               | Reason required (e.g. "Rider is not who the photo shows", "Unsafe stop")                                                                                                                                                                                                                                                                              | **Release hold** (full refund); **incident auto-created** if the reason is safety-related; push to the rider; no strike for safety reasons (reviewed by ops).                                                                                                                                                     |
| B17 | `picked_up` → `completed`                      | Driver (Drop off), or System (auto-complete when the trip ends, or 90 min after `est_dropoff_at`)    | Manual: driver within `dropoff_geofence_m` (default 300 m) of the drop-off point, **or** anywhere if the rider confirms "I've been dropped off". Early drop-offs (rider got out sooner) are allowed and flagged                                                                                                                                       | **Capture full fare**: payer held → `driver_share_kobo` to driver earnings (pending T+1) + `platform_fee_kobo` to platform revenue (+ org subsidy portion from the org wallet); **receipt push**; rating prompt to both; standing-plan streak updated; share link expires 30 min later.                           |

**Post-terminal actions (not state changes):** ops refunds (full/partial) after `completed`/`no_show` write a `refund` ledger transaction and update `bookings.refunded_kobo`. The status stays the same; the dispute outcome is recorded in `booking_events` (`event_type = 'refund'`).

### 2.4 Rider cancellation fee schedule (shown before confirming)

| When the rider cancels                                                                | Charge                                                           |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| While `requested`                                                                     | Free                                                             |
| `accepted` and more than `late_cancel_window_min` (default 30) before `est_pickup_at` | Free                                                             |
| `accepted` inside the window, or `driver_en_route`                                    | `late_cancel_fee_bps` (default 2500 = 25%) of the fare, min ₦100 |
| `arrived`                                                                             | `no_show_fee_bps` (default 5000 = 50%)                           |

The fee is split with the same driver/platform ratio as a full fare, so a cancellation is never more profitable to the driver than driving.

### 2.5 Wallet ledger effects (double-entry)

Each wallet has `available_kobo` and `held_kobo` (cached, derived from the ledger). Ledger accounts: `user:{id}:available`, `user:{id}:held`, `driver:{id}:pending`, `driver:{id}:payable`, `org:{id}:available`, `org:{id}:held`, `platform:revenue`, `platform:promotions`, `psp:clearing`.

| Event                                                     | Debit                                                                                                                                                                                   | Credit                                                | Amount                              |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------- |
| Top-up confirmed                                          | `psp:clearing`                                                                                                                                                                          | `user:available`                                      | gross − PSP fee absorbed per config |
| Hold (B1)                                                 | `user:available` (and `org:available`)                                                                                                                                                  | `user:held` (and `org:held`)                          | fare (split)                        |
| Release (B3, B4, B5, B6, B9, B12, B16, remainder of fees) | `*:held`                                                                                                                                                                                | `*:available`                                         | held amount                         |
| Capture (B17 / fee portions)                              | `*:held`                                                                                                                                                                                | `driver:pending` + `platform:revenue`                 | driver_share + platform_fee         |
| Pending → payable (T+1 job)                               | `driver:pending`                                                                                                                                                                        | `driver:payable`                                      |                                     |
| Payout                                                    | `driver:payable`                                                                                                                                                                        | `psp:clearing`                                        |                                     |
| Goodwill credit                                           | `platform:promotions`                                                                                                                                                                   | `user:available` (non-withdrawable promo sub-balance) |                                     |
| Refund (ops)                                              | `driver:pending` or `driver:payable` and `platform:revenue` in proportion; if the driver has already been paid → `platform:revenue` and recover the driver's share from future earnings | `user:available`                                      |                                     |

The invariant `SUM(amount) = 0` per `txn_id` is enforced with a deferred constraint trigger. A nightly reconciliation job compares the cached balances with the ledger sums and the Paystack settlement reports.

---

## 3. Trip state machine (one driver's run on one date, one direction)

```mermaid
stateDiagram-v2
    [*] --> scheduled : nightly generator / driver creates ad-hoc
    scheduled --> cancelled : driver skips / route paused / ops / vehicle or licence expired
    scheduled --> in_progress : driver taps Start (departure −20 min … +30 min)
    scheduled --> missed : system at departure +30 min, never started
    in_progress --> completed : driver ends trip / system auto-end
    in_progress --> aborted : driver aborts with riders aboard / ops (SOS, breakdown)
    completed --> [*]
    cancelled --> [*]
    missed --> [*]
    aborted --> [*]
```

"Full" is **not** a state. It is `seats_available = 0`, and the trip simply drops out of matching. It reopens when a booking cancels.

| #   | From → To                   | Triggered by                                                                                                                                                                                                    | Guards                                                                                                                                                                            | Side-effects                                                                                                                                                                                                                                                                                      |
| --- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | ∅ → `scheduled`             | System (nightly job at 17:00 WAT generates trips for D+1 … D+7 from active routes, skipping dates the driver has marked off and public holidays when the route opts out) or Driver (ad-hoc trip ≥ 30 min ahead) | Driver `approved`; vehicle docs not expired on `service_date`; driver has no other trip overlapping in time; departure inside the service area hours (05:00–22:00 default)        | Polyline/distance/duration copied from the route (re-fetched if the route is > 30 days old); **fare snapshot** stored (`fare_config_id`); trip becomes matchable; **standing bookings** for that date are generated (R5); riders with matching commute alerts are notified (reverse match, §5.6). |
| T2  | `scheduled` → `in_progress` | Driver ("Start trip")                                                                                                                                                                                           | `departure_at − 20 min ≤ now ≤ departure_at + 30 min`; location permission granted and a fresh fix ≤ 1 km from the trip origin (warn only)                                        | All `accepted` bookings → `driver_en_route` (B7); all `requested` bookings stay open (the driver can still accept them while driving, but only at a standstill — enforced in the UI by speed < 2 m/s); **location broadcast starts** (§7); `started_at`.                                          |
| T3  | `scheduled` → `cancelled`   | Driver / System (route paused, docs expired) / Ops                                                                                                                                                              | Reason required                                                                                                                                                                   | Every active booking → `cancelled_by_driver` (B6 / B9 rules) with holds released and pushes sent; reliability strike if any `accepted` booking was inside its late window.                                                                                                                        |
| T4  | `scheduled` → `missed`      | System (pg_cron, every minute)                                                                                                                                                                                  | `now > departure_at + 30 min` and the trip was never started                                                                                                                      | Treated as a driver no-show: every active booking → `cancelled_by_driver` with full release + goodwill credit; **driver strike ×2**; ops alert on the 2nd miss in 14 days → auto-pause routes.                                                                                                    |
| T5  | `in_progress` → `completed` | Driver ("End trip"), or System auto-end: the driver is within 300 m of the destination and stationary ≥ 2 min, or `now > est_arrival_at + 90 min`                                                               | Manual end: every booking must be terminal **or** `picked_up` (those are auto-completed, B17). Any `driver_en_route`/`arrived` booking must be resolved first (no-show or cancel) | Outstanding `picked_up` → `completed`; location broadcast stops; `ended_at`; trip summary push to the driver (earnings); location pings are compacted (kept 90 days, §4).                                                                                                                         |
| T6  | `in_progress` → `aborted`   | Driver ("Emergency end" with a reason: breakdown, accident, police stop) / Ops (SOS resolution)                                                                                                                 | —                                                                                                                                                                                 | `picked_up` bookings → `completed` with a **pro-rated fare** (`fraction_travelled` computed from the GPS trail, ops may waive to 0); un-picked bookings → `cancelled_by_driver` (full release, no strike when the reason is breakdown/accident); **incident auto-created**; ops alerted.          |

Each trip transition writes a `trip_events` row and goes through `transition_trip()`, with the same transactional pattern as bookings.

---

## 4. Data model (Postgres 15 + PostGIS 3.4)

Conventions: `uuid` PKs (`gen_random_uuid()`), `created_at timestamptz not null default now()`, `updated_at` maintained by a trigger, money `bigint` kobo with `CHECK (>= 0)` unless signed. Enums are Postgres enum types. All user-facing tables have **RLS on**. ✱ = index.

### 4.1 Identity and organisations

**`profiles`** (1:1 with `auth.users`)

| column                        | type                                                         | notes                                                          |
| ----------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------- |
| id                            | uuid PK FK→auth.users.id                                     |                                                                |
| phone_e164                    | text unique not null                                         | +234…                                                          |
| full_name                     | text not null                                                | from NIN after KYC (name locked)                               |
| display_name                  | text                                                         | first name shown to others                                     |
| gender                        | enum `gender` (female, male, undisclosed)                    | women-only eligibility requires `female` + KYC-verified gender |
| date_of_birth                 | date                                                         | 18+ check                                                      |
| photo_url                     | text                                                         | storage path; face-verified                                    |
| kyc_status                    | enum (unverified, pending, verified, rejected) ✱             |                                                                |
| status                        | enum `account_status` (active, suspended, banned, deleted) ✱ |                                                                |
| rating_avg                    | numeric(3,2)                                                 | as a rider                                                     |
| rating_count                  | int default 0                                                |                                                                |
| no_show_count_30d             | smallint default 0                                           | maintained by a job                                            |
| reliability_score             | numeric(4,3)                                                 |                                                                |
| default_share_trip            | boolean default true                                         | auto-share with the emergency contact                          |
| prefers_women_only            | boolean default false                                        |                                                                |
| home_place_id / work_place_id | uuid FK→saved_places                                         |                                                                |
| locale                        | text default 'en-NG'                                         |                                                                |
| deleted_at                    | timestamptz                                                  | soft delete                                                    |

**`emergency_contacts`**: id, user_id FK→profiles ✱, name, phone_e164, relationship, is_primary bool. Max 3.

**`saved_places`**: id, user_id FK ✱, label (home/work/custom), name, address_text, location `geography(Point,4326)`, stop_id FK→stops null.

**`kyc_verifications`**: id, user_id FK ✱, kind enum (nin, selfie_liveness, drivers_licence, vehicle_licence, insurance, bank_account), provider text, provider_ref text unique, status enum (pending, passed, failed, manual_review), match_score numeric, result jsonb (redacted), reviewed_by FK→profiles null, expires_on date null.

**`organizations`**: id, name, slug unique, kind enum (company, government, estate, campus, other), email_domains text[] (GIN ✱), invite_code text unique, verified bool, org_only_allowed bool, subsidy_bps int default 0 (0–10000), subsidy_cap_per_member_month_kobo bigint, monthly_budget_kobo bigint, status enum (active, paused, closed), home_area `geography(Polygon)` null (an estate/campus perimeter, for display).

**`org_memberships`**: id, org_id FK ✱, user_id FK ✱, role enum (member, admin), status enum (pending, approved, rejected, revoked), verified_via enum (email_domain, invite_code, admin_approval, csv), work_email text, approved_by FK null, approved_at. Unique (org_id, user_id).

**`ops_users`**: user_id PK FK→profiles, roles text[] (support, safety, finance, kyc_reviewer, superadmin), mfa_enrolled bool. A custom JWT claim `app_role` is derived from it.

### 4.2 Drivers and vehicles

**`driver_profiles`**: user_id PK FK→profiles, status enum (pending_review, approved, rejected, suspended) ✱, licence_number_hash text unique, licence_expiry date, approved_by FK, approved_at, code_of_conduct_accepted_at, rating_avg numeric(3,2), rating_count int, completed_trips int, acceptance_rate numeric(4,3), cancel_strikes_30d smallint, payout_hold bool default true (lifted after N clean trips).

**`vehicles`**: id, owner_id FK→driver_profiles ✱, make, model, colour, year smallint, plate_number text unique (normalised, uppercase, no spaces), seat_capacity smallint CHECK 2..8, photos jsonb, vehicle_licence_expiry date, insurance_expiry date, roadworthiness_expiry date null, status enum (pending, approved, rejected, retired), is_default bool.

### 4.3 Geography, routes and trips

**`service_areas`**: id, name, boundary `geography(MultiPolygon,4326)` (GIST ✱), active bool, operating_hours jsonb.

**`stops`** (curated pickup/drop-off points): id, name, landmark_hint, location `geography(Point,4326)` (GIST ✱), area text (e.g. "Kubwa", "Wuse 2"), kind enum (bus_stop, junction, mall, estate_gate, office), safe_after_dark bool, active bool, created_by FK.

**`routes`** (driver template)

| column                           | type                       | notes                                                                      |
| -------------------------------- | -------------------------- | -------------------------------------------------------------------------- |
| id                               | uuid PK                    |                                                                            |
| driver_id                        | uuid FK→driver_profiles ✱  |                                                                            |
| vehicle_id                       | uuid FK→vehicles           |                                                                            |
| name                             | text                       | "Kubwa → CBD"                                                              |
| origin                           | geography(Point,4326)      |                                                                            |
| destination                      | geography(Point,4326)      |                                                                            |
| origin_label / destination_label | text                       |                                                                            |
| polyline                         | geography(LineString,4326) | GIST ✱                                                                     |
| polyline_utm                     | geometry(LineString,32632) | maintained by a trigger: `ST_Transform(polyline::geometry, 32632)`; GIST ✱ |
| distance_m                       | int                        | from Directions                                                            |
| duration_s                       | int                        | traffic-aware at departure time                                            |
| departure_time                   | time                       | local WAT                                                                  |
| days_of_week                     | smallint                   | bitmask Mon=1 … Sun=64                                                     |
| seats_offered                    | smallint CHECK 1..4        | ≤ vehicle capacity − 1                                                     |
| auto_accept                      | bool default false         |                                                                            |
| allow_detours                    | bool default false         | enables tier-B matching (§5)                                               |
| women_only                       | bool default false         | requires the driver to be a KYC-verified female                            |
| org_id                           | uuid FK→organizations null | set when org-only                                                          |
| org_only                         | bool default false         |                                                                            |
| active                           | bool ✱                     |                                                                            |
| polyline_fetched_at              | timestamptz                |                                                                            |

**`trips`**

| column                                                       | type                                                                               | notes                                                                       |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| id                                                           | uuid PK                                                                            |                                                                             |
| route_id                                                     | uuid FK→routes null                                                                | null for ad-hoc                                                             |
| driver_id                                                    | uuid FK→driver_profiles ✱                                                          |                                                                             |
| vehicle_id                                                   | uuid FK→vehicles                                                                   |                                                                             |
| service_date                                                 | date                                                                               | WAT date                                                                    |
| departure_at                                                 | timestamptz                                                                        | ✱ (status, departure_at)                                                    |
| est_arrival_at                                               | timestamptz                                                                        |                                                                             |
| status                                                       | enum `trip_status` (scheduled, in_progress, completed, cancelled, missed, aborted) |                                                                             |
| polyline                                                     | geography(LineString,4326)                                                         | GIST ✱ (partial: `WHERE status IN ('scheduled','in_progress')`)             |
| polyline_utm                                                 | geometry(LineString,32632)                                                         | GIST ✱ (same partial)                                                       |
| distance_m / duration_s                                      | int                                                                                |                                                                             |
| seats_offered                                                | smallint                                                                           | snapshot                                                                    |
| seats_available                                              | smallint CHECK (seats_available BETWEEN 0 AND seats_offered)                       |                                                                             |
| fare_config_id                                               | uuid FK→fare_configs                                                               | snapshot at T1                                                              |
| fare_per_seat_kobo                                           | bigint                                                                             | quote for a full-route rider (display)                                      |
| women_only / org_only / org_id / auto_accept / allow_detours | snapshot of the route                                                              |                                                                             |
| detour_budget_m                                              | int                                                                                | `min(distance_m × max_detour_bps/10000, max_detour_abs_m)`                  |
| detour_used_m                                                | int default 0                                                                      | cumulative from accepted detour bookings                                    |
| started_at / ended_at / cancelled_at                         | timestamptz                                                                        |                                                                             |
| cancel_reason                                                | text                                                                               |                                                                             |
| last_location                                                | geography(Point,4326)                                                              | updated ≤ every 15 s (throttled), for ops and matching of in-progress trips |
| last_location_at                                             | timestamptz                                                                        |                                                                             |
| progress_fraction                                            | double precision                                                                   | 0..1 along the polyline, from the last location                             |
| version                                                      | int default 0                                                                      |                                                                             |

Constraints: unique (route_id, service_date, departure_at); exclusion constraint preventing a driver from having overlapping trips: `EXCLUDE USING gist (driver_id WITH =, tstzrange(departure_at, est_arrival_at + interval '30 min') WITH &&) WHERE (status IN ('scheduled','in_progress'))` (needs `btree_gist`).

**`trip_events`**: id bigserial PK, trip_id FK ✱, from_status, to_status, actor_id, actor_role enum (driver, system, ops), reason, metadata jsonb, location geography(Point), created_at.

**`location_pings`** (**range-partitioned by day** on `recorded_at`)

| column      | type                                                |
| ----------- | --------------------------------------------------- |
| trip_id     | uuid FK→trips                                       |
| driver_id   | uuid                                                |
| recorded_at | timestamptz (device time, corrected by server skew) |
| received_at | timestamptz                                         |
| location    | geography(Point,4326)                               |
| accuracy_m  | real                                                |
| speed_mps   | real                                                |
| heading_deg | smallint                                            |
| battery_pct | smallint                                            |
| is_mocked   | bool (Android mock-location flag)                   |

Indexes: (trip_id, recorded_at) btree; BRIN on recorded_at. Retention: 90 days of raw data (needed for incident investigation), then dropped by partition; trips that have an incident are copied to `incident_evidence` before the drop.

### 4.4 Bookings

**`bookings`**

| column                                                                                       | type                                                        | notes                                                       |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| id                                                                                           | uuid PK                                                     |                                                             |
| trip_id                                                                                      | uuid FK→trips ✱ (trip_id, status)                           |                                                             |
| rider_id                                                                                     | uuid FK→profiles ✱ (rider_id, status)                       |                                                             |
| standing_booking_id                                                                          | uuid FK→standing_bookings null                              |                                                             |
| status                                                                                       | enum `booking_status`                                       | the 11 states in §2                                         |
| seats                                                                                        | smallint CHECK 1..2                                         |                                                             |
| pickup_stop_id / dropoff_stop_id                                                             | uuid FK→stops null                                          |                                                             |
| pickup_point                                                                                 | geography(Point,4326)                                       | snapped point on/near the route                             |
| dropoff_point                                                                                | geography(Point,4326)                                       |                                                             |
| rider_origin / rider_destination                                                             | geography(Point,4326)                                       | what the rider searched (for walk legs)                     |
| pickup_fraction / dropoff_fraction                                                           | double precision CHECK (pickup_fraction < dropoff_fraction) | along `polyline_utm`                                        |
| walk_to_pickup_m / walk_from_dropoff_m                                                       | int                                                         |                                                             |
| detour_m                                                                                     | int default 0                                               |                                                             |
| est_pickup_at / est_dropoff_at                                                               | timestamptz                                                 |                                                             |
| fare_config_id                                                                               | uuid FK→fare_configs                                        |                                                             |
| fare_total_kobo                                                                              | bigint                                                      | what the rider pays                                         |
| driver_share_kobo                                                                            | bigint                                                      |                                                             |
| platform_fee_kobo                                                                            | bigint                                                      |                                                             |
| org_subsidy_kobo                                                                             | bigint default 0                                            | portion paid by the org                                     |
| captured_kobo                                                                                | bigint default 0                                            |                                                             |
| refunded_kobo                                                                                | bigint default 0                                            |                                                             |
| hold_id                                                                                      | uuid FK→wallet_holds                                        |                                                             |
| pin_hash                                                                                     | text                                                        | HMAC-SHA256(pin, server secret + booking id)                |
| pin_ciphertext                                                                               | bytea                                                       | pgsodium-encrypted; decrypted only for the rider via an RPC |
| pin_attempts                                                                                 | smallint default 0                                          |                                                             |
| expires_at                                                                                   | timestamptz                                                 | for `requested` ✱ partial `WHERE status='requested'`        |
| requested_at, accepted_at, en_route_at, arrived_at, picked_up_at, completed_at, cancelled_at | timestamptz                                                 |                                                             |
| cancel_reason                                                                                | text                                                        |                                                             |
| flags                                                                                        | text[]                                                      | geo_unverified, early_dropoff, auto_completed, pin_override |
| version                                                                                      | int default 0                                               |                                                             |

Constraints / indexes:

- `UNIQUE (trip_id, rider_id) WHERE status IN ('requested','accepted','driver_en_route','arrived','picked_up')`.
- ✱ `(status, expires_at)` for the expiry sweeper; ✱ `(trip_id, pickup_fraction)` for the manifest order.

**`booking_events`**: id bigserial, booking_id FK ✱, from_status, to_status, event_type enum (transition, pin_attempt, refund, flag, note), actor_id, actor_role enum (rider, driver, system, ops), reason, location geography(Point), metadata jsonb, idempotency_key text unique, created_at. Append-only (`REVOKE UPDATE, DELETE`).

**`booking_transitions`** (allow-list, seed data): from_status, to_status, actor_role, PK (from_status, to_status, actor_role).

**`standing_bookings`**: id, rider_id FK ✱, route_id FK ✱, pickup_stop_id, dropoff_stop_id, pickup_point, dropoff_point, pickup_fraction, dropoff_fraction, days_of_week smallint, starts_on date, ends_on date, status enum (pending_driver, active, paused, ended), approved_at.

**`commute_alerts`** (rider wants to be told when a matching trip appears): id, rider_id FK, origin geography(Point) GIST ✱, destination geography(Point) GIST ✱, time_of_day time, days_of_week smallint, active bool.

### 4.5 Money

**`wallets`**: id, owner_type enum (user, org, platform), owner_id uuid, currency char(3) default 'NGN', available_kobo bigint CHECK ≥ 0, held_kobo bigint CHECK ≥ 0, promo_kobo bigint CHECK ≥ 0 (non-withdrawable), pending_kobo bigint (driver earnings T+1), payable_kobo bigint, version int. Unique (owner_type, owner_id, currency).

**`wallet_holds`**: id, wallet_id FK ✱, booking_id FK unique, amount_kobo, captured_kobo, released_kobo, status enum (active, captured, released, partially_captured) ✱, created_at, settled_at.

**`ledger_transactions`**: id uuid PK, kind enum (topup, hold, release, capture, earnings_clear, payout, refund, promo_credit, subsidy, adjustment, psp_fee), booking_id FK null ✱, payment_id FK null, idempotency_key text unique, created_by, memo, created_at.

**`ledger_entries`**: id bigserial, txn_id FK ✱, account text ✱ (e.g. `user:{uuid}:available`), wallet_id FK, amount_kobo bigint (signed; + credit / − debit), created_at. A deferred constraint trigger enforces `SUM(amount_kobo) = 0` per txn.

**`payments`**: id, user_id/org_id, provider ('paystack'), direction enum (inbound, outbound), provider_reference text unique, amount_kobo, fee_kobo, status enum (initiated, success, failed, reversed), channel (card, bank_transfer, ussd, dedicated_nuban), raw_webhook jsonb, verified_at.

**`payout_accounts`**: id, user_id FK unique, bank_code, account_number_last4, account_name, paystack_recipient_code, name_match_score, verified_at.

**`payouts`**: id, driver_id FK ✱, amount_kobo, status enum (queued, held_for_review, processing, paid, failed), payment_id FK, review_reason, approved_by.

**`fare_configs`** (versioned; §6.3): id, version int unique, effective_from timestamptz ✱, city text default 'abuja', all numeric parameters as typed columns, created_by, change_note. **Rows are immutable**; a change inserts a new version.

**`app_settings`** (non-money tunables: matching, timers, realtime cadence): key text PK, value jsonb, schema_version, updated_by, updated_at; history in `app_settings_history`.

### 4.6 Trust, safety and communication

**`ratings`**: id, booking_id FK, rater_id FK, ratee_id FK ✱, ratee_role enum (driver, rider), stars smallint CHECK 1..5, tags text[], comment text, created_at. Unique (booking_id, rater_id). Ratings are revealed to the ratee only after both have rated or 72 h pass (reduces retaliation).

**`incidents`**: id, reporter_id FK, subject_user_id FK null ✱, booking_id FK null, trip_id FK null, category enum (safety_physical, sexual_harassment, harassment, dangerous_driving, vehicle_mismatch, payment, lost_item, other), severity enum (s1, s2, s3, s4) ✱, status enum (open, triaged, investigating, resolved, closed) ✱, assigned_to FK→ops_users, outcome text, attachments jsonb, created_at.

**`sos_events`**: id, user_id FK, trip_id FK, booking_id FK, location geography(Point), triggered_at, acknowledged_by, acknowledged_at, resolved_at, resolution text. ✱ partial `WHERE resolved_at IS NULL`.

**`blocks`**: blocker_id FK, blocked_id FK, created_at, PK (blocker_id, blocked_id).

**`messages`** (masked in-app chat per booking): id, booking_id FK ✱, sender_id FK, body text (max 500, phone-number regex redaction), kind enum (text, quick_reply, system), created_at. Readable by the two parties and ops; closed 72 h after a terminal state.

**`share_links`**: token text PK (128-bit random), booking_id FK, created_by, expires_at, revoked_at. Serves the public `/t/{token}` page.

**`push_tokens`**: id, user_id FK ✱, expo_token text unique, platform, device_id, app_version, last_seen_at.

**`notification_outbox`**: id bigserial, user_id, channel enum (push, sms, realtime, email), template text, payload jsonb, dedupe_key text unique, status enum (pending, sent, failed, skipped), attempts, next_attempt_at ✱ partial pending, created_at.

**`audit_log`**: id bigserial, actor_id, actor_role, action, entity_type, entity_id, before jsonb, after jsonb, ip inet, created_at. Covers all ops/org-admin actions and config changes.

### 4.7 Key index summary

| Table                               | Index                                            | Purpose                         |
| ----------------------------------- | ------------------------------------------------ | ------------------------------- |
| trips                               | GIST(polyline) partial on active                 | `ST_DWithin` corridor search    |
| trips                               | GIST(polyline_utm) partial on active             | along-line maths                |
| trips                               | btree(status, departure_at)                      | time-window prefilter           |
| trips                               | EXCLUDE gist(driver_id, tstzrange)               | no overlapping trips per driver |
| bookings                            | partial unique (trip_id, rider_id) active        | no double booking               |
| bookings                            | (status, expires_at)                             | expiry sweeper                  |
| stops, saved_places, commute_alerts | GIST(location)                                   | nearest stop / reverse match    |
| location_pings                      | (trip_id, recorded_at) + BRIN(recorded_at)       | trail replay, retention         |
| ledger_entries                      | (account, created_at)                            | statements                      |
| notification_outbox                 | partial (next_attempt_at) WHERE status='pending' | worker poll                     |

### 4.8 RLS sketch

- `profiles`: the owner reads/writes their own row (excluding `kyc_status`, `status`, rating columns). Others can read only the public projection view `public_profiles` (display_name, photo, ratings, verified badges), and only when they share an active booking or the profile appears in a search result.
- `bookings`: readable by the rider, by the trip's driver, and by ops. Write only via RPC.
- `trips`: `scheduled` trips are readable by authenticated users through the `search_trips` RPC only (no raw table scan). The full plate and manifest are visible only to the driver and riders with accepted bookings.
- `messages`: the booking parties and ops.
- `wallets`/`ledger_*`: the owner reads their own; writes only through server functions.
- Org admins read aggregated views (`org_reports_*`) for their org and member lists. They have **no** access to locations or chats.

---

## 5. Matching algorithm

### 5.1 Inputs and parameters (from `app_settings`, §6.3)

```
input  SearchRequest {
  rider_id, origin: Point, destination: Point,
  desired_pickup_at: timestamptz,      // or desired_arrive_by (converted to pickup via the route ETA)
  seats: 1..2
}
params {
  walk_buffer_m        = 600     // max straight-line walk to/from the route
  walk_network_factor  = 1.3     // straight-line → walking-path estimate
  time_window_min      = 15      // |est_pickup − desired| ≤ this
  max_detour_bps       = 1000    // 10% of the trip distance
  max_detour_abs_m     = 3000    // 3 km
  min_shared_m         = 1500    // ignore matches where the rider rides < 1.5 km
  max_trip_duration_min= 120     // bounds the departure_at prefilter
  in_progress_margin   = 0.02    // the driver must be ≥ 2% of the route before the pickup
  max_results          = 20
  detour_candidates_k  = 8       // max tier-B candidates sent to the Directions API
  rating_prior_mean    = 4.6
  rating_prior_weight  = 10
  score_bucket_s       = 300     // a 5-min bucket so the rating acts as a true tiebreak
}
```

**Interpretation of "≤ 10% or 3 km":** the detour must satisfy **both** limits, so the effective budget is `min(10% × trip distance, 3 km)`. This is the conservative choice; it is open question Q3.

### 5.2 Pseudocode

```text
function match(req, params):
    assert inside_service_area(req.origin) and inside_service_area(req.destination)
    rider = load_rider(req.rider_id)                    // orgs, gender, blocks, suspensions
    O_utm = transform(req.origin, 32632); D_utm = transform(req.destination, 32632)

    // ---------- Stage 1: cheap SQL prefilter (index-backed) ----------
    candidates = SQL:
      SELECT t.* FROM trips t
      WHERE t.status IN ('scheduled','in_progress')
        AND t.departure_at BETWEEN req.desired_pickup_at - (time_window + max_trip_duration)
                               AND req.desired_pickup_at + time_window
        AND t.seats_available >= req.seats
        AND t.driver_id <> rider.id
        AND ST_DWithin(t.polyline, req.origin,      corridor_m)      -- GIST
        AND ST_DWithin(t.polyline, req.destination, corridor_m)
      -- corridor_m = walk_buffer_m        if no trip allows detours
      --            = walk_buffer_m + max_detour_abs_m/2  for allow_detours trips (tier-B pool)

    results = []
    for t in candidates:

        // ---------- Stage 2: eligibility ----------
        if blocked_either_way(rider, t.driver_id): continue
        if t.org_only and t.org_id not in rider.approved_org_ids: continue
        if t.women_only and not (rider.gender == 'female' and rider.kyc_verified): continue
        if rider_has_overlapping_active_booking(rider, t): continue

        // ---------- Stage 3: projection + direction ----------
        f_o = ST_LineLocatePoint(t.polyline_utm, O_utm)            // 0..1
        f_d = ST_LineLocatePoint(t.polyline_utm, D_utm)
        if f_o >= f_d: continue                                    // wrong direction
        shared_m = (f_d - f_o) * t.distance_m
        if shared_m < params.min_shared_m: continue
        if t.status == 'in_progress' and f_o < t.progress_fraction + params.in_progress_margin:
            continue                                               // driver already passed

        P = ST_LineInterpolatePoint(t.polyline_utm, f_o)           // the on-route point
        Q = ST_LineInterpolatePoint(t.polyline_utm, f_d)
        // snap to a curated stop if one is within 150 m of P (Q) along the route
        // and on the same side of the carriageway (stop.bearing ≈ route bearing at f, ±45°)
        P, f_o = snap_to_stop(t, P, f_o); Q, f_d = snap_to_stop(t, Q, f_d)

        walk_o = ST_Distance(O_utm, P) * walk_network_factor
        walk_d = ST_Distance(D_utm, Q) * walk_network_factor

        // ---------- Stage 4: tier A (on-route meeting point) ----------
        if walk_o <= walk_buffer_m and walk_d <= walk_buffer_m:
            tier = 'A'; detour_m = 0
        // ---------- tier B (driver detours to the rider), only if the trip allows it ----------
        elif t.allow_detours:
            tier = 'B'; mark for detour evaluation (Stage 5)
        else:
            continue

        // ---------- Stage 4b: time window ----------
        est_pickup_at = t.departure_at + eta_along(t, f_o)    // see 5.4
        if t.status == 'in_progress':
            est_pickup_at = now() + eta_from_progress(t, f_o)
        if abs(est_pickup_at - req.desired_pickup_at) > time_window: continue

        results.append({t, tier, f_o, f_d, P, Q, walk_o, walk_d, detour_m, est_pickup_at, shared_m})

    // ---------- Stage 5: detour evaluation (bounded external calls) ----------
    tierB = top params.detour_candidates_k of results where tier == 'B',
            ordered by (straight-line off-route distance of O and D)
    for r in tierB:
        stops = accepted_stops(r.t) ∪ {pickup: req.origin_snapped, dropoff: req.destination_snapped}
        ordered = sort stops by fraction (pickups before their own drop-offs)  // cheapest insertion
        new_route = directions(t.origin → ordered stops → t.destination, departure = t.departure_at)
        r.detour_m = new_route.distance_m - current_route_distance_m(r.t)   // marginal cost
        if r.detour_m > r.t.detour_budget_m - r.t.detour_used_m: drop r
        if any existing accepted rider's est_pickup shifts > 5 min: drop r
        recompute est_pickup_at from new_route; re-check the time window
    remove tier-B results that were not evaluated (logged as 'detour_not_evaluated')

    // ---------- Stage 6: rank ----------
    for r in results:
        r.same_org     = (r.t.driver_id's approved orgs ∩ rider.approved_org_ids) ≠ ∅
        r.bayes_rating = (prior_weight*prior_mean + driver.rating_sum) / (prior_weight + driver.rating_count)
        r.cost_s       = (r.walk_o + r.walk_d) / 1.3      // walking seconds @1.3 m/s
                       + abs(r.est_pickup_at - req.desired_pickup_at).seconds
                       + 2 * detour_seconds(r)            // the driver's time is weighted higher
        r.bucket       = floor(r.cost_s / score_bucket_s)
        r.fare         = quote_fare(r.t, req.seats, fare_config(r.t.fare_config_id))   // §6

    sort results by:
        same_org DESC,            // same-org priority
        bucket ASC,               // match quality (5-min buckets)
        bayes_rating DESC,        // rating tiebreak
        driver.reliability DESC,
        est_pickup_at ASC,
        t.id                      // deterministic
    return first params.max_results
```

### 5.3 The core spatial query (Stages 1–4, tier A) in SQL

```sql
-- $1 origin geography, $2 destination geography, $3 desired_pickup_at, $4 seats, $5 rider_id
WITH o AS (SELECT $1::geography g, ST_Transform($1::geometry, 32632) u),
     d AS (SELECT $2::geography g, ST_Transform($2::geometry, 32632) u),
c AS (
  SELECT t.*,
         ST_LineLocatePoint(t.polyline_utm, o.u) AS f_o,
         ST_LineLocatePoint(t.polyline_utm, d.u) AS f_d
  FROM trips t, o, d
  WHERE t.status IN ('scheduled','in_progress')
    AND t.departure_at BETWEEN $3 - interval '135 minutes' AND $3 + interval '15 minutes'
    AND t.seats_available >= $4
    AND t.driver_id <> $5
    AND ST_DWithin(t.polyline, o.g, 600)
    AND ST_DWithin(t.polyline, d.g, 600)
)
SELECT c.id, c.f_o, c.f_d,
       ST_Distance(o.u, ST_LineInterpolatePoint(c.polyline_utm, c.f_o)) AS walk_o_m,
       ST_Distance(d.u, ST_LineInterpolatePoint(c.polyline_utm, c.f_d)) AS walk_d_m,
       c.departure_at + make_interval(secs => c.duration_s * c.f_o) AS est_pickup_at
FROM c, o, d
WHERE c.f_o < c.f_d
  AND (c.f_d - c.f_o) * c.distance_m >= 1500
  AND abs(extract(epoch FROM (c.departure_at + make_interval(secs => c.duration_s * c.f_o)) - $3)) <= 900;
```

The literals (600, 135, 15, 1500, 900) are bound from `app_settings` by the `search_trips` RPC. They are shown inline here for readability.

### 5.4 Notes and edge cases

- **Loops and self-intersecting polylines** (e.g. a route that goes around Area 1 roundabouts twice): `ST_LineLocatePoint` returns the _first_ closest location, so a pickup near a crossing could project to the wrong pass. Mitigation: if the polyline self-intersects (`NOT ST_IsSimple`), split it into simple segments at the intersections and locate within each, keeping the solution that satisfies `f_o < f_d` with the minimal walk.
- **Wrong side of a dual carriageway** (e.g. Kubwa Expressway, Airport Road, Nnamdi Azikiwe Expressway): the on-route point can be 30 m away across a 6-lane road with no pedestrian crossing. This is why tier A snaps to **curated stops** with a bearing check, and why walk distance uses a network factor. Phase 2: real walking directions for the top 5 results.
- **ETA along the route**: v1 uses linear interpolation `duration_s × f`. Phase 2: store per-leg cumulative durations from the Directions response (`cum_duration_s int[]` aligned with the polyline vertices) for better accuracy on routes with a slow segment (e.g. Berger junction).
- **Race on the last seat**: the search does not reserve seats. B1 re-checks and B2 decrements atomically; the loser gets "Seat just taken" plus the remaining results.
- **Fairness**: drivers who received no request in 7 days get a small boost inside the same bucket (phase 2) to prevent a rich-get-richer effect.
- **Performance target**: p95 < 300 ms for tier A at 5,000 active trips/day (the GIST corridor filter cuts candidates to dozens). Tier B adds ≤ 1 batched Directions call per candidate, capped at K = 8; responses are cached 10 min by (trip_id, stop-set hash).

### 5.5 What the rider sees vs. what is stored

The search returns an opaque `match_token` (signed JWT, 5-min TTL) that encodes trip_id, f_o, f_d, P, Q, detour_m, est times, fare quote and the fare config version. B1 requires the token, so the server never trusts client-sent fractions or fares.

### 5.6 Reverse match (trip published → riders notified)

When a trip is scheduled (T1), run the same corridor test against active `commute_alerts` (GIST on the alert origin/destination vs the trip polyline, same time window) and push "A driver is now going Kubwa → CBD at 7:10". Rate limit: 1 alert push per rider per day.

---

## 6. Fare formula

### 6.1 Principles

- **Cost-sharing, not profit**: the driver recovers part of the fuel cost. Riders split the trip's fuel cost with the driver, who counts as one share; that is why the divisor is **seats offered + 1**. Even with every seat filled, the driver receives **less than the full fuel cost** of the trip. This is the core regulatory argument (§9.4).
- The price per seat is fixed for a given trip and config. It does **not** depend on demand (no surge).
- Pure and deterministic: the same inputs and config always give the same output. It is implemented once in `packages/core` (TypeScript) and mirrored in SQL for server-side verification, with shared test vectors.
- Integer kobo. Every division states its rounding direction.

### 6.2 Function

```ts
// packages/core/fare.ts — design spec; reference implementation will follow in the build phase.

export interface FareConfig {
  id: string;
  version: number;
  fuelCostPerKmKobo: number; // e.g. 10_000 (= ₦100/km). ops-maintained
  platformFeeFlatKobo: number; // e.g. 5_000 (₦50) per seat
  platformFeeBps: number; // e.g. 500 (= 5%) of the cost share
  minFareKobo: number; // e.g. 30_000 (₦300) rider total, per seat
  maxFareKobo: number; // e.g. 300_000 (₦3,000) rider total, per seat
  roundingKobo: number; // e.g. 1_000 (round the rider total UP to ₦10)
  maxSeatsDivisor: number; // e.g. 4 (seats offered beyond this don't lower the price further)
}

export interface FareInput {
  routeDistanceM: number; // trip.distance_m (full driver route)
  seatsOffered: number; // trip.seats_offered (1..4)
  seatsBooked: number; // seats in this booking (1..2)
  orgSubsidyBps?: number; // 0..10000, portion paid by the org
}

export interface FareQuote {
  costSharePerSeatKobo: number; // goes to the driver (before caps)
  driverSharePerSeatKobo: number;
  platformFeePerSeatKobo: number;
  totalPerSeatKobo: number;
  totalKobo: number; // × seatsBooked
  orgPaysKobo: number;
  riderPaysKobo: number;
  fareConfigId: string;
}

const ceilDiv = (a: number, b: number) => Math.floor((a + b - 1) / b); // a,b ≥ 0 integers

export function quoteFare(i: FareInput, c: FareConfig): FareQuote {
  // 1. raw cost share per seat (kobo) — round up to whole kobo
  const divisor = Math.min(i.seatsOffered, c.maxSeatsDivisor) + 1;
  const costShare = ceilDiv(i.routeDistanceM * c.fuelCostPerKmKobo, 1000 * divisor);

  // 2. platform fee per seat
  const pctFee = ceilDiv(costShare * c.platformFeeBps, 10_000);
  let platformFee = c.platformFeeFlatKobo + pctFee;

  // 3. rider total before caps, rounded up to the rounding unit
  let total = ceilDiv(costShare + platformFee, c.roundingKobo) * c.roundingKobo;
  let driverShare = total - platformFee; // rounding remainder goes to the driver (≤ ₦9.99)

  // 4. caps
  if (total < c.minFareKobo) {
    // floor uplift goes to the platform, NOT to the driver: the driver must never
    // receive more than their fuel-cost share (keeps carpooling non-commercial)
    total = c.minFareKobo;
    driverShare = Math.min(driverShare, costShare);
    platformFee = total - driverShare;
  } else if (total > c.maxFareKobo) {
    total = c.maxFareKobo;
    platformFee = Math.min(platformFee, total); // the fee is preserved; the driver share absorbs the cut
    driverShare = total - platformFee;
  }

  const totalKobo = total * i.seatsBooked;
  const orgPays = Math.floor((totalKobo * (i.orgSubsidyBps ?? 0)) / 10_000);
  return {
    costSharePerSeatKobo: costShare,
    driverSharePerSeatKobo: driverShare,
    platformFeePerSeatKobo: platformFee,
    totalPerSeatKobo: total,
    totalKobo,
    orgPaysKobo: orgPays,
    riderPaysKobo: totalKobo - orgPays,
    fareConfigId: c.id,
  };
}
```

**Invariants** (property tests in the build phase):

1. `totalPerSeat = driverSharePerSeat + platformFeePerSeat`.
2. `driverSharePerSeat ≤ costSharePerSeat + roundingKobo − 1`. The driver never earns more than their fuel share (plus < ₦10 of rounding).
3. `minFare ≤ totalPerSeat ≤ maxFare`.
4. Monotonic: fare is non-decreasing in distance and non-increasing in seats offered (until `maxSeatsDivisor`).
5. `seatsOffered × driverSharePerSeat < routeDistanceKm × fuelCostPerKm` (the driver's maximum take is below the trip's fuel cost) whenever the max cap isn't binding.
6. Every value is a non-negative integer.

### 6.3 Config tables (ops can change these without a release)

**`fare_configs`** (versioned, immutable rows; the newest row with `effective_from ≤ now()` wins; trips snapshot the id at T1; quotes use the trip's snapshot so a mid-day change never re-prices existing trips)

| column                           | type               | illustrative default | note                                                      |
| -------------------------------- | ------------------ | -------------------- | --------------------------------------------------------- |
| fuel_price_kobo_per_litre        | bigint             | 100_000 (₦1,000/L)   | ops updates it on pump price changes (deregulated market) |
| vehicle_km_per_litre             | numeric(4,1)       | 10.0                 | Abuja mixed traffic                                       |
| fuel_cost_per_km_kobo            | bigint (generated) | 10_000               | `fuel_price / km_per_litre`, rounded up                   |
| platform_fee_flat_kobo           | bigint             | 5_000                | ₦50                                                       |
| platform_fee_bps                 | int                | 500                  | 5%                                                        |
| min_fare_kobo                    | bigint             | 30_000               | ₦300                                                      |
| max_fare_kobo                    | bigint             | 300_000              | ₦3,000                                                    |
| rounding_kobo                    | bigint             | 1_000                | ₦10                                                       |
| max_seats_divisor                | smallint           | 4                    |                                                           |
| late_cancel_fee_bps              | int                | 2500                 |                                                           |
| late_cancel_fee_min_kobo         | bigint             | 10_000               | ₦100                                                      |
| no_show_fee_bps                  | int                | 5000                 |                                                           |
| driver_cancel_credit_kobo        | bigint             | 20_000               | ₦200 promo to the rider                                   |
| payout_delay_hours               | int                | 24                   |                                                           |
| min_topup_kobo / min_payout_kobo | bigint             | 50_000 / 100_000     |                                                           |

The pump price and km/L values are **placeholders**. Ops must set the real pump price at launch.

**`app_settings`** keys (jsonb, validated by a JSON Schema in the Edge Function):

```
matching.walk_buffer_m = 600           matching.time_window_min = 15
matching.max_detour_bps = 1000         matching.max_detour_abs_m = 3000
matching.min_shared_m = 1500           matching.max_results = 20
matching.detour_candidates_k = 8       matching.rating_prior = {mean: 4.6, weight: 10}
booking.request_ttl_min = 15           booking.request_cutoff_min = 10
booking.late_cancel_window_min = 30    booking.wait_grace_s = 180
booking.arrive_geofence_m = 150        booking.dropoff_geofence_m = 300
booking.pin_max_attempts = 5
trip.start_window = {before_min: 20, after_min: 30}
trip.auto_end_after_min = 90           trip.generate_days_ahead = 7
realtime.location = {moving_s: 5, slow_s: 15, stationary_s: 30, low_batt_pct: 20, ...}
safety.route_deviation_m = 1000        safety.stationary_alert_min = 8
```

### 6.4 Worked example (illustrative config)

Kubwa (Phase 4 junction) → Central Business District, `distance_m = 24_800`, `seats_offered = 3`:

- costShare = ceil(24_800 × 10_000 / (1000 × 4)) = ceil(62_000) = **62,000 kobo (₦620)**
- pctFee = ceil(62_000 × 500 / 10_000) = 3,100 → platformFee = 5,000 + 3,100 = **8,100**
- total = ceil(70,100 / 1,000) × 1,000 = **71,000 kobo (₦710)** → driverShare = 62,900 (₦629)
- If all 3 seats fill: the driver receives ₦1,887. The trip's fuel cost is 24.8 km × ₦100 = ₦2,480, so the driver still pays ₦593 of their own fuel. ✔ This is cost-sharing.
- With a 50% org subsidy: the org pays ₦355 and the rider pays ₦355.

Short trip: 3 km, 3 seats → costShare 7,500, fee 5,375, total rounds to 13,000 < min 30,000 → total ₦300, driverShare ₦75, platformFee ₦225.

---

## 7. Realtime design

### 7.1 Principles

1. **The database is the source of truth.** Realtime is a UX accelerator. Every client re-fetches authoritative state on (re)connect, on app foreground, and whenever it receives a message with `version` > its local version.
2. **Push is the guaranteed channel** for state changes (sockets die on Nigerian mobile networks and when apps are backgrounded). SMS is the last resort for the 3 critical events: _accepted_, _arrived_, _cancelled by driver within 60 min of pickup_.
3. **Small payloads**: positions are sent as compact arrays, no polylines in realtime.
4. **Private channels only** (Supabase Realtime Authorization with RLS policies on `realtime.messages`).

### 7.2 Channels

| Channel                          | Type                                              | Publishers                                                                                               | Subscribers (authorised by)                                                                | Messages                                                                    |
| -------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `trip:{trip_id}:loc`             | Broadcast (ephemeral)                             | Trip's driver (the RLS insert policy checks `trips.driver_id = auth.uid()` and `status = 'in_progress'`) | The driver + riders with a booking in `driver_en_route`/`arrived`/`picked_up` on this trip | `loc`                                                                       |
| `trip:{trip_id}:state`           | Broadcast from the DB (trigger → `realtime.send`) | Server only                                                                                              | Driver + riders with an active booking                                                     | `trip_status`, `manifest_changed`                                           |
| `user:{user_id}`                 | Broadcast from the DB                             | Server only                                                                                              | That user only                                                                             | `booking_status`, `new_request`, `wallet_balance`, `chat_unread`, `sos_ack` |
| `booking:{booking_id}:chat`      | Broadcast + persisted via the `messages` insert   | Booking parties (insert through RPC)                                                                     | Booking parties                                                                            | `chat_message`, `typing`                                                    |
| `booking:{booking_id}:rider_loc` | Broadcast                                         | Rider (only while `arrived`, or `driver_en_route` with "I'm at the stop")                                | The trip's driver                                                                          | `rider_loc`                                                                 |
| `ops:alerts`                     | Broadcast from the DB                             | Server                                                                                                   | Ops (`app_role = ops`, safety role)                                                        | `sos`, `deviation`, `gps_lost`, `long_stop`                                 |
| `ops:live_trips`                 | Broadcast (server-side, 15 s aggregated snapshot) | Server                                                                                                   | Ops                                                                                        | `[trip_id, lat, lng, status, riders_aboard]`                                |

The public share page `/t/{token}` does **not** use sockets. It polls an Edge Function every 10 s, which returns the latest throttled `trips.last_location`. This keeps anonymous users off the realtime cluster.

### 7.3 Payloads (TypeScript contracts, live in `packages/core/realtime.ts`)

```ts
// driver → trip:{id}:loc   (~70 bytes JSON; sent at the cadence in 7.4)
type LocMsg = {
  t: 'loc';
  v: 1;
  ts: number; // device epoch ms
  p: [number, number]; // [lat, lng] rounded to 5 dp (~1.1 m)
  h?: number; // heading 0..359
  s?: number; // speed m/s, 1 dp
  a?: number; // accuracy m
  seq: number; // monotonic per trip; clients drop out-of-order
};

// server → user:{id}
type BookingStatusMsg = {
  t: 'booking_status';
  v: 1;
  booking_id: string;
  trip_id: string;
  status: BookingStatus;
  version: number;
  at: string; // ISO time
  eta_pickup_s?: number;
  actor_role: 'rider' | 'driver' | 'system' | 'ops';
};

type NewRequestMsg = {
  t: 'new_request';
  v: 1;
  booking_id: string;
  trip_id: string;
  expires_at: string;
};
type WalletMsg = {
  t: 'wallet_balance';
  v: 1;
  available_kobo: number;
  held_kobo: number;
  version: number;
};

// server → trip:{id}:state
type TripStateMsg = {
  t: 'trip_status';
  v: 1;
  trip_id: string;
  status: TripStatus;
  version: number;
};
type ManifestMsg = { t: 'manifest_changed'; v: 1; trip_id: string; version: number }; // client refetches

// rider → booking:{id}:rider_loc
type RiderLocMsg = { t: 'rider_loc'; v: 1; ts: number; p: [number, number]; a?: number };

// server → ops:alerts
type OpsAlertMsg = {
  t: 'sos' | 'deviation' | 'gps_lost' | 'long_stop';
  v: 1;
  trip_id: string;
  booking_id?: string;
  user_id?: string;
  p?: [number, number];
  at: string;
  severity: 1 | 2 | 3;
};
```

### 7.4 Driver location cadence (battery-aware)

Location tracking is **only** active while a trip is `in_progress`. It uses `expo-location` + `expo-task-manager` background updates, with an Android **foreground service** notification ("Orbyt — sharing your location with 2 riders") and iOS `allowsBackgroundLocationUpdates` + `showsBackgroundLocationIndicator`.

| Condition                                                         | Broadcast interval                         | GPS accuracy setting | Notes                                           |
| ----------------------------------------------------------------- | ------------------------------------------ | -------------------- | ----------------------------------------------- |
| Moving (speed ≥ 2 m/s)                                            | **5 s** (and `distanceInterval` 10 m)      | `High`               | The default from the brief                      |
| Crawling (0.5–2 m/s, Abuja go-slow)                               | 10 s                                       | `Balanced`           |                                                 |
| Stationary (< 0.5 m/s for ≥ 30 s)                                 | 30 s                                       | `Balanced`           | Immediately back to 5 s on movement             |
| Approaching a pickup/drop-off (≤ 500 m)                           | **3 s**                                    | `Highest`            | Precision for "arrived" and the rider's walk    |
| Battery ≤ 20% and not charging                                    | moving 10 s / stationary 60 s              | `Balanced`           | A banner suggests plugging in                   |
| Battery ≤ 10%                                                     | moving 20 s / stationary 120 s             | `Low`                | Riders see "Driver's phone low on battery"      |
| Heading change > 30° while moving                                 | Immediate extra send                       | —                    | Keeps the marker on the right road at junctions |
| No rider has a booking in `driver_en_route`/`arrived`/`picked_up` | Stop broadcasting; persist only every 60 s | `Low`                | e.g. an empty trip                              |

**Rider-side smoothing**: the client animates between fixes (linear interpolation along the polyline, snapped to the route when within 30 m) so a 5–10 s cadence looks continuous. A marker turns grey with "Last updated 40 s ago" when there has been no message for > 20 s.

**Persistence**: the driver app appends every fix to a local SQLite queue and uploads a **batch every 30 s** (or on reconnect) to the `POST /trips/{id}/pings` Edge Function. The function validates (monotonic time, speed < 50 m/s, `is_mocked` flag recorded), inserts into `location_pings`, and updates `trips.last_location` and `progress_fraction` (at most every 15 s). The server, not the client, evaluates the safety rules (deviation, long stop, geofence for `arrived`) from persisted data.

**Bandwidth**: 5 s × 70 B ≈ 50 KB/hour of upstream broadcast plus ~40 KB/hour of batch uploads. A 60-minute commute costs well under 0.2 MB. This matters to users on prepaid data.

### 7.5 Delivery guarantees

| Event                         | Realtime | Push                     | SMS                                             |
| ----------------------------- | -------- | ------------------------ | ----------------------------------------------- |
| New request (to driver)       | ✔        | ✔                        | —                                               |
| Accepted / declined / expired | ✔        | ✔                        | accepted only, if the push receipt fails        |
| Driver en route               | ✔        | ✔                        | —                                               |
| Arrived                       | ✔        | ✔ (high priority, sound) | ✔ if the rider's socket heartbeat is > 60 s old |
| Picked up / completed         | ✔        | ✔                        | —                                               |
| Cancelled by driver           | ✔        | ✔                        | ✔ if within 60 min of pickup                    |
| SOS                           | ✔ ops    | ✔ ops on-call            | ✔ emergency contacts                            |

Outbox worker: Edge Function on pg_cron (every 5 s) with `SELECT … FOR UPDATE SKIP LOCKED`, retries with exponential backoff, dedupe by `dedupe_key`. Expo push receipts are checked after 15 min; `DeviceNotRegistered` tokens are pruned.

---

## 8. Screen map (Expo Router)

Monorepo: `apps/mobile` (riders + drivers), `apps/console` (Expo Router **web** for org admins + ops; shares `packages/core` and `packages/ui`), `supabase/` (migrations, functions, seed).

### 8.1 `apps/mobile/app/`

Route groups `( )` don't appear in URLs. Deep-link scheme: `orbyt://`, universal links `https://orbyt.ng/...` (domain TBC).

| File                                                   | URL path                                    | Screen                                                                                                      | Notes                        |
| ------------------------------------------------------ | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `_layout.tsx`                                          | —                                           | Root: providers (Query, Supabase, Theme, Realtime), auth gate, update check                                 |                              |
| `+not-found.tsx`                                       | —                                           | Not found                                                                                                   |                              |
| **Auth**                                               |                                             |                                                                                                             |                              |
| `(auth)/_layout.tsx`                                   | —                                           | Stack, redirects signed-in users                                                                            |                              |
| `(auth)/welcome.tsx`                                   | `/welcome`                                  | Value prop, "Continue with phone"                                                                           |                              |
| `(auth)/phone.tsx`                                     | `/phone`                                    | Phone number entry                                                                                          |                              |
| `(auth)/verify.tsx`                                    | `/verify`                                   | OTP entry, resend timer, WhatsApp fallback                                                                  |                              |
| **Onboarding** (signed in, incomplete profile)         |                                             |                                                                                                             |                              |
| `(onboarding)/_layout.tsx`                             | —                                           | Stack with a progress bar                                                                                   |                              |
| `(onboarding)/profile.tsx`                             | `/profile`                                  | Name, photo, gender, DOB                                                                                    |                              |
| `(onboarding)/identity.tsx`                            | `/identity`                                 | NIN + selfie liveness                                                                                       |                              |
| `(onboarding)/emergency-contact.tsx`                   | `/emergency-contact`                        |                                                                                                             |                              |
| `(onboarding)/organization.tsx`                        | `/organization`                             | Join by work email / invite code (skippable)                                                                |                              |
| `(onboarding)/permissions.tsx`                         | `/permissions`                              | Location + notifications priming                                                                            |                              |
| `(onboarding)/places.tsx`                              | `/places`                                   | Home & Work                                                                                                 |                              |
| **Rider app**                                          |                                             |                                                                                                             |                              |
| `(app)/_layout.tsx`                                    | —                                           | Signed-in stack; hosts modals; realtime `user:{id}` subscription                                            |                              |
| `(app)/(tabs)/_layout.tsx`                             | —                                           | Tabs: Home · Rides · Wallet · Account                                                                       |                              |
| `(app)/(tabs)/index.tsx`                               | `/`                                         | Home: commute card (next booking), "Where to?", commute suggestions                                         |                              |
| `(app)/(tabs)/rides.tsx`                               | `/rides`                                    | Upcoming / past bookings, commute plans                                                                     |                              |
| `(app)/(tabs)/wallet.tsx`                              | `/wallet`                                   | Balance (available / held / promo), transactions                                                            |                              |
| `(app)/(tabs)/account.tsx`                             | `/account`                                  | Profile, mode switch "Driver mode", settings                                                                |                              |
| `(app)/search/index.tsx`                               | `/search`                                   | Origin/destination pickers, date/time, seats                                                                |                              |
| `(app)/search/place.tsx`                               | `/search/place`                             | Place autocomplete (modal)                                                                                  | `?field=origin\|destination` |
| `(app)/search/results.tsx`                             | `/search/results`                           | Ranked matches list + map toggle                                                                            |                              |
| `(app)/trips/[tripId].tsx`                             | `/trips/:tripId`                            | Trip detail: route, walk legs, fare breakdown, driver profile, Request seat                                 | needs `?match=token`         |
| `(app)/drivers/[userId].tsx`                           | `/drivers/:userId`                          | Public driver profile + reviews                                                                             |                              |
| `(app)/bookings/[bookingId]/index.tsx`                 | `/bookings/:bookingId`                      | **Live booking**: status-driven UI (requested countdown → confirmed + PIN → live map → in-ride → completed) |                              |
| `(app)/bookings/[bookingId]/chat.tsx`                  | `/bookings/:bookingId/chat`                 | Masked chat + quick replies                                                                                 |                              |
| `(app)/bookings/[bookingId]/cancel.tsx`                | `/bookings/:bookingId/cancel`               | Fee preview + reason (modal)                                                                                |                              |
| `(app)/bookings/[bookingId]/rate.tsx`                  | `/bookings/:bookingId/rate`                 | Stars + tags (modal)                                                                                        |                              |
| `(app)/bookings/[bookingId]/receipt.tsx`               | `/bookings/:bookingId/receipt`              | Fare breakdown, "Problem with this trip"                                                                    |                              |
| `(app)/bookings/[bookingId]/report.tsx`                | `/bookings/:bookingId/report`               | Incident report                                                                                             |                              |
| `(app)/bookings/[bookingId]/share.tsx`                 | `/bookings/:bookingId/share`                | Share trip link (modal)                                                                                     |                              |
| `(app)/sos.tsx`                                        | `/sos`                                      | SOS confirm + "Call 112" + status (full-screen modal)                                                       | `?bookingId=`                |
| `(app)/plans/new.tsx`                                  | `/plans/new`                                | Create commute plan from a trip                                                                             | `?tripId=`                   |
| `(app)/plans/[planId].tsx`                             | `/plans/:planId`                            | Manage plan: skip days, end                                                                                 |                              |
| `(app)/wallet/top-up.tsx`                              | `/wallet/top-up`                            | Amount + method                                                                                             |                              |
| `(app)/wallet/checkout.tsx`                            | `/wallet/checkout`                          | Paystack WebView / bank-transfer details                                                                    |                              |
| `(app)/wallet/transactions/[txnId].tsx`                | `/wallet/transactions/:txnId`               | Transaction detail                                                                                          |                              |
| `(app)/account/edit.tsx`                               | `/account/edit`                             | Edit profile                                                                                                |                              |
| `(app)/account/places.tsx`                             | `/account/places`                           | Saved places                                                                                                |                              |
| `(app)/account/emergency-contacts.tsx`                 | `/account/emergency-contacts`               |                                                                                                             |                              |
| `(app)/account/organizations.tsx`                      | `/account/organizations`                    | Memberships, join                                                                                           |                              |
| `(app)/account/safety.tsx`                             | `/account/safety`                           | Women-only preference, auto-share, blocked users                                                            |                              |
| `(app)/account/notifications.tsx`                      | `/account/notifications`                    | Notification preferences                                                                                    |                              |
| `(app)/account/alerts.tsx`                             | `/account/alerts`                           | Commute alerts (reverse match)                                                                              |                              |
| `(app)/account/help/index.tsx`                         | `/account/help`                             | FAQ + my tickets                                                                                            |                              |
| `(app)/account/help/[ticketId].tsx`                    | `/account/help/:ticketId`                   | Ticket thread                                                                                               |                              |
| `(app)/account/privacy.tsx`                            | `/account/privacy`                          | Data export, delete account                                                                                 |                              |
| `(app)/account/legal.tsx`                              | `/account/legal`                            | Terms, cost-sharing policy, privacy policy                                                                  |                              |
| **Driver mode**                                        |                                             |                                                                                                             |                              |
| `(app)/driver/onboarding/_layout.tsx`                  | —                                           | Stack, shown until approved                                                                                 |                              |
| `(app)/driver/onboarding/index.tsx`                    | `/driver/onboarding`                        | Eligibility + cost-sharing explainer                                                                        |                              |
| `(app)/driver/onboarding/licence.tsx`                  | `/driver/onboarding/licence`                |                                                                                                             |                              |
| `(app)/driver/onboarding/vehicle.tsx`                  | `/driver/onboarding/vehicle`                | Vehicle details + photos + documents                                                                        |                              |
| `(app)/driver/onboarding/payout.tsx`                   | `/driver/onboarding/payout`                 | Bank account                                                                                                |                              |
| `(app)/driver/onboarding/conduct.tsx`                  | `/driver/onboarding/conduct`                | Code of conduct                                                                                             |                              |
| `(app)/driver/onboarding/status.tsx`                   | `/driver/onboarding/status`                 | Review pending / resubmit                                                                                   |                              |
| `(app)/driver/(tabs)/_layout.tsx`                      | —                                           | Driver tabs: Drive · Routes · Earnings · Account                                                            |                              |
| `(app)/driver/(tabs)/index.tsx`                        | `/driver`                                   | Today: next trip card, pending requests                                                                     |                              |
| `(app)/driver/(tabs)/routes.tsx`                       | `/driver/routes`                            | Route templates                                                                                             |                              |
| `(app)/driver/(tabs)/earnings.tsx`                     | `/driver/earnings`                          | Pending / available / paid                                                                                  |                              |
| `(app)/driver/(tabs)/account.tsx`                      | `/driver/account`                           | Vehicle, documents, switch to rider mode                                                                    |                              |
| `(app)/driver/routes/new.tsx`                          | `/driver/routes/new`                        | Origin/destination, route alternatives, schedule, seats, preferences, fare preview                          |                              |
| `(app)/driver/routes/[routeId].tsx`                    | `/driver/routes/:routeId`                   | Edit / pause route, upcoming trips                                                                          |                              |
| `(app)/driver/trips/[tripId]/index.tsx`                | `/driver/trips/:tripId`                     | Pre-trip: manifest, requests, Start trip, skip day                                                          |                              |
| `(app)/driver/trips/[tripId]/requests/[bookingId].tsx` | `/driver/trips/:tripId/requests/:bookingId` | Request detail: Accept / Decline (modal)                                                                    |                              |
| `(app)/driver/trips/[tripId]/live.tsx`                 | `/driver/trips/:tripId/live`                | In-trip: next stop, Arrived, Drop off, navigation handoff                                                   | keep awake                   |
| `(app)/driver/trips/[tripId]/pin.tsx`                  | `/driver/trips/:tripId/pin`                 | PIN keypad (modal)                                                                                          | `?bookingId=`                |
| `(app)/driver/trips/[tripId]/summary.tsx`              | `/driver/trips/:tripId/summary`             | Earnings + rate riders                                                                                      |                              |
| `(app)/driver/payouts/index.tsx`                       | `/driver/payouts`                           | Payout history, Withdraw                                                                                    |                              |
| `(app)/driver/vehicles/[vehicleId].tsx`                | `/driver/vehicles/:vehicleId`               | Vehicle details / document renewal                                                                          |                              |

Booking chat, cancel and SOS are shared between modes: the driver reaches them through the same `/bookings/:bookingId/*` routes, and the screen renders the driver's view based on the role.

### 8.2 `apps/console/app/` (Expo Router web; access control by role claim)

| File                                           | URL path                               | Screen                                                                                                            | Role         |
| ---------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------ |
| `(auth)/login.tsx`                             | `/login`                               | Email + password + TOTP                                                                                           | all          |
| `org/[orgId]/index.tsx`                        | `/org/:orgId`                          | Org dashboard (KPIs)                                                                                              | org admin    |
| `org/[orgId]/members.tsx`                      | `/org/:orgId/members`                  | Members, approvals, invites, CSV import                                                                           | org admin    |
| `org/[orgId]/policies.tsx`                     | `/org/:orgId/policies`                 | Org-only, subsidy, budget                                                                                         | org admin    |
| `org/[orgId]/wallet.tsx`                       | `/org/:orgId/wallet`                   | Balance, funding account, statements                                                                              | org admin    |
| `org/[orgId]/reports.tsx`                      | `/org/:orgId/reports`                  | Trips, spend, CO₂, CSV export                                                                                     | org admin    |
| `org/[orgId]/settings.tsx`                     | `/org/:orgId/settings`                 | Domains, admins                                                                                                   | org admin    |
| `ops/index.tsx`                                | `/ops`                                 | Live map + alert feed                                                                                             | ops          |
| `ops/alerts/[alertId].tsx`                     | `/ops/alerts/:alertId`                 | SOS / deviation handling                                                                                          | safety       |
| `ops/kyc/index.tsx`                            | `/ops/kyc`                             | Review queue                                                                                                      | kyc_reviewer |
| `ops/kyc/[userId].tsx`                         | `/ops/kyc/:userId`                     | Review detail                                                                                                     | kyc_reviewer |
| `ops/users/index.tsx` / `[userId].tsx`         | `/ops/users`, `/ops/users/:userId`     | Search / user 360                                                                                                 | support      |
| `ops/trips/[tripId].tsx`                       | `/ops/trips/:tripId`                   | Trip timeline + GPS replay                                                                                        | support      |
| `ops/bookings/[bookingId].tsx`                 | `/ops/bookings/:bookingId`             | Booking events, PIN log, money, transitions on behalf                                                             | support      |
| `ops/incidents/index.tsx` / `[incidentId].tsx` | `/ops/incidents`, `/ops/incidents/:id` | Incident queue / case                                                                                             | safety       |
| `ops/finance/refunds.tsx`                      | `/ops/finance/refunds`                 | Refund approvals                                                                                                  | finance      |
| `ops/finance/payouts.tsx`                      | `/ops/finance/payouts`                 | Held payouts                                                                                                      | finance      |
| `ops/finance/reconciliation.tsx`               | `/ops/finance/reconciliation`          | Ledger vs Paystack                                                                                                | finance      |
| `ops/config/fares.tsx`                         | `/ops/config/fares`                    | Fare config versions + simulator                                                                                  | superadmin   |
| `ops/config/settings.tsx`                      | `/ops/config/settings`                 | Matching / timers / realtime settings                                                                             | superadmin   |
| `ops/geo/stops.tsx`                            | `/ops/geo/stops`                       | Curated stops editor                                                                                              | ops          |
| `ops/geo/service-area.tsx`                     | `/ops/geo/service-area`                | Service-area polygon                                                                                              | superadmin   |
| `ops/orgs/index.tsx` / `[orgId].tsx`           | `/ops/orgs`, `/ops/orgs/:orgId`        | Org management                                                                                                    | ops          |
| `ops/audit.tsx`                                | `/ops/audit`                           | Audit log                                                                                                         | superadmin   |
| `t/[token].tsx`                                | `/t/:token`                            | **Public** live trip share page (no auth, polls every 10 s, no driver surname / full plate shown until picked up) | public       |

---

## 9. Abuja-specific risks and mitigations

### 9.1 Network and devices

| Risk                                                                                                                                   | Design response                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patchy 3G/4G on corridors and inside estates; dead spots under bridges and in some valleys (e.g. parts of the Kubwa Expressway, Lugbe) | Local SQLite queue for pings and outbound actions; all state transitions idempotent and retryable; realtime treated as best-effort; push + SMS for critical events (§7.5); a refetch on reconnect                                                                                                                                                                    |
| PIN verification needs the server, which may be unreachable at the pickup                                                              | Driver app queues `pin_entered{pin, ts, location}`; when offline it shows "Will confirm when online" and lets the trip proceed as **provisional pickup**. The server verifies on sync. If it is wrong, or there has been no sync within 15 min → ops review. The PIN hash is **never** sent to the driver device (a 4-digit hash is trivially brute-forced offline). |
| Expensive prepaid data                                                                                                                 | Compact payloads (≈0.2 MB per commute), map tiles cached, images resized server-side, no autoplaying media                                                                                                                                                                                                                                                           |
| Low-end Android phones (2–3 GB RAM), aggressive OEM battery killers (Tecno, Infinix, itel)                                             | Foreground service for tracking; onboarding guide to exempt Orbyt from battery optimisation (OEM-specific deep links); Hermes, small bundle, list virtualisation                                                                                                                                                                                                     |
| SMS OTP delays / DND                                                                                                                   | Termii DND route + WhatsApp OTP fallback + voice OTP                                                                                                                                                                                                                                                                                                                 |

### 9.2 Traffic and geography

| Risk                                                                                          | Design response                                                                                                                                                                                                                                                      |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Heavy, variable peak congestion (Nyanya–Mararaba–Karu, Kubwa/Dutse, Lugbe–Airport Road, Zuba) | Route durations are fetched with a **pessimistic traffic model** at the departure time; ETAs refresh from live traffic every 60 s for upcoming pickups; ±15 min window plus "driver running late" push when the ETA slips by > 5 min (the rider can cancel for free) |
| Road closures for VIP convoys, security checkpoints, flash flooding in the rainy season       | The driver can mark "Road blocked" → the app suggests alternatives → affected riders are notified; ops can broadcast an area advisory; matching avoids drop-offs in flagged flood zones (stop flag)                                                                  |
| Weak street addressing; people navigate by landmarks                                          | Curated **stops** library with landmark hints and photos; search returns stops and well-known POIs first                                                                                                                                                             |
| Pickups across dual carriageways with no pedestrian crossing                                  | Bearing-aware stop snapping (§5.4); stops flagged with the side of the road                                                                                                                                                                                          |
| Abuja ↔ satellite towns across state lines (Nasarawa, Niger)                                  | The service-area polygon includes them explicitly; nothing outside is matchable                                                                                                                                                                                      |

### 9.3 Trust and safety

| Risk                                                                        | Design response                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fake identities / impersonation                                             | Mandatory NIN + selfie liveness for everyone; drivers additionally pass licence, vehicle and insurance checks plus manual review; payout bank account name must match the NIN name                                                                                                                                                                                                                                                                                                                  |
| "One-chance" robbery (criminals posing as ride providers), kidnapping       | Riders see the full plate, car photo and driver photo before pickup; the **PIN** proves the rider is in the booked car (and the driver gets the right rider); the push "Ride started" confirms it on the rider's phone; **route-deviation alerts** (> 1 km off the polyline for > 2 min with riders aboard → rider "Are you OK?" check → if there is no response in 60 s → ops alert + emergency-contact SMS); long-stationary alerts; trips limited to the service area and 05:00–22:00 by default |
| Harassment of women                                                         | Women-only trips (requires verified gender on both sides), female rider ↔ female driver preference, masked chat with no phone numbers, safety team SLA (S1 acknowledged in 5 min during operating hours), immediate suspension on S1 reports                                                                                                                                                                                                                                                        |
| Mocked GPS / fake trips to cash out stolen cards (driver + rider collusion) | `is_mocked` flag, speed sanity checks, the driver and rider must be co-located at pickup (rider device location sampled at "I'm here"/PIN), T+1 payout delay, payout holds for new drivers, velocity limits on top-ups per card, collusion score (same pair repeatedly, short trips, card/BIN reuse)                                                                                                                                                                                                |
| Rating manipulation                                                         | Ratings only from completed bookings; Bayesian average; blind reveal                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Data breach of sensitive location history                                   | 90-day raw ping retention; least-privilege RLS; org admins see no locations; PII encrypted at rest (pgsodium) for NIN refs and PIN plaintext; audit log on ops access to trails                                                                                                                                                                                                                                                                                                                     |

### 9.4 Regulation and compliance (needs Nigerian counsel sign-off before launch)

| Risk                                                                                                                                                                                                                                                                 | Design response                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Paid carpooling classified as unlicensed commercial passenger transport** (private cars carrying fare-paying passengers without hackney/commercial permits, FCT DRTS/VIO enforcement, the e-hailing operator rules the FCTA has applied to ride-hailing platforms) | Product designed as **cost-sharing**: price is set by formula, never by the driver; the driver's maximum take is below the trip's fuel cost (§6.2 invariant 5); drivers can only publish their **own commute** (max 2 trips per day by default, max 4 seats, departure times fixed in advance); no on-demand hailing; no cash; the platform fee pays for the service, not the ride. The ledger lets us prove cost-sharing per trip to a regulator. Engage the FCTA Transport Secretariat early; a voluntary operator registration if counsel recommends it. Fallback config: `platform_fee`-only mode with zero driver share (pure ride-matching) if a regulator objects. |
| **Wallet = holding customer funds** (CBN rules on e-money/stored value; PSSP licensing)                                                                                                                                                                              | A closed-loop wallet used only to pay for rides; funds sit in a Paystack (licensed) settlement/escrow structure, not in Orbyt's operating account; no P2P transfers; rider withdrawal only as a refund to the original source; balance caps by KYC tier; counsel to confirm whether a licensed partner arrangement is enough                                                                                                                                                                                                                                                                                                                                              |
| **Nigeria Data Protection Act 2023 / NDPC** (location, NIN, biometric selfie = sensitive data)                                                                                                                                                                       | Explicit consent at onboarding; purpose limitation; retention schedule (pings 90 days, KYC artefacts per vendor contract, ledger 7 years); DPO appointed; DPIA before launch; data-subject rights (export/delete, R9); cross-border transfer assessment (Supabase region)                                                                                                                                                                                                                                                                                                                                                                                                 |
| Insurance: private motor policies may exclude carrying passengers for reward                                                                                                                                                                                         | Drivers must hold valid insurance (expiry tracked); explore a partner per-seat passenger personal-accident cover funded from the platform fee; T&Cs make the liability split clear                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Tax on driver income                                                                                                                                                                                                                                                 | Cost-sharing reimbursements are framed as non-income; get tax advice; earnings statements available to drivers                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Organisation subsidies treated as staff benefits                                                                                                                                                                                                                     | Org invoices + reports support the employer's own accounting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

### 9.5 Commercial / operational

| Risk                                       | Design response                                                                                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Fuel price volatility (deregulated petrol) | `fuel_price_kobo_per_litre` in `fare_configs`, updated by ops; new quotes only; a simulator in the console shows the impact before publishing |
| Cold start (no drivers → no riders)        | Org-first launch (a few large employers/ministries + their staff drivers), commute alerts (reverse match), standing bookings for retention    |
| Power outages affecting ops staff          | Console is web; ops on-call has a mobile view; alerts also go to on-call phones by SMS                                                        |

---

## 10. Clarifying questions

1. ~~**Backend and payments stack.**~~ _Answered 2026-12-08: Django backend (see BACKEND_DJANGO.md). Paystack and Termii are still assumed._ Original question: Can I lock in Supabase (Postgres + PostGIS, Realtime, Edge Functions), Paystack and Termii? Or do you already have accounts or preferences (e.g. Flutterwave, a Node/NestJS API, or reusing `rabovel-BE`)?
2. **Which distance the fare uses.** Your spec bases the fare on the **full route distance**. That means a rider travelling 4 km of a 25 km route pays the same as one riding all 25 km. Should the fare be pro-rated by the rider's shared segment (`(f_d − f_o) × distance`, still divided by seats + 1)? I recommend pro-rating.
3. **Detour rule and door pickups.** Does "≤ 10% or 3 km" mean _whichever is smaller_ (what I assumed) or _whichever is larger_? Should v1 ship **tier B** (the driver detours to a rider's door), or only tier A (riders walk ≤ 600 m to on-route stops)? Tier A only is simpler, cheaper on Maps API costs and fits "cost-sharing on my own commute" better.
4. **Extra booking states and when money is held.** I added `declined` and `expired`, and I place the wallet hold at **request** time, not at acceptance. Are both OK? Also: are organisation subsidies and commute plans (standing bookings) in v1, or later?
5. **Org admin and ops surfaces.** Is a separate Expo Router **web console** (`apps/console`) fine for org admins and ops? Do you already have an admin stack (e.g. `quisefadmin`) to reuse? And is there a CLAUDE.md with project rules I should follow? This new repo doesn't have one yet.
