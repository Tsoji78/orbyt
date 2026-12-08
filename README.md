# Orbyt

Commute carpooling for Abuja. Drivers publish the route they already drive, and riders going the
same way book a seat and share the fuel cost.

- **Mobile app:** Expo (SDK 58) + Expo Router + TypeScript + NativeWind (this repo)
- **Backend:** Django + DRF + PostGIS + Channels (separate repo, built against the contract below)

## Docs

|                                                  |                                                                              |
| ------------------------------------------------ | ---------------------------------------------------------------------------- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)     | Journeys, state machines, data model, matching, fares, realtime, Abuja risks |
| [api/openapi.yaml](api/openapi.yaml)             | **The API contract** (OpenAPI 3.1) shared by the app and Django              |
| [docs/api/REALTIME.md](docs/api/REALTIME.md)     | WebSocket protocol (Django Channels)                                         |
| [docs/BACKEND_DJANGO.md](docs/BACKEND_DJANGO.md) | How to implement and contract-test the Django backend                        |

## Getting started

```bash
npm install
cp .env.example .env.local        # set EXPO_PUBLIC_API_URL
npm run api:mock                  # mock API on :4010 (no backend needed)
npm start                         # Expo dev server; scan the QR with Expo Go
```

The component gallery is at `/dev/components` (dev builds only; also linked from Account).

## Scripts

| Command                               | What it does                                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `npm start`                           | Expo dev server                                                                                       |
| `npm run typecheck` / `lint` / `test` | TypeScript, ESLint + Prettier, Jest                                                                   |
| `npm run api:lint`                    | Validate `api/openapi.yaml` (Redocly)                                                                 |
| `npm run api:types`                   | Regenerate `src/api/schema.d.ts` from the spec. **Run after every spec change and commit the result** |
| `npm run api:mock`                    | Prism mock server from the spec's examples (`api:mock:dynamic` for random data)                       |

## Changing the API

Edit `api/openapi.yaml`, then `npm run api:lint`, then `npm run api:types`. The app's typecheck
shows every call site the change affects. After that, implement the change in Django and run the
contract tests (docs/BACKEND_DJANGO.md §7).
