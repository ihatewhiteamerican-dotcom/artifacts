/* 映像エンジン (three.js r128)
   space=接近・迎撃 / traj=軌道図 / flyby=通過 / entry=突入 / ground=地上視点 / orbit=軌道上視点
   HDRで描画 → ブルーム → ACESトーンマップ → 粒子ノイズ・周辺減光 */
const Film = canvas => {
  const T = THREE, V3 = (x, y, z) => new T.Vector3(x, y, z);
  const ren = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  ren.autoClear = false;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) };
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

  const NOISE = `
  float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
  float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
  float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s;}
  float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*vn(p);p=p*2.03+vec3(17.1,3.7,9.2);a*=.5;}return s;}
  vec3 hot(float t){return t*vec3(1.,.36,.09)*1.6+max(t-.45,0.)*vec3(1.5,1.3,.45)*1.6+max(t-1.,0.)*vec3(1.,1.6,2.4);}
  `;
  const mat = o => new T.ShaderMaterial(o);
  const add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };

  /* ================= 後処理 ================= */
  const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), quadScene = new T.Scene();
  quad.frustumCulled = false; quadScene.add(quad);
  const fsv = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const blurM = mat({ vertexShader: fsv, depthTest: false, uniforms: { t: { value: null }, d: { value: new T.Vector2() }, k: { value: 0 } },
    fragmentShader: `varying vec2 vUv;uniform sampler2D t;uniform vec2 d;uniform float k;
    void main(){vec3 s=vec3(0.);float w=0.;for(int i=-6;i<=6;i++){float g=exp(-float(i*i)/14.);vec3 c=min(texture2D(t,vUv+d*float(i)).rgb,vec3(40.));
      if(k>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.,l);}s+=c*g;w+=g;}gl_FragColor=vec4(s/w,1.);}` });
  const postM = mat({ vertexShader: fsv, depthTest: false, uniforms: { t: { value: null }, b1: { value: null }, b2: { value: null }, tm: { value: 0 }, fade: { value: 1 }, shake: { value: new T.Vector2() }, exp: { value: 1 }, white: { value: 0 } },
    fragmentShader: `varying vec2 vUv;uniform sampler2D t,b1,b2;uniform float tm,fade,exp,white;uniform vec2 shake;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec2 q=vUv-.5,u=vUv+shake;vec2 ca=q*dot(q,q)*.006;
      vec3 c=vec3(texture2D(t,u+ca).r,texture2D(t,u).g,texture2D(t,u-ca).b);
      c+=texture2D(b1,u).rgb*.55+texture2D(b2,u).rgb*.5;c*=exp;c+=white;
      c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
      c=pow(clamp(c,0.,1.),vec3(1./2.2));
      c*=1.-dot(q,q)*.75;c+=(h(vUv*917.+fract(tm)*61.)-.5)*.035;
      gl_FragColor=vec4(c*fade,1.);}` });
  let rt, ra, rb, rc, rd, W = 0, H = 0;
  const half = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
  let hdr = true;
  function alloc() {
    [rt, ra, rb, rc, rd].forEach(r => r && r.dispose());
    const o = hdr ? half : { ...half, type: T.UnsignedByteType }, n = { ...o, depthBuffer: false };
    rt = ren.capabilities.isWebGL2 && hdr ? new T.WebGLMultisampleRenderTarget(W, H, o) : new T.WebGLRenderTarget(W, H, o);
    const w1 = W >> 2 || 1, h1 = H >> 2 || 1, w2 = W >> 4 || 1, h2 = H >> 4 || 1;
    ra = new T.WebGLRenderTarget(w1, h1, n); rb = new T.WebGLRenderTarget(w1, h1, n); rc = new T.WebGLRenderTarget(w2, h2, n); rd = new T.WebGLRenderTarget(w2, h2, n);
  }
  function resize(w, h, pr) {
    w = Math.max(2, Math.round(w * pr)); h = Math.max(2, Math.round(h * pr));
    if (w === W && h === H) return;
    W = w; H = h; ren.setPixelRatio(1); ren.setSize(W, H, false); alloc();
    const gl = ren.getContext(); ren.setRenderTarget(ra);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && hdr) { hdr = false; alloc() }
    ren.setRenderTarget(null);
  }
  const pass = (m, target) => { quad.material = m; ren.setRenderTarget(target); ren.render(quadScene, quadCam) };
  function finish(o) {
    const B = (src, dst, x, y, k) => { blurM.uniforms.t.value = src.texture; blurM.uniforms.d.value.set(x, y); blurM.uniforms.k.value = k; pass(blurM, dst) };
    B(rt, rb, 4 / W, 0, 1); B(rb, ra, 0, 4 / H, 0); B(ra, rd, 16 / W, 0, 0); B(rd, rc, 0, 16 / H, 0);
    const u = postM.uniforms; u.t.value = rt.texture; u.b1.value = ra.texture; u.b2.value = rc.texture;
    u.tm.value = o.t; u.fade.value = o.fade; u.exp.value = o.exp || 1; u.white.value = (o.white || 0) * (calm ? .15 : 1);
    const s = calm ? 0 : o.shake || 0; u.shake.value.set(Math.sin(o.t * 71) * s, Math.cos(o.t * 57) * s);
    pass(postM, null);
  }

  /* ================= 素材 ================= */
  const px = (r, g, b) => { const t = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, T.RGBAFormat); t.needsUpdate = true; return t };
  const tex = { day: { value: px(24, 50, 90) }, night: { value: px(2, 2, 4) }, aux: { value: px(20, 120, 60) } };
  const load = (k, url) => new T.TextureLoader().load(url, t => { t.wrapS = T.RepeatWrapping; t.anisotropy = Math.min(8, ren.capabilities.getMaxAnisotropy()); tex[k].value = t; api.onload && api.onload() });

  /* 地球 */
  const earthU = { ...tex, sun: { value: V3(1, 0, 0) }, tm: { value: 0 }, imp: { value: V3(0, 1, 0) }, shock: { value: 0 }, shockA: { value: 0 }, glow: { value: 0 }, glowA: { value: 0 }, burn: { value: 0 }, veil: { value: 0 }, veilA: { value: 0 }, far: { value: 0 }, farA: { value: 0 }, near: { value: 0 }, diss: { value: 0 }, aur: { value: 0 } };
  const earthM = mat({ uniforms: earthU, vertexShader: `varying vec2 vUv;varying vec3 vN,vW,vO;void main(){vUv=uv;vO=normalize(position);vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + `varying vec2 vUv;varying vec3 vN,vW,vO;uniform sampler2D day,night,aux;uniform vec3 sun,imp;uniform float tm,shock,shockA,glow,glowA,burn,veil,veilA,far,farA,near,diss,aur;
    void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);float dq=0.;if(diss>0.){dq=fbm(vO*3.2)*1.25-diss;if(dq<0.)discard;}
      if(!gl_FrontFacing){gl_FragColor=vec4(hot(1.1*fbm(vO*6.)+.35)*1.2,1.);return;}
      vec3 alb=pow(texture2D(day,vUv).rgb,vec3(2.2));vec3 ax=texture2D(aux,vUv).rgb;
      vec2 e=vec2(1./2048.,0.);float hx=texture2D(aux,vUv+e.xy).r-ax.r,hy=texture2D(aux,vUv+vec2(0.,1./1024.)).r-ax.r;
      vec3 E=normalize(vec3(N.z,0.,-N.x)+1e-5),Nn=cross(N,E);vec3 B=normalize(N-(E*hx-Nn*hy)*1.6);
      float n1=fbm(vO*(60.+near*160.)),n2=fbm(vO*26.+vec3(tm*.004));
      alb*=.72+.56*n1;
      float a=acos(clamp(dot(N,imp),-1.,1.));
      float cl=smoothstep(.12,.95,ax.b*.95+(n2-.5)*.55+(n1-.5)*.35*(.4+near));
      cl*=1.-.92*smoothstep(shock,shock*.86,a)*step(.0001,shock);
      float ndl=dot(N,sun),bl=max(dot(B,sun),0.),dayf=smoothstep(-.12,.22,ndl);
      float water=smoothstep(.45,.6,ax.g);
      float bn=smoothstep(burn*1.08,burn*.7,a+(n1-.5)*burn*.5)*step(.0001,burn);
      alb=mix(alb,vec3(.018,.013,.011),bn*(1.-water*.5));
      vec3 sc=mix(vec3(1.35,.62,.3),vec3(1.28,1.2,1.1),smoothstep(-.02,.35,ndl));
      vec3 c=alb*bl*sc*1.9;
      vec3 Hf=normalize(sun+V);c+=water*(1.-bn)*pow(max(dot(N,Hf),0.),220.)*sc*.45*(.4+n1)*(1.-cl);
      vec3 cc=vec3(.92,.94,.97)*(max(ndl,0.)*.95+.03*dayf)*sc*(.75+.5*n2);c=mix(c,cc,cl*.93);
      c+=pow(texture2D(night,vUv).rgb,vec3(2.))*vec3(1.6,1.15,.7)*1.5*(1.-dayf)*(1.-cl*.8)*(1.-bn);
      float fr=pow(1.-max(dot(N,V),0.),3.);c+=vec3(.2,.45,1.)*fr*dayf*1.1+vec3(.04,.09,.2)*dayf*.32;
      float w=.006+.05*shock;float ring=exp(-pow((a-shock)/w,2.))*shockA;c+=vec3(.95,.97,1.)*ring*(.3+.9*n2)*(dayf*.8+.25);
      float vl=smoothstep(veil,veil*.55,a+(n2-.5)*.35)*veilA;c=mix(c,vec3(.115,.085,.065)*(max(ndl,0.)*1.4+.12)*(.5+n1),clamp(vl,0.,.97));
      float fg=smoothstep(far,far*.75,a)*smoothstep(.0,.25*far+.001,a)*farA;c+=hot(.22+.4*n2)*fg*pow(n1*1.5,3.)*.5;
      float gl=smoothstep(glow,0.,a+(n1-.5)*glow*.75)*step(.0001,glow);float ck=smoothstep(.02,.16,abs(fbm(vO*9.+3.)-.47));c=mix(c,vec3(.02,.012,.01),gl*.8);c+=hot(gl*glowA*(.2+n1*.9)*(1.15-ck*.75))*gl*.75;if(diss>0.)c+=hot(1.5)*exp(-dq*26.);
      if(aur>0.){float w1=fbm(vO*vec3(5.,22.,5.)+vec3(0.,tm*.35,0.));float s1=smoothstep(1.75,.4,a)*pow(w1*1.45,3.);c+=mix(vec3(.15,1.,.55),vec3(.55,.2,1.),n2)*s1*aur;}
      gl_FragColor=vec4(c,1.);}` });
  const atmM = mat({ ...add, side: T.BackSide, uniforms: { sun: earthU.sun, R: { value: 1 }, C: { value: V3(0, 0, 0) } }, vertexShader: `varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `varying vec3 vW;uniform vec3 sun,C;uniform float R;void main(){vec3 o=(cameraPosition-C)/R,d=normalize(vW-cameraPosition);float b=max(-dot(o,d),0.);vec3 p=o+d*b;float h=length(p)-1.;
      vec3 n=normalize(p);float s=dot(n,sun),dn=exp(-max(h,0.)/.011)*smoothstep(-.03,.0,h+.03),l=smoothstep(-.28,.2,s);
      vec3 c=mix(vec3(1.,.36,.12),vec3(.25,.55,1.),smoothstep(-.12,.22,s));c=mix(c,vec3(.6,.8,1.),exp(-max(h,0.)/.003)*.5*l);
      gl_FragColor=vec4(c*dn*l*1.7,1.);}` });
  const earthG = new T.SphereGeometry(1, 160, 100), atmG = new T.SphereGeometry(1.12, 96, 64);
  const makeEarth = () => { const g = new T.Group(), e = new T.Mesh(earthG, earthM), a = new T.Mesh(atmG, atmM.clone()); a.material.uniforms.sun = earthU.sun; g.add(e, a); g.place = (p, r) => { g.position.copy(p); g.scale.setScalar(r); a.material.uniforms.C.value.copy(p); a.material.uniforms.R.value = r }; g.ball = e; g.place(V3(0, 0, 0), 1); return g };
  const ll = (lon, lat) => { const a = lon * Math.PI / 180, b = lat * Math.PI / 180; return V3(Math.cos(b) * Math.cos(a), Math.sin(b), -Math.cos(b) * Math.sin(a)) };

  /* 星 */
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 };
  const starsG = (() => { const n = 5200, p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { const mw = i % 2; let v = V3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); if (mw) v.y *= .16; v.normalize(); v.applyAxisAngle(V3(.5, .2, 1).normalize(), .9); p.set([v.x * 900, v.y * 900, v.z * 900], i * 3); s[i] = rnd() ** 7 * 2.6 + (mw ? .28 : .4) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('s', new T.BufferAttribute(s, 1)); return g })();
  const starsM = mat({ ...add, uniforms: { k: { value: 1 }, a: { value: 1 } }, vertexShader: `attribute float s;uniform float k;varying float b;void main(){b=s;vec4 m=viewMatrix*vec4(position+cameraPosition,1.);gl_Position=projectionMatrix*m;gl_PointSize=(1.1+s*.9)*k;}`,
    fragmentShader: `varying float b;uniform float a;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(vec3(.75,.85,1.),vec3(1.,.9,.78),fract(b*37.))*b*a*smoothstep(.5,.1,r),1.);}` });
  const stars = () => { const p = new T.Points(starsG, starsM); p.frustumCulled = false; return p };

  /* 光のにじみ (常にカメラを向く) */
  const glowSprite = () => { const m = mat({ ...add, depthTest: false, uniforms: { c: { value: V3(1, 1, 1) }, a: { value: 1 }, size: { value: 1 }, streak: { value: 0 } },
      vertexShader: `uniform float size;varying vec2 q;void main(){q=position.xy*2.;vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);m.xy+=position.xy*size;gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying vec2 q;uniform vec3 c;uniform float a,streak;void main(){float r=length(q);float g=pow(max(1.-r,0.),3.)*.5+.02/(r*r+.012)*pow(max(1.-r,0.),2.);g+=streak*exp(-abs(q.y)*60.)*pow(max(1.-abs(q.x),0.),2.);gl_FragColor=vec4(c*g*a,1.);}` });
    const s = new T.Mesh(new T.PlaneGeometry(1, 1), m); s.frustumCulled = false; s.renderOrder = 9; s.set = (a, size, c) => { s.visible = a > .001; m.uniforms.a.value = a; m.uniforms.size.value = size; c && m.uniforms.c.value.set(...c) }; return s };

  /* 小惑星: 形状は直径で変わる (小=いびつ, 数百km超=球形) */
  const jh = (x, y, z) => { let n = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 };
  const jn = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), l = (a, b, t) => a + (b - a) * t; return l(l(l(jh(i, j, k), jh(i + 1, j, k), u), l(jh(i, j + 1, k), jh(i + 1, j + 1, k), u), v), l(l(jh(i, j, k + 1), jh(i + 1, j, k + 1), u), l(jh(i, j + 1, k + 1), jh(i + 1, j + 1, k + 1), u), v), w) };
  const jf = (x, y, z, o) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * jn(x, y, z); x = x * 2.03 + 5.1; y = y * 2.03 + 9.7; z = z * 2.03 + 1.3; a *= .5 } return s };
  function rockGeo(D, nu = 260, nv = 180) {
    const g = new T.SphereGeometry(1, nu, nv), P = g.attributes.position, irr = 1 - sm(4.6, 5.5, Math.log10(D)), n = P.count, cav = new Float32Array(n);
    seed = 4242; const cr = []; const nc = D > 2e3 ? 110 : 34;
    for (let i = 0; i < nc; i++) { const d = V3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize(), r = (.05 + .42 * rnd() ** 5) * (D > 1e5 ? .75 : 1); cr.push([d.x, d.y, d.z, r, .16 + .12 * rnd()]) }
    const ax = [1 + .22 * irr, 1 - .14 * irr, 1 - .08 * irr];
    for (let i = 0; i < n; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      let r = 1 + (jf(x * 1.1 + 3, y * 1.1, z * 1.1, 2) - .37) * .75 * irr, f = (jf(x * 4 + 9, y * 4, z * 4, 5) - .48) * (.05 + .13 * irr), c = 0;
      const rg = Math.abs(jf(x * 2.2, y * 2.2 + 7, z * 2.2, 3) - .44); f -= Math.max(0, .06 - rg) * .9 * irr;
      for (const q of cr) { const dx = x - q[0], dy = y - q[1], dz = z - q[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) / q[3]; if (d < 1.7) { const k = q[3] * q[4]; c += d < 1 ? k * (d * d * 1.25 - 1) : k * .25 * Math.max(0, 1 - (d - 1) / .7) ** 2 } }
      cav[i] = f * 5 + c * 7; r += f + c;
      P.setXYZ(i, x * r * ax[0], y * r * ax[1], z * r * ax[2]);
    }
    g.setAttribute('cav', new T.BufferAttribute(cav, 1)); g.computeVertexNormals();
    const N = g.attributes.normal, w = nu + 1; for (let j = 0; j <= nv; j++) { const a = j * w, b = a + nu, v = V3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z) }
    return g;
  }
  const rockU = () => ({ sun: { value: V3(1, .3, .4).normalize() }, col: { value: V3(.2, .18, .16) }, spec: { value: 0 }, fp: { value: V3(0, 0, 0) }, fc: { value: V3(0, 0, 0) }, heat: { value: 0 }, hd: { value: V3(0, 0, 1) }, crack: { value: 0 }, cd: { value: V3(0, 0, 1) }, cr: { value: 1 }, side: { value: 0 }, sn: { value: V3(1, .15, 0).normalize() }, amb: { value: .012 }, tm: { value: 0 }, fine: { value: 1 }, diss: { value: 0 } });
  const rockMat = u => mat({ uniforms: u, side: T.DoubleSide, vertexShader: `attribute float cav;varying vec3 vP,vN,vW;varying float vC;void main(){vP=position;vC=cav;
      #ifdef USE_INSTANCING
      vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);vP+=instanceMatrix[3].xyz;
      #else
      vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);
      #endif
      vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: NOISE + `varying vec3 vP,vN,vW;varying float vC;uniform vec3 sun,col,fp,fc,hd,cd,sn;uniform float spec,heat,crack,cr,side,amb,tm,fine,diss;
    float hgt(vec3 p){return fbm3(p*9.)*.5+fbm3(p*31.)*.26+vn(p*95.)*.07;}
    void main(){
      float pl=dot(vP,sn)+(fbm3(vP*3.)-.44)*.28;if(side*pl<0.)discard;float dq=0.;if(diss>0.){dq=fbm(vP*2.6)*1.3-diss;if(dq<0.)discard;if(!gl_FrontFacing){gl_FragColor=vec4(hot(1.2*fbm(vP*6.)+.4)*1.6,1.);return;}}
      vec3 V=normalize(cameraPosition-vW),N=normalize(vN);
      if(!gl_FrontFacing&&side!=0.){float n=fbm(vP*7.);gl_FragColor=vec4(hot(n*1.25*crack)*1.3+vec3(.02,.012,.01),1.);return;}
      float e=.012,h0=hgt(vP);vec3 g=vec3(hgt(vP+vec3(e,0,0))-h0,hgt(vP+vec3(0,e,0))-h0,hgt(vP+vec3(0,0,e))-h0)/e;
      vec3 B=normalize(N-(g-N*dot(g,N))*.08*fine);
      float l=max(dot(B,sun),0.)*smoothstep(-.05,.12,dot(N,sun));l=pow(l,.85);
      float al=(.7+.75*(h0-.4))*(1.+clamp(vC,-.75,.5)*.7)*(.82+.4*fbm3(vP*2.3+4.));
      vec3 a=col*max(al,.12)*mix(vec3(1.),vec3(1.12,.98,.86),vn(vP*3.7));
      vec3 c=a*(l*4.6*vec3(1.,.96,.9)+amb);
      c+=spec*pow(max(dot(B,normalize(sun+V)),0.),28.)*l*vec3(1.,.95,.88);
      vec3 L=fp-vW;float d2=dot(L,L);c+=a*fc*max(dot(B,normalize(L)),0.)/(d2+.06);
      if(crack>0.){float a1=acos(clamp(dot(normalize(vP),cd),-1.,1.));float m=smoothstep(cr,cr*.55,a1);float k=min(abs(fbm3(vP*2.4)-.44),abs(fbm3(vP*4.1+8.)-.43));k=min(k,abs(pl)*.35);
        c+=hot(1.5*crack)*exp(-k*k*(9000.))*m*4.+hot(.6*crack)*exp(-k*k*700.)*m*.5;}
      if(diss>0.)c+=hot(1.6)*exp(-dq*18.)*1.5;if(heat>0.){float f=smoothstep(-.35,1.,dot(N,hd));c+=hot(heat*f*(.55+.9*h0))*heat*2.2;}
      gl_FragColor=vec4(c,1.);}` });

  /* 噴出物の粒子 */
  const ejGeo = (() => { const n = 5200, d = new Float32Array(n * 3), s = new Float32Array(n * 2); seed = 99; for (let i = 0; i < n; i++) { const a = rnd() * 6.2832, r = Math.sqrt(rnd()); d.set([Math.cos(a), Math.sin(a), r], i * 3); s.set([rnd(), rnd()], i * 2) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(d, 3)); g.setAttribute('s', new T.BufferAttribute(s, 2)); return g })();
  const ejecta = () => { const m = mat({ ...add, uniforms: { tau: { value: 0 }, n: { value: V3(0, 0, 1) }, o: { value: V3(0, 0, 0) }, sp: { value: 1 }, wide: { value: .5 }, k: { value: 1 }, heat: { value: 0 }, sz: { value: 1 }, al: { value: 1 } },
      vertexShader: `attribute vec2 s;uniform vec3 n,o;uniform float tau,sp,wide,k,sz;varying float b,h;void main(){vec3 t=normalize(cross(n,vec3(.31,.9,.2))),u=cross(n,t);float w=mix(wide*.75,wide,position.z);vec3 d=normalize(n+(t*position.x+u*position.y)*w);
        float v=sp*(.012+.1*s.y+pow(s.x,2.6));if(wide>3.){float cz=position.z*position.z*2.-1.;d=normalize(vec3(normalize(position.xy+1e-4)*sqrt(max(1.-cz*cz,0.)),cz));v=sp*(.015+pow(s.x,1.5)*.8);}vec3 p=o+d*v*tau+(t*position.x+u*position.y)*.02*sp;b=(1.-s.x*.55)*(.25+s.y);h=exp(-tau*(.5+s.y));vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=min((.012+.03*s.y*s.y)*sz*k/-q.z,14.);}`,
      fragmentShader: `varying float b,h;uniform float heat,al,tau;void main(){float r=length(gl_PointCoord-.5);float a=smoothstep(.5,.0,r)*b*al*smoothstep(0.,.05,tau);gl_FragColor=vec4((vec3(.62,.58,.54)+heat*h*vec3(4.,1.6,.5))*a,1.);}` });
    const p = new T.Points(ejGeo, m); p.frustumCulled = false; p.u = m.uniforms; return p };

  /* 探査機 (DART に似た箱型＋太陽電池) */
  const craft = (() => { const g = new T.Group(), M = (c, e = 0) => mat({ uniforms: { c: { value: V3(...c) }, sun: { value: V3(1, .3, .4).normalize() } }, side: T.DoubleSide, vertexShader: `varying vec3 n,p;void main(){p=position;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec3 n,p;uniform vec3 c,sun;void main(){float l=max(dot(normalize(n),sun),0.);float grid=${e ? 'step(.06,fract(p.x*4.))*step(.08,fract(p.y*5.))' : '1.'};gl_FragColor=vec4(c*(l*3.+.12)*mix(.35,1.,grid),1.);}` });
    const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b) };
    box(1, 1, 1.15, M([.62, .5, .3])); box(4.2, .95, .04, M([.05, .08, .2], 1), 2.9); box(4.2, .95, .04, M([.05, .08, .2], 1), -2.9); box(.5, .5, .4, M([.7, .7, .72]), 0, 0, .75);
    const dish = new T.Mesh(new T.CylinderGeometry(.55, .5, .08, 28), M([.8, .8, .8])); dish.position.set(0, .75, .1); g.add(dish); return g })();

  /* ================= シーン構成 ================= */
  const cam = new T.PerspectiveCamera(34, 1, .01, 4000);
  const clear = (c = 0) => { ren.setRenderTarget(rt); ren.setClearColor(c, 1); ren.clear() };
  let R = null, S = {}, rock, rockD = 0;

  const space = new T.Scene(), spaceEarth = makeEarth(), body = new T.Group();
  const uA = rockU(), uB = { ...uA, side: { value: -1 } }, uC = { ...uA, side: { value: 0 }, fine: { value: .6 } };
  const mA = rockMat(uA), mB = rockMat(uB);
  let half1 = new T.Mesh(new T.BufferGeometry(), mA), half2 = new T.Mesh(new T.BufferGeometry(), mB), boulders = null;
  const ej = ejecta(), ej2 = ejecta(), flash = glowSprite(), sunS = glowSprite();
  const dust = (() => { const n = 900, p = new Float32Array(n * 3), s = new Float32Array(n); seed = 31; for (let i = 0; i < n; i++) { p.set([(rnd() - .5) * 14, (rnd() - .5) * 8, (rnd() - .5) * 14], i * 3); s[i] = rnd() ** 4 } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('s', new T.BufferAttribute(s, 1)); const m = mat({ ...add, uniforms: { k: { value: 1 } }, vertexShader: `attribute float s;uniform float k;varying float b;void main(){vec4 q=modelViewMatrix*vec4(position,1.);b=(.15+s)*smoothstep(.2,1.2,-q.z);gl_Position=projectionMatrix*q;gl_PointSize=clamp((.004+.012*s)*k/-q.z,1.,9.);}`, fragmentShader: `varying float b;void main(){gl_FragColor=vec4(vec3(1.,.92,.82)*b*.55*smoothstep(.5,.1,length(gl_PointCoord-.5)),1.);}` }); const q = new T.Points(g, m); q.frustumCulled = false; q.k = m.uniforms.k; return q })();
  body.add(half1, half2); space.add(stars(), spaceEarth, body, ej, ej2, dust, craft, flash, sunS);

  function setRock(D, rho) {
    const c = rho < 1300 ? [.085, .087, .095] : rho < 2300 ? [.105, .098, .09] : rho < 5500 ? [.2, .172, .142] : [.2, .19, .185];
    uA.col.value.set(...c); uA.spec.value = rho > 5500 ? .7 : .03; uA.fine.value = D > 1e5 ? .5 : 1;
    const key = Math.round(Math.log10(D) * 5);
    if (key === rockD) return; rockD = key;
    rock && rock.dispose(); rock = rockGeo(D); half1.geometry = half2.geometry = rock; ent.rock.geometry = rock; fly.rock.geometry = rock; orb.rock.geometry = rock;
    if (boulders) { body.remove(boulders); boulders.geometry.dispose() }
    boulders = null;
    if (D < 3000) {
      const bg = rockGeo(300, 14, 10), n = 700, m = rockMat(uC); boulders = new T.InstancedMesh(bg, m, n); seed = 77; const o = new T.Object3D(), P = rock.attributes.position;
      for (let i = 0; i < n; i++) { const j = Math.floor(rnd() * P.count), s = .006 + .055 * rnd() ** 7; o.position.set(P.getX(j), P.getY(j), P.getZ(j)); if (Math.abs(o.position.y) > .8) o.position.multiplyScalar(.9); o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); o.scale.set(s, s * (.6 + rnd() * .5), s * (.7 + rnd() * .5)); o.updateMatrix(); boulders.setMatrixAt(i, o.matrix) }
      body.add(boulders);
    }
  }
  const pix = () => H / (2 * Math.tan(cam.fov * Math.PI / 360));
  function look(p, t, fov = 34, up) { cam.fov = fov; cam.aspect = W / H; if (cam.aspect < 1.2) cam.fov = Math.min(75, 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 1.25 / Math.max(cam.aspect, .5)) * 180 / Math.PI); cam.near = .01; cam.far = 4000; cam.up.copy(up || V3(0, 1, 0)); cam.position.copy(p); cam.lookAt(t); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); starsM.uniforms.k.value = Math.max(1, H / 620); }

  function resetSpace() {
    uA.side.value = 0; half2.visible = false; uA.crack.value = 0; uA.diss.value = 0; uA.fc.value.set(0, 0, 0); uA.heat.value = 0; half1.position.set(0, 0, 0); half2.position.set(0, 0, 0); half1.rotation.set(0, 0, 0); half2.rotation.set(0, 0, 0);
    if (boulders) boulders.visible = true; ej.visible = ej2.visible = craft.visible = false; flash.set(0, 1); plasma.set(0, 1); ballCore.set(0, 1); body.position.set(0, 0, 0); body.scale.setScalar(1); earthClean();
  }
  function earthClean() { for (const k of ['shock', 'shockA', 'glow', 'glowA', 'burn', 'veil', 'veilA', 'far', 'farA', 'near', 'diss', 'aur']) earthU[k].value = 0 }

  function drawApproach(t, u) {
    clear(); resetSpace();
    const sun = V3(.86, .28, .12).normalize(); uA.sun.value.copy(sun); earthU.sun.value.copy(sun);
    body.rotation.set(.25, t * .055 + .6, .12);
    const a = lerp(-.55, .12, u), d = lerp(5.6, 3.9, sm(0, 1, u));
    const p = V3(Math.sin(a) * d, lerp(-.5, .45, u), Math.cos(a) * d);
    look(p, V3(lerp(.55, -.35, u), .05, 0), 36);
    spaceEarth.place(V3(lerp(-15, -12, u), 4.6, -52), 1.7); spaceEarth.rotation.y = 2 + t * .01;
    sunS.position.copy(sun).multiplyScalar(300); sunS.set(2.2, 90, [1, .95, .85]); dust.k.value = pix(); dust.position.x = -t * .05;
    ren.render(space, cam); return {};
  }

  /* 迎撃: 光や噴出物の見かけの大きさは (エネルギー^1/3)/直径 で縮尺をそろえる */
  function effScale(r) { const L = Math.cbrt(Math.max(r.ic.Ein || 1, 1)); return clamp(L * .0045 / r.p.D, .012, 1) }
  function drawIntercept(t, u, r) {
    if (r.p.method === 'zet') return drawZet(t, u, r);
    clear(); resetSpace(); const kind = r.p.method, res = r.ic.result, sun = V3(.7, .35, .62).normalize(); uA.sun.value.copy(sun); earthU.sun.value.copy(sun);
    craft.children.forEach(c => c.material.uniforms.sun.value.copy(sun));
    const D = 1, hitT = .4, tau = (u - hitT) * 17, s = effScale(r), es = clamp(s * 1.6, .03, 1.1);
    body.rotation.set(.2, .9 + t * .02, .1);
    const n = V3(-.62, .22, .75).normalize(), ray = new T.Raycaster(n.clone().multiplyScalar(5), n.clone().negate()); body.updateMatrixWorld(true);
    if (!S.hit || S.hitKey !== rockD) { const h = ray.intersectObject(half1)[0]; S.hit = h ? h.point.clone().applyMatrix4(new T.Matrix4().copy(body.matrixWorld).invert()) : n.clone(); S.hitKey = rockD }
    const hp = S.hit.clone().applyMatrix4(body.matrixWorld);
    const zoom = s < .08 ? lerp(.34, 1, sm(hitT + .06, hitT + .32, u)) : lerp(.9, 1.12, u);
    const target = hp.clone().multiplyScalar(s < .08 ? lerp(1, .1, sm(hitT + .06, hitT + .32, u)) : .25), off = V3(-1.1, .5, 4.7).multiplyScalar(zoom);
    look(target.clone().add(off), target, 34);
    spaceEarth.place(V3(17, -7, -60), 2.2); spaceEarth.rotation.y = 2; sunS.set(0, 1); dust.k.value = pix();
    const C = [1, .96, .9];
    if (u < hitT) {
      craft.visible = true; const k = u / hitT, fromP = target.clone().add(off.clone().multiplyScalar(.93)).add(V3(-.32, -.12, 0).multiplyScalar(zoom)), end = kind === 'nuke' ? hp.clone().add(n.clone().multiplyScalar(.45 * es + .06)) : hp;
      craft.position.lerpVectors(fromP, end, k ** 1.6); craft.scale.setScalar(lerp(.05, .012, k) * (s < .08 ? .45 : 1)); craft.lookAt(end); craft.rotateZ(.5 + t * .02);
      if (kind === 'drill') { const bl = .4 + .6 * (Math.sin(t * 7) > 0); flash.position.copy(hp).multiplyScalar(1.01); flash.set(k > .75 ? .5 * bl : 0, .1, [1, .5, .3]) }
    } else {
      const f = Math.exp(-tau * (kind === 'kinetic' ? 2.6 : .8)), fp = kind === 'nuke' ? hp.clone().add(n.clone().multiplyScalar(.45 * es + .06)) : hp.clone().add(n.clone().multiplyScalar(.04));
      flash.position.copy(fp); const big = kind === 'kinetic' ? .9 : 1.9;
      flash.set((kind === 'kinetic' ? 3 : 3.6) * f * sm(0, .03, tau), es * big * (1 + Math.min(tau, 3) * .4), kind === 'kinetic' ? C : [1, .97, 1]); flash.material.uniforms.streak.value = .15;
      uA.fp.value.copy(fp); const I = (kind === 'kinetic' ? 14 : 30) * f * es * es; uA.fc.value.set(I, I * .93, I * .85);
      ej.visible = true; ej.u.tau.value = tau; ej.u.o.value.copy(hp); ej.u.n.value.copy(n); ej.u.k.value = pix(); ej.u.sp.value = es * (kind === 'kinetic' ? .85 : 1.3); ej.u.wide.value = kind === 'kinetic' ? .95 : 1.9; ej.u.heat.value = kind === 'kinetic' ? .5 : 1; ej.u.sz.value = clamp(es * 1.4, .18, 1); ej.u.al.value = Math.exp(-tau * .16) * .8;
      if (kind === 'drill') {
        uA.cd.value.copy(S.hit).normalize();
        if (res === 'nothing') { uA.crack.value = Math.exp(-tau * .35); uA.cr.value = Math.max(.05, es * 1.2) }
        else {
          uA.cr.value = 4; uA.crack.value = sm(0, .25, tau) * (.1 + .55 * Math.exp(-tau * .3)); const sp = Math.max(0, tau - .35), k = (res === 'split' ? .16 : .075) * sp;
          uA.side.value = 1; uB.side.value = -1; half2.visible = true; if (boulders) boulders.visible = tau < .3;
          const ax = uA.sn.value; half1.position.copy(ax).multiplyScalar(k); half2.position.copy(ax).multiplyScalar(-k); half1.rotation.z = -sp * .02; half2.rotation.z = sp * .025;
          ej2.visible = true; ej2.u.tau.value = tau; ej2.u.o.value.set(0, 0, 0); ej2.u.n.value.copy(V3(.1, .9, .5)).normalize(); ej2.u.k.value = pix(); ej2.u.sp.value = 1.5; ej2.u.wide.value = 4; ej2.u.heat.value = .8; ej2.u.sz.value = 1.6; ej2.u.al.value = Math.exp(-tau * .12);
          flash.position.set(0, 0, 0).add(V3(0, .1, .6)); flash.set(5 * Math.exp(-tau * .9), 5, C);
        }
      }
    }
    ren.render(space, cam);
    return { white: u > hitT && kind !== 'kinetic' ? es ** 1.5 * .45 * Math.exp(-tau * 3) : 0, shake: u > hitT ? .004 * es * Math.exp(-tau) : 0, boom: u > hitT };
  }

  /* 1兆度の火球: 可視光の範囲では青白い (レイリー・ジーンズ領域) */
  const plasma = glowSprite(), ballCore = glowSprite(); space.add(plasma, ballCore);
  function drawZet(t, u, r) {
    clear(); resetSpace(); const z = r.ic.z, sun = V3(.8, .3, .35).normalize(), hitT = .4, tau = (u - hitT) * 18, vap = r.ic.result === 'vapor', frag = r.ic.result === 'frag', w = clamp((Math.log10(z.half / z.need) + 4) / 5, .05, 1);
    uA.sun.value.copy(sun); earthU.sun.value.copy(sun); body.rotation.set(.2, .9 + t * .02, .1); dust.k.value = pix(); spaceEarth.place(V3(17, -7, -60), 2.2); spaceEarth.rotation.y = 2; sunS.set(0, 1);
    const zoom = lerp(1.1, vap ? 1.45 : 1.15, sm(hitT, 1, u)); look(V3(-1.1, .5, 4.9).multiplyScalar(zoom), V3(-.25, .05, 0), 34);
    const n = V3(-.8, .3, .52).normalize(), hp = n.clone().multiplyScalar(1.02), from = V3(-5.2, 2.5, -2.2), B = [.62, .8, 1.35]; uA.hd.value.copy(n);
    plasma.set(0, 1); ballCore.set(0, 1);
    if (u < hitT) {
      const k = (u / hitT) ** 1.5, p = from.clone().lerp(hp, k), fl = 1 + .12 * Math.sin(t * 31) * Math.sin(t * 17); ballCore.position.copy(p); ballCore.set(2.6 * fl, .55 + .25 * k, [1, 1.05, 1.25]); plasma.position.copy(p); plasma.set((.5 + .9 * k) * fl, 2.6 + 2.6 * k, B); plasma.material.uniforms.streak.value = .5;
      uA.fp.value.copy(p); const I = 10 * (.25 + k); uA.fc.value.set(I * .7, I * .85, I * 1.25); uA.heat.value = .9 * sm(.75, 1, k);
    } else {
      const f = Math.exp(-tau * .75); plasma.position.set(0, 0, 0).lerp(hp, vap ? .3 : 1); plasma.set((vap ? 3 : 2.4 * w) * f + (vap ? .3 * Math.exp(-tau * .12) : 0), (vap ? 7 + tau * 1.6 : 1 + 4 * w), B); plasma.material.uniforms.streak.value = .25 * f;
      ballCore.position.copy(plasma.position); ballCore.set(vap ? 1.4 * Math.exp(-tau * .35) : 0, 3 + tau * .8, [1.1, .85, .62]);
      uA.fp.value.copy(hp); uA.fc.value.set(30 * f * w, 34 * f * w, 40 * f * w); uA.heat.value = vap ? 1.1 : 1.0 * w * Math.exp(-tau * .12); uA.diss.value = vap ? clamp(.12 + tau * .16) : 0; if (boulders) boulders.visible = !vap; if (vap && tau > 5.4) body.scale.setScalar(.0001); else body.scale.setScalar(1 + (vap ? tau * .035 : 0));
      if (frag) { uA.crack.value = .6 * Math.exp(-tau * .15); uA.cr.value = 4; uA.side.value = 1; half2.visible = true; if (boulders) boulders.visible = false; half1.position.copy(uA.sn.value).multiplyScalar(.05 * tau); half2.position.copy(uA.sn.value).multiplyScalar(-.05 * tau) }
      for (const [e, dir, sp, wd] of [[ej, n, vap ? 1.5 : 1.1 * w, vap ? 4 : 2.2], [ej2, V3(.6, -.2, .4).normalize(), vap ? 1.2 : 0, 5]]) { e.visible = sp > 0; e.u.tau.value = tau; e.u.o.value.copy(vap ? V3(0, 0, 0) : hp); e.u.n.value.copy(dir); e.u.k.value = pix(); e.u.sp.value = sp; e.u.wide.value = wd; e.u.heat.value = 1.3; e.u.sz.value = 1.1; e.u.al.value = Math.exp(-tau * .13) * .8 }
    }
    ren.render(space, cam); return { white: u > hitT ? (vap ? 1.7 : .5 * w) * Math.exp(-tau * 2.4) : 0, shake: u > hitT ? .006 * Math.exp(-tau) : 0, boom: u > hitT };
  }

  /* 太陽系: 軌道半径は圧縮、光の広がりは実際の距離で計算してから同じ圧縮をかける */
  const solar = new T.Scene(), sq = r => 1.35 * r ** .45, sxy = (x, y) => { const r = Math.hypot(x, y), k = r > 1e-6 ? sq(r) / r : 0; return V3(x * k, 0, -y * k) };
  const PL = [['太陽', .34], ['水星', .055, [.42, .37, .33], [.25, .22, .2]], ['金星', .09, [.8, .62, .36], [.6, .42, .22]], ['地球', .1], null, ['火星', .07, [.62, .26, .13], [.36, .15, .09]], ['木星', .27, [.72, .55, .4], [.45, .26, .17]], ['土星', .22, [.78, .65, .42], [.56, .43, .27]], ['天王星', .155, [.42, .7, .76], [.36, .6, .7]], ['海王星', .15, [.14, .27, .72], [.1, .18, .5]]];
  const plM = (a, b, gas) => mat({ uniforms: { a: { value: V3(...a) }, b: { value: V3(...b) }, burn: { value: 0 }, fl: { value: 0 }, bd: { value: V3(1, 0, 0) }, gas: { value: gas ? 1 : 0 }, diss: { value: 0 } }, side: T.DoubleSide, vertexShader: `varying vec3 o,n,w;void main(){o=position;n=normalize(mat3(modelMatrix)*normal);vec4 W=modelMatrix*vec4(position,1.);w=W.xyz;gl_Position=projectionMatrix*viewMatrix*W;}`,
    fragmentShader: NOISE + `varying vec3 o,n,w;uniform vec3 a,b,bd;uniform float burn,fl,gas,diss;void main(){vec3 N=normalize(n);if(diss>0.&&fbm(o*3.5)*1.25<diss)discard;float x=gas>.5?fbm3(vec3(o.x*1.5,o.y*9.,o.z*1.5)):fbm(o*4.);vec3 c=mix(b,a,smoothstep(.25,.65,x));float l=max(dot(N,normalize(-w)),0.);float f=max(dot(N,bd),0.);c*=mix(1.,.16,min(burn,1.)*smoothstep(0.,.3,f));c*=l*1.7+.03;c+=hot(burn*(.25+x*.9))*smoothstep(-.05,.45,f)*burn*.8;c+=vec3(.8,.95,1.3)*fl*(f*2.4+.12);gl_FragColor=vec4(c,1.);}` });
  const plan = PL.map((q, i) => { if (!q) return null; const g = new T.Group(), s = glowSprite(), e = ejecta(); let m; if (i === 0) { m = new T.Mesh(new T.SphereGeometry(1, 48, 32), mat({ uniforms: { tm: { value: 0 } }, vertexShader: `varying vec3 o,n,w;void main(){o=position;n=normalize(mat3(modelMatrix)*normal);vec4 W=modelMatrix*vec4(position,1.);w=W.xyz;gl_Position=projectionMatrix*viewMatrix*W;}`, fragmentShader: NOISE + `varying vec3 o,n,w;uniform float tm;void main(){float f=max(dot(normalize(n),normalize(cameraPosition-w)),0.);gl_FragColor=vec4(vec3(2.6,1.7,.75)*(.55+.6*f)*(.7+.6*fbm(o*7.+tm*.1)),1.);}` })) }
    else if (i === 3) { m = new T.Group(); m.add(new T.Mesh(earthG, earthM)) } else m = new T.Mesh(new T.SphereGeometry(1, 48, 32), plM(q[2], q[3], i > 5)); m.scale.setScalar(q[1]); g.add(m); let ring = null;
    if (i === 7) { ring = new T.Mesh(new T.RingGeometry(.29, .5, 90, 1), mat({ transparent: true, side: T.DoubleSide, depthWrite: false, uniforms: { al: { value: 1 } }, vertexShader: `varying float r;void main(){r=length(position.xy);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: NOISE + `varying float r;uniform float al;void main(){float x=vn(vec3(r*70.,1.,1.));gl_FragColor=vec4(vec3(.75,.62,.42)*(.4+x*.6),al*.85*step(.02,abs(r-.415))*(.35+.65*x));}` })); ring.rotation.set(1.95, .25, 0); g.add(ring) }
    solar.add(g, s, e); return { g, m, s, e, ring, sz: q[1] } });
  const orbM = new T.LineBasicMaterial({ color: 0x39424d }); PL.forEach((q, i) => { if (!q || !i) return; const a = [0, .387, .723, 1, 1, 1.524, 5.203, 9.537, 19.19, 30.07][i], g = new T.BufferGeometry().setFromPoints([...Array(181)].map((_, k) => V3(Math.cos(k / 90 * Math.PI) * sq(a), 0, Math.sin(k / 90 * Math.PI) * sq(a)))); solar.add(new T.Line(g, orbM)) });
  const WN = 180, WK = 14, wave = (() => { const n = (WN + 1) * (WK + 1), g = new T.BufferGeometry(), k = new Float32Array(n), id = []; g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); for (let j = 0; j <= WK; j++) for (let i = 0; i <= WN; i++) k[j * (WN + 1) + i] = j / WK; for (let j = 0; j < WK; j++) for (let i = 0; i < WN; i++) { const a = j * (WN + 1) + i, b = a + WN + 1; id.push(a, b, a + 1, b, b + 1, a + 1) } g.setAttribute('k', new T.BufferAttribute(k, 1)); g.setIndex(id); const m = new T.Mesh(g, mat({ ...add, side: T.DoubleSide, uniforms: { a: { value: 1 } }, vertexShader: `attribute float k;varying float q;void main(){q=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying float q;uniform float a;void main(){gl_FragColor=vec4((vec3(.16,.26,.55)*pow(q,3.)*.7+vec3(1.2,1.6,2.4)*smoothstep(.93,1.,q)*smoothstep(1.,.985,q)*1.6)*a,1.);}` })); m.frustumCulled = false; solar.add(m); return m })();
  const src = glowSprite(); solar.add(stars(), src);
  function drawSolar(t, u, r) {
    clear(); earthClean(); const z = r.ic.z, k = clamp((u - .1) / .72), D = u < .1 ? 0 : .02 * (45 / .02) ** k, W2 = W / H < 1.1; // AU
    const a = lerp(.5, .95, u), ds = lerp(4.6, 12.5, sm(.05, .75, u)) * (W2 ? 1.25 : 1), ep = sxy(...z.earth.q), c = ep.clone().multiplyScalar(1 - sm(.05, .6, u)); look(V3(Math.sin(a) * ds * .8, ds * .62, Math.cos(a) * ds * .8).add(c), c, 38);
    const P = wave.geometry.attributes.position, O = z.at; wave.visible = D > 0; if (D > 0) { for (let j = 0; j <= WK; j++) for (let i = 0; i <= WN; i++) { const h = i / WN * 2 * Math.PI, q = D * (j / WK) ** .6, v = sxy(O[0] + Math.cos(h) * q, O[1] + Math.sin(h) * q); P.setXYZ(j * (WN + 1) + i, v.x, 0, v.z) } P.needsUpdate = true } wave.material.uniforms.a.value = clamp((Math.log10(z.E) - 26) / 5, .3, 1) * (1 - .7 * sm(.82, 1, u));
    src.position.copy(sxy(...O)); src.set(D > 0 ? 2.4 * Math.exp(-k * 7) + .25 * Math.exp(-k * 2) : .5, 1.1 + 1.8 * Math.exp(-k * 6), [.7, .85, 1.3]); const lab = [];
    PL.forEach((q, i) => {
      if (!q) return; const b = z.bodies[i], o = plan[i], p = sxy(...b.q), dA = Math.max(b.d / Phys.AU, .0205), kh = Math.log(dA / .02) / Math.log(45 / .02), s = (k - kh) * 17 * .72, hit = D > 0 && s > 0; o.g.position.copy(p); const bd = src.position.clone().sub(p).normalize(); o.m.rotation.y = t * .12 + i; o.s.set(0, 1); o.e.visible = false; o.g.visible = true;
      if (i === 0) { o.m.material.uniforms.tm.value = t; o.s.position.copy(p); o.s.set(.5 + (hit ? .9 * Math.exp(-s) : 0), 2.6, [1, .72, .4]); if (b.lv < 4) { lab.push([p, b.n, hit ? 1 : 2]); return } }
      const f = hit ? Math.exp(-s * 1.1) * (b.lv > 0 ? 1 : .25) : 0; o.s.position.copy(p); if (f > .01) o.s.set(f * (b.lv >= 3 ? 2 : .8), o.sz * (b.lv >= 3 ? 9 : 5), [.8, .92, 1.25]);
      if (hit && b.lv === 4) { const x = clamp(s * .2); if (i === 3) earthU.diss.value = x; else if (i) o.m.material.uniforms.diss.value = x; o.g.visible = s < 5; o.m.scale.setScalar(q[1] * (1 + s * .12)); o.s.set(2.6 * Math.exp(-s * .5), o.sz * (7 + s * 3), [1.2, .75, .4]); const E = o.e; E.visible = true; E.u.tau.value = s; E.u.o.value.copy(p); E.u.n.value.copy(bd).negate(); E.u.sp.value = o.sz * 2.4; E.u.wide.value = 4; E.u.heat.value = 2; E.u.k.value = pix(); E.u.sz.value = 1.2; E.u.al.value = Math.exp(-s * .22) } else { o.m.scale.setScalar(q[1]); if (i && i !== 3) o.m.material.uniforms.diss.value = 0 }
      const bn = hit ? [0, 0, .5, 1.15, 1.3][b.lv] * (b.lv === 3 ? .55 + .45 * Math.exp(-s * .2) : .35 + .65 * Math.exp(-s * .4)) : 0; if (i === 3) { earthU.sun.value.copy(p).negate().normalize(); earthU.imp.value.copy(bd); if (b.lv >= 3 && hit) { earthU.glow.value = 1.9; earthU.glowA.value = .95; earthU.shock.value = 1.7 } else if (b.lv === 2 && hit) earthU.burn.value = 1.5; else if (b.lv === 1 && hit) earthU.aur.value = .8 } else if (i) { const M = o.m.material.uniforms; M.burn.value = bn; M.fl.value = f; M.bd.value.copy(bd) }
      lab.push([p.clone().add(V3(0, -o.sz * 1.25, 0)), b.n, hit ? (b.lv >= 2 ? 0 : 1) : 2]);
    });
    ren.render(solar, cam); const L = lab.map(([v, n, c]) => { const q = v.clone().project(cam); return [(q.x + 1) / 2, (1 - q.y) / 2, n, c, q.x > -1 && q.x < 1 && q.y > -1 && q.y < 1] }).filter(q => q[4]), used = [], out = []; for (const q of L) { if (used.some(v => Math.abs(v[0] - q[0]) * W / H < .09 && Math.abs(v[1] - q[1]) < .05)) continue; used.push(q); out.push([q[0], q[1], q[2], q[3] === 1 ? 3 : q[3]]) }
    return { labels: out, light: D * Phys.AU / Phys.C, white: u > .1 ? .22 * Math.exp(-(u - .1) * 90) : 0 };
  }

  /* 地球の運命 */
  const fate = { s: new T.Scene(), e: makeEarth(), src: glowSprite(), gl: glowSprite(), ej: ejecta(), wind: ejecta() }; fate.s.add(stars(), fate.e, fate.src, fate.gl, fate.ej, fate.wind); fate.e.ball.material = earthM;
  function drawFate(t, u, r) {
    clear(); earthClean(); const z = r.ic.z, lv = z.earth.lv, h = .22, s = (u - h) * 18, hit = s > 0, bd = V3(-.78, .42, .46).normalize(), U = earthU; U.sun.value.set(.55, .25, .8).normalize(); U.imp.value.copy(bd); fate.e.rotation.y = 0; fate.e.ball.rotation.y = 0;
    look(V3(lerp(-.3, .5, u), .35, lerp(4.3, lv >= 3 ? 5.3 : 4, u)), V3(-.12, 0, 0), 36); fate.src.position.copy(lv >= 3 ? bd : V3(-.62, .34, -1)).multiplyScalar(lv >= 3 ? 7 : 2.6); fate.gl.set(0, 1); fate.ej.visible = fate.wind.visible = false; const f = hit ? Math.exp(-s * .55) : 0, g = hit ? 1 - Math.exp(-s * .5) : 0;
    fate.src.set(hit ? .1 + (1.3 + lv * .5) * f : .02, (lv >= 3 ? 8 : 2.6 + 2 * f), [.75, .88, 1.3]); fate.src.material.uniforms.streak.value = .6; fate.e.children[1].visible = !(lv >= 3 && s > 1.2);
    fate.e.ball.scale.setScalar(1);
    if (hit && lv >= 2) { U.shock.value = 1.75 * g; U.shockA.value = 1.4 * Math.exp(-s * .5); U.burn.value = 1.75 * g }
    if (hit && lv === 2) { U.glow.value = 1.5 * g; U.glowA.value = .75 * Math.exp(-s * .28); U.veil.value = 3.6 * sm(3, 12, s); U.veilA.value = .85 * sm(3, 9, s) }
    if (hit && lv === 1) { U.aur.value = 1.5 * g * (.75 + .25 * Math.sin(t * 1.7)); }
    if (hit && lv === 0) U.aur.value = .12 * f;
    if (hit && lv >= 3) { U.glow.value = lerp(1.9, 3.3, sm(4, 13, s)); U.glowA.value = 1.15 * g; const W3 = fate.wind; W3.visible = true; W3.u.tau.value = s; W3.u.o.value.set(0, 0, 0); W3.u.n.value.copy(bd).negate(); W3.u.sp.value = .95; W3.u.wide.value = .85; W3.u.k.value = pix(); W3.u.heat.value = 2.6; W3.u.sz.value = 1; W3.u.al.value = .75 * Math.exp(-s * .08); fate.gl.position.copy(bd).multiplyScalar(.75); fate.gl.set(1.4 * f + .2, 3.6, [1.2, .7, .4]) }
    if (hit && lv === 4) { const x = clamp((s - .8) * .13); U.diss.value = Math.max(x, .001); fate.e.ball.scale.setScalar(1 + Math.max(0, s - .8) * .055); fate.e.ball.visible = x < .8; const E = fate.ej; E.visible = s > .8; E.u.tau.value = Math.max(0, s - .8); E.u.o.value.set(0, 0, 0); E.u.n.value.set(.2, .3, .93).normalize(); E.u.sp.value = 1.5; E.u.wide.value = 5; E.u.k.value = pix(); E.u.heat.value = 2.4; E.u.sz.value = 1.8; E.u.al.value = Math.exp(-s * .1); fate.gl.position.set(0, 0, 0); fate.gl.set(2.4 * Math.exp(-s * .22), 5 + s * .5, [1.25, .75, .4]) } else fate.e.ball.visible = true;
    ren.render(fate.s, cam); return { white: hit ? [.05, .3, .9, 1.5, 1.8][lv] * Math.exp(-s * 3) : 0, shake: hit && lv > 1 ? .005 * Math.exp(-s * .5) : 0, boom: hit && lv > 1 };
  }

  /* 軌道図 */
  const traj = new T.Scene(), tEarth = makeEarth(), tRock = glowSprite(), tRock2 = glowSprite(), moonRing = new T.Mesh(new T.RingGeometry(60.05, 60.45, 200), new T.MeshBasicMaterial({ color: 0x4a5a6c, side: T.DoubleSide, transparent: true, opacity: .8 })), moon = new T.Mesh(new T.SphereGeometry(.27, 24, 16), new T.MeshBasicMaterial({ color: 0x9a9a98 }));
  moonRing.rotation.x = Math.PI / 2; traj.add(stars(), tEarth, moonRing, moon, tRock, tRock2);
  let tubes = [];
  const lineM = c => mat({ ...add, uniforms: { c: { value: V3(...c) }, head: { value: 1 }, dash: { value: 0 } }, vertexShader: `varying float u;void main(){u=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying float u;uniform vec3 c;uniform float head,dash;void main(){float d=dash>0.?step(.45,fract(u*dash)):1.;gl_FragColor=vec4(c*d*(u<head?1.:.22),1.);}` });
  function hyper(b, vinf, sign, far, stop) { // 地球を焦点とする双曲線 (RE単位, xz平面)
    const RE = Phys.RE, p = (b * vinf) ** 2 / Phys.GM / RE, e = Math.sqrt(1 + (b * vinf * vinf / Phys.GM) ** 2), ni = Math.acos(-1 / e), pts = [];
    const nuOf = r => Math.acos(clamp((p / r - 1) / e, -1, 1)), n0 = -nuOf(far), n1 = stop && p / (1 + e) < 1 ? -nuOf(1) : nuOf(far);
    for (let i = 0; i <= 220; i++) { const s = i / 220 * 2 - 1, nu = lerp(n0, n1, i / 220), r = p / (1 + e * Math.cos(nu)), q = nu + ni; pts.push(V3(-Math.cos(q) * r, 0, Math.sin(q) * r * sign)) }
    return pts;
  }
  function buildTraj(r) {
    if (r.ic.result === 'vapor') { S.ext = 5; return }
    tubes.forEach(m => { traj.remove(m); m.geometry.dispose() }); tubes = [];
    const per = r.ic.safe ? r.ic.peri / Phys.RE : 1, ext = clamp(per * 1.5, 3.4, 95), far = ext * 2.6; S.ext = ext;
    const mk = (pts, c, dash) => { const crv = new T.CatmullRomCurve3(pts), m = new T.Mesh(new T.TubeGeometry(crv, 260, ext * .0042, 5), lineM(c)); m.material.uniforms.dash.value = dash; m.crv = crv; m.frustumCulled = false; traj.add(m); tubes.push(m); return m };
    mk(hyper(r.ic.b0, r.ic.vinf, 1, far, true), [.85, .14, .06], r.p.method === 'none' ? 0 : 60);
    const bvis = b => Math.min(b, 90 * Phys.RE);
    if (r.p.method !== 'none') {
      if (r.ic.result === 'split') { const b = bvis(Math.sqrt((r.ic.peri + Phys.GM / r.ic.vinf ** 2) ** 2 - (Phys.GM / r.ic.vinf ** 2) ** 2)); mk(hyper(b, r.ic.vinf, 1, far), [.14, .42, .85], 0); mk(hyper(b, r.ic.vinf, -1, far), [.14, .42, .85], 0) }
      else mk(hyper(bvis(r.ic.b), r.ic.vinf, 1, far, !r.ic.safe), [.14, .42, .85], 0);
    }
  }
  function drawTraj(t, u, r) {
    clear(); earthClean(); earthU.sun.value.set(-.5, .45, .75).normalize(); const x = S.ext, a = lerp(-.25, .3, u), z = lerp(1.15, 1, sm(0, .6, u));
    look(V3(Math.sin(a) * x * 2.1 - x * .25, x * 1.35, Math.cos(a) * x * 2.4).multiplyScalar(z), V3(-x * .32, 0, x * .12), 36); tEarth.rotation.y = t * .04 + 1; moonRing.visible = moon.visible = x > 30; moon.position.set(60.25 * Math.cos(.9), 0, -60.25 * Math.sin(.9)); moon.scale.setScalar(x > 30 ? 3 : 1);
    const h = sm(.05, .92, u); const lab = [];
    tubes.forEach((m, i) => { m.material.uniforms.head.value = h; const p = m.crv.getPoint(clamp(h, .001, .999)); const g = i === tubes.length - 1 ? tRock : (i === 1 ? tRock2 : null); if (g) { g.position.copy(p); g.set(1.4, x * .16, i ? [.7, .9, 1.2] : [1.3, .7, .5]) } });
    if (tubes.length < 3) tRock2.set(0, 1);
    const pj = v => { const q = v.clone().project(cam); return [(q.x + 1) / 2, (1 - q.y) / 2] };
    if (tubes[0]) lab.push([...pj(tubes[0].crv.getPoint(.62)), r.p.method === 'none' ? '予測軌道：地球に命中' : '迎撃しない場合の軌道', 0]);
    if (tubes[1] && u > .25) lab.push([...pj(tubes[tubes.length - 1].crv.getPoint(r.ic.safe ? .66 : .62)), r.ic.safe ? (r.ic.result === 'split' ? '分離した半球' : '迎撃後の軌道') : '迎撃後の軌道', 1]);
    if (x > 30) lab.push([...pj(moon.position), '月', 2]);
    lab.push([...pj(V3(0, -1.2, 0)), '地球', 2]);
    ren.render(traj, cam); return { labels: lab };
  }

  /* 通過 */
  const fly = { s: new T.Scene(), e: makeEarth(), rock: new T.Mesh(new T.BufferGeometry(), mA), sun: glowSprite() }; fly.s.add(stars(), fly.e, fly.rock, fly.sun);
  function drawFlyby(t, u, r) {
    clear(); resetSpace(); const sun = V3(.75, .25, .3).normalize(); uA.sun.value.copy(sun); earthU.sun.value.copy(sun);
    const d = clamp(r.ic.peri / Phys.RE, 1.6, 42); look(V3(0, 0, 0), V3(0, 0, -10), 40); fly.e.place(V3(lerp(-.12, .2, u) * d, -.1 * d, -d - .4), 1); fly.e.rotation.y = 2.2 + t * .02;
    const fs = Math.min(1, (d - 1.05) / 3.4) * .95; fly.rock.scale.setScalar(.2 * fs); fly.rock.position.set(lerp(1.75, -1.5, u) * fs, lerp(.42, -.02, u) * fs, lerp(-3.4, -2.4, u) * fs); fly.rock.rotation.set(.4 + t * .1, t * .16, .3); fly.sun.set(0, 1);
    ren.render(fly.s, cam); return {};
  }

  /* 大気圏突入 */
  const ent = { bg: new T.Scene(), e: makeEarth(), fg: new T.Scene(), rock: new T.Mesh(new T.BufferGeometry(), null) };
  ent.u = { ...rockU() }; ent.rock.material = rockMat(ent.u); ent.bg.add(stars(), ent.e); ent.g = new T.Group(); ent.fg.add(ent.g);
  const tailG = new T.CylinderGeometry(1, 1, 1, 48, 80, true); tailG.rotateX(-Math.PI / 2); tailG.translate(0, 0, .5); // z=0が先端
  const tailM = (c1, c2, r0, r1, len, fr, sp) => mat({ ...add, side: T.DoubleSide, uniforms: { tm: { value: 0 }, a: { value: 1 }, len: { value: len }, c1: { value: V3(...c1) }, c2: { value: V3(...c2) } },
    vertexShader: NOISE + `varying float k;varying vec3 q,n,w;uniform float tm,len;void main(){k=position.z;float bow=sqrt(clamp(k*len*3.2,0.,1.));float rad=mix(${r0.toFixed(3)},${r1.toFixed(3)},pow(k,.7))*bow;rad*=1.+(fbm3(vec3(position.xy*1.6,k*len*.5-tm*2.2))-.44)*k*2.4;vec3 p=vec3(position.xy*rad,k*len-1.12);q=vec3(position.xy*1.4,k*len);vec4 W=modelMatrix*vec4(p,1.);w=W.xyz;n=normalize(mat3(modelMatrix)*vec3(position.xy,-.35*(1.-bow)-.05));gl_Position=projectionMatrix*viewMatrix*W;}`,
    fragmentShader: NOISE + `varying float k;varying vec3 q,n,w;uniform float tm,a;uniform vec3 c1,c2;void main(){vec3 V=normalize(cameraPosition-w);float f=abs(dot(normalize(n),V));float x=fbm(vec3(q.xy*${fr.toFixed(1)},q.z*.42-tm*${sp.toFixed(1)}));float s=fbm3(vec3(q.xy*7.,q.z*.12-tm*3.));float d=smoothstep(.0,.1,k)*pow(f,1.8)*smoothstep(.22,.75,x*.75+s*.4)*pow(max(1.-k,0.),1.7);gl_FragColor=vec4(mix(c1,c2,smoothstep(0.,.55,k))*d*a,1.);}` });
  ent.t = [tailM([2.6, 1.7, 1.0], [2.2, .75, .18], 1.05, .9, 11, 1.6, 5), tailM([1.3, .55, .2], [.95, .22, .06], 1.32, 2.0, 24, 1.2, 4), tailM([.3, .36, .7], [.2, .08, .16], 1.6, 3.4, 36, .8, 3)].map(m => { const x = new T.Mesh(tailG, m); x.frustumCulled = false; ent.g.add(x); return x });
  ent.glow = glowSprite(); ent.g.add(ent.rock, ent.glow);
  ent.fr = [...Array(9)].map((_, i) => { const g = new T.Group(), s = glowSprite(), m = new T.Mesh(tailG, ent.t[1].material); m.frustumCulled = false; g.add(m, s); g.s = s; seed = 200 + i * 13; rnd(); g.d = V3(rnd() - .5, rnd() - .5, rnd() * .8 + .15); g.k = .12 + .22 * rnd() ** 2; ent.fg.add(g); return g });
  const spark = ejecta(); ent.fg.add(spark);
  function drawEntry(t, u, r) {
    clear(); earthClean(); const e = r.e, zEnd = e.burst ? e.zb : 0, ztop = 100e3, z = lerp(ztop, zEnd + (ztop - zEnd) * .02, u ** 1.15), i = clamp(Math.round((1 - z / ztop) * 400), 0, e.prof.length - 1), v = e.prof[i][1];
    const imp = ll(r.site[0], r.site[1]), T1 = V3(0, 1, 0).cross(imp).normalize(), N1 = imp.clone().cross(T1);
    /* 太陽は爆心の低い空に置き、縁の大気を見せる */
    earthU.sun.value.copy(T1.clone().multiplyScalar(.9).add(imp.clone().multiplyScalar(.36)).add(N1.clone().multiplyScalar(.2))).normalize(); earthU.near.value = 1;
    const alt = lerp(.075, .03, u), pos = imp.clone().applyAxisAngle(N1, lerp(.12, -.02, u)).multiplyScalar(1 + alt), fw = T1.clone().multiplyScalar(-1).add(N1.clone().multiplyScalar(.35)).normalize(), upv = pos.clone().normalize();
    look(pos, pos.clone().add(fw).add(upv.clone().multiplyScalar(-.3)), 46, upv.clone().add(V3(.12, 0, 0)).normalize()); cam.near = .0005; cam.far = 20; cam.updateProjectionMatrix(); starsM.uniforms.a.value = .55; ren.render(ent.bg, cam); starsM.uniforms.a.value = 1; ren.clearDepth();
    /* 前景: 加熱の強さは 空気密度×速度^3 */
    const q = Math.exp(-z / 8000) * (v / 2e4) ** 3, I = clamp((Math.log10(q + 1e-9) + 5.1) / 3.6), big = r.p.D > 3e4, broke = e.broke && z < e.zStar && !big;
    look(V3(0, .3, 9.5), V3(0, 0, 0), 38); const s = big ? 1.5 : 1, dir = V3(-.84, -.46, .3).normalize(); ent.g.position.set(-1.7, -.65, 0).add(V3(Math.sin(t * 23) * .012, Math.cos(t * 19) * .012, 0).multiplyScalar(I)); ent.g.scale.setScalar(.62 * s); ent.g.lookAt(ent.g.position.clone().sub(dir));
    ent.rock.rotation.set(t * .3, t * .22, 0); ent.u.sun.value.set(.8, .35, .45).normalize(); ent.u.col.value.copy(uA.col.value); ent.u.heat.value = I * .72; ent.u.hd.value.copy(dir); ent.u.amb.value = .02;
    ent.t.forEach((m, j) => { m.material.uniforms.tm.value = t * (calm ? .3 : 1); m.material.uniforms.a.value = I ** 1.6 * [.5, .6, .7][j] * (big ? 1 : .72) }); ent.glow.position.set(0, 0, -.75); ent.glow.set(I ** 2 * (big ? .16 : .12), 5 * (.5 + I), [1, .62, .32]);
    const bu = broke ? clamp((e.zStar - z) / Math.max(e.zStar - zEnd, 1)) : 0;
    ent.fr.forEach(g => { g.visible = broke; if (!broke) return; const w = g.d; g.position.copy(ent.g.position).add(V3(w.x * 3.4, w.y * 3.2, w.z * .5).multiplyScalar(Math.sqrt(bu) * 1.1)).add(dir.clone().multiplyScalar(-w.z * 5 * bu)); g.scale.setScalar(g.k * .62); g.lookAt(g.position.clone().sub(dir)); g.s.set(I * .4, 3, [1, .62, .32]) });
    if (broke) ent.g.scale.multiplyScalar(1 - .42 * bu);
    spark.visible = I > .3; spark.u.tau.value = 1.2 + (t * 1.6 % 1.4); spark.u.o.value.copy(ent.g.position); spark.u.n.value.copy(dir).negate(); spark.u.sp.value = 5; spark.u.wide.value = .22; spark.u.k.value = pix(); spark.u.heat.value = 5; spark.u.sz.value = .9; spark.u.al.value = I * .4;
    ren.render(ent.fg, cam);
    return { shake: .0022 * I * I, exp: 1, entry: { z, v, frac: (v / e.prof[0][1]) ** 2, broke }, white: e.burst && u > .97 ? (u - .97) * 60 : 0 };
  }

  /* 地上からの視点 (フルスクリーンシェーダー) */
  const gU = { res: { value: new T.Vector2() }, tm: { value: 0 }, head: { value: 0 }, B: { value: new T.Vector2() }, fl: { value: 0 }, fr: { value: 0 }, rise: { value: 0 }, burst: { value: 0 }, sh: { value: 0 }, dust: { value: 0 }, cool: { value: 0 }, br: { value: 1 }, blast: { value: 0 } };
  const groundM = mat({ vertexShader: fsv, depthTest: false, uniforms: gU, fragmentShader: NOISE + `varying vec2 vUv;uniform vec2 res,B;uniform float tm,head,fl,fr,rise,burst,sh,dust,cool,br,blast;
    const float HZ=-.27;
    float h1(float x){return fract(sin(x*127.1)*43758.5);}
    float ridge(float x,float s){return fbm3(vec3(x*s,s*3.1,1.));}
    void main(){vec2 p=(vUv-.5)*vec2(res.x/res.y,1.);float el=p.y-HZ;
      vec3 sky=mix(vec3(.62,.27,.12),vec3(.17,.2,.3),smoothstep(0.,.2,el));sky=mix(sky,vec3(.018,.04,.095),smoothstep(.12,.85,el));sky*=.62;
      sky+=vec3(.5,.2,.07)*exp(-pow((p.x-.62)*1.5,2.)-el*7.)*.7;
      float st=step(.9975,h31(vec3(floor(p*res.y*.5),3.)))*smoothstep(.3,.8,el);sky+=st*.35;
      vec2 cp=vec2(p.x,1.)/(max(el,0.)+.09);float cn=fbm(vec3(cp*vec2(.5,.33)+vec2(tm*.012,0.),tm*.01));float cl=smoothstep(.47,.78,cn)*smoothstep(.02,.16,el)*(1.-smoothstep(.6,1.,el)*.6);
      vec3 cc=mix(vec3(.16,.12,.14),vec3(.75,.36,.2),smoothstep(.75,.5,cn)*exp(-el*2.2));vec3 c=mix(sky,cc*.75,cl*.7);
      /* 飛跡 */
      vec2 A=vec2(1.15,.62),D=B-A;float L=length(D);vec2 dn=D/L;float s=dot(p-A,dn)/L;float hd=min(head,1.);float age=max(hd-s,0.)+max(head-1.,0.)*.35;
      vec2 wob=(vec2(fbm3(vec3(p*7.,tm*.05)),fbm3(vec3(p*7.+9.,tm*.05)))-.44)*.09*smoothstep(0.,.6,age);vec2 pp=p+wob;float d=dot(pp-A,vec2(-dn.y,dn.x));
      float on=step(0.,s)*smoothstep(hd+.004,hd-.004,s);float w=.0035+.017*sqrt(age)*smoothstep(.1,.7,s);
      float lane=exp(-pow((abs(d)-w*.75)/(w*.75),2.));float sm1=lane*on*smoothstep(.12,.55,s)*(.5+.8*fbm3(vec3(pp*22.,1.)));
      c=mix(c,vec3(.72,.55,.47)*(.35+fl*1.4)+vec3(1.,.42,.14)*exp(-age*7.)*1.5,clamp(sm1*1.1,0.,.93));
      float core=exp(-pow(d/(.0025+.004*s),2.))*on*exp(-age*9.);c+=vec3(3.4,2.2,1.3)*core*br*smoothstep(0.,.35,s);
      if(head<1.02){vec2 hp=A+D*hd;float r=length(p-hp);float k=br*smoothstep(.1,.95,hd);c+=(vec3(1.,.8,.6)*.0009/(r*r+.00006)*k+vec3(1.,.6,.35)*exp(-r*5.)*.35*k);}
      /* 閃光 */
      float rb=length(p-B);c+=fl*(vec3(1.,.93,.85)*(.02/(rb*rb+.004)+1.1*exp(-rb*1.7)));
      /* 空中爆発の火球と雲 */
      if(burst>.5&&fr>0.){vec2 q=(p-B-vec2(0.,rise*.05))/(fr*.2);float n=fbm(vec3(q*1.6,tm*.25));float dd=1.-length(q*vec2(.8,1.15))+(n-.5)*1.3;float a=smoothstep(0.,.45,dd);c=mix(c,vec3(.5,.36,.3)*(.4+n)+hot(max(0.,1.25-cool*1.2)*n*1.8)*1.8,a*.92);}
      /* 地表衝突のきのこ雲 */
      if(burst<.5&&fr>0.){float S=.1+.34*fr;vec2 q=(p-vec2(B.x,HZ-.01))/S;float hgt=.35+rise*1.05;
        vec2 wq=(vec2(fbm3(vec3(q*2.1,tm*.18)),fbm3(vec3(q*2.1+7.,tm*.18)))-.44)*.62;vec2 z=q+wq;
        float cap=1.-length((z-vec2(0.,hgt))/vec2(.55+.42*rise,.34+.16*rise));float stem=1.-abs(z.x)/(.2+.16*exp(-z.y*3.)+.05*rise);stem=min(stem,(hgt-z.y)*4.);stem=min(stem,(z.y+.1)*6.);
        float base=1.-length((z-vec2(0.,.02))/vec2(.65+1.25*rise,.17+.05*rise));float n=fbm(vec3(q*4.4+wq*2.,tm*.22));
        float dm=max(max(cap,stem*.8),base)+(n-.47)*.85;float a=smoothstep(.02,.3,dm);
        float n2=fbm(vec3((q+vec2(.09,.05))*4.4+wq*2.,tm*.22));float lit=clamp(.34+(z.x*.9+z.y-hgt*.8)*.5+(n-n2)*3.2+(n-.47)*1.1,0.03,1.);float tp=max(0.,1.55-cool*1.45)*(.3+1.1*n)*(.55+.6*smoothstep(-.1,.7,max(cap,stem)));
        vec3 k=mix(vec3(.04,.034,.042),vec3(.66,.34,.21),lit*lit*.6+lit*.4)*.8+hot(tp)*tp*2.2;c=mix(c,k,a*.97);
        float rr=length((p-vec2(B.x,HZ))*vec2(.75,1.));float ring=exp(-pow((rr-blast)/(.012+.05*blast),2.))*step(.001,blast)*(1.-smoothstep(.5,1.5,blast));c+=vec3(.75,.7,.7)*ring*.11*(.4+fbm3(vec3(p*9.,4.))*1.2);}
      float glo=fl*2.+max(0.,1.1-cool)*fr*.9*(1.-burst*.6);vec3 gc=mix(vec3(1.,.45,.18),vec3(1.,.95,.9),clamp(fl,0.,1.));
      /* 山並み */
      float m1=HZ+.015+.1*ridge(p.x+3.,1.7),m2=HZ-.035+.085*ridge(p.x+9.,3.1);
      float dl=exp(-abs(p.x-B.x)*1.6);
      if(p.y<m1)c=mix(vec3(.085,.075,.1),vec3(.2,.13,.12),exp(-(m1-p.y)*18.))*.75+gc*glo*dl*.09*(.5+fbm3(vec3(p*30.,2.)));
      if(p.y<m2)c=vec3(.03,.03,.045)+gc*glo*dl*.06*(.4+fbm3(vec3(p*40.,5.)));
      /* 街並み */
      for(int k=0;k<3;k++){float fk=float(k),W=.05-.0*fk+.018*fk,x=p.x+fk*.37,i=floor(x/W),f=fract(x/W);float tall=pow(h1(i+fk*31.),2.6);float ht=HZ-.085-fk*.055+tall*(.13+.03*fk)*smoothstep(1.3,.2,abs(p.x+.15))+.02*h1(i*3.+fk);float gap=step(.06+.12*h1(i*7.+fk),f)*step(f,.98);
        if(p.y<ht&&gap>0.){vec2 g=vec2(f*W,ht-p.y)*(210.-30.*fk);vec2 id=floor(g),gf=fract(g);float lt=step(.8,h1(id.x*3.1+id.y*17.7+i*5.3+fk))*step(.22,gf.x)*step(gf.x,.78)*step(.3,gf.y)*step(gf.y,.75)*step(1.,id.y);
          float edge=smoothstep(.12,.0,abs(f-(B.x>p.x?.96:.1)));vec3 b=vec3(.012,.013,.02)*(1.+fk*.0);b+=gc*glo*(.018+edge*.14)*dl;b+=lt*vec3(1.,.72,.4)*(.42-.12*fk)*(1.-smoothstep(.0,.6,dust)*.9)*step(h1(id.x+i),1.-sh*.85);c=b;}}
      if(p.y<HZ-.2)c=vec3(.008,.008,.012)+gc*glo*.015;
      /* 衝撃波が運ぶ粉じん */
      float dn2=fbm(vec3(p*2.4+vec2(-tm*1.1,0.),tm*.4));float dz=smoothstep(.0,.65,dust*1.35-(p.y-HZ)*.75+(dn2-.5)*.7)*step(.001,dust);c=mix(c,vec3(.2,.145,.115)*(.45+dn2)+gc*glo*.12,clamp(dz,0.,.94));
      gl_FragColor=vec4(c,1.);}` });
  function drawGround(t, u, r) {
    const b = r.e.burst, tm = u * 18, h = .3; gU.res.value.set(W, H); gU.tm.value = t; gU.burst.value = b ? 1 : 0; gU.B.value.set(W / H < 1 ? -.08 : -.24, b ? .12 : -.25);
    gU.head.value = u < h ? .12 + .88 * (u / h) ** 1.7 : 1 + (u - h) * 3; const a = (u - h) * 18; const E = clamp((Math.log10(Math.max(r.fx.Emt, .1)) + 1) / 5.5, .12, 1); gU.br.value = .6 + E;
    gU.fl.value = a > 0 ? (.8 + 2.8 * E) * Math.exp(-a * .85) * (calm ? .3 : 1) : 0; gU.fr.value = a > 0 ? (b ? (.35 + E) * (1 - Math.exp(-a * .7)) : (.25 + .95 * E) * (1 - Math.exp(-a * .55))) : 0; gU.rise.value = a > 0 ? 1 - Math.exp(-a * .17) : 0; gU.cool.value = a > 0 ? a * .13 : 0; gU.blast.value = a > 0 ? a * .13 : 0;
    const arr = u > .74 ? (u - .74) / .26 : 0; gU.sh.value = arr > 0 ? 1 : 0; gU.dust.value = b ? sm(0, .5, arr) * .3 : sm(0, .7, arr) * (.3 + .42 * E);
    ren.setRenderTarget(rt); ren.clear(); pass(groundM, rt);
    return { shake: arr > 0 ? .011 * Math.exp(-arr * 3) + .001 : (a > 0 && !b ? .0015 * Math.exp(-a * .5) : 0), boom: a > 0, arrive: arr > 0, exp: 1 };
  }

  /* 軌道上から見た衝突 */
  const orb = { s: new T.Scene(), e: makeEarth(), rock: new T.Mesh(new T.BufferGeometry(), null), fl: glowSprite(), st: glowSprite() }; orb.u = rockU(); orb.rock.material = rockMat(orb.u);
  const arcG = (() => { const n = 9000, a = new Float32Array(n * 3), s = new Float32Array(n); seed = 5; for (let i = 0; i < n; i++) { const c = Math.floor(rnd() * 46); a.set([(rnd() < .55 ? c / 46 + rnd() * .012 : rnd()) * 6.2832, rnd(), rnd()], i * 3); s[i] = rnd() } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setAttribute('s', new T.BufferAttribute(s, 1)); return g })();
  const arcM = mat({ ...add, uniforms: { imp: earthU.imp, t1: { value: V3(1, 0, 0) }, tau: { value: 0 }, rng: { value: .3 }, rim: { value: .01 }, k: { value: 1 }, al: { value: 1 } }, vertexShader: `attribute float s;uniform vec3 imp,t1;uniform float tau,rng,rim,k;varying float b,h;void main(){vec3 t2=cross(imp,t1),d=t1*cos(position.x)+t2*sin(position.x);float R=rim+rng*pow(position.y,2.2);float T0=.8+5.*sqrt(R/(rng+.001)),x=(tau-position.z*.7)/T0;float a=rim+(R-rim)*clamp(x,0.,1.);float al=R*1.15*4.*x*(1.-x)*.5;vec3 p=(imp*cos(a)+d*sin(a))*(1.+max(al,0.));b=step(0.,x)*step(x,1.)*(.3+.7*s);h=exp(-x*2.2);vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp((.004+.008*s)*k*(.6+rng)/-q.z,1.2,8.);}`,
    fragmentShader: `varying float b,h;uniform float al;void main(){gl_FragColor=vec4((vec3(1.6,.42,.12)+h*vec3(3.,2.,1.))*b*al*smoothstep(.5,.05,length(gl_PointCoord-.5)),1.);}` });
  orb.arc = new T.Points(arcG, arcM); orb.arc.frustumCulled = false;
  orb.domeM = mat({ transparent: true, depthWrite: false, side: T.FrontSide, uniforms: { tm: { value: 0 }, cool: { value: 0 }, a: { value: 0 }, up: earthU.imp }, vertexShader: NOISE + `varying vec3 o,n,w;uniform float tm;void main(){o=normalize(position);float d=1.+(fbm3(o*3.4+tm*.12)-.44)*.42;n=normalize(mat3(modelMatrix)*o);vec4 W=modelMatrix*vec4(position*d,1.);w=W.xyz;gl_Position=projectionMatrix*viewMatrix*W;}`,
    fragmentShader: NOISE + `varying vec3 o,n,w;uniform float tm,cool,a;void main(){float f=max(dot(normalize(n),normalize(cameraPosition-w)),0.);vec3 wv=vec3(fbm3(o*3.+tm*.1),fbm3(o*3.+7.),fbm3(o*3.+13.))*1.6;float x=fbm(o*4.6+wv+vec3(0.,0.,tm*.15)),y=fbm(o*13.+wv*2.+tm*.1);float t=clamp((1.25-cool*1.1)*(smoothstep(.22,.72,x)*.95+y*.35)*(.6+.55*f),0.,1.5);vec3 c=hot(t)*t*.42+vec3(.16,.12,.1)*(.4+y)*(1.-exp(-cool*2.));gl_FragColor=vec4(c,smoothstep(.02,.42,f*(.65+y*.9))*a);}` });
  orb.dome = new T.Mesh(new T.SphereGeometry(1, 96, 64), orb.domeM); orb.s.add(stars(), orb.e, orb.rock, orb.dome, orb.arc, orb.st, orb.fl);
  function drawOrbit(t, u, r) {
    clear(); earthClean(); const RE = Phys.RE, fx = r.fx, imp = ll(r.site[0], r.site[1]); earthU.imp.value.copy(imp);
    const rf = clamp(fx.fireball / RE, .004, .42), blast = clamp(fx.rGlass / RE, .03, Math.PI), D = r.p.D / RE, k = clamp(Math.max(blast * .8, rf * 3), .13, 1.5), hgt = .5 + k * 1.75;
    const north = V3(0, 1, 0).sub(imp.clone().multiplyScalar(imp.y)).normalize(), east = north.clone().cross(imp).normalize();
    const sun = imp.clone().multiplyScalar(.55).add(east.clone().multiplyScalar(-.75)).add(north.clone().multiplyScalar(.15)).normalize(); earthU.sun.value.copy(sun); orb.u.sun.value.copy(sun); orb.u.col.value.copy(uA.col.value); orb.u.amb.value = .05;
    const swing = lerp(-.25, .22, u), back = north.clone().multiplyScalar(-Math.cos(swing)).add(east.clone().multiplyScalar(Math.sin(swing)));
    const p = imp.clone().multiplyScalar(1 + hgt * lerp(.62, .82, u)).add(back.multiplyScalar(hgt * .85)); look(p, imp.clone().multiplyScalar(lerp(1.02, .93, clamp(k))), 38, north); cam.near = .002; cam.far = 1500; cam.updateProjectionMatrix();
    const h = .3, a = (u - h) * 18, incoming = u < h, sA = Math.sin(r.e.ang * Math.PI / 180), dir = imp.clone().multiplyScalar(-sA).add(east.clone().multiplyScalar(Math.cos(r.e.ang * Math.PI / 180))).normalize();
    orb.rock.visible = incoming && D > .002; orb.st.set(0, 1);
    if (incoming) { const L = (1 - (u / h)) * .72 * hgt, q = imp.clone().add(dir.clone().multiplyScalar(-L)); orb.rock.position.copy(q); orb.rock.scale.setScalar(D / 2); orb.rock.rotation.set(1, t * .1, 0); const inA = sm(.1, 0, L - .02); orb.u.heat.value = inA; orb.u.hd.value.copy(dir); orb.st.position.copy(q); orb.st.set(.12 + 1.6 * inA, .03 * hgt + D * (1.2 + inA) + .05 * inA, [1, .85, .65]) }
    orb.dome.visible = !incoming; orb.arc.visible = !incoming; orb.fl.set(0, 1);
    let white = 0;
    if (!incoming) {
      const g = 1 - Math.exp(-a * .55), rr = rf * (1.1 + .9 * g) * Math.max(g, .12); orb.dome.position.copy(imp).multiplyScalar(1 - rr * .15); orb.dome.scale.setScalar(rr); orb.domeM.uniforms.tm.value = t; orb.domeM.uniforms.cool.value = a * .085; orb.domeM.uniforms.a.value = 1 - sm(5.5, 9.5, a);
      orb.fl.position.copy(imp).multiplyScalar(1 + rf * .4); orb.fl.set(3.2 * Math.exp(-a * .95), hgt * .8 + rf * 3, [1, .9, .78]); orb.fl.material.uniforms.streak.value = .12; white = 1.3 * clamp(k * 1.2) * Math.exp(-a * 2.6);
      earthU.shock.value = blast * (1 - Math.exp(-a * .2)) / (1 - Math.exp(-12.6 * .2)); earthU.shockA.value = 1.3 * Math.exp(-a * .12); earthU.burn.value = clamp(Math.max(fx.burn3, fx.rWall * .8) / RE, .01, 3.1) * sm(.5, 5, a);
      earthU.glow.value = Math.max(clamp(fx.crater / RE * .9, .008, 3), rf * .8) * (.4 + .6 * g) * (fx.sterile ? 1 + sm(3, 12, a) * 1.6 : 1); earthU.glowA.value = fx.sterile ? 1.3 - a * .02 : 1.35 * Math.exp(-a * .1);
      if (fx.global === 2) { earthU.far.value = lerp(.05, 3.3, sm(2, 11, a)); earthU.farA.value = (fx.sterile ? 2.6 : 1.1) * sm(2, 5, a) * (fx.sterile ? 1 : 1 - .5 * sm(9, 12.6, a)); earthU.veil.value = lerp(.05, 3.6, sm(5, 13, a)); earthU.veilA.value = .9 * sm(5, 10, a) }
      else if (fx.global) { earthU.veil.value = clamp(rf * 9, .1, .9) * sm(3, 12, a); earthU.veilA.value = .75 * sm(3, 9, a) }
      const A = arcM.uniforms; A.t1.value.copy(east); A.tau.value = a * (fx.global === 2 ? .62 : .8); A.rng.value = clamp(blast * (fx.global === 2 ? 1.1 : .75), .06, 2.7); A.rim.value = rf * .5; A.k.value = pix(); A.al.value = 1 - sm(7, 12, a) * .7;
    }
    ren.render(orb.s, cam); return { white, boom: !incoming, shake: !incoming ? .004 * Math.exp(-a * .7) : 0 };
  }

  const useOrbit = r => r.fx.fireball > 8000;
  const draw = { approach: drawApproach, intercept: drawIntercept, traj: drawTraj, solar: drawSolar, fate: drawFate, flyby: drawFlyby, entry: drawEntry, impact: (t, u, r) => useOrbit(r) ? drawOrbit(t, u, r) : drawGround(t, u, r), map: () => { clear(); return {} } };
  const api = {
    set(r) { R = r; setRock(r.p.D, r.p.rho); buildTraj(r) }, resize, useOrbit,
    render(id, t, u, fade) { const o = draw[id](t, u, R) || {}; o.t = t; o.fade = fade; finish(o); return o },
    load() { load('day', 'data/earth_day.jpg'); load('night', 'data/earth_night.jpg'); load('aux', 'data/earth_aux.jpg') }
  };
  return api;
};
