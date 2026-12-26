/* Highway Rush - game logic (Three.js r128 + GSAP 3) */
(function(){
'use strict';
const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
if(!window.THREE||!window.gsap){document.body.insertAdjacentHTML('beforeend','<p style="position:fixed;z-index:9;padding:2rem">Could not load Three.js / GSAP.</p>');return;}

/* ================= SAVE / SETTINGS ================= */
const STORE='highway-rush-v1';
const DEF={tod:'day',diff:'normal',cam:'near',quality:'high',sound:'on',junctions:'on',music:'on'};
const save={best:0,coins:0,owned:['falcon'],car:'falcon',colors:{},up:{},set:Object.assign({},DEF)};
try{const d=JSON.parse(localStorage.getItem(STORE)||'null');if(d){Object.assign(save,d);save.set=Object.assign({},DEF,d.set||{});}}catch(e){}
function effSpec(c){const u=save.up[c.id]||[0,0,0];return Object.assign({},c,{top:c.top*(1+u[0]*.03),lat:c.lat*(1+u[1]*.07),drain:c.drain*(1-u[2]*.12)});}
function persist(){try{localStorage.setItem(STORE,JSON.stringify(save));}catch(e){}}
const DIFF={easy:{base:.88,spawn:1.35,ramp:.8},normal:{base:1,spawn:1,ramp:1},hard:{base:1.12,spawn:.72,ramp:1.25}};
const CAMD={near:{y:3.8,z:9.2},far:{y:5.3,z:12.8}};

/* ================= RENDERER / SCENE ================= */
const canvas=$('#c'),coarse=matchMedia('(pointer:coarse)').matches;
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}
catch(e){document.body.insertAdjacentHTML('beforeend','<p style="position:fixed;z-index:9;padding:2rem">WebGL is not available in this browser.</p>');return;}
let rot=false;
const LW=()=>rot?innerHeight:innerWidth,LH=()=>rot?innerWidth:innerHeight;
function applyRot(){
  rot=coarse&&innerHeight>innerWidth;const el=document.documentElement;
  el.classList.toggle('rot',rot);el.classList.toggle('short',LH()<=520);
  el.style.setProperty('--W',LW()+'px');el.style.setProperty('--H',LH()+'px');el.style.setProperty('--VW',innerWidth+'px');
}
applyRot();
function applyQuality(){renderer.setPixelRatio(save.set.quality==='low'?1:Math.min(devicePixelRatio||1,coarse?1.5:2));renderer.setSize(LW(),LH());}
applyQuality();
const scene=new THREE.Scene();
scene.fog=new THREE.Fog(0xc3d9ea,60,330);
const camera=new THREE.PerspectiveCamera(64,LW()/LH(),0.5,720);
const hemi=new THREE.HemisphereLight(0xcfe6ff,0x7a8a60,1);scene.add(hemi);
const sunLight=new THREE.DirectionalLight(0xfff1d6,1);scene.add(sunLight);

const world=new THREE.Group();scene.add(world); /* tiles, junctions, traffic and pickups live here so a turn can rotate them */

/* ---- sky / sun / stars / far ground ---- */
const SKY_R=650,skyGeo=new THREE.SphereGeometry(SKY_R,32,24),skyPos=skyGeo.attributes.position;
const skyCol=new Float32Array(skyPos.count*3);skyGeo.setAttribute('color',new THREE.BufferAttribute(skyCol,3));
const skyMesh=new THREE.Mesh(skyGeo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,fog:false,depthWrite:false}));
skyMesh.renderOrder=-10;scene.add(skyMesh);
function applySky(stops){
  const c=new THREE.Color(),a=new THREE.Color(),b=new THREE.Color();
  for(let i=0;i<skyPos.count;i++){
    const t=Math.max(0,skyPos.getY(i)/SKY_R);let k=0;
    while(k<stops.length-2&&t>stops[k+1][0])k++;
    const f=Math.min(1,Math.max(0,(t-stops[k][0])/(stops[k+1][0]-stops[k][0])));
    a.setHex(stops[k][1]);b.setHex(stops[k+1][1]);c.copy(a).lerp(b,f);skyCol[i*3]=c.r;skyCol[i*3+1]=c.g;skyCol[i*3+2]=c.b;
  }
  skyGeo.attributes.color.needsUpdate=true;
}
const sunTex=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),g=x.createRadialGradient(128,128,0,128,128,128);
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.07,'rgba(255,255,255,1)');g.addColorStop(.1,'rgba(255,255,255,.8)');g.addColorStop(.28,'rgba(255,255,255,.22)');g.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle=g;x.fillRect(0,0,256,256);return new THREE.CanvasTexture(c);})();
const sunMat=new THREE.MeshBasicMaterial({map:sunTex,transparent:true,fog:false,depthWrite:false,blending:THREE.AdditiveBlending});
const sunMesh=new THREE.Mesh(new THREE.PlaneGeometry(300,300),sunMat);sunMesh.position.set(0,150,-540);scene.add(sunMesh);
const starMat=new THREE.PointsMaterial({color:0xffffff,size:1.8,sizeAttenuation:false,fog:false,transparent:true,opacity:0});
(function(){const N=500,sp=new Float32Array(N*3);
  for(let i=0;i<N;i++){const th=Math.random()*Math.PI*2,ph=Math.random()*1.25+0.12,r=600;sp[i*3]=Math.cos(th)*Math.sin(ph)*r;sp[i*3+1]=Math.cos(ph)*r;sp[i*3+2]=Math.sin(th)*Math.sin(ph)*r;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(sp,3));scene.add(new THREE.Points(g,starMat));})();
const farGround=new THREE.Mesh(new THREE.PlaneGeometry(1400,1400),new THREE.MeshBasicMaterial({color:0xc3d9ea,fog:false}));
farGround.rotation.x=-Math.PI/2;farGround.position.set(0,-0.3,-300);scene.add(farGround);

/* ---- themes (real-world lighting) ---- */
const THEMES={
 day:{sky:[[0,0xdbe9f4],[0.05,0xb4d6f2],[0.25,0x78b0e8],[0.6,0x4b8fda],[1,0x2d68b8]],fog:0xc3d9ea,fogN:60,fogF:330,hemiS:0xcfe6ff,hemiG:0x7a8a60,hemiI:.9,sunC:0xfff1d6,sunI:.85,sunPos:[-30,70,50],disc:0xfff3c8,discY:150,discS:1,stars:0,win:0,lamp:0,lampC:0xdddddd,ground:0x4b7237,road:0x3d4046,head:0,line:.3,sign:1,carLight:0},
 sunset:{sky:[[0,0xffc890],[0.05,0xff9a55],[0.2,0xd86a5a],[0.45,0x5a5a98],[1,0x1f2a5c]],fog:0xd89a78,fogN:50,fogF:310,hemiS:0xffd2a8,hemiG:0x4a3a38,hemiI:.8,sunC:0xff9a50,sunI:.95,sunPos:[-70,22,35],disc:0xffa860,discY:50,discS:1.15,stars:.15,win:.45,lamp:.6,lampC:0xffe2b4,ground:0x3d5230,road:0x34363c,head:.9,line:.25,sign:.85,carLight:.55},
 night:{sky:[[0,0x1d2a4a],[0.06,0x1a2a50],[0.3,0x0b1431],[1,0x02040c]],fog:0x0e172d,fogN:40,fogF:270,hemiS:0x5a70b0,hemiG:0x10151f,hemiI:.62,sunC:0x8aa4ff,sunI:.45,sunPos:[30,50,40],disc:0xe4ecff,discY:200,discS:.45,stars:1,win:.95,lamp:1,lampC:0xffd9a0,ground:0x13201a,road:0x1c1e24,head:1.9,line:.18,sign:.7,carLight:1}
};

/* ================= MATERIALS / GEOMETRY ================= */
const maxAniso=renderer.capabilities.getMaxAnisotropy();
const hash3=(x,y,z)=>{const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return s-Math.floor(s);};
const rnd=(a,b)=>a+Math.random()*(b-a);
const hex=h=>'#'+h.toString(16).padStart(6,'0');
function canvasTex(w,h,draw,rep){
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(8,maxAniso);if(rep)t.repeat.set(rep[0],rep[1]);return t;
}
function phong(color,shin){return new THREE.MeshPhongMaterial({color,shininess:shin||90,specular:0x666677});}
const radialTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);})();

/* environment map (painted sky + skyline) used for reflections on paint, glass and curtain-wall buildings */
const envCanvas=document.createElement('canvas');envCanvas.width=256;envCanvas.height=128;
const envTex=new THREE.CanvasTexture(envCanvas);envTex.mapping=THREE.EquirectangularReflectionMapping;
function updateEnv(T){
  const x=envCanvas.getContext('2d'),st=T.sky,g=x.createLinearGradient(0,0,0,128);
  g.addColorStop(0,hex(st[st.length-1][1]));g.addColorStop(.28,hex(st[2][1]));g.addColorStop(.48,hex(st[0][1]));g.addColorStop(.5,hex(T.ground));g.addColorStop(1,hex(T.road));
  x.fillStyle=g;x.fillRect(0,0,256,128);
  x.fillStyle='rgba(20,24,32,.5)';for(let i=0;i<26;i++){const w=5+Math.random()*10,h=6+Math.random()*22;x.fillRect(Math.random()*256,64-h,w,h);}
  const sg=x.createRadialGradient(150,40,0,150,40,28);sg.addColorStop(0,hex(T.disc));sg.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=sg;x.fillRect(100,0,100,90);
  envTex.needsUpdate=true;
}

const gcache={};
function bxs(w,h,l,ds){const k=w+','+h+','+l+','+ds;return gcache[k]||(gcache[k]=new THREE.BoxGeometry(w,h,l,1,1,ds));}
function bx(w,h,l){const k=w+','+h+','+l;return gcache[k]||(gcache[k]=new THREE.BoxGeometry(w,h,l));}
function tireGeo(r){const k='t'+r;return gcache[k]||(gcache[k]=new THREE.CylinderGeometry(r,r,.34,20).rotateZ(Math.PI/2));}
function rimGeo(r){const k='r'+r;return gcache[k]||(gcache[k]=new THREE.CylinderGeometry(r*.52,r*.52,.36,12).rotateZ(Math.PI/2));}
function hubGeo(r){const k='h'+r;return gcache[k]||(gcache[k]=new THREE.CylinderGeometry(r*.22,r*.22,.38,8).rotateZ(Math.PI/2));}
function archGeo(r){const k='a'+r;return gcache[k]||(gcache[k]=new THREE.CylinderGeometry(r+.08,r+.08,.2,18).rotateZ(Math.PI/2));}
const PLANE=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),FLAME=new THREE.ConeGeometry(0.2,1.4,8).rotateX(Math.PI/2);
const M={
 glass:new THREE.MeshPhongMaterial({color:0x0d1626,shininess:150,specular:0xbbddff,envMap:envTex,reflectivity:.55}),
 tire:new THREE.MeshPhongMaterial({color:0x0c0c10,shininess:10}),
 rim:new THREE.MeshPhongMaterial({color:0x9ea6b3,shininess:140,specular:0xffffff}),
 hub:new THREE.MeshPhongMaterial({color:0x2a2d33,shininess:40}),
 head:new THREE.MeshBasicMaterial({color:0xfff6dc}),
 tail:new THREE.MeshBasicMaterial({color:0xd8102a}),
 flame:new THREE.MeshBasicMaterial({color:0x59c8ff,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}),
 shadow:new THREE.MeshBasicMaterial({color:0x000000,map:radialTex,transparent:true,opacity:.55,depthWrite:false}),
 dark:new THREE.MeshPhongMaterial({color:0x141518,shininess:30}),
 chrome:new THREE.MeshPhongMaterial({color:0xd8dde6,shininess:160,specular:0xffffff,envMap:envTex,reflectivity:.6}),
 seam:new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.45}),
 plate:new THREE.MeshPhongMaterial({color:0xf2f2ea,shininess:30}),
 taxi:new THREE.MeshBasicMaterial({color:0xfff2b0}),
 white:new THREE.MeshPhongMaterial({color:0xf4f4f4,shininess:60})
};
const beamTex=canvasTex(64,128,(x,w,h)=>{const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(255,255,255,.95)');x.fillStyle=g;x.fillRect(0,0,w,h);
  x.globalCompositeOperation='destination-in';const gh=x.createLinearGradient(0,0,w,0);gh.addColorStop(0,'rgba(0,0,0,0)');gh.addColorStop(.5,'rgba(0,0,0,1)');gh.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=gh;x.fillRect(0,0,w,h);});
const addMat=(color,map,op)=>new THREE.MeshBasicMaterial({color,map,transparent:true,opacity:op,blending:THREE.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
const LM={tailGlow:addMat(0xff2030,radialTex,.95),headGlow:addMat(0xfff2c8,radialTex,.9),tailPool:addMat(0xff1a2a,beamTex,.5),headBeam:addMat(0xfff0c0,beamTex,.4)};
const GLOWQ=new THREE.PlaneGeometry(1,1);
M.amber=new THREE.MeshBasicMaterial({color:0xffa030});
/* glowing head / tail lights + light pools on the road (visible at sunset and night) */
function addCarLights(g,W,L,tailY,headY,tailX,headX,tw,pw){
  const tails=[];
  [-1,1].forEach(s=>{
    const tg=new THREE.Mesh(GLOWQ,LM.tailGlow);tg.position.set(s*tailX,tailY,L/2+.11);tg.renderOrder=3;tg.scale.set(1.3,.8,1);g.add(tg);tails.push(tg);
    const hg=new THREE.Mesh(GLOWQ,LM.headGlow);hg.position.set(s*headX,headY,-L/2-.11);hg.renderOrder=3;hg.rotation.y=Math.PI;hg.scale.set(1.2,.8,1);g.add(hg);
  });
  const pool=new THREE.Mesh(PLANE,LM.tailPool);pool.renderOrder=2;pool.position.set(0,.05,L/2+2.2);pool.rotation.y=Math.PI;pool.scale.set(W*1.2,1,4.4);g.add(pool);
  const beam=new THREE.Mesh(PLANE,LM.headBeam);beam.renderOrder=2;beam.position.set(0,.06,-L/2-9);beam.scale.set(W*1.9,1,18);g.add(beam);
  g.userData.tailGlows=tails;
}
function carPaint(color){const m=new THREE.MeshPhongMaterial({color,shininess:130,specular:0x999999,envMap:envTex,reflectivity:.3});return m;}
const paintCache={};
function paint(color){return paintCache[color]||(paintCache[color]=carPaint(color));}

/* extrude a 2D side profile [[z,y],...] across the car's width (gives sloped hoods, windscreens, rounded edges) */
function profGeo(pts,width,bev){
  bev=bev===undefined?.06:bev;
  const sh=new THREE.Shape();pts.forEach((p,i)=>i?sh.lineTo(p[0],p[1]):sh.moveTo(p[0],p[1]));sh.closePath();
  const geo=new THREE.ExtrudeGeometry(sh,{depth:Math.max(.01,width-2*bev),bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelOffset:-bev,bevelSegments:2,curveSegments:1,steps:1});
  geo.rotateY(-Math.PI/2);geo.computeBoundingBox();const bb=geo.boundingBox;geo.translate(-(bb.min.x+bb.max.x)/2,0,0);return geo;
}
/* merge many parts into one vertex-coloured geometry (one draw call per tree / tile) */
const dummy=new THREE.Object3D();
function mat4(x,y,z,ry,sx,sy,sz){dummy.position.set(x,y,z);dummy.rotation.set(0,ry||0,0);dummy.scale.set(sx||1,sy||1,sz||1);dummy.updateMatrix();return dummy.matrix.clone();}
function mergeParts(parts){
  const P=[],N=[],C=[];
  parts.forEach(p=>{
    const g=p.geo.index?p.geo.toNonIndexed():p.geo.clone();
    if(p.disp){const a=g.attributes.position,v=new THREE.Vector3();for(let i=0;i<a.count;i++){v.set(a.getX(i),a.getY(i),a.getZ(i));const d=(hash3(v.x,v.y,v.z)-.5)*2*p.disp;v.addScaledVector(v.clone().normalize(),d);a.setXYZ(i,v.x,v.y,v.z);}}
    g.applyMatrix4(p.m);
    const pa=g.attributes.position,na=g.attributes.normal,c=new THREE.Color(p.color);
    for(let i=0;i<pa.count;i++){
      P.push(pa.getX(i),pa.getY(i),pa.getZ(i));N.push(na.getX(i),na.getY(i),na.getZ(i));
      const h=hash3(pa.getX(i)*3.1,pa.getY(i)*3.1,pa.getZ(i)*3.1),k=1+(h-.5)*(p.jit||0)+(p.grad||0)*na.getY(i);
      C.push(c.r*k,c.g*k,c.b*k);
    }
  });
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
  return geo;
}

/* ================= CARS ================= */
const PAINTS=[['Racing Red',0xc8102e],['Pacific Blue',0x1f5fbf],['Pearl White',0xf0f0ec],['Obsidian Black',0x17181c],['Silver Metallic',0xaeb4bb],['Sunflower Yellow',0xf2b705],['Burnt Orange',0xe0571b],['British Green',0x1f5e3b]];
/* cab = [windscreen base z, roof front z, roof rear z, rear glass base z, roof height]; z<0 is the front of the car */
const CARS=[
 {id:'falcon',name:'Falcon GT',cls:'Sports Coupe',price:0,stats:[3,3,3],top:1,lat:15,drain:.26,def:0xc8102e,
  L:4.4,W:1.9,yb:.24,yh:.8,yr:.88,cab:[-.7,-.1,.95,1.6,1.3],wz:[-1.35,1.4],wr:.42,wing:true,nob:true},
 {id:'metro',name:'Metro Compact',cls:'Hatchback',price:100,stats:[2,5,3],top:.92,lat:19,drain:.26,def:0x1f5fbf,
  L:3.8,W:1.76,yb:.26,yh:.86,yr:.95,cab:[-.85,-.2,1.5,1.86,1.58],wz:[-1.2,1.2],wr:.36},
 {id:'bruiser',name:'Bruiser V8',cls:'Muscle Car',price:250,stats:[4,2,3],top:1.08,lat:12.5,drain:.26,def:0x17181c,
  L:4.8,W:2.04,yb:.26,yh:1.0,yr:1.02,cab:[-.45,.2,1.1,1.55,1.42],wz:[-1.6,1.55],wr:.46,scoop:true,stripe:true},
 {id:'apex',name:'Apex R',cls:'Supercar',price:500,stats:[5,4,4],top:1.18,lat:16.5,drain:.2,def:0xf2b705,
  L:4.5,W:2.05,yb:.2,yh:.64,yr:.78,cab:[-.6,.05,.75,1.5,1.12],wz:[-1.45,1.4],wr:.4,wing:true,splitter:true,nob:true},
 {id:'rally',name:'Rally Z',cls:'Hot Hatch',price:300,stats:[3,5,3],top:1.04,lat:18,drain:.24,def:0x1f5fbf,
  L:3.9,W:1.82,yb:.28,yh:.9,yr:1.05,cab:[-.9,-.3,1.35,1.95,1.5],wz:[-1.2,1.25],wr:.4,wing:true,stripe:true},
 {id:'terra',name:'Terra X',cls:'Off-Roader',price:400,stats:[3,3,5],top:1.0,lat:13.5,drain:.17,def:0x4f6b3a,
  L:4.5,W:2.0,yb:.42,yh:1.12,yr:1.25,cab:[-1,-.4,1.9,2.2,1.98],wz:[-1.4,1.4],wr:.54,rack:true},
 {id:'phantom',name:'Phantom GT',cls:'Grand Tourer',price:650,stats:[5,3,4],top:1.2,lat:14,drain:.22,def:0x20252b,
  L:4.9,W:1.98,yb:.2,yh:.74,yr:.88,cab:[-.55,0,1.0,1.7,1.3],wz:[-1.55,1.5],wr:.42,nob:true,splitter:true},
 {id:'volt',name:'Volt One',cls:'Electric Hypercar',price:900,stats:[5,5,5],top:1.28,lat:17.5,drain:.16,def:0x3ab0ff,
  L:4.4,W:2.05,yb:.18,yh:.6,yr:.76,cab:[-.5,.1,.7,1.4,1.05],wz:[-1.4,1.35],wr:.4,wing:true,splitter:true,nob:true}
];
const EXTRA=[
 {id:'sedan',L:4.7,W:1.82,yb:.26,yh:.9,yr:.95,cab:[-.8,-.05,1.0,1.75,1.45],wz:[-1.45,1.45],wr:.38},
 {id:'taxi',L:4.7,W:1.82,yb:.26,yh:.9,yr:.95,cab:[-.8,-.05,1.0,1.75,1.45],wz:[-1.45,1.45],wr:.38,taxi:true},
 {id:'suv',L:4.6,W:1.95,yb:.32,yh:1.08,yr:1.15,cab:[-.95,-.4,1.85,2.15,1.85],wz:[-1.4,1.4],wr:.46,rack:true},
 {id:'pickup',L:5.2,W:1.98,yb:.32,yh:1.1,yr:1.12,cab:[-1.15,-.55,.4,.62,1.9],wz:[-1.65,1.6],wr:.47,
  lower:[[-2.6,.32],[2.6,.32],[2.6,1.05],[.62,1.05],[.62,1.12],[-1.15,1.1],[-2.15,1.02],[-2.6,.86]],bed:{z0:.7,z1:2.6,y:1.05,h:.4}},
 {id:'hatch',L:3.9,W:1.76,yb:.26,yh:.88,yr:.98,cab:[-.9,-.3,1.45,1.92,1.55],wz:[-1.2,1.2],wr:.37},
 {id:'van',L:5.2,W:1.95,yb:.3,yh:1.18,yr:1.22,cab:[-1.6,-1.15,2.3,2.58,2.1],wz:[-1.6,1.65],wr:.43,rack:true}
];
[...CARS,...EXTRA].forEach(c=>{c.hw=c.W/2;c.hl=c.L/2;});
const TRAFFIC_MODELS=[EXTRA[4],EXTRA[4],EXTRA[5],EXTRA[0],EXTRA[0],EXTRA[0],EXTRA[2],EXTRA[2],EXTRA[3],EXTRA[1],CARS[0],CARS[1],CARS[2],CARS[3]];
const carById=id=>CARS.find(c=>c.id===id)||CARS[0];
function addWheels(g,pts,wr){
  g.userData.wheels=[];g.userData.wr=wr;
  pts.forEach(([x,z])=>{const w=new THREE.Group();
    w.add(new THREE.Mesh(tireGeo(wr),M.tire),new THREE.Mesh(rimGeo(wr),M.rim),new THREE.Mesh(hubGeo(wr),M.hub));
    w.position.set(x,wr,z);g.add(w);g.userData.wheels.push(w);});
}
const specGeo={};
function makeCar(spec,color,isPlayer){
  const g=new THREE.Group(),mat=isPlayer?carPaint(color):paint(color);
  const add=(geo,m,x,y,z)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);g.add(o);return o;};
  const L=spec.L,W=spec.W,yb=spec.yb,yh=spec.yh,yr=spec.yr,cs=spec.cab[0],rs=spec.cab[1],re=spec.cab[2],ce=spec.cab[3],ry=spec.cab[4],cw=W*.84;
  if(!specGeo[spec.id]){
    const lower=spec.lower||[[-L/2,yb],[L/2,yb],[L/2,yr-.06],[ce,yr],[cs,yh],[-L/2+.45,yh-.03],[-L/2,yh-.22]];
    specGeo[spec.id]={body:profGeo(lower,W,.07),glass:profGeo([[cs,yh],[rs,ry],[re,ry],[ce,yr]],cw,.04),
      roof:profGeo([[rs-.12,ry-.1],[rs+.02,ry+.015],[re-.02,ry+.015],[re+.12,ry-.1]],cw+.02,.015)};
  }
  const sg=specGeo[spec.id];
  add(sg.body,mat,0,0,0);add(sg.glass,M.glass,0,0,0);add(sg.roof,mat,0,0,0);
  if(!spec.nob)add(bx(cw+.05,ry-yh-.04,.09),mat,0,(yh+ry)/2,(rs+re)/2);
  add(bx(W-.4,.1,L-.8),M.dark,0,yb+.02,0);
  /* bumpers, plate, lights, exhaust */
  add(bx(W-.04,.22,.16),M.dark,0,yb+.13,-L/2+.02);add(bx(W-.04,.22,.16),M.dark,0,yb+.13,L/2-.02);
  [-1,1].forEach(s=>add(bx(.42,.11,.05),M.tail,s*(W/2-.34),yr-.2,L/2+.005));
  add(bx(.52,.14,.02),M.plate,0,yb+.42,L/2+.012);
  [-1,1].forEach(s=>{const e=add(new THREE.CylinderGeometry(.06,.06,.14,10).rotateX(Math.PI/2),M.chrome,s*W*.3,yb+.1,L/2+.04);});
  /* wheels + arches */
  const wx=W/2-.13,pts=[];spec.wz.forEach(z=>{pts.push([-wx,z],[wx,z]);});addWheels(g,pts,spec.wr);
  spec.wz.forEach(z=>[-1,1].forEach(s=>add(archGeo(spec.wr),M.dark,s*(W/2-.09),spec.wr,z)));
  /* side details: door shut-lines + mirrors */
  [-1,1].forEach(s=>{
    [cs+.3,(rs+re)/2,ce-.25].forEach(z=>add(bx(.02,yr-yb-.38,.016),M.seam,s*(W/2+.003),(yb+.22+yr)/2,z));
    const mr=add(bx(.1,.09,.17),mat,s*(cw/2+.07),yh+.14,cs+.28);
  });
  if(spec.wing){add(bx(W-.1,.05,.45),mat,0,yr+.3,L/2-.4);[-.6,.6].forEach(x=>add(bx(.07,.3,.1),M.dark,x,yr+.15,L/2-.4));}
  if(spec.scoop)add(bx(.6,.1,.8),M.dark,0,yh+.04,-L/2+1.2);
  if(spec.stripe){[-.22,.22].forEach(x=>{
    add(bx(.2,.01,(cs+.2)-(-L/2+.5)),M.white,x,yh+.006,((cs+.2)+(-L/2+.5))/2);
    add(bx(.2,.01,re-rs),M.white,x,ry+.026,(rs+re)/2);
    add(bx(.2,.01,L/2-.05-ce),M.white,x,yr+.006,(ce+L/2-.05)/2);});}
  if(spec.splitter)add(bx(W+.1,.05,.35),M.dark,0,yb-.02,-L/2-.1);
  if(spec.taxi){add(bx(.55,.17,.24),M.taxi,0,ry+.1,(rs+re)/2);}
  if(spec.rack){[-1,1].forEach(s=>add(bx(.05,.05,re-rs-.2),M.dark,s*(cw/2-.1),ry+.07,(rs+re)/2));[0,.5,1].forEach(k=>add(bx(cw-.1,.04,.05),M.dark,0,ry+.07,rs+.2+k*(re-rs-.4)));}
  if(spec.bed){const b=spec.bed,bl=b.z1-b.z0,bz=(b.z0+b.z1)/2;
    [-1,1].forEach(s=>add(bx(.07,b.h,bl),mat,s*(W/2-.05),b.y+b.h/2,bz));
    add(bx(W-.1,b.h,.07),mat,0,b.y+b.h/2,b.z0);add(bx(W-.1,b.h,.07),mat,0,b.y+b.h/2,b.z1-.03);
    add(bx(W-.2,.02,bl-.1),M.dark,0,b.y+.015,bz);}
  addCarLights(g,W,L,yr-.2,yh-.3,W/2-.34,W/2-.4);
  const sh=add(PLANE,M.shadow,0,.04,0);sh.scale.set(W+.9,1,L+1.1);sh.renderOrder=1;
  g.userData.hw=spec.hw;g.userData.hl=spec.hl;
  if(isPlayer){
    [-1,1].forEach(s=>{add(bx(.5,.12,.06),M.head,s*(W/2-.4),yh-.3,-L/2-.005);add(bx(.34,.04,.06),M.head,s*(W/2-.4),yh-.2,-L/2-.005);});
    add(bx(W*.4,.14,.05),M.dark,0,yh-.3,-L/2-.005);
    g.userData.flames=[-.55,.55].map(x=>{const f=add(FLAME,M.flame,x,.5,L/2+.75);f.visible=false;return f;});
    const spot=new THREE.SpotLight(0xfff0d0,THEMES[save.set.tod].head,80,0.5,0.6,1);spot.position.set(0,1,-1.5);spot.target.position.set(0,0,-30);g.add(spot,spot.target);
    g.userData.spot=spot;g.userData.paint=mat;g.userData.bl=L;
  }
  return g;
}

/* ---- articulated truck ---- */
const trailerSide=canvasTex(512,256,(x,w,h)=>{x.fillStyle='#f3f4f5';x.fillRect(0,0,w,h);for(let i=0;i<w;i+=9){x.fillStyle='rgba(0,0,0,.08)';x.fillRect(i,0,2,h);x.fillStyle='rgba(255,255,255,.5)';x.fillRect(i+2,0,1,h);}
  x.fillStyle='#1f5fbf';x.fillRect(0,170,w,26);x.fillStyle='#f2b705';x.fillRect(0,198,w,8);x.fillStyle='#8d949c';x.fillRect(0,0,w,10);x.fillRect(0,236,w,20);});
const trailerBack=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#dfe2e5';x.fillRect(0,0,w,h);x.fillStyle='#9aa1a8';x.fillRect(w/2-2,0,4,h);for(let i=0;i<2;i++)for(let k=0;k<3;k++){x.fillStyle='#555a60';x.fillRect(20+i*128,40+k*70,88,6);}x.fillStyle='#8d949c';x.fillRect(0,236,w,20);});
const trailerMats=[new THREE.MeshPhongMaterial({map:trailerSide,shininess:25}),new THREE.MeshPhongMaterial({map:trailerSide,shininess:25}),new THREE.MeshPhongMaterial({color:0xcfd3d7}),M.dark,new THREE.MeshPhongMaterial({map:trailerBack}),new THREE.MeshPhongMaterial({color:0xe6e8ea})];
let cabGeo=null,cabGlass=null;
function makeTruck(color){
  const g=new THREE.Group(),add=(geo,m,x,y,z)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);g.add(o);return o;},cm=paint(color);
  add(bx(2.4,2.5,4.7),trailerMats,0,1.85,.9);
  if(!cabGeo){cabGeo=profGeo([[-3.2,.55],[-1.5,.55],[-1.5,3.0],[-2.45,3.0],[-3.0,2.6],[-3.2,2.35]],2.3,.08);}
  add(cabGeo,cm,0,0,0);
  add(bx(2.0,.85,.05),M.glass,0,2.05,-3.18).rotation.x=0;
  [-1,1].forEach(s=>{add(bx(.04,.75,1.0),M.glass,s*1.16,2.1,-2.55);add(bx(.1,.5,.14),M.dark,s*1.3,2.25,-2.95);
    add(bx(.5,.16,.05),M.head,s*.8,1.15,-3.2);add(bx(.16,.1,.05),M.amber,s*1.05,1.55,-3.2);
    add(bx(.5,.18,.05),M.tail,s*.82,.95,3.26);add(new THREE.CylinderGeometry(.09,.09,1.7,8),M.chrome,s*1.0,2.9,-1.65);});
  add(bx(1.4,.7,.05),M.dark,0,1.1,-3.2);add(bx(2.34,.3,.22),M.dark,0,.62,-3.18);add(bx(2.0,.45,.12),M.dark,0,.75,3.3);
  add(bx(2.2,.35,4.4),M.dark,0,.62,.9);
  addWheels(g,[[-1.08,-2.4],[1.08,-2.4],[-1.08,1.5],[1.08,1.5],[-1.08,2.75],[1.08,2.75]],.46);
  addCarLights(g,2.4,6.4,.95,1.15,.82,.8);
  const sh=add(PLANE,M.shadow,0,.04,.3);sh.scale.set(3.2,1,7.8);sh.renderOrder=1;
  g.userData.isTruck=true;g.userData.hw=1.2;g.userData.hl=3.2;return g;
}

/* ================= WORLD TILES ================= */
const TILE_L=50,TILES=8,LANES=[-4.2,0,4.2],LIM=5.2;
const gTex=Math.min(8,maxAniso);
const asphaltTex=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#e8e8e8';x.fillRect(0,0,w,h);
  for(let i=0;i<5000;i++){const v=200+Math.random()*55|0;x.fillStyle='rgba('+v+','+v+','+v+',.35)';x.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*1.5,1+Math.random()*1.5);}
  for(let i=0;i<1500;i++){x.fillStyle='rgba(60,60,60,.18)';x.fillRect(Math.random()*w,Math.random()*h,1,1);}
  x.strokeStyle='rgba(40,40,40,.22)';x.lineWidth=1;for(let i=0;i<4;i++){x.beginPath();let px=Math.random()*w,py=Math.random()*h;x.moveTo(px,py);for(let k=0;k<6;k++){px+=rnd(-14,14);py+=rnd(6,18);x.lineTo(px,py);}x.stroke();}},[2,7]);
const grassTex=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#e6e6e6';x.fillRect(0,0,w,h);
  for(let i=0;i<9000;i++){const v=185+Math.random()*70|0;x.fillStyle='rgba('+v+','+(v+Math.random()*10|0)+','+(v-20)+',.5)';x.fillRect(Math.random()*w,Math.random()*h,1,2+Math.random()*2);}},[20,2.5]);
const roadMat=new THREE.MeshPhongMaterial({color:0x3d4046,map:asphaltTex,shininess:30,specular:0x333333});
const groundMat=new THREE.MeshPhongMaterial({color:0x4b7237,map:grassTex,shininess:3});
const infraMat=new THREE.MeshPhongMaterial({vertexColors:true,shininess:25});
const lineVMat=new THREE.MeshBasicMaterial({vertexColors:true});
const lampMat=new THREE.MeshBasicMaterial({color:0xdddddd});
const lampGlowMat=new THREE.MeshBasicMaterial({color:0xffd9a0,map:radialTex,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false});
const bldMats=[],lampGlows=[],signMats=[];

/* ---- trees: merged, vertex-coloured, several species ---- */
const treeMat=new THREE.MeshPhongMaterial({vertexColors:true,shininess:6,specular:0x111111});
const ico=(r,d)=>new THREE.IcosahedronGeometry(r,d);
const GREENS=[0x3f7d34,0x4a8a3a,0x356b2f,0x5a9444],GREENS2=[0x2f6b35,0x3a7a3a,0x44803a],AUTUMN=[0xc9772e,0xb8892f,0xd08a2e,0xa8602a];
const SHADOW_DISC=r=>new THREE.CircleGeometry(r,14).rotateX(-Math.PI/2);
function buildDeciduous(palette,big){
  const parts=[{geo:new THREE.CylinderGeometry(.17,.3,2.8,7),m:mat4(0,1.4,0),color:0x5b4630,jit:.3,grad:0},
    {geo:new THREE.CylinderGeometry(.07,.12,1.6,5),m:(()=>{dummy.position.set(.5,3.0,0);dummy.rotation.set(0,0,-.7);dummy.scale.set(1,1,1);dummy.updateMatrix();return dummy.matrix.clone();})(),color:0x5b4630,jit:.2,grad:0},
    {geo:SHADOW_DISC(2.5),m:mat4(0,.03,0),color:0x1b2d15}];
  const n=big?7:5;
  for(let k=0;k<n;k++){const a=Math.random()*6.28,r=rnd(0,1.25)*(big?1.15:1),y=rnd(3.0,4.6)+(k===0?.7:0),s=rnd(1,1.6)*(big?1.15:1);
    parts.push({geo:ico(s,1),m:mat4(Math.cos(a)*r,y,Math.sin(a)*r),color:palette[(Math.random()*palette.length)|0],jit:.3,grad:.35,disp:s*.17});}
  return mergeParts(parts);
}
function buildPine(){
  const parts=[{geo:new THREE.CylinderGeometry(.14,.24,2.2,7),m:mat4(0,1.1,0),color:0x4e3b2a,jit:.2},{geo:SHADOW_DISC(2),m:mat4(0,.03,0),color:0x1b2d15}];
  const cols=[0x24512c,0x2b5e33,0x1f4a28];
  for(let k=0;k<5;k++){const r=1.75-k*.3;parts.push({geo:new THREE.ConeGeometry(r,1.9,10),m:mat4(0,1.9+k*1.05,0,rnd(0,6)),color:cols[(Math.random()*3)|0],jit:.3,grad:.4});}
  return mergeParts(parts);
}
function buildCypress(){
  return mergeParts([{geo:new THREE.CylinderGeometry(.1,.18,1.2,6),m:mat4(0,.6,0),color:0x4e3b2a},{geo:SHADOW_DISC(1.3),m:mat4(0,.03,0),color:0x1b2d15},
    {geo:ico(1,1),m:mat4(0,3.4,0,0,.8,2.6,.8),color:0x2d5a2a,jit:.3,grad:.35,disp:.13},{geo:ico(1,1),m:mat4(.1,1.9,0,0,.75,1.5,.75),color:0x2a5528,jit:.3,grad:.3,disp:.12}]);
}
function buildBush(){
  const parts=[];for(let k=0;k<4;k++)parts.push({geo:ico(rnd(.55,.85),1),m:mat4(rnd(-.7,.7),.5,rnd(-.5,.5)),color:GREENS[(Math.random()*4)|0],jit:.3,grad:.35,disp:.1});
  return mergeParts(parts);
}
const TREES={dec:[buildDeciduous(GREENS,false),buildDeciduous(GREENS2,true),buildDeciduous(GREENS,true)],aut:[buildDeciduous(AUTUMN,false)],pine:[buildPine(),buildPine()],cyp:[buildCypress(),buildCypress()],bush:[buildBush(),buildBush(),buildBush()]};
const pickOf=a=>a[(Math.random()*a.length)|0];

/* ---- buildings: three facade styles with real floor / bay proportions ---- */
const BAY=1.6,FLOOR=3.2,TW=BAY*8,TH=FLOOR*8;
function speckle(x,w,h,n){for(let i=0;i<n;i++){const v=Math.random()<.5?0:255;x.fillStyle='rgba('+v+','+v+','+v+',.05)';x.fillRect(Math.random()*w,Math.random()*h,2,2);}}
const LIT=['#ffd88a','#ffe9b8','#bfe3ff','#ffc890'];
function facade(style){
  const c1=document.createElement('canvas'),c2=document.createElement('canvas');c1.width=c1.height=c2.width=c2.height=256;
  const x=c1.getContext('2d'),e=c2.getContext('2d');e.fillStyle='#000';e.fillRect(0,0,256,256);
  const lit=(cx,cy,w,h)=>{if(Math.random()<.45){e.fillStyle=LIT[(Math.random()*4)|0];e.globalAlpha=.65+Math.random()*.35;e.fillRect(cx,cy,w,h);e.globalAlpha=1;}};
  if(style===0){ /* glass curtain wall */
    x.fillStyle='#c4d2da';x.fillRect(0,0,256,256);
    const tones=[['#4d7a9c','#a3c9de'],['#3f6b86','#8fb8c9'],['#5a7f9a','#b7d0de']];
    for(let r=0;r<8;r++)for(let q=0;q<8;q++){const t=tones[(Math.random()*3)|0],g=x.createLinearGradient(0,r*32,0,r*32+32);g.addColorStop(0,t[0]);g.addColorStop(1,t[1]);x.fillStyle=g;x.fillRect(q*32+2,r*32+2,28,28);lit(q*32+3,r*32+3,26,26);}
  }else if(style===1){ /* office with ribbon windows */
    x.fillStyle='#dcd9d2';x.fillRect(0,0,256,256);
    for(let r=0;r<8;r++){const g=x.createLinearGradient(0,r*32+7,0,r*32+25);g.addColorStop(0,'#2f4152');g.addColorStop(1,'#5d7488');x.fillStyle=g;x.fillRect(0,r*32+7,256,18);
      x.fillStyle='#bdb9b0';x.fillRect(0,r*32+26,256,2);
      for(let q=0;q<8;q++){x.fillStyle='#dcd9d2';x.fillRect(q*32-1,r*32+7,3,18);lit(q*32+2,r*32+8,28,16);}}
  }else{ /* residential with sills and balconies */
    x.fillStyle='#ffffff';x.fillRect(0,0,256,256);
    for(let r=0;r<8;r++)for(let q=0;q<8;q++){const cx=q*32,cy=r*32;
      x.fillStyle='#2b3138';x.fillRect(cx+8,cy+6,16,18);x.fillStyle='#4c6178';x.fillRect(cx+9,cy+7,14,16);x.fillStyle='#2b3138';x.fillRect(cx+15,cy+7,2,16);
      x.fillStyle='#ece8df';x.fillRect(cx+6,cy+24,20,3);
      if(Math.random()<.22){x.fillStyle='#d9d3c7';x.fillRect(cx+2,cy+27,28,4);x.fillStyle='#4a4f56';x.fillRect(cx+2,cy+22,28,1);}
      lit(cx+9,cy+7,14,16);}
  }
  speckle(x,256,256,900);
  const mk=c=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(8,maxAniso);return t;};
  return[mk(c1),mk(c2)];
}
const FACADES=[facade(0),facade(1),facade(2)];
const TINTS=[[0xffffff,0xe3eef4,0xdfe9e2],[0xe8e5de,0xd5d9dc,0xe3d6c0,0xcdd3d8],[0xc87a58,0xb86a4a,0xd08a63,0xa9694f,0xe3d6bd]];
const facadeCache={};
function facadeMat(style,tint){
  const k=style+'_'+tint;if(facadeCache[k])return facadeCache[k];
  const f=FACADES[style],glassy=style===0;
  const m=new THREE.MeshPhongMaterial({color:tint,map:f[0],emissive:0xffffff,emissiveMap:f[1],emissiveIntensity:0,shininess:glassy?100:18,specular:glassy?0x8899aa:0x222222,envMap:glassy?envTex:null,reflectivity:glassy?.35:0});
  bldMats.push(m);return facadeCache[k]=m;
}
const roofMat=new THREE.MeshPhongMaterial({color:0x4d5156,shininess:5});
function buildingMesh(w,floors,d,fm){
  const h=floors*FLOOR,geo=new THREE.BoxGeometry(w,h,d),uv=geo.attributes.uv,fw=[d,d,0,0,w,w];
  for(let f=0;f<6;f++){if(f===2||f===3)continue;for(let i=0;i<4;i++){const k=f*4+i;uv.setXY(k,uv.getX(k)*fw[f]/TW,uv.getY(k)*h/TH);}}
  uv.needsUpdate=true;return new THREE.Mesh(geo,[fm,fm,roofMat,roofMat,fm,fm]);
}
const gearMat=new THREE.MeshPhongMaterial({vertexColors:true,shininess:20});
function roofGear(parts,x,y,z,w,d,tall){
  const n=1+((Math.random()*3)|0);
  for(let k=0;k<n;k++)parts.push({geo:bx(rnd(1.4,2.6),rnd(.8,1.4),rnd(1.4,2.6)),m:mat4(x+rnd(-w/2+2,w/2-2),y+.5,z+rnd(-d/2+2,d/2-2)),color:0x9aa0a6,jit:.2});
  if(Math.random()<.5)parts.push({geo:new THREE.CylinderGeometry(1.1,1.1,2.2,10),m:mat4(x+rnd(-w/4,w/4),y+1.1,z+rnd(-d/4,d/4)),color:0x7a5a40,jit:.25});
  if(tall){parts.push({geo:new THREE.CylinderGeometry(.07,.1,rnd(6,11),5),m:mat4(x,y+4,z),color:0x8a9096});parts.push({geo:bx(.3,.3,.3),m:mat4(x,y+9.5,z),color:0xff2a2a});}
}

/* ---- signs, banners and billboards ---- */
function rr(x,px,py,w,h,r){x.beginPath();x.moveTo(px+r,py);x.arcTo(px+w,py,px+w,py+h,r);x.arcTo(px+w,py+h,px,py+h,r);x.arcTo(px,py+h,px,py,r);x.arcTo(px,py,px+w,py,r);x.closePath();}
function cta(x,txt,px,py,bg,fg){x.font='bold 34px Arial';const w=x.measureText(txt).width+56;rr(x,px,py,w,64,32);x.fillStyle=bg;x.fill();x.fillStyle=fg;x.fillText(txt,px+28,py+43);}
function signTex(l1,l2,arrow,bg){return canvasTex(512,160,(x,w,h)=>{x.fillStyle=bg||'#0b6b3a';x.fillRect(0,0,w,h);x.strokeStyle='#fff';x.lineWidth=6;x.strokeRect(8,8,w-16,h-16);
  x.fillStyle='#fff';x.font='bold 54px Arial,sans-serif';x.fillText(l1,34,76);x.font='bold 34px Arial,sans-serif';x.fillText(l2,34,128);
  x.beginPath();if(arrow==='up'){x.moveTo(440,40);x.lineTo(480,86);x.lineTo(456,86);x.lineTo(456,122);x.lineTo(424,122);x.lineTo(424,86);x.lineTo(400,86);}else{x.moveTo(400,100);x.lineTo(450,100);x.lineTo(450,124);x.lineTo(490,84);x.lineTo(450,44);x.lineTo(450,68);x.lineTo(400,68);}x.closePath();x.fill();});}
const SIGNS=[signTex('DOWNTOWN','12 km','up'),signTex('EXIT 14','Airport \u2022 next right','arrow'),signTex('REST AREA','5 km \u2022 Fuel \u2022 Food','up','#0a4ea3'),
  signTex('RIVERSIDE','28 km','up'),signTex('NATIONAL PARK','20 km','arrow','#6b3e1a'),signTex('TOLL PLAZA','2 km \u2022 keep right','arrow','#0a4ea3')];
function roadSignTex(kind,val){return canvasTex(256,256,(x,w,h)=>{x.clearRect(0,0,w,h);x.textAlign='center';x.textBaseline='middle';
  if(kind==='speed'){x.fillStyle='#fff';x.beginPath();x.arc(128,128,122,0,7);x.fill();x.strokeStyle='#d01020';x.lineWidth=24;x.beginPath();x.arc(128,128,100,0,7);x.stroke();x.fillStyle='#111';x.font='bold 112px Arial';x.fillText(val,128,138);}
  else if(kind==='curve'){x.fillStyle='#ffd400';x.beginPath();x.moveTo(128,6);x.lineTo(250,128);x.lineTo(128,250);x.lineTo(6,128);x.closePath();x.fill();x.strokeStyle='#111';x.lineWidth=10;x.lineJoin='round';x.stroke();
    x.lineWidth=20;x.lineCap='round';x.beginPath();x.moveTo(108,196);x.lineTo(108,146);x.quadraticCurveTo(108,104,150,96);x.stroke();x.fillStyle='#111';x.beginPath();x.moveTo(142,66);x.lineTo(192,96);x.lineTo(142,126);x.closePath();x.fill();}
  else{x.fillStyle=kind==='rest'?'#0a4ea3':'#0b6b3a';rr(x,8,52,240,152,20);x.fill();x.strokeStyle='#fff';x.lineWidth=7;rr(x,16,60,224,136,14);x.stroke();x.fillStyle='#fff';x.font='bold 58px Arial';x.fillText(kind==='rest'?'REST':'EXIT 14',128,106);x.font='bold 38px Arial';x.fillText(kind==='rest'?'2 km':'1 km',128,160);}
});}
const ROADSIGNS=[roadSignTex('speed','80'),roadSignTex('speed','60'),roadSignTex('speed','100'),roadSignTex('curve'),roadSignTex('exit'),roadSignTex('rest')];

/* nine banners: your 4 pictures (js/ads.js) + 5 drawn ones */
function adCanvas(draw){return canvasTex(1024,576,(x,w,h)=>{x.textBaseline='alphabetic';draw(x,w,h);});}
const GEN_ADS=[
 adCanvas((x,w,h)=>{const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,'#ffb347');g.addColorStop(1,'#d9482b');x.fillStyle=g;x.fillRect(0,0,w,h);
  x.fillStyle='rgba(255,255,255,.1)';x.beginPath();x.arc(820,230,270,0,7);x.fill();
  x.fillStyle='#fff';rr(x,700,250,200,190,36);x.fill();x.lineWidth=22;x.strokeStyle='#fff';x.beginPath();x.arc(915,340,52,-1.2,1.2);x.stroke();x.fillStyle='#8a3b1c';x.fillRect(700,250,200,26);
  x.strokeStyle='rgba(255,255,255,.85)';x.lineWidth=10;x.lineCap='round';[740,800,860].forEach((px,i)=>{x.beginPath();x.moveTo(px,222);x.bezierCurveTo(px-30,190,px+30,160,px,124-i*10);x.stroke();});
  x.fillStyle='#fff';x.font='italic 900 124px Arial';x.fillText('FRESH',50,200);x.fillText('BREW',50,324);x.font='bold 40px Arial';x.fillText('Coffee \u2022 Open 24 hours',54,396);cta(x,'Next exit \u2022 2 km',54,440,'#fff','#d9482b');}),
 adCanvas((x,w,h)=>{const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,'#06121f');g.addColorStop(1,'#0b4a5c');x.fillStyle=g;x.fillRect(0,0,w,h);
  x.strokeStyle='rgba(52,224,161,.12)';x.lineWidth=2;for(let i=0;i<w;i+=48){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke();}for(let j=0;j<h;j+=48){x.beginPath();x.moveTo(0,j);x.lineTo(w,j);x.stroke();}
  x.fillStyle='#34e0a1';x.beginPath();x.arc(820,280,170,0,7);x.fill();x.fillStyle='#06121f';x.beginPath();x.moveTo(850,140);x.lineTo(740,300);x.lineTo(810,300);x.lineTo(780,430);x.lineTo(900,250);x.lineTo(830,250);x.closePath();x.fill();
  x.fillStyle='#fff';x.font='bold 40px Arial';x.fillText('VOLTCHARGE',54,112);x.font='900 104px Arial';x.fillText('Charge in',54,250);x.fillStyle='#34e0a1';x.fillText('15 minutes',54,360);
  x.fillStyle='#b8c7d0';x.font='34px Arial';x.fillText('24 fast chargers \u2022 coffee \u2022 Wi-Fi',58,418);cta(x,'Next exit \u2022 3 km',54,462,'#34e0a1','#06121f');}),
 adCanvas((x,w,h)=>{x.fillStyle='#c8102e';x.fillRect(0,0,w,h);x.save();x.translate(760,290);x.fillStyle='rgba(255,210,63,.22)';for(let k=0;k<16;k++){x.rotate(Math.PI/8);x.beginPath();x.moveTo(0,0);x.lineTo(520,-40);x.lineTo(520,40);x.closePath();x.fill();}x.restore();
  x.fillStyle='#f2a33a';x.beginPath();x.ellipse(760,230,150,100,0,Math.PI,0);x.fill();x.fillStyle='#fff3c8';[[700,180],[760,160],[820,185],[730,215],[800,220]].forEach(p=>{x.beginPath();x.ellipse(p[0],p[1],9,5,.5,0,7);x.fill();});
  x.fillStyle='#5cb85c';rr(x,605,238,310,34,17);x.fill();x.fillStyle='#ffd23f';x.beginPath();x.moveTo(620,272);x.lineTo(900,272);x.lineTo(760,320);x.closePath();x.fill();
  x.fillStyle='#5a2d17';rr(x,610,282,300,56,26);x.fill();x.fillStyle='#f2a33a';rr(x,620,346,280,50,22);x.fill();
  x.fillStyle='#fff';x.font='italic 900 112px Arial';x.fillText('BIG',54,190);x.fillText('BURGER',54,306);x.fillStyle='#ffd23f';x.font='bold 54px Arial';x.fillText('Tonight only  $4.99',58,384);cta(x,'Roadside Grill \u2022 Exit 16',54,430,'#ffd23f','#7a0a1c');}),
 adCanvas((x,w,h)=>{const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'#2a6fd0');g.addColorStop(1,'#a8d4f5');x.fillStyle=g;x.fillRect(0,0,w,h);
  x.fillStyle='rgba(255,255,255,.28)';[[560,300,90,276],[660,230,110,346],[790,330,80,246],[880,260,100,316]].forEach(b=>x.fillRect(b[0],b[1],b[2],b[3]));
  x.fillStyle='rgba(255,255,255,.6)';[[575,320],[575,380],[675,250],[675,310],[675,370],[805,350],[805,410],[895,280],[895,340]].forEach(p=>x.fillRect(p[0],p[1],24,32));
  x.fillStyle='#fff';x.font='900 96px Arial';x.fillText('SKYLINE',54,190);x.fillText('HOMES',54,292);x.font='bold 40px Arial';x.fillText('Move in this summer',58,360);cta(x,'Book a tour today',54,408,'#ffd23f','#0b2a55');}),
 adCanvas((x,w,h)=>{x.fillStyle='#0f3b26';x.fillRect(0,0,w,h);x.fillStyle='#3a3d42';x.beginPath();x.moveTo(600,576);x.lineTo(780,150);x.lineTo(900,150);x.lineTo(1024,576);x.closePath();x.fill();
  x.fillStyle='#f4d03f';for(let k=0;k<6;k++){const t=k/6,y0=560-t*400,y1=y0-36+t*18,wd=16-t*10;x.beginPath();x.moveTo(812-t*0+ (t*14)+0,y0);x.lineTo(812+wd+(t*14),y0);x.lineTo(842+wd*.5-(t*2),y1);x.lineTo(842-wd*.5-(t*2),y1);x.closePath();x.fill();}
  x.fillStyle='#f4d03f';x.font='900 112px Arial';x.fillText('DRIVE',54,200);x.fillText('SAFE',54,314);x.fillStyle='#fff';x.font='bold 42px Arial';x.fillText('Arrive alive.',58,380);x.font='30px Arial';x.fillStyle='#b9d8c6';x.fillText('Take a break every 2 hours',58,428);
  x.fillStyle='#f4d03f';for(let i=0;i<5;i++)x.fillRect(58+i*84,470,50,9);})
];
const imgAds=(window.AD_IMAGES||[]).map(src=>{const t=new THREE.TextureLoader().load(src);t.anisotropy=Math.min(8,maxAniso);return t;});
const ADS=[];for(let k=0;k<Math.max(imgAds.length,GEN_ADS.length);k++){if(imgAds[k])ADS.push(imgAds[k]);if(GEN_ADS[k])ADS.push(GEN_ADS[k]);}
const dimMat=c=>new THREE.MeshBasicMaterial({map:c,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
const adMats=ADS.map(dimMat),signFaceMats=SIGNS.map(dimMat);
const roadSignMats=ROADSIGNS.map(c=>new THREE.MeshBasicMaterial({map:c,transparent:true,alphaTest:.4,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
const litMats=[...adMats,...signFaceMats,...roadSignMats];
let adN=Math.floor(Math.random()*adMats.length);
const nextAd=()=>adMats[adN++%adMats.length];
const BANNER=new THREE.PlaneGeometry(1,1),SIGNQ=new THREE.PlaneGeometry(1.6,1.6);
const signPoleMat=new THREE.MeshPhongMaterial({color:0x6d747c}),frameMat=new THREE.MeshPhongMaterial({color:0x2a2e33,shininess:30});

const tiles=[];
const GND_GEO=(()=>{const g=new THREE.PlaneGeometry(1400,TILE_L,1,25),uv=g.attributes.uv;for(let k=0;k<uv.count;k++)uv.setX(k,uv.getX(k)*3.5);return g;})();
function makeTile(i){
  const t=new THREE.Group(),add=(geo,m,x,y,z)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);t.add(o);return o;};
  const road=add(new THREE.PlaneGeometry(14,TILE_L,1,25),roadMat,0,0,0);road.rotation.x=-Math.PI/2;
  const gnd=add(GND_GEO,groundMat,0,-.06,0);gnd.rotation.x=-Math.PI/2;t.userData.gnd=gnd;
  const bP=new THREE.Group(),bN=new THREE.Group();t.add(bP,bN);t.userData.bP=bP;t.userData.bN=bN;const gearP=[],gearN=[];
  const lines=[],infra=[],heads=[];
  [-6.5,6.5].forEach(x=>lines.push({geo:bxs(.2,.03,TILE_L,25),m:mat4(x,.02,0),color:0xf2f2f2}));
  [-2.1,2.1].forEach(x=>{for(let k=0;k<5;k++)lines.push({geo:bxs(.16,.02,4,2),m:mat4(x,.02,-20+k*10),color:0xf2f2f2});});
  [-7.3,7.3].forEach(x=>infra.push({geo:bxs(.5,.7,TILE_L,25),m:mat4(x,.35,0),color:0xb5b3ad,jit:.12}));
  [-1,1].forEach(side=>{
    [-12.5,12.5].forEach(z=>{
      infra.push({geo:bx(.18,7,.18),m:mat4(side*8.2,3.5,z),color:0x6d747c},{geo:bx(1.8,.14,.14),m:mat4(side*7.3,7,z),color:0x6d747c});
      heads.push({geo:bx(.8,.1,.4),m:mat4(side*6.6,6.9,z),color:0xffffff});
      const gl=add(PLANE,lampGlowMat,side*5.2,.05,z);gl.scale.set(11,1,11);gl.renderOrder=2;gl.visible=false;lampGlows.push(gl);
    });
    for(let k=0;k<7;k++){
      const r=Math.random(),tx=side*rnd(10.5,21),tz=-TILE_L/2+k*7.2+Math.random()*4,s=rnd(.85,1.3);
      const geo=r<.42?pickOf(TREES.dec):r<.6?pickOf(TREES.pine):r<.74?pickOf(TREES.cyp):r<.84?TREES.aut[0]:pickOf(TREES.bush);
      const m=new THREE.Mesh(geo,treeMat);m.position.set(geo===TREES.bush[0]||TREES.bush.includes(geo)?side*rnd(8.2,9.8):tx,0,tz);m.rotation.y=Math.random()*6.28;m.scale.setScalar(TREES.bush.includes(geo)?rnd(.9,1.4):s);t.add(m);
    }
    for(let k=0;k<5;k++){
      const style=(Math.random()*3)|0,bw=Math.round(rnd(style===2?9:8,style===2?14:17)/BAY)*BAY,bd=Math.round(rnd(8,14)/BAY)*BAY;
      const floors=style===0?Math.round(rnd(9,22)):style===1?Math.round(rnd(6,16)):Math.round(rnd(4,10));
      const tint=pickOf(TINTS[style]),fm=facadeMat(style,tint),bxp=side*(24+bw/2+Math.random()*24),bz=-TILE_L/2+k*10+Math.random()*4,H=floors*FLOOR;
      const b=buildingMesh(bw,floors,bd,fm);b.position.set(bxp,H/2-.06,bz);(bz>0?bP:bN).add(b);
      let topY=H-.06,tw=bw,td=bd;
      if(floors>8&&Math.random()<.55){
        const w2=Math.max(BAY*4,Math.round(bw*.62/BAY)*BAY),d2=Math.max(BAY*4,Math.round(bd*.62/BAY)*BAY),f2=3+((Math.random()*4)|0);
        const b2=buildingMesh(w2,f2,d2,fm);b2.position.set(bxp,topY+f2*FLOOR/2,bz);(bz>0?bP:bN).add(b2);topY+=f2*FLOOR;tw=w2;td=d2;
      }
      roofGear(bz>0?gearP:gearN,bxp,topY,bz,tw,td,floors>12);
    }
  });
  add(mergeParts(lines),lineVMat,0,0,0);add(mergeParts(infra),infraMat,0,0,0);add(mergeParts(heads),lampMat,0,0,0);if(gearP.length){const o=new THREE.Mesh(mergeParts(gearP),gearMat);bP.add(o);}if(gearN.length){const o=new THREE.Mesh(mergeParts(gearN),gearMat);bN.add(o);}
  if(i%5===2){ /* overhead gantry sign */
    const gm=new THREE.MeshPhongMaterial({color:0x8a9096,shininess:30});
    [-1,1].forEach(s=>add(bx(.5,8.4,.5),gm,s*8.9,4.2,0));add(bx(18.4,.5,.5),gm,0,8.2,0);
    [-1,1].forEach((s,k)=>{const face=signFaceMats[(i*2+k)%signFaceMats.length];add(bx(5.8,1.8,.12),[M.dark,M.dark,M.dark,M.dark,face,M.dark],s*3.5,6.9,0);[-2,2].forEach(o=>add(bx(.08,.7,.08),gm,s*3.5+o,7.75,0));});
  }
  (i%3===1?[[Math.random()<.5?-1:1,14+Math.random()*16]]:[]).forEach(([s,zz])=>{ /* roadside speed / warning / exit signs */
    const z=-TILE_L/2+zz+rnd(-3,3),m=roadSignMats[(Math.random()*roadSignMats.length)|0];
    add(bx(.1,2.6,.1),signPoleMat,s*8.6,1.3,z);const pl=add(SIGNQ,m,s*8.6,3.3,z);pl.rotation.y=-s*.25;
  });
  if(i%5===0){ /* billboard with a banner */
    const s=(i%2===0)?1:-1,g=new THREE.Group();g.position.set(s*17,0,rnd(-12,12));g.rotation.y=-s*.28;
    [-3.8,3.8].forEach(x=>{const p=new THREE.Mesh(bx(.45,8.8,.45),signPoleMat);p.position.set(x,4.4,-.25);g.add(p);});
    const frame=new THREE.Mesh(bx(10.6,6.2,.3),frameMat);frame.position.set(0,9.9,0);g.add(frame);
    const face=new THREE.Mesh(BANNER,nextAd());face.scale.set(10.1,5.68,1);face.position.set(0,9.9,.22);g.add(face);
    const bar=new THREE.Mesh(bx(10.6,.15,.7),frameMat);bar.position.set(0,13.1,.3);g.add(bar);
    t.add(g);
  }
  t.position.z=TILE_L/2-i*TILE_L;world.add(t);return t;
}
for(let i=0;i<TILES;i++)tiles.push(makeTile(i));

/* ================= PLAYER ================= */
const player=new THREE.Group();scene.add(player);
let pm=null,curSpec=carById(save.car),curEff=null;
function setCar(spec,dir){
  const old=pm,color=save.colors[spec.id]!==undefined?save.colors[spec.id]:spec.def;
  pm=makeCar(spec,color,true);player.add(pm);curSpec=spec;curEff=effSpec(spec);
  if(old){
    if(dir){
      gsap.to(old.position,{x:-dir*7,duration:.35,ease:'power2.in',onComplete:()=>player.remove(old)});
      pm.position.x=dir*7;pm.rotation.y=dir*.6;
      gsap.to(pm.position,{x:0,duration:.7,delay:.2,ease:'power3.out'});gsap.to(pm.rotation,{y:0,duration:.8,delay:.2,ease:'power3.out'});
    }else player.remove(old);
  }
}
setCar(curSpec,0);

/* ================= EFFECTS ================= */
const lineMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false}),lineGeo=new THREE.BoxGeometry(.03,.03,5),lines=[];
for(let i=0;i<70;i++){const m=new THREE.Mesh(lineGeo,lineMat);m.position.set((Math.random()-.5)*30,.4+Math.random()*9,-Math.random()*100+10);scene.add(m);lines.push(m);}
const sparkMat=new THREE.MeshBasicMaterial({color:0xffb347}),sparkGeo=new THREE.BoxGeometry(.14,.14,.14),sparks=[];
for(let i=0;i<90;i++){const m=new THREE.Mesh(sparkGeo,sparkMat);m.visible=false;scene.add(m);sparks.push({m,v:new THREE.Vector3(),life:0});}
function burst(p,n,power){let c=0;for(const s of sparks){if(s.life>0)continue;s.m.position.copy(p).add(new THREE.Vector3(0,1,0));s.m.visible=true;s.life=.6+Math.random()*.7;s.v.set((Math.random()-.5)*power,Math.random()*power*.8+2,(Math.random()-.5)*power);if(++c>=n)break;}}

/* ================= THEME APPLY ================= */
function applyTheme(name,fade){
  const T=THEMES[name]||THEMES.day;save.set.tod=name;
  if(fade)gsap.fromTo('#fade',{opacity:.7},{opacity:0,duration:.6,ease:'power2.out'});
  const cl=T.carLight;Object.values(LM).forEach(m=>{m.visible=cl>0;});LM.tailGlow.opacity=.95*cl;LM.headGlow.opacity=.9*cl;LM.tailPool.opacity=.55*cl;LM.headBeam.opacity=.4*cl;M.tail.color.setHex(name==='day'?0xc4122a:0xff3045);
  updateEnv(T);litMats.forEach(m=>m.color.setScalar(T.sign));applySky(T.sky);scene.fog.color.setHex(T.fog);scene.fog.near=T.fogN;scene.fog.far=T.fogF;renderer.setClearColor(T.fog);farGround.material.color.setHex(T.fog);
  hemi.color.setHex(T.hemiS);hemi.groundColor.setHex(T.hemiG);hemi.intensity=T.hemiI;
  sunLight.color.setHex(T.sunC);sunLight.intensity=T.sunI;sunLight.position.set(T.sunPos[0],T.sunPos[1],T.sunPos[2]);
  sunMat.color.setHex(T.disc);sunMesh.position.y=T.discY;sunMesh.scale.setScalar(T.discS);starMat.opacity=T.stars;
  groundMat.color.setHex(T.ground);roadMat.color.setHex(T.road);bldMats.forEach(m=>{m.emissiveIntensity=T.win;});
  lampMat.color.setHex(T.lampC);lampGlowMat.opacity=T.lamp*.55;lampGlows.forEach(g=>{g.visible=T.lamp>0;});
  if(pm&&pm.userData.spot)pm.userData.spot.intensity=T.head;
  lineMat.color.setHex(name==='day'?0xffffff:0xcfe0ff);
}
applyTheme(save.set.tod,false);

/* ================= AUDIO ================= */
const A={ctx:null,muted:save.set.sound==='off'};
function initAudio(){
  if(A.ctx){if(A.ctx.state==='suspended')A.ctx.resume();return;}
  try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const ctx=A.ctx=new C();
    A.master=ctx.createGain();A.master.gain.value=A.muted?0:.55;A.master.connect(ctx.destination);
    /* engine: two detuned saws + sub, lowpassed, with a firing "chug" LFO, plus wind noise */
    A.f=ctx.createBiquadFilter();A.f.type='lowpass';A.f.frequency.value=500;A.f.Q.value=2.5;
    A.ch=ctx.createGain();A.ch.gain.value=.78;A.g=ctx.createGain();A.g.gain.value=0;
    A.o1=ctx.createOscillator();A.o1.type='sawtooth';A.o2=ctx.createOscillator();A.o2.type='sawtooth';A.o2.detune.value=16;
    A.o3=ctx.createOscillator();A.o3.type='sine';
    const g2=ctx.createGain();g2.gain.value=.7;const g3=ctx.createGain();g3.gain.value=.9;
    A.o1.connect(A.f);A.o2.connect(g2);g2.connect(A.f);A.o3.connect(g3);g3.connect(A.f);A.f.connect(A.ch);A.ch.connect(A.g);A.g.connect(A.master);
    A.lfo=ctx.createOscillator();A.lfo.frequency.value=30;const lg=ctx.createGain();lg.gain.value=.22;A.lfo.connect(lg);lg.connect(A.ch.gain);
    const nb=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;A.noise=nb;
    const ns=ctx.createBufferSource();ns.buffer=nb;ns.loop=true;A.wf=ctx.createBiquadFilter();A.wf.type='bandpass';A.wf.frequency.value=700;A.wf.Q.value=.6;
    A.wg=ctx.createGain();A.wg.gain.value=0;ns.connect(A.wf);A.wf.connect(A.wg);A.wg.connect(A.master);
    A.mus=ctx.createGain();A.mus.gain.value=save.set.music==='off'?0:.4;A.mus.connect(A.master);
    A.o1.start();A.o2.start();A.o3.start();A.lfo.start();ns.start();
    startMusic();}catch(e){}
}
function engineQuiet(q){if(!A.ctx)return;const t=A.ctx.currentTime;A.g.gain.setTargetAtTime(q?0:.14,t,.15);A.mus.gain.setTargetAtTime(save.set.music==='off'?0:(q?.15:.4),t,.3);if(q)A.wg.gain.setTargetAtTime(0,t,.1);}
const GEARS=[0,16,30,44,58,1e9];
function engineSound(speed,rev){if(!A.ctx)return;const t=A.ctx.currentTime;let g=0;while(speed>GEARS[g+1])g++;
  const r=Math.min(1,(speed-GEARS[g])/Math.min(GEARS[g+1]-GEARS[g],30)),f=52+r*78+g*3+rev*75;
  A.o1.frequency.setTargetAtTime(f,t,.05);A.o2.frequency.setTargetAtTime(f*1.005,t,.05);A.o3.frequency.setTargetAtTime(f*.5,t,.05);A.lfo.frequency.setTargetAtTime(f*.5,t,.05);
  A.f.frequency.setTargetAtTime(380+r*520+g*110+rev*600,t,.07);
  A.wg.gain.setTargetAtTime(Math.min(.1,speed*.0016),t,.2);A.wf.frequency.setTargetAtTime(500+speed*22,t,.2);}
/* procedural driving soundtrack (A minor synthwave loop) */
const MUS={bpm:116,step:0,next:0,timer:null,bar:0};
const PROG=[0,-4,3,-2],BASSP=[0,0,12,0,0,7,0,12,0,0,12,0,10,0,7,0],ARP=[0,7,12,7,3+12,7,12,7];
function mnote(n){return 55*Math.pow(2,n/12);}
function mtone(f,t,dur,type,vol,cut){const ctx=A.ctx,o=ctx.createOscillator(),g=ctx.createGain(),fl=ctx.createBiquadFilter();o.type=type;o.frequency.value=f;fl.type='lowpass';fl.frequency.value=cut||1800;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.0008,t+dur);o.connect(fl);fl.connect(g);g.connect(A.mus);o.start(t);o.stop(t+dur+.03);}
function mnoise(t,dur,hp,vol,bp){const ctx=A.ctx,s=ctx.createBufferSource(),g=ctx.createGain(),fl=ctx.createBiquadFilter();s.buffer=A.noise;fl.type=bp?'bandpass':'highpass';fl.frequency.value=hp;
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+dur);s.connect(fl);fl.connect(g);g.connect(A.mus);s.start(t,Math.random());s.stop(t+dur+.02);}
function musicStep(t,st){const ctx=A.ctx,sd=60/MUS.bpm/4,root=PROG[MUS.bar%4],i=st%16;
  if(i%4===0){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.setValueAtTime(150,t);o.frequency.exponentialRampToValueAtTime(40,t+.14);g.gain.setValueAtTime(.9,t);g.gain.exponentialRampToValueAtTime(.001,t+.2);o.connect(g);g.connect(A.mus);o.start(t);o.stop(t+.22);}
  if(i===4||i===12)mnoise(t,.16,1800,.35,true);
  if(i%2===0)mnoise(t+(i%4===2?0:0),i%4===2?.07:.03,7000,i%4===2?.22:.1);
  const b=BASSP[i];if(i%2===0||b)mtone(mnote(root+b),t,sd*1.8,'sawtooth',.2,420+((st>>4)%2)*160);
  if(st%2===0){const n=ARP[(st>>1)%8];mtone(mnote(root+24+n),t,sd*1.6,'square',.045,2400);}
  if(i===0)mtone(mnote(root+12),t,sd*15,'triangle',.09,900);
  if(i===0)mtone(mnote(root+19+(MUS.bar%4===1?0:3)),t,sd*15,'triangle',.06,900);
  if(i===15)MUS.bar++;}
function startMusic(){if(MUS.timer||!A.ctx)return;MUS.next=A.ctx.currentTime+.1;
  MUS.timer=setInterval(()=>{if(!A.ctx||A.ctx.state!=='running')return;const sd=60/MUS.bpm/4;if(MUS.next<A.ctx.currentTime)MUS.next=A.ctx.currentTime+.05;
    while(MUS.next<A.ctx.currentTime+.25){if(save.set.music!=='off'&&!A.muted)musicStep(MUS.next,MUS.step);MUS.step++;MUS.next+=sd;}},60);}
function setMusic(v){save.set.music=v;persist();refreshSettings();if(A.mus)A.mus.gain.setTargetAtTime(v==='off'?0:.4,A.ctx.currentTime,.1);}
/* the browser only lets audio start after a tap: start the soundtrack on the first one */
['pointerdown','keydown'].forEach(ev=>addEventListener(ev,()=>initAudio(),{once:true,passive:true}));
function blip(f1,f2,dur,type,vol){if(!A.ctx)return;try{const t=A.ctx.currentTime,o=A.ctx.createOscillator(),g=A.ctx.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f1,t);o.frequency.exponentialRampToValueAtTime(f2,t+dur);g.gain.setValueAtTime(vol||.25,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(A.master);o.start(t);o.stop(t+dur+.02);}catch(e){}}
function crashSound(){if(!A.ctx)return;try{const ctx=A.ctx,len=ctx.sampleRate*.9,buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.5);
  const s=ctx.createBufferSource();s.buffer=buf;const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=1400;const g=ctx.createGain();g.gain.value=.9;
  s.connect(f);f.connect(g);g.connect(A.master);s.start();A.g.gain.setTargetAtTime(0,ctx.currentTime,.25);A.wg.gain.setTargetAtTime(0,ctx.currentTime,.1);}catch(e){}blip(160,30,.6,'sawtooth',.35);}
function setMute(m){A.muted=m;save.set.sound=m?'off':'on';if(A.master)A.master.gain.value=m?0:.55;$('#mute').classList.toggle('off',m);persist();refreshSettings();}
$('#mute').classList.toggle('off',A.muted);

/* ================= STATE ================= */
const S={passedN:0,mode:'menu',speed:6,x:0,vx:0,dist:0,score:0,bonus:0,coins:0,time:0,nitro:.3,boosting:false,spawnT:1.5,coinT:3,rev:0};
const cam={blend:0,angle:Math.PI*.8,fovX:0,shake:0,camX:0,R:8.2,H:2.7};
const keys={left:false,right:false,gas:false,brake:false,nitro:false};
let traffic=[],pickups=[],screen='main',gi=0;

/* ================= HUD helpers ================= */
function popup(txt,color){
  const d=document.createElement('div');d.className='pop';d.textContent=txt;if(color)d.style.color=color;d.style.marginLeft=(-100+(Math.random()-.5)*80)+'px';$('#popups').appendChild(d);
  gsap.fromTo(d,{y:20,scale:.6,autoAlpha:0},{y:-30,scale:1,autoAlpha:1,duration:.35,ease:'back.out(2)'});
  gsap.to(d,{y:-90,autoAlpha:0,duration:.6,delay:.7,ease:'power1.in',onComplete:()=>d.remove()});
}
const hud={score:-1,kmh:-1,coins:-1};
function updateHud(){
  const sc=Math.floor(S.dist/10)+S.bonus;S.score=sc;
  if(sc!==hud.score){hud.score=sc;$('#score').textContent=sc;}
  const k=Math.round(S.speed*3.6);if(k!==hud.kmh){hud.kmh=k;$('#kmh').textContent=k;}
  if(S.coins!==hud.coins){hud.coins=S.coins;$('#coins').textContent=S.coins;}
  $('#nitrofill').style.transform='scaleX('+Math.max(0,Math.min(1,S.nitro)).toFixed(3)+')';
}
function bump(){gsap.fromTo('#score',{scale:1.3},{scale:1,duration:.3,ease:'back.out(3)',overwrite:true});}

/* ================= MENU / GARAGE / SETTINGS UI ================= */
(function(){
  const t=$('#title');
  'HIGHWAY|RUSH'.split('').forEach((ch,i)=>{
    if(ch==='|'){const b=document.createElement('span');b.className='br';t.appendChild(b);return;}
    const s=document.createElement('span');s.className='ltr'+(i>7?' a':'');s.textContent=ch;t.appendChild(s);
  });
})();
function refreshMain(){$('#m-best').textContent=save.best;$('#m-coins').textContent=save.coins;$('#best').textContent=save.best;}
refreshMain();

const SET_SCHEMA=[
  {key:'tod',label:'TIME OF DAY',opts:[['day','DAY'],['sunset','SUNSET'],['night','NIGHT']]},
  {key:'diff',label:'DIFFICULTY',opts:[['easy','EASY'],['normal','NORMAL'],['hard','HARD']]},
  {key:'cam',label:'CAMERA',opts:[['near','CLOSE'],['far','FAR']]},
  {key:'junctions',label:'ROAD JUNCTIONS',opts:[['on','ON'],['off','OFF']]},
  {key:'quality',label:'GRAPHICS',opts:[['high','HIGH'],['low','LOW']]},
  {key:'sound',label:'SOUND',opts:[['on','ON'],['off','OFF']]},
  {key:'music',label:'MUSIC',opts:[['on','ON'],['off','OFF']]}
];
(function(){
  const list=$('#set-list');
  SET_SCHEMA.forEach(s=>{
    const row=document.createElement('div');row.className='set-row';row.innerHTML='<label>'+s.label+'</label><div class="seg" data-key="'+s.key+'"></div>';
    const seg=row.querySelector('.seg');
    s.opts.forEach(([v,l])=>{const b=document.createElement('button');b.textContent=l;b.dataset.v=v;b.addEventListener('click',()=>setSetting(s.key,v));seg.appendChild(b);});
    list.appendChild(row);
  });
})();
function refreshSettings(){$$('#set-list .seg').forEach(seg=>{const k=seg.dataset.key;seg.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.v===save.set[k]));});}
function setSetting(k,v){
  if(k==='sound'){setMute(v==='off');return;}
  if(k==='music'){setMusic(v);return;}
  save.set[k]=v;persist();refreshSettings();
  if(k==='tod')applyTheme(v,true);
  if(k==='quality')applyQuality();
}
refreshSettings();

/* ---- screens ---- */
function onScreen(name){
  const inGarage=name==='garage';
  gsap.to(cam,{R:inGarage?6.6:8.2,H:inGarage?2.2:2.7,duration:.9,ease:'power2.inOut'});
  gsap.to('#carnav',{autoAlpha:inGarage?1:0,duration:.4});
  if(inGarage){gi=CARS.findIndex(c=>c.id===save.car);if(gi<0)gi=0;renderGarage();}
  if(name==='main')refreshMain();
}
function showScreen(name){
  if(name===screen)return;
  const from=$('#screen-'+screen),to=$('#screen-'+name);
  if(screen==='garage'&&curSpec.id!==save.car)setCar(carById(save.car),-1);
  gsap.killTweensOf([from,to]);
  gsap.to(from,{autoAlpha:0,x:-30,duration:.25,ease:'power2.in'});
  gsap.fromTo(to,{autoAlpha:0,x:30},{autoAlpha:1,x:0,duration:.4,delay:.2,ease:'power3.out'});
  screen=name;onScreen(name);blip(600,800,.06,'square',.08);
}
$('#b-garage').addEventListener('click',()=>showScreen('garage'));
$('#b-settings').addEventListener('click',()=>showScreen('settings'));
$('#b-help').addEventListener('click',()=>showScreen('help'));
$$('[data-back]').forEach(b=>b.addEventListener('click',()=>showScreen('main')));

/* ---- garage ---- */
(function(){
  const sw=$('#swatches');
  PAINTS.forEach(([name,hex],i)=>{const b=document.createElement('button');b.className='sw';b.style.setProperty('--c','#'+hex.toString(16).padStart(6,'0'));b.title=name;b.setAttribute('aria-label',name);b.addEventListener('click',()=>pickPaint(i));sw.appendChild(b);});
})();
const STAT_NAMES=['SPEED','HANDLING','NITRO'];
function renderGarage(){
  const c=CARS[gi],owned=save.owned.includes(c.id),col=save.colors[c.id]!==undefined?save.colors[c.id]:c.def;
  $('#g-name').textContent=c.name;$('#g-cls').textContent=c.cls;$('#g-lock').style.display=owned?'none':'inline-block';
  $('#g-stats').innerHTML=c.stats.map((v,i)=>'<div class="stat-row"><span>'+STAT_NAMES[i]+'</span><div class="pips">'+[1,2,3,4,5].map(n=>'<i class="'+(n<=v?'on':'')+'"></i>').join('')+'</div></div>').join('');
  $$('#swatches .sw').forEach((b,i)=>b.classList.toggle('on',PAINTS[i][1]===col));
  const pi=PAINTS.findIndex(p=>p[1]===col);$('#sw-name').textContent=pi>=0?PAINTS[pi][0]:'';
  $('#g-coins').textContent=save.coins;$('#nav-count').textContent=(gi+1)+' / '+CARS.length;
  const up=$('#g-up');up.innerHTML='';
  if(owned){const lv=save.up[c.id]||[0,0,0],COST=[80,160,280];
    ['SPEED','HANDLING','NITRO'].forEach((n,i)=>{const b=document.createElement('button');b.className='upb';const l=lv[i];
      b.innerHTML='<b>'+n+'</b><i>'+[0,1,2].map(k=>'<u class="'+(k<l?'on':'')+'"></u>').join('')+'</i><em>'+(l>=3?'MAX':COST[l]+' \u25CF')+'</em>';
      b.disabled=l>=3||save.coins<COST[l];
      b.addEventListener('click',()=>{if(l>=3||save.coins<COST[l])return;save.coins-=COST[l];const a=(save.up[c.id]||[0,0,0]).slice();a[i]++;save.up[c.id]=a;persist();curEff=effSpec(curSpec);blip(700,1500,.25,'square',.15);renderGarage();refreshMain();});
      up.appendChild(b);});}
  const btn=$('#g-action');
  if(owned&&save.car===c.id){btn.textContent='SELECTED \u2713';btn.disabled=true;}
  else if(owned){btn.textContent='SELECT';btn.disabled=false;}
  else{btn.textContent='UNLOCK \u2022 '+c.price+' COINS';btn.disabled=save.coins<c.price;}
}
function navCar(dir){
  if(screen!=='garage'||S.mode!=='menu')return;
  gi=(gi+dir+CARS.length)%CARS.length;setCar(CARS[gi],dir);renderGarage();blip(500,700,.08,'triangle',.1);
}
$('#nav-prev').addEventListener('click',()=>navCar(-1));$('#nav-next').addEventListener('click',()=>navCar(1));
function pickPaint(i){
  const c=CARS[gi],hex=PAINTS[i][1];save.colors[c.id]=hex;persist();
  const col=new THREE.Color(hex),m=pm.userData.paint;gsap.to(m.color,{r:col.r,g:col.g,b:col.b,duration:.4});
  gsap.fromTo(pm.scale,{x:1.06,y:1.06,z:1.06},{x:1,y:1,z:1,duration:.5,ease:'elastic.out(1,.4)'});renderGarage();
}
$('#g-action').addEventListener('click',()=>{
  const c=CARS[gi];
  if(!save.owned.includes(c.id)){
    if(save.coins<c.price)return;
    save.coins-=c.price;save.owned.push(c.id);blip(500,1500,.4,'sawtooth',.2);
    gsap.fromTo('#g-name',{scale:1.2},{scale:1,duration:.5,ease:'elastic.out(1,.4)'});
  }
  save.car=c.id;persist();renderGarage();refreshMain();blip(800,1200,.12,'square',.12);
});

/* ================= ROAD JUNCTIONS (L, T and + crossroads) ================= */
/* A junction is a special 50-long tile (JT). Side roads ("arms") are ordinary scenic tiles turned 90 degrees.
   L / T roads end in a barrier: the car turns automatically (world rotates round a pivot), then the world is
   "baked" back into a straight chain. Crossroads simply let you drive straight on. */
const JR=9,TURN_T=1.25;
const J={st:'none',kind:null,dir:0,jt:null,pending:null,nextAt:800,armN:0,holder:null,t:0,warned:0,yaw:0,look:0,roll:0,fov:0,lean:0,kx:0,xarms:[]};
S.path=0;
function chevTex(kind){return canvasTex(512,128,(x,w,h)=>{
  x.fillStyle='#ffc400';x.fillRect(0,0,w,h);x.fillStyle='#111';
  for(let k=-2;k<12;k++){x.beginPath();x.moveTo(k*50,h);x.lineTo(k*50+25,h);x.lineTo(k*50+85,0);x.lineTo(k*50+60,0);x.closePath();x.fill();}
  x.fillStyle='#fff';rr(x,w/2-170,12,340,104,18);x.fill();x.fillStyle='#111';
  const arrow=(cx,d)=>{x.beginPath();[[-44,-13],[8,-13],[8,-32],[48,0],[8,32],[8,13],[-44,13]].forEach(([px,py],i)=>{i?x.lineTo(cx+px*d,64+py):x.moveTo(cx+px*d,64+py);});x.closePath();x.fill();};
  if(kind==='T'){arrow(w/2-85,-1);arrow(w/2+85,1);}else arrow(w/2,kind==='Ll'?-1:1);
});}
function randTree(){const r=Math.random(),geo=r<.45?pickOf(TREES.dec):r<.65?pickOf(TREES.pine):r<.8?pickOf(TREES.cyp):r<.9?TREES.aut[0]:pickOf(TREES.dec);
  const m=new THREE.Mesh(geo,treeMat);m.rotation.y=Math.random()*6.28;m.scale.setScalar(rnd(.9,1.35));return m;}
function buildJT(kind){
  const g=new THREE.Group(),add=(geo,m,x,y,z,p)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);(p||g).add(o);return o;};
  const cont=kind==='X',open={'-1':kind!=='Lr','1':kind!=='Ll'},zEnd=cont?-25:-7,len=25-zEnd;
  const road=add(new THREE.PlaneGeometry(14,len),roadMat,0,0,(25+zEnd)/2);road.rotation.x=-Math.PI/2;
  const gnd=add(GND_GEO,groundMat,0,-.06,0);gnd.rotation.x=-Math.PI/2;
  const fore=new THREE.Group();g.add(fore);const gnds=[gnd];
  const lines=[],infra=[],heads=[];
  [-1,1].forEach(s=>{
    const segs=open[s]?(cont?[[7,25],[-25,-7]]:[[7,25]]):[[zEnd,25]];
    segs.forEach(([a,b])=>{lines.push({geo:bx(.2,.03,b-a),m:mat4(s*6.5,.02,(a+b)/2),color:0xf2f2f2});infra.push({geo:bx(.5,.7,b-a),m:mat4(s*7.3,.35,(a+b)/2),color:0xb5b3ad,jit:.12});});
    (cont?[12.5,-12.5]:[12.5]).forEach(z=>{
      infra.push({geo:bx(.18,7,.18),m:mat4(s*8.2,3.5,z),color:0x6d747c},{geo:bx(1.8,.14,.14),m:mat4(s*7.3,7,z),color:0x6d747c});
      heads.push({geo:bx(.8,.1,.4),m:mat4(s*6.6,6.9,z),color:0xffffff});
      const gl=add(PLANE,lampGlowMat,s*5.2,.05,z);gl.scale.set(11,1,11);gl.renderOrder=2;gl.visible=THEMES[save.set.tod].lamp>0;lampGlows.push(gl);
    });
    for(let k=0;k<7;k++){const tz=-25+k*7.2+Math.random()*4;if(open[s]&&Math.abs(tz)<12)continue;
      const t=randTree();t.position.set(s*rnd(10.5,21),0,tz);g.add(t);}
  });
  [-2.1,2.1].forEach(x=>(cont?[20,10,-10,-20]:[20,10]).forEach(z=>lines.push({geo:bx(.16,.02,4),m:mat4(x,.02,z),color:0xf2f2f2})));
  lines.push({geo:bx(12.6,.02,.5),m:mat4(0,.02,8.6),color:0xf2f2f2});
  if(!cont){
    infra.push({geo:bx(15.6,.9,.5),m:mat4(0,.45,zEnd-.3),color:0xb5b3ad,jit:.1});
    const cm=new THREE.MeshBasicMaterial({map:chevTex(kind),side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});cm.color.setScalar(THEMES[save.set.tod].sign);litMats.push(cm);
    const cb=add(new THREE.PlaneGeometry(12,3),cm,0,2.3,zEnd+.05);
    [-5.5,5.5].forEach(x=>add(bx(.15,1.6,.15),signPoleMat,x,.8,zEnd+.04));
    const fg=new THREE.PlaneGeometry(1400,300),uv=fg.attributes.uv;for(let k=0;k<uv.count;k++){uv.setX(k,uv.getX(k)*3.5);uv.setY(k,uv.getY(k)*6);}
    const fm2=add(fg,groundMat,0,-.06,-175,fore);fm2.rotation.x=-Math.PI/2;gnds.push(fm2);
    for(let k=0;k<46;k++){const t=randTree(),sx=Math.random()<.5?-1:1;t.position.set(Math.random()<.35?rnd(-6,6):sx*rnd(10,90),0,-rnd(14,210));fore.add(t);}
    for(let k=0;k<6;k++){
      const style=(Math.random()*3)|0,bw=Math.round(rnd(8,14)/BAY)*BAY,bd=Math.round(rnd(8,14)/BAY)*BAY,fl=Math.round(rnd(5,14));
      const b=buildingMesh(bw,fl,bd,facadeMat(style,pickOf(TINTS[style])));b.position.set((k%2?1:-1)*rnd(26,70),fl*FLOOR/2-.06,-rnd(50,210));fore.add(b);
    }
  }
  add(mergeParts(lines),lineVMat,0,0,0);add(mergeParts(infra),infraMat,0,0,0);add(mergeParts(heads),lampMat,0,0,0);
  g.visible=false;world.add(g);
  g.userData.fore=fore;g.userData.reset=()=>{fore.visible=true;gnds.forEach(m=>m.position.y=-.06);};
  g.userData.afterBake=()=>{fore.visible=false;gnds.forEach(m=>m.position.y=-.2);};
  return g;
}
const JT={X:buildJT('X'),T:buildJT('T'),Ll:buildJT('Ll'),Lr:buildJT('Lr')};
[1,3,5,7].forEach(i=>{const a=makeTile(i);a.visible=false;a.userData.hold=true;J.xarms.push(a);});
function armTile(t,side,k,z){
  t.userData.hold=true;t.userData.arm=true;t.userData.side=side;t.userData.gnd.visible=false;
  t.userData.bP.visible=side>0;t.userData.bN.visible=side<0; /* hide buildings that would sit on the main road */
  t.rotation.y=-side*Math.PI/2;t.position.set(side*(32+50*k),0,z);t.visible=true;
}
function unArm(t){t.userData.hold=false;t.userData.arm=false;t.userData.side=0;t.userData.gnd.visible=true;t.userData.bP.visible=true;t.userData.bN.visible=true;t.rotation.y=0;}
function resetJunctions(){
  world.position.set(0,0,0);world.rotation.set(0,0,0);
  Object.values(JT).forEach(g=>{g.visible=false;g.position.set(0,0,0);g.rotation.set(0,0,0);g.userData.reset();});
  J.xarms.forEach(a=>{a.visible=false;});
  tiles.forEach((t,i)=>{unArm(t);t.visible=true;t.position.set(0,0,TILE_L/2-i*TILE_L);});
  Object.assign(J,{st:'none',kind:null,jt:null,pending:null,armN:0,holder:null,yaw:0,look:0,roll:0,fov:0,lean:0,t:0,warned:0,nextAt:rnd(700,1100)});
  S.path=0;gsap.killTweensOf('#fade');gsap.set('#fade',{opacity:0});
}
const jGate=()=>(J.st==='armed'&&J.kind!=='X')||J.st==='turning';
function jCap(){if(J.st==='turning')return 20;if(J.st==='armed'&&J.kind!=='X'&&J.jt)return 24+Math.max(0,-J.jt.position.z-JR)*.3;return 1e9;}
function placeJunction(t,nz){
  J.kind=J.pending;J.pending=null;J.st='armed';J.armN=0;J.warned=0;
  const jt=JT[J.kind];jt.visible=true;jt.position.set(0,0,nz);jt.rotation.set(0,0,0);jt.userData.reset();J.jt=jt;
  if(J.kind==='X'){
    J.holder=t;t.userData.hold=true;t.visible=false;
    J.xarms.forEach((a,idx)=>armTile(a,idx<2?-1:1,idx%2,nz));
  }else{
    traffic=traffic.filter(c=>{if(c.z<nz+30){world.remove(c.mesh);return false;}return true;});
    pickups=pickups.filter(p=>{if(p.z<nz+30){world.remove(p.m);return false;}return true;});
    addArm(t);
  }
}
function addArm(t){
  const n=J.armN++,side=J.kind==='Ll'?-1:J.kind==='Lr'?1:(n%2?1:-1),k=J.kind==='T'?(n>>1):n;
  armTile(t,side,k,J.jt.position.z);
}
function recycleTile(t){
  const nz=t.position.z-TILES*TILE_L;
  if(J.st==='none'&&J.pending){placeJunction(t,nz);return;}
  if(J.st==='armed'&&J.kind!=='X'&&J.armN<6){addArm(t);return;}
  t.position.z=nz;
}
function stepTiles(dz){
  tiles.forEach(t=>{t.position.z+=dz;if(t.userData.hold)return;if(t.position.z>TILE_L/2+TILE_L*1.5)recycleTile(t);});
  if(!J.jt)return;
  if(J.st==='armed'||J.st==='after'){
    J.jt.position.z+=dz;
    if(J.kind==='X'&&J.st==='armed')J.xarms.forEach(a=>a.position.z=J.jt.position.z);
    if(J.jt.position.z>115){
      J.jt.visible=false;
      if(J.kind==='X'){J.xarms.forEach(a=>a.visible=false);const h=J.holder;if(h){unArm(h);h.visible=true;h.position.z=J.jt.position.z-TILES*TILE_L;J.holder=null;}}
      J.jt=null;J.st='none';J.nextAt=S.path+rnd(1100,1900);
    }
  }
}
function beginTurn(){
  const e=J.jt.position.z+JR;if(e>0&&e<20)world.children.forEach(o=>{o.position.z-=e;});
  J.st='turning';J.t=0;J.dir=J.kind==='Ll'?-1:J.kind==='Lr'?1:(S.x<0?-1:1);J.kx=J.dir*JR;
  traffic=traffic.filter(c=>{if(c.arm)return true;world.remove(c.mesh);return false;});pickups.forEach(p=>world.remove(p.m));pickups=[];
  popup(J.dir<0?'TURN LEFT':'TURN RIGHT','#ffb100');blip(520,260,.3,'triangle',.14);
}
function updateTurn(dt){
  J.t=Math.min(1,J.t+dt/TURN_T);
  const e=.5-.5*Math.cos(Math.PI*J.t),th=J.dir*Math.PI/2*e,kx=J.kx,bell=Math.sin(Math.PI*J.t);
  world.rotation.y=th;world.position.set(kx-kx*Math.cos(th),0,kx*Math.sin(th));
  J.yaw=-J.dir*.55*bell;J.look=J.dir*6*bell;J.roll=0;J.fov=3*bell;J.lean=J.dir*.13*bell;
  if(bell>.15&&bell<.95){burst(new THREE.Vector3(S.x+(Math.random()-.5)*1.7,.12,2.1),2,5);if((J.sk=(J.sk||0)-dt)<=0){J.sk=.12;blip(260+Math.random()*60,140,.12,'sawtooth',.045);}}
  S.speed+=(20-S.speed)*Math.min(1,dt*2.5);S.dist+=S.speed*dt;
  if(J.kind==='T'){const f=Math.max(0,(J.t-.72)/.28);$('#fade').style.opacity=Math.min(1,f*1.15);}
  if(J.t>=1)bakeTurn();
}
function bakeTurn(){
  world.updateMatrix();const M=world.matrix.clone(),ry=world.rotation.y;
  world.children.forEach(o=>{o.position.applyMatrix4(M);o.rotation.y+=ry;});
  world.position.set(0,0,0);world.rotation.set(0,0,0);
  const arms=tiles.filter(t=>t.userData.arm&&t.userData.side===J.dir).sort((a,b)=>b.position.z-a.position.z);
  const rest=tiles.filter(t=>!arms.includes(t));
  arms.forEach(t=>{t.position.x=0;unArm(t);});
  let z=arms.length?arms[arms.length-1].position.z:0;
  rest.forEach(t=>{unArm(t);z-=TILE_L;t.position.set(0,0,z);t.visible=true;});
  traffic=traffic.filter(c=>{
    if(c.arm===J.dir){c.x=c.mesh.position.x;c.z=c.mesh.position.z;c.mesh.rotation.y=0;c.arm=0;c.dec=true;return true;}
    world.remove(c.mesh);return false;});
  J.jt.userData.afterBake();J.jt.rotation.y=Math.round(J.jt.rotation.y/(Math.PI/2))*Math.PI/2;
  J.st='after';J.yaw=0;J.look=0;J.roll=0;J.fov=0;J.lean=0;S.bonus+=150;bump();popup('SMOOTH TURN +150','#ffb100');
  if(J.kind==='T')gsap.to('#fade',{opacity:0,duration:.5,ease:'power2.out'});
}
function junctionUpdate(dt,playing){
  if(J.st==='turning'){updateTurn(dt);return;}
  if(!playing)return;
  if(J.st==='none'&&!J.pending&&save.set.junctions!=='off'&&S.path>=J.nextAt){
    const r=Math.random();J.pending=r<.34?'X':r<.64?'T':r<.82?'Ll':'Lr';
  }
  if(J.st==='armed'&&J.jt){
    const d=-J.jt.position.z-JR;
    if(J.warned<1&&d<200){J.warned=1;popup({X:'CROSSROADS AHEAD',T:'T-JUNCTION AHEAD',Ll:'SHARP LEFT AHEAD',Lr:'SHARP RIGHT AHEAD'}[J.kind],'#ffd24a');blip(660,660,.2,'triangle',.12);}
    if(J.warned<2&&J.kind==='T'&&d<110){J.warned=2;popup('STAY LEFT OR RIGHT TO CHOOSE','#ffd24a');}
    if(J.kind!=='X'&&d<=0)beginTurn();
  }
}

/* ================= SPAWNING ================= */
const TRAFFIC_COLORS=[0xf0f0ec,0x17181c,0xaeb4bb,0x6b7078,0xc8102e,0x1f5fbf,0x1f5e3b,0xc9b79c,0xf2b705,0x8a8f98];
const laneFree=(lane,zMin,zMax)=>!traffic.some(c=>Math.abs(c.x-LANES[lane])<2&&c.z>zMin&&c.z<zMax);
/* Traffic all moves at one shared speed, so the gaps between cars never change after they spawn.
   canPlace() then guarantees at least one lane is always open in any stretch of road. */
const TRAFFIC_V=15,BAND=42;
function canPlace(lane,z){
  const lx=LANES[lane];
  if(traffic.some(c=>Math.abs(c.x-lx)<2&&Math.abs(c.z-z)<48))return false;
  const occ=new Set();
  traffic.forEach(c=>{if(Math.abs(c.z-z)<BAND){const l=LANES.findIndex(x=>Math.abs(x-c.x)<2);if(l>=0&&l!==lane)occ.add(l);}});
  return occ.size<2;
}
const indMat=new THREE.MeshBasicMaterial({color:0xffa400}),indGeo=new THREE.BoxGeometry(.26,.14,.08);
function addIndicators(mesh){
  const hw=mesh.userData.hw,hl=mesh.userData.hl,y=mesh.userData.isTruck?.9:.62,L=[],R=[];
  [-1,1].forEach(side=>[-1,1].forEach(e=>{const m=new THREE.Mesh(indGeo,indMat);m.position.set(side*(hw-.14),y,e*(hl-.02));m.visible=false;mesh.add(m);(side<0?L:R).push(m);}));
  mesh.userData.ind={L,R};
}
function canLC(c,tl){
  const lx=LANES[tl];
  if(traffic.some(o=>o!==c&&Math.abs(o.x-lx)<2.4&&Math.abs(o.z-c.z)<32))return false;
  const occ=new Set([tl]);
  traffic.forEach(o=>{if(o!==c&&Math.abs(o.z-c.z)<BAND){const l=LANES.findIndex(x=>Math.abs(x-o.x)<2);if(l>=0)occ.add(l);}});
  return occ.size<3;
}
function laneChangeStep(c,dt,time){
  const ind=c.mesh.userData.ind;if(!ind)return;
  if(!c.lc){
    if(S.passedN<100)return;
    c.lcT-=dt;
    if(c.lcT<=0){c.lcT=rnd(5,10);
      if(c.z<-45&&c.z>-300&&J.st!=='armed'&&J.st!=='turning'){
        const cur=LANES.findIndex(x=>Math.abs(x-c.x)<.3),opts=[cur-1,cur+1].filter(l=>l>=0&&l<3&&canLC(c,l));
        if(cur>=0&&opts.length){const tl=pickOf(opts);c.lc={dir:tl>cur?1:-1,t:0,x0:c.x,x1:LANES[tl]};}}}
  }else{
    const lc=c.lc;lc.t+=dt;const on=(Math.floor(time*3.6)%2)===0;
    ind.L.forEach(m=>m.visible=lc.dir<0&&on);ind.R.forEach(m=>m.visible=lc.dir>0&&on);
    if(lc.t>1.1){const k=Math.min(1,(lc.t-1.1)/1.4),e=k*k*(3-2*k);c.x=lc.x0+(lc.x1-lc.x0)*e;
      c.mesh.rotation.y=-lc.dir*Math.sin(Math.PI*k)*.16;c.mesh.position.x=c.x;
      if(k>=1){c.lc=null;c.mesh.rotation.y=0;c.x=lc.x1;c.mesh.position.x=c.x;}}
    if(!c.lc){ind.L.forEach(m=>m.visible=false);ind.R.forEach(m=>m.visible=false);}
  }
}
function spawnTraffic(){
  const n=Math.random()<.28?2:1;
  for(let k=0;k<n;k++){
    const z=-300-Math.random()*25-k*18;
    const lane=[0,1,2].sort(()=>Math.random()-.5).find(l=>canPlace(l,z));
    if(lane===undefined)continue;
    const truck=Math.random()<.16,spec=TRAFFIC_MODELS[(Math.random()*TRAFFIC_MODELS.length)|0],col=spec.taxi?0xf5b800:TRAFFIC_COLORS[(Math.random()*TRAFFIC_COLORS.length)|0];
    const mesh=truck?makeTruck(col):makeCar(spec,col,false);
    mesh.position.set(LANES[lane],0,z);world.add(mesh);addIndicators(mesh);
    traffic.push({mesh,x:LANES[lane],z,lcT:rnd(1,5),lc:null,speed:TRAFFIC_V,hw:mesh.userData.hw,hl:mesh.userData.hl,minDx:99,passed:false});
  }
}
const coinGeo=new THREE.CylinderGeometry(.6,.6,.12,18).rotateZ(Math.PI/2),coinMat=new THREE.MeshPhongMaterial({color:0xffc400,emissive:0x5a3c00,shininess:120,specular:0xffffaa});
const nitroGeo=new THREE.OctahedronGeometry(.8),nitroMat=new THREE.MeshPhongMaterial({color:0x3ab0ff,emissive:0x0a5a8a,shininess:100});
function spawnPickups(){
  let lane=(Math.random()*3)|0;for(let t=0;t<5&&!laneFree(lane,-360,-200);t++)lane=(Math.random()*3)|0;
  if(Math.random()<.14){const m=new THREE.Mesh(nitroGeo,nitroMat);m.position.set(LANES[lane],1.3,-300);world.add(m);pickups.push({m,x:LANES[lane],z:-300,type:'nitro'});return;}
  for(let i=0;i<6;i++){const m=new THREE.Mesh(coinGeo,coinMat),z=-300-i*7;m.position.set(LANES[lane],1.1,z);world.add(m);pickups.push({m,x:LANES[lane],z,type:'coin'});}
}
function clearWorld(){traffic.forEach(c=>world.remove(c.mesh));traffic=[];pickups.forEach(p=>world.remove(p.m));pickups=[];sparks.forEach(s=>{s.life=0;s.m.visible=false;});}

/* ================= GAME FLOW ================= */
function resetPlayer(){
  gsap.killTweensOf([S,player.position,player.rotation,pm.rotation,pm.position]);
  player.position.set(0,0,0);player.rotation.set(0,0,0);pm.rotation.set(0,0,0);pm.position.set(0,0,0);
  S.x=0;S.vx=0;
}
function runCountdown(done){
  const el=$('#count'),tl=gsap.timeline({delay:1.1});
  ['3','2','1','GO!'].forEach((t,i)=>{
    tl.call(()=>{el.textContent=t;blip(i<3?440:880,i<3?440:1320,.25,'square',.18);gsap.to(S,{rev:1,duration:.15,overwrite:true});gsap.to(S,{rev:0,duration:.35,delay:.15});if(i===3)done();})
      .fromTo(el,{scale:2.4,autoAlpha:0},{scale:1,autoAlpha:1,duration:.35,ease:'back.out(2)'}).to(el,{autoAlpha:0,scale:.8,duration:.25,delay:.2});
  });
}
function startRun(){
  document.body.classList.add('ingame');
  initAudio();engineQuiet(false);
  if(curSpec.id!==save.car)setCar(carById(save.car),0);
  gsap.killTweensOf([cam,'#over','#pause','#count']);
  clearWorld();resetPlayer();
  resetJunctions();
  Object.assign(S,{passedN:0,mode:'countdown',speed:0,dist:0,score:0,bonus:0,coins:0,time:0,nitro:.3,boosting:false,spawnT:1.5,coinT:3,rev:0});
  hud.score=hud.kmh=hud.coins=-1;
  gsap.to('.screen,#over,#pause,#carnav',{autoAlpha:0,duration:.35,ease:'power2.in'});
  gsap.to('#hud',{autoAlpha:1,duration:.8,delay:.6});
  const twoPi=Math.PI*2;
  gsap.to(cam,{blend:1,angle:Math.round(cam.angle/twoPi)*twoPi,R:8.2,H:2.7,duration:1.7,ease:'power3.inOut'});
  runCountdown(()=>{S.mode='playing';});
}
function toMenu(target){
  target=target||'main';document.body.classList.remove('ingame');resetJunctions();  gsap.killTweensOf([S,cam,'#over','#pause','#hud','#count']);
  clearWorld();resetPlayer();engineQuiet(false);
  if(curSpec.id!==save.car&&target!=='garage')setCar(carById(save.car),0);
  S.mode='menu';S.boosting=false;S.rev=0;
  gsap.to('#hud,#over,#pause',{autoAlpha:0,duration:.3});gsap.to(cam,{blend:0,duration:1.3,ease:'power2.inOut'});
  $$('.screen').forEach(el=>gsap.set(el,{autoAlpha:0,x:0}));
  screen=target;gsap.fromTo('#screen-'+target,{autoAlpha:0,x:-30},{autoAlpha:1,x:0,duration:.5,delay:.35,ease:'power3.out'});onScreen(target);
}
function pauseGame(){
  if(S.mode!=='playing')return;S.mode='paused';S.pausedAt=performance.now();engineQuiet(true);
  gsap.fromTo('#pause',{autoAlpha:0,scale:.9},{autoAlpha:1,scale:1,duration:.3,ease:'back.out(1.6)'});
}
function resumeGame(){
  if(S.mode!=='paused')return;gsap.to('#pause',{autoAlpha:0,duration:.2});engineQuiet(false);S.mode='playing';
}
function crash(car){
  if(S.mode!=='playing')return;
  S.mode='over';S.boosting=false;crashSound();
  gsap.to(S,{speed:0,duration:1.7,ease:'power3.out'});
  gsap.to(player.rotation,{y:(Math.random()<.5?-1:1)*(2+Math.random()*3),z:(Math.random()-.5)*1.4,x:(Math.random()-.5)*.5,duration:1.6,ease:'power3.out'});
  gsap.timeline().to(player.position,{y:2.4,duration:.35,ease:'power2.out'}).to(player.position,{y:0,duration:.6,ease:'bounce.out'});
  gsap.to(S,{x:Math.max(-6,Math.min(6,S.x+S.vx*.28)),duration:1.3,ease:'power2.out',onUpdate:()=>{player.position.x=S.x;}});
  if(car){gsap.to(car,{x:car.x+(car.x>=S.x?1:-1)*3,duration:1.2,ease:'power2.out',onUpdate:()=>{car.mesh.position.x=car.x;}});gsap.to(car.mesh.rotation,{y:(car.x>=S.x?-1:1)*1.2,duration:1,ease:'power2.out'});}
  burst(player.position,70,16);
  cam.shake=1;gsap.to(cam,{shake:0,duration:1.1,ease:'power2.out'});
  gsap.fromTo('#flash',{opacity:.5},{opacity:0,duration:.7,ease:'power2.out'});
  gsap.to(cam,{fovX:6,duration:.15,yoyo:true,repeat:1});gsap.to(cam,{blend:0,duration:2.6,delay:.5,ease:'power2.inOut'});
  const nb=S.score>save.best;if(nb)save.best=S.score;save.coins+=S.coins;persist();refreshMain();
  $('#o-score').textContent=S.score;$('#o-best').textContent=save.best;$('#o-coins').textContent='+'+S.coins;$('#o-dist').textContent=Math.round(S.dist)+' m';
  $('#newbest').style.display=nb?'block':'none';
  gsap.to('#hud',{autoAlpha:0,duration:.5});
  gsap.fromTo('#over',{autoAlpha:0,scale:.85,y:40},{autoAlpha:1,scale:1,y:0,duration:.7,delay:1.1,ease:'back.out(1.6)'});
  if(nb)gsap.fromTo('#newbest',{scale:.5},{scale:1,duration:.6,delay:1.5,ease:'elastic.out(1,.4)'});
}
$('#b-play').addEventListener('click',startRun);
$('#o-again').addEventListener('click',startRun);
$('#o-garage').addEventListener('click',()=>toMenu('garage'));
$('#o-menu').addEventListener('click',()=>toMenu('main'));
$('#p-resume').addEventListener('click',resumeGame);
$('#p-restart').addEventListener('click',()=>{S.mode='over';startRun();});
$('#p-menu').addEventListener('click',()=>toMenu('main'));
$('#pausebtn').addEventListener('click',pauseGame);
/* tap anywhere to resume, full screen, auto-pause when the phone is turned or the tab is hidden */
addEventListener('pointerdown',e=>{if(S.mode==='paused'&&performance.now()-(S.pausedAt||0)>350&&!e.target.closest('#pause .btn,#pausebtn,#fsbtn,#mute'))resumeGame();});
const fsRoot=document.documentElement,fsReq=fsRoot.requestFullscreen||fsRoot.webkitRequestFullscreen;
const isFS=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
function toggleFS(){
  try{
    if(isFS()){(document.exitFullscreen||document.webkitExitFullscreen).call(document);try{window.screen.orientation.unlock();}catch(e){}}
    else{const p=fsReq.call(fsRoot),lock=()=>{try{if(coarse)window.screen.orientation.lock('landscape').catch(()=>{});}catch(e){}};if(p&&p.then)p.then(lock).catch(()=>{});else lock();}
  }catch(e){}
}
if(!fsReq)$('#fsbtn').style.display='none';
$('#fsbtn').addEventListener('click',toggleFS);
addEventListener('keydown',e=>{if(e.code==='KeyF'&&!e.repeat)toggleFS();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&S.mode==='playing')pauseGame();});

$('#mute').addEventListener('click',e=>{setMute(!A.muted);e.currentTarget.blur();});

/* ================= UPDATE ================= */
let lastBoost=false;
function update(dt,elapsed){
  const playing=S.mode==='playing',D=DIFF[save.set.diff]||DIFF.normal,C=curEff;
  if(S.mode==='menu'){const tg=screen==='garage'?0:6;S.speed+=(tg-S.speed)*Math.min(1,dt*2);pm.position.y=Math.sin(elapsed*2)*.012;}
  if(playing){
    S.time+=dt;
    const base=(28+Math.min(S.time*.4*D.ramp,34))*D.base*C.top;
    let tgt=base+(keys.gas?14*C.top:0);
    if(keys.brake)tgt=Math.max(24,base-14);
    S.boosting=keys.nitro&&S.nitro>.01;
    if(S.boosting){tgt+=28*C.top;S.nitro=Math.max(0,S.nitro-dt*C.drain);}
    tgt=Math.min(Math.max(tgt,23.5),jCap());
    const accel=tgt-S.speed;S.speed+=accel*Math.min(1,dt*(S.boosting?2.6:1.5));
    pm.rotation.x+=((Math.max(-20,Math.min(20,accel))*.0018)-pm.rotation.x)*Math.min(1,dt*6);
    const steer=(keys.right?1:0)-(keys.left?1:0);
    S.vx+=(steer*C.lat-S.vx)*Math.min(1,dt*8);S.x+=S.vx*dt;
    if(S.x>LIM){S.x=LIM;S.vx=Math.min(0,S.vx);}if(S.x<-LIM){S.x=-LIM;S.vx=Math.max(0,S.vx);}
    player.position.x=S.x;pm.rotation.y=-S.vx*.028*(15/C.lat)+J.yaw;pm.rotation.z=S.vx*.007+J.lean;
    if(J.st!=='turning')S.dist+=S.speed*dt*(S.boosting?2:1);
  }
  junctionUpdate(dt,playing);
  if(S.boosting!==lastBoost){
    lastBoost=S.boosting;gsap.to(cam,{fovX:S.boosting?14:0,duration:.6,ease:'power2.out',overwrite:'auto'});
    if(pm.userData.flames)pm.userData.flames.forEach(f=>f.visible=S.boosting);if(S.boosting)blip(300,900,.5,'sawtooth',.18);
  }
  if(S.boosting&&pm.userData.flames)pm.userData.flames.forEach(f=>{f.scale.set(1,1,.7+Math.random()*.8);});

  if(pm.userData.tailGlows){const k=keys.brake&&playing?1.7:1;pm.userData.tailGlows.forEach(t=>t.scale.set(1.3*k,.8*k,1));}
  const dz0=S.speed*dt,dz=J.st==='turning'?0:dz0;
  if(playing)S.path+=dz;
  stepTiles(dz);
  pm.userData.wheels.forEach(w=>{w.rotation.x-=dz0/pm.userData.wr;});
  lines.forEach(l=>{l.position.z+=dz0*1.4;if(l.position.z>14){l.position.z=-100;l.position.x=(Math.random()-.5)*30;l.position.y=.4+Math.random()*9;}l.scale.z=1+S.speed*.04;});
  lineMat.opacity=Math.max(0,Math.min(THEMES[save.set.tod].line,(S.speed-34)/90));

  for(let i=traffic.length-1;i>=0;i--){
    const c=traffic[i];
    if(!c.arm&&!c.dec&&J.st==='armed'&&J.jt){const zr=c.z-J.jt.position.z;
      if(zr<-8)c.dec=true;
      else if(zr<9){c.dec=true;const pk=J.kind==='X'?(Math.random()<.45?(Math.random()<.5?-1:1):0):(J.kind==='Ll'?-1:J.kind==='Lr'?1:(Math.random()<.5?-1:1));
        if(pk){c.arm=pk;c.zr=zr;c.off=pk*1.8;}}}
    if(c.arm){
      if(!J.jt){world.remove(c.mesh);traffic.splice(i,1);continue;}
      c.zr+=(c.off-c.zr)*Math.min(1,dt*2.5);c.z=J.jt.position.z+c.zr;c.x+=c.arm*c.speed*dt*1.1;
      c.mesh.rotation.y+=(-c.arm*Math.PI/2-c.mesh.rotation.y)*Math.min(1,dt*3.2);c.mesh.position.x=c.x;
      if(Math.abs(c.x)>230){world.remove(c.mesh);traffic.splice(i,1);continue;}
    }else{c.z+=(S.speed-c.speed)*dt;if(S.mode!=='over')laneChangeStep(c,dt,elapsed);}
    c.mesh.position.z=c.z;
    const ud=c.mesh.userData;ud.wheels.forEach(w=>{w.rotation.x-=c.speed*dt/ud.wr;});
    if(c.z>c.hl+40||c.z<-380){world.remove(c.mesh);traffic.splice(i,1);continue;}
    if(playing&&!c.arm){
      const dx=Math.abs(c.x-S.x),near=c.hl+2.6;
      if(Math.abs(c.z)<near)c.minDx=Math.min(c.minDx,dx);
      if(dx<c.hw+C.hw-.15&&Math.abs(c.z)<c.hl+C.hl-.25){crash(c);break;}
      if(!c.passed&&c.z>near){c.passed=true;S.passedN++;if(S.passedN===100){popup('100 CARS PASSED - TRAFFIC CHANGES LANES!','#ffb100');blip(500,1200,.35,'triangle',.15);}
        if(c.minDx<c.hw+C.hw+1.3){const pts=S.boosting?50:25;S.bonus+=pts;bump();popup('NEAR MISS +'+pts);blip(700,1100,.15,'triangle',.15);S.nitro=Math.min(1,S.nitro+.05);}}
    }
  }
  for(let i=pickups.length-1;i>=0;i--){
    const p=pickups[i];p.z+=dz;p.m.position.z=p.z;p.m.rotation.y+=dt*(p.type==='coin'?4:2.5);
    if(p.type==='nitro')p.m.position.y=1.3+Math.sin(elapsed*4)*.2;
    if(p.z>12){world.remove(p.m);pickups.splice(i,1);continue;}
    if(playing&&Math.abs(p.z)<2.6&&Math.abs(p.x-S.x)<1.7){
      world.remove(p.m);pickups.splice(i,1);
      if(p.type==='coin'){S.coins++;S.bonus+=50;S.nitro=Math.min(1,S.nitro+.03);bump();blip(988,1318,.14,'square',.14);}
      else{S.nitro=Math.min(1,S.nitro+.45);popup('NITRO +','#3ab0ff');blip(400,1400,.35,'sawtooth',.2);}
    }
  }
  if(playing){
    S.spawnT-=dt*(S.speed/38);
    if(S.spawnT<=0){if(!jGate())spawnTraffic();S.spawnT=Math.max(.45,1.5-S.time*.012*D.ramp)*D.spawn*(.7+Math.random()*.6);}
    S.coinT-=dt;if(S.coinT<=0){if(!jGate())spawnPickups();S.coinT=4+Math.random()*3;}
  }
  sparks.forEach(s=>{if(s.life<=0)return;s.life-=dt;s.v.y-=22*dt;s.m.position.addScaledVector(s.v,dt);
    if(s.m.position.y<.05){s.m.position.y=.05;s.v.y*=-.35;s.v.x*=.7;s.v.z*=.7;}s.m.scale.setScalar(Math.max(.01,s.life));if(s.life<=0)s.m.visible=false;});

  /* camera */
  if(S.mode==='menu'||S.mode==='over')cam.angle+=dt*(S.mode==='menu'?(screen==='garage'?.5:.3):.18);
  const orbitP=new THREE.Vector3(player.position.x+Math.sin(cam.angle)*cam.R,cam.H+Math.sin(cam.angle*.5)*.25,player.position.z+Math.cos(cam.angle)*cam.R);
  cam.camX+=(S.x*.6-cam.camX)*Math.min(1,dt*4);
  const CD=CAMD[save.set.cam]||CAMD.near,chaseP=new THREE.Vector3(cam.camX,CD.y,CD.z+(S.boosting?1.6:0)),b=cam.blend;
  camera.position.lerpVectors(orbitP,chaseP,b);
  camera.position.x+=(Math.random()-.5)*cam.shake*1.2+(S.boosting?(Math.random()-.5)*.05:0);camera.position.y+=(Math.random()-.5)*cam.shake*1.2;
  const orbitT=new THREE.Vector3(player.position.x,.9,player.position.z),chaseT=new THREE.Vector3(S.x*.35+J.look,1.3,-12);
  const roll=J.roll*b;camera.up.set(Math.sin(roll),Math.cos(roll),0);
  camera.lookAt(orbitT.lerp(chaseT,b));
  camera.fov=62+Math.min(S.speed,90)*.1+cam.fovX+J.fov;
  const w=LW(),h=LH(),off=(w>820&&b<1&&S.mode!=='playing'&&S.mode!=='paused')?-w*.14*(1-b):0;
  if(off)camera.setViewOffset(w,h,off,0,w,h);else{if(camera.view&&camera.view.enabled)camera.clearViewOffset();camera.updateProjectionMatrix();}
  engineSound(S.speed,S.rev);
  if(S.mode==='playing'||S.mode==='over')updateHud();
}
const clock=new THREE.Clock();
function frame(){
  requestAnimationFrame(frame);
  const dt=Math.min(clock.getDelta(),.05);
  if(S.mode!=='paused')update(dt,clock.elapsedTime);
  renderer.render(scene,camera);
}
frame();

/* ================= INPUT ================= */
const map={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'gas',KeyW:'gas',ArrowDown:'brake',KeyS:'brake',Space:'nitro',ShiftLeft:'nitro',ShiftRight:'nitro'};
addEventListener('keydown',e=>{
  if(S.mode==='menu'&&screen==='garage'&&!e.repeat){if(e.code==='ArrowLeft'||e.code==='KeyA'){navCar(-1);e.preventDefault();return;}if(e.code==='ArrowRight'||e.code==='KeyD'){navCar(1);e.preventDefault();return;}}
  if(map[e.code]){keys[map[e.code]]=true;if(S.mode!=='menu'||e.code.indexOf('Arrow')===0||e.code==='Space')e.preventDefault();}
  if(e.repeat)return;
  if(e.code==='KeyM')setMute(!A.muted);
  if(e.code==='KeyP'||e.code==='Escape'){
    if(S.mode==='playing')pauseGame();else if(S.mode==='paused')resumeGame();else if(S.mode==='menu'&&screen!=='main')showScreen('main');
  }
  if(e.code==='Enter'||e.code==='KeyR'||(e.code==='Space'&&S.mode==='menu'&&screen==='main')){
    if(S.mode==='menu'&&screen==='main')startRun();
    else if(S.mode==='over'&&$('#over').style.visibility==='visible')startRun();
  }
});
addEventListener('keyup',e=>{if(map[e.code])keys[map[e.code]]=false;});
addEventListener('blur',()=>{for(const k in keys)keys[k]=false;if(S.mode==='playing')pauseGame();});
$$('#touch button').forEach(b=>{
  const k=b.dataset.k,on=e=>{e.preventDefault();keys[k]=true;b.classList.add('d');},off=e=>{e.preventDefault();keys[k]=false;b.classList.remove('d');};
  b.addEventListener('pointerdown',on);['pointerup','pointercancel','pointerleave'].forEach(ev=>b.addEventListener(ev,off));b.addEventListener('contextmenu',e=>e.preventDefault());
});
addEventListener('resize',()=>{applyRot();renderer.setSize(LW(),LH());camera.aspect=LW()/LH();camera.updateProjectionMatrix();});

/* ================= INTRO ================= */
gsap.from('.logo .ltr',{y:70,rotationX:-80,autoAlpha:0,stagger:.06,duration:.9,ease:'back.out(2)',delay:.2});
gsap.from('#screen-main > *:not(.logo)',{y:24,autoAlpha:0,stagger:.07,duration:.7,ease:'power3.out',delay:.7});
gsap.from('#screen-main',{x:-60,autoAlpha:0,duration:.9,ease:'power3.out'});
/* ---- PWA: install as an app ---- */
(function(){
  const btn=$('#b-install'),standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  if(standalone||!btn)return;let dp=null;const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
  btn.style.display='';
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();dp=e;});
  addEventListener('appinstalled',()=>{btn.style.display='none';popup('APP INSTALLED','#ffb100');});
  async function why(){
    const out=[];
    if(!window.isSecureContext)out.push('This page is not on valid HTTPS (browser shows "Not secure"). Chrome only installs apps from a trusted https:// address.');
    if(!('serviceWorker' in navigator))out.push('Service workers are unavailable here.');
    else{const r=await navigator.serviceWorker.getRegistration().catch(()=>null);if(!r)out.push('Offline worker (sw.js) did not register - usually caused by the HTTPS problem or a missing sw.js file.');}
    try{const r=await fetch('manifest.webmanifest');if(!r.ok)throw 0;const j=await r.json();
      for(const ic of j.icons||[]){const x=await fetch(ic.src);if(!x.ok)out.push('Missing file on server: '+ic.src);}}
    catch(e){out.push('manifest.webmanifest is missing on the server.');}
    return out;}
  btn.addEventListener('click',async()=>{
    if(dp){dp.prompt();await dp.userChoice.catch(()=>{});dp=null;return;}
    if(ios){popup('TAP SHARE, THEN "ADD TO HOME SCREEN"','#ffd24a');return;}
    const o=await why();
    alert(o.length?'Cannot install yet:\n\n- '+o.join('\n- '):'The browser has not offered install yet. Open the browser menu (three dots) and choose "Install app" or "Add to Home screen". If you only see "Create shortcut", reload once and try again.');});
  if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
window.__game={S,keys,startRun,crash,showScreen,toMenu,navCar,setSetting,save,traffic:()=>traffic,spawn:spawnTraffic,tiles,J,world,resetJunctions,camera};
})();
