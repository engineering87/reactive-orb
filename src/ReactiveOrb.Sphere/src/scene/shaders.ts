/**
 * GLSL sources of the scene.
 * Simplex noise: Ashima Arts / Stefan Gustavson (MIT), https://github.com/ashima/webgl-noise
 */
export const simplexNoise = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

/** Maximum number of impact waves drawn on the shell at once. */
export const MAX_IMPACTS = 8;

/** Shared vertex shader: uv, view-space normal and position, object-space position. */
export const holoVertexShader = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vPosition;

void main() {
  vUv = uv;
  vPosition = position;
  vNormal = normalize(normalMatrix * normal);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vViewPosition = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const gridLine = /* glsl */ `
// Anti-aliased grid line: 1 on the line, fading to 0 within about one pixel.
float gridLine(float x, float widthPx) {
  float d = abs(fract(x - 0.5) - 0.5) / max(fwidth(x), 1e-5);
  return 1.0 - smoothstep(widthPx * 0.5, widthPx * 0.5 + 1.0, d);
}
`;

/**
 * The holographic shell: a perfect sphere drawn as light. Fresnel rim, a rotating
 * latitude/longitude grid, a scanning band, and waves where the requests hit.
 */
export const shellFragmentShader = /* glsl */ `
uniform float uTime;
uniform float uEnergy;
uniform float uGlitch;
uniform float uSpin;
uniform vec3 uColor;
uniform vec3 uErrorColor;
uniform vec3 uImpactDir[${MAX_IMPACTS}];
uniform float uImpactAge[${MAX_IMPACTS}];
uniform vec3 uImpactColor[${MAX_IMPACTS}];

varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vPosition;

${gridLine}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewPosition);
  float facing = abs(dot(N, V));
  float fresnel = pow(1.0 - facing, 2.4);
  float side = gl_FrontFacing ? 1.0 : 0.2;

  vec3 p = normalize(vPosition);

  // The grid spins around the vertical axis; the sphere itself never moves.
  float c = cos(uSpin);
  float s = sin(uSpin);
  vec3 q = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  float lat = asin(clamp(q.y, -1.0, 1.0));
  float lon = atan(q.z, q.x);
  float step15 = 3.14159265 / 12.0;
  float latitude = gridLine(lat / step15, 1.1);
  float longitude = gridLine(lon / step15, 1.1) * smoothstep(0.0, 0.35, cos(lat));
  float equator = gridLine(lat / 3.14159265 + 0.5, 2.0);
  float grid = max(max(latitude, longitude) * 0.45, equator * 0.8);

  // A scanning band sweeping up and down.
  float scanY = sin(uTime * 0.55) * 0.95;
  float scan = exp(-pow((p.y - scanY) * 16.0, 2.0));

  vec3 color = uColor * (0.012 + fresnel * (0.85 + uEnergy * 0.5));
  color += uColor * grid * (0.5 + uEnergy * 0.3) * (0.55 + 0.6 * fresnel);
  color += uColor * scan * (0.14 + 0.4 * fresnel);

  // Impact waves: a bright spot where the request lands and a ring spreading from it.
  for (int i = 0; i < ${MAX_IMPACTS}; i++) {
    float age = uImpactAge[i];
    if (age < 0.0) continue;
    float angle = acos(clamp(dot(p, uImpactDir[i]), -1.0, 1.0));
    float fade = pow(max(0.0, 1.0 - age / 0.9), 2.0);
    float ring = exp(-pow((angle - age * 2.6) * 11.0, 2.0)) * fade;
    float spot = exp(-angle * angle * 28.0) * max(0.0, 1.0 - age * 3.0);
    color += uImpactColor[i] * (ring * (1.1 + grid * 1.5) + spot * 2.2);
  }

  // Errors: the hologram flickers red.
  float flicker = step(0.45, fract(q.y * 26.0 + uTime * 14.0));
  color = mix(color, uErrorColor * (0.25 + fresnel * 1.4) * (0.6 + flicker * 0.8), uGlitch * 0.65);

  gl_FragColor = vec4(color * side, 1.0);
}
`;

/** The core: a ball of slowly churning plasma inside the shell, brighter under load. */
export const coreFragmentShader = /* glsl */ `
uniform float uTime;
uniform float uEnergy;
uniform float uGlitch;
uniform vec3 uColor;
uniform vec3 uTint;
uniform vec3 uErrorColor;

varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vPosition;

${simplexNoise}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewPosition);
  float facing = max(dot(N, V), 0.0);

  vec3 p = normalize(vPosition);
  float t = uTime * (0.25 + uEnergy * 0.4);
  float plasma = snoise(p * 2.2 + vec3(t, -t * 0.7, t * 0.4)) * 0.5 + 0.5;
  plasma += 0.5 * (snoise(p * 5.0 - vec3(t * 1.4)) * 0.5 + 0.5);
  plasma /= 1.5;

  vec3 tint = mix(uColor, uTint, 0.55);
  vec3 color = tint * (0.12 + pow(facing, 1.5) * (0.3 + uEnergy * 0.7)) * (0.5 + plasma * 0.9);
  color += vec3(1.0) * pow(facing, 8.0) * (0.06 + uEnergy * 0.3);
  color = mix(color, uErrorColor * (0.5 + plasma), uGlitch * 0.5);

  gl_FragColor = vec4(color, 1.0);
}
`;

/** Soft glow around the shell, rendered on back faces. */
export const auraFragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;

varying vec3 vNormal;
varying vec3 vViewPosition;

void main() {
  // Back faces: -facing is 1 at the centre and 0 at the edge of the halo.
  float facing = dot(normalize(vNormal), normalize(vViewPosition));
  float glow = pow(clamp(-facing, 0.0, 1.0), 2.6) * 1.2;
  gl_FragColor = vec4(uColor * glow * uIntensity, 1.0);
}
`;

/**
 * The HUD: concentric rings drawn procedurally on a square facing the camera.
 * Distances are in world units: the square spans uSize.
 */
export const hudFragmentShader = /* glsl */ `
uniform float uTime;
uniform float uEnergy;
uniform float uGlitch;
uniform float uLoad;
uniform float uErrorRate;
uniform float uSize;
uniform float uPortRadius;
uniform vec3 uColor;
uniform vec3 uWarnColor;
uniform vec3 uErrorColor;

varying vec2 vUv;

const float TAU = 6.28318530718;

// 1 inside a ring of the given radius and width, anti-aliased.
float ring(float r, float radius, float width, float aa) {
  return 1.0 - smoothstep(width * 0.5, width * 0.5 + aa, abs(r - radius));
}

// 1 inside the angular windows of a repeating pattern: 'count' segments, 'duty' lit.
float segments(float turn, float count, float duty, float aaTurn) {
  float x = fract(turn * count);
  float aa = aaTurn * count;
  return smoothstep(0.0, aa, x) * (1.0 - smoothstep(duty - aa, duty, x));
}

void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float r = length(p);
  float aa = length(fwidth(p)) * 0.75;
  float aaTurn = aa / (TAU * max(r, 0.001));
  // 0 at the top, growing clockwise.
  float turn = fract(0.25 - atan(p.y, p.x) / TAU);

  float speed = 1.0 + uEnergy * 1.5;
  float light = 0.0;

  // Inner fine ring.
  light += ring(r, 1.8, 0.006, aa) * 0.5;

  // Dashed ring, slowly turning clockwise.
  light += ring(r, 1.93, 0.03, aa) * segments(turn - uTime * 0.015 * speed, 72.0, 0.55, aaTurn) * 0.55;

  // Tick marks: every 3 degrees, a longer one every 30.
  float tickIndex = turn * 120.0;
  float tick = 1.0 - smoothstep(0.0, aaTurn * 120.0 * 1.2, abs(fract(tickIndex + 0.5) - 0.5));
  float major = 1.0 - step(0.5, abs(mod(floor(tickIndex + 0.5), 10.0)));
  float tickBand = step(2.06, r) * step(r, mix(2.13, 2.22, major));
  light += tick * tickBand * mix(0.35, 0.8, major);

  // Load gauge: a track and an arc filling clockwise from the top.
  float gauge = ring(r, 2.34, 0.05, aa);
  float filled = 1.0 - smoothstep(uLoad - aaTurn, uLoad, turn);
  vec3 gaugeColor = mix(uColor, uWarnColor, smoothstep(0.55, 0.85, uLoad));
  gaugeColor = mix(gaugeColor, uErrorColor, clamp(uErrorRate * 2.0, 0.0, 1.0));

  // Three long arcs turning counter-clockwise.
  light += ring(r, 2.55, 0.022, aa) * segments(turn + uTime * 0.022 * speed, 3.0, 0.7, aaTurn) * 0.7;
  // Short fast arcs just outside.
  light += ring(r, 2.65, 0.012, aa) * segments(turn - uTime * 0.05 * speed, 8.0, 0.18, aaTurn) * 0.6;

  // Port ring.
  light += ring(r, uPortRadius, 0.008, aa) * 0.55;
  light += ring(r, uPortRadius + 0.08, 0.004, aa) * 0.25;

  // Radar sweep between the gauge and the port ring.
  float sweep = pow(fract(turn - uTime * 0.11), 10.0);
  light += sweep * step(2.42, r) * step(r, uPortRadius - 0.04) * 0.12;

  // Faint disc behind it all.
  light += smoothstep(uPortRadius + 0.3, 1.6, r) * step(1.6, r) * 0.015;

  vec3 color = uColor * light;
  color += gaugeColor * gauge * mix(0.12, 1.1, filled);
  color = mix(color, uErrorColor * light * 1.2, uGlitch * 0.5);

  gl_FragColor = vec4(color, 1.0);
}
`;

/**
 * A call travelling along a straight path: a bright head with a fading tail.
 * The quad spans the path along x; uHead is the head's position, 0..1.
 */
export const beamFragmentShader = /* glsl */ `
uniform float uHead;
uniform float uOpacity;
uniform vec3 uColor;

varying vec2 vUv;

void main() {
  float x = vUv.x;
  float y = abs(vUv.y - 0.5) * 2.0;
  float tail = smoothstep(uHead - 0.45, uHead, x) * step(x, uHead);
  float head = exp(-pow((x - uHead) * 22.0, 2.0));
  float core = exp(-y * y * 18.0);
  float halo = exp(-y * y * 3.0) * 0.35;
  float intensity = (tail * 0.8 + head * 2.2) * (core + halo);
  gl_FragColor = vec4(uColor * intensity * uOpacity, 1.0);
}
`;

/** A dim holographic floor: a fading grid with a soft glow in the middle. */
export const backdropFragmentShader = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;

varying vec2 vUv;

${gridLine}

void main() {
  vec2 p = (vUv - 0.5) * 40.0;
  float r = length(p);
  float grid = max(gridLine(p.x, 1.0), gridLine(p.y, 1.0));
  float fine = max(gridLine(p.x * 4.0, 1.0), gridLine(p.y * 4.0, 1.0));
  float falloff = exp(-r * r / 90.0);

  vec3 color = vec3(0.004, 0.012, 0.022);
  color += uColor * (grid * 0.016 + fine * 0.004) * falloff;
  color += uColor * 0.022 * exp(-r * r / 30.0);

  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;
