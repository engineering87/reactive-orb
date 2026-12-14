# ReactiveOrb.Sphere

The front end of ReactiveOrb: a React 19 + TypeScript app that renders a holographic view of the service with React Three Fiber and listens to the WART SignalR hub. See the [main README](../../README.md) for the full picture.

```bash
npm install
npm run dev        # http://localhost:50893, proxies the API on http://localhost:5031
npm run build      # type-check and production build into dist/
npm run lint
npm test
```

## Layout

| Path | Contents |
| --- | --- |
| `src/scene/` | The 3D scene: holographic core, HUD rings, endpoint ports and call beams, framing, post-processing and the GLSL shaders |
| `src/components/` | The glass HUD: top bar, telemetry, event feed, control dock |
| `src/hooks/` | SignalR connection, traffic generator, keyboard shortcuts |
| `src/lib/` | Event parsing, the OpenAPI catalog and route matching, the call lifecycle and load model, method colours, API calls and the demo simulator |
| `src/store/` | Zustand store with counters, the feed and the calls-per-second timeline |

The state of the core (`src/lib/dynamics.ts`) is mutated outside React and read in `useFrame`, so incoming events never re-render the canvas.
