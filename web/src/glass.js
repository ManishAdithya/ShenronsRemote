// Jade glass: an analytic "studio" is reflected and refracted in the fragment
// shader, so the dragon stays crisp and cheap without a transmission pass.
import * as THREE from 'three'

export const clock = { value: 0 }
export const charge = { value: 0 } // travelling pulse, 0..1 along the body

export const studio = /* glsl */`
float box(vec3 d, vec3 n, vec3 t, vec2 size, float soft) {
  float k = dot(d, n);
  if (k <= .02) return 0.;
  vec3 b = cross(n, t);
  vec2 p = vec2(dot(d, t), dot(d, b)) / k;
  vec2 q = smoothstep(size + soft, size - soft * .4, abs(p));
  return q.x * q.y;
}
vec3 studioLight(vec3 d) {
  vec3 c = mix(vec3(.001, .008, .006), vec3(.004, .05, .032), smoothstep(-.2, .9, d.y));
  c += vec3(.9, 1., .95) * 2.6 * box(d, normalize(vec3(-.65, .62, .45)), normalize(vec3(.55, 0., .8)), vec2(.62, .16), .14);
  c += vec3(.55, 1., .8) * 3.2 * box(d, normalize(vec3(.9, .25, -.3)), vec3(0., 1., 0.), vec2(1.1, .07), .08);
  c += vec3(.35, 1., .7) * 2.2 * box(d, normalize(vec3(-.9, -.05, -.45)), vec3(0., 1., 0.), vec2(1.4, .1), .12);
  c += vec3(1., .9, .55) * 1.5 * box(d, normalize(vec3(.35, .8, .5)), normalize(vec3(1., 0., -.4)), vec2(.5, .05), .06);
  c += vec3(.05, .55, .32) * smoothstep(.0, -.55, d.y) * .55;
  return c;
}`

const vertex = /* glsl */`
#ifdef BEND
uniform sampler2D uSpine;
uniform float uCount;
attribute float along;
attribute vec3 lean;   // normal in section space: side, up, forward
vec4 spine(float row, float x) {
  float f = clamp(x, 0., 1.) * (uCount - 1.);
  float i = floor(f);
  vec4 a = texelFetch(uSpine, ivec2(int(i), int(row)), 0);
  vec4 b = texelFetch(uSpine, ivec2(int(min(i + 1., uCount - 1.)), int(row)), 0);
  return mix(a, b, f - i);
}
#endif
varying vec3 vN, vP, vQ;
varying vec2 vUv;
varying float vS;
void main() {
  vUv = uv;
  #ifdef BEND
    vS = along;
    vec4 c = spine(0., along);
    vec3 up = normalize(spine(1., along).xyz);
    vec3 side = normalize(spine(2., along).xyz);
    vec3 fwd = cross(side, up);
    vec3 p = c.xyz + side * position.x + up * position.y - fwd * position.z;
    vec3 n = side * lean.x + up * lean.y - fwd * lean.z;
    vQ = vec3(position.xy, along);
  #else
    vS = 0.;
    vec3 p = position;
    vec3 n = normal;
    vQ = position;
  #endif
  vec4 w = modelMatrix * vec4(p, 1.);
  vP = w.xyz;
  vN = mat3(modelMatrix) * n;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const fragment = /* glsl */`
uniform float uTime, uAlpha, uGlow, uScales, uCharge, uBack;
uniform vec3 uDeep, uMid, uTip;
varying vec3 vN, vP, vQ;
varying vec2 vUv;
varying float vS;
${studio}
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
// Overlapping fish-scale relief. Returns a tangent-space tilt and an edge mask.
vec3 scales(vec2 p) {
  vec3 best = vec3(0.);
  float top = -1.;
  for (int j = 0; j < 3; j++) {
    float row = floor(p.x) + float(j) - 1.;
    float shift = mod(row, 2.) * .5;
    vec2 q = vec2(p.x - row, fract(p.y + shift) - .5);
    float r = length(vec2(q.x * .62, q.y * 1.12));
    if (r < .62 && row > top && q.x > -.05) {
      top = row;
      best = vec3(q * vec2(.7, 1.) * r * 2.2, smoothstep(.5, .61, r));
    }
  }
  return best;
}
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
  vec3 v = normalize(cameraPosition - vP);
  float edge = 0.;
  #ifdef BEND
    float taper = smoothstep(.0, .06, vS) * smoothstep(1., .82, vS);
    vec3 tx = normalize(dFdx(vP) + 1e-6), ty = normalize(dFdy(vP) + 1e-6);
    if (uScales > 0.) {
      vec3 s = scales(vec2(vUv.x, vUv.y));
      vec3 t = normalize(cross(n, vec3(.13, 1., .21)));
      vec3 b = cross(n, t);
      float side = smoothstep(.12, .5, abs(n.y) * -1. + 1.);
      n = normalize(n + (t * s.x + b * s.y) * uScales * taper * side);
      edge = s.z * taper * side * uScales;
    }
  #endif
  float nv = clamp(dot(n, v), 0., 1.);
  float fres = .05 + .95 * pow(1. - nv, 4.5);
  float rim = pow(1. - nv, 2.4);
  vec3 r = reflect(-v, n);
  vec3 f1 = refract(-v, n, .69), f2 = refract(-v, n, .655);
  vec3 through = vec3(studioLight(f2).r, studioLight(f1).g, studioLight(f1 * vec3(1., .94, 1.03)).b);

  // Folded light trapped inside the volume.
  vec3 q = vQ * vec3(3.1, 3.4, 62.);
  #ifndef BEND
    q = vQ * vec3(4.2, 4.2, 3.4);
  #endif
  float flow = uTime * .32;
  float a = sin(q.z * .55 + sin(q.y * 2.1 + flow * 1.7) * 1.5 + n.x * 2.4 - flow * 2.);
  float b2 = sin(q.z * .31 - q.y * 2.7 + sin(q.x * 3. - flow) * 1.8 + n.y * 2. + flow);
  float caustic = pow(1. - abs(a), 6.) * .75 + pow(1. - abs(b2), 9.);
  float pool = .5 + .5 * sin(q.z * .17 + n.z * 1.7 - flow * .7);

  // Thick, dark stone that only opens up where light passes through it.
  float lit = smoothstep(-.55, .95, dot(n, normalize(vec3(-.45, .72, .52))));
  float form = .06 + 1.05 * pow(lit, 2.6);
  vec3 col = mix(uDeep, uMid, clamp(pool * .5 + caustic * .5, 0., 1.) * form);
  col += through * uMid * .75;
  col += caustic * mix(uTip, vec3(1., .9, .42), pool * .45) * (.05 + .55 * pool * pool) * (.2 + nv) * (.3 + form);
  col += studioLight(r) * (fres * 1.5 + .1);
  col += uTip * pow(1. - nv, 4.) * (.16 + .95 * lit);
  col = mix(col, uDeep * .35, edge * .72);
  col += uTip * edge * rim * .8;

  float pulse = 0.;
  #ifdef BEND
    float d = vS - uCharge;
    pulse = exp(-d * d * 420.) * step(.001, uCharge) * step(uCharge, .999);
  #endif
  col += vec3(.45, 1., .72) * pulse * 3.4;
  col += uTip * uGlow * (.12 + rim);
  float alpha = clamp(uAlpha * (.7 + .5 * rim + caustic * .14) + pulse, 0., 1.);
  if (uBack > .5) { col *= .3; alpha *= .9; }
  gl_FragColor = vec4(col, alpha);
}`

export function jade({ bend = null, back = false, scales = 0, alpha = 1, glow = 0,
  deep = '#00170f', mid = '#04744a', tip = '#5dffb4' } = {}) {
  const uniforms = {
    uTime: clock, uCharge: charge, uAlpha: { value: alpha }, uGlow: { value: glow }, uScales: { value: scales },
    uBack: { value: back ? 1 : 0 },
    uDeep: { value: new THREE.Color(deep) }, uMid: { value: new THREE.Color(mid) }, uTip: { value: new THREE.Color(tip) },
  }
  if (bend) { uniforms.uSpine = bend.texture; uniforms.uCount = { value: bend.count } }
  return new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment, defines: bend ? { BEND: 1 } : {},
    transparent: true, depthWrite: !back, side: back ? THREE.BackSide : THREE.FrontSide,
  })
}

// Same studio as real geometry, prefiltered for the physically based materials.
export function environment(renderer) {
  const room = new THREE.Scene()
  room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; ${studio} void main(){ gl_FragColor = vec4(studioLight(normalize(d)) * 2.1, 1.); }`,
  })))
  const pmrem = new THREE.PMREMGenerator(renderer)
  const map = pmrem.fromScene(room, .012).texture
  pmrem.dispose()
  return map
}
