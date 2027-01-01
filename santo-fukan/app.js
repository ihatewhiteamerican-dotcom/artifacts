// Three-city viewer: globe, city camera, expressway drive, post-processing and the interface.
const $=s=>document.querySelector(s),V3=THREE.Vector3,FILM=/film/.test(location.search);
const U={uT:{value:0},uNight:{value:1},uFogK:{value:6e-5},uLamp:{value:1},uSun:{value:new V3(-.46,.67,.58).normalize()},uSunC:{value:new V3()},uAmb:{value:new V3()},uHor:{value:new V3()},uZen:{value:new V3()},uGlow:{value:new V3(1,.62,.32)},uEgo:{value:new V3()},uEgoD:{value:new V3(1,0,0)},uEgoOn:{value:0},uDrive:{value:0},uCity:{value:0},uPx:{value:800},uTun:{value:0},uOn:{value:1}};
const raw=(vs,fs,o={},u={})=>new THREE.RawShaderMaterial({vertexShader:vs,fragmentShader:fs,glslVersion:THREE.GLSL3,uniforms:{...U,...u},...o});
const MAT={};
MAT.bld=raw(BLD_VS,BLD_FS,{},{uS:{value:.25}});MAT.fac=raw(BLD_VS,BLD_FS,{},{uS:{value:1}});
MAT.hwy=raw(HWY_VS,HWY_FS,{side:THREE.DoubleSide});
MAT.hole=raw(GND_VS,'precision highp float;out vec4 o;void main(){o=vec4(0);}',{colorWrite:false,depthWrite:false,side:THREE.DoubleSide,stencilWrite:true,stencilRef:1,stencilFunc:THREE.AlwaysStencilFunc,stencilZPass:THREE.ReplaceStencilOp});
MAT.lm=raw(LM_VS,LM_FS,{side:THREE.DoubleSide});MAT.car=raw(LM_VS,LM_FS,{side:THREE.DoubleSide,defines:{INST:1}});
const add={blending:THREE.AdditiveBlending,depthWrite:false,transparent:true};
MAT.pt=raw(PT_VS,PT_FS,add,{uBlink:{value:0}});MAT.blink=raw(PT_VS,PT_FS,add,{uBlink:{value:1}});MAT.lampPt=raw(PT_VS,PT_FS,add,{uBlink:{value:0},uOn:{value:1}});
MAT.sky=raw(SKY_VS,SKY_FS,{side:THREE.BackSide,depthWrite:false});

const canvas=$('#gl');const R=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:FILM});
R.autoClear=false;R.outputColorSpace=THREE.LinearSRGBColorSpace;R.info.autoReset=true;
const cityScene=new THREE.Scene(),globeScene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(45,1,1,60000);
const sky=new THREE.Mesh(new THREE.SphereGeometry(10,32,20),MAT.sky);sky.frustumCulled=false;sky.renderOrder=-10;cityScene.add(sky);

// ---- post-processing
const Q=new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)));Q.frustumCulled=false;const qs=new THREE.Scene();qs.add(Q);const qc=new THREE.Camera();
const rt=(w,h,o={})=>new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,depthBuffer:false,...o});let T0,T1,T2,T3,T4;let pr=1,W=1,H=1;
const pm=(f,u)=>new THREE.RawShaderMaterial({vertexShader:QUAD_VS,fragmentShader:f,glslVersion:THREE.GLSL3,uniforms:u,depthTest:false,depthWrite:false});
const mBr=pm(BRIGHT_FS,{tA:{value:null},uPx:{value:new THREE.Vector2()},uTh:{value:.75}}),mBl=pm(BLUR_FS,{tA:{value:null},uD:{value:new THREE.Vector2()}}),mOut=pm(OUT_FS,{tA:{value:null},tB:{value:null},tC:{value:null},uEx:{value:1},uBl:{value:.5},uFade:{value:0},uFadeC:{value:new V3()},uT:U.uT});
function size(){W=innerWidth;H=innerHeight;R.setPixelRatio(pr);R.setSize(W,H,false);const w=Math.max(2,Math.floor(W*pr)),h=Math.max(2,Math.floor(H*pr));for(const t of[T0,T1,T2,T3,T4])t&&t.dispose();T0=rt(w,h,{depthBuffer:true,stencilBuffer:true,samples:FILM?4:(pr>1.3?2:4)});T1=rt(w>>2,h>>2);T2=rt(w>>2,h>>2);T3=rt(w>>4,h>>4);T4=rt(w>>4,h>>4);cam.aspect=W/H;U.uPx.value=h;}
const pass=(m,t)=>{Q.material=m;R.setRenderTarget(t);R.render(qs,qc);};
function draw(scene){R.setRenderTarget(T0);R.clear(true,true,true);R.render(scene,cam);
 mBr.uniforms.tA.value=T0.texture;mBr.uniforms.uPx.value.set(1/T0.width,1/T0.height);pass(mBr,T1);
 const bl=(a,b,n,k)=>{for(let i=0;i<n;i++){mBl.uniforms.tA.value=a.texture;mBl.uniforms.uD.value.set(k*(i+1)/a.width,0);pass(mBl,b);mBl.uniforms.tA.value=b.texture;mBl.uniforms.uD.value.set(0,k*(i+1)/a.height);pass(mBl,a);}};
 bl(T1,T2,1,1);mBl.uniforms.tA.value=T1.texture;mBl.uniforms.uD.value.set(1/T1.width,0);pass(mBl,T3);bl(T3,T4,2,1);
 mOut.uniforms.tA.value=T0.texture;mOut.uniforms.tB.value=T1.texture;mOut.uniforms.tC.value=T3.texture;pass(mOut,null);}

// ---- time of day
const TOD={day:{sun:[-.46,.67,.58],sc:[2.75,2.45,2.05],amb:[.36,.46,.62],hor:[.60,.72,.86],zen:[.10,.24,.56],n:0,ex:.86,bl:.10,fog:4.2e-5,th:1.6,glow:[0,0,0]},
 dusk:{sun:[-.86,.12,.50],sc:[1.15,.46,.20],amb:[.075,.115,.24],hor:[.46,.25,.24],zen:[.035,.08,.26],n:.88,ex:1.08,bl:.45,fog:4.2e-5,th:1.0,glow:[1,.58,.30]},
 night:{sun:[.35,.6,-.5],sc:[.014,.02,.036],amb:[.014,.020,.038],hor:[.050,.042,.062],zen:[.004,.007,.021],n:1,ex:1.12,bl:.55,fog:5.5e-5,th:.8,glow:[1,.60,.30]}};
const flat=t=>{const a=TOD[t];return[...a.sun,...a.sc,...a.amb,...a.hor,...a.zen,a.n,a.ex,a.bl,a.fog,a.th,...a.glow];};
let tod='night',tv=flat('night'),tt=flat('night');
function applyTod(){const v=tv;U.uSun.value.set(v[0],v[1],v[2]).normalize();U.uSunC.value.set(v[3],v[4],v[5]);U.uAmb.value.set(v[6],v[7],v[8]);U.uHor.value.set(v[9],v[10],v[11]);U.uZen.value.set(v[12],v[13],v[14]);U.uNight.value=v[15];mOut.uniforms.uEx.value=v[16];mOut.uniforms.uBl.value=v[17];U.fog0=v[18];mBr.uniforms.uTh.value=v[19];U.uGlow.value.set(v[20],v[21],v[22]);}
function setTod(t,now){tod=t;tt=flat(t);if(now)tv=tt.slice();document.querySelectorAll('[data-tod]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tod===t));}

// ---- city data
const BASE=window.ASSET||'';
async function grab(u,on){const r=await fetch(BASE+u);if(!r.ok)throw new Error(u+' '+r.status);if(!r.body||!on)return r.arrayBuffer();const rd=r.body.getReader(),ch=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);n+=value.length;on(n);}const o=new Uint8Array(n);let p=0;for(const c of ch){o.set(c,p);p+=c.length;}return o.buffer;}
const tex=u=>new Promise((ok,no)=>new THREE.TextureLoader().load(BASE+u,t=>{t.flipY=false;t.colorSpace=THREE.NoColorSpace;t.anisotropy=4;t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping;ok(t);},undefined,()=>no(new Error(u))));
const SIZE={tokyo:3696400,nyc:2458600,shanghai:1591300};
// building records travel as base64 lines in JSON; every line is a multiple of 4 characters
const unpack=buf=>{const L=JSON.parse(new TextDecoder().decode(buf)),P=L.map(s=>atob(s));const o=new Uint8Array(P.reduce((a,s)=>a+s.length,0));let p=0;for(const s of P)for(let i=0;i<s.length;i++)o[p++]=s.charCodeAt(i);return o.buffer;};
let city=null,cur=null,loading=null;const roadData={};
async function loadCity(k){if(cur===k&&city)return;while(loading)await loading;if(cur===k&&city)return;let fin;loading=new Promise(r=>fin=r);
 try{prog(.02,CITY[k].ja+'の建物データを受信中');
  const jobs=[grab(k+'_buildings.json',n=>prog(.02+.45*Math.min(1,n/SIZE[k]),CITY[k].ja+'の建物データを受信中')),tex(k+'.webp'),tex(k+'_sh.webp'),k==='tokyo'?fetch(BASE+'shuto.json').then(r=>r.json()):null];
  const[buf,t0,t1,road]=await Promise.all(jobs);if(city){cityScene.remove(city.root);city.root.traverse(o=>{o.geometry&&o.geometry.dispose();});city.tex.forEach(t=>t.dispose());}
  const root=new THREE.Group(),c=CITY[k];const B=await buildBuildings(unpack(buf),MAT.bld,p=>prog(.5+.4*p,'建物を組み立て中'));root.add(B.group);
  const gm=raw(GND_VS,GND_FS,{stencilWrite:true,stencilRef:1,stencilFunc:THREE.NotEqualStencilFunc},{tSem:{value:t0},tSh:{value:t1},uH:{value:new THREE.Vector2(c.hx,c.hy)}});
  const g=new THREE.Mesh(new THREE.PlaneGeometry(90000,90000).rotateX(-Math.PI/2),gm);g.renderOrder=2;g.frustumCulled=false;root.add(g);
  const li=[],L=landmarks(k,li);const lm=new THREE.Mesh(L.M.geo(),MAT.lm);lm.frustumCulled=false;root.add(lm);if(L.F.p.length)root.add(L.F.mesh(MAT.fac));
  const P=[],C=[],S=[];for(const[x,y,z]of B.tall){P.push(x,y+2,z);C.push(1,.08,.05);S.push(3.4);}for(const a of li.filter(a=>a[3]===1)){P.push(a[0],a[1],a[2]);C.push(1,.1,.06);S.push(8);}root.add(points(P,C,S,MAT.blink));
  const br=li.filter(a=>a[3]===2);if(br.length)root.add(points(br.flatMap(a=>a.slice(0,3)),br.flatMap(()=>[1,.82,.6]),br.map(()=>5),MAT.pt));
  city={root,B,lm,tex:[t0,t1],gm};
  if(road){prog(.93,'首都高を敷設中');await pause();setupDrive(road,root);}
  U.uCity.value=c.i;cityScene.add(root);cur=k;prog(1,'');
 }finally{loading=null;fin();}}
function points(P,C,S,m){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setAttribute('aSz',new THREE.Float32BufferAttribute(S,1));const p=new THREE.Points(g,m);p.frustumCulled=false;p.renderOrder=5;return p;}
function prog(f,t){$('#bar').style.transform=`scaleX(${f})`;$('#msg').textContent=t;$('#load').hidden=f>=1;}

// ---- expressway drive
const D={on:false,s:0,v:0,cruise:72,view:0,cars:[],pause:false};
function setupDrive(road,root){
 const H=buildHighway(road);D.h=H;root.add(H.group);H.hole.renderOrder=1;root.add(H.hole);
 const mk=o=>{const p=new Float32Array(o.p.length);for(let i=0;i<p.length;i+=3){p[i]=o.p[i]/100;p[i+1]=o.p[i+2]/100;p[i+2]=-o.p[i+1]/100;}const n=p.length/3,nl=new Float32Array(n);for(let i=0;i<n;i++){let s=0;for(let j=-9;j<=9;j++)s+=o.n[clamp(i+j,0,n-1)];nl[i]=s/19;}return{p,n,nl,t:o.t,m:o.m};};
 D.lead=mk(road.drive.lead);D.loop=mk(road.drive.loop);D.sj=mk(road.drive.shinjuku);D.Ls=(D.sj.n-1)*4;D.Ll=(D.lead.n-1)*4;D.Lo=(D.loop.n-1)*4;
 // opposite carriageway: nearest centre-line point on the right, running the other way
 const G=new Map(),key=(x,z)=>Math.round(x/24)+','+Math.round(z/24);for(const c of road.chains){const n=c.p.length/5;for(let i=0;i<n-1;i++){const a=[c.p[i*5]/10,c.p[i*5+2]/10,-c.p[i*5+1]/10],b=[c.p[i*5+5]/10,0,-c.p[i*5+6]/10];const L=Math.hypot(b[0]-a[0],b[2]-a[2])||1;const k=key(a[0],a[2]);(G.get(k)||G.set(k,[]).get(k)).push([...a,(b[0]-a[0])/L,(b[2]-a[2])/L]);}}
 for(const o of[D.lead,D.loop,D.sj]){o.op=new Float32Array(o.n);for(let i=0;i<o.n;i++){const x=o.p[i*3],y=o.p[i*3+1],z=o.p[i*3+2],j=Math.min(i+1,o.n-1),h=Math.max(0,j-1);let tx=o.p[j*3]-o.p[h*3],tz=o.p[j*3+2]-o.p[h*3+2];const L=Math.hypot(tx,tz)||1;tx/=L;tz/=L;let best=0,bd=1e9;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const q of G.get((Math.round(x/24)+a)+','+(Math.round(z/24)+b))||[]){const rx=q[0]-x,rz=q[2]-z,lat=-rx*tz+rz*tx,lon=rx*tx+rz*tz;if(Math.abs(lon)<9&&lat>5.5&&lat<19&&Math.abs(q[1]-y)<1.6&&q[3]*tx+q[4]*tz<-.8&&lat<bd){bd=lat;best=lat;}}o.op[i]=best;}
  const s=o.op.slice();for(let i=0;i<o.n;i++){if(!s[i])continue;let a=0,c=0;for(let j=-12;j<=12;j++){const q=s[clamp(i+j,0,o.n-1)];if(q){a+=q;c++;}}o.op[i]=c>18?a/c:0;}}
 // lamp posts along the route, and glowing dots for the whole network
 const near=[],P=[],C=[],S=[],cell=new Set();for(const o of[D.lead,D.loop,D.sj])for(let i=0;i<o.n;i+=3)for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)cell.add((Math.round(o.p[i*3]/40)+a)+','+(Math.round(o.p[i*3+2]/40)+b));
 for(const l of H.lamps){P.push(l[0]+l[4]*-1.8,l[1]+9,l[2]+l[3]*1.8);C.push(1,.70,.38);S.push(3.2);if(cell.has(Math.round(l[0]/40)+','+Math.round(l[2]/40)))near.push(l);}
 D.dots=points(P,C,S,MAT.lampPt);root.add(D.dots);
 const M=new Mesh3();M.beam([0,0,0],[0,8.6,0],.17,[.35,.36,.36]);M.beam([0,8.5,0],[0,9.2,1.9],.12,[.35,.36,.36]);M.box(0,9.1,2.1,.34,.1,.9,0,[1,.78,.50],11);const lg=M.geo();const im=new THREE.InstancedMesh(lg,MAT.car,near.length);im.geometry.setAttribute('iCol',new THREE.InstancedBufferAttribute(new Float32Array(near.length*3).fill(.4),3));const m=new THREE.Matrix4();near.forEach((l,i)=>{m.makeBasis(new V3(l[3],0,l[4]),new V3(0,1,0),new V3(-l[4],0,l[3])).setPosition(l[0],l[1]-.2,l[2]);im.setMatrixAt(i,m);});im.frustumCulled=false;D.g=new THREE.Group();D.g.add(im);
 // cars
 const kinds=[0,1,2],N=[26,14,12];D.inst=kinds.map((k,i)=>{const g=carGeo(k);const q=new THREE.InstancedMesh(g,MAT.car,N[i]);g.setAttribute('iCol',new THREE.InstancedBufferAttribute(new Float32Array(N[i]*3),3));q.frustumCulled=false;D.g.add(q);return q;});
 const cols=[[.70,.70,.70],[.03,.03,.035],[.30,.31,.33],[.75,.74,.70],[.10,.14,.26],[.36,.03,.03],[.55,.57,.60]];const rnd=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647;})();
 // lanes keep their own order and spacing, so cars never overlap: same way left/right, oncoming left/right
 D.cars=[];const used=[0,0,0],lanes=[[0,0,[0,2,0,1,0,2,0,0,1,0,2,0,0,1,0,2,0]],[0,1,[0,1,0,0,1,0]],[1,0,[0,2,0,1,0,0,2,0,1,0,0,2,0]],[1,1,[0,0,1,0,0,1,0,0]]];
 const addCar=(k,op,lane,off,me,c)=>{const i=used[k]++;if(i>=N[k])return;D.inst[k].geometry.attributes.iCol.setXYZ(i,...c);D.cars.push({k,i,op:!!op,me,off,lane});};addCar(0,0,1,0,true,[.60,.62,.65]);
 for(const[op,lane,ks]of lanes)ks.forEach((k,j)=>{const g=790/ks.length;let off=-140+(j+.5)*g+(rnd()-.5)*(g-24)*.8;if(!op&&lane&&Math.abs(off)<34)off=off<0?-40:46;const c=k===1?[.012,.018,.05]:k===2?[[.62,.63,.64],[.10,.16,.32],[.55,.56,.52],[.62,.63,.64]][Math.floor(rnd()*4)]:cols[Math.floor(rnd()*cols.length)];addCar(k,op,lane,off,false,c);});
 D.cars[0].op=false;
 // green guide signs ahead of junctions
 const EN={'芝浦JCT':'Shibaura','浜崎橋JCT':'Hamazakibashi','汐留JCT':'Shiodome','西銀座JCT':'Nishi-Ginza','京橋JCT':'Kyobashi','江戸橋JCT':'Edobashi','神田橋JCT':'Kandabashi','竹橋JCT':'Takebashi','三宅坂JCT':'Miyakezaka','谷町JCT':'Tanimachi','一ノ橋JCT':'Ichinohashi','西新宿JCT':'Nishi-Shinjuku'};
 const post=new Mesh3();D.signs=[];for(const o of[D.lead,D.loop,D.sj])for(const[nm,at,jc]of o.m){if(!jc||(o===D.sj&&at<1700&&nm!=='三宅坂JCT'))continue;let i=Math.round((at-330)/4);let ok=false;for(let q=0;q<40&&!ok;q++){if(i>4&&!o.t[i]&&!o.t[Math.min(o.n-1,i+12)]&&!o.t[Math.max(0,i-4)])ok=true;else i--;}if(!ok||i<5)continue;const d=Math.round((at-i*4)/50)*50;
  const cv=document.createElement('canvas');cv.width=768;cv.height=320;const x=cv.getContext('2d');x.fillStyle='#fff';rr(x,0,0,768,320,26);x.fillStyle='#006c43';rr(x,9,9,750,302,20);x.fillStyle='#fff';x.textAlign='center';const F='"Zen Kaku Gothic New","Hiragino Sans","Noto Sans CJK JP","Noto Sans JP",sans-serif';let fs=118;x.font=`900 ${fs}px ${F}`;const base=nm.replace('JCT','');while(x.measureText(base).width>430){fs-=6;x.font=`900 ${fs}px ${F}`;}x.fillText(base,290,140);x.font=`700 74px ${F}`;x.fillText('JCT',628,138);x.font=`500 48px ${F}`;x.fillText((EN[nm]||''),290,206);x.font=`900 62px ${F}`;x.fillText(d+'m',628,214);x.fillRect(40,232,688,4);x.font=`700 42px ${F}`;x.fillText(o===D.lead?'首都高速  11号台場線・都心環状線':o===D.sj?'首都高速  4号新宿線':'首都高速  都心環状線',384,288);
  const t=new THREE.CanvasTexture(cv);t.anisotropy=8;const f=dirOf(o,i),px=o.p[i*3],py=o.p[i*3+1],pz=o.p[i*3+2];const lx=f.z,lz=-f.x,hw=o.nl[i]*3.25/2+1.3;const g=new THREE.BufferGeometry();const c=(l,y)=>[px+lx*l-f.x*.2,py+y,pz+lz*l-f.z*.2];
  const w=6.6,h=2.75,m0=.2;g.setAttribute('position',new THREE.Float32BufferAttribute([...c(m0+w/2,5.5),...c(m0-w/2,5.5),...c(m0-w/2,5.5+h),...c(m0+w/2,5.5+h)],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3]);const mt=raw(SIGN_VS,SIGN_FS,{side:THREE.DoubleSide},{tMap:{value:t}});const s=new THREE.Mesh(g,mt);D.g.add(s);D.signs.push({cv,t});
  const e=(l,y)=>[px+lx*l,py+y,pz+lz*l];for(const l of[hw,-hw])post.beam(e(l,-1),e(l,8.5),.38,[.40,.42,.42]);for(const y of[6.1,7.9])post.beam(e(hw,y),e(-hw,y),.26,[.40,.42,.42]);}
 // cross streets over the open cut
 const o=D.loop;for(let i=20;i<o.n-20;i+=31){let ok=true;for(let j=-5;j<=5;j++)if(o.t[i+j]||o.p[(i+j)*3+1]>-4.6)ok=false;if(!ok)continue;const f=dirOf(o,i),a=Math.atan2(f.z,f.x);const op=o.op[i]||0;post.box(o.p[i*3]-f.z*op/2,-1.0,o.p[i*3+2]+f.x*op/2,15,1.05,o.nl[i]*3.25+op+6,a,[.15,.15,.148],.02);for(const s of[-1,1])post.box(o.p[i*3]-f.z*op/2+f.x*7.4*s,0,o.p[i*3+2]+f.x*op/2+f.z*7.4*s,.25,1.1,o.nl[i]*3.25+op+6,a,[.45,.47,.46],.12);}
 // Rainbow Bridge, set on the real alignment
 {const l=D.lead,[bx,bz]=toXZ('tokyo',35.6366,139.7637);let bi=0,bd=1e9;for(let i=0;i<l.n;i++){const d=Math.hypot(l.p[i*3]-bx,l.p[i*3+2]-bz);if(d<bd){bd=d;bi=i;}}const f=dirOf(l,bi),op=(l.op[bi]||9.5)/2,cx=l.p[bi*3]-f.z*op,cz=l.p[bi*3+2]+f.x*op,li=[];const m3=new Mesh3();suspension(m3,[cx-f.x*285,cz-f.z*285],[cx+f.x*285,cz+f.z*285],{w:27,top:127,deck:50.6,side:115,col:[.50,.52,.53],e:.30,leg:7.5,cable:1.0,cc:[.62,.64,.64],ce:1.1,nodeck:1,cross:[20,37,86,122]});
  const P2=[],C2=[],S2=[];for(let t=-400;t<=400;t+=16){const u=Math.abs(t)<285?(t/285):0,y=Math.abs(t)<285?54+(127-54)*u*u:52+(127-52)*Math.pow(1-(Math.abs(t)-285)/115,1.35);for(const s of[-13.5,13.5]){P2.push(cx+f.x*t-f.z*s,y+1.2,cz+f.z*t+f.x*s);const k=(t/16&1);C2.push(...(k?[.75,1,.85]:[1,.95,.85]));S2.push(5);}}
  const b=new THREE.Mesh(m3.geo(),MAT.lm);b.frustumCulled=false;root.add(b);root.add(points(P2,C2,S2,MAT.pt));
  const dk=new Mesh3();for(let q=-26;q<26;q++){const i0=clamp(bi+q*4,0,l.n-1),i1=clamp(i0+4,0,l.n-1),g=(i,dy,s)=>{const F=dirOf(l,i),o=(l.op[i]||9.5)/2-s;return[l.p[i*3]-F.z*o,l.p[i*3+1]+dy,l.p[i*3+2]+F.x*o];};dk.beam(g(i0,-2.9,0),g(i1,-2.9,0),24,[.5,.51,.51],.08,1.8);dk.beam(g(i0,-8.6,0),g(i1,-8.6,0),24,[.5,.51,.51],.08,1.1);for(const s of[-11.8,11.8]){const m=(i0+i1)>>1;dk.beam(g(i0,-8.4,s),g(m,-3.6,s),.5,[.6,.61,.61],.2);dk.beam(g(m,-3.6,s),g(i1,-8.4,s),.5,[.6,.61,.61],.2);}}const dm=new THREE.Mesh(dk.geo(),MAT.lm);dm.frustumCulled=false;root.add(dm);}
 const pm2=new THREE.Mesh(post.geo(),MAT.lm);pm2.frustumCulled=false;D.g.add(pm2);D.g.visible=false;root.add(D.g);
 // route map
 const all=[...Array.from({length:D.sj.n},(_,i)=>[D.sj.p[i*3],D.sj.p[i*3+2]]),...Array.from({length:D.lead.n},(_,i)=>[D.lead.p[i*3],D.lead.p[i*3+2]]),...Array.from({length:D.loop.n},(_,i)=>[D.loop.p[i*3],D.loop.p[i*3+2]])];const xs=all.map(a=>a[0]),zs=all.map(a=>a[1]);D.bb=[Math.min(...xs)-200,Math.min(...zs)-200,Math.max(...xs)+200,Math.max(...zs)+200];$('#map').setAttribute('viewBox',`${D.bb[0]} ${D.bb[1]} ${D.bb[2]-D.bb[0]} ${D.bb[3]-D.bb[1]}`);const pth=(o)=>{let s='M';for(let i=0;i<o.n;i+=8)s+=o.p[i*3].toFixed(0)+' '+o.p[i*3+2].toFixed(0)+' ';return s;};$('#m1').setAttribute('d',pth(D.lead));$('#m2').setAttribute('d',pth(D.loop)+'Z');$('#m3').setAttribute('d',pth(D.sj));
}
function rr(x,a,b,w,h,r){x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.fill();}
const dirOf=(o,i)=>{const a=Math.max(0,i-1),b=Math.min(o.n-1,i+1);return new V3(o.p[b*3]-o.p[a*3],o.p[b*3+1]-o.p[a*3+1],o.p[b*3+2]-o.p[a*3+2]).normalize();};
function at(s){let o=D.lead,q=s;if(D.toSj){o=D.sj;q=clamp(s,0,D.Ls-1);}else if(s>=D.Ll){o=D.loop;q=(s-D.Ll)%D.Lo;}else if(s<0)q=0;const f=q/4,i=Math.min(o.n-2,Math.floor(f)),t=f-i,p=o.p,j=i*3;const g=(k)=>lerp(p[j+k],p[j+3+k],t);const d0=dirOf(o,i),d1=dirOf(o,i+1);return{x:g(0),y:g(1),z:g(2),d:d0.lerp(d1,t).normalize(),n:lerp(o.nl[i],o.nl[i+1],t),tun:o.t[i],op:o.op[i]&&o.op[i+1]?lerp(o.op[i],o.op[i+1],t):0,o,i};}
const up=new V3(0,1,0),mtx=new THREE.Matrix4();
function place(c,s,dir){const a=at(s);let l;if(dir<0){if(!a.op||s<0)return null;l=-(a.op+(c.lane?-1.5:1.6));}else{const k=Math.max(0,a.n-1)*3.25;l=k/2-c.lane*Math.min(k,3.25);}const f=a.d.clone().multiplyScalar(dir),r=new V3().crossVectors(f,up).normalize(),u=new V3().crossVectors(r,f);const lx=a.d.z,lz=-a.d.x;mtx.makeBasis(f,u,r).setPosition(a.x+lx*l,a.y+.05,a.z+lz*l);return a;}
let laneNow=1,laneT=1,laneClock=0;
function stepDrive(dt){
 if(!D.pause){const cv=D.cruise/3.6;D.v+=clamp(cv-D.v,-6*dt,3.2*dt);D.s+=D.v*dt;}
 laneNow+=(laneT-laneNow)*Math.min(1,dt*.9);
 const me=D.cars[0];me.off=0;me.lane=laneNow;
 for(const c of D.cars){if(!c.me&&!D.pause){const v=(c.op?(c.lane>.5?76:66):(c.lane>.5?D.cruise+.8*Math.sin(D.s/210):64))/3.6;let rel=(c.op?-v:v)-D.v;c.off+=rel*dt;if(c.off>640)c.off-=790;if(c.off<-150)c.off+=790;}
  const s=D.s+c.off;let hide=c.me?D.view===0:false;const a=place(c,s,c.op?-1:1);if(!a||(!c.me&&!c.op&&a.n<1.75&&Math.abs(c.off)<26)||s<2)hide=true;if(hide)mtx.makeScale(0,0,0);D.inst[c.k].setMatrixAt(c.i,mtx);}
 D.inst.forEach(q=>q.instanceMatrix.needsUpdate=true);
}
const camL=new V3(),tmp=new V3();let roll=0;
function driveCam(dt){const a=at(D.s),b=at(D.s+16),c=at(D.s+34);const k=Math.max(0,a.n-1)*3.25,l=k/2-laneNow*Math.min(k,3.25);const lx=a.d.z,lz=-a.d.x;U.uEgo.value.set(a.x+lx*l,a.y+.7,a.z+lz*l);U.uEgoD.value.copy(a.d);U.uEgoOn.value=U.uNight.value;U.uTun.value+=((a.tun?1:0)-U.uTun.value)*Math.min(1,dt*5);
 const k2=Math.max(0,c.n-1)*3.25,l2=k2/2-laneNow*Math.min(k2,3.25);tmp.set(c.x+c.d.z*l2,c.y,c.z-c.d.x*l2);
 const bump=Math.sin(D.s*.9)*.006+Math.exp(-Math.pow(((D.s%36)-18)*1.6,2))*.03;
 if(D.view===0){cam.position.set(a.x+lx*(l-.28)+a.d.x*.4,a.y+1.62+bump,a.z+lz*(l-.28)+a.d.z*.4);tmp.y+=1.9;cam.fov=W>H?52:66;}
 else{const e=at(Math.max(0,D.s-11));cam.position.set(e.x+e.d.z*l*.9,e.y+(a.tun?2.9:3.5),e.z-e.d.x*l*.9);tmp.y+=1.4;cam.fov=W>H?50:62;}
 const turn=a.d.x*c.d.z-a.d.z*c.d.x;roll+=(clamp(-turn*.05,-.03,.03)-roll)*Math.min(1,dt*3);cam.up.set(0,1,0);cam.lookAt(tmp);cam.rotateZ(roll);cam.near=.25;cam.far=26000;if(D.cam)D.cam(a,l);}

// ---- globe
const RE=6371;let globe,atm;const gU={tE:{value:null},uS:{value:new V3()},uT:U.uT};
const llv=(la,lo,r=1)=>{const a=la*Math.PI/180,b=lo*Math.PI/180;return new V3(Math.sin(b)*Math.cos(a)*r,Math.sin(a)*r,Math.cos(b)*Math.cos(a)*r);};
async function setupGlobe(){const t=await tex('earth.webp');t.wrapS=THREE.RepeatWrapping;gU.tE.value=t;const g=new THREE.SphereGeometry(RE,160,100);globe=new THREE.Mesh(g,new THREE.RawShaderMaterial({vertexShader:GLOBE_VS,fragmentShader:GLOBE_FS,glslVersion:THREE.GLSL3,uniforms:gU}));atm=new THREE.Mesh(new THREE.SphereGeometry(RE*1.045,100,60),new THREE.RawShaderMaterial({vertexShader:GLOBE_VS,fragmentShader:ATM_FS,glslVersion:THREE.GLSL3,uniforms:gU,side:THREE.BackSide,...add}));globeScene.add(globe,atm);
 const P=[],C=[],S=[];let s=11;const r=()=>(s=(s*16807)%2147483647)/2147483647;for(let i=0;i<2200;i++){const z=r()*2-1,a=r()*6.283,q=Math.sqrt(1-z*z),b=Math.pow(r(),6);P.push(q*Math.cos(a)*90000,z*90000,q*Math.sin(a)*90000);C.push(.25+b,.27+b,.32+b);S.push(120+260*b);}const st=points(P,C,S,raw(PT_VS,PT_FS,{...add,uniforms:{}},{uBlink:{value:0},uNight:{value:1}}));globeScene.add(st);}

// ---- camera state
const st={mode:'globe',k:'tokyo',x:0,z:0,D:3000,az:.6,el:.6,la:30,lo:135,alt:15000};let fly=null,orbit=0,fade=null;
const PL={
 tokyo:[['東京タワー',35.65858,139.74543,1150,-.55,.36,1],['レインボーブリッジ',35.6366,139.7637,1500,2.2,.26,1],['東京スカイツリー',35.71006,139.8107,1900,.4,.30,1],['丸の内・皇居',35.6815,139.7640,1700,1.3,.50],['新宿',35.6905,139.6950,1500,.7,.42],['渋谷',35.6590,139.7010,1400,.2,.45],['銀座',35.6715,139.7650,1200,-.4,.5],['六本木',35.6625,139.7310,1500,.5,.42],['浅草',35.7125,139.7960,1200,1.0,.5],['お台場',35.6290,139.7760,1900,.1,.38],['東京 全景',35.6720,139.7560,14500,0,1.0]],
 nyc:[['エンパイア・ステート・ビル',40.74844,-73.98566,1450,.5,.34,1],['ワン・ワールド・トレード・センター',40.71274,-74.01338,1700,.75,.32,1],['クライスラー・ビル',40.75162,-73.97546,1050,2.2,.36,1],['自由の女神',40.68925,-74.0445,460,-.6,.24,1],['ブルックリン橋',40.7060,-73.9969,1250,.95,.28,1],['セントラル・パーク',40.7800,-73.9670,3600,.5,.55],['タイムズスクエア',40.7580,-73.9855,1100,.5,.52],['ロウアー・マンハッタン',40.7070,-74.0110,2100,.2,.30],['クイーンズボロ橋',40.7563,-73.9548,1500,2.4,.32],['ニューヨーク 全景',40.7450,-73.9850,16000,.5,.95]],
 shanghai:[['東方明珠電視塔',31.2419,121.49527,1250,.9,.34,1],['上海タワー',31.23560,121.5013,1700,1.2,.34,1],['上海環球金融中心',31.23658,121.5030,1300,-.6,.36,1],['金茂タワー',31.23726,121.5014,1150,2.6,.38,1],['外灘',31.2385,121.4865,1500,1.35,.30],['人民広場',31.2320,121.4700,1500,.3,.48],['南浦大橋',31.2080,121.5000,1900,.6,.36],['世紀公園',31.2200,121.5480,2600,-.4,.5],['上海 全景',31.2350,121.4950,14500,0,1.0]]};
const angd=(a,b)=>{let d=(b-a)%(2*Math.PI);if(d>Math.PI)d-=2*Math.PI;if(d<-Math.PI)d+=2*Math.PI;return d;};
function goTo(p,dur=2.8){const[x,z]=toXZ(st.k,p[1],p[2]);orbit=0;const f={x:st.x,z:st.z,D:st.D,az:st.az,el:st.el,h:Math.hypot(x-st.x,z-st.z)};const y=p[6]?null:0;fly={t:0,dur:dur+Math.min(1.6,f.h/5000),run:e=>{const m=smooth(e);st.x=lerp(f.x,x,m);st.z=lerp(f.z,z,m);st.D=Math.exp(lerp(Math.log(f.D),Math.log(p[3]),m)+Math.sin(Math.PI*m)*Math.min(1.1,f.h/f.D*.32));st.az=f.az+angd(f.az,p[4])*m;st.el=lerp(f.el,p[5],m);},end:()=>{orbit=.05;}};}
function fadeTo(mid){return new Promise(ok=>{fade={t:0,mid,ok,done:false};});}
async function toCity(k,start){exitDrive(true);if(st.mode==='city'&&cur===k)return;const g=$('#cities');mark(k);
 if(st.mode==='city'){await fadeTo(()=>0,1);}
 const job=loadCity(k);if(st.mode==='globe'){const f={la:st.la,lo:st.lo,alt:st.alt},c=CITY[k];let dl=((c.lon-f.lo+540)%360)-180;await new Promise(r=>{fly={t:0,dur:2.4,run:e=>{const m=smooth(e);st.la=lerp(f.la,c.lat,m);st.lo=f.lo+dl*m;st.alt=Math.exp(lerp(Math.log(f.alt),Math.log(1500),smooth(e*e)));},end:r};});}
 try{await job;}catch(e){fail(e,()=>toCity(k,start));return;}
 await fadeTo(()=>{st.mode='city';st.k=k;const p=start||PL[k][0];const[x,z]=toXZ(k,p[1],p[2]);Object.assign(st,{x,z,D:p[3]*6,az:p[4]-.7,el:1.15});places();goTo(p,3.4);});}
async function toGlobe(){if(st.mode!=='city')return;const c=CITY[st.k];exitDrive(true);await fadeTo(()=>{st.mode='globe';st.la=c.lat;st.lo=c.lon;st.alt=1800;fly={t:0,dur:2.6,run:e=>{st.alt=Math.exp(lerp(Math.log(1800),Math.log(15500),smooth(e)));st.la=lerp(c.lat,c.lat*.7,smooth(e));}};places();mark(null);});}
function fail(e,retry){console.error(e);prog(.02,'データを読み込めませんでした。');const b=$('#retry');b.hidden=false;b.onclick=()=>{b.hidden=true;retry();};}

function cityCam(){const r=st.D,h=Math.sin(st.el)*r,g=Math.cos(st.el)*r;const base=Math.min(140,r*.055);cam.position.set(st.x-Math.sin(st.az)*g,h+base+2,st.z+Math.cos(st.az)*g);cam.up.set(0,1,0);if(st.el>1.5)cam.up.set(Math.sin(st.az),0,-Math.cos(st.az));tmp.set(st.x,base,st.z);cam.lookAt(tmp);cam.fov=W>H?38:48;cam.near=clamp(r*.02,1.5,300);cam.far=r*3+52000;U.uEgoOn.value=0;U.uTun.value=0;}
function globeCam(){const p=llv(st.la,st.lo,RE+st.alt);cam.position.copy(p);cam.up.set(0,1,0);cam.lookAt(0,0,0);cam.fov=W>H?38:46;if(st.alt>4000&&W>H)cam.setViewOffset(W,H,0,0,W,H);cam.near=20;cam.far=250000;const s=tod==='day'?llv(20,st.lo-15):tod==='dusk'?llv(8,st.lo-72):llv(-12,st.lo-118);gU.uS.value.copy(s);}

// ---- frame
let last=0,ema=16,cool=0,shown=0;
function frame(dt,t){U.uT.value=t;
 for(let i=0;i<tv.length;i++)tv[i]+=(tt[i]-tv[i])*Math.min(1,dt*2.4);applyTod();
 if(fly){fly.t+=dt/fly.dur;const f=fly;f.run(Math.min(1,f.t));if(f.t>=1&&fly===f){fly=null;f.end&&f.end();}}
 else if(orbit&&st.mode==='city'&&!reduce)st.az+=orbit*dt;else if(st.mode==='globe'&&!reduce&&!ptr.size)st.lo+=dt*.8;
 if(fade){fade.t+=dt/.5;if(!fade.done&&fade.t>=1){fade.done=true;fade.mid();fade.ok();}mOut.uniforms.uFade.value=fade.t<1?smooth(fade.t):1-smooth(fade.t-1);if(fade.t>=2){fade=null;mOut.uniforms.uFade.value=0;}}
 const v=mOut.uniforms.uFadeC.value;tod==='day'?v.set(.80,.87,.94):tod==='dusk'?v.set(.55,.33,.25):v.set(.02,.03,.06);
 if(st.mode==='globe'){if(!globe)return;globeCam();cam.updateProjectionMatrix();mOut.uniforms.uEx.value=1.05;mOut.uniforms.uBl.value=.35;mBr.uniforms.uTh.value=.8;draw(globeScene);hud();return;}
 if(!city)return;
 if(D.on){stepDrive(dt);driveCam(dt);if(D.toSj&&D.s>D.Ls-60&&!fade&&!FILM)arrive();}else cityCam();
 renderCity();hud();}
function renderCity(){U.uDrive.value=D.on?1:0;if(D.g)D.g.visible=D.on||st.D<900&&cur==='tokyo';if(D.dots)MAT.lampPt.uniforms.uOn.value=D.on?.45:1;
 cam.updateProjectionMatrix();cam.updateMatrixWorld();const c=cam.position;if(!D.on)mOut.uniforms.uBl.value*=1-.55*smooth((c.y-2500)/8000);U.uFogK.value=D.on?U.fog0*2.2:U.fog0/(1+c.y/1300);
 for(const m of city.B.group.children){const d=Math.hypot(m.userData.x-c.x,m.userData.z-c.z);m.visible=m.userData.big?d<(D.on?8500:26000):d<(D.on?1900:5200);}
 draw(cityScene);}
function loop(now){requestAnimationFrame(loop);if(document.hidden){last=now;return;}const dt=Math.min(.05,(now-last)/1000||.016);const real=now-last;last=now;frame(dt,now/1000);
 if(real<400&&!loading){ema+=(real-ema)*.05;cool-=dt;if(cool<0){if(ema>38&&pr>.75){pr=Math.max(.7,pr*.82);size();cool=2.5;ema=24;}else if(ema<15&&pr<maxPr){pr=Math.min(maxPr,pr*1.12);size();cool=5;}}}}

// ---- labels and read-outs
const proj=new V3();let lab=[];
function places(){const box=$('#labels');box.replaceChildren();lab=[];const L=st.mode==='globe'?Object.entries(CITY).map(([k,c])=>({t:c.ja,p:llv(c.lat,c.lon,RE*1.002),n:llv(c.lat,c.lon),go:()=>toCity(k)})):PL[st.k].filter(p=>p[6]).map(p=>{const[x,z]=toXZ(st.k,p[1],p[2]);const h={'東京タワー':345,'東京スカイツリー':645,'レインボーブリッジ':140,'エンパイア・ステート・ビル':455,'ワン・ワールド・トレード・センター':552,'クライスラー・ビル':330,'自由の女神':104,'ブルックリン橋':98,'東方明珠電視塔':480,'上海タワー':645,'上海環球金融中心':505,'金茂タワー':432}[p[0]]||60;return{t:p[0],p:new V3(x,h,z),go:()=>goTo(p)};});
 for(const l of L){const b=document.createElement('button');b.textContent=l.t;b.onclick=l.go;b.className=st.mode==='globe'?'pin big':'pin';box.append(b);lab.push({...l,b});}
 const ul=$('#places');ul.replaceChildren();if(st.mode==='city')for(const p of PL[st.k]){const b=document.createElement('button');b.textContent=p[0];b.onclick=()=>{exitDrive(true);goTo(p);sheet(false);};ul.append(b);}
 $('#jump').hidden=st.mode==='globe';$('#drive').hidden=false;}
function hud(){
 const off=D.on||!!fade;for(const l of lab){proj.copy(l.p).project(cam);let vis=!off&&proj.z<1&&proj.z>-1&&Math.abs(proj.x)<1.05&&Math.abs(proj.y)<.95;if(l.n)vis=vis&&l.n.dot(tmp.copy(cam.position).normalize())>.35;else vis=vis&&st.D<9000;l.b.style.visibility=vis?'visible':'hidden';if(vis){l.b.style.transform=`translate(${((proj.x*.5+.5)*W).toFixed(1)}px,${((-proj.y*.5+.5)*H).toFixed(1)}px) translate(-50%,-100%)`;}}
 // avoid overlapping pins: nearer to the centre wins
 const now=performance.now();if(now-shown<120)return;shown=now;const rc=[];for(const l of lab.slice().sort((a,b)=>0)){if(l.b.style.visibility==='hidden')continue;const r=l.b.getBoundingClientRect();if(rc.some(q=>r.left<q.right+4&&r.right>q.left-4&&r.top<q.bottom+3&&r.bottom>q.top-3))l.b.classList.add('off');else{l.b.classList.remove('off');rc.push(r);}}
 if(D.on){const kmh=Math.round(D.v*3.6);$('#kmh').textContent=kmh;const s=D.toSj?D.s:D.s<D.Ll?D.s:(D.s-D.Ll)%D.Lo,o=D.toSj?D.sj:D.s<D.Ll?D.lead:D.loop;let nx=o.m.find(m=>m[1]>s+20)||(D.toSj?['新宿 到着',D.Ls]:D.loop.m[0]),dd=nx[1]>s?nx[1]-s:(D.s<D.Ll?D.Ll-s:D.Lo-s)+nx[1];$('#next').textContent=nx[0];$('#dist').textContent=dd>=1000?(dd/1000).toFixed(1)+' km':Math.round(dd/10)*10+' m';$('#line').textContent=D.toSj?(D.s<D.sj.m.find(m=>m[0]==='三宅坂JCT')[1]?'都心環状線 C1 内回り':'4号新宿線 下り'):D.s<3000?'11号台場線':D.s<D.Ll-450?'1号羽田線':'都心環状線 C1 内回り';const a=at(D.s);$('#dot').setAttribute('cx',a.x);$('#dot').setAttribute('cy',a.z);return;}
 const el=$('#alt');if(st.mode==='globe'){el.textContent=`高度 ${Math.round(st.alt).toLocaleString()} km`;$('#ll').textContent='';}else{const c=CITY[st.k],h=Math.round(cam.position.y);el.textContent=h>=1000?`高度 ${(h/1000).toFixed(1)} km`:`高度 ${h} m`;const la=c.lat-st.z/c.my,lo=c.lon+st.x/c.mx;$('#ll').textContent=`${Math.abs(la).toFixed(4)}°${la<0?'S':'N'} ${Math.abs(lo).toFixed(4)}°${lo<0?'W':'E'}`;$('#needle').style.transform=`rotate(${(-st.az*180/Math.PI).toFixed(1)}deg)`;}
}
function mark(k){document.querySelectorAll('[data-city]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.city===(k||'globe')));}
function sheet(o){$('#sheet').hidden=!o;$('#jump').setAttribute('aria-expanded',o);}

// ---- drive mode
async function enterDrive(sj){sj=sj===true;sheet(false);if(st.mode!=='city'||cur!=='tokyo'){await toCity('tokyo');if(cur!=='tokyo')return;}orbit=0;fly=null;await fadeTo(()=>{D.on=true;setRoute(sj);D.pause=false;document.body.classList.add('driving');});}
function setRoute(sj){D.toSj=sj;D.s=120;D.v=16;laneNow=laneT=1;$('#dest').textContent=sj?'環状線へ':'新宿へ';U.uTun.value=at(D.s).tun;}
async function reroute(){if(!D.on||fade)return;const to=!D.toSj;D.pause=false;$('#stop').textContent='一時停止';await fadeTo(()=>setRoute(to));}
async function arrive(){D.pause=true;await fadeTo(()=>{exitDrive(true);D.pause=false;D.toSj=false;const p=PL.tokyo.find(p=>p[0]==='新宿'),[x,z]=toXZ('tokyo',p[1],p[2]);Object.assign(st,{x,z,D:700,az:p[4]-.9,el:.2});goTo(p,4.5);});}
function exitDrive(q){if(!D.on)return;const a=at(D.s);D.on=false;document.body.classList.remove('driving');if(!q||st.mode==='city')Object.assign(st,{x:a.x,z:a.z,D:900,az:Math.atan2(a.d.x,-a.d.z),el:.42});orbit=.05;}

// ---- input
const ptr=new Map();let g0=null;const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches&&!FILM;
const lim=()=>{if(st.mode==='city'){const c=CITY[st.k];st.x=clamp(st.x,-c.hx,c.hx);st.z=clamp(st.z,-c.hy,c.hy);st.el=clamp(st.el,.09,1.5607);st.D=clamp(st.D,120,60000);}else{st.la=clamp(st.la,-80,80);st.alt=clamp(st.alt,900,26000);}};
function zoom(f){if(D.on||fade)return;fly=null;orbit=0;if(st.mode==='city'){st.D*=f;if(st.D>42000&&f>1){toGlobe();return;}}else{st.alt*=f;if(st.alt<1900&&f<1){let b=null,bd=16;for(const k in CITY){const c=CITY[k],d=Math.hypot(c.lat-st.la,(((c.lon-st.lo+540)%360)-180)*Math.cos(c.lat*Math.PI/180));if(d<bd){bd=d;b=k;}}if(b){toCity(b);return;}}}lim();}
function pan(dx,dy){if(st.mode==='globe'){const k=.055*Math.min(1.4,st.alt/9000)*2.2;st.lo-=dx*k;st.la+=dy*k;}else{const s=st.D*2*Math.tan(cam.fov*Math.PI/360)/H,c=Math.cos(st.az),n=Math.sin(st.az),fy=dy*s/Math.max(.35,Math.sin(st.el));const rx=-dx*s;st.x+=rx*c+fy*n;st.z+=rx*n-fy*c;}lim();}
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);g0=null;if(!fade&&!D.on&&!(st.mode==='globe'&&fly)){fly=null;orbit=0;}sheet(false);});
canvas.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p||fade||D.on||fly)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];
 if(ptr.size===1){p[0]=e.clientX;p[1]=e.clientY;if((e.buttons&2)||e.shiftKey||e.ctrlKey){if(st.mode==='city'){st.az+=dx*.005;st.el+=dy*.004;lim();}}else pan(dx,dy);return;}
 p[0]=e.clientX;p[1]=e.clientY;const[a,b]=[...ptr.values()],cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2,L=Math.hypot(a[0]-b[0],a[1]-b[1]),A=Math.atan2(b[1]-a[1],b[0]-a[0]);
 if(g0){if(L>10&&g0.L>10)zoom(g0.L/L);if(st.mode==='city'&&!fade){st.az-=angd(g0.A,A);st.el-=(cy-g0.cy)*.006*-1;lim();}else if(st.mode==='globe')pan(cx-g0.cx,cy-g0.cy);}g0={L,A,cx,cy};});
for(const n of['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(n,e=>{ptr.delete(e.pointerId);g0=null;});
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-120,120)*.0022));},{passive:false});canvas.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{if(e.target.closest('button')&&/Enter| /.test(e.key))return;const k=e.key;if(D.on){if(k==='ArrowUp')speed(10);else if(k==='ArrowDown')speed(-10);else if(k==='ArrowLeft')laneT=0;else if(k==='ArrowRight')laneT=1;else if(k==='v')view();else if(k==='Escape')exitDrive();else return;e.preventDefault();return;}if(k==='+'||k==='=')zoom(.8);else if(k==='-')zoom(1.25);else if(/^Arrow/.test(k)){fly=null;orbit=0;pan(k==='ArrowLeft'?60:k==='ArrowRight'?-60:0,k==='ArrowUp'?60:k==='ArrowDown'?-60:0);}});
const speed=d=>{D.cruise=clamp(D.cruise+d,20,120);$('#set').textContent=D.cruise;},view=()=>{D.view=1-D.view;$('#view').textContent=D.view?'車内視点':'追走視点';};
document.querySelectorAll('[data-city]').forEach(b=>b.onclick=()=>{if(fade||loading)return;sheet(false);b.dataset.city==='globe'?toGlobe():toCity(b.dataset.city);});
document.querySelectorAll('[data-tod]').forEach(b=>b.onclick=()=>setTod(b.dataset.tod));
$('#in').onclick=()=>smoothZoom(.55);$('#out').onclick=()=>smoothZoom(1.8);function smoothZoom(f){if(fade||D.on)return;let done=0;orbit=0;const n=12;let i=0;const s=()=>{if(i++<n){zoom(Math.pow(f,1/n));if(!fade&&!fly)requestAnimationFrame(s);}};s();}
$('#compass').onclick=()=>{if(st.mode!=='city')return;const a=st.az,e=st.el;orbit=0;fly={t:0,dur:.7,run:q=>{st.az=a+angd(a,0)*smooth(q);}};};
$('#tilt').onclick=()=>{if(st.mode!=='city')return;orbit=0;const e=st.el,to=e>1.1?.42:1.56;fly={t:0,dur:.8,run:q=>{st.el=lerp(e,to,smooth(q));}};$('#tilt').textContent=to>1?'3D':'2D';};
$('#jump').onclick=()=>sheet($('#sheet').hidden);$('#drive').onclick=()=>{if(!fade&&!loading)enterDrive();};$('#dest').onclick=reroute;$('#exit').onclick=()=>exitDrive();$('#view').onclick=view;$('#fast').onclick=()=>speed(10);$('#slow').onclick=()=>speed(-10);$('#lane').onclick=()=>{laneT=1-laneT;};
$('#stop').onclick=()=>{D.pause=!D.pause;$('#stop').textContent=D.pause?'再生':'一時停止';};
$('#info').onclick=()=>{$('#about').showModal();};$('#close').onclick=()=>$('#about').close();
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();prog(.02,'画面のメモリが不足しました。ページを再読み込みしてください。');});

// ---- start
const maxPr=Math.min(devicePixelRatio||1,1.5);pr=FILM?1:Math.min(maxPr,1.25);
(async()=>{size();addEventListener('resize',size);setTod('night',true);applyTod();
 if(FILM){window.ready=true;return;}
 requestAnimationFrame(loop);try{await setupGlobe();}catch(e){fail(e,()=>location.reload());return;}places();mark(null);
 const h=location.hash.slice(1);if(h==='drive')enterDrive();else if(h==='drive-shinjuku')enterDrive(true);else if(h==='shinjuku')toCity('tokyo',PL.tokyo.find(p=>p[0]==='新宿'));else toCity(CITY[h]?h:'tokyo');})();
