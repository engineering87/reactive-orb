<h1 align="center">ReactiveOrb</h1>

<p align="center">
  A live hologram of a microservice. Every HTTP call it receives is drawn as it happens.
</p>

<p align="center">
  <a href="https://github.com/engineering87/reactive-orb/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/engineering87/reactive-orb/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://opensource.org/licenses/MIT"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg"></a>
  <img alt=".NET 10" src="https://img.shields.io/badge/.NET-10-512BD4">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB">
  <a href="https://github.com/engineering87/reactive-orb/issues"><img alt="issues" src="https://img.shields.io/github/issues/engineering87/reactive-orb"></a>
  <a href="https://github.com/engineering87/reactive-orb"><img alt="stars" src="https://img.shields.io/github/stars/engineering87/reactive-orb?style=social"></a>
</p>

<p align="center">
  <img src="docs/reactive-orb.gif" alt="ReactiveOrb: request and response beams travel between the endpoints and the core of the service while the event stream fills up" width="960">
</p>

Logs tell you what a service did. ReactiveOrb shows it. An ASP.NET Core API publishes each call it serves through [WART](https://github.com/engineering87/WART) and SignalR, and a React Three Fiber scene turns that stream into a holographic display: the service is the sphere in the middle, its endpoints sit on the ring around it, and every request travels in, gets processed and travels back out with its status code.

It started as a WART demo and grew into a small, complete reference for wiring server-side API events into a real-time 3D front end.

## Reading the display

Each endpoint of the service owns a port on the outer ring, labelled with its route template, its call count and the status of its last call. The ports come from the service's own OpenAPI document, so the ring shows the real API from the first second, and calls to `/api/resources/42` and `/api/resources/7` both land on `/resources/{id}`. If a client calls a route the document does not list, a new port appears for it, up to twelve; past that, new routes share a single *other* port.

A call plays out in about a second. A beam leaves the port in the colour of the HTTP method and strikes the sphere, sending a ripple across its grid. The response beam then returns to the port in the colour of the outcome:

| Request | Colour | | Response | Colour |
| --- | --- | --- | --- | --- |
| `GET` | blue | | `1xx`–`3xx` | green |
| `POST` | green | | `4xx` | amber |
| `PUT` | amber | | `5xx` | red |
| `PATCH` | violet | | | |
| `DELETE` | rose | | | |

The inner rings work as instruments. The segmented arc is a load gauge: it fills with traffic, turns amber when the service is busy and red when calls start failing. Failed calls also make the hologram flicker, harder for a `5xx` than for a `4xx`. The side panels show the same traffic as numbers: calls per second over the last minute, the error rate, a count per method, and the raw event stream as it arrives from the hub.

## Quick start

### With Docker

One command, nothing else to install:

```bash
docker compose up --build
```

Open <http://localhost:8080>. The image runs the API in the `Demo` environment and serves the built front end from the same origin: demo tokens are on, and the hub is signed with a random key generated at each start.

### From source

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download) and [Node.js](https://nodejs.org/) 22.12 or later.

Start the API on port `5031`:

```bash
dotnet run --project src/ReactiveOrb
```

Then the front end on port `50893`, in a second terminal:

```bash
cd src/ReactiveOrb.Sphere
npm install
npm run dev
```

Open <http://localhost:50893>. The Vite dev server proxies `/api`, `/auth`, `/health`, the OpenAPI document and the hub to the API, so there is no CORS or certificate setup. The `https` launch profile of the API also listens on port 5031, so the front end works with either profile.

If the API is not running, the top bar shows *API offline*, the dock is disabled and the page keeps retrying; it connects as soon as the API is up.

No backend at hand? Open <http://localhost:50893/?mode=demo>, or pick **Demo** in the top bar. The traffic is then simulated in the browser.

## Generating traffic

The dock at the bottom fires single calls. The same actions are on the keyboard:

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| <kbd>G</kbd> | `GET` | <kbd>X</kbd> | chaos call (random status code) |
| <kbd>P</kbd> | `POST` | <kbd>T</kbd> | start or stop the traffic generator |
| <kbd>U</kbd> | `PUT` | <kbd>M</kbd> | switch between *Live API* and *Demo* |
| <kbd>A</kbd> | `PATCH` | | |
| <kbd>D</kbd> | `DELETE` | | |

The display does not care who the caller is. Any client of the API shows up, so you can also use [ReactiveOrb.http](src/ReactiveOrb/ReactiveOrb.http), the Scalar UI at <http://localhost:5031/scalar> (Development only), or a terminal:

```bash
curl -X POST http://localhost:5031/api/resources -H "Content-Type: application/json" -d '{"name":"Pulsar"}'
curl -X POST http://localhost:5031/api/resources/chaos
```

## How it works

```mermaid
flowchart LR
    client["Any HTTP client<br/>(dock, curl, Scalar)"] -->|REST call| api["ASP.NET Core API<br/>Minimal APIs + WART"]
    api -->|"event: method, path, status"| hub["SignalR hub<br/>/ReactiveOrbHub, JWT"]
    hub -->|Send| ui["React Three Fiber<br/>holographic display"]
```

**API** ([src/ReactiveOrb](src/ReactiveOrb)). A Minimal API over an in-memory `resources` collection. The endpoint group calls `UseWart()`, so WART captures every request with its method, path and status code and broadcasts it on `/ReactiveOrbHub`. The hub accepts JWT bearer tokens only; in Development, `POST /auth/token` hands out viewer tokens that expire after an hour. An endpoint filter copies the status code of typed results onto the response before WART reads it, so a `404` or a `500` is reported as such.

**Front end** ([src/ReactiveOrb.Sphere](src/ReactiveOrb.Sphere)). React 19 and TypeScript, built with Vite. It fetches a token, connects to the hub and reconnects on its own if the API restarts. Once connected, it reads the service's OpenAPI document and lays out one port per operation. When operations carry the `x-wart: true` extension, only those are drawn: the ReactiveOrb API sets it on the endpoints it broadcasts, and an API without it gets a port for every operation. Each event is matched to the template of its port (`/users/alice` lands on `/users/{userName}`), recorded in a Zustand store for the panels, and queued as a call for the scene. This API maps its document in Development and in the Docker image only; a service that publishes none still works: its ports are discovered from the traffic, with numeric and GUID segments read as `{id}`. WART reports a call once it has completed, so the scene replays its lifecycle (request, processing, response) instead of guessing at timing.

**Scene.** The sphere, rings and beams are custom GLSL shaders with additive blending and bloom. The state they read (load, the calls in flight, error flicker) lives in a plain mutable object that `useFrame` reads on every frame, so a burst of events never re-renders a React component. The camera is framed into the space the side panels leave free. With `prefers-reduced-motion`, the hologram stops rotating, ignores the pointer and no longer flickers on errors; the beams still travel, since they are the data.

## API

| Endpoint | Behaviour |
| --- | --- |
| `GET /api/resources` | Lists the resources |
| `GET /api/resources/{id}` | Returns one resource, `404` if it does not exist |
| `POST /api/resources` | Creates a resource: `201`, `400` for an invalid payload, `409` once the store holds 500 resources |
| `PUT /api/resources/{id}` | Replaces a resource: `200`, `400` for an invalid payload, `404` if it does not exist |
| `PATCH /api/resources/{id}` | Updates the fields it is given: `200`, `400` for a blank or invalid field, `404` if it does not exist |
| `DELETE /api/resources/{id}` | Deletes a resource: `204`, or `404` |
| `POST /api/resources/chaos` | Answers with a random status code, to show failures |
| `POST /auth/token` | Issues a viewer token for the hub (development only, not broadcast) |
| `GET /health` | Health check (not broadcast) |

A resource has a `name` (required, up to 64 characters), a `mood` (`calm`, `curious`, `excited`, `playful` or `dreamy`; picked for you when omitted) and an `energy` from 0 to 100.

## Configuration

| Setting | Read by | Default | Purpose |
| --- | --- | --- | --- |
| `ReactiveOrb:JwtKey` | API | set in `appsettings.Development.json`; random at each start in `Demo`; none otherwise, and the API refuses to start | HMAC key, at least 32 bytes, that signs hub tokens |
| `ReactiveOrb:DemoTokens:Enabled` | API | `false`; `true` in `appsettings.Development.json` and `appsettings.Demo.json` | Exposes `POST /auth/token`, in Development and Demo only |
| `ReactiveOrb:HubName` | API | `ReactiveOrbHub` | Path of the SignalR hub |
| `ReactiveOrb:AllowedOrigins` | API | none; the http and https `localhost:50893` origins in Development | Origins allowed to call the API directly |
| `VITE_API_URL` | front end | same origin | API base URL when it is not proxied |
| `VITE_HUB_PATH` | front end | `/ReactiveOrbHub` | Path of the hub |
| `VITE_OPENAPI_PATH` | front end | `/openapi/v1.json` | OpenAPI document whose operations become the ports |
| `VITE_SERVICE_NAME` | front end | `resource-service` | Name shown under the core |
| `REACTIVE_ORB_API` | dev server | `http://localhost:5031` | Target of the dev proxy |

Front-end settings are documented in [src/ReactiveOrb.Sphere/.env.example](src/ReactiveOrb.Sphere/.env.example).

### Before exposing it

WART broadcasts request details, including the caller's IP address, to every client of the hub, and in Development and in the Docker image (the `Demo` environment) the demo token endpoint gives a token to anyone who asks. That is fine on a laptop. In any other environment the token endpoint is never mapped and the API does not start until it has a key of its own: set `ReactiveOrb:JwtKey` from user secrets (`dotnet user-secrets set ReactiveOrb:JwtKey <key>` in `src/ReactiveOrb`), an environment variable (`ReactiveOrb__JwtKey`) or a key vault, list the origins of your front end in `ReactiveOrb:AllowedOrigins` (not needed when the API serves it, as the image does), and issue tokens from your identity provider. The image switches to a real deployment with `ASPNETCORE_ENVIRONMENT=Production` and `ReactiveOrb__JwtKey`. The [WART security checklist](https://engineering87.github.io/WART/guide/security.html) covers the rest.

## Development

```bash
# API: unit tests and end-to-end SignalR tests
dotnet test --solution src/ReactiveOrb.slnx

# Front end
cd src/ReactiveOrb.Sphere
npm run lint
npm run typecheck
npm test
npm run build
```

[src/ReactiveOrb.slnx](src/ReactiveOrb.slnx) opens both projects in Visual Studio (the front end needs the *JavaScript and TypeScript* workload): set *ReactiveOrb.API* and *ReactiveOrb.Sphere* as multiple startup projects. CI runs the tests, the linter and the production build on every push and pull request, builds the Docker image and smoke-tests it, and Dependabot proposes updates for NuGet, npm and GitHub Actions.

### Stack

| Layer | Packages |
| --- | --- |
| API | .NET 10 (LTS), ASP.NET Core Minimal APIs, WART-Core 8, SignalR, OpenAPI with Scalar |
| Front end | React 19, TypeScript 6, Vite 8, Zustand 5, `@microsoft/signalr` 11 |
| 3D | three.js r187, React Three Fiber 9, drei 10, postprocessing |
| Tests and tooling | xUnit v3 on Microsoft Testing Platform, Vitest 5, ESLint 10 |

## Contributing

Contributions are welcome. Fork the repository, make your change on a branch and open a pull request. For bugs and ideas, [open an issue](https://github.com/engineering87/reactive-orb/issues).

New to the workflow? GitHub's guides on [setting up Git](https://docs.github.com/en/get-started/getting-started-with-git/set-up-git) and [forking a repository](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo) cover the basics.

## License

ReactiveOrb is released under the [MIT License](LICENSE).

## Contact

For questions, write to francesco.delre[at]protonmail.com.
