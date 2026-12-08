# Orbyt API — endpoint list

> Generated from `api/openapi.yaml` (v0.1.0) by `npm run api:docs`. **Do not edit by hand.**
> Full request/response shapes: open `docs/api/orbyt-api.html`, or import `api/openapi.yaml` into Postman / Insomnia / Swagger Editor.

**106 endpoints.** Base URL: `https://<backend-host>/api/v1`.

**Legend**

- **Auth:** `bearer` = `Authorization: Bearer <access token>`; `public` = no token; `signature` = Paystack HMAC header.
- **🔁** = send an `Idempotency-Key: <uuid>` header (state-changing / money calls; reuse the same key when retrying).
- **Errors** are `application/problem+json` with a machine-readable `code` (see `Problem` in the spec).
- Money is integer **kobo** (₦1 = 100 kobo). Times are ISO 8601 with offset.

## Contents

- [auth](#auth) (4)
- [account](#account) (24)
- [users](#users) (2)
- [organizations](#organizations) (3)
- [driver](#driver) (15)
- [routes](#routes) (6)
- [trips](#trips) (9)
- [search](#search) (2)
- [places](#places) (3)
- [bookings](#bookings) (19)
- [plans](#plans) (5)
- [wallet](#wallet) (4)
- [safety](#safety) (7)
- [config](#config) (1)
- [realtime](#realtime) (1)
- [webhooks](#webhooks) (1)

## auth

Phone OTP login and token lifecycle

| Method | Path                  | What it does                                                       | Auth   | Request body   | Success              | Errors   |
| ------ | --------------------- | ------------------------------------------------------------------ | ------ | -------------- | -------------------- | -------- |
| POST   | `/auth/otp/request`   | Send a one-time code to a Nigerian mobile number                   | public | OtpRequest     | 202 OtpRequestResult | 422, 429 |
| POST   | `/auth/otp/verify`    | Exchange a code for tokens (creates the account on first login)    | public | OtpVerify      | 200 AuthResult       | 400, 429 |
| POST   | `/auth/token/refresh` | Rotate the refresh token and get a new access token                | public | RefreshRequest | 200 TokenPair        | 401      |
| POST   | `/auth/logout`        | Revoke the refresh token (and unregister this device's push token) | bearer | RefreshRequest | 204 —                | 401      |

## account

The signed-in user's profile, KYC, contacts, places, devices

| Method  | Path                                 | What it does                                                                | Auth   | Request body           | Success                | Errors   |
| ------- | ------------------------------------ | --------------------------------------------------------------------------- | ------ | ---------------------- | ---------------------- | -------- |
| GET     | `/me`                                | The signed-in user, including onboarding progress and roles                 | bearer | —                      | 200 Me                 | 401      |
| PATCH   | `/me`                                | Update profile fields (name is locked once KYC verifies it)                 | bearer | MeUpdate               | 200 Me                 | 422      |
| DELETE  | `/me`                                | Request account deletion (NDPA)                                             | bearer | —                      | 202 —                  | 409      |
| PUT     | `/me/photo`                          | Upload the profile photo (face required; re-checked against the KYC selfie) | bearer | form-data: photo       | 200 Me                 | 422      |
| GET     | `/me/kyc`                            | List my kyc verifications                                                   | bearer | —                      | 200 KycVerification[]  | 401      |
| POST 🔁 | `/me/kyc/nin`                        | Submit NIN + selfie for identity verification (async)                       | bearer | form-data: nin, selfie | 202 KycVerification    | 409, 422 |
| GET     | `/me/emergency-contacts`             | List emergency contacts                                                     | bearer | —                      | 200 EmergencyContact[] | 401      |
| POST    | `/me/emergency-contacts`             | Create emergency contact                                                    | bearer | EmergencyContactInput  | 201 EmergencyContact   | 409, 422 |
| PATCH   | `/me/emergency-contacts/{contactId}` | Update emergency contact                                                    | bearer | EmergencyContactInput  | 200 EmergencyContact   | 404      |
| DELETE  | `/me/emergency-contacts/{contactId}` | Delete emergency contact                                                    | bearer | —                      | 204 —                  | 404      |
| GET     | `/me/places`                         | List saved places                                                           | bearer | —                      | 200 SavedPlace[]       | 401      |
| POST    | `/me/places`                         | Create saved place                                                          | bearer | SavedPlaceInput        | 201 SavedPlace         | 422      |
| PATCH   | `/me/places/{placeId}`               | Update saved place                                                          | bearer | SavedPlaceInput        | 200 SavedPlace         | 404      |
| DELETE  | `/me/places/{placeId}`               | Delete saved place                                                          | bearer | —                      | 204 —                  | 401      |
| PUT     | `/me/devices`                        | Register or refresh this device's Expo push token (upsert by device_id)     | bearer | Device                 | 204 —                  | 401      |
| DELETE  | `/me/devices/{deviceId}`             | Unregister device                                                           | bearer | —                      | 204 —                  | 401      |
| GET     | `/me/notifications`<br>?cursor&limit | List notifications                                                          | bearer | —                      | 200 NotificationPage   | 401      |
| POST    | `/me/notifications/read`             | Mark notifications read                                                     | bearer | { ids }                | 204 —                  | 401      |
| GET     | `/me/blocks`                         | List blocked users                                                          | bearer | —                      | 200 PublicProfile[]    | 401      |
| POST    | `/me/blocks`                         | Block a user — you will never be matched with them again (both directions)  | bearer | { user_id }            | 204 —                  | 401      |
| DELETE  | `/me/blocks/{userId}`                | Unblock user                                                                | bearer | —                      | 204 —                  | 401      |
| GET     | `/me/commute-alerts`                 | List commute alerts                                                         | bearer | —                      | 200 CommuteAlert[]     | 401      |
| POST    | `/me/commute-alerts`                 | Create commute alert                                                        | bearer | CommuteAlertInput      | 201 CommuteAlert       | 401      |
| DELETE  | `/me/commute-alerts/{alertId}`       | Delete commute alert                                                        | bearer | —                      | 204 —                  | 401      |

## users

Public profiles of other users

| Method | Path                                       | What it does                                                                | Auth   | Request body | Success           | Errors |
| ------ | ------------------------------------------ | --------------------------------------------------------------------------- | ------ | ------------ | ----------------- | ------ |
| GET    | `/users/{userId}`                          | Public profile (only visible to users who share a booking or search result) | bearer | —            | 200 PublicProfile | 404    |
| GET    | `/users/{userId}/reviews`<br>?cursor&limit | List user reviews                                                           | bearer | —            | 200 ReviewPage    | 401    |

## organizations

Employer / estate / campus memberships (org-only trips, subsidies)

| Method | Path                               | What it does                                                                         | Auth   | Request body     | Success          | Errors   |
| ------ | ---------------------------------- | ------------------------------------------------------------------------------------ | ------ | ---------------- | ---------------- | -------- |
| GET    | `/me/organizations`                | List my memberships                                                                  | bearer | —                | 200 Membership[] | 401      |
| POST   | `/organizations/join`              | Join by invite code (immediate/pending) or by work email (sends a verification link) | bearer | JoinOrganization | 202 Membership   | 404, 409 |
| DELETE | `/me/organizations/{membershipId}` | Leave organization                                                                   | bearer | —                | 204 —            | 401      |

## driver

Driver onboarding, vehicles, payout account, earnings

| Method  | Path                                     | What it does                                                                             | Auth   | Request body                                                                                                                         | Success             | Errors   |
| ------- | ---------------------------------------- | ---------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------- | -------- |
| GET     | `/driver/profile`                        | Get driver profile                                                                       | bearer | —                                                                                                                                    | 200 DriverProfile   | 401      |
| POST    | `/driver/apply`                          | Submit the driver application for ops review (needs licence, ≥1 vehicle, payout account) | bearer | { code_of_conduct_accepted }                                                                                                         | 202 DriverProfile   | 409      |
| PUT     | `/driver/licence`                        | Submit driver licence                                                                    | bearer | form-data: licence_number, expiry_date, front, back                                                                                  | 202 KycVerification | 422      |
| GET     | `/driver/vehicles`                       | List vehicles                                                                            | bearer | —                                                                                                                                    | 200 Vehicle[]       | 401      |
| POST    | `/driver/vehicles`                       | Create vehicle                                                                           | bearer | VehicleInput                                                                                                                         | 201 Vehicle         | 409, 422 |
| GET     | `/driver/vehicles/{vehicleId}`           | Get vehicle                                                                              | bearer | —                                                                                                                                    | 200 Vehicle         | 404      |
| PATCH   | `/driver/vehicles/{vehicleId}`           | Update vehicle                                                                           | bearer | VehicleUpdate                                                                                                                        | 200 Vehicle         | 401      |
| DELETE  | `/driver/vehicles/{vehicleId}`           | Retire vehicle                                                                           | bearer | —                                                                                                                                    | 204 —               | 409      |
| PUT     | `/driver/vehicles/{vehicleId}/documents` | Upload vehicle documents                                                                 | bearer | form-data: photo_front, photo_side, photo_interior, vehicle_licence, vehicle_licence_expiry, insurance_certificate, insurance_expiry | 200 Vehicle         | 401      |
| GET     | `/banks`                                 | Nigerian banks supported for payouts (cached from Paystack)                              | bearer | —                                                                                                                                    | 200 Bank[]          | 401      |
| GET     | `/driver/payout-account`                 | Get payout account                                                                       | bearer | —                                                                                                                                    | 200 PayoutAccount   | 404      |
| PUT     | `/driver/payout-account`                 | Set the payout bank account (resolved via Paystack; name must match the NIN name)        | bearer | PayoutAccountInput                                                                                                                   | 200 PayoutAccount   | 409, 422 |
| GET     | `/driver/earnings`<br>?period            | Get earnings summary                                                                     | bearer | —                                                                                                                                    | 200 EarningsSummary | 401      |
| GET     | `/driver/payouts`<br>?cursor&limit       | List payouts                                                                             | bearer | —                                                                                                                                    | 200 PayoutPage      | 401      |
| POST 🔁 | `/driver/payouts`                        | Request payout                                                                           | bearer | { amount_kobo }                                                                                                                      | 201 Payout          | 409      |

## routes

A driver's recurring commute templates

| Method | Path                       | What it does                                                       | Auth   | Request body        | Success                | Errors        |
| ------ | -------------------------- | ------------------------------------------------------------------ | ------ | ------------------- | ---------------------- | ------------- |
| POST   | `/driver/routes/preview`   | Get up to 3 route alternatives (traffic-aware) with a fare preview | bearer | RoutePreviewRequest | 200 RouteAlternative[] | 422           |
| GET    | `/driver/routes`           | List routes                                                        | bearer | —                   | 200 Route[]            | 401           |
| POST   | `/driver/routes`           | Create route                                                       | bearer | RouteCreate         | 201 Route              | 403, 409, 422 |
| GET    | `/driver/routes/{routeId}` | Get route                                                          | bearer | —                   | 200 Route              | 404           |
| PATCH  | `/driver/routes/{routeId}` | Update route                                                       | bearer | RouteUpdate         | 200 Route              | 401           |
| DELETE | `/driver/routes/{routeId}` | Delete route                                                       | bearer | —                   | 204 —                  | 409           |

## trips

One driver's run on one date (driver-side management)

| Method   | Path                                            | What it does                                                                                | Auth   | Request body                              | Success            | Errors |
| -------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------- | ------ | ----------------------------------------- | ------------------ | ------ |
| GET      | `/driver/trips`<br>?from&to&status&cursor&limit | List driver trips                                                                           | bearer | —                                         | 200 DriverTripPage | 401    |
| POST 🔁  | `/driver/trips`                                 | One-off trip on an existing route at a specific time (≥ 30 min ahead) — T1                  | bearer | { route_id, departure_at, seats_offered } | 201 DriverTrip     | 409    |
| GET      | `/driver/trips/{tripId}`                        | Trip with manifest (riders, pickup order, statuses)                                         | bearer | —                                         | 200 DriverTrip     | 404    |
| PATCH 🔁 | `/driver/trips/{tripId}`                        | Shift departure by ≤ 15 min (riders notified and may cancel free)                           | bearer | { departure_at }                          | 200 DriverTrip     | 409    |
| POST 🔁  | `/driver/trips/{tripId}/start`                  | T2 — scheduled → in_progress (accepted bookings → driver_en_route)                          | bearer | LocationStamp                             | 200 DriverTrip     | 409    |
| POST 🔁  | `/driver/trips/{tripId}/end`                    | T5 — in_progress → completed (picked-up bookings auto-complete)                             | bearer | LocationStamp                             | 200 DriverTrip     | 409    |
| POST 🔁  | `/driver/trips/{tripId}/cancel`                 | T3 — scheduled → cancelled (active bookings → cancelled_by_driver)                          | bearer | ReasonInput                               | 200 DriverTrip     | 409    |
| POST 🔁  | `/driver/trips/{tripId}/abort`                  | T6 — emergency end with riders aboard (breakdown, accident, police stop)                    | bearer | { reason, note, location }                | 200 DriverTrip     | 409    |
| POST     | `/driver/trips/{tripId}/locations`              | Batch upload of GPS pings (every ~30 s while in progress; realtime goes over the WebSocket) | bearer | LocationBatch                             | 202 —              | 409    |

## search

Rider-side matching and trip discovery

| Method | Path              | What it does                                                        | Auth   | Request body  | Success            | Errors |
| ------ | ----------------- | ------------------------------------------------------------------- | ------ | ------------- | ------------------ | ------ |
| POST   | `/search/trips`   | Find trips matching a rider's commute (docs/ARCHITECTURE.md §5)     | bearer | SearchRequest | 200 SearchResponse | 422    |
| GET    | `/trips/{tripId}` | Rider-facing trip detail (route, driver, vehicle with masked plate) | bearer | —             | 200 TripPublic     | 404    |

## places

Curated stops and address autocomplete (Maps key stays server-side)

| Method | Path                                               | What it does                                                                                     | Auth   | Request body | Success               | Errors |
| ------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------ | ------------ | --------------------- | ------ |
| GET    | `/stops`<br>?lat&lng&radius_m                      | List nearby stops                                                                                | bearer | —            | 200 Stop[]            | 401    |
| GET    | `/places/autocomplete`<br>?q&session_token&lat&lng | Address/POI suggestions biased to the service area (proxies Google Places; session-token billed) | bearer | —            | 200 PlaceSuggestion[] | 401    |
| GET    | `/places/{placeId}`<br>?session_token              | Get place                                                                                        | bearer | —            | 200 PlaceDetail       | 404    |

## bookings

Seat bookings and their state machine

| Method  | Path                                              | What it does                                                                              | Auth   | Request body  | Success               | Errors        |
| ------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------ | ------------- | --------------------- | ------------- |
| GET     | `/bookings`<br>?role&scope&cursor&limit           | List bookings                                                                             | bearer | —             | 200 BookingPage       | 401           |
| POST 🔁 | `/bookings`                                       | B1 — request a seat (places a wallet hold)                                                | bearer | BookingCreate | 201 Booking           | 402, 403, 409 |
| GET     | `/bookings/{bookingId}`                           | Booking as seen by the caller (rider sees the PIN; driver sees attempts left)             | bearer | —             | 200 Booking           | 404           |
| GET     | `/bookings/{bookingId}/events`                    | List booking events                                                                       | bearer | —             | 200 BookingEvent[]    | 401           |
| GET     | `/bookings/{bookingId}/cancellation-quote`        | What cancelling now would cost (show before confirming)                                   | bearer | —             | 200 CancellationQuote | 401           |
| POST 🔁 | `/bookings/{bookingId}/cancel`                    | B5/B8/B11/B15 (rider) or B9/B12/B16 (driver) — cancel; fee per the quote                  | bearer | CancelInput   | 200 Booking           | 409           |
| POST 🔁 | `/bookings/{bookingId}/accept`                    | B2 — driver accepts (decrements seats, generates the PIN)                                 | bearer | —             | 200 Booking           | 409           |
| POST 🔁 | `/bookings/{bookingId}/decline`                   | B3 — driver declines (hold released, no penalty)                                          | bearer | ReasonInput   | 200 Booking           | 409           |
| POST 🔁 | `/bookings/{bookingId}/arrived`                   | B10 — driver is at the pickup (geofence-checked server-side; starts the wait timer)       | bearer | LocationStamp | 200 Booking           | 409           |
| POST 🔁 | `/bookings/{bookingId}/verify-pin`                | B13 — driver enters the rider's PIN → picked_up                                           | bearer | PinInput      | 200 Booking           | 409, 422      |
| POST 🔁 | `/bookings/{bookingId}/confirm-boarded`           | B13 fallback — rider confirms they're in the car (after PIN lockout)                      | bearer | LocationStamp | 200 Booking           | 409           |
| POST 🔁 | `/bookings/{bookingId}/no-show`                   | B14 — driver marks the rider absent after the grace period (no-show fee)                  | bearer | LocationStamp | 200 Booking           | 409           |
| POST 🔁 | `/bookings/{bookingId}/drop-off`                  | B17 — driver drops the rider off → completed (fare captured)                              | bearer | LocationStamp | 200 Booking           | 409           |
| POST 🔁 | `/bookings/{bookingId}/confirm-dropoff`           | B17 alternative — rider confirms they were dropped off                                    | bearer | LocationStamp | 200 Booking           | 409           |
| POST    | `/bookings/{bookingId}/here`                      | Rider says "I'm at the stop" (shares location with the driver for 10 min; blocks no-show) | bearer | LocationStamp | 204 —                 | 409           |
| GET     | `/bookings/{bookingId}/messages`<br>?cursor&limit | List messages                                                                             | bearer | —             | 200 MessagePage       | 401           |
| POST    | `/bookings/{bookingId}/messages`                  | Send message                                                                              | bearer | MessageInput  | 201 Message           | 409           |
| POST    | `/bookings/{bookingId}/rating`                    | Rate the other party (revealed when both rated or after 72 h)                             | bearer | RatingInput   | 201 —                 | 409           |
| POST    | `/bookings/{bookingId}/disputes`                  | Open dispute                                                                              | bearer | DisputeInput  | 201 Incident          | 401           |

## plans

Standing (recurring) bookings

| Method | Path                   | What it does                                                      | Auth   | Request body | Success    | Errors |
| ------ | ---------------------- | ----------------------------------------------------------------- | ------ | ------------ | ---------- | ------ |
| GET    | `/plans`<br>?role      | List plans                                                        | bearer | —            | 200 Plan[] | 401    |
| POST   | `/plans`               | Ride with this driver every chosen weekday (driver approves once) | bearer | PlanCreate   | 201 Plan   | 409    |
| GET    | `/plans/{planId}`      | Get plan                                                          | bearer | —            | 200 Plan   | 401    |
| PATCH  | `/plans/{planId}`      | Rider pauses/resumes/ends; driver approves/rejects                | bearer | { action }   | 200 Plan   | 409    |
| POST   | `/plans/{planId}/skip` | Skip plan day                                                     | bearer | { date }     | 204 —      | 401    |

## wallet

Closed-loop NGN wallet funded via Paystack; holds and captures for bookings

| Method  | Path                                    | What it does                                                                       | Auth   | Request body | Success                   | Errors |
| ------- | --------------------------------------- | ---------------------------------------------------------------------------------- | ------ | ------------ | ------------------------- | ------ |
| GET     | `/wallet`                               | Get wallet                                                                         | bearer | —            | 200 Wallet                | 401    |
| GET     | `/wallet/transactions`<br>?cursor&limit | List wallet transactions                                                           | bearer | —            | 200 WalletTransactionPage | 401    |
| POST 🔁 | `/wallet/top-ups`                       | Start a Paystack top-up; open `authorization_url` (card/USSD) or show bank details | bearer | TopUpCreate  | 201 TopUp                 | 422    |
| GET     | `/wallet/top-ups/{reference}`           | Poll after returning from checkout (server re-verifies with Paystack)              | bearer | —            | 200 TopUp                 | 404    |

## safety

SOS, incident reports, live trip sharing

| Method  | Path                               | What it does                                                                 | Auth   | Request body         | Success            | Errors   |
| ------- | ---------------------------------- | ---------------------------------------------------------------------------- | ------ | -------------------- | ------------------ | -------- |
| POST    | `/bookings/{bookingId}/share-link` | Live trip link for an emergency contact (also SMS'd when `send_to_contacts`) | bearer | { send_to_contacts } | 201 ShareLink      | 401      |
| GET     | `/share/{token}`                   | Public live-trip view for emergency contacts (no auth; poll every 10 s)      | public | —                    | 200 SharedTripView | 404, 410 |
| POST 🔁 | `/sos`                             | Emergency — alerts Orbyt safety and emergency contacts with live location    | bearer | SosCreate            | 201 SosEvent       | 401      |
| GET     | `/sos/{sosId}`                     | Get SOS                                                                      | bearer | —                    | 200 SosEvent       | 401      |
| GET     | `/incidents`                       | List my incidents                                                            | bearer | —                    | 200 Incident[]     | 401      |
| POST    | `/incidents`                       | Report incident                                                              | bearer | IncidentCreate       | 201 Incident       | 401      |
| GET     | `/incidents/{incidentId}`          | Get incident                                                                 | bearer | —                    | 200 Incident       | 404      |

## config

Public app tunables served from the config tables

| Method | Path      | What it does                                                     | Auth   | Request body | Success       | Errors |
| ------ | --------- | ---------------------------------------------------------------- | ------ | ------------ | ------------- | ------ |
| GET    | `/config` | Public tunables (cache 10 min; ops can change without a release) | public | —            | 200 AppConfig | —      |

## realtime

WebSocket access (protocol in docs/api/REALTIME.md)

| Method | Path               | What it does                                                                                   | Auth   | Request body | Success            | Errors |
| ------ | ------------------ | ---------------------------------------------------------------------------------------------- | ------ | ------------ | ------------------ | ------ |
| POST   | `/realtime/ticket` | Short-lived ticket to open the WebSocket (`wss://…/ws/v1/?ticket=…`), see docs/api/REALTIME.md | bearer | —            | 201 RealtimeTicket | 401    |

## webhooks

Server-to-server callbacks (not called by the app)

| Method | Path                 | What it does                                                       | Auth      | Request body    | Success | Errors |
| ------ | -------------------- | ------------------------------------------------------------------ | --------- | --------------- | ------- | ------ |
| POST   | `/webhooks/paystack` | Paystack events (charge.success, transfer.success/failed/reversed) | signature | { event, data } | 200 —   | 401    |
