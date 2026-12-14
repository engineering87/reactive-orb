# ReactiveOrb: a holographic view of your microservice

[![CI](https://github.com/engineering87/reactive-orb/actions/workflows/ci.yml/badge.svg)](https://github.com/engineering87/reactive-orb/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![issues - reactive-orb](https://img.shields.io/github/issues/engineering87/reactive-orb)](https://github.com/engineering87/reactive-orb/issues)
[![stars - reactive-orb](https://img.shields.io/github/stars/engineering87/reactive-orb?style=social)](https://github.com/engineering87/reactive-orb)

ReactiveOrb is an experiment at the crossroads of **REST APIs** and **real-time 3D graphics**, in the spirit of a sci-fi assistant's HUD.
A microservice is drawn as a holographic core surrounded by its endpoints. Every call to the ASP.NET Core API is broadcast over **SignalR** by the **[WART](https://github.com/engineering87/WART)** library, and you watch it happen: the request travels from its endpoint into the core, the core processes it, and the response travels back, coloured by its status code.

![ReactiveOrb showing the calls a microservice receives](docs/screenshot.jpg)

## Highlights

- **The service as a hologram**: a perfectly spherical core drawn as light, with a rotating latitude/longitude grid, a scanning band, gyroscope rings and a plasma heart that brightens under load.
- **Endpoints as ports**: every endpoint of the service (`GET /resources/{id}`, `POST /resources`...) sits on the outer ring with its call count and last status. Endpoints the HUD has never seen are added as soon as they are called.
- **Every call, animated**: the request beam leaves its port in the colour of its HTTP method and hits the core, raising a wave on the shell; the response beam goes back in the colour of its status (`2xx` green, `4xx` amber, `5xx` red).
- **HUD rings**: tick marks, turning arcs, a radar sweep and a load gauge that fills with traffic and turns red with errors. Failures make the hologram flicker, with a chromatic split.
- **Telemetry panels**: calls per second over the last minute, error rate, counts per method and a streaming event feed; a control dock fires calls or generates random traffic.
- **Demo mode**: no backend? Switch to *Demo* and the traffic is simulated in the browser.
- **Secure by default**: the SignalR hub is protected with JWT, as recommended by WART 8.
- **Keyboard-friendly**, responsive down to phones, and gentle with `prefers-reduced-motion`.

| Colour | Meaning |
| --- | --- |
| blue / green / amber / violet / rose | request beams: `GET` / `POST` / `PUT` / `PATCH` / `DELETE` |
| green | response `2xx` |
| amber | response `4xx` |
| red | response `5xx`, and the flicker of the core on errors |

## How it works

```mermaid
flowchart LR
    client["Any HTTP client<br/>(the dock, curl, Scalar...)"] -->|REST call| api["ASP.NET Core API<br/>Minimal APIs + WART"]
    api -->|"WART event<br/>(method, path, status)"| hub["SignalR hub<br/>/ReactiveOrbHub (JWT)"]
    hub -->|Send| orb["React + Three.js<br/>holographic HUD"]
```

1. **Backend** ([src/ReactiveOrb](src/ReactiveOrb)): an ASP.NET Core 10 API with a small in-memory `resources` collection. The endpoint group is wired to WART with `UseWart()`, so every call (with its HTTP method, path and status code) is queued and broadcast to the JWT-protected hub `/ReactiveOrbHub`.
2. **Frontend** ([src/ReactiveOrb.Sphere](src/ReactiveOrb.Sphere)): a React 19 + TypeScript app built with Vite. It gets a viewer token from `/auth/token`, connects to the hub and maps each event onto its endpoint: concrete paths are turned into route templates (`/api/resources/42` → `/api/resources/{id}`), so each endpoint gets one port on the ring.
3. **Call lifecycle**: WART reports a call once it is complete, so the HUD replays it in about a second: request in, processing, response out. The state of the core lives outside React and is read at frame rate, so the 3D scene never re-renders because of an event.
4. **Load model**: each call adds load with diminishing returns, so a burst lights the core up without saturating it; everything then decays smoothly back to rest.

## Getting started

### Prerequisites

- [.NET SDK 10](https://dotnet.microsoft.com/download) or later
- [Node.js](https://nodejs.org/) 22.12 or later

### Run it

Start the API (port `5031`):

```bash
dotnet run --project src/ReactiveOrb
```

In a second terminal, start the frontend (port `50893`):

```bash
cd src/ReactiveOrb.Sphere
npm install
npm run dev
```

Open <http://localhost:50893>. The Vite dev server proxies `/api`, `/auth` and the hub to the API, so there is no CORS or certificate to set up.

Want to see it without the backend? Choose **Demo** in the top bar, or open <http://localhost:50893/?mode=demo>.

### Play with it

- Fire calls from the dock, or with the keyboard: <kbd>G</kbd> GET, <kbd>P</kbd> POST, <kbd>U</kbd> PUT, <kbd>A</kbd> PATCH, <kbd>D</kbd> DELETE, <kbd>X</kbd> chaos (random status code).
- <kbd>T</kbd> toggles the traffic generator, whose rate is set with the slider; <kbd>M</kbd> switches between live and demo.
- Move the pointer to tilt the hologram.
- Call the API from anywhere else: the orb reacts to every client. Try [ReactiveOrb.http](src/ReactiveOrb/ReactiveOrb.http) in Visual Studio / VS Code, or the interactive docs at <http://localhost:5031/scalar>.

```bash
curl -X POST http://localhost:5031/api/resources -H "Content-Type: application/json" -d '{"name":"Pulsar"}'
curl -X POST http://localhost:5031/api/resources/chaos
```

## API

| Endpoint | Description |
| --- | --- |
| `GET /api/resources` | Lists the resources |
| `GET /api/resources/{id}` | Gets a resource (`404` when missing) |
| `POST /api/resources` | Creates a resource (`201`, `400` without a name) |
| `PUT /api/resources/{id}` | Replaces a resource |
| `PATCH /api/resources/{id}` | Partially updates a resource |
| `DELETE /api/resources/{id}` | Deletes a resource (`204`) |
| `POST /api/resources/chaos` | Answers with a random status code, to see how errors look |
| `POST /auth/token` | Demo viewer token for the hub (not broadcast) |
| `GET /health` | Health check (not broadcast) |

## Configuration

| Setting | Where | Default | Purpose |
| --- | --- | --- | --- |
| `ReactiveOrb:JwtKey` | API | dev key in `appsettings.Development.json` | HMAC key (at least 32 bytes) that signs the hub tokens |
| `ReactiveOrb:DemoTokens:Enabled` | API | `true` in Development | Exposes `/auth/token` |
| `ReactiveOrb:HubName` | API | `ReactiveOrbHub` | Path of the SignalR hub |
| `ReactiveOrb:AllowedOrigins` | API | `http://localhost:50893` | CORS origins allowed to call the API directly |
| `VITE_API_URL` | frontend | empty (same origin) | Base URL of the API when it is not proxied |
| `VITE_HUB_PATH` | frontend | `/ReactiveOrbHub` | Path of the hub |
| `VITE_SERVICE_NAME` | frontend | `resource-service` | Name written on the core |
| `REACTIVE_ORB_API` | frontend dev server | `http://localhost:5031` | Where the dev proxy forwards calls |

See [src/ReactiveOrb.Sphere/.env.example](src/ReactiveOrb.Sphere/.env.example) for the frontend settings.

> **Security note.** WART broadcasts request and response details. The demo token endpoint hands a token to anyone, which is fine on your machine but not in production: there, set your own `ReactiveOrb:JwtKey` (user secrets or a key vault), turn `DemoTokens` off and issue tokens from your identity provider. Read the [WART security checklist](https://engineering87.github.io/WART/guide/security.html).

## Development

```bash
# Backend: build and run the tests (unit + end-to-end SignalR tests)
dotnet test --solution src/ReactiveOrb.slnx

# Frontend: lint, type-check, unit tests and production build
cd src/ReactiveOrb.Sphere
npm run lint
npm run typecheck
npm test
npm run build
```

The solution [src/ReactiveOrb.slnx](src/ReactiveOrb.slnx) opens both projects in Visual Studio.

## Tech stack

- **Backend**: .NET 10, ASP.NET Core Minimal APIs, [WART](https://github.com/engineering87/WART) 8, SignalR, OpenAPI + [Scalar](https://scalar.com/), xUnit v3.
- **Frontend**: React 19, TypeScript, Vite 8, [React Three Fiber](https://r3f.docs.pmnd.rs/) 9, drei, postprocessing, three.js, Zustand, `@microsoft/signalr`, Vitest, ESLint 10.

### Contributing

Thank you for considering to help out with the source code!
If you'd like to contribute, please fork, fix, commit and send a pull request for the maintainers to review and merge into the main code base.

**Getting started with Git and GitHub**

- [Setting up Git](https://docs.github.com/en/get-started/getting-started-with-git/set-up-git)
- [Fork the repository](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo)
- [Open an issue](https://github.com/engineering87/reactive-orb/issues) if you encounter a bug or have a suggestion for improvements/features

### License

ReactiveOrb source code is available under MIT License, see license in the source.

### Contact

Please contact at francesco.delre[at]protonmail.com for any details.
