// @ts-nocheck — พอร์ตจาก v05_template.html (v0.5) จะเพิ่ม type ภายหลัง
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { holdWalk, reduced, stepWalk } from '../walk.ts';
import plan from '../data/plan.json';
import { CATS, ZONE_Y, ZONES, SERVICES } from '../data/services.ts';
import { boxInModel, listModels, loadModel } from './models.ts';
import { boxUV, facadeTexture, gableRoof, grassTexture, ribTexture, ribbons, crownGeometry, setAnisotropy, setFaceSize, waterNormal, NIGHT, glowTexture, litGlass, litWall, mergeStatic } from './builder.ts';
import { BAY, dress, groundShade, isOpenGround, Kit, RECESS } from './detail.ts';
import { lampPoints } from '../lamps.ts';

const { B, MAP } = plan;

const NOTE={...(plan.NOTE||{}),1:'รูปทรงอ้างอิงภาพออกแบบอาคาร'};
/** look = สีจริงจากรูปอาคาร (scripts/lib/aerial.ts) · อาคารที่ยังไม่มีรูปใช้ค่ากลาง */
const DEFLOOK={wall:'#ece8de',accent:'#cfc8b8',glass:'#56646e',facade:'plain'};
const DATA = B.map(([id,name,cat,floors,rects,kind,look])=>{
  const b={id,name,cat,floors,rects,kind,look:look||DEFLOOK};
  b.code=id>100?'U'+(id-100):'B'+String(id).padStart(2,'0');
  b.note=NOTE[id]||(cat==='unknown'?'ไม่มีหมายเลขในแผนผัง — รอตรวจสอบ':'');
  const ys=rects.map(r=>r[1]+r[3]/2); b.py=ys.length?ys.reduce((a,c)=>a+c,0)/ys.length:2000;
  b.zone=b.py<ZONE_Y[0]?1:b.py<ZONE_Y[1]?2:3; return b;});
for(const z of [1,2,3]) ZONES[z].count=DATA.filter(b=>b.zone===z).length;

/* ห้องและการค้นหาย้ายไป src/catalog.ts / src/search.ts (ใช้ข้อมูลจาก Sheet แทนข้อมูลตัวอย่าง CLASS_BLDG ของ v0.5) */
let active=true, ready=false, pending=null;
/* ชั้นข้อมูล (แผงชั้นข้อมูลใน src/main.ts) */
const layers={buildings:true,labels:true,zones:true,services:true,trees:true};
const TREES=[]; let zoneGrp=null;
const hooks={ pick:(code)=>{}, closed:()=>{}, insets:()=>({top:0,right:isMobile?0:380,bottom:0}) };

/* ============ renderer / scene ============ */
/* All plan coordinates are PDF points from แผนผังอาคาร (MapVRU-2016.pdf). ทิศจริง: −y (ถนนพหลโยธิน) = ตะวันออก, +x = ใต้, −x = เหนือ, +y = ตะวันตก */
const S=0.115, CX=337.5, CY=1110, FH=0.46;
const X=px=>(px-CX)*S, Z=py=>(py-CY)*S;
const canvas=document.getElementById('scene');
const isMobile=matchMedia('(max-width:760px)').matches;
// มือถือ: ปิด antialias + เงา ลดหน่วยความจำ GPU (สาเหตุหลักที่เบราว์เซอร์มือถือทิ้ง WebGL แล้วหน้าค้าง)
const renderer=new THREE.WebGLRenderer({canvas,antialias:!isMobile,alpha:true,powerPreference:isMobile?'default':'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,isMobile?1.5:2)); // มือถือ 1.5 ให้ได้ ≥30fps
canvas.addEventListener('webglcontextlost',e=>{ e.preventDefault(); active=false; window.dispatchEvent(new Event('vru:3dlost')); });
renderer.shadowMap.enabled=!isMobile; renderer.shadowMap.autoUpdate=false; renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.08;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();
const FOG=0xdfe6e5; scene.fog=new THREE.Fog(FOG,70,290);
const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.5,900);
const controls=new OrbitControls(camera,canvas);
controls.enabled=false; controls.enableDamping=true; controls.dampingFactor=.08; controls.maxPolarAngle=1.38; controls.minDistance=8; controls.maxDistance=90;

// ท้องฟ้า: โดมไล่สีจากสีหมอกที่เส้นขอบฟ้าขึ้นเป็นฟ้า (ใช้สีเดียวกับหมอก จึงไม่เห็นรอยต่อระหว่างพื้นกับฟ้า)
const sky=(()=>{ const g=new THREE.SphereGeometry(840,24,96); g.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3),3)); const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false,depthWrite:false,toneMapped:false})); m.renderOrder=-1; m.frustumCulled=false; scene.add(m); return m; })();
function skyColors(lo,hi){ const p=sky.geometry.attributes.position, c=sky.geometry.attributes.color, t=new THREE.Color(); for(let i=0;i<p.count;i++){ t.copy(lo).lerp(hi,Math.min(1,Math.max(0,p.getY(i)/840/.2))); c.setXYZ(i,t.r,t.g,t.b); } c.needsUpdate=true; }
const hemi=new THREE.HemisphereLight(0xeaf3ff,0x9a9a80,1.05); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff1dc,2.5); sun.castShadow=true;
sun.shadow.mapSize.set(isMobile?1536:2048,isMobile?1536:2048);
Object.assign(sun.shadow.camera,{left:-62,right:62,top:62,bottom:-62,near:1,far:300});
sun.shadow.bias=-0.0005; sun.shadow.normalBias=.03; sun.shadow.radius=2.5;
scene.add(sun,sun.target);
const SUN_OFF=new THREE.Vector3(55,95,-32); // แดดสาย ๆ จากตะวันออกเฉียงใต้ (+x = ใต้, −z = ตะวันออก)

setAnisotropy(Math.min(8,renderer.capabilities.getMaxAnisotropy()));
const M=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.9,metalness:0,...o});
const mat={grass:M(0x8bab63),grass2:M(0x6f9a50),lawn:M(0x9fb771),field:M(0x9db36f),forest:M(0x5f8f5e),road:M(0x7d8084,{roughness:.95}),asph:M(0x4a4e53,{roughness:.85}),
  line:M(0xf2f2ee),curb:M(0xd2cec4),water:M(0x5b93a0,{roughness:.16,metalness:.2,normalMap:waterNormal(),normalScale:new THREE.Vector2(.35,.35)}),pool:M(0x35b6dc,{roughness:.1,emissive:0x0b5a78,emissiveIntensity:.35}),sand:M(0xd9bd8c),park:M(0x9a9d9f),
  court:M(0xa8573f),courtIn:M(0x3f8a62),track:M(0xb5583a),fieldG:M(0x56913f),
  white:M(0xf5f3ee),roofDark:M(0x50575f,{roughness:.75,flatShading:true}),teal:M(0x6fb0a3,{roughness:.6,flatShading:true}),
  wood:M(0x7b4a2b),woodDark:M(0x5a321c,{flatShading:true}),terracotta:M(0xb2603d,{flatShading:true}),gold:M(0xd8b257,{roughness:.35,metalness:.4}),
  trunk:M(0x6b5340),hedge:M(0x4f8a3c,{flatShading:true})};

{ const t=grassTexture(); for(const [m,k] of [[mat.grass,26],[mat.field,70]]){ m.map=t.clone(); m.map.repeat.set(k,k*(m===mat.grass?3:1)); m.map.needsUpdate=true; } mat.water.normalMap.repeat.set(.16,.16); }
/* ---- ground ---- */
{ const g=new THREE.Mesh(new THREE.PlaneGeometry(1600,1600),mat.field); g.rotation.x=-Math.PI/2; g.position.y=-0.02; g.receiveShadow=true; scene.add(g);
  const c=new THREE.Mesh(new THREE.PlaneGeometry((622-38)*S,(2105-215)*S),mat.grass); c.rotation.x=-Math.PI/2; c.position.set(X(330),0,Z(1160)); c.receiveShadow=true; scene.add(c); }
function slab(x,y,w,h,m,top=0.02,th=0.04,rot=0){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w*S,th,h*S),m); mesh.position.set(X(x+w/2),top-th/2,Z(y+h/2)); mesh.rotation.y=rot; mesh.receiveShadow=true; scene.add(mesh); return mesh; }
function poly(pts,width,m,top=0.03,th=0.05){
  for(let i=0;i<pts.length-1;i++){ const [x1,y1]=pts[i],[x2,y2]=pts[i+1]; const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy); if(len<.3) continue;
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(len*S,th,width*S),m); mesh.position.set(X((x1+x2)/2),top-th/2,Z((y1+y2)/2)); mesh.rotation.y=-Math.atan2(dy,dx); mesh.receiveShadow=true; scene.add(mesh);
    const j=new THREE.Mesh(new THREE.CylinderGeometry(width*S/2,width*S/2,th,14),m); j.position.set(X(x2),top-th/2,Z(y2)); j.receiveShadow=true; scene.add(j); } }
function area(pts,m,y){ // flat polygon from plan points
  const sh=new THREE.Shape(pts.map(([x,yy])=>new THREE.Vector2(X(x),-Z(yy))));
  const g=new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI/2); const mesh=new THREE.Mesh(g,m); mesh.position.y=y; mesh.receiveShadow=true; scene.add(mesh); return mesh; }

/* ---- Phahonyothin road (two carriageways, extends to the horizon) ---- */
slab(-5000,137,10655,35,mat.asph,0.03,0.06); slab(-5000,180,10655,35,mat.asph,0.03,0.06); slab(-5000,172,10655,8,mat.curb,0.05,0.1);
for(let x=-3000;x<3600;x+=40){ slab(x,154,22,1.5,mat.line,0.036,0.06); slab(x,197,22,1.5,mat.line,0.036,0.06); }
/* ---- surfaces from the plan ---- */
MAP.field.forEach(p=>area(p,mat.lawn,0.006));
MAP.forest.forEach(p=>area(p,mat.forest,0.008));
MAP.garden.forEach(p=>area(p,mat.grass2,0.01));
MAP.water.forEach(p=>area(p,mat.water,0.03));
MAP.parking.forEach(p=>{ area(p,mat.park,0.022); const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]); const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const along=(x1-x0)>(y1-y0); if(along) for(let x=x0+5;x<x1-3;x+=8) slab(x,y0+3,0.8,y1-y0-6,mat.line,0.028,0.04); else for(let y=y0+5;y<y1-3;y+=8) slab(x0+3,y,x1-x0-6,0.8,mat.line,0.028,0.04); });
{ // ถนน: ขอบทาง + ผิวถนน + ทางเดินแคบ + เส้นกลาง อย่างละ 1 mesh
  const R=MAP.roads.map(([w,p,guess])=>({w,guess,p:p.map(([x,y])=>[X(x),Z(y)])})), put=(ls,y,m,dash)=>{ const o=new THREE.Mesh(ribbons(ls,y,dash),m); o.receiveShadow=true; scene.add(o); };
  put(R.map(r=>[(r.w+2.4)*S,r.p]),.022,M(0xd3d0c6)); put(R.filter(r=>r.w>=6).map(r=>[r.w*S,r.p]),.034,M(0x6d7277)); put(R.filter(r=>r.w<6).map(r=>[r.w*S,r.p]),.03,M(0xc9b48f));
  put(R.filter(r=>r.w>=9&&!r.guess).map(r=>[.07,r.p]),.042,mat.line,[.7,.7]); }
MAP.courts.forEach(r=>{ const sand=r[1]>1850, futsal=r[2]>=50; slab(...r,sand?mat.sand:futsal?M(0x77707a):mat.court,0.045,0.06); if(sand||futsal) return; slab(r[0]+2,r[1]+2,r[2]-4,r[3]-4,mat.courtIn,0.05,0.06); slab(r[0]+r[2]/2-.3,r[1]+2,.6,r[3]-4,mat.line,0.054,0.06); });
slab(...MAP.plaza.path,mat.curb,0.04,0.06);
{ // stadium (track ring + field) and อัฒจันทร์ฝั่งตะวันตก
  const st=MAP.stadium; const sh=(L,W)=>{const s=new THREE.Shape(),r=W/2,h=L/2-r; s.absarc(h,0,r,-Math.PI/2,Math.PI/2,false); s.absarc(-h,0,r,Math.PI/2,Math.PI*1.5,false); return s;};
  const mk=(L,W,m,y)=>{const g=new THREE.ExtrudeGeometry(sh(L,W),{depth:.06,bevelEnabled:false,curveSegments:28}); g.rotateX(-Math.PI/2); const o=new THREE.Mesh(g,m); o.position.set(X(st.cx),y,Z(st.cy)); o.receiveShadow=true; scene.add(o);};
  mk(st.L*S,st.W*S,mat.track,0.0); mk((st.L-44)*S,(st.W-44)*S,mat.fieldG,0.012);
  for(let i=1;i<6;i++){ const g=new THREE.EdgesGeometry(new THREE.ShapeGeometry(sh((st.L-i*7.5)*S,(st.W-i*7.5)*S),24)); g.rotateX(-Math.PI/2); const l=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xf3e6dc,transparent:true,opacity:.5})); l.position.set(X(st.cx),.075,Z(st.cy)); scene.add(l); }
  if(st.stand){ const [gx,gy,gw,gh]=st.stand; const H=1.4;
  const s1=new THREE.Mesh(new THREE.BoxGeometry(gw*S,H,gh*S),mat.white); s1.position.set(X(gx+gw/2),H/2,Z(gy+gh/2)); s1.castShadow=s1.receiveShadow=true; scene.add(s1);
  const s2=new THREE.Mesh(new THREE.BoxGeometry(gw*S+.4,.16,gh*S+1),M(0x2f6b3a)); s2.position.set(X(gx+gw/2),H+.6,Z(gy+gh/2)-.4); s2.castShadow=true; scene.add(s2); } }

/* ============ facade: ลายผนังอยู่ใน builder.ts · ที่นี่เหลือกระจกทองของอาคาร 80 ปี ============ */
const AMBER=(()=>{ const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,128); gr.addColorStop(0,'#f0cf7a'); gr.addColorStop(1,'#b8862e'); g.fillStyle=gr; g.fillRect(0,0,128,128);
  g.fillStyle='rgba(255,255,255,.55)'; for(let x=0;x<128;x+=32) g.fillRect(x,0,3,128); g.fillRect(0,62,128,3);
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.colorSpace=THREE.SRGBColorSpace; return t; })();
function hipRoof(w,d,h){
  const swap=d>w; if(swap)[w,d]=[d,w]; const a=w/2,b=d/2,r=Math.max(a-b,0);
  const P=(x,y,z)=>swap?[z,y,x]:[x,y,z];
  const c0=P(-a,0,-b),c1=P(a,0,-b),c2=P(a,0,b),c3=P(-a,0,b),t1=P(-r,h,0),t2=P(r,h,0);
  let tris=[[c0,t2,c1],[c0,t1,t2],[c3,c2,t2],[c3,t2,t1],[c1,t2,c2],[c3,t1,c0]];
  if(swap) tris=tris.map(t=>[t[0],t[2],t[1]]);
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(tris.flat(2),3)); g.computeVertexNormals(); return g;
}
function barrel(w,d,h){ const along=w>=d, len=along?w:d, r=(along?d:w)/2;
  const g=new THREE.CylinderGeometry(r,r,len,22,1,false,0,Math.PI); g.rotateZ(Math.PI/2); g.scale(1,h/r,1); if(!along) g.rotateY(Math.PI/2); return g; }
/* arcade screen: a wall plate with tall round-headed openings → reads as "tree" columns branching into arches */
function arcade(len,h,n,thick=.22,col=.2,band=.1){
  const s=new THREE.Shape(); s.moveTo(-len/2,0); s.lineTo(len/2,0); s.lineTo(len/2,h); s.lineTo(-len/2,h); s.lineTo(-len/2,0);
  const pitch=len/n, ow=pitch-col, r=ow/2, top=h-band;
  for(let i=0;i<n;i++){ const cx=-len/2+pitch*(i+.5); const hp=new THREE.Path();
    hp.moveTo(cx-r,.03); hp.lineTo(cx+r,.03); hp.lineTo(cx+r,top-r); hp.absarc(cx,top-r,r,0,Math.PI,false); hp.lineTo(cx-r,.03); s.holes.push(hp); }
  const g=new THREE.ExtrudeGeometry(s,{depth:thick,bevelEnabled:false,curveSegments:10}); g.translate(0,0,-thick/2); return g;
}

/* ============ buildings ============ */
const pickables=[]; const byId=new Map(); const bases=[]; setFaceSize(isMobile?128:256);
/** ด้านของอาคารที่ใกล้ถนนที่สุด (0=+z 1=+x 2=−z 3=−x) ใช้เป็นหน้าอาคารโดยประมาณ */
const SEGS=MAP.roads.flatMap(([w,p])=>p.slice(1).map((q,i)=>[X(p[i][0]),Z(p[i][1]),X(q[0]),Z(q[1])]));
function frontOf(cx,cz,ry,W,D,sides=[0,1,2,3]){ let best=sides[0],bd=1e9;
  for(const s of sides){ const a=ry+s*Math.PI/2, h=(s%2?W:D)/2, px=cx+Math.sin(a)*h, pz=cz+Math.cos(a)*h;
    for(const [ax,az,bx,bz] of SEGS){ const dx=bx-ax,dz=bz-az, t=Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz||1))), d=Math.hypot(ax+dx*t-px,az+dz*t-pz); if(d<bd-.05){ bd=d; best=s; } } }
  return best; }
/** สัดส่วนหน้าต่างที่เปิดไฟตอนกลางคืน (ภาพประกอบ ไม่ใช่ข้อมูลว่าอาคารเปิดอยู่จริง) */
const LIT={dorm:.62,shop:.85,service:.4,edu:.34,hall:.5,sport:.4,landmark:.5,school:.28,unknown:.3};
/** วัสดุที่เรืองแสงเองตอนกลางคืน (ไฟส่องอาคาร) */
const glowAt=(m,c,i)=>{ m.userData.ng={c:new THREE.Color(c),i}; return m; };
function makeBuilding(b){
  const grp=new THREE.Group(); const mats=[];
  const own=m=>{const c=m.clone(); mats.push(c); return c;};
  const add=(mesh,cast=true)=>{mesh.castShadow=cast;mesh.receiveShadow=true;mesh.userData.b=b;grp.add(mesh);pickables.push(mesh);return mesh;};
  const hulls=[]; const flat=own(M(0xd6d6d2)), white=own(mat.white), L=b.look;
  const wall=own(new THREE.MeshStandardMaterial({map:facadeTexture(L),roughness:.78})); litWall(wall,facadeTexture(L,false,true),b.id,LIT[b.cat]||.35);
  let maxH=0,minx=1e9,maxx=-1e9,minz=1e9,maxz=-1e9;
  const ext=(cx,cz,hw,hd)=>{minx=Math.min(minx,cx-hw);maxx=Math.max(maxx,cx+hw);minz=Math.min(minz,cz-hd);maxz=Math.max(maxz,cz+hd);};

  if(b.kind==='monument'){
    const [x,y,w,h]=b.rects[0]; const cx=X(x+w/2),cz=Z(y+h/2);
    add(new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.45,.5,32),white)).position.set(cx,.25,cz);
    add(new THREE.Mesh(new THREE.CylinderGeometry(.9,1,.35,32),white)).position.set(cx,.68,cz);
    add(new THREE.Mesh(new THREE.BoxGeometry(.6,1.0,.6),white)).position.set(cx,1.35,cz);
    glowAt(white,0xffe2b0,.22); const st=add(new THREE.Mesh(new THREE.CapsuleGeometry(.24,.55,6,12),glowAt(own(mat.gold),0xffb84a,.55))); st.position.set(cx,2.25,cz);
    // pier จากถนนหน้ามหาวิทยาลัย
    const [ax,ay,bx,by]=MAP.pier; const pier=new THREE.Mesh(new THREE.BoxGeometry(.75,.12,(by-ay)*S),white); pier.position.set(X(ax),.28,Z((ay+by)/2)); pier.receiveShadow=true; pier.castShadow=true; grp.add(pier);
    maxH=2.7; ext(cx,cz,1.5,1.5);
  } else if(b.kind==='hall80'){ /* อาคาร 80 ปี: white tree-column arcade, gold glass, floating over the pond (per the architectural render) */
    const [x,y,w,h]=b.rects[0]; const cx=X(x+w/2), cz=Z(y+h/2), W=w*S, D=h*S;
    const g=new THREE.Group(); g.position.set(cx,0,cz); grp.add(g);
    const put=(mesh,px,py,pz,cast=true)=>{mesh.position.set(px,py,pz);mesh.castShadow=cast;mesh.receiveShadow=true;mesh.userData.b=b;g.add(mesh);pickables.push(mesh);return mesh;};
    const dark=own(M(0x262b31,{roughness:.6})), amber=own(new THREE.MeshStandardMaterial({map:AMBER,roughness:.28,metalness:.35,emissive:0x5a3c08,emissiveIntensity:.35}));
    glowAt(amber,0xffa938,.85); glowAt(white,0xffd9a0,.16); const glassD=glowAt(own(M(0x34414c,{roughness:.2,metalness:.4})),0xffc777,.3), hedge=own(mat.hedge), gold=own(mat.gold);
    const L0=1.25, FL=1.55, TOP=3.75;           // under-croft height, main floor level, underside of roof
    // under-croft over the water + pilotis
    put(new THREE.Mesh(new THREE.BoxGeometry(W-2.2,L0,D-2.2),dark),0,L0/2,0);
    for(let i=0;i<=10;i++) for(const sz of [-1,1]) put(new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,L0,10),white),-W/2+.8+i*(W-1.6)/10,L0/2,sz*(D/2-.8));
    // main floor slab + planters along the edge (the green line on the render)
    put(new THREE.Mesh(new THREE.BoxGeometry(W,.3,D),white),0,L0+.15,0);
    for(const sz of [-1,1]) put(new THREE.Mesh(new THREE.BoxGeometry(W-.4,.22,.28),hedge),0,FL+.11,sz*(D/2-.2));
    // glass hall: gold centre, darker wings
    const Wc=W*.56; const gx=new THREE.BoxGeometry(Wc,TOP-FL,D-2.4); boxUV(gx,Wc,D-2.4,1,2.2);
    put(new THREE.Mesh(gx,[amber,amber,flat,flat,amber,amber]),0,FL+(TOP-FL)/2,0);
    const Ww=(W-Wc)/2-.9; for(const sx of [-1,1]) put(new THREE.Mesh(new THREE.BoxGeometry(Ww,TOP-FL-.35,D-3),glassD),sx*(Wc/2+Ww/2),FL+(TOP-FL-.35)/2,0);
    // arcades on all four sides
    const nLong=11, nShort=5;
    for(const sz of [-1,1]) put(new THREE.Mesh(arcade(W-.2,TOP-FL,nLong),white),0,FL,sz*(D/2-.32));
    for(const sx of [-1,1]){ const a=new THREE.Mesh(arcade(D-.8,TOP-FL,nShort),white); a.rotation.y=Math.PI/2; put(a,sx*(W/2-.12),FL,0); }
    // roof: thin wide slab with cantilevered wings + raised central slab
    put(new THREE.Mesh(new THREE.BoxGeometry(W+3.4,.22,D+1.3),white),0,TOP+.11,0);
    put(new THREE.Mesh(new THREE.BoxGeometry(Wc+.9,.3,D+1.6),white),0,TOP+.42,0);
    // raking struts holding the wing cantilevers
    for(const sx of [-1,1]) for(const sz of [-1,1]){ const len=Math.hypot(1.7,TOP-FL), s=new THREE.Mesh(new THREE.BoxGeometry(.16,len,.16),white);
      s.rotation.z=sx*Math.atan2(1.7,TOP-FL)*-1; put(s,sx*(W/2+.85),FL+(TOP-FL)/2,sz*(D/2-.32)); }
    // emblem + entrance panel on the front face (ถนนพหลโยธิน, ตะวันออก)
    const em=put(new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.08,28),gold),0,TOP-.62,-(D/2-.1)); em.rotation.x=Math.PI/2;
    put(new THREE.Mesh(new THREE.BoxGeometry(.7,1.3,.08),white),0,FL+.65,-(D/2-.2));
    maxH=TOP+.57; ext(cx,cz,W/2+1.7,D/2+.8);
  } else if(b.kind==='thai'){ // เรือนเจ้าฟ้า: เรือนไทย 3 จั่วบนเสา อยู่กลางน้ำ มีท่าน้ำด้านหน้า
    const [x,y,w,h]=b.rects[0]; const cx=X(x+w/2),cz=Z(y+h/2),W=w*S,D=h*S; const wood=glowAt(own(M(L.wall)),0xff9a45,.2), roof=own(new THREE.MeshStandardMaterial({map:ribTexture(L.accent),roughness:.7,side:THREE.DoubleSide})), gold=glowAt(own(mat.gold),0xffb84a,.5);
    for(let i=0;i<5;i++) for(const sz of [-1,0,1]) add(new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.9,6),wood)).position.set(cx-W/2+.25+i*(W-.5)/4,.4,cz+sz*(D/2-.25));
    add(new THREE.Mesh(new THREE.BoxGeometry(W+.3,.14,D+.3),wood)).position.set(cx,.86,cz);
    [[-W*.33,.12,W*.3,D*.72,1.5],[0,-.1,W*.34,D*.82,1.95],[W*.33,.12,W*.3,D*.72,1.5]].forEach(([dx,dz,ww,dd,rh])=>{
      add(new THREE.Mesh(new THREE.BoxGeometry(ww*.86,.85,dd*.8),wood)).position.set(cx+dx,1.35,cz+dz);
      const g=gableRoof(ww+.12,dd+.2,rh); add(new THREE.Mesh(g,roof)).position.set(cx+dx,1.76,cz+dz);
      for(const s of [-1,1]) add(new THREE.Mesh(new THREE.ConeGeometry(.05,.45,5),gold)).position.set(cx+dx,1.86+rh,cz+dz+s*(dd/2+.08)); });
    add(new THREE.Mesh(new THREE.BoxGeometry(.55,.1,2.2),wood)).position.set(cx,.5,cz-D/2-1.1); add(new THREE.Mesh(new THREE.BoxGeometry(1.4,.1,1),wood)).position.set(cx,.5,cz-D/2-2.6);
    maxH=4.2; ext(cx,cz,W/2,D/2);
  } else if(b.kind==='pool'){ // สระว่ายน้ำ: หลังคาเมทัลชีทล้อมสระเปิดโล่ง
    const [x,y,w,h]=b.rects[0], cx=X(x+w/2),cz=Z(y+h/2),W=w*S,D=h*S, H=.95; const roof=own(new THREE.MeshStandardMaterial({map:ribTexture(b.rects[0][6]),roughness:.55})), steel=own(M(L.accent));
    const px=X(203),px1=X(224),pz=Z(390),pz1=Z(427); slab(x,y,w,h,mat.park,.05,.06);
    const pool=add(new THREE.Mesh(new THREE.BoxGeometry(px1-px,.08,pz1-pz),mat.pool),false); pool.position.set((px+px1)/2,.08,(pz+pz1)/2);
    const x0=cx-W/2,x1=cx+W/2,z0=cz-D/2,z1=cz+D/2;
    for(const [a,c,d,e] of [[x0,z0,x1,pz-.1],[x0,pz1+.1,x1,z1],[x0,pz-.1,px-.1,pz1+.1],[px1+.1,pz-.1,x1,pz1+.1]]) add(new THREE.Mesh(new THREE.BoxGeometry(d-a,.14,e-c),roof)).position.set((a+d)/2,H,(c+e)/2);
    for(let i=0;i<=5;i++) for(const zz of [z0+.1,z1-.1]) add(new THREE.Mesh(new THREE.BoxGeometry(.1,H,.1),steel)).position.set(x0+.1+i*(W-.2)/5,H/2,zz);
    add(new THREE.Mesh(new THREE.BoxGeometry(.1,.55,D-.3),steel)).position.set(x1-.1,.32,cz); add(new THREE.Mesh(barrel(1.2,2.4,.45),own(M(0x9fd0dc,{transparent:true,opacity:.75,roughness:.2})))).position.set(x1+.25,H+.02,cz);
    maxH=H+.5; ext(cx,cz,W/2,D/2);
  } else if(b.kind==='octagon'){ // Valaya Hub: ผนังกระจกแปดเหลี่ยม หลังคาเหลี่ยมสีเข้ม
    const [x,y,w,h]=b.rects[0], cx=X(x+w/2),cz=Z(y+h/2),R=w*S/2; const gl=glowAt(own(M(L.glass,{roughness:.2,metalness:.35})),0xffc777,.55), fr=own(M(L.accent)), rf=own(M('#8a6552',{flatShading:true}));
    const body=add(new THREE.Mesh(new THREE.CylinderGeometry(R*.86,R*.86,.85,8),gl)); body.position.set(cx,.43,cz); body.rotation.y=Math.PI/8;
    for(let i=0;i<8;i++){ const a=i*Math.PI/4+Math.PI/8; add(new THREE.Mesh(new THREE.BoxGeometry(.1,.9,.1),fr)).position.set(cx+Math.sin(a)*R*.87,.45,cz+Math.cos(a)*R*.87); }
    const eave=add(new THREE.Mesh(new THREE.CylinderGeometry(R*1.08,R*1.02,.18,8),fr)); eave.position.set(cx,.95,cz); eave.rotation.y=Math.PI/8;
    const cone=add(new THREE.Mesh(new THREE.ConeGeometry(R*1.02,.55,8),rf)); cone.position.set(cx,1.31,cz); cone.rotation.y=Math.PI/8;
    maxH=1.6; ext(cx,cz,R,R);
  } else if(b.kind==='stand'){ // อัฒจันทร์: ขั้นที่นั่ง + หลังคายื่น หันไปทางสนาม (ตะวันออก)
    const [x,y,w,h]=b.rects[0], cx=X(x+w/2),cz=Z(y+h/2),W=w*S,D=h*S; const seat=own(M(0x4f7f9d)), roof=own(M(0x2f6b45,{roughness:.6}));
    for(let i=0;i<5;i++) add(new THREE.Mesh(new THREE.BoxGeometry(W,.24*(i+1),D/5+.01),i%2?seat:white)).position.set(cx,.12*(i+1),cz-D/2+D*(i+.5)/5);
    for(let i=0;i<=5;i++) add(new THREE.Mesh(new THREE.BoxGeometry(.12,2.3,.12),white)).position.set(cx-W/2+.1+i*(W-.2)/5,1.15,cz+D/2-.1);
    const rf=add(new THREE.Mesh(new THREE.BoxGeometry(W+.5,.12,D+.9),roof)); rf.position.set(cx,2.35,cz-.35); rf.rotation.x=.12;
    maxH=2.6; ext(cx,cz,W/2,D/2);
  } else {
    const roofMats=new Map(); // สีหลังคาเดียวกันใช้วัสดุเดียวกัน
    const roofMat=(c,rib)=>{ const k=c+rib; if(!roofMats.has(k)) roofMats.set(k,own(rib?new THREE.MeshStandardMaterial({map:ribTexture(c),roughness:.6}):M(c,{roughness:.85}))); return roofMats.get(k); };
    const groundTex=facadeTexture(L,true); let groundM=null;
    const kit=new Kit(), solid=!['greenhouse','houses','shrine'].includes(b.kind);
    let corrM=null, topM=null, mainI=0; b.rects.forEach((r,i)=>{ const a=b.rects[mainI]; if(r[2]*r[3]*(r[4]||b.floors)>1.6*a[2]*a[3]*(a[4]||b.floors)) mainI=i; }); // ก้อนหลัก = ก้อนแรก เว้นแต่มีก้อนที่ใหญ่กว่าชัดเจน
    b.rects.forEach((rc,ri)=>{
      const [x,y,w,h,fo,rot,rc6,rt]=rc; const fl=fo||b.floors; const W=w*S,D=h*S; const H=Math.max(fl*FH,.5);
      const cx=X(x+w/2),cz=Z(y+h/2); const ry=rot?-rot*Math.PI/180:0;
      const sub=new THREE.Group(); sub.position.set(cx,0,cz); sub.rotation.y=ry; grp.add(sub);
      const put=(mesh,px,py,pz)=>{mesh.position.set(px,py,pz);mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.b=b;sub.add(mesh);pickables.push(mesh);return mesh;};
      const hw=(rot?Math.max(W,D):W)/2, hd=(rot?Math.max(W,D):D)/2;
      if(b.kind==='greenhouse'){ // โรงเรือนพลาสติกโค้ง
        put(new THREE.Mesh(new THREE.BoxGeometry(W,.35,D),own(M(0xe9eef0,{roughness:.3,transparent:true,opacity:.85}))),0,.18,0);
        put(new THREE.Mesh(barrel(W,D,.4),own(M(0xdfe9ec,{roughness:.2,transparent:true,opacity:.8}))),0,.35,0);
        const along=W>=D, n=Math.max(3,Math.round(Math.max(W,D)/.8)); kit.frame(cx,cz,ry,W,D); for(let i=0;i<=n;i++){ const u=(i/n-.5)*(along?W:D); for(const q of [-1,1]) kit.box(along?u:q*W/2,0,along?q*D/2:u,.04,.38,.04,'#b9c3c6'); }
        maxH=Math.max(maxH,.8); ext(cx,cz,hw,hd); return; }
      if(b.kind==='houses'){ // บ้านพัก: หลังคากระเบื้องเทา บางหลังสีน้ำเงิน (ตามภาพถ่าย)
        const g=new THREE.BoxGeometry(W,.75,D); boxUV(g,W,D,1); put(new THREE.Mesh(g,[wall,wall,flat,flat,wall,wall]),0,.38,0);
        const c=ri%11===3?'#4a7ac0':ri%3?'#7a746f':'#8b837c'; put(new THREE.Mesh(hipRoof(W+.3,D+.3,.5),roofMat(c,false)),0,.75,0);
        const s=frontOf(cx,cz,ry,W,D); kit.frame(cx,cz,ry,W,D).box(0,0,0,W+.2,.05,D+.2,'#c4c1b7').box(0,.7,0,W+.32,.05,D+.32,'#e9e6dc'); kit.on(s).box(0,.05,0,.3,.5,.03,'#6b4a35'); kit.slope(0,.62,0,.9,.04,.45,.08,c); for(const u of [-.38,.38]) kit.box(u,0,.38,.05,.56,.05,'#e9e6dc');
        maxH=1.3; ext(cx,cz,hw,hd); return; }
      if(b.kind==='shrine'){ const g=new THREE.BoxGeometry(W*.7,.9,D*.7); put(new THREE.Mesh(g,white),0,.45,0); put(new THREE.Mesh(gableRoof(W,D,1),own(M(0xb5382c,{flatShading:true}))),0,.9,0); put(new THREE.Mesh(new THREE.ConeGeometry(.09,.7,6),own(mat.gold)),0,2.1,0);
        kit.frame(cx,cz,ry,W,D).box(0,0,0,W+.5,.09,D+.5,'#d9d4c8').box(0,.05,0,W+.15,.12,D+.15,'#efece4'); for(const i of [-1,1]) for(const q of [-1,1]) kit.box(i*W*.42,.1,q*D*.42,.09,.85,.09,'#f2efe8'); maxH=2.4; ext(cx,cz,hw,hd); return; }
      const F=L.facade, isMain=ri===mainI;
      // หน้าอาคาร = ด้านที่ใกล้ถนนที่สุด (อาคารระเบียงใช้เฉพาะด้านยาว)
      const front=frontOf(cx,cz,ry,W,D,F==='corridor'?(W>=D?[0,2]:[1,3]):Math.max(W,D)>2.2*Math.min(W,D)&&F!=='shop'?(W>=D?[0,2]:[1,3]):[0,1,2,3]);
      const pilotis=isOpenGround(F,fl), inset=!pilotis&&fl>=3&&(F==='strip'||F==='curve'), corr=F==='corridor'&&fl>=2&&Math.min(W,D)>.9;
      const y0=pilotis||inset||F==='arcade'?FH:0, upFl=y0?fl-1:fl;
      const ground=()=>{ if(!groundM){ groundM=own(new THREE.MeshStandardMaterial({map:groundTex,roughness:.7})); litWall(groundM,facadeTexture(L,true,true),b.id+.5,.75); } return groundM; };
      if(y0){ const i=pilotis?Math.min(1,Math.min(W,D)*.3):F==='arcade'?0:.12, gw=W-i,gd=D-i, gm=ground(); const g=new THREE.BoxGeometry(gw,FH,gd); boxUV(g,gw,gd,1); put(new THREE.Mesh(g,[gm,gm,flat,flat,gm,gm]),0,FH/2,0); }
      if(F!=='open'){
        const cW=corr&&front%2?W-RECESS:W, cD=corr&&!(front%2)?D-RECESS:D, ox=corr?(front===1?-1:front===3?1:0)*RECESS/2:0, oz=corr?(front===0?-1:front===2?1:0)*RECESS/2:0;
        const f=[wall,wall,flat,flat,wall,wall];
        if(corr){ if(!corrM){ const C={...L,facade:'corr'}; corrM=own(new THREE.MeshStandardMaterial({map:facadeTexture(C),roughness:.85})); litWall(corrM,facadeTexture(C,false,true),b.id+.25,LIT[b.cat]||.35); } f[[4,0,5,1][front]]=corrM; }
        const topA=F==='arcade'?1:0, bodyFl=upFl-topA, bh=H-y0-topA*FH;
        const gm=F==='arcade'?ground():null, g=new THREE.BoxGeometry(cW,bh,cD); boxUV(g,W,D,bodyFl); put(new THREE.Mesh(g,gm?[gm,gm,flat,flat,gm,gm]:f),ox,y0+bh/2,oz);
        if(topA){ const t=new THREE.BoxGeometry(W,FH,D); boxUV(t,W,D,1); put(new THREE.Mesh(t,f),0,H-FH/2,0); } // ช่องโค้งเฉพาะชั้นบนสุด
      }
      const type=rt||'hip', color=rc6||'#7d7a76'; let top=H+(type==='flat'?.2:0);
      dress(kit.frame(cx,cz,ry,W,D),{W,D,H,fl,FH,roof:type,roofC:color,main:isMain,front,look:L,code:b.code,light:isMobile,seed:b.id*13+ri});
      if(pilotis&&F==='dorm') for(const s of [0,1,2,3]){ kit.on(s); const n=Math.max(1,Math.round(kit.len(s)/1.9)); for(let i=0;i<n+(s%2?0:1);i++){ const u=-kit.len(s)/2+.07+i*(kit.len(s)-.14)/n; kit.box(s%2&&!i?0:u,0,-.14,.13,FH,.13,L.wall); } }
      if(type!=='flat'){
        const m=Math.min(W,D), rh=type==='barrel'?m*.24:Math.min(m*(type==='shed'?.09:type==='hip'?.34:.26),type==='shed'?.35:1.1), o=.28;
        const geo=type==='barrel'?barrel(W+o,D+o,rh):type==='hip'?hipRoof(W+o,D+o,rh):gableRoof(W+o,D+o,rh,false);
        put(new THREE.Mesh(geo,roofMat(color,type!=='hip')),0,H,0); top=H+rh;
        if(type==='gable'||type==='shed'){ // หน้าจั่วปูนสีผนัง + ครอบสันหลังคา + เชิงชาย
          const along=W>=D, l=(along?W:D), d2=(along?D:W)/2, gh=rh*d2/(d2+o/2)*.985; for(const s of along?[1,3]:[0,2]){ kit.on(s); kit.tri(kit.at(-d2,H-.01,.01),kit.at(d2,H-.01,.01),kit.at(0,H+gh,.01),L.wall); if(rh>.3){ kit.box(0,H+rh*.32,0,Math.min(.5,d2*.4),rh*.22,.03,'#5d666b'); } }
          const rl=l+o; kit.mid().box(0,H+rh-.02,0,along?rl:.14,.045,along?.14:rl,color); kit.on(along?0:1); for(const s of along?[0,2]:[1,3]){ kit.on(s); kit.box(0,H-.05,.11,l+o,.05,.035,L.wall); }
        }
      }
      if(b.code==='B48'&&isMain){ kit.on(W>=D?1:0); for(let i=0;i<8;i++) kit.box(.6-i*.14,i*FH/8,.02,.15,.05,.34,'#d5d8d8'); } // บันไดเหล็กข้างหอ
      hulls.push([new THREE.BoxGeometry(W,H,D),new THREE.Matrix4().makeRotationY(ry).setPosition(cx,H/2,cz)]); bases.push({x:cx,z:cz,w:W,d:D,ry});
      maxH=Math.max(maxH,top); ext(cx,cz,hw,hd);
    });
    if(kit.pos.length){ const det=own(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.82})), o=new THREE.Mesh(kit.geometry(),det); o.castShadow=o.receiveShadow=true; o.userData.b=b; o.userData.whole=true; grp.add(o); }
  }
  b.center=new THREE.Vector3((minx+maxx)/2,maxH/2,(minz+maxz)/2);
  b.size=Math.max(maxx-minx,maxz-minz,maxH*1.3);
  b.top=new THREE.Vector3(b.center.x,maxH+.5,b.center.z);
  if(b.kind==='houses'){ b.center.set(X(430),.6,Z(1990)); b.size=34; b.top.set(X(430),2.2,Z(1980)); }
  if(b.kind==='greenhouse'){ b.size=Math.max(b.size,14); }
  // เก็บกล่องไว้วาดเส้นกรอบตอนเลือก แล้วรวมชิ้นส่วนเป็น 1 mesh ต่อวัสดุ
  grp.updateMatrixWorld(true); b.boxes=hulls.slice(); const parts=[], whole=[]; grp.traverse(o=>{ if(!o.isMesh) return; if(o.userData.whole){ whole.push(o); return; } parts.push(o); if(!hulls.length&&o.geometry.type==='BoxGeometry'&&o.geometry.parameters.height>.4) b.boxes.push([o.geometry,o.matrixWorld.clone()]); });
  for(const o of parts){ const i=pickables.lastIndexOf(o); if(i>=0) pickables.splice(i,1); }
  grp.clear(); for(const o of whole){ o.matrixAutoUpdate=false; grp.add(o); pickables.push(o); } for(const o of mergeStatic(parts)){ o.userData.b=b; grp.add(o); pickables.push(o); }
  b.mats=mats; b.grp=grp; scene.add(grp); byId.set(b.id,b);
}
DATA.forEach(makeBuilding);
{ // เงานุ่มรอบฐานอาคาร
  const c=document.createElement('canvas'); c.width=c.height=64; const g=c.getContext('2d'), im=g.createImageData(64,64);
  for(let y=0;y<64;y++) for(let x=0;x<64;x++){ const q=Math.min(1,Math.hypot((x+.5)/32-1,(y+.5)/32-1)); im.data[(y*64+x)*4+3]=255*Math.pow(1-q,1.7)*(isMobile?.62:.42); } g.putImageData(im,0,0);
  const o=new THREE.Mesh(groundShade(bases,isMobile?1.1:.8),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})); o.position.y=.048; o.renderOrder=1; scene.add(o); }

/* ============ trees (instanced, trunk + crown) ============ */
{
  let seed=7; const rnd=(a,b)=>{seed=(seed*16807)%2147483647; return a+(seed/2147483647)*(b-a);};
  const pts=MAP.trees.map(t=>t.slice());
  // ต้นไม้นอกรั้ว (บรรยากาศ ไม่ใช่ข้อมูลสำรวจ): เว้นระยะอย่างน้อย 22 pt และไม่ปลูกบนถนนพหลโยธิน/คลองนอกรั้ว
  { const cell=22, grid=new Map(), key=(x,y)=>Math.floor(x/cell)+','+Math.floor(y/cell);
    const add=(x,y)=>{ for(let i=-1;i<2;i++) for(let j=-1;j<2;j++){ const q=grid.get(key(x+i*cell,y+j*cell)); if(q&&Math.hypot(q[0]-x,q[1]-y)<cell) return; } const t=[x,y,rnd(.9,1.6)]; grid.set(key(x,y),t); pts.push(t); };
    for(let i=0;i<420;i++) rnd(0,1)<.5?add(rnd(-900,20),rnd(230,2700)):add(rnd(645,1600),rnd(230,2700));
    for(let i=0;i<140;i++) add(rnd(-900,1600),rnd(2125,2800));
    for(let i=0;i<160;i++) add(rnd(-900,1600),rnd(-700,120)); }
  const crownG=crownGeometry(isMobile), trunkG=new THREE.CylinderGeometry(.08,.11,.7,5);
  const crown=new THREE.InstancedMesh(crownG,M(0xffffff,{vertexColors:true,roughness:1}),pts.length), trunk=new THREE.InstancedMesh(trunkG,mat.trunk,pts.length);
  const d=new THREE.Object3D(), col=new THREE.Color(), pal=[0x5c9a4e,0x6fae55,0x86bd5f,0x4f8c4c,0x9cc767,0x66a35a];
  pts.forEach(([x,y,s],i)=>{
    d.position.set(X(x),.35*s,Z(y)); d.scale.setScalar(s); d.rotation.set(0,rnd(0,6),0); d.updateMatrix(); trunk.setMatrixAt(i,d.matrix);
    d.position.y=.95*s; d.scale.set(s*.66,s*rnd(.74,.92),s*.66); /* เรือนยอดกว้างไม่เกินระยะห่างระหว่างต้น */ d.rotation.set(0,rnd(0,6),0); d.updateMatrix(); crown.setMatrixAt(i,d.matrix);
    crown.setColorAt(i,col.setHex(pal[i%pal.length]));
  });
  crown.castShadow=trunk.castShadow=true; scene.add(crown,trunk); TREES.push(crown,trunk);
}

/* ============ ของตกแต่งที่เห็นในภาพถ่ายทางอากาศ (ไม่ใช่อาคาร) ============ */
{
  const D=MAP.deco, put=(m,x,y,z)=>{ m.position.set(x,y,z); m.castShadow=m.receiveShadow=true; scene.add(m); return m; };
  for(const [x,y,w,h] of D.decks) put(new THREE.Mesh(new THREE.BoxGeometry(w*S,.12,h*S),mat.white),X(x+w/2),.26,Z(y+h/2)); // ท่าน้ำหน้าเรือนไทย
  const spray=new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.55,roughness:.3,depthWrite:false});
  for(const [x,y] of D.fountains){ put(new THREE.Mesh(new THREE.ConeGeometry(.42,1.3,10,1,true),spray),X(x),.7,Z(y)); put(new THREE.Mesh(new THREE.CylinderGeometry(.75,.75,.05,18),spray),X(x),.06,Z(y)); }
  for(const [x,y,a,b] of D.island){ const i=put(new THREE.Mesh(new THREE.CylinderGeometry(1,1.05,.2,26),mat.grass2),X(x),.08,Z(y)); i.scale.set(a*S,1,b*S); put(new THREE.Mesh(new THREE.BoxGeometry(3,.5,.35),mat.white),X(x),.42,Z(y-4)); }
  { const [x,y]=D.waterTower, blue=M(0x3f56b8,{roughness:.5}); put(new THREE.Mesh(new THREE.CylinderGeometry(.95,.7,.8,20),blue),X(x),4.1,Z(y)); put(new THREE.Mesh(new THREE.ConeGeometry(.98,.3,20),blue),X(x),4.65,Z(y));
    for(let i=0;i<6;i++){ const a=i*Math.PI/3; put(new THREE.Mesh(new THREE.CylinderGeometry(.06,.07,3.8,6),i%2?M(0xd9973b):M(0x6f86b5)),X(x)+Math.cos(a)*.6,1.9,Z(y)+Math.sin(a)*.6); } } // หอถังน้ำคณะมนุษย์ฯ
  for(const [x,y,r0] of D.pavilions){ const rr=r0*S; put(new THREE.Mesh(new THREE.ConeGeometry(rr*1.1,.9,8),M(0xa24a3f,{flatShading:true})),X(x),1.45,Z(y)); for(let i=0;i<8;i++){ const a=i*Math.PI/4; put(new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,1,5),mat.white),X(x)+Math.cos(a)*rr*.85,.5,Z(y)+Math.sin(a)*rr*.85); } }
  for(const [x,y,w,h,c] of D.sheds){ put(new THREE.Mesh(new THREE.BoxGeometry(w*S*.92,.6,h*S*.92),mat.curb),X(x+w/2),.3,Z(y+h/2)); put(new THREE.Mesh(gableRoof(w*S,h*S,.3),new THREE.MeshStandardMaterial({map:ribTexture(c),roughness:.6})),X(x+w/2),.6,Z(y+h/2)); }
  // รถในลานจอด: instanced 2 ชิ้น (ตัวรถ + หลังคา)
  let seed=23; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647; const cars=[];
  MAP.parking.forEach(p=>{ const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]); const x0=Math.min(...xs)+6,x1=Math.max(...xs)-6,y0=Math.min(...ys)+6,y1=Math.max(...ys)-6; const row=Math.max(11,(y1-y0)/Math.max(1,Math.round((y1-y0)/14)));
    for(let y=y0;y<=y1;y+=row) for(let x=x0;x<=x1;x+=5) if(rnd()<(isMobile?.28:.55)) cars.push([x,y,rnd()]); });
  const body=new THREE.InstancedMesh(new THREE.BoxGeometry(.27,.13,.62),M(0xffffff,{roughness:.35,metalness:.25}),cars.length), cab=new THREE.InstancedMesh(new THREE.BoxGeometry(.23,.11,.34),M(0x2b333b,{roughness:.25,metalness:.3}),cars.length);
  const d=new THREE.Object3D(), col=new THREE.Color(), pal=[0xf3f3f3,0xe9e9ea,0x3b3f45,0x9aa3ab,0xb8322c,0x2f5f9e,0xf3f3f3];
  cars.forEach(([x,y,k],i)=>{ d.position.set(X(x),.13,Z(y)); d.rotation.y=(k-.5)*.12; d.updateMatrix(); body.setMatrixAt(i,d.matrix); body.setColorAt(i,col.setHex(pal[Math.floor(k*pal.length)])); d.position.y=.24; d.updateMatrix(); cab.setMatrixAt(i,d.matrix); });
  body.castShadow=true; scene.add(body,cab);
}

{ // รวมพื้น ถนน ลานจอด และของตกแต่งที่นิ่ง: เหลือ 1 mesh ต่อวัสดุ
  const parts=scene.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&o!==sky); parts.forEach(o=>scene.remove(o)); mergeStatic(parts).forEach(o=>scene.add(o)); parts.forEach(o=>o.geometry.dispose()); }

/* ============ กลางคืน: ดาว ดวงจันทร์ เสาไฟริมถนน (ทั้งหมด 6 draw call แสดงเฉพาะตอนกลางคืน) ============ */
const nightGrp=new THREE.Group(), skyNight=new THREE.Group(); nightGrp.visible=skyNight.visible=false; scene.add(nightGrp,skyNight);
const nightMats=[]; // [วัสดุ, ความทึบตอนมืดสนิท]
{
  let seed=91; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647; const nm=(m,o)=>{ nightMats.push([m,o]); return m; };
  const st=[],sc=[]; for(let i=0;i<(isMobile?380:800);i++){ const a=rnd()*Math.PI*2, y=.04+Math.pow(rnd(),1.4)*.94, q=Math.sqrt(1-y*y), k=.35+rnd()*.65; st.push(Math.cos(a)*q*800,y*800,Math.sin(a)*q*800); sc.push(k,k,k*1.05); }
  const sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.Float32BufferAttribute(st,3)); sg.setAttribute('color',new THREE.Float32BufferAttribute(sc,3));
  const stars=new THREE.Points(sg,nm(new THREE.PointsMaterial({size:isMobile?2.4:1.8,sizeAttenuation:false,vertexColors:true,transparent:true,fog:false,depthWrite:false,toneMapped:false}),.95)); stars.frustumCulled=false; skyNight.add(stars);
  const glow=glowTexture(), add={transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false};
  const halo=new THREE.Sprite(nm(new THREE.SpriteMaterial({map:glow,color:0x9fb6e6,fog:false,...add}),.5)); halo.scale.setScalar(230); halo.position.set(-300,215,690);
  const moon=new THREE.Mesh(new THREE.CircleGeometry(17,40),nm(new THREE.MeshBasicMaterial({color:0xf6f1dc,fog:false,transparent:true,depthWrite:false,toneMapped:false}),1)); moon.position.copy(halo.position); moon.lookAt(0,0,0); skyNight.add(halo,moon);
  // เสาไฟ
  const L=lampPoints(MAP.roads); for(let x=-900;x<1600;x+=60) L.push([x,176]);
  const n=L.length, d=new THREE.Object3D(), H=.98, post=new THREE.InstancedMesh(new THREE.CylinderGeometry(.018,.03,H,5),M(0x59636c),n);
  const pool=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),nm(new THREE.MeshBasicMaterial({map:glow,color:0xffb35c,...add}),.42),n), pp=[];
  L.forEach(([x,y],i)=>{ d.scale.setScalar(1); d.position.set(X(x),H/2,Z(y)); d.updateMatrix(); post.setMatrixAt(i,d.matrix); d.position.y=.075; d.scale.setScalar(y===176?7.5:5); d.updateMatrix(); pool.setMatrixAt(i,d.matrix); pp.push(X(x),H,Z(y)); });
  const lg=new THREE.BufferGeometry(); lg.setAttribute('position',new THREE.Float32BufferAttribute(pp,3));
  nightGrp.add(post,pool,new THREE.Points(lg,nm(new THREE.PointsMaterial({map:glow,color:0xffd08a,size:1.15,...add}),1)));
}

/* ============ zone boundaries (ชั้นข้อมูล "โซน"): เส้นประบนพื้นที่แนวแบ่ง หน้ามอ / กลางมอ / หลังมอ ============ */
{
  const dash=1.1, gap=.8, x0=X(42), x1=X(620), n=Math.floor((x1-x0)/(dash+gap));
  const im=new THREE.InstancedMesh(new THREE.BoxGeometry(dash,.03,.2),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.75,depthWrite:false}),n*ZONE_Y.length);
  const d=new THREE.Object3D(); let k=0;
  for(const y of ZONE_Y) for(let i=0;i<n;i++){ d.position.set(x0+i*(dash+gap)+dash/2,.07,Z(y)); d.updateMatrix(); im.setMatrixAt(k++,d.matrix); }
  zoneGrp=im; scene.add(im);
}

/* ============ tags ============ */
const tagsEl=document.getElementById('tags'); const tagEls=new Map();
const short=n=>n.replace(/^อาคาร/,'').replace(/\s*\(.*?\)/,m=>m.length>14?'':m).trim();
DATA.forEach(b=>{const t=document.createElement('div');t.className='tag';t.style.setProperty('--c',CATS[b.cat].c);
  t.innerHTML=`<i></i>${b.code[0]==='U'?b.code:b.code.slice(1)}<span>${short(b.name)}</span>`;
  t.addEventListener('click',e=>{e.stopPropagation();hooks.pick(b.code);});
  t.addEventListener('pointerenter',()=>hover(b)); t.addEventListener('pointerleave',()=>hover(null));
  tagsEl.appendChild(t); tagEls.set(b.id,t);});
const PIN_IC='<svg viewBox="0 0 24 24"><path d="M12 11v6"/><path d="M12 7h.01"/></svg>';
const svcPins=DATA.filter(b=>SERVICES[b.id]).map(b=>{ const el=document.createElement('div'); el.className='svcpin'; el.innerHTML=PIN_IC; el.title='มีข้อมูลบริการ: '+b.name;
  el.addEventListener('click',e=>{e.stopPropagation();hooks.pick(b.code);}); el.addEventListener('pointerenter',()=>hover(b)); el.addEventListener('pointerleave',()=>hover(null));
  tagsEl.appendChild(el); return {b,el,p:new THREE.Vector3()}; });
const staticLabels=[['ถนนพหลโยธิน',560,176,.4],['คลอง',345,1390,.3],['ทางเข้า',411,232,.3],['ทางออก',375,232,.3]].map(([txt,x,y,h])=>{
  const el=document.createElement('div');el.className='slabel';el.textContent=txt;tagsEl.appendChild(el);return {el,p:new THREE.Vector3(X(x),h,Z(y))};});

/* ============ camera: drone path ============ */
const S_MIN=100, S_MAX=1760, LOOK=245, HGT=12.5;
const PATH=[[0,393],[700,393],[1100,396],[1400,402],[1700,406],[2300,406]];
const pathX=py=>{for(let i=0;i<PATH.length-1;i++){const[a,x1]=PATH[i],[b,x2]=PATH[i+1]; if(py<=b) return x1+(x2-x1)*Math.max(0,(py-a)/(b-a));} return PATH[PATH.length-1][1];};
let sCur=S_MIN, sTarget=S_MIN, yaw=0, pitch=0, yawT=0, pitchT=0, lift=1;
const _p=new THREE.Vector3(), _t=new THREE.Vector3();
function tourPose(s,yw=yaw,pt=pitch,lf=lift,outP=_p,outT=_t){
  outP.set(X(pathX(s)),HGT+lf*38,Z(s-lf*40));
  const lx=X(pathX(s+LOOK)), lz=Z(s+LOOK); let vx=lx-outP.x, vz=lz-outP.z; const vy=1.5-outP.y;
  const c=Math.cos(yw), sn=Math.sin(yw); const rx=vx*c+vz*sn, rz=-vx*sn+vz*c;
  const len=Math.hypot(rx,vy,rz); outT.set(outP.x+rx,outP.y+vy+pt*len,outP.z+rz); return [outP,outT];
}
const lookPy=()=>sCur+LOOK;
const zoneAt=py=>py<ZONE_Y[0]?1:py<ZONE_Y[1]?2:3;

/* มุมมอง 3D 2 แบบ: 'free' = หมุน 360° (ค่าเริ่มต้น) · 'tour' = บินตามทาง (มองได้เฉพาะด้านหน้า) */
const store={get:k=>{ try{return localStorage.getItem(k);}catch{return null;} },set:(k,v)=>{ try{localStorage.setItem(k,v);}catch{} }};
let view=store.get('vru-cam')==='tour'?'tour':'free';
const ZC={1:430,2:1010,3:1740}, FREE_D=isMobile?74:64;
/** ท่ากล้องเริ่มต้นของโหมด 360°: มองเฉียงจากถนนพหลโยธินเข้าไป */
function freePose(py,dist=FREE_D,az=.42,el=.62){ const t=new THREE.Vector3(X(337),0,Z(py)); return [new THREE.Vector3(t.x+Math.sin(az)*Math.cos(el)*dist,Math.sin(el)*dist,t.z-Math.cos(az)*Math.cos(el)*dist),t]; }
let spin=0; // มุมที่ยังต้องหมุนจากปุ่มหมุนซ้าย–ขวา/เข็มทิศ
let mode='tour', tween=null;
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
function tweenTo(p1,t1,dur,done){ tween={p0:camera.position.clone(),t0:camera.userData.look?camera.userData.look.clone():controls.target.clone(),p1:p1.clone(),t1:t1.clone(),s:performance.now(),d:dur,done}; mode='tween'; }

/* ============ interaction ============ */
const ray=new THREE.Raycaster(), ndc=new THREE.Vector2();
let hovered=null, selected=null, outline=null, floorBand=null;
const ACC=new THREE.Color(0xff5a1f), _c=new THREE.Color();
/* ---- กลางวัน ↔ กลางคืน: ไล่ค่า nightK 0→1 ---- */
let nightK=0, nightT=0, shadowKey='', lastBusy=0;
const C=h=>new THREE.Color(h), mix=(out,a,b,k)=>out.copy(a).lerp(b,k), num=(a,b,k)=>a+(b-a)*k;
const DN={fog:[C(FOG),C(0x1a2944)],hi:[C(0x7fb4d8),C(0x060b1a)],hs:[C(0xeaf3ff),C(0x7086b4)],hg:[C(0x9a9a80),C(0x2b3238)],sun:[C(0xfff1dc),C(0xb9cbf5)]};
function applyNight(){ const k=nightK; NIGHT.value=k;
  mix(scene.fog.color,...DN.fog,k); skyColors(scene.fog.color,_c.copy(DN.hi[0]).lerp(DN.hi[1],k).clone());
  mix(hemi.color,...DN.hs,k); mix(hemi.groundColor,...DN.hg,k); hemi.intensity=num(1.05,.5,k); mix(sun.color,...DN.sun,k); sun.intensity=num(2.5,.36,k); sun.shadow.intensity=num(1,.6,k);
  nightGrp.visible=skyNight.visible=k>.01; for(const [m,o] of nightMats) m.opacity=o*k; if(zoneGrp) zoneGrp.material.opacity=num(.75,.28,k); paint(); }
function pick(cx,cy){ if(!layers.buildings) return null; const r=canvas.getBoundingClientRect(); ndc.set((cx-r.left)/r.width*2-1,-(cy-r.top)/r.height*2+1);
  ray.setFromCamera(ndc,camera); const hit=ray.intersectObjects(pickables,false)[0]; return hit?hit.object.userData.b:null; }
function paint(){
  for(const b of DATA){ const isSel=selected&&selected.id===b.id, isHov=hovered&&hovered.id===b.id;
    b.mats.forEach(m=>{ if(!m.emissive) return; if(!m.userData.e0){ m.userData.e0=m.emissive.clone(); m.userData.i0=m.emissiveIntensity; }
      if((isSel||isHov)&&m.name!=='glass'){ m.emissive.copy(ACC); m.emissiveIntensity=(isSel?.007:.045)*(1-nightK*.75); } else { m.emissive.copy(m.userData.e0).multiplyScalar(m.userData.i0*(1-nightK*(m.userData.ng?1:.6))); m.emissiveIntensity=1; const ng=m.userData.ng; if(ng&&nightK) m.emissive.add(_c.copy(ng.c).multiplyScalar(ng.i*nightK)); } });
    const t=tagEls.get(b.id); t.classList.toggle('sel',!!isSel); t.classList.toggle('hot',!!isHov&&!isSel); }
}
function setOutline(b){
  if(outline){ scene.remove(outline); outline.traverse(o=>{o.geometry&&o.geometry.dispose();}); outline=null; }
  if(!b) return; outline=new THREE.Group(); const lm=new THREE.LineBasicMaterial({color:0xff5a1f});
  if(b.model){ const M=b.model, g=boxInModel(M,M.localBox.min,M.localBox.max,new THREE.MeshBasicMaterial({visible:false}),lm); outline.add(g); scene.add(outline); return; }
  for(const [g,m] of b.boxes){ const e=new THREE.LineSegments(new THREE.EdgesGeometry(g),lm); m.decompose(e.position,e.quaternion,e.scale); outline.add(e); }
  scene.add(outline);
}
const tip=document.getElementById('tip');
function hover(b){ if(hovered===b) return; hovered=b; paint();
  canvas.style.cursor=b?'pointer':''; }

let drag=null;
canvas.addEventListener('pointerdown',e=>{ drag={x:e.clientX,y:e.clientY,lx:e.clientX,ly:e.clientY,axis:null,type:e.pointerType,moved:0}; });
addEventListener('pointermove',e=>{
  if(!drag){ if(e.pointerType==='mouse'&&e.target===canvas){ hover(pick(e.clientX,e.clientY)); tip.style.left=e.clientX+14+'px'; tip.style.top=e.clientY+14+'px'; } return; }
  const dx=e.clientX-drag.lx, dy=e.clientY-drag.ly; drag.lx=e.clientX; drag.ly=e.clientY; drag.moved=Math.hypot(e.clientX-drag.x,e.clientY-drag.y);
  if(mode!=='tour') return;
  if(drag.type==='mouse'){ yawT-=dx*.0035; pitchT=THREE.MathUtils.clamp(pitchT-dy*.0022,-.35,.3); }
  else { if(!drag.axis&&drag.moved>8) drag.axis=Math.abs(e.clientX-drag.x)>Math.abs(e.clientY-drag.y)?'x':'y';
    if(drag.axis==='x') yawT-=dx*.005; else if(drag.axis==='y') { sTarget-=dy*2.4; hideHint(); } }
  yawT=THREE.MathUtils.clamp(yawT,-1.3,1.3);
});
addEventListener('pointerup',e=>{ if(!drag) return; const d=drag; drag=null;
  if(d.moved<6&&e.target===canvas){ const b=pick(e.clientX,e.clientY); if(b) hooks.pick(b.code); else if(mode==='focus') release(); } });
canvas.addEventListener('wheel',e=>{ if(mode!=='tour') return; e.preventDefault(); sTarget+=e.deltaY*.55; hideHint(); },{passive:false});
const hint=document.getElementById('hint'); let hinted=false; function hideHint(){ if(!hinted){hinted=true;hint.classList.add('off');} }
controls.addEventListener('start',()=>{ spin=0; hideHint(); });

/* ============ panel / select ============ */
const $=id=>document.getElementById(id);
const ORDER=DATA.map(b=>b.id); let viewOffset=0, viewOffsetTarget=0;
function setFloor(b,floor){
  if(floorBand){ scene.remove(floorBand); floorBand=null; }
  document.querySelectorAll('.frow').forEach(r=>r.classList.toggle('on',+r.dataset.f===floor));
  // ชั้นที่สูงกว่ากล่อง/โมเดลอาคาร (จำนวนชั้นในแผนผังเก่าต่ำกว่าเลขห้อง) ไม่วาดแถบ จะได้ไม่ลอยเหนืออาคาร
  if(!b||!floor||floor>b.floors) return; floorBand=new THREE.Group();
  const m=new THREE.MeshBasicMaterial({color:0xff5a1f,transparent:true,opacity:.55,depthWrite:false}), lm=new THREE.LineBasicMaterial({color:0xff5a1f});
  if(b.model){ // โมเดล .glb: ใช้ floors / floorHeight จาก scene.extras
    const M=b.model; if(floor>M.floors){ floorBand=null; return; } const L=M.localBox, pad=.4/M.scale, fh=M.floorHeight;
    floorBand.add(boxInModel(M,new THREE.Vector3(L.min.x-pad,L.min.y+(floor-1)*fh+fh*.07,L.min.z-pad),new THREE.Vector3(L.max.x+pad,L.min.y+floor*fh-fh*.07,L.max.z+pad),m,lm));
    floorBand.visible=layers.buildings; scene.add(floorBand); return; }
  for(const [x,y,w,h,fo,rot] of b.rects){ const fl=fo||b.floors; if(floor>fl) continue;
    const g=new THREE.BoxGeometry(w*S+.44,FH*.86,h*S+.44); const mesh=new THREE.Mesh(g,m); mesh.position.set(X(x+w/2),(floor-.5)*FH,Z(y+h/2)); if(rot) mesh.rotation.y=-rot*Math.PI/180;
    const e=new THREE.LineSegments(new THREE.EdgesGeometry(g),lm); e.position.copy(mesh.position); e.rotation.copy(mesh.rotation); floorBand.add(mesh,e); }
  scene.add(floorBand);
}
/* panel / ค้นหา / ลิงก์ตรง ย้ายไป src/panel.ts และ src/main.ts — ฉาก 3D ทำเฉพาะกล้อง ไฮไลต์ และแถบชั้น */
function select(id,floor=null){
  const b=byId.get(id); if(!b) return; selected=b; hover(null); setOutline(b); setFloor(b,floor||null); paint();
  document.body.classList.add('focus'); viewOffsetTarget=1;
  // sync tour position so "back" returns near this building
  sCur=sTarget=THREE.MathUtils.clamp(b.py-LOOK+40,S_MIN,S_MAX);
  const from=camera.position.clone(); const dir=from.sub(b.center); dir.y=0; if(dir.lengthSq()<.01) dir.set(0,0,-1); if(b.kind==='hall80') dir.set(.3,0,-1); dir.normalize(); // หอประชุม 80 ปี ดูจากด้านหน้า (ถนนพหลโยธิน) ไม่ให้ B02 บัง
  const dist=THREE.MathUtils.clamp(b.size*1.7+12,16,62)*(isMobile?1.25:1), el=b.kind==='hall80'?.34:.55;
  const pos=b.center.clone().add(new THREE.Vector3(dir.x*Math.cos(el),Math.sin(el),dir.z*Math.cos(el)).multiplyScalar(dist));
  controls.enabled=false;
  spin=0; tweenTo(pos,b.center,1150,()=>{ mode='focus'; controls.target.copy(b.center); controls.minDistance=8; controls.maxDistance=90; controls.maxPolarAngle=1.38; controls.enabled=true; });
}
function backToTour(){
  if(mode==='tween'&&!selected) return;
  const had=!!selected;
  selected=null; paint(); setOutline(null); setFloor(null); viewOffsetTarget=0; controls.enabled=false;
  yaw=yawT=0; pitch=pitchT=0; const [p,t]=tourPose(sCur,0,0,0,new THREE.Vector3(),new THREE.Vector3());
  tweenTo(p,t,1100,()=>{ mode='tour'; });
  if(had) hooks.closed();
}
/** โหมด 360°: เลิกเลือกแล้วอยู่ที่เดิม หมุน/ซูม/เลื่อนต่อได้เลย */
function toFree(){
  const had=!!selected; selected=null; paint(); setOutline(null); setFloor(null); viewOffsetTarget=0;
  if(mode!=='free'){ if(tween){ controls.target.copy(camera.userData.look||tween.t1); tween=null; } mode='free'; }
  freeLimits(); if(had) hooks.closed();
}
function freeLimits(){ controls.enabled=true; controls.minDistance=9; controls.maxDistance=isMobile?200:175; controls.maxPolarAngle=1.36; }
function flyFree(p,t,d=1150){ controls.enabled=false; spin=0; tweenTo(p,t,d,()=>{ mode='free'; controls.target.copy(t); freeLimits(); }); }
/** ปิดอาคารที่เลือก กลับสู่มุมมองที่ใช้อยู่ */
function release(){ document.body.classList.remove('focus'); if(view==='free') toFree(); else backToTour(); }
function setCam(v){
  if(v===view) return; view=v; store.set('vru-cam',v); camUI();
  if(selected) return; // ดูอาคารอยู่: หมุนรอบได้ทั้งสองแบบ เปลี่ยนตอนปิดแผง
  if(v==='tour'){ sCur=sTarget=THREE.MathUtils.clamp((controls.target.z/S+CY)-LOOK,S_MIN,S_MAX); T0=-1e9; if(mode==='tween') tween=null; mode='free'; backToTour(); }
  else flyFree(...freePose(lookPy()));
}
function camUI(){
  document.body.classList.toggle('cam-free',view==='free');
  for(const [id,v] of [['cFree','free'],['cTour','tour']]) $(id).setAttribute('aria-pressed',String(view===v));
  hint.querySelector('.h-mouse').textContent=view==='free'?'ลากเพื่อหมุนมุมมอง 360° · เลื่อนล้อเมาส์เพื่อย่อหรือขยาย · คลิกขวาแล้วลากเพื่อเลื่อน':'เลื่อนล้อเมาส์เพื่อเคลื่อนที่ไปข้างหน้า · ลากเพื่อปรับมุมมอง';
  hint.querySelector('.h-touch').textContent=view==='free'?'ปัดเพื่อหมุน · ใช้สองนิ้วเพื่อย่อหรือขยาย':'ปัดขึ้นเพื่อเคลื่อนที่ไปข้างหน้า';
  hinted=false; hint.classList.remove('off');
}

/* ============ zones ============ */
function goZone(z){
  if(view==='free'){ if(selected) release(); const o=camera.position.clone().sub(controls.target), t=new THREE.Vector3(X(337),0,Z(ZC[z])); if(mode==='tween'||o.length()>FREE_D*1.5||o.length()<FREE_D*.6||o.y<8) flyFree(...freePose(ZC[z])); else flyFree(t.clone().add(o),t); hideHint(); return; }
  if(mode!=='tour') { backToTourThen(()=>{sTarget=ZONES[z].s;}); return; } sTarget=ZONES[z].s; yawT=0; pitchT=0; hideHint(); }
function backToTourThen(fn){ backToTour(); const chk=setInterval(()=>{ if(mode==='tour'){clearInterval(chk);fn();} },60); }
let curZone=0;
function setZoneUI(z){ if(z===curZone) return; curZone=z;
  document.querySelectorAll('.zbtn').forEach(b=>{ const on=+b.dataset.z===z; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
  const zt=$('zt'); zt.classList.remove('swap'); void zt.offsetWidth; zt.classList.add('swap');
  $('ztS').textContent=`โซน ${z} จาก 3 · ${ZONES[z].count} อาคาร`; $('ztH').textContent='โซน'+ZONES[z].name; $('ztP').textContent=ZONES[z].desc; }

/* ============ keyboard (ค้นหาและรายการอาคารย้ายไป src/main.ts) ============ */
addEventListener('keydown',e=>{ if(!active||e.target.closest?.('input,textarea')) return;
  if(['1','2','3'].includes(e.key)) goZone(+e.key);
  else if(mode!=='tour'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){ e.preventDefault(); spin+=e.key==='ArrowLeft'?-.35:.35; hideHint(); }
  else if(mode==='tour'&&(e.key==='ArrowDown'||e.key==='s'||e.key==='PageDown')){ sTarget+=140; hideHint(); }
  else if(mode==='tour'&&(e.key==='ArrowUp'||e.key==='w'||e.key==='PageUp')){ sTarget-=140; } });

/* ============ minimap (drawn from the same plan data) ============ */
const MX0=38, MY0=117, MW=584, MH=1989, MK=156/MW, MCH=Math.round(MH*MK);
const mcv=$('mcv'); mcv.height=MCH; mcv.style.height=(MCH/2)+'px'; const mctx=mcv.getContext('2d');
const mx=px=>(px-MX0)*MK, my=py=>(py-MY0)*MK;
const mBase=document.createElement('canvas'); mBase.width=156; mBase.height=MCH;
function drawBase(n){ const g=mBase.getContext('2d'), c=(d,k)=>n?k:d; g.setLineDash([]); g.fillStyle=c('#e9f2e4','#17261e'); g.fillRect(0,0,156,MCH);
  const fillP=(p,c)=>{ g.fillStyle=c; g.beginPath(); p.forEach(([x,y],i)=>i?g.lineTo(mx(x),my(y)):g.moveTo(mx(x),my(y))); g.closePath(); g.fill(); };
  MAP.field.forEach(p=>fillP(p,c('#dfe3cf','#1e3025'))); MAP.forest.forEach(p=>fillP(p,c('#b9cfae','#1d3a29'))); MAP.water.forEach(p=>fillP(p,c('#8fbad0','#1d4a63')));
  g.fillStyle=c('#4a4e53','#3c4650'); g.fillRect(0,my(137),156,78*MK);
  g.strokeStyle=c('#b9b7b0','#4d5f58'); g.lineCap='round'; MAP.roads.forEach(([w,p])=>{ g.lineWidth=Math.max(1,w*MK); g.beginPath(); p.forEach(([x,y],i)=>i?g.lineTo(mx(x),my(y)):g.moveTo(mx(x),my(y))); g.stroke(); });
  const st=MAP.stadium; g.fillStyle=c('#c46f50','#7c4a38'); g.beginPath(); g.ellipse(mx(st.cx),my(st.cy),st.L/2*MK,st.W/2*MK,0,0,7); g.fill();
  g.fillStyle=c('#7d8186','#e0b56a'); DATA.forEach(b=>b.rects.forEach(([x,y,w,h,f,rot])=>{ g.save(); g.translate(mx(x+w/2),my(y+h/2)); g.rotate((rot||0)*Math.PI/180); g.fillRect(-w*MK/2,-h*MK/2,Math.max(w*MK,1.2),Math.max(h*MK,1.2)); g.restore(); }));
  g.setLineDash([4,3]); g.strokeStyle=c('rgba(22,25,29,.5)','rgba(225,240,232,.45)'); g.lineWidth=1; ZONE_Y.forEach(y=>{g.beginPath();g.moveTo(0,my(y));g.lineTo(156,my(y));g.stroke();});
  g.setLineDash([]); g.font='600 13px IBM Plex Mono, monospace'; g.fillStyle=c('rgba(22,25,29,.6)','rgba(225,240,232,.7)'); [['01',420],['02',1010],['03',1760]].forEach(([t,y])=>g.fillText(t,4,my(y))); }
const _d=new THREE.Vector3();
function drawMini(){ mctx.drawImage(mBase,0,0); const px=THREE.MathUtils.clamp(camera.position.x/S+CX,MX0,MX0+MW), py=THREE.MathUtils.clamp(camera.position.z/S+CY,MY0,MY0+MH); camera.getWorldDirection(_d);
  const a=Math.atan2(_d.z,_d.x), cx=mx(px), cy=my(py);
  mctx.fillStyle='rgba(255,90,31,.28)'; mctx.beginPath(); mctx.moveTo(cx,cy); mctx.arc(cx,cy,60,a-.45,a+.45); mctx.closePath(); mctx.fill();
  mctx.fillStyle='#ff5a1f'; mctx.strokeStyle='#fff'; mctx.lineWidth=2; mctx.beginPath(); mctx.arc(cx,cy,6,0,7); mctx.fill(); mctx.stroke(); }
$('mini').addEventListener('click',e=>{ const r=mcv.getBoundingClientRect(); const py=(e.clientY-r.top)/r.height*MCH/MK+MY0;
  if(view==='free'){ if(selected) release(); const t=new THREE.Vector3(X((e.clientX-r.left)/r.width*MW+MX0),0,Z(py)), o=camera.position.clone().sub(controls.target); if(mode==='tween') flyFree(...freePose(py)); else flyFree(t.clone().add(o),t,800); hideHint(); return; }
  const go=()=>{ sTarget=THREE.MathUtils.clamp(py-LOOK,S_MIN,S_MAX); yawT=0; pitchT=0; hideHint(); };
  mode==='tour'?go():backToTourThen(go); });

/* ============ โมเดล .glb (ข้อตกลงโมเดล): โหลดตามระยะกล้อง ไกลไม่โหลด ============ */
const MODEL_D=isMobile?95:190; let modelCodes=[], lastModelCheck=0;
listModels().then(l=>{ modelCodes=l.filter(c=>DATA.some(d=>d.code===c)); });
function footprintOf(b){
  if(b.rects.length===1){ const [x,y,w,h,,rot]=b.rects[0]; return {cx:X(x+w/2),cz:Z(y+h/2),w:w*S,d:h*S,rotY:rot?-rot*Math.PI/180:0}; }
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; for(const [x,y,w,h] of b.rects){ x0=Math.min(x0,x); x1=Math.max(x1,x+w); y0=Math.min(y0,y); y1=Math.max(y1,y+h); }
  return {cx:X((x0+x1)/2),cz:Z((y0+y1)/2),w:(x1-x0)*S,d:(y1-y0)*S,rotY:0};
}
function applyModel(b,M){
  // ซ่อนอาคารที่โค้ดสร้างเอง แล้วใช้โมเดลแทน (เลือก/ไฮไลต์/แถบชั้นทำงานเหมือนเดิม)
  for(const c of b.grp.children) c.visible=false;
  for(let i=pickables.length-1;i>=0;i--) if(pickables[i].userData.b===b) pickables.splice(i,1);
  M.root.traverse(o=>{ if(o.isMesh){ o.userData.b=b; pickables.push(o); } });
  M.mats.forEach(m=>{ if(m.name==='glass'){ litGlass(m,b.id,Math.max(.5,LIT[b.cat]||.4),Math.max(.3,M.floorHeight*M.scale)); m.needsUpdate=true; } else if(b.kind==='hall80'&&m.name==='wall') glowAt(m,0xffd9a0,.1); });
  b.grp.add(M.root); b.model=M; b.mats=M.mats; shadowKey='';
  const c=M.box.getCenter(new THREE.Vector3()), sz=M.box.getSize(new THREE.Vector3());
  b.center.set(c.x,sz.y/2,c.z); b.size=Math.max(sz.x,sz.z,sz.y*1.3); b.top.set(c.x,M.box.max.y+.5,c.z);
  if(selected===b){ setOutline(b); setFloor(b,null); }
  paint();
}
function checkModels(now){
  if(!modelCodes.length||now-lastModelCheck<400) return; lastModelCheck=now;
  for(const code of modelCodes){ const b=DATA.find(d=>d.code===code); if(b.modelState) continue;
    if(camera.position.distanceTo(b.center)>MODEL_D) continue;
    b.modelState='loading'; loadModel(code,footprintOf(b)).then(M=>{ b.modelState=M?'ok':'failed'; if(M) applyModel(b,M); }); }
}

/* ============ loop ============ */
// ต้องตั้ง style ด้วย (ไม่ส่ง false) ไม่งั้นจอ DPR > 1 canvas แสดงใหญ่เกินจอ อาคารที่เลือกหลุดไปหลังแผง
function resize(){ lastBusy=performance.now(); renderer.setSize(innerWidth,innerHeight); camera.aspect=innerWidth/innerHeight; camera.fov=camera.aspect<1?62:48; camera.updateProjectionMatrix(); }
addEventListener('resize',resize); resize();
const tagBoxes=[], UP=new THREE.Vector3(0,1,0), _lp=new THREE.Vector3(), _lq=new THREE.Quaternion(), needle=$('c3n'); let _lh=null, lastDraw=0;
// ป้ายที่เลือก/ชี้ วางก่อน แล้วตามด้วยอาคารที่ใกล้กล้อง
const TAG_ORDER=()=>[...DATA].sort((a,c)=>rank(c)-rank(a));
const rank=b=>(selected===b||routeKeep.has(b.id)?2e6:0)+(hovered===b?1e6:0)-camera.position.distanceToSquared(b.top);
const v3=new THREE.Vector3(); let last=performance.now(); let T0=performance.now()+300;
function frame(now){
  requestAnimationFrame(frame); const dt=Math.min(.05,(now-last)/1000); last=now;
  if(!active) return; // หน้า 2D อยู่ด้านหน้า: หยุดเรนเดอร์ ประหยัดแบต
  if(nightK!==nightT){ const st=dt/.9; nightK=nightT>nightK?Math.min(nightT,nightK+st):Math.max(nightT,nightK-st); applyNight(); lastBusy=now; }
  stepWalker(now);
  sTarget=THREE.MathUtils.clamp(sTarget,S_MIN,S_MAX);
  if(mode==='tour'){
    const k=1-Math.pow(.0015,dt); sCur+=(sTarget-sCur)*k; const it=Math.min(1,(now-T0)/2400); lift=1-ease(it);
    if(!drag&&Math.abs(sTarget-sCur)>2){ yawT*=Math.pow(.25,dt); pitchT*=Math.pow(.25,dt); }
    yaw+=(yawT-yaw)*(1-Math.pow(.002,dt)); pitch+=(pitchT-pitch)*(1-Math.pow(.002,dt));
    tourPose(sCur); camera.position.copy(_p); camera.lookAt(_t); camera.userData.look=_t.clone();
  } else if(mode==='tween'){
    const k=Math.min(1,(now-tween.s)/tween.d), e=ease(k);
    camera.position.lerpVectors(tween.p0,tween.p1,e); const lk=new THREE.Vector3().lerpVectors(tween.t0,tween.t1,e); camera.lookAt(lk); camera.userData.look=lk;
    if(k>=1){ const d=tween.done; tween=null; d&&d(); }
  } else {
    if(spin){ const st=Math.abs(spin)<.002?spin:spin*(1-Math.pow(.004,dt)); spin-=st; const o=camera.position.clone().sub(controls.target).applyAxisAngle(UP,st); camera.position.copy(controls.target).add(o); }
    controls.update();
    if(mode==='free'){ const t=controls.target, x=THREE.MathUtils.clamp(t.x,X(38),X(622)), z=THREE.MathUtils.clamp(t.z,Z(150),Z(2105)); camera.position.x+=x-t.x; camera.position.z+=z-t.z; t.x=x; t.z=z; }
    camera.userData.look=controls.target.clone(); }
  // ไม่มีอะไรขยับ 1.2 วิ: ลดเหลือ ~8 ภาพ/วิ (พอให้น้ำกระเพื่อม) ประหยัดแบต
  if(camera.position.distanceToSquared(_lp)>1e-7||1-Math.abs(camera.quaternion.dot(_lq))>1e-10||hovered!==_lh||drag||Math.abs(viewOffset-viewOffsetTarget)>.002){ lastBusy=now; _lp.copy(camera.position); _lq.copy(camera.quaternion); _lh=hovered; }
  if(now-lastBusy>1200&&now-lastDraw<120) return; lastDraw=now;
  const hgt=Math.max(0,camera.position.y-30); scene.fog.near=70+hgt*1.7; scene.fog.far=290+hgt*2.3;
  { const nr=THREE.MathUtils.clamp(camera.position.y*.03,.5,3); if(Math.abs(nr-camera.near)>.1){ camera.near=nr; camera.updateProjectionMatrix(); } }
  // shadows follow the view
  const lk=camera.userData.look||_t; 
  if(renderer.shadowMap.enabled){ // เงาวาดใหม่เฉพาะตอนมุมมองย้ายเกิน 1 ช่อง (ฉากนิ่ง ไม่ต้องวาดทุกเฟรม)
    const wide=camera.position.y>52, q=wide?24:8, sx=Math.round(lk.x/q)*q, sz=Math.round(lk.z/q)*q, key=sx+','+sz+wide;
    if(key!==shadowKey){ shadowKey=key; sun.target.position.set(sx,0,sz); sun.position.copy(sun.target.position).add(SUN_OFF); sun.target.updateMatrixWorld(); const e=wide?125:66; Object.assign(sun.shadow.camera,{left:-e,right:e,top:e,bottom:-e}); sun.shadow.camera.updateProjectionMatrix(); renderer.shadowMap.needsUpdate=true; } }
  else { sun.target.position.set(lk.x,0,lk.z); sun.position.copy(sun.target.position).add(SUN_OFF); sun.target.updateMatrixWorld(); }
  // keep focused building clear of the panel
  viewOffset+=(viewOffsetTarget-viewOffset)*.1;
  if(Math.abs(viewOffset)>.002){ const w=innerWidth,h=innerHeight, i=hooks.insets(); // วางอาคารกลางช่องที่ไม่ถูกแถบค้นหา/panel บัง
    camera.setViewOffset(w,h,viewOffset*i.right/2,viewOffset*(h/2-(i.top+(h-i.top-i.bottom)/2)),w,h);} else camera.clearViewOffset();
  checkModels(now);
  { const o=mat.water.normalMap.offset; o.x=now*.000012; o.y=now*.000008; } // น้ำกระเพื่อมช้า ๆ
  sky.position.copy(camera.position); skyNight.position.copy(camera.position);
  renderer.render(scene,camera);
  // zone + progress UI
  const fpy=controls.target.z/S+CY, inFree=mode==='free'; setZoneUI(zoneAt(inFree?fpy:lookPy())); $('zprog').style.width=(THREE.MathUtils.clamp(inFree?(fpy-150)/1955:(sCur-S_MIN)/(S_MAX-S_MIN),0,1)*100).toFixed(1)+'%';
  camera.getWorldDirection(_d); needle.style.transform=`rotate(${(Math.atan2(_d.z,-_d.x)*180/Math.PI).toFixed(1)}deg)`; // เหนือ = −x
  // tags
  const w=innerWidth,h=innerHeight;
  tagBoxes.length=0; const LABEL_D=mode==='tour'?46:Math.max(46,camera.position.distanceTo(camera.userData.look)*1.35);
  for(const b of TAG_ORDER()){ const t=tagEls.get(b.id); v3.copy(b.top).project(camera);
    const dist=camera.position.distanceTo(b.top); const isSel=selected&&selected.id===b.id;
    const isHov=(hovered&&hovered.id===b.id)||routeKeep.has(b.id);
    // ชั้นข้อมูล "ป้ายชื่อ": แสดงเลขอาคารใกล้กล้อง ซ่อนป้ายที่ทับกัน (ป้ายที่เลือก/ชี้อยู่แสดงชื่อเต็มเสมอ)
    const lbl=layers.labels&&layers.buildings&&dist<LABEL_D;
    b.pin=null; if(!(isSel||isHov||lbl)||v3.z>1){t.classList.add('hide');continue;}
    const sx=(v3.x*.5+.5)*w, sy=(-v3.y*.5+.5)*h, full=isSel||isHov, bw=full?240:52;
    if(!full&&tagBoxes.some(o=>sx-bw/2<o[2]&&sx+bw/2>o[0]&&sy-30<o[3]&&sy-6>o[1])){t.classList.add('hide');continue;}
    tagBoxes.push([sx-bw/2,sy-30,sx+bw/2,sy-6]); if(!full) b.pin=[sx+t.offsetWidth/2-6,sy-32];
    t.classList.remove('hide'); t.classList.toggle('near',full); t.classList.remove('far');
    t.style.transform=`translate(${sx}px,${sy}px) translate(-50%,calc(-100% - 6px))`; }
  for(const sp of svcPins){ const b=sp.b; sp.p.copy(b.top).y+=1.1; v3.copy(sp.p).project(camera); const d=camera.position.distanceTo(sp.p);
    const hide=!layers.services||(isMobile&&(d>55||selected))||v3.z>1||d>150||(selected&&selected.id===b.id)||(hovered&&hovered.id===b.id)||(selected&&d>80);
    sp.el.classList.toggle('hide',hide); if(!hide) sp.el.style.transform=b.pin?`translate(${b.pin[0]-8}px,${b.pin[1]-10}px) scale(.72)`:`translate(${(v3.x*.5+.5)*w-13}px,${(-v3.y*.5+.5)*h-13}px)`; /* มีป้ายเลข: เกาะมุมป้าย ไม่ทับเลขอาคาร */ }
  for(const s of staticLabels){ v3.copy(s.p).project(camera); const d=camera.position.distanceTo(s.p); const vis=layers.labels&&v3.z<1&&d<110;
    s.el.style.display=vis?'block':'none'; s.el.style.left=(v3.x*.5+.5)*w+'px'; s.el.style.top=(-v3.y*.5+.5)*h+'px'; }
  if(!isMobile) drawMini();
}
$('cFree').onclick=()=>setCam('free'); $('cTour').onclick=()=>setCam('tour');
$('rL').onclick=()=>{ spin-=Math.PI/4; hideHint(); }; $('rR').onclick=()=>{ spin+=Math.PI/4; hideHint(); };
$('c3').onclick=()=>{ if(mode==='tour'){ yawT=0; pitchT=0; return; } camera.getWorldDirection(_d); spin=-Math.atan2(_d.x,_d.z); }; // หันกลับด้านหน้า (มองจากถนนพหลโยธิน)
camUI(); applyNight();
if(view==='free'){ const [p,t]=freePose(ZC[1]); camera.position.set(p.x,p.y+46,p.z-52); camera.userData.look=t.clone(); camera.lookAt(t); controls.target.copy(t); T0=-1e9; flyFree(p,t,2200); }
requestAnimationFrame(frame);
setTimeout(()=>{ $('loader').classList.add('done'); ready=true; if(pending){ const p=pending; pending=null; setTimeout(()=>focus(p.code,p.floor),900); } },300);

/* ============ เส้นทางเดิน + ตำแหน่งปัจจุบัน ============ */
let rtGrp=null, meMark=null; const routeKeep=new Set();
const rtMat=(c,o,ghost)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthTest:!ghost,depthWrite:false,side:THREE.DoubleSide,fog:false,toneMapped:false});
/** แถบแบนตามแนวเส้น p (pt) กว้าง w (หน่วยฉาก) */
function ribbon(p,w,y,m,order){ const v=[],ix=[]; p.forEach((q,i)=>{ const a=p[Math.max(0,i-1)], b=p[Math.min(p.length-1,i+1)]; let dx=b[0]-a[0], dz=b[1]-a[1]; const l=Math.hypot(dx,dz)||1; dx/=l; dz/=l;
    const u=i?[q[0]-p[i-1][0],q[1]-p[i-1][1]]:[dx,dz], ul=Math.hypot(u[0],u[1])||1, c=Math.max(.5,Math.abs((u[0]*dx+u[1]*dz)/ul)), k=w/2/c; v.push(X(q[0])-dz*k,y,Z(q[1])+dx*k, X(q[0])+dz*k,y,Z(q[1])-dx*k); if(i){ const n=i*2; ix.push(n-2,n-1,n,n-1,n+1,n); } });
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(v,3)); g.setIndex(ix); const o=new THREE.Mesh(g,m); o.renderOrder=order; o.frustumCulled=false; return o; }
function pinAt(q,c,big){ const g=new THREE.Group(), m=new THREE.MeshBasicMaterial({color:c,fog:false,toneMapped:false}), wh=new THREE.MeshBasicMaterial({color:0xffffff,fog:false,toneMapped:false});
  if(big){ const cone=new THREE.Mesh(new THREE.ConeGeometry(.62,1.9,20),m); cone.rotation.x=Math.PI; cone.position.y=.95; const s=new THREE.Mesh(new THREE.SphereGeometry(.78,20,14),m); s.position.y=2.150; g.add(cone,s); }
  else { const r=new THREE.Mesh(new THREE.CylinderGeometry(.95,.95,.18,28),wh), d=new THREE.Mesh(new THREE.CylinderGeometry(.66,.66,.22,28),m); r.position.y=.35; d.position.y=.42; g.add(r,d); }
  g.position.set(X(q[0]),0,Z(q[1])); return g; }
export function setRoute(r,ends,fit){ lastBusy=performance.now(); const had=rtGrp||routeKeep.size;
  if(rtGrp){ scene.remove(rtGrp); rtGrp.traverse(o=>{ o.geometry?.dispose(); o.material?.dispose(); }); rtGrp=null; }
  routeKeep.clear(); ends.forEach(c=>{ const b=DATA.find(d=>d.code===c); if(b) routeKeep.add(b.id); });
  if(!r){ if(had&&!selected&&!ends.length){ viewOffsetTarget=0; if(view==='tour') backToTour(); } return; }
  rtGrp=new THREE.Group(); const all=[r.from,...r.path,r.to];
  rtGrp.add(ribbon(r.path,1.150,.300,rtMat(0xffffff,.95),6),ribbon(r.path,.72,.320,rtMat(0xc8420a,1),7),ribbon(r.path,.72,.320,rtMat(0xff7a3c,.38,true),8));
  for(const p of [[r.from,r.path[0]],[r.path[r.path.length-1],r.to]]) if(Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1])>1) rtGrp.add(ribbon(p,.32,.31,rtMat(0xc8420a,.75),7));
  rtGrp.add(pinAt(r.from,0x1f7a4c,false),pinAt(r.to,0xc8420a,true)); scene.add(rtGrp);
  if(!fit) return; const xs=all.map(p=>p[0]), ys=all.map(p=>p[1]), x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys);
  const i=hooks.insets(), aw=innerWidth-i.right, ah=innerHeight-i.top-i.bottom, tf=Math.tan(camera.fov*Math.PI/360), need=Math.max(((x1-x0)*S+7)/(2*tf*aw/innerHeight),((y1-y0)*S*.95+9)/(2*tf*ah/innerHeight));
  const t=new THREE.Vector3(X((x0+x1)/2),0,Z((y0+y1)/2)), d=THREE.MathUtils.clamp(need*1.08,40,isMobile?195:170), el=1.02;
  viewOffsetTarget=1; hideHint(); flyFree(new THREE.Vector3(t.x,Math.sin(el)*d,t.z-Math.cos(el)*d),t); }
export function setMe(p){ lastBusy=performance.now(); if(meMark){ scene.remove(meMark); meMark=null; } if(p){ meMark=pinAt(p,0x1a73e8,false); scene.add(meMark); } }

/* ============ ตัวละครเดินตามเส้นทาง (โลว์โพลี สร้างในโค้ด ไม่มีไฟล์โมเดล) ============ */
let wk=null, wkFly=false; const wkPrev=new THREE.Vector3(), wkPos=new THREE.Vector3();
function makeWalker(){ const g=new THREE.Group(), body=new THREE.Group(), L=c=>new THREE.MeshLambertMaterial({color:c,emissive:c,emissiveIntensity:.28,fog:false,transparent:true}); /* transparent = วาดหลังแถบเส้นทาง สีจึงไม่โดนทับ */
  const M={skin:L(0xf0c49a),shirt:L(0xf6f7f5),pants:L(0x27324a),hair:L(0x2b1d14),bag:L(0x1f7a4c),shoe:L(0x1b1b1b)};
  const add=(p,geo,m,x,y,z)=>{ const o=new THREE.Mesh(geo,m); o.position.set(x,y,z); o.renderOrder=10; p.add(o); return o; };
  add(body,new THREE.CapsuleGeometry(.24,.32,3,10),M.shirt,0,1.02,0); add(body,new THREE.SphereGeometry(.24,14,10),M.skin,0,1.6,0);
  add(body,new THREE.SphereGeometry(.262,14,8,0,Math.PI*2,0,Math.PI*.5),M.hair,0,1.63,-.03); add(body,new THREE.BoxGeometry(.38,.44,.2),M.bag,0,1.06,-.3);
  const limb=(x,y,r,h,m,foot)=>{ const p=new THREE.Group(); p.position.set(x,y,0); add(p,new THREE.CapsuleGeometry(r,h,2,8),m,0,-h/2-r*.4,0); if(foot) add(p,new THREE.BoxGeometry(.17,.1,.3),M.shoe,0,-h-r*1.3,.05); else add(p,new THREE.SphereGeometry(.075,8,6),M.skin,0,-h-r*1.2,0); body.add(p); return p; };
  const lL=limb(-.12,.72,.1,.42,M.pants,true), lR=limb(.12,.72,.1,.42,M.pants,true), aL=limb(-.31,1.27,.07,.36,M.shirt,false), aR=limb(.31,1.27,.07,.36,M.shirt,false);
  // วงใต้เท้า: มองทะลุอาคารได้ จะได้รู้ว่าตัวละครอยู่ตรงไหน
  const ring=new THREE.Mesh(new THREE.RingGeometry(.42,.62,28),rtMat(0x1f7a4c,.55,true)); ring.rotation.x=-Math.PI/2; ring.position.y=.02; ring.renderOrder=9; const sh=new THREE.Mesh(new THREE.CircleGeometry(.4,20),rtMat(0x000000,.28)); sh.rotation.x=-Math.PI/2; sh.position.y=.015; sh.renderOrder=9;
  g.add(body,ring,sh); g.userData={body,lL,lR,aL,aR,face:0}; return g; }
function stepWalker(now){ if(wkFly) holdWalk(); const w=stepWalk(now);
  if(!w){ if(wk){ scene.remove(wk); wk.traverse(o=>{ o.geometry?.dispose(); o.material?.dispose(); }); wk=null; } return; }
  if(!wk){ wk=makeWalker(); scene.add(wk); wk.userData.face=Math.atan2(w.dir[0],w.dir[1]); }
  const u=wk.userData; wkPos.set(X(w.at[0]),.34,Z(w.at[1]));
  if(w.playing) lastBusy=now;
  // กล้องเดินตาม: เลื่อนกล้องเท่าที่ตัวละครขยับ ผู้ใช้ยังหมุนและซูมเองได้
  if(w.playing&&w.follow&&mode==='free'){ const dx=wkPos.x-wkPrev.x, dz=wkPos.z-wkPrev.z; controls.target.x+=dx; controls.target.z+=dz; camera.position.x+=dx; camera.position.z+=dz;
    if(!drag&&!spin){ const ox=camera.position.x-wkPos.x, oz=camera.position.z-wkPos.z; let a=Math.atan2(-w.dir[0],-w.dir[1])-Math.atan2(ox,oz); a=Math.atan2(Math.sin(a),Math.cos(a))*.022; const c=Math.cos(a), n=Math.sin(a); camera.position.x=wkPos.x+ox*c+oz*n; camera.position.z=wkPos.z-ox*n+oz*c; } /* เลี้ยวแล้วค่อย ๆ หันไปอยู่ด้านหลัง */ }
  wkPrev.copy(wkPos); wk.position.copy(wkPos);
  const s=THREE.MathUtils.clamp(camera.position.distanceTo(wkPos)*.033,.9,3.6); wk.scale.setScalar(s); // ขนาดบนจอใกล้เคียงกันทุกระยะ
  let df=Math.atan2(w.dir[0],w.dir[1])-u.face; df=Math.atan2(Math.sin(df),Math.cos(df)); u.face+=df*.14; u.body.rotation.y=u.face;
  const ph=now*.011, sw=w.playing?Math.sin(ph)*.75:0, up=w.k>=1&&!reduced(); u.lL.rotation.x=sw; u.lR.rotation.x=-sw; u.aL.rotation.x=up?-2.7:-sw*.8; u.aR.rotation.x=up?-2.7:sw*.8;
  u.body.position.y=w.playing?Math.abs(Math.cos(ph))*.07:0; }
/** กดเล่นใน 3D: กล้องบินไปอยู่ด้านหลังตัวละคร แล้วเดินตาม */
export function followWalker(){ const w=stepWalk(performance.now()); if(!w) return; lastBusy=performance.now();
  const t=new THREE.Vector3(X(w.at[0]),.34,Z(w.at[1])), D=isMobile?27:24, p=new THREE.Vector3(t.x-w.dir[0]*D*.78,D*.6,t.z-w.dir[1]*D*.78);
  wkFly=true; hideHint(); flyFree(p,t,1100); const tm=setInterval(()=>{ if(mode==='free'||!active){ wkFly=false; clearInterval(tm); } },60); }

/* ============ API ให้ src/main.ts เรียก ============ */
export function setLayer(name,on){
  if(!(name in layers)) return; layers[name]=on; shadowKey=''; lastBusy=performance.now();
  if(name==='buildings'){ DATA.forEach(b=>{ b.grp.visible=on; }); if(outline) outline.visible=on; if(floorBand) floorBand.visible=on; if(!on) hover(null); }
  if(name==='trees') TREES.forEach(m=>{ m.visible=on; });
  if(name==='zones'&&zoneGrp) zoneGrp.visible=on;
}
export function setHooks(h){ Object.assign(hooks,h); }
/** บินไปที่อาคาร (รหัส B08 / U1) และไฮไลต์ชั้น */
export function focus(code,floor=null){
  const b=DATA.find(d=>d.code===code); if(!b) return;
  if(!ready){ pending={code,floor}; return; }
  if(selected===b&&mode!=='tour'){ setFloor(b,floor||null); paint(); return; }
  select(b.id,floor);
}
export function setFloorOf(code,floor){ const b=DATA.find(d=>d.code===code); if(b&&selected===b){ setFloor(b,floor||null); paint(); } }
/** กลับสู่เส้นทางบินโดรน (ไม่เรียก hooks.closed) */
export function clear(){ pending=null; if(!selected) return; const h=hooks.closed; hooks.closed=()=>{}; release(); hooks.closed=h; }
export { goZone };
/** กลางวัน/กลางคืน (instant = ไม่ต้องไล่แสง) */
export function setNight(on,instant=false){ nightT=on?1:0; drawBase(on); lastBusy=performance.now(); if(instant||matchMedia('(prefers-reduced-motion:reduce)').matches){ nightK=nightT; applyNight(); } }
export function setActive(on){ active=on; if(on){ resize(); last=performance.now(); lastBusy=last; } else { hover(null); } }
