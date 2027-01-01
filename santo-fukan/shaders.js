// GLSL shared by every material. World units are metres: x = east, y = up, z = south.
const COMMON=`precision highp float;
uniform float uT,uNight,uFogK,uLamp;uniform vec3 uSun,uSunC,uAmb,uHor,uZen,uGlow,cameraPosition,uEgo,uEgoD;uniform float uEgoOn;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
vec3 sky(vec3 d){float y=max(d.y,0.);vec3 c=mix(uHor,uZen,pow(y,.42));float s=max(dot(d,uSun),0.);return c+uSunC*(pow(s,8.)*.12+pow(s,400.)*3.)*(1.-uNight);}
vec3 haze(vec3 c,vec3 p){float d=length(p-cameraPosition);float f=1.-exp(-d*uFogK*exp(-max(p.y,0.)*.0016));return mix(c,uHor,clamp(f,0.,1.));}
float beam(vec3 p){if(uEgoOn<.01)return 0.;vec3 d=p-uEgo;float a=clamp(dot(d,uEgoD),0.,300.);float l=length(d-uEgoD*a);return uEgoOn*smoothstep(1.,7.,a)*exp(-a*.045)*exp(-l*l/(6.+a*a*.045));}
`;
const VS_HEAD=`precision highp float;uniform mat4 modelMatrix,viewMatrix,projectionMatrix;`;

const BLD_VS=VS_HEAD+`in vec4 position;in vec4 normal;uniform float uS;out vec3 vP;out vec3 vN;out float vSeed,vTop;
void main(){vP=(modelMatrix*vec4(position.xyz*uS,1.)).xyz;vN=normal.xyz;vSeed=normal.w*.5+.5;vTop=position.w*uS;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const BLD_FS=COMMON+`in vec3 vP;in vec3 vN;in float vSeed,vTop;uniform float uCity;out vec4 o;
float bx(float f,float a,float w){w=max(w,.01)*.7;return smoothstep(a-w,a+w,f)*(1.-smoothstep(1.-a-w,1.-a+w,f));}
vec3 pal(float a,float b){
 vec3 c;
 if(uCity<.5) c=a<.35?vec3(.62,.61,.58):a<.6?vec3(.72,.70,.66):a<.75?vec3(.50,.45,.40):a<.88?vec3(.44,.46,.48):vec3(.80,.79,.77);
 else if(uCity<1.5) c=a<.32?vec3(.46,.30,.23):a<.52?vec3(.58,.47,.36):a<.72?vec3(.66,.60,.50):a<.86?vec3(.42,.40,.38):vec3(.55,.55,.55);
 else c=a<.34?vec3(.66,.62,.56):a<.55?vec3(.60,.46,.38):a<.76?vec3(.72,.70,.68):a<.9?vec3(.52,.55,.58):vec3(.62,.54,.44);
 return pow(c*(.82+.3*b),vec3(1.7));}
void main(){
 vec3 N=normalize(vN),V=normalize(cameraPosition-vP);float s1=fract(vSeed*17.31),s2=fract(vSeed*71.77),s3=fract(vSeed*131.93);
 float sun=max(dot(N,uSun),0.);vec3 base=pal(s1,s2),emi=vec3(0),col;float ao=mix(.5,1.,smoothstep(0.,26.,vP.y));
 if(N.y>.5){
  vec3 r=mix(vec3(.17,.175,.175),base,.30);r*=.8+.35*vn(vP.xz*.35+vSeed*90.);
  float eq=step(.72,h21(floor(vP.xz/4.5)+floor(vSeed*99.)));r*=mix(1.,.72,eq*step(18.,vTop));
  col=r*(uSunC*sun+uAmb*1.05);emi=uGlow*.006*base*uNight;
 }else{
  float u=dot(vP.xz,vec2(-N.z,N.x)),v=vP.y;float tall=step(48.,vTop);
  float fy=mix(3.1,4.,tall),fx=mix(1.7,3.8,s2);
  bool gl=tall>.5&&s3<(uCity>.5&&uCity<1.5?.27:.46);bool band=!gl&&s3>.78;
  float ax=gl?.04:band?.0:.2,ay=gl?.07:.24;
  vec2 g=vec2(u/fx,v/fy),c=floor(g),f=fract(g),w=fwidth(g);float lod=clamp(max(w.x,w.y)*1.25-.35,0.,1.);
  float win=(band?1.:bx(f.x,ax,w.x))*bx(f.y,ay,w.y);float cov=(1.-2.*ax)*(1.-2.*ay);win=mix(win,cov,lod);
  vec3 R=reflect(-V,N);float fr=.06+.7*pow(1.-max(dot(N,V),0.),4.);
  vec3 tint=gl?mix(vec3(.05,.09,.12),vec3(.10,.13,.13),s1):vec3(.045,.05,.055);
  vec3 wall=gl?tint*2.2:base;
  vec3 lit=uSunC*sun+uAmb*ao;
  vec3 gls=tint*lit+sky(R)*(fr+(gl?mix(.08,.24,s2):.08))*mix(1.,.35,uNight)*ao;
  col=mix(wall*lit,gls,win);
  float r=h21(c+floor(vSeed*511.)*vec2(3.,7.)),fl=h21(vec2(c.y,floor(vSeed*311.)));
  float p=tall>.5?(.12+.62*step(.52,fl)*step(.25,s1)):.30;
  vec2 g2=vec2(u/fx/3.,v/fy),w2=fwidth(g2);float lo2=clamp(max(w2.x,w2.y)*1.1-.3,0.,1.);float pat=mix(.35+1.3*h21(floor(g2)+floor(vSeed*211.)),1.,lo2)*(.55+.75*h21(vec2(floor(v/fy/4.),floor(vSeed*83.))));float on=mix(step(r,p),(tall>.5?.36:.24)*pat,lod);
  float cw=mix(s2,h21(c.yx+7.),.35);vec3 lc=mix(vec3(1.,.66,.34),vec3(.80,.91,1.),smoothstep(.42,.72,cw));
  float br=mix((.35+1.05*h21(c+31.))*mix(.55,1.15,f.y)*(h21(c+77.)>.6?mix(.35,1.,step(f.y,.62)):1.)*(fx>2.5?.25+.75*smoothstep(.02,.05,abs(f.x-.5)):1.),.78,lod);
  emi=win*on*lc*br*(tall>.5?.95:.75)*uNight;
  float shop=smoothstep(6.,3.,v)*step(vTop,140.);emi+=shop*mix(vec3(1.,.72,.42),vec3(.75,.9,1.),step(.6,s1))*(.25+.75*h21(vec2(floor(u/5.),vSeed*77.)))*.75*uNight;
  if(uCity<.5||uCity>1.5){float sg=step(.86,h21(vec2(floor(u/7.),floor(v/8.)+floor(vSeed*97.))))*step(v,34.)*step(6.,v)*step(.55,s3);
   vec2 q=fract(vec2(u/7.,v/8.));sg*=bx(q.x,.3,.05)*bx(q.y,.12,.03);
   float hh=h11(floor(u/7.)+vSeed*50.);vec3 nc=hh<.3?vec3(1.,.16,.12):hh<.5?vec3(1.,.55,.1):hh<.7?vec3(.2,.6,1.):hh<.85?vec3(1.,.95,.9):vec3(.15,.9,.5);emi+=nc*sg*1.5*uNight*(1.-lod*.4);}
  emi+=uGlow*base*exp(-v/13.)*.30*uNight;
  float crown=tall*step(.72,s2)*smoothstep(vTop-5.,vTop-1.,v);emi+=crown*mix(vec3(1.,.75,.45),vec3(.5,.75,1.),step(.5,s1))*.5*uNight;
  emi+=base*beam(vP)*1.2;
 }
 o=vec4(haze(col+emi,vP),1.);}`;

const GND_VS=VS_HEAD+`in vec3 position;out vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const GND_FS=COMMON+`in vec3 vP;uniform sampler2D tSem,tSh;uniform vec2 uH;uniform float uCity;out vec4 o;
void main(){
 vec2 uv=(vP.xz+uH)/(2.*uH);vec2 e=smoothstep(vec2(0.),vec2(.006),uv)*smoothstep(vec2(0.),vec2(.006),1.-uv);float inn=e.x*e.y;
 vec3 s=texture(tSem,uv).rgb;float sh=mix(1.,texture(tSh,uv).r,inn);
 vec3 V=normalize(cameraPosition-vP);float d=length(cameraPosition-vP);
 if(inn<.999){vec2 cu=clamp(uv,.004,.996);vec3 sc=textureLod(tSem,cu,5.).rgb;float w0=step(.5,sc.r);s=mix(vec3(w0,.0,.10*(1.-w0)*(1.-uNight)),s,inn);}
 float water=smoothstep(.35,.65,s.r);float n=vn(vP.xz*.09),n2=vn(vP.xz*.021+9.);
 vec3 block=mix(vec3(.20,.195,.185),vec3(.31,.295,.275),h21(floor(vP.xz/11.)));if(uCity>.5&&uCity<1.5)block=mix(vec3(.27,.22,.19),vec3(.36,.32,.28),h21(floor(vP.xz/11.)));
 block=mix(block,vec3(.245,.235,.225),smoothstep(300.,2500.,d)*.6);
 vec3 road=vec3(.115,.118,.125)*(.9+.2*n);
 vec3 grass=mix(vec3(.055,.095,.035),vec3(.13,.17,.07),n*.6+n2*.4)*(.75+.5*vn(vP.xz*.35));
 vec3 open=mix(vec3(.13,.14,.10),vec3(.19,.185,.15),n2);
 float pk=smoothstep(.55,.9,s.g),op=smoothstep(.12,.3,s.g)*(1.-pk);
 float rd=smoothstep(.03,.16,s.b);
 vec3 a=mix(block,road,rd);a=mix(a,open,op*.85);a=mix(a,grass,pk);
 vec3 c=a*(uSunC*max(uSun.y,0.)*mix(1.,sh,1.-uNight)+uAmb*mix(.55,1.,sh));
 vec3 g3=textureLod(tSem,uv,3.).rgb*inn;
 float sv=vn(vP.xz*.13);float spk=mix(.8,.25+2.1*sv*sv,smoothstep(7000.,1200.,d));
 vec3 lampc=mix(vec3(1.,.50,.17),vec3(1.,.72,.42),h21(floor(vP.xz/260.)));
 c+=lampc*(s.b*s.b*.62*spk+g3.b*.035)*uNight*(1.-pk)*uLamp;
 vec2 dq=fract(vP.xz/12.)-.5;c+=vec3(1.,.78,.48)*step(.975,h21(floor(vP.xz/12.)))*exp(-dot(dq,dq)*70.)*(pk+op)*2.2*uNight*smoothstep(9000.,500.,d);
 c+=a*beam(vP)*2.;
 if(water>.001){
  vec2 p=vP.xz;float t=uT;float amp=mix(.09,.012,smoothstep(200.,6000.,d));
  vec2 nn=vec2(vn(p*.11+t*.5)+vn(p*.31-t*.8)*.6-.8,vn(p*.12-t*.45+40.)+vn(p*.29+t*.7+9.)*.6-.8);
  vec3 N=normalize(vec3(nn.x*amp*2.,1.,nn.y*amp*2.));vec3 R=reflect(-V,N);R.y=abs(R.y);
  float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);
  vec3 body=mix(vec3(.018,.045,.055),vec3(.010,.032,.050),n2)*(uSunC*.55+uAmb*1.2);
  vec3 w=mix(body,sky(R),min(fr,.85));
  w+=uSunC*pow(max(dot(R,uSun),0.),260.)*2.2*(1.-uNight);
  vec2 dir=normalize(-V.xz+nn*.05);vec3 gl=vec3(0);
  for(int i=1;i<5;i++){float L=float(i)*70.;vec3 q=textureLod(tSem,uv+dir*L/(2.*uH),4.).rgb;gl+=q.b*(1.-q.r)*vec3(1.,.70,.42)/float(i);}
  w+=gl*(.35+.9*smoothstep(.45,.8,vn(p*vec2(.21,.27)+vec2(t*.6,-t*.8))))*.30*uNight;
  c=mix(c,w,water);
 }
 float edge=length(vP.xz/uH);
 vec3 h=haze(c,vP);o=vec4(mix(h,uHor,smoothstep(1.15,1.9,edge)),1.);}`;

const SKY_FS=COMMON+`in vec3 vP;out vec4 o;void main(){vec3 d=normalize(vP);vec3 c=sky(d);
 if(d.y<0.)c=uHor;
 if(uNight>.4&&d.y>0.){vec2 q=vec2(atan(d.z,d.x),d.y)*140.;vec2 i=floor(q);float r=h21(i);vec2 f=fract(q)-.5;c+=step(.994,r)*smoothstep(.18,.0,length(f))*smoothstep(.05,.5,d.y)*.35*uNight;}
 o=vec4(c,1.);}`;
const SKY_VS=VS_HEAD+`in vec3 position;out vec3 vP;void main(){vP=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;

// Expressway. aA = type, lanes, flags, random. uv = (lateral metres | height, distance along)
const HWY_VS=VS_HEAD+`in vec3 position;in vec3 normal;in vec4 aA;in vec3 uv;out vec3 vP;out vec3 vN;out vec3 vUv;flat out vec4 vA;
void main(){vP=position;vN=normal;vUv=uv;vA=aA;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const HWY_FS=COMMON+`in vec3 vP;in vec3 vN;in vec3 vUv;flat in vec4 vA;uniform float uDrive;out vec4 o;
float ln(float x,float c,float hw){float w=fwidth(x)+.004;return smoothstep(hw+w,hw-w*.2,abs(x-c))*min(1.,2.*hw/w+.15);}
void main(){
 int ty=int(vA.x+.5);float n=max(1.,vA.y);int fl=int(vA.z+.5);bool tun=(fl&1)==1;vec3 N=normalize(vN),V=normalize(cameraPosition-vP);
 float s=vUv.y,x=vUv.x,wd=vUv.z,dist=length(cameraPosition-vP);vec3 alb=vec3(.3),emi=vec3(0);
 float pl=fract(s/36.)-.5;float pool=exp(-pl*pl*16.);vec3 lc=vec3(1.,.74,.44);
 vec3 warm=vA.w<.5?vec3(1.,.70,.36):vec3(1.,.92,.80);
 float spec=0.;
 if(ty==0){
  float nn=vn(vec2(x*7.,s*2.2)),n2=vn(vec2(x*1.7,s*.12));alb=vec3(.045,.046,.050)*(.7+.35*nn+.35*n2);
  float lw=3.25,hw=n*lw*.5;float inl=mod(x+hw,lw)-lw*.5;alb*=1.-.22*exp(-pow((abs(inl)-.8)*3.,2.))*step(abs(x),hw);
  float mk=0.;for(float i=1.;i<n-.5;i++){mk+=ln(x,-hw+i*lw,.075)*smoothstep(.02,.03,fract(s/15.)-0.)*step(fract(s/15.),.42);}
  if((fl&2)==0)mk+=ln(x,hw+.02,.075);if((fl&4)==0)mk+=ln(x,-hw-.02,.075);
  mk*=.75+.35*vn(vec2(x*20.,s*3.));alb=mix(alb,vec3(.72,.72,.68),clamp(mk,0.,1.)*mix(1.,.0,smoothstep(500.,1600.,dist)));
  float jt=ln(mod(s,36.)-18.,0.,.16);alb*=1.-.55*jt*smoothstep(260.,40.,dist);
  vec3 H=normalize(V+normalize(vec3(0,1,0)));spec=.35;
 }else if(ty==1||ty==2||ty==3){alb=vec3(.36,.36,.35)*(.72+.35*vn(vec2(s*.45,x*2.5+vP.y)));alb*=1.-.35*smoothstep(.35,.0,x)*step(float(ty),1.5);
  if(ty==1){float r=smoothstep(.09,.03,abs(x-.72))*step(fract(s/6.),.05);emi+=vec3(1.,.55,.1)*r*(.5+6.*beam(vP))*uNight;}
  alb*=1.-.4*smoothstep(.49,.5,abs(fract(s/12.)-.5));
 }else if(ty==4){alb=vec3(.20,.21,.21);}
 else if(ty==6){alb=vec3(.30,.29,.27)*(.65+.45*vn(vec2(s*.3,x*1.4)));alb*=1.-.3*smoothstep(.03,.0,abs(fract(s/3.6)-.5)-.0)*1.;alb*=.75+.25*step(.04,fract(x/1.2));}
 else if(ty==7){alb=vec3(.34,.34,.33);}
 else if(ty==8){alb=vec3(.30,.36,.37);alb*=1.-.5*smoothstep(.46,.49,abs(fract(s/4.)-.5));}
 else if(ty==9){alb=vec3(.05,.24,.15);}
 vec3 c;
 if(ty==5||tun){
  float k=fract(s/9.);float strip=0.;
  if(ty==5){bool ceil_=N.y<-.5;
   alb=ceil_?vec3(.10):mix(vec3(.52,.52,.48),vec3(.16),smoothstep(3.1,3.3,x));
   if(!ceil_){alb*=.86+.14*step(.03,fract(s/3.));alb*=1.-.35*smoothstep(.9,.0,x);strip=smoothstep(4.02,4.06,x)*smoothstep(4.36,4.32,x)*smoothstep(.02,.03,k)*step(k,.34);
    float eg=step(fract(s/220.),.012)*step(1.7,x)*step(x,2.5);emi+=vec3(.1,1.,.45)*eg*1.6;}
   emi+=warm*strip*5.;}
  float br=.60+.22*cos((s/9.-.17)*6.2832);float up=ty==5?mix(.75,1.25,smoothstep(0.,4.2,x)):1.;
  c=alb*warm*br*up*(ty==0?1.5:.62)*max(uDrive,.2);
  if(ty==0){float a=abs(x)-wd*.5;vec3 R=reflect(-V,vec3(0,1,0));float g=pow(1.-max(V.y,0.),6.);c+=warm*g*.13*(.5+.5*cos((s/9.-.17)*6.2832))*(.6+.6*vn(vec2(x*5.,s*.8)));}
 }else{
  float sun=max(dot(N,uSun),0.);float cut=smoothstep(-1.,-6.,vP.y);
  c=alb*(uSunC*sun*(1.-.55*cut)+uAmb*(ty==4?.35:1.)*(1.-.35*cut));
  float reach=ty==0?.78-.3*pow(2.*x/max(wd,1.),2.):ty==1||ty==3||ty==6?.75:.12;
  c+=alb*lc*(.10+1.35*pool*reach)*uNight*uLamp*(ty==0?1.1:.42);
  if(ty==0){float g=pow(1.-max(V.y,0.),7.);c+=lc*g*pool*.28*uNight*uLamp;c+=sky(reflect(-V,vec3(0,1,0)))*pow(1.-max(V.y,0.),5.)*.25;}
  if(ty==4||ty==2||ty==7)c+=alb*mix(uGlow,vec3(.6,.7,1.),.45)*.13*uNight;
  if(ty==0){ // traffic as seen from the air
   float f=smoothstep(260.,900.,dist)*(.35+.65*uNight);float lw=3.25,hw=n*lw*.5;float li=clamp(floor((x+hw)/lw),0.,n-1.);float xc=x-(-hw+(li+.5)*lw);
   float q=(s-uT*(20.+3.*li))/34.+li*.37+vA.w*7.;float id=floor(q);float on=step(.48,h21(vec2(id,li+vA.w*31.)));float fw=max(.09,fwidth(q)*.8);float z=abs(fract(q)-.5);
   float head=on*smoothstep(fw,0.,z)*smoothstep(1.9,.4,abs(xc));vec2 vd=normalize(-V.xz+1e-4);
   vec3 tc=mix(vec3(1.,.10,.05),vec3(1.,.93,.80),smoothstep(-.35,.35,-dot(vd,normalize(vec2(vN.x,vN.z)+1e-5))));
   emi+=tc*head*f*1.7;
   c+=vec3(1.,.60,.26)*smoothstep(700.,3500.,dist)*.38*uNight*uLamp;}
 }
 c+=alb*vec3(1.,.95,.86)*beam(vP)*(ty==0?2.6:1.5);
 if(tun&&uDrive<.5&&cameraPosition.y>2.)discard;
 vec3 q=c+emi;o=vec4((tun||ty==5)?mix(q,warm*.22,1.-exp(-dist*.0032)):haze(q,vP),1.);}`;

// Landmarks, bridges, vehicles: vertex colours with a night emission factor
const LM_VS=VS_HEAD+`in vec3 position;in vec3 normal;in vec3 color;in float aE;out vec3 vP;out vec3 vN;out vec3 vC;out float vE;
#ifdef INST
in mat4 instanceMatrix;in vec3 iCol;
#endif
void main(){vec4 p=vec4(position,1.);vec3 n=normal;vC=color;
#ifdef INST
p=instanceMatrix*p;n=mat3(instanceMatrix)*n;if(color.r>.98&&color.g>.98&&color.b>.98&&aE<.01)vC=iCol;
#endif
vP=(modelMatrix*p).xyz;vN=mat3(modelMatrix)*n;vE=aE;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const LM_FS=COMMON+`in vec3 vP;in vec3 vN;in vec3 vC;in float vE;uniform float uTun;out vec4 o;void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vP);if(!gl_FrontFacing)N=-N;
 vec3 c=vC*(uSunC*max(dot(N,uSun),0.)+uAmb*(.65+.35*N.y));
#ifdef INST
 float fr=pow(1.-max(dot(N,V),0.),4.);vec3 R=reflect(-V,N);float st=smoothstep(.75,1.,sin(dot(vP,uEgoD)*.175))*.7+.3;
 c+=vC*vec3(1.,.76,.48)*(.30*max(N.y,0.)+.025)*uNight*st;c+=mix(sky(R),vec3(1.,.74,.45)*st*.6*max(R.y,0.),uNight)*(.05+.5*fr);c+=vC*beam(vP)*.55;
 c+=vC*uTun*vec3(1.,.85,.62)*(.16+.26*max(N.y,0.));
#else
 c+=vC*uGlow*exp(-max(vP.y,0.)/18.)*.5*uNight*(.18+.82*max(N.y,0.));
#endif
 c+=vC*vE*uNight;
 o=vec4(haze(c,vP),1.);}`;
const PT_VS=VS_HEAD+`in vec3 position;in vec3 color;in float aSz;uniform float uPx,uT,uBlink;out vec3 vC;out float vA;void main(){vec4 m=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;float d=-m.z;float z=aSz*uPx/max(d,1.);gl_PointSize=clamp(z,1.6,42.);vA=min(1.,pow(z/1.6,1.3)*1.2)*mix(1.,.25+.75*smoothstep(-.3,.5,sin(uT*2.3+position.x*.13)),uBlink);vC=color;}`;
const PT_FS=`precision highp float;in vec3 vC;in float vA;uniform float uNight,uOn;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;o=vec4(vC*(exp(-r*5.)*1.6)*vA*uNight*uOn,1.);}`;
const SIGN_FS=COMMON+`in vec3 vP;in vec2 vU;uniform sampler2D tMap;out vec4 o;void main(){vec3 t=pow(texture(tMap,vU).rgb,vec3(2.2));vec3 c=t*(uSunC*.5+uAmb*1.1)+t*uNight*(.55+2.2*beam(vP));o=vec4(haze(c,vP),1.);}`;
const SIGN_VS=VS_HEAD+`in vec3 position;in vec2 uv;out vec3 vP;out vec2 vU;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;

const GLOBE_VS=VS_HEAD+`in vec3 position;out vec3 vN;out vec3 vP;void main(){vN=normalize(position);vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const GLOBE_FS=`precision highp float;in vec3 vN;in vec3 vP;uniform sampler2D tE;uniform vec3 cameraPosition,uS;uniform float uT;out vec4 o;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){return n3(p)*.5+n3(p*2.1)*.27+n3(p*4.3)*.14+n3(p*8.7)*.09;}
void main(){vec3 N=normalize(vN);vec2 uv=vec2(atan(N.x,N.z)/6.2831853+.5,.5-asin(clamp(N.y,-1.,1.))/3.14159265);
 vec2 dx=dFdx(uv),dy=dFdy(uv);if(abs(dx.x)>.5)dx.x-=sign(dx.x);if(abs(dy.x)>.5)dy.x-=sign(dy.x);vec3 t=textureGrad(tE,uv,dx,dy).rgb;
 float la=abs(N.y);float f=fb(N*9.),f2=fb(N*34.);
 vec3 veg=mix(vec3(.05,.10,.035),vec3(.10,.13,.05),f2),dry=mix(vec3(.38,.29,.17),vec3(.30,.21,.12),f2),tun=vec3(.22,.21,.17);
 float ds=smoothstep(.12,.28,la)*smoothstep(.62,.42,la)*smoothstep(.40,.60,f+.08);vec3 land=mix(veg,dry,ds);land=mix(land,tun,smoothstep(.80,.93,la));
 vec3 sea=mix(vec3(.010,.040,.085),vec3(.015,.075,.12),f*.6);float L=smoothstep(.3,.7,t.r);vec3 a=mix(sea,land*(.75+.5*f2),L);a=mix(a,vec3(.80,.85,.88),smoothstep(.3,.7,t.b));
 vec3 V=normalize(cameraPosition-vP);float d=dot(N,uS);float day=smoothstep(-.12,.25,d);
 vec3 c=a*max(d,0.)*2.1+a*.03;c+=vec3(1.,.9,.7)*pow(max(dot(reflect(-uS,N),V),0.),90.)*.12*(1.-L)*day;
 c+=mix(vec3(1.,.50,.18),vec3(1.,.82,.55),t.g)*pow(t.g,1.4)*(1.-day)*2.6;
 float cl=smoothstep(.52,.78,fb(N*5.+vec3(uT*.004,0,0))+.22*fb(N*22.)-.08);c=mix(c,vec3(.95)*(.03+max(d,0.)*1.3),cl*.62*mix(.35,1.,day));
 float r=pow(1.-max(dot(N,V),0.),3.2);c+=vec3(.16,.42,.95)*r*(.10+1.1*day);o=vec4(c,1.);}`;
const ATM_FS=`precision highp float;in vec3 vN;in vec3 vP;uniform vec3 cameraPosition,uS;out vec4 o;void main(){vec3 V=normalize(cameraPosition-vP);float r=max(0.,-dot(normalize(vN),V));float day=smoothstep(-.35,.4,dot(normalize(vN),uS));o=vec4(vec3(.20,.48,1.)*pow(r,3.6)*2.4*(.08+day),1.);}`;

const QUAD_VS=`precision highp float;in vec3 position;out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
const BRIGHT_FS=`precision highp float;in vec2 vU;uniform sampler2D tA;uniform vec2 uPx;uniform float uTh;out vec4 o;void main(){vec3 c=vec3(0);for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;c+=min(texture(tA,vU+d*uPx).rgb,vec3(9.));}c*=.25;float l=max(c.r,max(c.g,c.b));o=vec4(c*smoothstep(uTh,uTh*2.2,l),1.);}`;
const BLUR_FS=`precision highp float;in vec2 vU;uniform sampler2D tA;uniform vec2 uD;out vec4 o;void main(){vec3 c=texture(tA,vU).rgb*.227;c+=(texture(tA,vU+uD*1.385).rgb+texture(tA,vU-uD*1.385).rgb)*.316;c+=(texture(tA,vU+uD*3.231).rgb+texture(tA,vU-uD*3.231).rgb)*.0703;o=vec4(c,1.);}`;
const OUT_FS=`precision highp float;in vec2 vU;uniform sampler2D tA,tB,tC;uniform float uEx,uBl,uFade,uT;uniform vec3 uFadeC;out vec4 o;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec3 c=texture(tA,vU).rgb+(texture(tB,vU).rgb*.7+texture(tC,vU).rgb*.8)*uBl;vec2 q=vU-.5;c*=1.-dot(q,q)*.55;c=aces(c*uEx);c=pow(c,vec3(1./2.2));c=mix(c,uFadeC,uFade);c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5)-.5)/200.;o=vec4(c,1.);}`;
