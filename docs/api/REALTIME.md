# Orbyt realtime protocol (WebSocket, v1)

REST (`api/openapi.yaml`) is the source of truth. The WebSocket only makes the app feel live:
driver location, status changes, new requests, chat. Every client re-fetches over REST on
connect, on app foreground, and whenever it sees a `version` newer than its cached copy.
Pushes (and SMS for critical events) remain the guaranteed channel (ARCHITECTURE.md §7.5).

Backend: **Django Channels** (ASGI, `channels-redis` layer). One socket per app session.

## 1. Connecting

1. `POST /api/v1/realtime/ticket` (Bearer auth) → `{ ticket, url, expires_in_s }`.
   Tickets are random, single-use, valid 60 s, and stored in Redis → `user_id`.
   (React Native WebSockets can't set headers on web, and URLs with JWTs leak into logs. A
   one-shot ticket avoids both.)
2. Open `wss://api.orbyt.ng/ws/v1/?ticket=<ticket>`.
3. The server consumes the ticket, then sends `hello`. An invalid or expired ticket gets close code `4401`.
4. Reconnect with exponential backoff (1 s → 30 s, jitter), getting a **new ticket** each time.

```json
{ "t": "hello", "v": 1, "user_id": "…", "server_time": "2026-12-08T07:00:00Z", "heartbeat_s": 25 }
```

Heartbeat: the client sends `{ "t": "ping" }` every `heartbeat_s`. The server replies `{ "t": "pong" }`.
The server closes after 2 missed pings. The app uses "no pong for 60 s" for its offline UI and
for the SMS fallback decision server-side.

## 2. Envelope

Every frame is JSON with `t` (type) and `v` (protocol version). Unknown `t` values must be
ignored (forward compatibility). Client frames that need an answer carry `id`. The server echoes
it in `ack`/`error`:

```json
{ "t": "ack", "v": 1, "id": "c-17" }
{ "t": "error", "v": 1, "id": "c-17", "code": "forbidden", "detail": "Not a party to this trip" }
```

## 3. Channels (Channels "groups")

The client subscribes explicitly. The server checks authorization on every subscribe, using the
same rules as the REST permission classes.

| Channel                          | Who may subscribe                                                             | Who publishes                                         | Frames                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `user:{user_id}`                 | that user (auto-joined on connect)                                            | server                                                | `booking_status`, `new_request`, `wallet_balance`, `chat_unread`, `sos_ack`, `notification` |
| `trip:{trip_id}:loc`             | the driver + riders with a booking in `driver_en_route`/`arrived`/`picked_up` | **driver** (client frame `loc`)                       | `loc`                                                                                       |
| `trip:{trip_id}:state`           | driver + riders with any active booking                                       | server                                                | `trip_status`, `manifest_changed`                                                           |
| `booking:{booking_id}:chat`      | the booking's rider and driver                                                | server (after `POST …/messages`)                      | `chat_message`, `typing`                                                                    |
| `booking:{booking_id}:rider_loc` | the trip's driver                                                             | **rider** (only while `arrived`, or after "I'm here") | `rider_loc`                                                                                 |
| `ops:alerts`                     | staff with the `safety` role                                                  | server                                                | `sos`, `deviation`, `gps_lost`, `long_stop`                                                 |

```json
{ "t": "subscribe",   "v": 1, "id": "c-1", "channel": "trip:5a1…:loc" }
{ "t": "unsubscribe", "v": 1, "id": "c-2", "channel": "trip:5a1…:loc" }
```

Access is re-checked when the state changes. When a booking ends, the server removes the rider
from `trip:*:loc` and sends `{ "t": "unsubscribed", "channel": "…", "reason": "booking_ended" }`.

## 4. Frames

```ts
// driver → server → trip:{id}:loc   (~70 bytes; cadence per GET /config → realtime.*)
type Loc = {
  t: 'loc';
  v: 1;
  trip_id: string;
  ts: number; // device epoch ms
  p: [number, number]; // [lat, lng], 5 dp
  h?: number; // heading 0..359
  s?: number; // speed m/s (1 dp)
  a?: number; // accuracy m
  seq: number; // monotonic per trip; receivers drop out-of-order frames
};
// The server rejects loc from anyone but the trip's driver, or when the trip isn't in_progress.
// It does NOT persist each frame (batch upload goes via POST /driver/trips/{id}/locations);
// it updates trips.last_location at most every 15 s.

// rider → server → booking:{id}:rider_loc
type RiderLoc = {
  t: 'rider_loc';
  v: 1;
  booking_id: string;
  ts: number;
  p: [number, number];
  a?: number;
};

// server → user:{id}
type BookingStatusFrame = {
  t: 'booking_status';
  v: 1;
  booking_id: string;
  trip_id: string;
  status: BookingStatus; // see openapi BookingStatus
  version: number; // refetch GET /bookings/{id} if > cached
  actor_role: 'rider' | 'driver' | 'system' | 'ops';
  at: string;
  eta_pickup_s?: number;
};
type NewRequestFrame = {
  t: 'new_request';
  v: 1;
  booking_id: string;
  trip_id: string;
  expires_at: string;
};
type WalletFrame = {
  t: 'wallet_balance';
  v: 1;
  available_kobo: number;
  held_kobo: number;
  promo_kobo: number;
  version: number;
};
type NotificationFrame = {
  t: 'notification';
  v: 1;
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

// server → trip:{id}:state
type TripStatusFrame = {
  t: 'trip_status';
  v: 1;
  trip_id: string;
  status: TripStatus;
  version: number;
};
type ManifestChangedFrame = { t: 'manifest_changed'; v: 1; trip_id: string; version: number }; // refetch GET /driver/trips/{id}

// server → booking:{id}:chat
type ChatMessageFrame = { t: 'chat_message'; v: 1; booking_id: string; message: Message }; // openapi Message
type TypingFrame = { t: 'typing'; v: 1; booking_id: string; role: 'rider' | 'driver' };

// server → ops:alerts
type OpsAlertFrame = {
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

## 5. Server-side emission (Django)

- State changes happen in service functions inside `transaction.atomic()`. Emit realtime frames
  with `transaction.on_commit(lambda: async_to_sync(channel_layer.group_send)(group, payload))`,
  so a rolled-back transition never broadcasts. The same applies to the push/SMS outbox.
- Group names in Channels can't contain `:`. Map `trip:{id}:loc` → `trip.{id}.loc` internally.
  The client-facing channel names above stay as written.
- Rate-limit `loc` to 1 frame/s per driver and `rider_loc` to 1 frame/3 s (drop the excess).
- The public share page `/t/{token}` never uses the socket. It polls `GET /share/{token}` every 10 s.

## 6. Close codes

| Code | Meaning                 | Client action                                                  |
| ---- | ----------------------- | -------------------------------------------------------------- |
| 1000 | Normal                  | —                                                              |
| 4401 | Ticket invalid/expired  | Get a new ticket. If that 401s, the session is gone → sign out |
| 4403 | Account suspended       | Refetch `/me`, show the suspension screen                      |
| 4408 | Heartbeat timeout       | Reconnect                                                      |
| 4429 | Rate limited            | Back off ≥ 10 s                                                |
| 1012 | Server restart (deploy) | Reconnect with jitter                                          |
