// Geometry: data loading, buildings, expressway, landmarks, cars.
const CITY={
 tokyo:{ja:'東京',lon:139.755,lat:35.670,hx:7000,hy:7200,i:0},
 nyc:{ja:'ニューヨーク',lon:-73.982,lat:40.745,hx:6600,hy:8000,i:1},
 shanghai:{ja:'上海',lon:121.490,lat:31.235,hx:6600,hy:7000,i:2}};
for(const k in CITY){const c=CITY[k],a=c.lat*Math.PI/180;c.mx=111412.84*Math.cos(a)-93.5*Math.cos(3*a);c.my=111132.92-559.82*Math.cos(2*a)+1.175*Math.cos(4*a);}
const toXZ=(k,lat,lon)=>{const c=CITY[k];return[(lon-c.lon)*c.mx,-(lat-c.lat)*c.my];};
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const pause=()=>new Promise(r=>setTimeout(r,0));

async function buildBuildings(buf,mat,progress){
 const dv=new DataView(buf),n=dv.getUint32(0,true),CS=1200,cells=new Map(),tall=[];let o=8;
 const rec=new Array(n);
 for(let i=0;i<n;i++){const h=dv.getUint16(o,true),b=dv.getUint16(o+2,true),m=dv.getUint8(o+4),p=o+6;
  const x=dv.getInt16(p,true)/4,y=dv.getInt16(p+2,true)/4;const key=Math.floor(x/CS)+','+Math.floor(y/CS)+(h>320?'L':'S');
  let c=cells.get(key);if(!c)cells.set(key,c={v:0,t:0,r:[],big:h>320,cx:(Math.floor(x/CS)+.5)*CS,cz:-(Math.floor(y/CS)+.5)*CS});
  c.v+=5*m;c.t+=2*m+m;c.r.push(p-6);if(h>1000&&b===0||h>1000&&b>0)tall.push([x,h/10,-y]);o=p+4*m;}
 const g=new THREE.Group();let done=0,k=0;
 for(const c of cells.values()){
  const P=new Int16Array(c.v*4),N=new Int8Array(c.v*4),I=[];let v=0;
  for(const a of c.r){const h=Math.min(32767,Math.round(dv.getUint16(a,true)*.4)),b=Math.round(dv.getUint16(a+2,true)*.4),m=dv.getUint8(a+4),st=dv.getUint8(a+5)&127,q=a+6,sd=st*2-127;
   const pts=[];for(let j=0;j<m;j++)pts.push(dv.getInt16(q+j*4,true),dv.getInt16(q+j*4+2,true));
   for(let j=0;j<m;j++){const e=(j+1)%m,x0=pts[j*2],y0=pts[j*2+1],x1=pts[e*2],y1=pts[e*2+1];let nx=y1-y0,ny=-(x1-x0);const L=Math.hypot(nx,ny)||1;nx=Math.round(nx/L*127);ny=Math.round(ny/L*127);
    const s=v;for(const[X,Y,Z]of[[x0,b,y0],[x1,b,y1],[x1,h,y1],[x0,h,y0]]){P.set([X,Y,-Z,h],v*4);N.set([nx,0,-ny,sd],v*4);v++;}
    I.push(s,s+1,s+2,s,s+2,s+3);}
   const s=v;for(let j=0;j<m;j++){P.set([pts[j*2],h,-pts[j*2+1],h],v*4);N.set([0,127,0,sd],v*4);v++;}
   const T=m===3?[0,1,2]:earcut(pts);for(let j=0;j<T.length;j+=3){const A=T[j],B=T[j+1],C=T[j+2];const cr=(pts[B*2]-pts[A*2])*(pts[C*2+1]-pts[A*2+1])-(pts[B*2+1]-pts[A*2+1])*(pts[C*2]-pts[A*2]);cr>0?I.push(s+A,s+B,s+C):I.push(s+A,s+C,s+B);}
  }
  const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(P,4));G.setAttribute('normal',new THREE.BufferAttribute(N,4,true));
  G.setIndex(new THREE.BufferAttribute(v>65535?new Uint32Array(I):new Uint16Array(I),1));G.boundingSphere=new THREE.Sphere(new THREE.Vector3(c.cx,c.big?150:0,c.cz),c.big?1050:960);
  const M=new THREE.Mesh(G,mat);M.userData={big:c.big,x:c.cx,z:c.cz};g.add(M);
  if(++k%6===0){done=k/cells.size;progress(done);await pause();}
 }
 return{group:g,tall};
}

// ---- growable mesh with the landmark vertex format
class Mesh3{constructor(){this.p=[];this.n=[];this.c=[];this.e=[];}
 tri(a,b,c,col,e=0){const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const L=Math.hypot(...n)||1;n=n.map(x=>x/L);for(const q of[a,b,c]){this.p.push(...q);this.n.push(...n);this.c.push(...col);this.e.push(e);}}
 quad(a,b,c,d,col,e){this.tri(a,b,c,col,e);this.tri(a,c,d,col,e);}
 beam(a,b,w,col,e=0,h=w){const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],L=Math.hypot(...d)||1;const f=d.map(x=>x/L);let u=Math.abs(f[1])>.95?[1,0,0]:[0,1,0];let r=[f[1]*u[2]-f[2]*u[1],f[2]*u[0]-f[0]*u[2],f[0]*u[1]-f[1]*u[0]];const R=Math.hypot(...r);r=r.map(x=>x/R*w/2);u=[(r[1]*f[2]-r[2]*f[1]),(r[2]*f[0]-r[0]*f[2]),(r[0]*f[1]-r[1]*f[0])].map(x=>x*h/w);
  const q=(o,s,t)=>[o[0]+r[0]*s+u[0]*t,o[1]+r[1]*s+u[1]*t,o[2]+r[2]*s+u[2]*t];const A=[q(a,-1,-1),q(a,1,-1),q(a,1,1),q(a,-1,1)],B=[q(b,-1,-1),q(b,1,-1),q(b,1,1),q(b,-1,1)];
  for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(A[i],A[j],B[j],B[i],col,e);}this.quad(A[3],A[2],A[1],A[0],col,e);this.quad(B[0],B[1],B[2],B[3],col,e);}
 box(x,y,z,w,h,d,rot,col,e=0){const c=Math.cos(rot),s=Math.sin(rot),q=(a,b,k)=>[x+a*c-k*s,y+b,z+a*s+k*c],X=w/2,Z=d/2;const B=[q(-X,0,-Z),q(X,0,-Z),q(X,0,Z),q(-X,0,Z)],T=[q(-X,h,-Z),q(X,h,-Z),q(X,h,Z),q(-X,h,Z)];
  for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(B[j],B[i],T[i],T[j],col,e);}this.quad(T[3],T[2],T[1],T[0],col,e);}
 loft(rs,seg,x,z,col,e=0,cap=true){// rs: [y, radius, twist?]
  const ring=r=>Array.from({length:seg},(_,i)=>{const a=(i+.5)/seg*2*Math.PI+(r[2]||0);return[x+Math.cos(a)*r[1],r[0],z+Math.sin(a)*r[1]];});let A=ring(rs[0]);
  for(let k=1;k<rs.length;k++){const B=ring(rs[k]);const co=typeof col==='function'?col((rs[k][0]+rs[k-1][0])/2):col,ee=typeof e==='function'?e((rs[k][0]+rs[k-1][0])/2):e;for(let i=0;i<seg;i++){const j=(i+1)%seg;this.quad(A[j],A[i],B[i],B[j],co,ee);}A=B;}
  if(cap){const y=rs[rs.length-1][0];for(let i=0;i<seg;i++)this.tri(A[(i+1)%seg],A[i],[x,y,z],typeof col==='function'?col(y):col,typeof e==='function'?e(y):e);}}
 sphere(x,y,z,r,col,e=0,n=20){const rs=[];for(let i=0;i<=n/2;i++){const a=-Math.PI/2+Math.PI*i/(n/2);rs.push([y+Math.sin(a)*r,Math.max(.01,Math.cos(a)*r)]);}this.loft(rs,n,x,z,col,e,false);}
 geo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.setAttribute('aE',new THREE.Float32BufferAttribute(this.e,1));return g;}}
// Facade solids share the building shader (float positions, w = top height)
class Facade{constructor(){this.p=[];this.n=[];}
 ringLoft(R,seed,top){for(let k=1;k<R.length;k++){const A=R[k-1],B=R[k];for(let i=0;i<A.length;i++){const j=(i+1)%A.length;for(const t of[[A[i],B[i],B[j]],[A[i],B[j],A[j]]])this.tri(...t,seed,top);}}
  const L=R[R.length-1];for(let i=1;i<L.length-1;i++)this.tri(L[0],L[i+1],L[i],seed,top);}
 tri(a,b,c,sd,top){const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const L=Math.hypot(...n);if(L<1e-6)return;n=n.map(x=>x/L);for(const q of[a,b,c]){this.p.push(...q,top);this.n.push(...n,sd*2-1);}}
 prism(x,z,w,d,y0,y1,rot,seed,top,s=1,cut=0){const c=Math.cos(rot),t=Math.sin(rot);const sh=cut?[[-1,-1+cut],[-1+cut,-1],[1-cut,-1],[1,-1+cut],[1,1-cut],[1-cut,1],[-1+cut,1],[-1,1-cut]]:[[-1,-1],[1,-1],[1,1],[-1,1]];const r=(y,k)=>sh.map(([a,b])=>{a*=w/2*k;b*=d/2*k;return[x+a*c-b*t,y,z+a*t+b*c];});this.ringLoft([r(y0,1),r(y1,s)],seed,top||y1);}
 mesh(mat){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,4));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,4));g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),20000);return new THREE.Mesh(g,mat);}}

const WHITE=[.72,.72,.70],STEEL=[.42,.44,.46],STONE=[.36,.28,.21],lin=(r,g,b)=>[Math.pow(r,2.2),Math.pow(g,2.2),Math.pow(b,2.2)];
function lattice(M,x,z,w,ys,col,e,th,seg=4,rot=Math.PI/4){// tapered lattice tower
 const at=(y,i)=>{const a=rot+i/seg*2*Math.PI,r=w(y)*(seg===4?Math.SQRT2:1);return[x+Math.cos(a)*r,y,z+Math.sin(a)*r];};
 for(let k=1;k<ys.length;k++){const y0=ys[k-1],y1=ys[k],ym=(y0+y1)/2,c=col(ym),E=e(ym),t=th(ym);
  for(let i=0;i<seg;i++){M.beam(at(y0,i),at(y1,i),t*1.7,c,E);M.beam(at(y1,i),at(y1,i+1),t,c,E);M.beam(at(y0,i),at(y1,i+1),t*.75,c,E);M.beam(at(y0,i+1),at(y1,i),t*.75,c,E);}}}
function suspension(M,a,b,o){// a,b = tower feet [x,z]
 const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L,px=-uz,pz=ux,W=o.w/2;const P=(t,y,s)=>[a[0]+ux*t+px*s,y,a[1]+uz*t+pz*s];const rot=Math.atan2(uz,ux);
 for(const t of[0,L]){
  if(o.stone){for(const s of[-1,0,1]){const q=P(t,0,s*W*.86);M.box(q[0],0,q[2],13,o.top*.86,s?6.5:5.5,rot,o.col,.10);}let q=P(t,0,0);M.box(q[0],o.top*.80,q[2],15,o.top*.20,W*2+7,rot,o.col,.14);M.box(q[0],0,q[2],16,o.deck*.55,W*2+9,rot,o.col,.05);}
  else{for(const s of[-1,1]){M.beam(P(t,0,s*W*1.12),P(t,o.top,s*W),o.leg||6,o.col,o.e||.12,(o.leg||6)*1.1);}for(const y of o.cross||[o.deck-5,o.deck+(o.top-o.deck)*.5,o.top-3])M.beam(P(t,y,-W),P(t,y,W),(o.leg||6)*.8,o.col,o.e||.12);
   if(o.x)for(let y=o.deck;y<o.top-8;y+=(o.top-o.deck)/3){const y2=y+(o.top-o.deck)/3;M.beam(P(t,y,-W),P(t,y2-3,W),2.2,o.col,o.e);M.beam(P(t,y,W),P(t,y2-3,-W),2.2,o.col,o.e);}}}
 const sag=t=>{const u=t/L*2-1;return o.deck+4+(o.top-o.deck-4)*u*u;},S=o.side||L*.45;
 for(const s of[-W,W]){let p=null;for(let i=0;i<=40;i++){const t=L*i/40,q=P(t,sag(t),s);if(p)M.beam(p,q,o.cable||1,o.cc||o.col,o.ce||.25);if(i%1===0&&i>0&&i<40)M.beam(q,P(t,o.deck,s),.2,o.cc||o.col,(o.ce||.25)*.5);p=q;}
  for(const[g,t0]of[[-1,0],[1,L]]){p=P(t0,o.top,s);for(let i=1;i<=14;i++){const f=i/14,t=t0+g*S*f,y=o.top+(o.deck+1-o.top)*(1-(1-f)*(1-f)*.62-.38*(1-f)),yy=o.deck+1+(o.top-o.deck-1)*Math.pow(1-f,1.35),q=P(t,yy,s);M.beam(p,q,o.cable||1,o.cc||o.col,o.ce||.25);if(i<14)M.beam(q,P(t,o.deck,s),.2,o.cc||o.col,(o.ce||.25)*.5);p=q;}}}
 if(!o.nodeck){const E=o.app||S;const A=P(-E,o.deck-3,0),B=P(L+E,o.deck-3,0);M.beam(A,B,o.w-1,o.dc||STEEL,.10,4);
  for(const[g,t0]of[[-1,-E],[1,L+E]]){const R=o.ramp||350;M.beam(P(t0,o.deck-3,0),P(t0+g*R,3,0),o.w-3,o.dc||STEEL,.08,3);}
  for(let t=-E;t<=L+E;t+=60){o.lights&&o.lights.push([...P(t,o.deck+7,W)],[...P(t,o.deck+7,-W)]);}}
}
function stayed(M,a,b,o){const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L,W=o.w/2,P=(t,y,s)=>[a[0]+ux*t-uz*s,y,a[1]+uz*t+ux*s];
 for(const[t,g]of[[0,1],[L,-1]]){for(const s of[-1,1]){M.beam(P(t,0,s*W*1.1),P(t,o.top*.55,s*W*1.1),7,WHITE,.35);M.beam(P(t,o.top*.55,s*W*1.1),P(t,o.top,s*3),6,WHITE,.5);for(let i=1;i<16;i++)for(const h of[g,-g])M.beam(P(t,o.top-4-i*1.6,s*3),P(t+h*i*L/33,o.deck,s*W),.55,WHITE,.4);}M.beam(P(t,o.deck-4,-W),P(t,o.deck-4,W),5,WHITE,.3);}
 M.beam(P(-L*.6,o.deck-2,0),P(L*1.6,o.deck-2,0),o.w,STEEL,.15,3.5);M.beam(P(-L*.6,o.deck-2,0),P(-L*1.3,3,0),o.w,STEEL,.1,3);M.beam(P(L*1.6,o.deck-2,0),P(L*2.3,3,0),o.w,STEEL,.1,3);}

function landmarks(k,lights){const M=new Mesh3(),F=new Facade(),X=(la,lo)=>toXZ(k,la,lo);
 if(k==='tokyo'){
  let[x,z]=X(35.65858,139.74543);const or=lin(.93,.30,.12),wh=lin(.93,.92,.88);
  const w=y=>y<150?40*Math.pow(1-y/150,1.75)+8.6*(1-y/150*.12):y<250?lerp(7.6,3.4,(y-150)/100):lerp(3.2,.5,(y-250)/83);
  const ys=[];for(let y=0;y<150;y+=lerp(17,9,y/150))ys.push(y);ys.push(150);for(let y=158;y<250;y+=8)ys.push(y);ys.push(250);for(let y=258;y<333;y+=7.5)ys.push(y);ys.push(333);
  const col=y=>y<150?or:y<250?(Math.floor((y-150)/33)%2?wh:or):(Math.floor((y-250)/21)%2?or:wh);
  lattice(M,x,z,w,ys,col,y=>y<150?1.9:1.5,y=>y<150?1.5:y<250?.9:.55);
  M.box(x,143,z,22,11,22,0,wh,.9);M.box(x,146,z,22.6,4,22.6,0,lin(1,.85,.6),2.6);M.box(x,247,z,11,7,11,0,wh,1.2);M.box(x,0,z,58,16,42,0,lin(.7,.66,.6),.25);
  [x,z]=X(35.71006,139.8107);const sk=lin(.80,.86,.90),r=y=>y<350?lerp(34,16.5,Math.pow(y/350,.72)):lerp(14,7,(y-350)/147);
  const y2=[];for(let y=0;y<=350;y+=14)y2.push(y);lattice(M,x,z,r,y2,()=>sk,y=>.30+.5*y/350,y=>lerp(2.1,1.2,y/350),12,0);
  M.loft([[0,11],[375,9]],12,x,z,lin(.45,.52,.58),.35);
  M.loft([[335,17],[343,28],[356,34],[372,31],[376,18]],28,x,z,lin(.70,.75,.80),y=>y>345&&y<372?1.5:.7);M.loft([[376,10],[440,8.6]],16,x,z,sk,.7);M.loft([[438,11],[446,21],[456,22],[462,12]],24,x,z,lin(.70,.75,.80),1.4);M.loft([[462,7],[497,6.5]],14,x,z,sk,.6);M.loft([[497,3.8],[560,3.4],[561,2.2],[634,1.4]],10,x,z,lin(.86,.88,.9),.55);
  lights.push([x,634,z,1]);
 }
 if(k==='nyc'){const g=-.506;// Manhattan street grid bearing
  let[x,z]=X(40.74844,-73.98566);const pr=(w,d,a,b,t,s)=>F.prism(x,z,w,d,a,b,g,.27,b,s||1);
  pr(129,57,0,24);pr(104,50,24,86);pr(86,45,86,112);pr(62,41,112,320);pr(44,33,320,346);pr(30,26,346,366);M.loft([[366,8],[373,8],[381,5.5]],12,x,z,WHITE,1.3);M.loft([[381,3.2],[405,2.4],[443,.5]],8,x,z,STEEL,.9);M.box(x,320,z,57,27,37,g,[.5,.47,.42],.35);lights.push([x,443,z,1]);
  [x,z]=X(40.71274,-74.01338);{const s=31.5,q=(y,h)=>{const o=[];for(let i=0;i<8;i++){const a=i*Math.PI/4+Math.PI/8;o.push([Math.cos(a),Math.sin(a)]);}const c=Math.cos(-.2),t=Math.sin(-.2);const oct=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];return oct.map(([a,b],i)=>{const corner=i%2===0;let X=a*s,Z=b*s;if(corner){const m=lerp(1,.5,h);X*=m;Z*=m;}return[x+X*c-Z*t,y,z+X*t+Z*c];});};F.ringLoft([q(0,0),q(56,0)],.83,56);F.ringLoft([q(56,0),q(417,1)],.115,417);M.loft([[417,14],[421,14]],20,x,z,STEEL,.6);M.loft([[421,3],[470,2.2],[541,.5]],8,x,z,WHITE,1.5);lights.push([x,541,z,1]);}
  [x,z]=X(40.75162,-73.97546);F.prism(x,z,62,60,0,62,g,.30,62);F.prism(x,z,44,44,62,120,g,.30,120);F.prism(x,z,33,33,120,226,g,.30,226);const cw=[];for(let i=0;i<=9;i++)cw.push([226+i*6.3,23*Math.pow(1-i/9.6,.78),Math.PI/4+g-Math.PI/4]);M.loft(cw,4,x,z,lin(.8,.82,.85),y=>1.3);M.loft([[282,2.6],[319,.25]],6,x,z,lin(.85,.87,.9),1);
  [x,z]=X(40.68925,-74.0445);const cu=lin(.42,.66,.56),st=lin(.70,.63,.52);M.loft([[0,46],[6,46],[6.1,38],[12,37]],11,x,z,st,.3);M.loft([[12,12.5,.78],[47,9,.78]],4,x,z,st,.75);M.loft([[47,5.6],[52,5.2],[66,4],[75,3.6],[79,2.6],[80,1.4]],14,x,z,cu,.95);M.sphere(x,82.5,z,2.5,cu,1,12);for(let i=0;i<7;i++){const a=(i/6-.5)*2.4+2.3;M.beam([x,84,z],[x+Math.cos(a)*5,86.5,z+Math.sin(a)*5],.4,cu,1);}M.beam([x-1.5,75,z+2],[x-3.4,89,z+3.6],1.7,cu,.95);M.loft([[88.5,1.2],[90,1.7],[90.6,1.2],[93,.2]],8,x-3.6,z+3.8,lin(1,.8,.35),5);M.beam([x+2,70,z+3],[x+4,77,z+4],1.8,cu,.9,.6);
  const br=(la1,lo1,la2,lo2,span,o)=>{const a=X(la1,lo1),b=X(la2,lo2),cx=(a[0]+b[0])/2,cz=(a[1]+b[1])/2,L=Math.hypot(b[0]-a[0],b[1]-a[1]),f=span/2/L;suspension(M,[cx+(a[0]-b[0])*f,cz+(a[1]-b[1])*f],[cx+(b[0]-a[0])*f,cz+(b[1]-a[1])*f],o);};
  const nl=[];br(40.70793,-73.99905,40.70417,-73.99475,486,{w:26,top:84,deck:41,stone:1,col:STONE,cc:STEEL,cable:1,ce:.7,side:284,app:290,ramp:520,lights:nl});
  br(40.70930,-73.99180,40.70560,-73.98960,448,{w:36,top:102,deck:42,col:lin(.42,.56,.66),e:.28,x:1,leg:7,cable:1.1,ce:.7,side:221,app:235,ramp:620,lights:nl});
  br(40.71480,-73.97500,40.71250,-73.96960,488,{w:36,top:102,deck:42,col:lin(.55,.57,.60),e:.24,x:1,leg:7,cable:1.1,ce:.6,side:180,app:250,ramp:700,lights:nl});
  {// Queensboro cantilever
   const a=X(40.75880,-73.96050),b=X(40.75390,-73.94930),L=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/L,(b[1]-a[1])/L],P=(t,y,s)=>[a[0]+u[0]*t-u[1]*s,y,a[1]+u[1]*t+u[0]*s],c=lin(.55,.50,.42),T=[150,510,700,1000];const hh=t=>{let m=1e9;for(const q of T)m=Math.min(m,Math.abs(t-q));return 40+Math.max(11,60*Math.exp(-m/75));};
   for(const s of[-13,13]){for(let t=0;t<L;t+=22){const h0=hh(t),h1=hh(t+22);M.beam(P(t,h0,s),P(t+22,h1,s),2,c,.3);M.beam(P(t,40,s),P(t+22,h1,s),1.1,c,.2);M.beam(P(t+22,40,s),P(t+22,h1,s),1.1,c,.2);}for(const q of T){M.beam(P(q,0,s),P(q,104,s),6,c,.3);}}M.beam(P(-250,4,0),P(0,38,0),24,STEEL,.1,4);M.beam(P(0,38,0),P(L,38,0),26,STEEL,.12,5);M.beam(P(L,38,0),P(L+420,4,0),24,STEEL,.1,4);for(let t=0;t<L;t+=50)nl.push(P(t,46,13),P(t,46,-13));}
  for(const q of nl)lights.push([...q,2]);
 }
 if(k==='shanghai'){
  {const x=1075.7,z=-66,R=[],n=30;for(let i=0;i<=44;i++){const f=i/44,y=f*632,s=41.5*Math.pow(.55,f)*(1+.0*f),tw=f*2.09;R.push(Array.from({length:n},(_,j)=>{const a=j/n*2*Math.PI;let r=s*(1+.115*Math.cos(3*a));const d=Math.atan2(Math.sin(a-.45),Math.cos(a-.45));r*=1-.13*Math.exp(-d*d*60);const h=f>.96?-14*Math.cos(a-1)*(f-.96)/.04:0;return[x+Math.cos(a+tw)*r,y+h,z+Math.sin(a+tw)*r];}));}F.ringLoft(R,.115,632);lights.push([x,634,z,1]);}
  {const x=1239.9,z=-174.6,a=.75,c=Math.cos(a),t=Math.sin(a),q=(u,v,y)=>[x+u*c-v*t,y,z+u*t+v*c],s=29,rg=(y,f)=>{const d=lerp(s,4.5,Math.pow(f,1.25)),e=lerp(s,22,f);return[q(-s,-e*0-d,y),q(s*lerp(1,.86,f),-d,y),q(s,d,y),q(-s*lerp(1,.86,f),d,y)];};F.ringLoft([rg(0,0),rg(110,.18),rg(220,.42),rg(330,.68),rg(424,.9)],.62,424);
   const top=(u0,u1,y0,y1)=>{const d=6;F.ringLoft([[q(u0,-d,y0),q(u1,-d,y0),q(u1,d,y0),q(u0,d,y0)],[q(u0,-d,y1),q(u1,-d,y1),q(u1,d,y1),q(u0,d,y1)]],.62,494);};top(-26,-16,424,474);top(16,26,424,474);top(-27,27,474,492);M.beam(q(-24,0,492),q(24,0,492),1.5,WHITE,2);M.beam(q(-16,-6.2,474),q(16,-6.2,474),1,WHITE,2.4);M.beam(q(-16,6.2,474),q(16,6.2,474),1,WHITE,2.4);lights.push([x,494,z,1]);}
  {const x=1086.5,z=-250.8,hs=[0,54,106,150,190,224,254,280,302,320,334,344,352];for(let i=0;i<hs.length-1;i++){const w=53*(1-.0*i)*Math.pow(.955,i)*(i>7?1-.06*(i-7):1);F.prism(x,z,w,w,hs[i],hs[i+1],.75,.46,370,1.045,.32);}M.loft([[352,14],[362,16],[366,9],[376,10],[381,5]],8,x,z,lin(.85,.8,.68),2);M.loft([[381,2],[421,.4]],8,x,z,lin(.9,.86,.75),1.8);lights.push([x,421,z,1]);}
  {const x=501.8,z=-764.7,c=lin(.72,.70,.72),pk=lin(.80,.16,.36);for(let i=0;i<3;i++){const a=i*2.094+.5;const p=[x+Math.cos(a)*8,z+Math.sin(a)*8];M.loft([[0,4.6],[286,4.6]],12,p[0],p[1],c,.55);M.beam([x+Math.cos(a+1.05)*48,0,z+Math.sin(a+1.05)*48],[x+Math.cos(a+1.05)*9,92,z+Math.sin(a+1.05)*9],7,c,.6);}
   M.sphere(x,93,z,25,pk,2.2,28);M.sphere(x,272,z,22.5,pk,2.2,28);for(const y of[93,272])M.loft([[y-2,y===93?25.8:23.3],[y+2,y===93?25.8:23.3]],28,x,z,lin(.9,.75,.9),3);for(let i=0;i<5;i++)M.sphere(x,132+i*26,z,6.5,pk,1.6,14);M.loft([[290,5],[334,4]],12,x,z,c,.8);M.sphere(x,342,z,8,pk,2.4,18);M.loft([[350,3.2],[400,2.4],[410,1.4],[468,.4]],8,x,z,lin(.8,.78,.8),1.2);M.loft([[0,60],[14,56]],24,x,z,lin(.6,.58,.55),.5);lights.push([x,468,z,1]);}
  stayed(M,[690+140,2740+80],[1900-420,3400-230],{w:30,top:154,deck:46});stayed(M,[4470,-2860],[4960,-2370],{w:30,top:208,deck:48});
  {const a=[-1610,4205],b=[-1175,5175],L=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/L,(b[1]-a[1])/L],P=(t,y,s)=>[a[0]+u[0]*t-u[1]*s,y,a[1]+u[1]*t+u[0]*s],m=L/2,H=275;for(const s of[-17,17]){let p=null;for(let i=0;i<=28;i++){const v=i/28*2-1,q=P(m+v*H,100*(1-v*v)+2,s*(.6+.4*Math.abs(v)));if(p)M.beam(p,q,5,WHITE,.8,7);if(q[1]>50)M.beam(q,P(m+v*H,48,s),.6,WHITE,.4);p=q;}}M.beam(P(m-H*1.5,46,0),P(m+H*1.5,46,0),34,STEEL,.15,4);M.beam(P(m-H*1.5,46,0),P(m-H*2.6,3,0),30,STEEL,.1,3);M.beam(P(m+H*1.5,46,0),P(m+H*2.6,3,0),30,STEEL,.1,3);}
 }
 return{M,F};}

// ---- expressway
class Hwy{constructor(){this.b=new Map();}
 bk(x,z){const k=Math.floor(x/1500)+','+Math.floor(z/1500);let b=this.b.get(k);if(!b)this.b.set(k,b={p:[],n:[],a:[],u:[],i:[],c:0});return b;}
 // strip between two consecutive cross-section edges
 q(b,A0,B0,A1,B1,n,ty,ln,fl,rn,ua,ub,v0,v1,w0=0,w1=0){const s=b.c;for(const[q,u,v,w]of[[A0,ua,v0,w0],[B0,ub,v0,w0],[B1,ub,v1,w1],[A1,ua,v1,w1]]){b.p.push(q[0],q[1],q[2]);b.n.push(n[0],n[1],n[2]);b.a.push(ty,ln,fl,rn);b.u.push(u,v,w);}b.c+=4;
  // orient to the normal
  const e=[B0[0]-A0[0],B0[1]-A0[1],B0[2]-A0[2]],f=[B1[0]-A0[0],B1[1]-A0[1],B1[2]-A0[2]];const c=(e[1]*f[2]-e[2]*f[1])*n[0]+(e[2]*f[0]-e[0]*f[2])*n[1]+(e[0]*f[1]-e[1]*f[0])*n[2];c>=0?b.i.push(s,s+1,s+2,s,s+2,s+3):b.i.push(s,s+2,s+1,s,s+3,s+2);}
}
function buildHighway(D){
 const H=new Hwy(),hole=[],lamps=[],pil=new Hwy();let ci=0;
 // points of every carriageway, so that piers never stand in a road below
 const low=new Map();for(const ch of D.chains)for(let i=0;i<ch.p.length;i+=5){const x=ch.p[i]/10,z=-ch.p[i+1]/10,k=Math.floor(x/20)+','+Math.floor(z/20);(low.get(k)||low.set(k,[]).get(k)).push(x,z,ch.p[i+2]/10,ch.p[i+3]/20,...(()=>{const a=Math.max(0,i-5),b=Math.min(ch.p.length-5,i+5),dx=ch.p[b]-ch.p[a],dz=-(ch.p[b+1]-ch.p[a+1]),L=Math.hypot(dx,dz)||1;return[dx/L,dz/L];})());}
 const onRoad=(x,z,y,own)=>{for(const o of D.chains){if(o===own)continue;const p=o.p;for(let k=0;k<p.length;k+=5)if(Math.abs(p[k]/10-x)<13&&Math.abs(p[k+1]/10+z)<13&&Math.abs(p[k+2]/10-y)<4.5&&Math.hypot(p[k]/10-x,p[k+1]/10+z)<p[k+3]/20+7)return true;}return false;};
 const inLane=(x,z,y)=>{const a=Math.floor(x/20),b=Math.floor(z/20);for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const q=low.get((a+i)+','+(b+j));if(q)for(let k=0;k<q.length;k+=6){const dx=x-q[k],dz=z-q[k+1];if(q[k+2]-y>-3&&q[k+2]-y<9.8&&Math.abs(dx*q[k+4]+dz*q[k+5])<7&&Math.abs(dx*q[k+5]-dz*q[k+4])<q[k+3]-.05)return true;}}return false;};
 const blocked=(x,z,y)=>{const a=Math.floor(x/20),b=Math.floor(z/20);for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const q=low.get((a+i)+','+(b+j));if(q)for(let k=0;k<q.length;k+=6)if(q[k+2]<y-3&&Math.hypot(q[k]-x,q[k+1]-z)<q[k+3]+6.5)return true;}return false;};
 for(const ch of D.chains){const p=ch.p,n=p.length/5;if(n<2)continue;const rn=(ci++*37%100)/100;const X=[],Y=[],Z=[],W=[],F=[],T=[],S=[ch.s||0];
  for(let i=0;i<n;i++){X.push(p[i*5]/10);Z.push(-p[i*5+1]/10);Y.push(p[i*5+2]/10+(ch.l?0:.012)+rn*.004);W.push(p[i*5+3]/20);F.push(p[i*5+4]);if(i)S.push(S[i-1]+Math.hypot(X[i]-X[i-1],Z[i]-Z[i-1]));}
  for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1);const dx=X[b]-X[a],dz=Z[b]-Z[a],L=Math.hypot(dx,dz)||1;T.push([dx/L,dz/L]);}
  // left = (tz,-tx) in x,z   (north = -z)
  const at=(i,l,y)=>[X[i]+T[i][1]*l,y,Z[i]-T[i][0]*l];
  for(let i=0;i<n-1;i++){if(Math.abs(X[i])>7050||Math.abs(Z[i])>7250)continue;const j=i+1,b=H.bk(X[i],Z[i]),y0=Y[i],y1=Y[j],w0=W[i],w1=W[j],v0=S[i],v1=S[j],f=F[i],ff=F[i]&F[j],tun=(F[i]&1)&&(F[j]&1),fl=(tun?1:0)|(f&6),t=T[i];
   H.q(b,at(i,w0,y0),at(i,-w0,y0),at(j,w1,y1),at(j,-w1,y1),[t[0]*.02,1,t[1]*.02],0,ch.n,fl,rn,w0,-w0,v0,v1,w0*2,w1*2);
   // the vertex normal's x,z carry the travel direction for traffic colours
   for(const s of[1,-1]){if(ff&(s>0?2:4))continue;const nx=[-t[1]*s,0,t[0]*s],ox=[t[1]*s,0,-t[0]*s];
    if(tun){const c=5;H.q(b,at(i,s*w0,y0),at(i,s*w0,y0+c),at(j,s*w1,y1),at(j,s*w1,y1+c),nx,5,1,1,rn,0,c,v0,v1);continue;}
    const cut=y0<1.2||y1<1.2,h0=cut?Math.max(y0+1.1,1.1):y0+1.05,h1=cut?Math.max(y1+1.1,1.1):y1+1.05;
    H.q(b,at(i,s*w0,y0),at(i,s*w0,h0),at(j,s*w1,y1),at(j,s*w1,h1),nx,cut&&y0<.2?6:1,1,0,rn,0,h0-y0,v0,v1);
    H.q(b,at(i,s*w0,h0),at(i,s*(w0+.32),h0),at(j,s*w1,h1),at(j,s*(w1+.32),h1),[0,1,0],3,1,0,rn,0,.3,v0,v1);
    if(!cut||y0>-1)H.q(b,at(i,s*(w0+.32),Math.max(y0-1.7,-.5)),at(i,s*(w0+.32),h0),at(j,s*(w1+.32),Math.max(y1-1.7,-.5)),at(j,s*(w1+.32),h1),ox,2,1,0,rn,0,2.7,v0,v1);
    if(y0>6&&y1>6&&y0<30&&!ch.l&&((Math.floor(v0/430)+ci*3+(s>0?1:0))*7919%97)/97<.17){H.q(b,at(i,s*(w0+.1),h0),at(i,s*(w0+.1),h0+2),at(j,s*(w1+.1),h1),at(j,s*(w1+.1),h1+2),nx,8,1,0,rn,0,2,v0,v1);H.q(b,at(i,s*(w0+.16),h0),at(i,s*(w0+.16),h0+2),at(j,s*(w1+.16),h1),at(j,s*(w1+.16),h1+2),ox,8,1,0,rn,0,2,v0,v1);}
   }
   if(tun)H.q(b,at(i,w0+.3,y0+5),at(i,-w0-.3,y0+5),at(j,w1+.3,y1+5),at(j,-w1-.3,y1+5),[0,-1,0],5,1,1,rn,0,5,v0,v1);
   else if(y0>2.2){H.q(b,at(i,w0+.3,y0-1.7),at(i,-w0-.3,y0-1.7),at(j,w1+.3,y1-1.7),at(j,-w1-.3,y1-1.7),[0,-1,0],4,1,0,rn,0,5,v0,v1);}
   if(!tun&&(y0<1.4||y1<1.4)){const a=at(i,w0+.32,.02),c=at(i,-w0-.32,.02),d=at(j,w1+.32,.02),e=at(j,-w1-.32,.02);hole.push(...a,...d,...c,...c,...d,...e);}
   // tunnel mouth
   if((F[i]&1)!==(F[j]&1)){const m=F[j]&1?j:i,g=F[j]&1?-1:1,y=Y[m],w=W[m]+.3,no=[t[0]*g,0,t[1]*g],top=Math.max(y+7,1.4),bb=H.bk(X[m],Z[m]);const Q=(l,yy)=>at(m,l,yy);H.q(bb,Q(-w-3,y+4.95),Q(-w-3,top),Q(w+3,y+4.95),Q(w+3,top),no,6,1,0,rn,0,2,0,w*2);for(const s of[1,-1]){const e=at(m,s*(w+1.5),y);if(!onRoad(e[0],e[2],y,ch))H.q(bb,Q(s*w,y),Q(s*w,y+5),Q(s*(w+3),y),Q(s*(w+3),y+5),no,6,1,0,rn,0,5,0,3);}}
   // piers and lamps
   const k0=Math.floor(v0/36),k1=Math.floor(v1/36);if(k1>k0&&!tun){const fr=(k1*36-v0)/(v1-v0||1);
    if(y0>5&&y0<34&&!blocked(lerp(X[i],X[j],fr),lerp(Z[i],Z[j],fr),y0)){const x=lerp(X[i],X[j],fr),z=lerp(Z[i],Z[j],fr),c=pil.bk(x,z),R=1.25,hh=y0-1.7;const cr=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,d])=>[x+T[i][0]*a*R+T[i][1]*d*R,z+T[i][1]*a*R-T[i][0]*d*R]);for(let q=0;q<4;q++){const A=cr[q],B=cr[(q+1)%4],mx=(A[0]+B[0])/2-x,mz=(A[1]+B[1])/2-z,l=Math.hypot(mx,mz);pil.q(c,[A[0],0,A[1]],[B[0],0,B[1]],[A[0],hh,A[1]],[B[0],hh,B[1]],[mx/l,0,mz/l],7,1,0,0,0,1,0,hh);}
     const cap=(l,yy,o)=>[x+T[i][1]*l+T[i][0]*o,yy,z-T[i][0]*l+T[i][1]*o];for(const o of[-1.1,1.1])pil.q(c,cap(-w0,hh-1.6,o),cap(-w0,hh,o),cap(w0,hh-1.6,o),cap(w0,hh,o),[T[i][0]*Math.sign(o),0,T[i][1]*Math.sign(o)],7,1,0,0,0,1,0,1);pil.q(c,cap(-w0,hh-1.6,-1.1),cap(-w0,hh-1.6,1.1),cap(w0,hh-1.6,-1.1),cap(w0,hh-1.6,1.1),[0,-1,0],4,1,0,0,0,1,0,1);}
    if(!(ff&2)&&(!ch.l||k1%2===0)){const q=at(i,w0+.15,lerp(y0,y1,fr)),e=at(j,w1+.15,0),lx=lerp(q[0],e[0],fr),lz=lerp(q[2],e[2],fr);if(!inLane(lx,lz,q[1]))lamps.push([lx,q[1],lz,T[i][0],T[i][1]]);}}
  }}
 const mk=(h)=>{const g=new THREE.Group();for(const b of h.b.values()){const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(new Float32Array(b.p),3));G.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(b.n),3));G.setAttribute('aA',new THREE.BufferAttribute(new Float32Array(b.a),4));G.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(b.u),3));G.setIndex(b.c>65535?new THREE.BufferAttribute(new Uint32Array(b.i),1):new THREE.BufferAttribute(new Uint16Array(b.i),1));G.computeBoundingSphere();g.add(new THREE.Mesh(G,MAT.hwy));}return g;};
 const hg=new THREE.BufferGeometry();hg.setAttribute('position',new THREE.Float32BufferAttribute(hole,3));const g=mk(H);g.add(...mk(pil).children);
 return{group:g,hole:new THREE.Mesh(hg,MAT.hole),lamps};
}
// ---- vehicles (nose towards +x)
function carGeo(t){const M=new Mesh3(),B=[1,1,1],GL=[.012,.015,.02],BK=[.02,.02,.022],RD=[.9,.03,.02],WL=[1,.93,.8];
 const slab=(P,w0,w1,col,e=0)=>{// P: side profile points [x,y] , extruded across z, w1 = half width at the top
  const ym=Math.min(...P.map(q=>q[1])),yM=Math.max(...P.map(q=>q[1])),w=y=>lerp(w0,w1,(y-ym)/(yM-ym||1));const n=P.length;for(let i=0;i<n;i++){const a=P[i],b=P[(i+1)%n];M.quad([a[0],a[1],-w(a[1])],[a[0],a[1],w(a[1])],[b[0],b[1],w(b[1])],[b[0],b[1],-w(b[1])],col,e);}
  for(const s of[1,-1])for(let i=1;i<n-1;i++){const q=[P[0],P[i],P[i+1]].map(a=>[a[0],a[1],s*w(a[1])]);s>0?M.tri(q[0],q[2],q[1],col,e):M.tri(q[0],q[1],q[2],col,e);}};
 const wheel=(x,z,r)=>{const n=12;for(let i=0;i<n;i++){const a=i/n*6.283,b=(i+1)/n*6.283,s=Math.sign(z),q=(t,k)=>[x+Math.cos(t)*r,r+Math.sin(t)*r,z+k*s];M.quad(q(a,0),q(b,0),q(b,-.22),q(a,-.22),BK,0);s>0?M.tri([x,r,z],q(b,0),q(a,0),[.12,.12,.13],.02):M.tri([x,r,z],q(a,0),q(b,0),[.12,.12,.13],.02);}};
 if(t===0){slab([[-2.25,.36],[-2.3,.72],[-2.2,.98],[-1.2,1.02],[.75,.98],[2.0,.82],[2.28,.66],[2.3,.36]],.90,.84,B);slab([[-1.95,.98],[-1.15,1.40],[.05,1.44],[1.05,.96]],.80,.60,GL);slab([[-1.12,1.40],[-.9,1.455],[-.1,1.475],[.06,1.44]],.61,.56,B);
  for(const s of[1,-1]){M.box(-2.28,.70,s*.62,.06,.17,.40,0,RD,5);M.box(2.24,.60,s*.60,.08,.14,.42,0,WL,7);wheel(-1.38,s*.90,.33);wheel(1.38,s*.90,.33);M.box(.75,.98,s*.98,.16,.13,.2,0,B);}M.box(-2.30,.66,0,.05,.05,.8,0,RD,2.2);M.box(-2.305,.46,0,.04,.15,.34,0,[.8,.8,.76],.35);M.box(-2.0,.28,0,.6,.12,1.6,0,BK);}
 else if(t===1){slab([[-2.2,.36],[-2.25,1.0],[-2.1,1.08],[1.35,1.05],[2.1,.88],[2.2,.36]],.86,.82,B);slab([[-2.05,1.06],[-1.85,1.66],[.25,1.70],[1.25,1.04]],.79,.66,GL);slab([[-1.86,1.66],[-1.7,1.73],[.15,1.74],[.26,1.70]],.67,.62,B);M.box(-.2,1.74,0,.22,.17,.55,0,[1,.75,.3],3);
  for(const s of[1,-1]){M.box(-2.22,.86,s*.68,.06,.36,.18,0,RD,4.5);M.box(2.14,.66,s*.62,.08,.17,.34,0,WL,7);wheel(-1.3,s*.86,.33);wheel(1.35,s*.86,.33);}M.box(-2.26,.52,0,.04,.15,.34,0,[.1,.4,.18],.4);}
 else{M.box(-1.1,.95,0,6.4,2.55,2.36,0,B);M.box(3.15,.55,0,1.75,2.15,2.15,0,[.55,.57,.6]);M.box(3.55,1.6,0,1.0,.8,2.0,0,GL);M.box(-.5,.6,0,7.4,.32,1.1,0,BK);for(const s of[1,-1]){M.box(-4.33,.72,s*.9,.06,.18,.34,0,RD,5);M.box(4.05,.72,s*.8,.08,.18,.32,0,WL,7);wheel(-2.9,s*1.1,.45);wheel(-1.7,s*1.1,.45);wheel(3.1,s*1.1,.45);for(let i=-3;i<2;i++)M.box(i*1.0,1.0,s*1.19,.12,.07,.03,0,[1,.5,.08],1.5);}for(let i=-2;i<3;i++)M.box(-4.31,3.42,i*.4,.03,.06,.1,0,RD,2.5);}
 return M.geo();}
