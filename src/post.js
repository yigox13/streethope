import * as THREE from 'three';
// HDR sahne -> yarı çözünürlük AO + bloom -> film tonu -> zamansal biriktirme ve büyütme -> keskinleştirme.
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const quad = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
export const LEVELS = [1, .88, .77, .67];
export class Post {
  constructor(renderer, camera) {
    this.r = renderer; this.cam = camera;
    this.fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsq.frustumCulled = false; this.fsc = new THREE.Scene(); this.fsc.add(this.fsq); this.oc = new THREE.Camera();
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    // Çözünürlük kademeleri baştan ayrılır: oyun sırasında kademe değişince ekran kartı belleği yeniden ayrılmaz, takılma olmaz.
    this.sets = LEVELS.map(() => { const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); return { main, ldr: new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), ao, ao2: ao.clone(), mips: [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, o)) }; });
    this.lv = 0; Object.assign(this, this.sets[0]); const gl = renderer.getContext(); this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.gpu = 0; this.qn = 0;
    this.aoM = quad(`varying vec2 vUv;uniform sampler2D d;uniform mat4 ip,p;uniform vec2 px;
      vec3 P(vec2 u){u=(floor(u/px)+.5)*px;/* derinlik pikselin ortasında okunur: eğik duvarda çizgi oluşmaz */vec4 q=ip*vec4(vec3(u,texture2D(d,u).r)*2.-1.,1.);return q.xyz/q.w;}
      void main(){float z=texture2D(d,vUv).r;if(z>=1.||z<.1){gl_FragColor=vec4(1.);return;}
      vec3 c=P(vUv);vec3 l=c-P(vUv-vec2(px.x,0.)),r=P(vUv+vec2(px.x,0.))-c,b=c-P(vUv-vec2(0.,px.y)),t=P(vUv+vec2(0.,px.y))-c;
      vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
      float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831;float R=.9,s=0.;
      float sr=R*p[1][1]*.5/max(-c.z,.6);
      for(int i=0;i<8;i++){float f=(float(i)+.5)/8.;float an=a+float(i)*2.39996;vec2 u=vUv+vec2(cos(an)*px.x/px.y,sin(an))*sr*f;
      if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)continue;float dz=texture2D(d,u).r;if(dz<.1)continue;vec3 v=P(u)-c;float dd=dot(v,v);s+=max(0.,dot(v,n)-.02*(-c.z)*.12-.01)/(dd+.03)*max(0.,1.-dd/(R*R));}
      gl_FragColor=vec4(clamp(1.-s*.33,0.,1.));}`, { d: { value: null }, ip: { value: camera.projectionMatrixInverse }, p: { value: camera.projectionMatrix }, px: { value: new THREE.Vector2() } });
    this.aoB = quad(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;void main(){float s=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++)s+=texture2D(t,vUv+(vec2(float(x),float(y))+.5)*px).r;gl_FragColor=vec4(s/16.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.down = quad(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=texture2D(t,vUv).rgb*4.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);c+=texture2D(t,vUv+o*px).rgb;}c/=8.;c=min(c,vec3(30.));if(th>0.){float l=max(c.r,max(c.g,c.b));c*=max(0.,l-th)/max(l,1e-4);}gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = quad(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float w=(x==0?2.:1.)*(y==0?2.:1.);c+=texture2D(t,vUv+vec2(float(x),float(y))*px).rgb*w;}gl_FragColor=vec4(c/16.,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.fin = quad(`varying vec2 vUv;uniform sampler2D t,ao,bl,d;uniform float time,hurt,exposure,low;uniform vec2 px;
      vec3 aces(vec3 c){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);const mat3 b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=a*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(b*c,0.,1.);}
      void main(){vec2 q=vUv-.5;float r2=dot(q,q);vec2 ca=q*r2*.0016;
      vec3 c=vec3(texture2D(t,vUv-ca).r,texture2D(t,vUv).g,texture2D(t,vUv+ca).b);
      c*=mix(1.,texture2D(ao,vUv).r,.9);c+=texture2D(bl,vUv).rgb*.055;c*=exposure/.6;c=aces(c);
      float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,.98-.6*low);
      c=mix(c*vec3(.98,.995,1.03),c*vec3(1.05,1.,.93),smoothstep(.05,.65,l));c=mix(c,c*c*(3.-2.*c),.34);
      c*=1.-r2*.5;c=mix(c,vec3(l*.35,0.,0.),clamp(hurt*smoothstep(.08,.5,r2),0.,.85));
      c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c,texture2D(t,vUv).a<.5?0.:1.);}`,
      { t: { value: null }, ao: { value: null }, bl: { value: null }, d: { value: null }, time: { value: 0 }, hurt: { value: 0 }, low: { value: 0 }, exposure: { value: 0.62 }, px: { value: new THREE.Vector2() } });
    // Zamansal biriktirme: her kare yarım piksel kaydırılır, önceki kareler yeni yerlerine taşınıp daha yüksek çözünürlükte birleştirilir.
    this.taa = quad(`varying vec2 vUv;uniform sampler2D t,d,h;uniform vec2 sz,osz,j;uniform mat4 M,Mc,Ic;uniform vec4 car;uniform float reset;
      vec3 Y(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}vec3 G(vec3 c){float a=c.x-c.z;return vec3(a+c.y,c.x+c.z,a-c.y);}
      vec3 H(vec2 u){vec2 p=u*osz,c=floor(p-.5)+.5,f=p-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2,m=(c+w2/w)/osz,a=(c-1.)/osz,b=(c+2.)/osz;
      vec4 o=vec4(texture2D(h,vec2(m.x,a.y)).rgb,1.)*w.x*w0.y+vec4(texture2D(h,vec2(a.x,m.y)).rgb,1.)*w0.x*w.y+vec4(texture2D(h,m).rgb,1.)*w.x*w.y+vec4(texture2D(h,vec2(b.x,m.y)).rgb,1.)*w3.x*w.y+vec4(texture2D(h,vec2(m.x,b.y)).rgb,1.)*w.x*w3.y;return max(o.rgb/o.a,0.);}
      void main(){vec2 p=vUv*sz-j,b=floor(p)+.5;vec3 m=vec3(0.),q=vec3(0.),s=vec3(0.);float W=0.,near=1.,tag=1.;
      for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 o=b+vec2(float(x),float(y)),e=o-p;vec2 u=o/sz;vec4 S=texture2D(t,u);vec3 c=Y(S.rgb);float w=exp(-2.4*dot(e,e));s+=c*w;W+=w;m+=c;q+=c*c;if((x+y)%2==0){float z=texture2D(d,u).r;if(z<near){near=z;tag=S.a;}}}
      s/=W;m/=9.;vec3 sd=sqrt(max(q/9.-m*m,0.));vec2 e=b-p;float cf=exp(-2.*dot(e,e));
      vec2 pu=vUv;if(near>.1){vec4 C=vec4(vUv*2.-1.,near*2.-1.,1.),c=M*C;if(car.w>0.){vec4 l=Ic*C;l.xyz/=l.w;if(abs(l.x)<car.x&&l.y>.03&&l.y<car.y&&abs(l.z)<car.z)c=Mc*C;}pu=c.xy/c.w*.5+.5;}
      if(reset>.5||pu.x<0.||pu.y<0.||pu.x>1.||pu.y>1.){gl_FragColor=vec4(G(s),tag<.5?0.:1.);return;}
      vec3 k=Y(H(pu)),r=sd*1.25+.004,v=k-m,a=abs(v)/r;float x=max(a.x,max(a.y,a.z));if(x>1.)k=m+v/x;
      float mv=length((pu-vUv)*osz),al=mix(.05,.14,cf)+min(mv*.004,.08);if(near<.1)al=max(al,.3);float ht=texture2D(h,pu).a;if(tag<.5)al=ht>.6?.8:.5;else if(ht<.97)al=.8;gl_FragColor=vec4(G(mix(k,s,al)),tag<.5?0.:1.);}`,
      { t: { value: null }, d: { value: null }, h: { value: null }, sz: { value: new THREE.Vector2() }, osz: { value: new THREE.Vector2() }, j: { value: new THREE.Vector2() }, M: { value: new THREE.Matrix4() }, Mc: { value: new THREE.Matrix4() }, Ic: { value: new THREE.Matrix4() }, car: { value: new THREE.Vector4() }, reset: { value: 1 } });
    // Keskinleştirme (yerel karşıtlığa göre) ve çok hafif film greni
    this.fx = quad(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float time,k;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453);}
      void main(){vec3 e=texture2D(t,vUv).rgb,b=texture2D(t,vUv-vec2(0.,px.y)).rgb,d=texture2D(t,vUv-vec2(px.x,0.)).rgb,f=texture2D(t,vUv+vec2(px.x,0.)).rgb,g=texture2D(t,vUv+vec2(0.,px.y)).rgb;
      vec3 mn=min(min(b,d),min(f,g)),mx=max(max(b,d),max(f,g)),A=min(mn,e)/(4.*max(mx,e)+1e-4),B=(1.-max(mx,e))/(4.*min(mn,e)-4.-1e-4);vec3 l3=max(-A,B);float l=max(-.1875,min(max(l3.r,max(l3.g,l3.b)),0.))*k;
      vec3 o=(l*(b+d+f+g)+e)/(4.*l+1.);gl_FragColor=vec4(o+(h(gl_FragCoord.xy)-.5)*.014,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, time: { value: 0 }, k: { value: .85 } });
    const ho = { type: 'UNSIGNED_INT_2_10_10_10_REV', internalFormat: 'RGB10_A2', depthBuffer: false }; /* 10 bit renk, 2 bit etiket: yarı bellek trafiği */ this.hist = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, ho)); this.hi = 0; this.jn = 0; this.reset = true; this.vp = new THREE.Matrix4(); this.pvp = new THREE.Matrix4();
    this.jit = Array.from({ length: 16 }, (_, i) => [2, 3].map(b => { let f = 1, r = 0, n = i + 1; while (n) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r - .5; }));
  }
  setSize(w, h, ow = w, oh = h) {
    this.hist.forEach(t => t.setSize(ow, oh)); this.reset = true; this.taa.uniforms.osz.value.set(ow, oh); this.fx.uniforms.px.value.set(1 / ow, 1 / oh);
    this.sets.forEach((s, i) => { const W = Math.round(w * LEVELS[i]), H = Math.round(h * LEVELS[i]), a = Math.ceil(W / 2), b = Math.ceil(H / 2); s.main.setSize(W, H); s.ldr.setSize(W, H); s.ao.setSize(a, b); s.ao2.setSize(a, b); s.mips.forEach((m, k) => m.setSize(Math.max(2, W >> (k + 1)), Math.max(2, H >> (k + 1)))); }); this.level(this.lv);
  }
  level(i) {
    this.lv = i; Object.assign(this, this.sets[i]); const { width: w, height: h } = this.main, a = this.ao.width, b = this.ao.height; this.taa.uniforms.sz.value.set(w, h);
    this.aoM.uniforms.px.value.set(1 / w, 1 / h); this.aoB.uniforms.px.value.set(1 / a, 1 / b); this.fin.uniforms.px.value.set(1 / w, 1 / h);
  }
  // Ekran kartının kare süresi (tarayıcı destekliyorsa): çözünürlük kararı buna göre verilir.
  time(f) { const gl = this.r.getContext(), e = this.ext; if (!e) return f(); if (this.q) { if (gl.getQueryParameter(this.q, gl.QUERY_RESULT_AVAILABLE)) { const t = gl.getQueryParameter(this.q, gl.QUERY_RESULT) / 1e6; if (!gl.getParameter(e.GPU_DISJOINT_EXT) && t < 200) this.gpu += (t - this.gpu) * (this.gpu ? .15 : 1); gl.deleteQuery(this.q); this.q = null; } return f(); } if (++this.qn % 6) return f(); const q = gl.createQuery(); gl.beginQuery(e.TIME_ELAPSED_EXT, q); f(); gl.endQuery(e.TIME_ELAPSED_EXT); this.q = q; }
  pass(m, target, clear = true) { this.fsq.material = m; this.r.setRenderTarget(target); const ac = this.r.autoClear; this.r.autoClear = clear; this.r.render(this.fsc, this.oc); this.r.autoClear = ac; }
  render(scene, dt) { this.time(() => this.draw(scene, dt)); }
  draw(scene, dt) {
    const r = this.r; r.shadowMap.autoUpdate = false; if ((this.fr = (this.fr || 0) + 1) % 2 || dt > .03 || scene.userData.sm) r.shadowMap.needsUpdate = true; /* gölgeler iki karede bir */ r.setRenderTarget(this.main);
    const cam = this.cam, P = cam.projectionMatrix.elements, e8 = P[8], e9 = P[9], [jx, jy] = this.jit[this.jn = (this.jn + 1) % 16], T = this.taa.uniforms; cam.updateMatrixWorld(); this.pvp.copy(this.vp); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); T.M.value.copy(this.vp).invert().premultiply(this.pvp); T.j.value.set(jx, jy);
    // Sürülen araba kendi hareketiyle taşınır; kamera kesmesinde birikim sıfırlanır.
    const c = this.car, cp = cam.matrixWorld.elements, lp = this.lp ??= [0, 0, 0]; if (Math.hypot(cp[12] - lp[0], cp[13] - lp[1], cp[14] - lp[2]) > 1.6) this.reset = true; lp[0] = cp[12]; lp[1] = cp[13]; lp[2] = cp[14]; T.car.value.w = 0; if (c) { const m = c.t.m; if (this.cl === c) { this.iv ??= new THREE.Matrix4(); T.Ic.value.copy(m).invert().multiply(this.iv.copy(this.vp).invert()); T.Mc.value.copy(this.pvp).multiply(this.cm).multiply(T.Ic.value); T.car.value.set(c.hw + .15, c.h + .15, c.hl + .15, 1); } (this.cm ??= new THREE.Matrix4()).copy(m); } this.cl = c;
    P[8] += 2 * jx / this.main.width; P[9] += 2 * jy / this.main.height; r.render(scene, cam); P[8] = e8; P[9] = e9;
    this.aoM.uniforms.d.value = this.main.depthTexture; this.pass(this.aoM, this.ao); this.aoB.uniforms.t.value = this.ao.texture; this.pass(this.aoB, this.ao2);
    let src = this.main; this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.th.value = i ? 0 : 1.1; this.pass(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms; u.t.value = this.mips[i].texture; u.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.pass(this.up, this.mips[i - 1], false); }
    const u = this.fin.uniforms; u.t.value = this.main.texture; u.ao.value = this.ao2.texture; u.bl.value = this.mips[0].texture; u.time.value = (u.time.value + dt) % 10; this.pass(this.fin, this.ldr); const H = this.hist[this.hi], N = this.hist[this.hi ^= 1]; T.t.value = this.ldr.texture; T.d.value = this.main.depthTexture; T.h.value = H.texture; T.reset.value = this.reset ? 1 : 0; this.reset = false; this.pass(this.taa, N); this.fx.uniforms.t.value = N.texture; this.fx.uniforms.time.value = u.time.value; this.pass(this.fx, null);
  }
}
