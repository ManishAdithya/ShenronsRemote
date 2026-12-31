// Jade glass: an analytic "studio" is reflected and refracted in the fragment
// shader, so the pad's ring stays crisp and cheap without a transmission pass.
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
varying vec3 vN, vP, vQ;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  vec3 n = normal;
  vQ = position;
  vec4 w = modelMatrix * vec4(p, 1.);
  vP = w.xyz;
  vN = mat3(modelMatrix) * n;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const fragment = /* glsl */`
uniform float uTime, uAlpha, uGlow, uBack;
uniform vec3 uDeep, uMid, uTip;
varying vec3 vN, vP, vQ;
varying vec2 vUv;
${studio}
void main() {
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
  vec3 v = normalize(cameraPosition - vP);
  float nv = clamp(dot(n, v), 0., 1.);
  float fres = .05 + .95 * pow(1. - nv, 4.5);
  float rim = pow(1. - nv, 2.4);
  vec3 r = reflect(-v, n);
  vec3 f1 = refract(-v, n, .69), f2 = refract(-v, n, .655);
  vec3 through = vec3(studioLight(f2).r, studioLight(f1).g, studioLight(f1 * vec3(1., .94, 1.03)).b);

  // Folded light trapped inside the volume.
  vec3 q = vQ * vec3(4.2, 4.2, 3.4);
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
  col += uTip * uGlow * (.12 + rim);
  float alpha = clamp(uAlpha * (.7 + .5 * rim + caustic * .14), 0., 1.);
  if (uBack > .5) { col *= .3; alpha *= .9; }
  gl_FragColor = vec4(col, alpha);
}`

export function jade({ back = false, alpha = 1, glow = 0,
  deep = '#00170f', mid = '#04744a', tip = '#5dffb4' } = {}) {
  const uniforms = {
    uTime: clock, uAlpha: { value: alpha }, uGlow: { value: glow },
    uBack: { value: back ? 1 : 0 },
    uDeep: { value: new THREE.Color(deep) }, uMid: { value: new THREE.Color(mid) }, uTip: { value: new THREE.Color(tip) },
  }
  return new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment,
    transparent: true, depthWrite: !back, side: back ? THREE.BackSide : THREE.FrontSide,
  })
}

// Sample screen images half a mip level sharper than the default, so small text stays readable.
// `swap` adds a second screen that wipes in from the bottom edge.
export function crisp(material, swap) {
  if (swap) material.customProgramCacheKey = () => 'swap'
  material.onBeforeCompile = shader => {
    if (swap) {
      Object.assign(shader.uniforms, swap)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uNext; uniform float uMix;')
        .replace('#include <emissivemap_fragment>', `
          float edge = uMix * 1.16 - .08, up = vEmissiveMapUv.y + sin(vEmissiveMapUv.x * 3.1416) * -.035;
          float over = 1. - smoothstep(edge - .012, edge + .012, up);
          vec2 slide = vec2(0., (1. - uMix) * .1);
          vec3 seen = mix(texture2D(emissiveMap, vEmissiveMapUv, -.6).rgb * (1. - uMix * .55), texture2D(uNext, vEmissiveMapUv + slide, -.6).rgb, over);
          seen += vec3(.12, 1., .55) * exp(-abs(up - edge) * 85.) * sin(uMix * 3.1416) * 1.5;
          totalEmissiveRadiance *= seen;`)
      return
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <emissivemap_fragment>', THREE.ShaderChunk.emissivemap_fragment.replace('vEmissiveMapUv )', 'vEmissiveMapUv, -.6 )'))
      .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('vMapUv )', 'vMapUv, -.6 )'))
  }
  return material
}

// Front glass of a television: only the studio's reflection, added over the picture.
export function sheen(strength = .1) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: clock }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP, vN; void main(){ vec4 w = modelMatrix * vec4(position,1.); vP = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime; varying vec3 vP, vN; ${studio}
      void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float f = .35 + 2.4 * pow(1. - clamp(dot(n, v), 0., 1.), 3.);
      float t = sin(uTime * .16) * .4; vec3 r = reflect(-v, n); r.xz = mat2(cos(t), sin(t), -sin(t), cos(t)) * r.xz;
      gl_FragColor = vec4(studioLight(r) * f * ${strength.toFixed(3)}, 1.); }`,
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
