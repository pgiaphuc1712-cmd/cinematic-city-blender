/** HDR pipeline: MSAA scene -> ambient occlusion -> sun shafts through the haze (ray-marched against the shadow map) -> bloom -> film grade. */
import * as THREE from "three";

const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

const COMMON = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth;
uniform mat4 uProjInv, uCamWorld, uProj;
vec3 viewPos(vec2 uv){ float d=texture2D(tDepth,uv).x; vec4 p=uProjInv*vec4(uv*2.-1., d*2.-1., 1.); return p.xyz/p.w; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;

const AO = `${COMMON}
uniform vec2 uTexel;
void main(){
  vec3 p=viewPos(vUv);
  if(texture2D(tDepth,vUv).x>.99999){ gl_FragColor=vec4(1.); return; }
  vec3 r=viewPos(vUv+vec2(uTexel.x,0.))-p, l=p-viewPos(vUv-vec2(uTexel.x,0.));
  vec3 u=viewPos(vUv+vec2(0.,uTexel.y))-p, d=p-viewPos(vUv-vec2(0.,uTexel.y));
  vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d));
  float radius=2.6, occ=0., a0=ign(gl_FragCoord.xy)*6.2831;
  float sr=radius*uProj[1][1]/(-p.z)*.5;
  for(int i=0;i<14;i++){
    float t=(float(i)+.5)/14.;
    float a=a0+float(i)*2.39996;
    vec2 off=vec2(cos(a)*uTexel.x/uTexel.y, sin(a))*sr*t;
    vec3 q=viewPos(vUv+off)-p;
    float L=length(q)+1e-4;
    occ+=max(0., dot(n,q/L)-.12) * smoothstep(radius*1.6, radius*.4, L);
  }
  float ao=clamp(1.-occ/14.*2.5,0.,1.);
  gl_FragColor=vec4(ao);
}`;

const VOL = `${COMMON}
#include <packing>
uniform sampler2D tShadow;
uniform mat4 uShadowMatrix;
uniform vec3 uSunDir, uCamPos, uSunCol, uAmbCol;
uniform float uDensity;
uniform int uSteps;
float density(vec3 p){
  float h=exp(-max(p.z,0.)/48.);
  float far=.12+1.7*smoothstep(-70.,240.,p.y);
  float av=1.+.45*smoothstep(46.,8.,abs(p.x+4.));
  return uDensity*h*far*av;
}
void main(){
  float depth=texture2D(tDepth,vUv).x;
  vec3 wp=(uCamWorld*vec4(viewPos(vUv),1.)).xyz;
  vec3 dir=wp-uCamPos; float len=length(dir); dir/=len;
  len=min(len, depth>.99999?900.:1500.);
  float t0=0.;
  if(dir.z<-.001) t0=max(0.,(145.-uCamPos.z)/dir.z);
  float seg=max(len-t0,0.)/float(uSteps);
  float jit=ign(gl_FragCoord.xy);
  float cosT=dot(dir,uSunDir);
  float g=.55;
  float phase=.28+.72*(1.-g*g)/pow(1.+g*g-2.*g*cosT,1.5)*.55;
  vec3 acc=vec3(0.); float T=1.;
  for(int i=0;i<64;i++){
    if(i>=uSteps) break;
    vec3 p=uCamPos+dir*(t0+(float(i)+jit)*seg);
    vec4 sc=uShadowMatrix*vec4(p,1.);
    vec3 s=sc.xyz/sc.w;
    float lit=1.;
    if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.) lit=step(s.z-.0015, unpackRGBAToDepth(texture2D(tShadow,s.xy)));
    float d=density(p)*seg;
    float tr=exp(-d);
    acc+=T*(1.-tr)*(uSunCol*lit*phase+uAmbCol);
    T*=tr;
  }
  gl_FragColor=vec4(acc,T);
}`;

const COMPOSE = `${COMMON}
uniform sampler2D tColor, tAO, tVol;
uniform vec2 uTexel;
uniform float uAO;
void main(){
  float zc=viewPos(vUv).z;
  float ao=0., w=0.; vec4 vol=vec4(0.); float wv=0.;
  for(int x=-2;x<=2;x++) for(int y=-2;y<=2;y++){
    vec2 uv=vUv+vec2(x,y)*uTexel;
    float k=exp(-abs(viewPos(uv).z-zc)*.6)+1e-4;
    ao+=texture2D(tAO,uv).r*k; w+=k;
    float kv=exp(-abs(viewPos(uv).z-zc)*.04)+1e-4;
    vol+=texture2D(tVol,uv)*kv; wv+=kv;
  }
  ao/=w; vol/=wv;
  vec3 c=texture2D(tColor,vUv).rgb;
  float lum=dot(c,vec3(.2126,.7152,.0722));
  c*=mix(1., ao, uAO*(1.-smoothstep(1.,3.,lum)));
  gl_FragColor=vec4(c*vol.a+vol.rgb,1.);
}`;

const DOWN = `precision highp float; varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold;
void main(){
  vec3 c=vec3(0.);
  c+=texture2D(tSrc,vUv+uTexel*vec2(-1,-1)).rgb; c+=texture2D(tSrc,vUv+uTexel*vec2(1,-1)).rgb;
  c+=texture2D(tSrc,vUv+uTexel*vec2(-1,1)).rgb; c+=texture2D(tSrc,vUv+uTexel*vec2(1,1)).rgb;
  c*=.25;
  if(uThreshold>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(l-uThreshold,0.)/max(l,1e-4); }
  gl_FragColor=vec4(c,1.);
}`;

const FINAL = `precision highp float; varying vec2 vUv;
uniform sampler2D tSrc, tB1, tB2, tB3, tB4;
uniform float uExposure, uBloom, uTime, uFade, uSat, uContrast;
uniform vec2 uTexel;
vec3 aces(vec3 v){
  const mat3 i=mat3(.59719,.07600,.02840, .35458,.90834,.13383, .04823,.01566,.83777);
  const mat3 o=mat3(1.60475,-.10208,-.00327, -.53108,1.10813,-.07276, -.07367,-.00605,1.07602);
  v=i*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(o*v,0.,1.);
}
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 d=vUv-.5;
  // whisper of lens fringing toward the corners
  vec2 ca=d*dot(d,d)*.0035;
  vec3 c=vec3(texture2D(tSrc,vUv+ca).r, texture2D(tSrc,vUv).g, texture2D(tSrc,vUv-ca).b);
  // gentle unsharp mask
  vec3 n=(texture2D(tSrc,vUv+vec2(uTexel.x,0)).rgb+texture2D(tSrc,vUv-vec2(uTexel.x,0)).rgb+texture2D(tSrc,vUv+vec2(0,uTexel.y)).rgb+texture2D(tSrc,vUv-vec2(0,uTexel.y)).rgb)*.25;
  c=max(c+(c-n)*.22, c*.6);
  vec3 bloom=texture2D(tB1,vUv).rgb*.4+texture2D(tB2,vUv).rgb*.6+texture2D(tB3,vUv).rgb*.8+texture2D(tB4,vUv).rgb;
  c+=bloom*uBloom;
  c=aces(c*uExposure);
  c=srgb(c);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,uSat);
  c=mix(c, c*c*(3.-2.*c), uContrast);
  // cool shadows, warm highlights
  c+=mix(vec3(-.008,.002,.018), vec3(.018,.006,-.014), smoothstep(.05,.8,l));
  c*=1.-.42*pow(clamp(length(d*vec2(1.05,1.15))*1.35,0.,1.),2.6);
  c+=(h(vUv*vec2(1731.,977.)+fract(uTime))-.5)*.028*(1.-l*.6);
  gl_FragColor=vec4(c*uFade,1.);
}`;

export class Post {
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private scene = new THREE.Scene();
  private main!: THREE.WebGLRenderTarget;
  private ao!: THREE.WebGLRenderTarget;
  private vol!: THREE.WebGLRenderTarget;
  private comp!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  samples = 4;
  mat: Record<"ao" | "vol" | "compose" | "down" | "final", THREE.ShaderMaterial>;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const u = (...names: string[]) => Object.fromEntries(names.map((n) => [n, { value: null as unknown }]));
    const mk = (fragmentShader: string, uniforms: Record<string, { value: unknown }>) =>
      new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    const cam = () => u("tDepth", "uProjInv", "uCamWorld", "uProj", "uTexel");
    this.mat = {
      ao: mk(AO, cam()),
      vol: mk(VOL, { ...cam(), ...u("tShadow", "uShadowMatrix"), uSunDir: { value: new THREE.Vector3() }, uCamPos: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uAmbCol: { value: new THREE.Color() }, uDensity: { value: 0.002 }, uSteps: { value: 40 } }),
      compose: mk(COMPOSE, { ...cam(), ...u("tColor", "tAO", "tVol"), uAO: { value: 0.9 } }),
      down: mk(DOWN, { ...u("tSrc"), uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0 } }),
      final: mk(FINAL, { ...u("tSrc", "tB1", "tB2", "tB3", "tB4"), uExposure: { value: 1 }, uBloom: { value: 0.1 }, uTime: { value: 0 }, uFade: { value: 1 }, uSat: { value: 1 }, uContrast: { value: 0.15 }, uTexel: { value: new THREE.Vector2() } }),
    };
  }

  setSize(w: number, h: number) {
    this.dispose();
    const opt = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) });
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    this.ao = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    this.vol = new THREE.WebGLRenderTarget(hw, hh, opt);
    this.comp = new THREE.WebGLRenderTarget(w, h, opt);
    this.mips = [1, 2, 3, 4].map((i) => new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), opt));
  }

  private pass(m: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight) {
    const R = this.renderer;
    R.setRenderTarget(this.main);
    R.render(scene, camera);
    const { ao, vol, compose, down, final } = this.mat;
    for (const m of [ao, vol, compose]) {
      m.uniforms.tDepth.value = this.main.depthTexture;
      m.uniforms.uProjInv.value = camera.projectionMatrixInverse;
      m.uniforms.uProj.value = camera.projectionMatrix;
      m.uniforms.uCamWorld.value = camera.matrixWorld;
    }
    ao.uniforms.uTexel.value = new THREE.Vector2(1 / this.ao.width, 1 / this.ao.height);
    this.pass(ao, this.ao);
    if (sun.shadow.map) {
      vol.uniforms.tShadow.value = sun.shadow.map.texture;
      vol.uniforms.uShadowMatrix.value = sun.shadow.matrix;
    }
    vol.uniforms.uCamPos.value.copy(camera.position);
    this.pass(vol, this.vol);
    compose.uniforms.tColor.value = this.main.texture;
    compose.uniforms.tAO.value = this.ao.texture;
    compose.uniforms.tVol.value = this.vol.texture;
    compose.uniforms.uTexel.value = new THREE.Vector2(1 / this.ao.width, 1 / this.ao.height);
    this.pass(compose, this.comp);
    let src = this.comp;
    this.mips.forEach((t, i) => {
      down.uniforms.tSrc.value = src.texture;
      down.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      down.uniforms.uThreshold.value = i === 0 ? 1.05 : 0;
      this.pass(down, t);
      src = t;
    });
    final.uniforms.tSrc.value = this.comp.texture;
    this.mips.forEach((t, i) => (final.uniforms[`tB${i + 1}`].value = t.texture));
    final.uniforms.uTexel.value.set(1 / this.comp.width, 1 / this.comp.height);
    this.pass(final, null);
  }

  dispose() {
    this.main?.depthTexture?.dispose();
    [this.main, this.ao, this.vol, this.comp, ...this.mips].forEach((t) => t?.dispose());
  }
}
