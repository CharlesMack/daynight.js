/*! daynight.js v1.5.0 | 3D for the web: a WebGL2 deferred renderer, scene graph, controls, picking, spatial audio,
 *  physics, fluids and swarms, a character controller, glTF models, video screens, terrain, oceans, animals and self-repairing saves in one script. https://sayuptalk.com/games/dn/
 *  MIT License | Copyright (c) 2026 Golden Era Holdings / SayUp Talk
 */
(function (root) {
var K3, VAULT;
// ======================================================================= Poly3D (CPU renderer, shared particles)
// Poly3D v3: tiny software 3D renderer for SayUp Talk Games.
// Convex polygons -> G-buffer (depth, object id, polygon id) -> DEFERRED lighting pass (directional + up to 8 point lights, procedural
// textures from reconstructed world position, Bayer 4x4 ordered dithering, distance fog) -> crisp id outlines. Low-res, scaled up pixelated.
// Also: Grid() spatial partitioning for big worlds, and rigid-body shatter shards (R.shatter / R.drawShards).
// Rounded shapes (same API in poly3d-gl.js): R.ell (ellipsoid filling a boxY footprint), R.ball (sphere), R.cap (tapered capsule
// between two points), R.chain (capsules through a list of points). These carry per-vertex normals, so light rolls smoothly over them.
// R.poly also takes optional per-vertex normals (7th argument); cones and cylinders with 7+ segments are smooth-shaded automatically.
// ---- Particles, shared by both renderers. R.emit(kind,x,y,z,count,{d:[dx,dy,dz],sp,sz,r,c:[r,g,b,a]}) spawns; the renderer steps them by
// R.ts (so slow motion slows the smoke too) and draws them: soft depth-faded billboards on WebGL2, small balls on the CPU renderer.
// Preset fields: l life [min,max] frames, s size [start,end], c colour start/end rgba 0-1, sp speed, up lift, g gravity, dr drag, spr spread,
// add additive glow, lit takes scene light, st streak along velocity, spin, fade (fade in and out), wind (pushed by R.wind).
const P3P={
 smoke:{l:[70,120],s:[.28,1.8],c:[[.82,.8,.76,.5],[.62,.6,.58,0]],sp:.035,up:.0022,dr:.965,spr:.6,lit:1,wind:1},
 dust:{l:[40,90],s:[.3,1.6],c:[[.82,.68,.5,.42],[.78,.66,.5,0]],sp:.07,up:.0008,dr:.93,spr:1,lit:1,wind:1},
 flash:{l:[3,6],s:[.75,.25],c:[[1,.92,.6,1],[1,.55,.2,0]],sp:0,add:1},
 spark:{l:[12,24],s:[.08,.02],c:[[1,.9,.55,1],[1,.45,.1,0]],sp:.2,g:.012,dr:.97,spr:1,add:1,st:2.5},
 glass:{l:[30,55],s:[.09,.05],c:[[.65,.95,.75,.95],[.65,.95,.75,0]],sp:.15,g:.012,dr:.98,spr:1,lit:1,spin:.3},
 money:{l:[80,120],s:[.22,.2],c:[[.5,.82,.42,1],[.5,.82,.42,0]],sp:.11,up:.0006,g:.003,dr:.95,spr:1,lit:1,spin:.25,wind:1},
 steam:{l:[90,150],s:[.8,3.8],c:[[.96,.96,.96,.55],[.9,.9,.92,0]],sp:.05,up:.004,dr:.975,spr:.4,lit:1,wind:1},
 fire:{l:[18,36],s:[.45,.08],c:[[1,.75,.3,.9],[1,.25,.05,0]],sp:.02,up:.006,dr:.96,spr:.3,add:1},
 ember:{l:[40,80],s:[.05,.02],c:[[1,.7,.3,1],[1,.3,.05,0]],sp:.03,up:.004,dr:.98,spr:.5,add:1,wind:1},
 mote:{l:[200,320],s:[.05,.05],c:[[1,.92,.75,0],[1,.92,.75,0]],sp:.008,dr:.995,spr:1,add:1,fade:1,wind:1},
 splash:{l:[18,34],s:[.12,.05],c:[[.75,.88,1,.85],[.75,.88,1,0]],sp:.12,g:.014,dr:.97,spr:1,lit:1},
 hay:{l:[60,110],s:[.12,.1],c:[[.9,.8,.4,1],[.9,.8,.4,0]],sp:.06,g:.002,dr:.95,spr:1,lit:1,spin:.2,wind:1},
 rain:{l:[26,40],s:[.016,.014],c:[[.78,.85,.98,.42],[.78,.85,.98,.3]],sp:.42,g:.004,dr:1,spr:.03,add:1,st:5,wind:1,die:1},
 spit:{l:[16,28],s:[.022,.01],c:[[.93,.95,.98,.95],[.9,.93,.96,0]],sp:.1,g:.007,dr:.97,spr:.35,lit:1,die:1},
 drip:{l:[10,18],s:[.05,.02],c:[[.8,.88,1,.5],[.8,.88,1,0]],sp:.03,up:.002,dr:.9,spr:1,add:1}};
function P3FX(){const L=[],F={L,wind:[0,0,0],
 emit(k,x,y,z,n,o){const P=P3P[k];if(!P)return;o=o||{};const r=()=>Math.random()*2-1;for(let i=0;i<(n||1)&&L.length<1600;i++){const sp=P.sp*(o.sp||1)*(.4+Math.random()*.9),d=o.d,e=P.spr||0;
   let vx=r()*e,vy=r()*e*.5+(P.up?.3:.15),vz=r()*e;if(d){vx+=d[0]*2;vy+=d[1]*2;vz+=d[2]*2}const vl=Math.hypot(vx,vy,vz)||1,rr=o.r||0;
   L.push({k:P,x:x+r()*rr,y:y+r()*rr*.5,z:z+r()*rr,vx:vx/vl*sp,vy:vy/vl*sp,vz:vz/vl*sp,a:0,l:P.l[0]+Math.random()*(P.l[1]-P.l[0]),sz:(o.sz||1)*(.8+Math.random()*.4),rot:Math.random()*6.28,c:o.c})}},
 step(ts){const w=F.wind;for(let i=L.length-1;i>=0;i--){const p=L[i],P=p.k;p.a+=ts;if(p.a>=p.l){L[i]=L[L.length-1];L.pop();continue}const dr=Math.pow(P.dr||1,ts);p.vx*=dr;p.vy*=dr;p.vz*=dr;p.vy+=((P.up||0)-(P.g||0))*ts;
   if(P.wind){p.vx+=w[0]*ts;p.vy+=w[1]*ts;p.vz+=w[2]*ts}p.x+=p.vx*ts;p.y+=p.vy*ts;p.z+=p.vz*ts;p.rot+=(P.spin||0)*ts;if(p.y<.02&&P.die){p.a=p.l;continue}if(p.y<.02&&P.g){p.y=.02;p.vy*=-.3;p.vx*=.6;p.vz*=.6}}},
 // fn(p, size, r,g,b,a) for every live particle
 each(fn){for(const p of L){const P=p.k,t=p.a/p.l,c0=p.c||P.c[0],c1=p.c?[p.c[0],p.c[1],p.c[2],0]:P.c[1],a=P.fade?Math.sin(t*Math.PI)*.85:c0[3]+(c1[3]-c0[3])*t;
   fn(p,(P.s[0]+(P.s[1]-P.s[0])*t)*p.sz,c0[0]+(c1[0]-c0[0])*t,c0[1]+(c1[1]-c0[1])*t,c0[2]+(c1[2]-c0[2])*t,a)}}};return F}
function Grid(cs){const m=new Map();return{add(o,x,z){const k=Math.floor(x/cs)+','+Math.floor(z/cs);let a=m.get(k);if(!a)m.set(k,a=[]);a.push(o)},
 near(x,z,r){const o=[],i0=Math.floor((x-r)/cs),i1=Math.floor((x+r)/cs),j0=Math.floor((z-r)/cs),j1=Math.floor((z+r)/cs);for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const a=m.get(i+','+j);if(a)for(const e of a)o.push(e)}return o}}}
// Loose quadtree: items need .x and .z. walk(vis,fn) skips whole subtrees where vis(cx,cz,radius) is false (frustum/distance culling for huge worlds).
function Quad(x0,z0,x1,z1,cap){cap=cap||8;const mk=(a,b,c,d,dp)=>({b:[a,b,c,d],it:[],ch:null,dp}),root=mk(x0,z0,x1,z1,0);
 const ins=(n,o)=>{if(n.ch){const mx=(n.b[0]+n.b[2])/2,mz=(n.b[1]+n.b[3])/2;return ins(n.ch[(o.x>=mx?1:0)+(o.z>=mz?2:0)],o)}n.it.push(o);
  if(n.it.length>cap&&n.dp<9){const[a,b,c,d]=n.b,mx=(a+c)/2,mz=(b+d)/2;n.ch=[mk(a,b,mx,mz,n.dp+1),mk(mx,b,c,mz,n.dp+1),mk(a,mz,mx,d,n.dp+1),mk(mx,mz,c,d,n.dp+1)];const its=n.it;n.it=[];its.forEach(q=>ins(n,q))}};
 const walk=(n,vis,fn)=>{const cx=(n.b[0]+n.b[2])/2,cz=(n.b[1]+n.b[3])/2;if(!vis(cx,cz,Math.hypot(n.b[2]-n.b[0],n.b[3]-n.b[1])/2+6))return;if(n.ch)n.ch.forEach(c=>walk(c,vis,fn));else n.it.forEach(fn)};
 return{add(o){ins(root,o)},walk(vis,fn){walk(root,vis,fn)},near(x,z,r){const o=[];walk(root,(cx,cz,rr)=>Math.hypot(cx-x,cz-z)<=r+rr,q=>{if(Math.hypot(q.x-x,q.z-z)<=r)o.push(q)});return o}}}
// ---- Camera collision, shared by every renderer (R3, R3GL and the worker proxy R3W; R3A hooks it in). A game that follows a
// character sets R.focus=[x,y,z,scale,own,noArm] before R.cam(...): the point the camera must keep in sight (about chest height),
// then optional: scale (1 = a person; bigger for a dinosaur or a car), own (how far the followed body reaches back toward the
// camera from that point, for vehicles: the arm starts past it and the cut-out spares it), noArm (1 = keep the cut-out only). R.cam then sweeps a sphere (P3CAM.r) from the focus out to the asked-for camera position and parks the camera
// short of the first solid: a spring arm. It snaps in at once when something comes between and eases back out over a few frames.
// The colliders are what the scene itself draws: boxes (walls, floors, ceilings, crates, cars), big polygons and thick cylinders
// (pillars, trunks) drawn each frame, plus, inside R.bake, big grounded rocks and thick pipes too. Small parts, characters and
// floating canopies never push the camera: on WebGL2 the occlusion cut-out fades them, and anything else nearer than the focus inside
// the ellipse round it, so nothing hides the player. R.focus clears itself after each R.flush, so cut-scenes and fixed cameras are
// untouched. R._cc.h / R._cc.L: the safe and the asked-for arm length last frame (for tests).
const P3CAM={r:.26,cell:4,st:0,
 hook(R){if(!R||R._cc)return R;const cc=R._cc={bk:{},cur:new Set(),last:new Set(),fr:[],nx:[],rec:null,bake:0,inn:0,d:-1,f:null,h:0,L:0};
  const wrap=(name,kind,bakedOnly)=>{const o=R[name];if(typeof o!=='function')return;R[name]=function(a,b,c,d,e,f,g,h,i,j,k){if(cc.inn||!cc.rec||(bakedOnly&&!cc.bake))return o.call(R,a,b,c,d,e,f,g,h,i,j,k);
   P3CAM.add(cc.rec,kind,[a,b,c,d,e,f,g,h,i,j,k],cc.bake);cc.inn=1;try{return o.call(R,a,b,c,d,e,f,g,h,i,j,k)}finally{cc.inn=0}}};
  wrap('box','b');wrap('boxY','y');wrap('poly','p');wrap('cyl','c');wrap('ell','e',1);wrap('cap','k',1);
  const ob=R.bake;if(typeof ob==='function')R.bake=function(key,fn){if(cc.bk[key]||typeof fn!=='function')return ob.call(R,key,fn);const L=[],sr=cc.rec,sb=cc.bake;cc.rec=L;cc.bake=1;
   try{return ob.call(R,key,fn)}finally{cc.rec=sr;cc.bake=sb;cc.bk[key]=P3CAM.grid(L)}};
  const od=R.drawBaked;if(typeof od==='function')R.drawBaked=function(key){const r=od.call(R,key);if(r)cc.cur.add(key);return r};
  const ou=R.unbake;if(typeof ou==='function')R.unbake=function(key){delete cc.bk[key];return ou.call(R,key)};
  const oc=R.cam;R.cam=function(x,y,z,yaw,pit){const f=R.focus;if(f&&f.length>=3&&isFinite(f[0]+f[1]+f[2])&&!f[5]){const q=P3CAM.arm(cc,f,x,y,z);x=q[0];y=q[1];z=q[2];cc.rec=cc.nx}else{cc.d=-1;cc.f=null;cc.rec=null}return oc.call(R,x,y,z,yaw,pit)};
  const of=R.flush;R.flush=function(o){try{return of.call(R,o)}finally{cc.fr=cc.nx;cc.nx=[];cc.last=cc.cur;cc.cur=new Set();cc.rec=null;R.focus=null}};
  return R},
 // what counts as a collider (k: b box, y boxY, p poly, c cyl, e ell/ball, k cap/chain link); bk = inside R.bake
 add(L,k,a,bk){let c=null;
  if(k==='b'||k==='y'){const x=a[0],y=a[1],z=a[2],sx=Math.abs(a[3]),sy=a[4],sz=Math.abs(a[5]),yaw=k==='y'?(a[6]||0):0,s=[sx,Math.abs(sy),sz].sort((p,q)=>q-p);
   if(!(s[0]>=1&&s[1]>=.35))return;const hx=sx/2,hz=sz/2,c0=Math.cos(yaw),s0=Math.sin(yaw),ex=Math.abs(c0)*hx+Math.abs(s0)*hz,ez=Math.abs(s0)*hx+Math.abs(c0)*hz,y0=Math.min(y,y+sy),y1=Math.max(y,y+sy);
   c={t:0,x,z,y0,y1,hx,hz,c:c0,s:s0,b:[x-ex,y0,z-ez,x+ex,y1,z+ez]}}
  else if(k==='p'){const P=a[0];if(!P||P.length<3||a[4])return;let nx=0,ny=0,nz=0;const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9];
   for(let i=0;i<P.length;i++){const q=P[i],r=P[(i+1)%P.length];nx+=(q[1]-r[1])*(q[2]+r[2]);ny+=(q[2]-r[2])*(q[0]+r[0]);nz+=(q[0]-r[0])*(q[1]+r[1]);for(let j=0;j<3;j++){if(q[j]<b[j])b[j]=q[j];if(q[j]>b[j+3])b[j+3]=q[j]}}
   const nl=Math.hypot(nx,ny,nz);if(nl<1.6)return;nx/=nl;ny/=nl;nz/=nl;const V=P.map(q=>[q[0],q[1],q[2]]);c={t:1,V,n:[nx,ny,nz],d:nx*V[0][0]+ny*V[0][1]+nz*V[0][2],b}}
  else if(k==='c'){const x=a[0],y=a[1],z=a[2],r=a[3],hh=a[4];if(!(r>=.18&&hh>=.6))return;c={t:2,x,z,r,y0:y,y1:y+hh,b:[x-r,y,z-r,x+r,y+hh,z+r]}}
  else if(k==='e'){if(!bk)return;const x=a[0],y=a[1],z=a[2],sx=a[3],sy=a[4],sz=a[5],yaw=a[6]||0;if(!(Math.min(sx,sy,sz)>=1&&y<=.6))return;const m=Math.max(sx,sz)/2;
   c={t:3,x,y:y+sy/2,z,a:sx/2,bb:sy/2,cc:sz/2,c:Math.cos(yaw),s:Math.sin(yaw),b:[x-m,y,z-m,x+m,y+sy,z+m]}}
  else if(k==='k'){if(!bk)return;const p=a[0],q=a[1],r=Math.max(a[2],a[3]);if(!(r>=.3&&Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])>=1))return;
   c={t:4,p:[p[0],p[1],p[2]],q:[q[0],q[1],q[2]],r,b:[Math.min(p[0],q[0])-r,Math.min(p[1],q[1])-r,Math.min(p[2],q[2])-r,Math.max(p[0],q[0])+r,Math.max(p[1],q[1])+r,Math.max(p[2],q[2])+r]}}
  if(c)L.push(c)},
 key:(i,j)=>(i+50000)*100000+(j+50000),
 grid(L){const G={m:new Map(),big:[],n:L.length},C=P3CAM.cell;for(const c of L){const b=c.b,i0=Math.floor(b[0]/C),i1=Math.floor(b[3]/C),j0=Math.floor(b[2]/C),j1=Math.floor(b[5]/C);
   if((i1-i0+1)*(j1-j0+1)>64){G.big.push(c);continue}for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const k=P3CAM.key(i,j);let a=G.m.get(k);if(!a)G.m.set(k,a=[]);a.push(c)}}return G},
 // the safe arm length from f along the unit vector u, at most L, for a sphere of radius r
 cast(cc,f,u,L,r,sc){let best=L;cc.hc=null;sc=sc||1;const st=++P3CAM.st,big=3*sc,pad=.35*sc,ex=f[0]+u[0]*L,ey=f[1]+u[1]*L,ez=f[2]+u[2]*L,
   x0=Math.min(f[0],ex)-r,x1=Math.max(f[0],ex)+r,y0=Math.min(f[1],ey)-r,y1=Math.max(f[1],ey)+r,z0=Math.min(f[2],ez)-r,z1=Math.max(f[2],ez)+r,
   test=c=>{if(c.st===st)return;c.st=st;const b=c.b;if(b[0]>x1||b[3]<x0||b[1]>y1||b[4]<y0||b[2]>z1||b[5]<z0)return;
    if(b[3]-b[0]<big&&b[4]-b[1]<big&&b[5]-b[2]<big&&f[0]>b[0]-pad&&f[0]<b[3]+pad&&f[1]>b[1]-pad&&f[1]<b[4]+pad&&f[2]>b[2]-pad&&f[2]<b[5]+pad)return; // a small thing at the focus: the player's own kit
    const t=P3CAM.hit(c,f,u,r);if(t<best){best=t;cc.hc=c}};
  for(const c of cc.fr)test(c);
  const C=P3CAM.cell,i0=Math.floor(x0/C),i1=Math.floor(x1/C),j0=Math.floor(z0/C),j1=Math.floor(z1/C);
  for(const k of cc.last){const G=cc.bk[k];if(!G||!G.n)continue;for(const c of G.big)test(c);for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const a=G.m.get(P3CAM.key(i,j));if(a)for(const c of a)test(c)}}
  return Math.max(0,best)},
 hit(c,f,u,r){const I=Infinity;
  if(c.t===0){const dx=f[0]-c.x,dz=f[2]-c.z,px=dx*c.c+dz*c.s,pz=-dx*c.s+dz*c.c,ux=u[0]*c.c+u[2]*c.s,uz=-u[0]*c.s+u[2]*c.c,hy=(c.y1-c.y0)/2,py=f[1]-(c.y0+hy),uy=u[1];
   if(Math.abs(px)<c.hx&&Math.abs(pz)<c.hz&&Math.abs(py)<hy)return I; // inside it: a room shell or a trigger
   const rr=Math.abs(px)<c.hx+r&&Math.abs(pz)<c.hz+r&&Math.abs(py)<hy+r?0:r;let tn=-I,tx=I;
   for(const[p,v,h]of[[px,ux,c.hx+rr],[py,uy,hy+rr],[pz,uz,c.hz+rr]]){if(Math.abs(v)<1e-9){if(Math.abs(p)>h)return I;continue}let a=(-h-p)/v,b=(h-p)/v;if(a>b){const q=a;a=b;b=q}if(a>tn)tn=a;if(b<tx)tx=b;if(tn>tx)return I}
   return tx<0?I:Math.max(0,tn)}
  if(c.t===1){const n=c.n,d0=n[0]*f[0]+n[1]*f[1]+n[2]*f[2]-c.d,s=d0<0?-1:1,dd=s*d0,du=s*(n[0]*u[0]+n[1]*u[1]+n[2]*u[2]);if(du>-1e-6)return I;
   const t=Math.max(0,(dd-r)/-du),q=[f[0]+u[0]*t,f[1]+u[1]*t,f[2]+u[2]*t],e=n[0]*q[0]+n[1]*q[1]+n[2]*q[2]-c.d;q[0]-=n[0]*e;q[1]-=n[1]*e;q[2]-=n[2]*e;
   const V=c.V,tol=r*.7;let okP=true,okN=true;for(let i=0;i<V.length;i++){const a=V[i],b=V[(i+1)%V.length],ex=b[0]-a[0],ey=b[1]-a[1],ez=b[2]-a[2],
     mx=ey*n[2]-ez*n[1],my=ez*n[0]-ex*n[2],mz=ex*n[1]-ey*n[0],ml=Math.hypot(mx,my,mz);if(ml<1e-9)continue;const sd=(mx*(q[0]-a[0])+my*(q[1]-a[1])+mz*(q[2]-a[2]))/ml;if(sd<-tol)okP=false;if(sd>tol)okN=false}
   return okP||okN?t:I}
  if(c.t===2){const ox=f[0]-c.x,oz=f[2]-c.z,o2=ox*ox+oz*oz;if(o2<c.r*c.r&&f[1]>c.y0&&f[1]<c.y1)return I;
   const rr=o2<(c.r+r)*(c.r+r)&&f[1]>c.y0-r&&f[1]<c.y1+r?0:r,R2=(c.r+rr)*(c.r+rr),a=u[0]*u[0]+u[2]*u[2],b=ox*u[0]+oz*u[2],cq=o2-R2;let t0,t1;
   if(a<1e-9){if(cq>0)return I;t0=-I;t1=I}else{const D=b*b-a*cq;if(D<0)return I;const sq=Math.sqrt(D);t0=(-b-sq)/a;t1=(-b+sq)/a}
   let y0=-I,y1=I;if(Math.abs(u[1])>1e-9){y0=(c.y0-rr-f[1])/u[1];y1=(c.y1+rr-f[1])/u[1];if(y0>y1){const q=y0;y0=y1;y1=q}}else if(f[1]<c.y0-rr||f[1]>c.y1+rr)return I;
   const tn=Math.max(t0,y0),tx=Math.min(t1,y1);return tn>tx||tx<0?I:Math.max(0,tn)}
  if(c.t===3){const dx=f[0]-c.x,dz=f[2]-c.z,px=dx*c.c+dz*c.s,pz=-dx*c.s+dz*c.c,py=f[1]-c.y,ux=u[0]*c.c+u[2]*c.s,uz=-u[0]*c.s+u[2]*c.c,uy=u[1];
   if((px/c.a)**2+(py/c.bb)**2+(pz/c.cc)**2<1)return I;let A=c.a+r,B=c.bb+r,C=c.cc+r;if((px/A)**2+(py/B)**2+(pz/C)**2<1){A=c.a;B=c.bb;C=c.cc}
   const ox=px/A,oy=py/B,oz=pz/C,vx=ux/A,vy=uy/B,vz=uz/C,a=vx*vx+vy*vy+vz*vz,b=ox*vx+oy*vy+oz*vz,cq=ox*ox+oy*oy+oz*oz-1,D=b*b-a*cq;if(D<0||a<1e-12)return I;const t=(-b-Math.sqrt(D))/a;return t<0?I:t}
  if(c.t===4){const p=c.p,q=c.q,ba=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],oa=[f[0]-p[0],f[1]-p[1],f[2]-p[2]],dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2],baba=dot(ba,ba),k=Math.max(0,Math.min(1,dot(oa,ba)/baba)),
    ds=Math.hypot(oa[0]-ba[0]*k,oa[1]-ba[1]*k,oa[2]-ba[2]*k);if(ds<c.r)return I;const Rr=ds<c.r+r?c.r:c.r+r,bard=dot(ba,u),baoa=dot(ba,oa),rdoa=dot(u,oa),oaoa=dot(oa,oa),
    a=baba-bard*bard,b=baba*rdoa-baoa*bard,cq=baba*oaoa-baoa*baoa-Rr*Rr*baba,h=b*b-a*cq;
   if(h>=0&&Math.abs(a)>1e-12){const t=(-b-Math.sqrt(h))/a,y=baoa+t*bard;if(y>0&&y<baba)return t<0?I:t;const oc=y<=0?oa:[f[0]-q[0],f[1]-q[1],f[2]-q[2]],b2=dot(u,oc),c2=dot(oc,oc)-Rr*Rr,h2=b2*b2-c2;if(h2>0){const t2=-b2-Math.sqrt(h2);return t2<0?I:t2}}
   return I}
  return I},
 // the spring arm: f focus, (x,y,z) the asked-for camera; snaps in, eases out, starts afresh on a cut (the focus jumps 3 m)
 arm(cc,f,x,y,z){const dx=x-f[0],dy=y-f[1],dz=z-f[2],L=Math.hypot(dx,dy,dz),own=Math.max(0,Math.min(f[4]||0,L-.3));cc.L=L;if(L<.05){cc.h=L;return[x,y,z]}const u=[dx/L,dy/L,dz/L],
   o=own?[f[0]+u[0]*own,f[1]+u[1]*own,f[2]+u[2]*own]:f;let h=own+P3CAM.cast(cc,o,u,L-own,P3CAM.r,f[3]);
  h=Math.max(Math.min(L,own+.3),h);cc.h=h;const cut=!cc.f||Math.hypot(f[0]-cc.f[0],f[1]-cc.f[1],f[2]-cc.f[2])>3;cc.f=[f[0],f[1],f[2]];
  if(cc.d<0||cut||h<=cc.d)cc.d=h;else cc.d=Math.min(h,cc.d+(h-cc.d)*.15+.01);const d=Math.min(cc.d,L);return[f[0]+u[0]*d,f[1]+u[1]*d,f[2]+u[2]*d]}};
if(typeof window!=='undefined')window.P3CAM=P3CAM;
function R3(g,W,H,w,h){
 const off=document.createElement('canvas');off.width=w;off.height=h;
 const oc=off.getContext('2d'),img=oc.createImageData(w,h),px=img.data,zb=new Float32Array(w*h),ib=new Int32Array(w*h),pb=new Int32Array(w*h),nb=new Float32Array(w*h*3),NT=[0,0,0],
  B=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5],F0=h*.95,LT0=[.4,.8,-.35].map((v,i,a)=>v/Math.hypot(...a)),fr=v=>v-Math.floor(v),hs=(a,b,c)=>fr(Math.sin(a*12.9898+b*78.233+c*37.719)*43758.5453);
 let F=F0,LT=LT0,cx=0,cy=0,cz=0,cw=1,sw=0,cp=1,sp=0,sk=[[20,28,60],[120,170,220]],pc=[],pn=[],pe=[],pt=[],ps=[],pm=[],bxl=[],lt=[],sh=[];const fxp=P3FX();
 const tr=p=>{const x=p[0]-cx,y=p[1]-cy,z=p[2]-cz,x1=x*cw-z*sw,z1=x*sw+z*cw;return[x1,y*cp+z1*sp,-y*sp+z1*cp]};
 // near-plane clip; extra components (per-vertex normals) are interpolated along with the position
 const clip=V=>{const o=[];for(let i=0;i<V.length;i++){const a=V[i],b=V[(i+1)%V.length],ia=a[2]>=.1,ibb=b[2]>=.1;if(ia)o.push(a);if(ia!==ibb){const t=(.1-a[2])/(b[2]-a[2]),q=a.map((v,k)=>v+(b[k]-v)*t);q[2]=.1;o.push(q)}}return o};
 const nrm=i=>{const k=i*3,a=nb[k],b=nb[k+1],c=nb[k+2],l=Math.sqrt(a*a+b*b+c*c)||1;NT[0]=a/l;NT[1]=b/l;NT[2]=c/l;return NT};
 function tri(A,Bv,C,pi,id){const x0=A[0],y0=A[1],x1=Bv[0],y1=Bv[1],x2=C[0],y2=C[1],ar=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0),sm=A.length>3;if(!ar)return;
  const mnx=Math.max(0,Math.floor(Math.min(x0,x1,x2))),mxx=Math.min(w-1,Math.ceil(Math.max(x0,x1,x2))),mny=Math.max(0,Math.floor(Math.min(y0,y1,y2))),mxy=Math.min(h-1,Math.ceil(Math.max(y0,y1,y2))),iz0=1/A[2],iz1=1/Bv[2],iz2=1/C[2];
  const d0x=(y1-y2)/ar,d0y=(x2-x1)/ar,d1x=(y2-y0)/ar,d1y=(x0-x2)/ar,X0=mnx+.5,Y0=mny+.5;let r0=((x1-X0)*(y2-Y0)-(x2-X0)*(y1-Y0))/ar,r1=((x2-X0)*(y0-Y0)-(x0-X0)*(y2-Y0))/ar;
  for(let y=mny;y<=mxy;y++,r0+=d0y,r1+=d1y){let w0=r0,w1=r1;for(let x=mnx;x<=mxx;x++,w0+=d0x,w1+=d1x){const w2=1-w0-w1;if(w0<0||w1<0||w2<0)continue;
   const z=1/(w0*iz0+w1*iz1+w2*iz2),i=y*w+x;if(z>=zb[i])continue;zb[i]=z;ib[i]=id;pb[i]=pi+1;
   if(sm){const a=w0*iz0*z,b=w1*iz1*z,c=w2*iz2*z,k=i*3;nb[k]=A[3]*a+Bv[3]*b+C[3]*c;nb[k+1]=A[4]*a+Bv[4]*b+C[4]*c;nb[k+2]=A[5]*a+Bv[5]*b+C[5]*c}}}}
 // smooth surface from rings of [point, normal]; the first and last rings are poles (one repeated point), so they become triangles
 function surf(G,col,id,c,em,tx){const n=G.length-1;for(let i=0;i<n;i++){const A=G[i],Bq=G[i+1];for(let j=0;j<A.length-1;j++){
  if(i===0)R.poly([A[j][0],Bq[j+1][0],Bq[j][0]],col,id,c,em,tx,[A[j][1],Bq[j+1][1],Bq[j][1]]);
  else if(i===n-1)R.poly([A[j][0],A[j+1][0],Bq[j][0]],col,id,c,em,tx,[A[j][1],A[j+1][1],Bq[j][1]]);
  else R.poly([A[j][0],A[j+1][0],Bq[j+1][0],Bq[j][0]],col,id,c,em,tx,[A[j][1],A[j+1][1],Bq[j+1][1],Bq[j][1]])}}}
 // view-space test + level of detail: returns segment count for a shape of radius rad at p, or 0 when it is off screen / sub-pixel
 function lod(p,rad,mx,rs){const v=tr(p);if(v[2]<-rad)return 0;const zz=Math.max(.1,v[2]),m=rad*1.2;if(Math.abs(v[0])-m>(zz+m)*w/2/F||Math.abs(v[1])-m>(zz+m)*h/2/F)return 0;
  return rad/zz*F<.45?0:Math.max(5,Math.min(mx,Math.ceil((rs||rad)/zz*F*.6)))}
 // procedural textures evaluated per pixel in the lighting pass from world position (returns a brightness multiplier)
 function tex(t,x,y,z,tm){switch(t){
  case 1:{const u=x+z,r=Math.floor(y*3),f=fr(u*2+(r&1)*.5);return(f<.1||fr(y*3)<.12)?.45:.85+.15*hs(Math.floor(u*2+(r&1)*.5),r,0)}
  case 2:return fr((x+z)*5+Math.sin(y*4)*.4)>.55?1:.6;
  case 3:return .65+.35*hs(Math.floor(x*5),Math.floor(y*5),Math.floor(z*5));
  case 4:return .78+.22*Math.sin((x+z)*4+tm*.05)*Math.sin((x-z)*3+tm*.04);
  case 5:return((Math.floor(x)+Math.floor(z))&1)?1:.65;
  case 6:return .8+.2*hs(Math.floor(x*2),0,Math.floor(z*2));
  case 7:{let m=.85;if(Math.abs(z)<.2&&fr(x*.25)<.5)m=1.7;else if(Math.abs(Math.abs(z)-5.6)<.12)m=1.4;return m}
  case 8:return fr(x*3+z*3)<.15||fr(y*3)<.1?.5:1}return 1}
 const R={A:.5,D:.6,t:0,fog:70,ao:.3,hfog:0,shadow:0,spec:0,ts:1,zoom:1,sun:null,fx:null,wind:null,gl:false,
  cam(x,y,z,yaw,pitch){cx=x;cy=y;cz=z;cw=Math.cos(yaw);sw=Math.sin(yaw);cp=Math.cos(pitch);sp=Math.sin(pitch);F=F0*(R.zoom||1)},
  emit(...a){fxp.emit(...a)},pbr(sp){R.spec=Math.min(1,sp||0)},skinMesh(){return null},skinDraw(){return false},skinned(){return false},bake(k,fn){(R._bk||(R._bk={}))[k]=fn;return{key:k}},drawBaked(k){const f=R._bk&&R._bk[k];if(f)f(R);return !!f},unbake(k){if(R._bk)delete R._bk[k]},baked(k){return !!(R._bk&&R._bk[k])},
  sky(a,b){sk=[a,b]},
  light(x,y,z,r,gg,b,rad,I){if(lt.length<8)lt.push([x,y,z,r,gg,b,rad,I||1])},
  clear(){for(let y=0;y<h;y++){const v=y/h*6,lo=v|0;for(let x=0;x<w;x++){const k=Math.min(6,lo+((v-lo)>B[(y&3)*4+(x&3)]/16?1:0))/6,i=(y*w+x)*4;for(let c=0;c<3;c++)px[i+c]=sk[0][c]+(sk[1][c]-sk[0][c])*k;px[i+3]=255}}zb.fill(1e9);ib.fill(0);pb.fill(0);pc.length=pn.length=pe.length=pt.length=ps.length=pm.length=bxl.length=lt.length=0},
  // P: convex polygon [[x,y,z],...]. ctr: solid's center (outward normal + backface cull); omit = two-sided. em: emissive. tx: texture id (see tex()).
  // N (optional): one outward normal per vertex for smooth shading; without it the face is flat-shaded.
  poly(P,col,id,ctr,em,tx,N){const a=P[0],b=P[1],c=P[2];let nx=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),nz=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
   const nl=Math.hypot(nx,ny,nz)||1;nx/=nl;ny/=nl;nz/=nl;const r=ctr||[cx,cy,cz],d=(a[0]-r[0])*nx+(a[1]-r[1])*ny+(a[2]-r[2])*nz;
   if(ctr?d<0:d>0){nx=-nx;ny=-ny;nz=-nz}if(ctr&&(cx-a[0])*nx+(cy-a[1])*ny+(cz-a[2])*nz<=0)return;
   const V=clip(N?P.map((p,k)=>{const t=tr(p),q=N[k];t.push(q[0],q[1],q[2]);return t}):P.map(tr));if(V.length<3)return;const pi=pc.length;pc.push(col);pn.push([nx,ny,nz]);pe.push(em?1:0);pt.push(tx||0);ps.push(R.spec);pm.push(N?1:0);
   const S=V.map(v=>{const s=[w/2+v[0]/v[2]*F,h/2-v[1]/v[2]*F,v[2]];if(N)s.push(v[3],v[4],v[5]);return s});for(let i=1;i<S.length-1;i++)tri(S[0],S[i],S[i+1],pi,id)},
  box(x,y,z,sx,sy,sz,col,id,em,tx){const a=sx/2,b=sz/2;if(R.shadow&&!em&&bxl.length<900)bxl.push([x-a,y,z-b,x+a,y+sy,z+b]);const c=[x,y+sy/2,z],p=(dx,dy,dz)=>[x+dx,y+dy,z+dz],P=[p(-a,0,-b),p(a,0,-b),p(a,sy,-b),p(-a,sy,-b),p(-a,0,b),p(a,0,b),p(a,sy,b),p(-a,sy,b)];
   [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]].forEach(f=>R.poly(f.map(i=>P[i]),col,id,c,em,tx))},
  boxY(x,y,z,sx,sy,sz,yaw,col,id,em,tx){const a=sx/2,b=sz/2,c0=Math.cos(yaw),s0=Math.sin(yaw),q=(dx,dy,dz)=>[x+dx*c0-dz*s0,y+dy,z+dx*s0+dz*c0],c=q(0,sy/2,0),P=[q(-a,0,-b),q(a,0,-b),q(a,sy,-b),q(-a,sy,-b),q(-a,0,b),q(a,0,b),q(a,sy,b),q(-a,sy,b)];
   [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]].forEach(f=>R.poly(f.map(i=>P[i]),col,id,c,em,tx))},
  // cones/cylinders: n < 7 stays faceted on purpose (pyramids, crates); n >= 7 gets smooth side normals so it reads as round
  cone(x,y,z,r,hh,n,col,id,tx){const c=[x,y+hh*.35,z],bs=[],sl=Math.hypot(r,hh)||1,N=k=>{const t=k/n*6.2832;return[Math.cos(t)*hh/sl,r/sl,Math.sin(t)*hh/sl]};for(let i=0;i<n;i++){const t=i/n*6.2832;bs.push([x+Math.cos(t)*r,y,z+Math.sin(t)*r])}R.poly(bs,col,id,c,0,tx);
   for(let i=0;i<n;i++)R.poly([bs[i],bs[(i+1)%n],[x,y+hh,z]],col,id,c,0,tx,n>=7?[N(i),N(i+1),N(i+.5)]:undefined)},
  cyl(x,y,z,r,hh,n,col,id,tx){const c=[x,y+hh/2,z],lo=[],hi=[],N=k=>{const t=k/n*6.2832;return[Math.cos(t),0,Math.sin(t)]};for(let i=0;i<n;i++){const t=i/n*6.2832,qx=x+Math.cos(t)*r,qz=z+Math.sin(t)*r;lo.push([qx,y,qz]);hi.push([qx,y+hh,qz])}R.poly(lo,col,id,c,0,tx);R.poly(hi,col,id,c,0,tx);
   for(let i=0;i<n;i++)R.poly([lo[i],lo[(i+1)%n],hi[(i+1)%n],hi[i]],col,id,c,0,tx,n>=7?[N(i),N(i+1),N(i+1),N(i)]:undefined)},
  // ellipsoid inscribed in the same footprint as boxY(x,y,z,sx,sy,sz,yaw): base at y, full sizes sx/sy/sz, turned by yaw
  ell(x,y,z,sx,sy,sz,yaw,col,id,em,tx){const rx=Math.max(1e-4,sx/2),ry=Math.max(1e-4,sy/2),rz=Math.max(1e-4,sz/2),yc=y+ry,c=[x,yc,z],sg=lod(c,Math.max(rx,ry,rz),14);if(!sg)return;
   const rg=Math.max(3,Math.ceil(sg/2)),c0=Math.cos(yaw||0),s0=Math.sin(yaw||0),G=[];
   for(let i=0;i<=rg;i++){const ph=i/rg*Math.PI,sp_=Math.sin(ph),cq=Math.cos(ph),row=[];for(let j=0;j<=sg;j++){const th=j/sg*6.2832,ux=sp_*Math.cos(th),uz=sp_*Math.sin(th),lx=ux*rx,lz=uz*rz,
    nx=ux/rx,ny=cq/ry,nz=uz/rz,l=Math.hypot(nx,ny,nz)||1;row.push([[x+lx*c0-lz*s0,yc+cq*ry,z+lx*s0+lz*c0],[(nx*c0-nz*s0)/l,ny/l,(nx*s0+nz*c0)/l]])}G.push(row)}
   surf(G,col,id,c,em,tx)},
  ball(x,y,z,r,col,id,em,tx){R.ell(x,y-r,z,2*r,2*r,2*r,0,col,id,em,tx)},
  // tapered capsule from point a (radius ra) to point b (radius rb): two spheres joined by their tangent cone. rb near 0 = rounded horn/cone.
  cap(a,b,ra,rb,col,id,em,tx){const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],L=Math.hypot(ax,ay,az),m=[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],sg=lod(m,L/2+Math.max(ra,rb),12,Math.max(ra,rb)*1.5);if(!sg)return;
   const d=L>1e-5?[ax/L,ay/L,az/L]:[0,1,0],u=Math.abs(d[1])<.99?[0,1,0]:[1,0,0],e1=[u[1]*d[2]-u[2]*d[1],u[2]*d[0]-u[0]*d[2],u[0]*d[1]-u[1]*d[0]],el=Math.hypot(...e1);e1[0]/=el;e1[1]/=el;e1[2]/=el;
   const e2=[d[1]*e1[2]-d[2]*e1[1],d[2]*e1[0]-d[0]*e1[2],d[0]*e1[1]-d[1]*e1[0]],s=Math.max(-.95,Math.min(.95,(ra-rb)/Math.max(L,1e-5))),A0=Math.acos(-s),A1=Math.acos(s),Cr=sg>8?3:2,G=[];
   const ring=(t,f)=>{const ph=f*(t?A1:A0),lx=t?Math.cos(ph):-Math.cos(ph),rr=Math.sin(ph),r=t?rb:ra,o=t?b:a,row=[];for(let j=0;j<=sg;j++){const th=j/sg*6.2832,qy=Math.cos(th)*rr,qz=Math.sin(th)*rr,
    n=[lx*d[0]+qy*e2[0]+qz*e1[0],lx*d[1]+qy*e2[1]+qz*e1[1],lx*d[2]+qy*e2[2]+qz*e1[2]];row.push([[o[0]+n[0]*r,o[1]+n[1]*r,o[2]+n[2]*r],n])}return row};
   for(let k=0;k<=Cr;k++)G.push(ring(0,k/Cr));for(let k=Cr;k>=0;k--)G.push(ring(1,k/Cr));surf(G,col,id,m,em,tx)},
  // smooth tube through points P with radii rs (necks, tails, rails): consecutive capsules share their joint spheres
  chain(P,rs,col,id,em,tx){for(let i=0;i<P.length-1;i++)R.cap(P[i],P[i+1],rs[i],rs[i+1],col,id,em,tx)},
  // rigid-body-ish shards: each is a tumbling convex triangle with gravity + ground bounce (cosmetic, no shard-shard collisions)
  shatter(x,y,z,sx,sy,sz,col,n,pw){for(let i=0;i<n;i++){const r=()=>Math.random()-.5,px_=x+r()*sx,py=y+r()*sy,pz=z+r()*sz,s=.3+Math.random()*.4,dx=px_-x,dy=py-y,dz=pz-z,l=Math.hypot(dx,dy,dz)||1;
   sh.push({p:[px_,py,pz],v:[dx/l*pw*(.5+Math.random()),Math.abs(dy/l)*pw+pw*.8*Math.random(),dz/l*pw*(.5+Math.random())],a:[Math.random()*6,Math.random()*6],w:[r()*.4,r()*.4],t:90+(Math.random()*30|0),c:col,
    l:[[0,0,0],[r()*sx*s*2,r()*sy*s*2,r()*sz*s*2],[r()*sx*s*2,r()*sy*s*2,r()*sz*s*2]]})}},
  drawShards(){sh=sh.filter(s=>--s.t>0);sh.forEach((s,k)=>{s.v[1]-=.012;for(let i=0;i<3;i++)s.p[i]+=s.v[i];if(s.p[1]<=0){s.p[1]=0;s.v[1]*=-.4;s.v[0]*=.8;s.v[2]*=.8;s.w[0]*=.7;s.w[1]*=.7}s.a[0]+=s.w[0];s.a[1]+=s.w[1];
   const ca=Math.cos(s.a[0]),sa=Math.sin(s.a[0]),cb=Math.cos(s.a[1]),sb=Math.sin(s.a[1]);R.poly(s.l.map(q=>{const y=q[1]*ca-q[2]*sa,z0=q[1]*sa+q[2]*ca,x=q[0]*cb+z0*sb,z=-q[0]*sb+z0*cb;return[s.p[0]+x,s.p[1]+y,s.p[2]+z]}),s.c,900+(k%60))})},
  vis(x,z,r){const dx=x-cx,dz=z-cz;if(dx*dx+dz*dz<r*r)return true;const f=dx*sw+dz*cw,l=dx*cw-dz*sw;return f>-r&&Math.abs(l)<=(f+r)*(w/2/F)*1.2+r},
  proj(p){const v=tr(p);return v[2]<.1?null:[(w/2+v[0]/v[2]*F)*W/w,(h/2-v[1]/v[2]*F)*H/h,v[2]]},
  // deferred lighting pass over the G-buffer, then outlines, then blit
  flush(o){if(R.sun){const l=Math.hypot(...R.sun)||1;LT=R.sun.map(v=>v/l)}else LT=LT0;if(R.wind)fxp.wind=R.wind;fxp.step(R.ts||1);
   {let n=0;fxp.each((p,s,r,g,b,a)=>{if(n>150||a<.12||s<.03)return;n++;R.ball(p.x,p.y,p.z,s*.4,[r*255,g*255,b*255],950,p.k.add?1:0)})}
   const tm=R.t,LN=lt.length,SH=R.shadow,HF=R.hfog,AO=R.ao;let cells=null,maxH=0;
   if(SH&&bxl.length){cells=new Map();for(const b of bxl){if(b[4]>maxH)maxH=b[4];for(let i=Math.floor(b[0]/6);i<=Math.floor(b[3]/6);i++)for(let j=Math.floor(b[2]/6);j<=Math.floor(b[5]/6);j++){const k=i*10007+j;let a=cells.get(k);if(!a)cells.set(k,a=[]);a.push(b)}}}
   const shadowed=(ox,oy,oz)=>{const tE=Math.min(40,(maxH-oy)/LT[1]);if(tE<=0)return false;const seen=[];for(let t=0;t<=tE;t+=3){const k=Math.floor((ox+LT[0]*t)/6)*10007+Math.floor((oz+LT[2]*t)/6),a=cells.get(k);if(!a||seen.includes(k))continue;seen.push(k);
    for(const b of a){let t0=0,t1=tE;for(let ax=0;ax<3;ax++){const q=ax?ax===1?oy:oz:ox,d=LT[ax],lo=b[ax],hi=b[ax+3];if(Math.abs(d)<1e-6){if(q<lo||q>hi){t1=-1;break}}else{let a1=(lo-q)/d,a2=(hi-q)/d;if(a1>a2){const u=a1;a1=a2;a2=u}if(a1>t0)t0=a1;if(a2<t1)t1=a2;if(t0>t1)break}}if(t0<=t1)return true}}return false};
   const AOF=[[2,0],[-2,0],[0,2],[0,-2],[3,3],[-3,-3],[3,-3],[-3,3]];
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,pi=pb[i];if(!pi)continue;const q=pi-1,col=pc[q],z=zb[i],o4=i*4,bay=B[(y&3)*4+(x&3)]/16;let lum=1,tR=1,tG=1,tB=1,wy=0;
    if(!pe[q]){const xc=(x+.5-w/2)/F*z,yc=-(y+.5-h/2)/F*z,z1=z*cp+yc*sp;wy=yc*cp-z*sp+cy;const wx=xc*cw+z1*sw+cx,wz=-xc*sw+z1*cw+cz,n=pm[q]?nrm(i):pn[q];
     let dir=Math.max(0,n[0]*LT[0]+n[1]*LT[1]+n[2]*LT[2])*R.D;if(SH&&cells&&dir>0&&shadowed(wx+n[0]*.03,wy+n[1]*.03,wz+n[2]*.03))dir*=.3;lum=R.A+dir;
     for(let k=0;k<LN;k++){const L=lt[k],dx=L[0]-wx,dy=L[1]-wy,dz=L[2]-wz,d=Math.hypot(dx,dy,dz);if(d<L[6]){let a=1-d/L[6];a*=a;const nl=Math.max(0,(n[0]*dx+n[1]*dy+n[2]*dz)/(d||1))*.7+.3;lum+=a*L[7]*nl;tR+=a*(L[3]-1)*.6;tG+=a*(L[4]-1)*.6;tB+=a*(L[5]-1)*.6}}
     if(ps[q]){const vx=cx-wx,vy=cy-wy,vz=cz-wz,vl=Math.hypot(vx,vy,vz)||1,hx=LT[0]+vx/vl,hy=LT[1]+vy/vl,hz=LT[2]+vz/vl,hl=Math.hypot(hx,hy,hz)||1,nh=Math.max(0,(n[0]*hx+n[1]*hy+n[2]*hz)/hl),nv=Math.max(0,(n[0]*vx+n[1]*vy+n[2]*vz)/vl);lum+=ps[q]*(nh**24+(1-nv)**3*.25)}
     const t=pt[q];if(t)lum*=tex(t,wx,wy,wz,tm);
     if(AO>0){let oc=0;for(let k=0;k<8;k++){const xx=x+AOF[k][0],yy=y+AOF[k][1];if(xx<0||yy<0||xx>=w||yy>=h)continue;const dz=z-zb[yy*w+xx];if(dz>.15+z*.01&&dz<z*.4+2)oc++}lum*=1-oc/8*AO}
     lum*=1-Math.min(.75,z/R.fog)}
    const v=Math.max(0,Math.min(1,lum))*4,lo=v|0,k=Math.min(4,lo+((v-lo)>bay?1:0))/4;let r=Math.min(255,col[0]*k*Math.max(.3,tR)),gg=Math.min(255,col[1]*k*Math.max(.3,tG)),b=Math.min(255,col[2]*k*Math.max(.3,tB));
    if(HF&&!pe[q]){const f=Math.min(.85,(1-Math.exp(-z*HF))*Math.exp(-Math.max(0,wy)*.04)),f5=f*5,l5=f5|0,kk=Math.min(5,l5+((f5-l5)>bay?1:0))/5;r=r*(1-kk)+sk[1][0]*kk;gg=gg*(1-kk)+sk[1][1]*kk;b=b*(1-kk)+sk[1][2]*kk}
    px[o4]=r;px[o4+1]=gg;px[o4+2]=b}
   const e=new Uint8Array(w*h);for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){const i=y*w+x;[i+1,i+w].forEach(j=>{if(ib[i]!==ib[j])e[zb[i]<=zb[j]?i:j]=1})}
   for(let i=0;i<e.length;i++)if(e[i]){px[i*4]=o[0];px[i*4+1]=o[1];px[i*4+2]=o[2]}oc.putImageData(img,0,0);g.imageSmoothingEnabled=false;g.drawImage(off,0,0,W,H)}};
 return R}
// ======================================================================= Poly3D-GL (WebGL2 deferred renderer)
// Poly3D-GL (HD): WebGL2 port of Poly3D v3 with the SAME API (cam, sky, light, clear, poly, box, cone, cyl, shatter, drawShards, proj, vis, flush).
// Pipeline: shadow-map pass -> MRT G-buffer (albedo+emissive, normal+spec, object id+texture id, depth) -> one full-screen DEFERRED lighting shader
// (directional+shadow PCF, 8 point lights, procedural textures from world position, SSAO, specular/rim, distance+height fog, Bayer dithering, id outlines).
// Falls back to the CPU renderer automatically if WebGL2/float render targets are missing or anything fails to compile.
// Rounded shapes (ell, ball, cap, chain) are GPU-instanced meshes with smooth per-vertex normals and two levels of detail chosen by
// on-screen size, so a whole herd of curved dinosaurs costs a handful of draw calls.
// Cinematic mode (set R.fx = {...}): HDR deferred lighting with a real sky (sun disc, halo, drifting clouds), hemisphere ambient, coloured sun,
// aerial-perspective fog and soft outlines, then a post stack: bloom, sun shafts, depth of field, ACES tone mapping, lift/gamma/gain grade,
// saturation/contrast, vignette, film grain, chromatic aberration and fades. Leave R.fx null and the classic dithered look is unchanged.
// Soft particles (R.emit) draw in a blended pass that fades against scene depth. R.sun sets the light direction, R.zoom the focal length.
const GFX={ok:false,hd:false,q:5,scale:1.6,down:1,auto:0,P:[{n:'HD 720p',s:1.6,d:1},{n:'FHD 1080p',s:2.4,d:1},{n:'QHD 1440p',s:3.2,d:1},{n:'Chunky 360p',s:1.6,d:2},{n:'Retro (CPU)',cpu:1},{n:'Auto',auto:1}],
 apply(){const p=GFX.P[GFX.q]||GFX.P[0];GFX.hd=GFX.ok&&!p.cpu;GFX.auto=p.auto&&GFX.hd?1:0;GFX.scale=p.auto?(GFX.fitS||1.6):(p.s||1.6);GFX.down=p.d||1},save(){try{localStorage.setItem('sut_gfxq',GFX.q)}catch(e){}GFX.apply()},
 set(m){GFX.q=m==='retro'?4:m==='auto'?5:0;GFX.save()},next(){GFX.q=(GFX.q+1)%GFX.P.length;GFX.save()},label(){return GFX.hd?GFX.P[GFX.q].n:'Retro (CPU)'},
 // Auto (v50, the default): the picture is made at the size the game is shown at (720p up to 1440p), and a governor in the renderer (AQG below) moves the
 // render resolution and the costliest effects a step at a time to hold the frame rate. fit() is called by game.js when a game starts, with its slug,
 // so each game remembers the level it settled at on this device and starts there next time.
 fitS:0,aqKey:'',
 fit(cv,key){GFX.aqKey=key||'';let px=0;try{const r=cv.getBoundingClientRect(),d=window.devicePixelRatio||1;px=Math.max(r.width,r.height*16/9)*d}catch(e){}if(!(px>0))px=1280;
  const s=Math.round(Math.min(3.2,Math.max(1.6,px/800))*50)/50;GFX.fitS=s;if(GFX.auto)GFX.scale=s;return GFX.scale},
 aqStart(key){let l=-1;try{const v=localStorage.getItem('sut_aq_'+(key||GFX.aqKey));if(v!==null&&v!=='')l=+v-1}catch(e){}
  if(!(l>=0)){let mob=0;try{mob=matchMedia('(pointer:coarse)').matches?1:0}catch(e){}l=mob?2:0}return Math.max(0,Math.min(AQL.length-1,l|0))},
 aqSave(l,key){try{localStorage.setItem('sut_aq_'+(key||GFX.aqKey),String(l))}catch(e){}},
 // the renderer that ran Auto last, for a host page (the DayNight Player shows its step and frame rate)
 aqNow:null};
// The Auto ladder, best first. f is the render resolution as a share of the output; the rest switch effects off: haze (volumetric light and beams),
// refl (screen-space reflections), face (the close-up face pass), taa (temporal anti-aliasing, FXAA stands in), lights (a cap on point lights), ao, csm
// (cascaded shadows; the single shadow map stands in). haze, refl and face are the games' own passes (R.forward), named by R.forward(fn, kind) or found
// by name (volPass, ssrPass, faceHQ) in the games that came before.
const AQL=[{f:1},{f:.85},{f:.75},{f:.75,haze:0},{f:.67,haze:0,refl:0},{f:.67,haze:0,refl:0,face:0},{f:.6,haze:0,refl:0,face:0,taa:0},
 {f:.6,haze:0,refl:0,face:0,taa:0,lights:12,ao:0},{f:.5,haze:0,refl:0,face:0,taa:0,lights:12,ao:0,csm:0}];
// The governor: fed the time between frames; every second it looks at the frame rate. Two seconds under 50 fps: one step down. Three seconds at 57 or
// more: one step up. A step down that gains less than 8% is taken back (the device is held up by something other than pixels, or the screen runs at
// 30 Hz) and no step down is tried again for 30 s, then 60, 120... up to 5 min; a step up that falls under 50 is taken back and not tried again for 8 s, then 16, 32... up to 2 min.
// Pauses (a frame over 250 ms: loading, a hidden tab) are left out, and the second after every change is not judged.
function AQG(start,onSettle){const G={lvl:start,clk:0,fr:0,ft:0,skip:2,low:0,high:0,trial:0,pre:0,back:8000,dback:30000,upAt:0,downAt:0,fps:0,
 feed(dt){if(!(dt>0))return false;if(dt>250){G.fr=0;G.ft=0;return false}G.clk+=dt;G.fr++;G.ft+=dt;if(G.ft<1000)return false;
  const fps=G.fr*1000/G.ft;G.fr=0;G.ft=0;G.fps=fps;if(G.skip>0){G.skip--;return false}
  if(G.trial==='down'){G.trial=0;if(fps<G.pre*1.08){G.lvl--;G.downAt=G.clk+G.dback;G.dback=Math.min(300000,G.dback*2);G.skip=1;G.low=0;if(onSettle)onSettle(G.lvl);return true}if(onSettle)onSettle(G.lvl)}
  else if(G.trial==='up'){G.trial=0;if(fps<50){G.lvl++;G.upAt=G.clk+G.back;G.back=Math.min(120000,G.back*2);G.skip=1;G.high=0;if(onSettle)onSettle(G.lvl);return true}if(onSettle)onSettle(G.lvl)}
  if(fps<50){G.high=0;if(++G.low>=2&&G.lvl<AQL.length-1&&G.clk>=G.downAt){G.low=0;G.pre=fps;G.lvl++;G.trial='down';G.skip=1;return true}}
  else{G.low=0;if(fps>=57){if(++G.high>=3&&G.lvl>0&&G.clk>=G.upAt){G.high=0;G.pre=fps;G.lvl--;G.trial='up';G.skip=1;return true}}else G.high=0}
  return false}};return G}
try{const c=document.createElement('canvas'),gl=c.getContext('webgl2');GFX.ok=!!(gl&&gl.getExtension('EXT_color_buffer_float'));let i=5;try{const v=localStorage.getItem('sut_gfxq');if(v!==null)i=+v||0}catch(e){}
 const q=new URLSearchParams(location.search).get('gfx');if(q==='auto')i=5;else if(q==='retro')i=4;else if(q==='720')i=0;else if(q==='1080')i=1;else if(q==='1440')i=2;else if(q==='chunky')i=3;GFX.q=Math.min(GFX.P.length-1,Math.max(0,i));GFX.stats=/[?&]stats/.test(location.search);GFX.apply()}catch(e){}
// rendering on a background thread (gfx-worker.js) when asked for with ?worker or localStorage sut_gfxw=1; it falls back by itself if the worker cannot start

const aqKind=f=>{const s=Function.prototype.toString.call(f);return s.indexOf('volPass')>=0?'haze':s.indexOf('ssrPass')>=0?'refl':s.indexOf('faceHQ')>=0?'face':'-'};
function R3A(X){if(X.r)return X.r;let r=null;if(GFX.hd&&GFX.worker&&typeof R3W==='function')try{r=R3W(X)}catch(e){r=null}if(!r&&GFX.hd)try{r=R3GL(X.g,X.W,X.H)}catch(e){console.warn('Poly3D-GL unavailable, using CPU renderer:',e);GFX.hd=false}r=r||R3(X.g,X.W,X.H,320,180);return X.r=typeof P3CAM!=='undefined'?P3CAM.hook(r):r}
// Tapered capsule: sphere A (radius A.w) and sphere B (radius B.w) joined by their common tangent cone.
// Mesh vertex: m.x = end (0 = A, 1 = B), m.y = 0 at that end's pole .. 1 at the tangent ring; cs.yz = (cos, sin) around the axis.
const GL_CAP=`
vec3 capP(vec3 m, vec3 cs, vec4 A, vec4 B, out vec3 n){
  vec3 ax = B.xyz - A.xyz; float L = length(ax);
  vec3 d = L > 1e-5 ? ax / L : vec3(0., 1., 0.);
  vec3 up = abs(d.y) < .99 ? vec3(0., 1., 0.) : vec3(1., 0., 0.);
  vec3 e1 = normalize(cross(up, d)), e2 = cross(d, e1);
  float s = clamp((A.w - B.w) / max(L, 1e-5), -.95, .95);
  bool hi = m.x > .5;
  float ph = m.y * (hi ? acos(s) : acos(-s));
  float lx = hi ? cos(ph) : -cos(ph), rr = sin(ph);
  n = lx * d + rr * (cs.y * e2 + cs.z * e1);
  return hi ? B.xyz + n * B.w : A.xyz + n * A.w;
}`;
// ---- GPU skinning: dual-quaternion blend of up to 4 bones read from a bone texture (2 RGBA32F texels per bone, one row per draw),
// morph targets read from a data texture by gl_VertexID, camera and light matrices from the shared Frame uniform block.
// the per-frame uniform block, and the occlusion cut-out every G-buffer shader runs first (see P3CAM in poly3d.js): with R.focus set,
// a fragment nearer the camera than the followed character (by more than half a metre) inside the ellipse round it is cut away, solid in the middle
// and dithered at the rim, so walls, trees and passers-by never hide the player. Floors stay (upward faces), and anything a hair from
// the lens is cut too, so the camera never shows the inside of a wall. fOcc: focus px, py, radius x, y in G-buffer pixels;
// fOccZ: window depth limit, strength (0 = off), near-guard depth from, to.
const GL_FRAME='layout(std140) uniform Frame { mat4 fVP; mat4 fLVP; vec4 fMisc; vec4 fOcc; vec4 fOccZ; };',
 GL_OCC=`const float OCB[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
void occCut(vec3 n){ if(fOccZ.y <= 0.) return; ivec2 b = ivec2(gl_FragCoord.xy) & 3; float th = (OCB[b.y * 4 + b.x] + .5) / 16., a = 0.;
  if(gl_FragCoord.z < fOccZ.x && n.y < .72 * length(n)){ vec2 q = (gl_FragCoord.xy - fOcc.xy) / fOcc.zw; a = (1. - smoothstep(.4, 1., dot(q, q))) * fOccZ.y; }
  a = max(a, 1. - smoothstep(fOccZ.z, fOccZ.w, gl_FragCoord.z));
  if(a > th) discard; }`;
const GL_SK={v:`#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec4 aA; layout(location=4) in vec4 aJ; layout(location=5) in vec4 aW;
#ifdef TEX
layout(location=6) in vec2 aU; out vec2 vUV;
#endif
${GL_FRAME}
uniform sampler2D uBones; uniform int uRow; uniform vec3 uTint; uniform float uEm;
#ifdef MORPH
uniform sampler2D uMorph; uniform vec4 uMW0; uniform vec4 uMW1; uniform int uMWid; uniform int uMRows;
#endif
#ifdef SMOOTHC
out vec3 vC;
#else
flat out vec3 vC;
#endif
out vec3 vN; flat out vec4 vA;
vec4 B(int b, int k){ return texelFetch(uBones, ivec2(b * 2 + k, uRow), 0); }
void main(){
  vec3 p = aP;
#ifdef MORPH
  ivec2 base = ivec2(gl_VertexID % uMWid, gl_VertexID / uMWid);
  for(int t = 0; t < 8; t++){ float w = t < 4 ? uMW0[t] : uMW1[t - 4]; if(w != 0.) p += texelFetch(uMorph, base + ivec2(0, t * uMRows), 0).xyz * w; }
#endif
  ivec4 j = ivec4(aJ + .5); vec4 r0 = B(j.x, 0), r = r0 * aW.x, d = B(j.x, 1) * aW.x, q; float sg;
  q = B(j.y, 0); sg = dot(r0, q) < 0. ? -1. : 1.; r += q * aW.y * sg; d += B(j.y, 1) * aW.y * sg;
  q = B(j.z, 0); sg = dot(r0, q) < 0. ? -1. : 1.; r += q * aW.z * sg; d += B(j.z, 1) * aW.z * sg;
  q = B(j.w, 0); sg = dot(r0, q) < 0. ? -1. : 1.; r += q * aW.w * sg; d += B(j.w, 1) * aW.w * sg;
  float l = max(length(r), 1e-6); r /= l; d /= l;
  vec3 wp = p + 2. * cross(r.xyz, cross(r.xyz, p) + r.w * p) + 2. * (r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz));
#ifdef SHADOW
  gl_Position = fLVP * vec4(wp, 1.);
#ifdef TEX
  vUV = aU;
#endif
#else
  vN = aN + 2. * cross(r.xyz, cross(r.xyz, aN) + r.w * aN); vC = aC * uTint;
#ifdef TEX
  vUV = aU;
#endif
  vA = vec4(aA.x, aA.y, max(aA.z, uEm), aA.w);
  gl_Position = fVP * vec4(wp, 1.);
#endif
}`};
// textured G-buffer output for UV-mapped (glTF) meshes: albedo = vertex colour x texture; alpha below .4 is cut out (hair cards, foliage)
// the shadow of an alpha-cut UV mesh (leaf cards), for draws that ask for it with skinDraw {cutSh: 1}
GL_SK.sft=`#version 300 es
precision mediump float; in vec2 vUV; uniform sampler2D uTex; void main(){ if(texture(uTex, vUV).a < .4) discard; }`;
GL_SK.ft=`#version 300 es
precision highp float;
in vec3 vN; flat in vec3 vC; flat in vec4 vA; in vec2 vUV; uniform sampler2D uTex;
layout(location=0) out vec4 o0; layout(location=1) out uvec4 o1;
${GL_FRAME}
${GL_OCC}
// compact G-buffer, 16 bytes a pixel with depth (was 32): o0 RGBA8 = albedo + emissive; o1 RGBA16UI = 12+12-bit octahedral normal with the 8-bit
// specular split across their low bits, the object id (16 bits), and material code (10 bits) + texture id (6 bits)
vec2 octE(vec3 n){ n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 p = n.z >= 0. ? n.xy : (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return p * .5 + .5; }
uvec4 gbP(vec3 vn, vec4 a){ float nl = dot(vn, vn); vec3 n = nl > 1e-12 ? vn * inversesqrt(nl) : vec3(0., 1., 0.); uvec2 o = uvec2(round(clamp(octE(n), 0., 1.) * 4095.));
  uint s = uint(clamp(round(mod(a.w, 2.) * 127.5), 0., 255.));
  return uvec4((o.x << 4u) | (s >> 4u), (o.y << 4u) | (s & 15u), uint(int(round(a.x)) & 0xFFFF), (uint(clamp(floor(a.w * .5), 0., 1023.)) << 6u) | uint(int(round(a.y)) & 63)); }
void main(){ occCut(vN); vec4 tc = texture(uTex, vUV); if(tc.a < .4) discard;
  o0 = vec4(vC / 255. * tc.rgb, vA.z); o1 = gbP(vN, vA); }`;
// ---- KTX2 container: header, level index, GPU-compressed or raw RGBA8 levels. sRGB formats upload as their UNORM twins: the engine keeps colours as stored values.
// Basis Universal (BasisLZ/UASTC) and Zstandard need a transcoder: set R.basis = (buffer) => {vk, w, h, levels: [Uint8Array...]} to plug one in.
const KTX_VK={37:[0x8058,'',0],43:[0x8058,'',0],131:[0x83F0,'WEBGL_compressed_texture_s3tc',8],132:[0x83F0,'WEBGL_compressed_texture_s3tc',8],133:[0x83F1,'WEBGL_compressed_texture_s3tc',8],134:[0x83F1,'WEBGL_compressed_texture_s3tc',8],
 137:[0x83F3,'WEBGL_compressed_texture_s3tc',16],138:[0x83F3,'WEBGL_compressed_texture_s3tc',16],145:[0x8E8C,'EXT_texture_compression_bptc',16],146:[0x8E8C,'EXT_texture_compression_bptc',16],
 147:[0x9274,'WEBGL_compressed_texture_etc',8],148:[0x9274,'WEBGL_compressed_texture_etc',8],152:[0x9278,'WEBGL_compressed_texture_etc',16],153:[0x9278,'WEBGL_compressed_texture_etc',16],157:[0x93B0,'WEBGL_compressed_texture_astc',16],158:[0x93B0,'WEBGL_compressed_texture_astc',16]};
function KTX2(buf){const u8=new Uint8Array(buf),dv=new DataView(buf),ID=[0xAB,0x4B,0x54,0x58,0x20,0x32,0x30,0xBB,0x0D,0x0A,0x1A,0x0A];if(ID.some((v,i)=>u8[i]!==v))throw new Error('not a KTX2 file');
 const u32=o=>dv.getUint32(o,true),u64=o=>dv.getUint32(o,true)+dv.getUint32(o+4,true)*4294967296,vk=u32(12),w=u32(20),h=Math.max(1,u32(24)),layers=u32(32),faces=u32(36),lc=Math.max(1,u32(40)),sc=u32(44);
 const levels=[];for(let i=0;i<lc;i++){const o=80+i*24;levels.push(new Uint8Array(buf,u64(o),u64(o+8)))}return{vk,w,h,layers,faces,levels,genMips:u32(40)===0,super:sc}}
const GL_SH={
gv: `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec4 aA;
uniform mat4 uVP; uniform float uSnap; uniform vec2 uRes2;
out vec3 vN; flat out vec3 vC; flat out vec4 vA;
void main(){
  vN = aN; vC = aC; vA = aA;
  vec4 p = uVP * vec4(aP, 1.);
  if(uSnap > 0.){ vec2 sc = uRes2 * .5 / uSnap; p.xy = floor(p.xy / p.w * sc + .5) / sc * p.w; }
  gl_Position = p;
}`,
  gvi: `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
layout(location=2) in vec3 iC; layout(location=3) in vec3 iS; layout(location=4) in float iY; layout(location=5) in vec3 iCol; layout(location=6) in vec4 iA;
uniform mat4 uVP; uniform float uSnap; uniform vec2 uRes2;
out vec3 vN; flat out vec3 vC; flat out vec4 vA;
void main(){
  float c = cos(iY), s = sin(iY);
  vec3 l = aP * iS;
  vec3 w = vec3(l.x * c - l.z * s, l.y, l.x * s + l.z * c) + iC;
  vec3 nl = aN / max(iS, vec3(1e-4)); // inverse scale: exact normals on stretched ellipsoids, unchanged for box faces
  vN = normalize(vec3(nl.x * c - nl.z * s, nl.y, nl.x * s + nl.z * c));
  vC = iCol; vA = iA;
  vec4 p = uVP * vec4(w, 1.);
  if(uSnap > 0.){ vec2 sc = uRes2 * .5 / uSnap; p.xy = floor(p.xy / p.w * sc + .5) / sc * p.w; }
  gl_Position = p;
}`,
  svi: `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=2) in vec3 iC; layout(location=3) in vec3 iS; layout(location=4) in float iY;
uniform mat4 uLVP;
void main(){
  float c = cos(iY), s = sin(iY);
  vec3 l = aP * iS;
  gl_Position = uLVP * vec4(vec3(l.x * c - l.z * s, l.y, l.x * s + l.z * c) + iC, 1.);
}`,
  gvc: `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
layout(location=2) in vec4 iPA; layout(location=3) in vec4 iPB; layout(location=5) in vec3 iCol; layout(location=6) in vec4 iA;
uniform mat4 uVP; uniform float uSnap; uniform vec2 uRes2;
out vec3 vN; flat out vec3 vC; flat out vec4 vA;
${GL_CAP}
void main(){
  vec3 n; vec3 w = capP(aP, aN, iPA, iPB, n);
  vN = n; vC = iCol; vA = iA;
  vec4 p = uVP * vec4(w, 1.);
  if(uSnap > 0.){ vec2 sc = uRes2 * .5 / uSnap; p.xy = floor(p.xy / p.w * sc + .5) / sc * p.w; }
  gl_Position = p;
}`,
  svc: `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 iPA; layout(location=3) in vec4 iPB;
uniform mat4 uLVP;
${GL_CAP}
void main(){ vec3 n; gl_Position = uLVP * vec4(capP(aP, aN, iPA, iPB, n), 1.); }`,
  gf: `#version 300 es
precision highp float;
#ifdef SMOOTHC
in vec3 vC;
#else
flat in vec3 vC;
#endif
in vec3 vN; flat in vec4 vA;
layout(location=0) out vec4 o0; layout(location=1) out uvec4 o1;
${GL_FRAME}
${GL_OCC}
// compact G-buffer, 16 bytes a pixel with depth (was 32): o0 RGBA8 = albedo + emissive; o1 RGBA16UI = 12+12-bit octahedral normal with the 8-bit
// specular split across their low bits, the object id (16 bits), and material code (10 bits) + texture id (6 bits)
vec2 octE(vec3 n){ n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 p = n.z >= 0. ? n.xy : (1. - abs(n.yx)) * vec2(n.x >= 0. ? 1. : -1., n.y >= 0. ? 1. : -1.); return p * .5 + .5; }
uvec4 gbP(vec3 vn, vec4 a){ float nl = dot(vn, vn); vec3 n = nl > 1e-12 ? vn * inversesqrt(nl) : vec3(0., 1., 0.); uvec2 o = uvec2(round(clamp(octE(n), 0., 1.) * 4095.));
  uint s = uint(clamp(round(mod(a.w, 2.) * 127.5), 0., 255.));
  return uvec4((o.x << 4u) | (s >> 4u), (o.y << 4u) | (s & 15u), uint(int(round(a.x)) & 0xFFFF), (uint(clamp(floor(a.w * .5), 0., 1023.)) << 6u) | uint(int(round(a.y)) & 63)); }
void main(){
  occCut(vN);
  o0 = vec4(vC / 255., vA.z);
  o1 = gbP(vN, vA);
}`,
  sv: `#version 300 es
precision highp float; layout(location=0) in vec3 aP; uniform mat4 uLVP;
void main(){ gl_Position = uLVP * vec4(aP, 1.); }`,
  sf: `#version 300 es
precision mediump float; void main(){}`,
  qv: `#version 300 es
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`,
  qf: `#version 300 es
precision highp float; precision highp sampler2DShadow; precision highp sampler2DArray;
uniform sampler2D uA; uniform highp usampler2D uM; uniform sampler2D uD;
// unpack the compact G-buffer (see gbP)
vec3 octD(vec2 f){ f = f * 2. - 1.; vec3 n = vec3(f, 1. - abs(f.x) - abs(f.y)); float t = max(-n.z, 0.); n.x += n.x >= 0. ? -t : t; n.y += n.y >= 0. ? -t : t; return normalize(n); }
void gbU(ivec2 ip, out vec3 n, out float sp, out uint id, out int tx, out float mc){ uvec4 m = texelFetch(uM, ip, 0);
  n = octD(vec2(m.x >> 4u, m.y >> 4u) / 4095.); sp = float(((m.x & 15u) << 4u) | (m.y & 15u)) / 127.5; id = m.z; tx = int(m.w & 63u); mc = float(m.w >> 6u); }
uniform sampler2DShadow uSh; uniform sampler2DArray uAtlas;
uniform float uQ; uniform vec2 uRes; uniform vec4 uCam; uniform vec4 uRot; uniform float uF;
uniform vec2 uAD; uniform float uFog; uniform float uHF; uniform float uAO; uniform float uTM;
uniform float uDS; uniform float uTh; uniform float uShOn; uniform float uShT;
uniform vec3 uLT; uniform vec3 uSky0; uniform vec3 uSky1; uniform vec3 uOut;
uniform int uLN; uniform vec4 uLP[8]; uniform vec4 uLC[8]; uniform mat4 uLVP;
uniform float uHQ, uFogD, uOutA, uCloud, uStar, uWet, uReal, uRTm; uniform vec3 uSunC, uAmbS, uAmbG, uFogC, uDC;
// clustered lights (cinematic path): every light lives in uLD (2 texels: position+radius, colour+intensity). The view is cut into
// clusters (froxels): uTS-pixel tiles across, uNZ exponential depth slices deep. uCG holds one uint per cluster (offset << 8 | count)
// into uCI, a flat list of 8-bit light indices (512 per row). A pixel only loops over the lights whose sphere reaches its depth slice.
uniform highp sampler2D uLD; uniform highp usampler2D uCG; uniform highp usampler2D uCI; uniform int uTS, uTY, uNZ; uniform vec2 uCZ;
// cascaded shadow maps: three depth layers, each fitted to a slice of the view frustum; uCSp = far edge of each slice (view depth), w = on
uniform highp sampler2DArrayShadow uShA; uniform mat4 uCV[3]; uniform vec4 uCSp; uniform vec3 uCTx; uniform float uCSz;
// image-based lighting: prefiltered environment (roughness per mip), split-sum BRDF table, 9 spherical-harmonic irradiance terms, optional box parallax
uniform samplerCube uEnv; uniform sampler2D uBRDF; uniform vec3 uSH[9]; uniform vec4 uIbl; uniform vec3 uPbMin, uPbMax, uPbPos; uniform float uPbBox;
out vec4 oc;
vec3 shIrr(vec3 n){ return max(vec3(0.), uSH[0] * .282095 + uSH[1] * .488603 * n.y + uSH[2] * .488603 * n.z + uSH[3] * .488603 * n.x + uSH[4] * 1.092548 * n.x * n.y
  + uSH[5] * 1.092548 * n.y * n.z + uSH[6] * .315392 * (3. * n.z * n.z - 1.) + uSH[7] * 1.092548 * n.x * n.z + uSH[8] * .546274 * (n.x * n.x - n.y * n.y)); }
vec3 envP(vec3 wp, vec3 r, float ro){ vec3 d = r; if(uPbBox > .5){ vec3 i1 = (uPbMax - wp) / r, i2 = (uPbMin - wp) / r, fa = max(i1, i2); float t = min(min(fa.x, fa.y), fa.z); if(t > 0.) d = wp + r * t - uPbPos; }
  return textureLod(uEnv, d, ro * uIbl.z).rgb; }

int cOff;
int tileN(ivec2 ip, float z){ ivec2 t = ip / uTS; int sl = z <= uCZ.x ? 0 : min(uNZ - 1, int(log(z / uCZ.x) * uCZ.y));
  uint g = texelFetch(uCG, ivec2(t.x, t.y + sl * uTY), 0).r; cOff = int(g >> 8u); return int(g & 255u); }
void tileL(int s, out vec4 P, out vec4 C){ int q = cOff + s; int li = int(texelFetch(uCI, ivec2(q & 511, q >> 9), 0).r);
  P = texelFetch(uLD, ivec2(li * 2, 0), 0); C = texelFetch(uLD, ivec2(li * 2 + 1, 0), 0); }

const float NR = .1, FR = 600.;
const float B[16] = float[16](0.,8.,2.,10., 12.,4.,14.,6., 3.,11.,1.,9., 15.,7.,13.,5.);
const vec2 AOF[12] = vec2[12](
  vec2(2.,0.), vec2(-2.,0.), vec2(0.,2.), vec2(0.,-2.),
  vec2(2.5,2.5), vec2(-2.5,-2.5), vec2(2.5,-2.5), vec2(-2.5,2.5),
  vec2(5.,0.), vec2(-5.,0.), vec2(0.,5.), vec2(0.,-5.)
);
const vec2 POIS[8] = vec2[8](
  vec2(-0.61, 0.24), vec2(0.45, 0.72), vec2(-0.84, -0.39), vec2(0.18, -0.88),
  vec2(0.89, -0.19), vec2(-0.22, 0.91), vec2(0.66, 0.41), vec2(-0.41, -0.76)
);

float lin(float d){ return 2. * NR * FR / ((FR + NR) - (d * 2. - 1.) * (FR - NR)); }
float shC(int c, vec3 wp, vec3 n, float ndl, float by){ float tx = c == 0 ? uCTx.x : c == 1 ? uCTx.y : uCTx.z;
  vec4 lp = uCV[c] * vec4(wp + n * tx * 1.6, 1.); vec3 sc = lp.xyz / lp.w * .5 + .5; if(sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1. || sc.z > 1.) return 1.;
  float bias = .00025 + .0009 * (1. - clamp(ndl, 0., 1.)), s2 = 0., ang = (by - .5) * 6.28318, ca = cos(ang), sa = sin(ang);
  // four spread taps first: when all four agree (fully lit or fully in shadow) the pixel is not in a penumbra, so skip the other four
  for(int k = 0; k < 8; k++){ if(k == 4 && (s2 > 3.999 || s2 < .001)) return s2 * .25;
    vec2 rp = vec2(POIS[k].x * ca - POIS[k].y * sa, POIS[k].x * sa + POIS[k].y * ca); s2 += texture(uShA, vec4(sc.xy + rp * 1.7 / uCSz, float(c), sc.z - bias)); }
  return s2 * .125; }
float shCSM(vec3 wp, vec3 n, float z, float ndl, float by){ if(z > uCSp.z) return 1.; int c = z < uCSp.x ? 0 : z < uCSp.y ? 1 : 2;
  float e = c == 0 ? uCSp.x : c == 1 ? uCSp.y : uCSp.z, st = c == 0 ? 0. : c == 1 ? uCSp.x : uCSp.y, s0 = shC(c, wp, n, ndl, by), bl = smoothstep(e - (e - st) * .15, e, z);
  if(c < 2 && bl > 0.) s0 = mix(s0, shC(c + 1, wp, n, ndl, by), bl); if(c == 2) s0 = mix(s0, 1., smoothstep(uCSp.z * .88, uCSp.z, z)); return s0; }
// ---- physically based shading (materials set with R.pbr): Cook-Torrance GGX, Smith-Schlick geometry, Schlick Fresnel, energy-split diffuse
vec3 brdf(vec3 n, vec3 v, vec3 l, vec3 F0, float r, vec3 dC){
  float NoL = max(dot(n, l), 0.); if(NoL <= 0.) return vec3(0.);
  vec3 hv = v + l; float hl = dot(hv, hv); vec3 h = hl > 1e-8 ? hv * inversesqrt(hl) : n;
  float NoV = max(dot(n, v), 1e-3), NoH = max(dot(n, h), 0.), VoH = max(dot(v, h), 0.);
  float a = r * r, a2 = a * a, dd = NoH * NoH * (a2 - 1.) + 1., D = a2 / (3.14159 * dd * dd + 1e-7);
  float k = (r + 1.) * (r + 1.) * .125, G = NoL / (NoL * (1. - k) + k) * NoV / (NoV * (1. - k) + k);
  vec3 F = F0 + (1. - F0) * pow(1. - VoH, 5.);
  vec3 sp = min(D * G * F / (4. * NoL * NoV + 1e-4), vec3(40.));
  return ((1. - F) * dC + sp * 3.14159) * NoL;
}
// cheap environment for reflections: sky gradient above, darker ground and horizon haze below, blurred toward the hemisphere average by roughness
vec3 envC(vec3 d, float r){
  float h = d.y;
  vec3 sk = mix(uSky1, uSky0, pow(clamp(h, 0., 1.), .5)) / 255.;
  vec3 gr = mix(uAmbG * .55, uSky1 / 255. * .55, exp(-max(-h, 0.) * 7.));
  vec3 c = h > 0. ? sk : gr;
  return mix(c, mix(uAmbG, uAmbS, .5 + .5 * h), r * r);
}
vec3 san(vec3 c){ if(any(isnan(c)) || any(isinf(c))) return vec3(0.); return clamp(c, vec3(0.), vec3(64.)); }
float fr(float v){ return v - floor(v); }
float hs(vec3 p){ return fr(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float n3(vec3 p){
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

float tex(int t, vec3 p, float tm){
  float grain = .92 + .16 * n3(p * 3.5);
  if(t==1){ float u=p.x+p.z, r=floor(p.y*3.), f=fr(u*2.+mod(r,2.)*.5); return ((f<.1||fr(p.y*3.)<.12)?.45:.85+.15*hs(vec3(floor(u*2.+mod(r,2.)*.5),r,0.))) * grain; }
  if(t==2) return (fr((p.x+p.z)*5.+sin(p.y*4.)*.4)>.55?1.:.62) * grain;
  if(t==3) return (.65+.35*hs(floor(p*5.))) * grain;
  if(t==4) return (.76+.24*sin((p.x+p.z)*4.+tm*.06)*sin((p.x-p.z)*3.-tm*.04)) * grain;
  if(t==5) return (mod(floor(p.x)+floor(p.z),2.)>.5?1.:.65) * grain;
  if(t==6) return (.8+.2*hs(vec3(floor(p.x*2.),0.,floor(p.z*2.)))) * grain;
  if(t==7){ float m=.85; if(abs(p.z)<.2&&fr(p.x*.25)<.5)m=1.75; else if(abs(abs(p.z)-5.6)<.12)m=1.45; return m * grain; }
  if(t==8) return ((fr(p.x*3.+p.z*3.)<.15||fr(p.y*3.)<.1)?.5:1.) * grain;
  return grain;
}

vec3 boostExuberance(vec3 c, vec3 n){
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  vec3 sat = mix(vec3(lum), c, 1.18); // lively saturation boost
  float up = clamp(n.y * .5 + .5, 0., 1.);
  sat *= mix(vec3(0.96, 0.98, 1.05), vec3(1.04, 1.01, 0.96), up); // cool shadow / warm top tint
  return max(vec3(0.), sat);
}

// ---- photoreal mode (R.fx.real = 1): albedo, emissives, sky and fog are decoded from sRGB to linear light, the post stack encodes
// back (gamma 2.2 unless fx.gamma says otherwise), every surface is lit by the PBR model, and texture ids 40-48 are procedural
// detail materials: albedo variation at three scales, a micro-normal from the gradient of noise (fading with distance), and
// roughness/metalness changes. 40 regolith, 41 sedimentary rock, 42 rusted steel, 43 painted panels with worn edges, 44 rubber,
// 45 carbon fibre, 46 solar cell, 47 ferrocrete, 48 brushed titanium.
float fbm3(vec3 p){ return n3(p) * .5 + n3(p * 2.03 + 17.1) * .3 + n3(p * 4.11 + 41.7) * .2; }
vec3 bumpN(vec3 n, vec3 p, float f, float amp, bool fb){
  float e = .3 / f; vec3 q = p * f, g;
  if(fb){ float h0 = fbm3(q); g = vec3(fbm3(q + vec3(.3, 0., 0.)) - h0, fbm3(q + vec3(0., .3, 0.)) - h0, fbm3(q + vec3(0., 0., .3)) - h0) / .3; }
  else { float h0 = n3(q); g = vec3(n3(q + vec3(.3, 0., 0.)) - h0, n3(q + vec3(0., .3, 0.)) - h0, n3(q + vec3(0., 0., .3)) - h0) / .3; }
  g -= dot(g, n) * n;
  return normalize(n - g * amp);
}
void realMat(int t, vec3 p, float z, inout vec3 n, inout vec3 alb, inout float roM, inout float meM, inout float meA){
  vec3 an = abs(n); vec2 uv = (an.y >= an.x && an.y >= an.z) ? p.xz : (an.x > an.z ? p.zy : p.xy);
  float nr = 1. - smoothstep(12., 34., z), md = 1. - smoothstep(34., 150., z);
  if(t == 40){
    alb *= mix(.7, 1.2, fbm3(p * .06)) * (.86 + .28 * n3(p * .85)) * (.92 + .16 * n3(p * 7.3));
    float peb = smoothstep(.76, .86, n3(p * 2.9 + 7.)) * nr; alb = mix(alb, alb * vec3(.5, .46, .44), peb);
    if(md > 0.) n = bumpN(n, p, .5, .15 * md, true);
    if(nr > 0.){ float ph = dot(p.xz, vec2(1.7, .6)) * 3.1 + n3(p * .8) * 5.; vec2 gr = vec2(1.7, .6) * 3.1 * cos(ph) * .014 * nr * smoothstep(.55, .9, n.y);
      n = normalize(n - vec3(gr.x, 0., gr.y)); n = bumpN(n, p, 6., .34 * nr + peb * .5, false); }
    roM = .06;
  } else if(t == 41){
    float st = p.y * 1.6 + fbm3(p * .22) * 2.6, band = .5 + .5 * sin(st * 6.2832);
    alb *= mix(.8, 1.07, band) * (.84 + .32 * n3(p * 1.2)) * (.93 + .14 * n3(p * 9.));
    float cr = smoothstep(.035, 0., abs(n3(p * 1.6 + 3.) - .5)); alb *= 1. - .35 * cr * md;
    if(md > 0.){ n = bumpN(n, p, .7, .9 * md, true); n = normalize(n + vec3(0., cos(st * 6.2832) * .18 * md, 0.)); }
    if(nr > 0.) n = bumpN(n, p, 5., .3 * nr, false);
    roM = .1;
  } else if(t == 42){
    float m = smoothstep(.42, .64, fbm3(p * 1.1) * .8 + n3(vec3(p.x * 3., p.y * .35, p.z * 3.)) * .36);
    alb = mix(alb, vec3(.26, .08, .028) * (.7 + .6 * n3(p * 6.)), m); roM = m * .45; meM = 1. - m * .92;
    if(nr > 0.) n = bumpN(n, p, 11., (.06 + .3 * m) * nr, false);
  } else if(t == 43){
    vec2 f = abs(fract(uv / .9) - .5); float ed = max(f.x, f.y), seam = smoothstep(.484, .5, ed);
    float w = smoothstep(.6, .74, fbm3(p * 2.2)) * (.35 + .65 * smoothstep(.38, .49, ed)) * md;
    alb *= 1. - .55 * seam; alb = mix(alb, vec3(.5, .5, .52), w); roM = .05 * seam - .22 * w; meA = w * .95;
    alb *= 1. - .25 * smoothstep(.5, .85, n3(vec3(p.x * 1.4, p.y * .2, p.z * 1.4)));
    if(nr > 0.) n = bumpN(n, p, 14., .05 * nr, false);
  } else if(t == 44){
    alb *= .88 + .24 * n3(p * 13.); roM = .15; if(nr > 0.) n = bumpN(n, p, 16., .22 * nr, false);
  } else if(t == 45){
    float wv = sin(uv.x * 95.) * sin(uv.y * 95.); alb *= .84 + .16 * wv * md; roM = -.12;
  } else if(t == 46){
    vec2 c = fract(uv / .16); float ln = max(step(c.x, .045), step(c.y, .045)) * md;
    alb = mix(alb * (.85 + .3 * hs(floor(vec3(uv / .16, 1.)))), vec3(.62, .64, .66), ln); meA = ln * .9; roM = -.25 + ln * .1;
  } else if(t == 47){
    alb *= (.78 + .38 * fbm3(p * .55)) * (.9 + .2 * n3(p * 5.)); alb *= 1. - .3 * smoothstep(.55, .82, n3(vec3(p.x * 2., p.y * .14, p.z * 2.)));
    float cr = smoothstep(.03, 0., abs(n3(p * 1.3 + 9.) - .5)); alb *= 1. - .45 * cr * md;
    if(md > 0.) n = bumpN(n, p, 1.5, .25 * md, true); if(nr > 0.) n = bumpN(n, p, 9., .12 * nr, false); roM = .05;
  } else if(t == 48){
    float br = n3(vec3(uv.x * .7, uv.y * 55., 0.)); alb *= .9 + .14 * br; roM = -.04 + .1 * br;
    if(nr > 0.) n = bumpN(n, p, 20., .03 * nr, false);
  } else if(t >= 49 && t <= 53){
    // surfaces that move (a vehicle): only fine grain here, because these are world-space; dust settles on whatever faces up
    float up = smoothstep(.15, .95, n.y), d = clamp(up * (.3 + .55 * n3(p * 3.7)) + .08, 0., 1.); vec3 dc = uDC;
    if(t == 49){ alb *= .93 + .14 * n3(p * 11.); alb = mix(alb, dc, d * .5); roM = d * .3; if(nr > 0.) n = bumpN(n, p, 24., .035 * nr, false); }
    else if(t == 50){ alb *= .9 + .12 * n3(vec3(p.x * 30., p.y * 3., p.z * 30.)); float dd = d * .42; alb = mix(alb, dc, dd); roM = dd * .5; meM = 1. - dd; if(nr > 0.) n = bumpN(n, p, 26., .02 * nr, false); }
    else if(t == 51){ alb *= .85 + .25 * n3(p * 17.); alb = mix(alb, dc * .5, clamp(.03 + d * .28, 0., 1.)); roM = .08; if(nr > 0.) n = bumpN(n, p, 18., .2 * nr, false); }
    else if(t == 52){ n = bumpN(n, p, 17., .22 * (.4 + .6 * nr), false); alb *= .82 + .3 * n3(p * 9.); roM = .02; }
    else { alb *= .9 + .1 * n3(p * 23.); alb = mix(alb, dc, d * .4); roM = d * .35 - .05; }
  } else if(t == 54){
    // standing water: dark and nearly a mirror; slow wind ripples drift across it (uRTm is seconds), an oily film here and there
    vec3 q = p + vec3(uRTm * .32, 0., uRTm * .21), q2 = p * 1. - vec3(uRTm * .55, 0., -uRTm * .4);
    n = bumpN(vec3(0., 1., 0.), q, 1.3, .07, true); n = bumpN(n, q2, 4.2, .05 * (.4 + .6 * nr), false);
    float oil = smoothstep(.6, .8, fbm3(p * .25 + 5.)); alb = alb * (.55 + .2 * n3(p * .4)) + vec3(.012, .01, .004) * oil;
    roM = -1.; meM = 0.; meA = 0.;
  } else if(t == 55){
    // asphalt: aggregate grain, old patches, cracks with tar in them; worn smoother where wheels and feet go
    float ag = n3(p * 9.), ag2 = n3(p * 33.); alb *= (.78 + .34 * fbm3(p * .16)) * (.84 + .24 * ag) * (.93 + .14 * ag2);
    float pat = smoothstep(.6, .64, fbm3(p * .08 + 4.)); alb *= mix(1., .7, pat);
    float cr = smoothstep(.02, 0., abs(n3(p * .8 + 2.) - .5)) * (1. - pat * .7), cr2 = smoothstep(.012, 0., abs(n3(p * 2.7 + 6.) - .5)) * .6;
    float crm = smoothstep(.5, .68, n3(p * .19 + 3.)); cr *= crm; cr2 *= crm; alb *= 1. - .6 * max(cr, cr2) * md;
    if(md > 0.) n = bumpN(n, p, 2.2, .1 * md, true); if(nr > 0.) n = bumpN(n, p, 15., (.28 - pat * .12) * nr, false);
    roM = .03 - .12 * pat - .1 * max(cr, cr2);
  } else if(t == 56){
    // brick in running bond (0.25 by 0.085 with 10 mm joints), every brick its own fired shade; soot streaks down the faces. Tops get plain grain
    if(an.y > max(an.x, an.z)){ alb *= .85 + .3 * n3(p * 6.); roM = .05; }
    else {
      vec2 b = vec2(an.x > an.z ? p.z : p.x, p.y) / vec2(.25, .085); float row = floor(b.y); b.x += mod(row, 2.) * .5; vec2 id = floor(b), f = fract(b);
      float jn = 1. - smoothstep(25., 70., z), mo = max(1. - smoothstep(.0, .045, min(f.x, 1. - f.x)), 1. - smoothstep(.0, .13, min(f.y, 1. - f.y))) * jn;
      float sh = hs(vec3(id, 3.)), sh2 = hs(vec3(id, 9.));
      vec3 br = alb * (.72 + .5 * sh) * mix(vec3(1.), vec3(.78, .74, .8), step(.82, sh2)) * (.9 + .2 * n3(p * 14.));
      alb = mix(br, vec3(.16, .15, .135), mo);
      alb *= 1. - .35 * smoothstep(.45, .8, n3(vec3(p.x * 1.1, p.y * .09, p.z * 1.1)));
      if(nr > 0.){ n = bumpN(n, p, 13., (.14 + mo * .3) * nr, false); }
      roM = .04 + mo * .06;
    }
  } else if(t == 57){
    // weathered cast concrete: aggregate, formwork seams every 30 cm on walls, rain streaks down the faces, damp and soot blotches; no crack lines
    float ag = n3(p * 6.5) * .5 + n3(p * 19.) * .5; alb *= (.8 + .32 * fbm3(p * .3)) * (.9 + .2 * ag);
    if(an.y < .7){ float bf = smoothstep(.44, .5, abs(fract(p.y / .3) - .5)) * md; alb *= 1. - .1 * bf;
      float st = n3(vec3((an.x > an.z ? p.z : p.x) * 2.1, p.y * .1, 1.)); alb *= 1. - .45 * smoothstep(.5, .82, st); }
    alb *= 1. - .28 * smoothstep(.68, .9, fbm3(p * .8 + 4.));
    alb *= (1. - .5 * smoothstep(.58, .86, fbm3(p * .09 + 2.))) * (.62 + .38 * smoothstep(-.6, 2.6, p.y));
    if(md > 0.) n = bumpN(n, p, 2., .1 * md, true); if(nr > 0.) n = bumpN(n, p, 11., .16 * nr, false); roM = .06;
  } else if(t == 58){
    // bark: corky plates split by deep vertical fissures, dark in the cracks; wet moss and lichen climbing from the roots
    vec2 bu = an.y > .75 ? p.xz : (an.x > an.z ? p.zy : p.xy); float f1 = n3(vec3(bu.x * 5.5, bu.y * .5, 3.)), f2 = n3(vec3(bu.x * 15., bu.y * 1.7, 7.));
    float fis = 1. - smoothstep(0., .1, abs(f1 - .5)), ms = smoothstep(.5, .78, n3(p * 1.1 + 4.) * .55 + fbm3(p * .35) * .45) * (.35 + .65 * smoothstep(5., .5, p.y));
    alb *= mix(1., .3, fis * md) * (.8 + .4 * f2) * (.82 + .36 * fbm3(p * .4)); alb = mix(alb, vec3(.028, .05, .018) * (.7 + .6 * n3(p * 6.)), ms);
    if(md > 0.) n = bumpN(n, vec3(p.x, p.y * .12, p.z), 5., .55 * md * (1. - ms * .6), true); if(nr > 0.) n = bumpN(n, p, 13., .3 * nr, false);
    roM = .14 - ms * .12;
  } else if(t == 59){
    // leaves: waxy, a little uneven, veins catching the light up close
    alb *= .82 + .36 * n3(p * 2.6); roM = -.2; if(nr > 0.) n = bumpN(n, p, 9., .16 * nr, false);
  } else if(t == 60){
    // wet jungle mud: soft swells, slick films and standing puddles that mirror whatever light there is, fine wrinkles where it has dried a little
    float pd = smoothstep(.56, .7, fbm3(p * .17 + 2.)); alb *= (.72 + .42 * fbm3(p * .25)) * (.86 + .26 * n3(p * 3.1)); alb *= mix(1., .5, pd);
    if(md > 0.) n = bumpN(n, p, .9, .3 * md * (1. - pd), true); if(nr > 0.) n = bumpN(n, p, 7., .26 * nr * (1. - pd), false);
    if(pd > .01){ vec3 q = p + vec3(uRTm * .2, 0., uRTm * .14); n = normalize(mix(n, bumpN(vec3(0., 1., 0.), q, 3.5, .03, true), pd)); }
    roM = mix(-.12, -.85, pd);
  }
}

// ---- cinematic (HDR) shading: output is linear light, tone-mapped later by the post stack
vec3 rayDir(vec2 nd){
  float x1 = nd.x * uRes.x / (2. * uF), y1 = nd.y * uRes.y / (2. * uF), z1 = uRot.z + y1 * uRot.w;
  return normalize(vec3(x1 * uRot.x + z1 * uRot.y, y1 * uRot.z - uRot.w, -x1 * uRot.y + z1 * uRot.x));
}
vec3 skyHQ(vec3 dir){
  float h = dir.y;
  vec3 s = mix(uSky1, uSky0, pow(clamp(h, 0., 1.), .5)) / 255.;
  if(h < 0.) s = mix(uSky1 / 255., uAmbG * .5, clamp(-h * 5., 0., 1.));
  float sd = max(dot(dir, uLT), 0.);
  if(uReal > 0.){ s = pow(max(s, vec3(0.)), vec3(2.2)); s += uSunC * (pow(sd, 7.) * .42 + pow(sd, 1.6) * .07) * (1. - clamp(h, 0., 1.) * .55) * uReal; }
  s += uSunC * (pow(sd, 1100.) * 10. + pow(sd, 40.) * .25 + pow(sd, 6.) * .12);
  if(uCloud > 0. && h > .01){
    vec2 p = dir.xz / (h + .08) * .7 + vec2(uTM * .0005, uTM * .0002);
    float c = n3(vec3(p * 1.1, 1.)) * .55 + n3(vec3(p * 2.7, 5.)) * .3 + n3(vec3(p * 6.3, 9.)) * .15;
    c = smoothstep(.62 - uCloud * .3, .9, c) * smoothstep(.01, .2, h);
    vec3 cc = mix(uSky1 / 255., vec3(1.), .5) * (.75 + .6 * pow(sd, 3.)) + uSunC * .35 * pow(sd, 8.);
    s = mix(s, cc, c * .85);
  }
  if(uStar > 0. && h > 0.){ vec3 q = floor(dir * 380.); float st = step(.9965, fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453));
    s += vec3(.9, .92, 1.) * st * uStar * (.55 + .45 * sin(uTM * .07 + q.x * 3.1 + q.z)) * smoothstep(0., .15, h); }
  return s;
}
vec4 shadeHQ(ivec2 ip, ivec2 mx, float d, vec2 nd, float by){
  vec3 dir = rayDir(nd);
  if(d >= .99999) return vec4(skyHQ(dir), 1.);
  vec4 a = texelFetch(uA, ip, 0); vec3 n; float sp, mc; uint id; int tx; gbU(ip, n, sp, id, tx, mc);
  float em = a.a, z = lin(d); int th = max(1, int(uTh));
  float edge = 0.;
  // outlines fade out by 80 m and can be switched off: skip the four neighbour reads where they cannot show
  if(uOutA > 0. && z < 80.) for(int k = 0; k < 4; k++){
    ivec2 o = k == 0 ? ivec2(th, 0) : k == 1 ? ivec2(-th, 0) : k == 2 ? ivec2(0, th) : ivec2(0, -th);
    ivec2 q = clamp(ip + o, ivec2(0), mx);
    if(texelFetch(uM, q, 0).z != id && z <= lin(texelFetch(uD, q, 0).r) + .25) edge = 1.;
  }
  edge *= (1. - smoothstep(20., 80., z)) * uOutA;
  float x1 = nd.x * z / (2. * uF / uRes.x), y1 = nd.y * z / (2. * uF / uRes.y), z1 = z * uRot.z + y1 * uRot.w;
  vec3 wp = vec3(x1 * uRot.x + z1 * uRot.y, y1 * uRot.z - z * uRot.w, -x1 * uRot.y + z1 * uRot.x) + uCam.xyz;
  vec3 V = normalize(uCam.xyz - wp), col;
  float roM = 0., meM = 1., meA = 0.;
  if(em > .5) col = uReal > 0. ? pow(a.rgb, vec3(2.2)) * 3.2 : a.rgb * 2.2;
  else {
    vec3 alb = a.rgb;
    if(uReal > 0.){ alb = pow(max(alb, vec3(0.)), vec3(2.2)); if(tx >= 40 && tx <= 60) realMat(tx, wp, z, n, alb, roM, meM, meA); if(mc <= .5) mc = 13.; }
    if(tx > 0 && tx < 10) alb *= tex(tx, wp, uTM);
    else if(tx >= 10 && tx < 30){ vec3 an = abs(n); vec2 uv = (an.y >= an.x && an.y >= an.z) ? wp.xz : (an.x > an.z ? wp.zy : wp.xy);
      float lod = clamp(floor(log2(max(z / 16., 1.))), 0., 4.); alb *= textureLod(uAtlas, vec3(uv * .5, float(tx - 10)), lod).rgb * 1.55; }
    float ao = 1.;
    if(uAO > 0.){ float oc2 = 0.; for(int k = 0; k < 12; k++){ ivec2 q = clamp(ip + ivec2(AOF[k] * uDS), ivec2(0), mx); float dz = z - lin(texelFetch(uD, q, 0).r);
      if(dz > .12 + z * .008 && dz < z * .45 + 2.5) oc2 += (k < 8 ? 1. : .65); } ao = clamp(1. - (oc2 / 10.6) * uAO * 1.3, .2, 1.); }
    bool skin = tx == 30, eye = tx == 31;
    float wet = 0.;
    if(uWet > 0. && n.y > .8 && wp.y < .4){ wet = uWet * smoothstep(.8, .95, n.y) * (.45 + .55 * smoothstep(.35, .65, n3(vec3(wp.xz * .35, 2.)))); alb *= 1. - .55 * wet; }
    float ndl = dot(n, uLT), sh = 1.;
    if(uShOn > .5 && ndl > 0. && uCSp.w > .5) sh = shCSM(wp, n, z, ndl, by);
    else if(uShOn > .5 && ndl > 0.){
      float bias = max(.0008, .0032 * (1. - clamp(ndl, 0., 1.)));
      vec4 lp = uLVP * vec4(wp + n * .07, 1.); vec3 sc = lp.xyz / lp.w * .5 + .5; float s2 = 0., ang = (by - .5) * 6.28318, ca = cos(ang), sa = sin(ang);
      float nt = 8.; for(int k = 0; k < 8; k++){ if(k == 4 && (s2 > 3.999 || s2 < .001)){ nt = 4.; break; }
        vec2 rp = vec2(POIS[k].x * ca - POIS[k].y * sa, POIS[k].x * sa + POIS[k].y * ca); s2 += texture(uSh, vec3(sc.xy + rp * uShT * 1.4, sc.z - bias)); }
      sh = (sc.x < 0. || sc.x > 1. || sc.y < 0. || sc.y > 1.) ? 1. : s2 / nt;
    }
    float dl = skin ? max((ndl + .42) / 1.42, 0.) : max(ndl, 0.);
    vec3 amb = mix(uAmbG, uAmbS, n.y * .5 + .5); if(uIbl.x > 0.) amb = mix(amb, shIrr(n), uIbl.y);
    vec3 L = amb * uAD.x * ao + uSunC * dl * uAD.y * sh * mix(.6, 1., ao);
    if(skin) L += uSunC * vec3(.5, .14, .07) * (smoothstep(-.45, .1, ndl) - smoothstep(.1, .6, ndl)) * uAD.y * mix(.5, 1., sh);
    // light passing through thin skin (ears, fingers, nose) when the sun is behind it
    if(skin) L += uSunC * vec3(.95, .3, .15) * pow(max(0., dot(-V, uLT)), 6.) * .35 * mix(.4, 1., sh) * uAD.y;
    vec3 spec = vec3(0.); int tn = tileN(ip, z);
    // the stylised path below is only used by non-PBR surfaces: PBR pixels skip its light loop instead of computing it and throwing it away
    if(mc <= .5){
    for(int s = 0; s < 128; s++){ if(s >= tn) break; vec4 LP, LC; tileL(s, LP, LC); vec3 Lv = LP.xyz - wp; float dd = length(Lv), rad = max(LP.w, .001);
      if(dd < rad){ float f = clamp(1. - dd / rad, 0., 1.), at = f * f / (1. + dd * dd * .06); vec3 l = Lv / max(dd, .0001);
        float nl = dot(n, l); L += LC.rgb * at * LC.w * (skin ? max(0., (nl + .45) / 1.45) + .1 * (1. - abs(nl)) : max(0., nl) * .85 + .15) * 1.6;
        if(eye) spec += LC.rgb * LC.w * at * pow(max(0., dot(reflect(-V, n), l)), 260.) * 3.;
        spec += LC.rgb * at * LC.w * pow(max(0., dot(n, normalize(l + V))), 32.) * .5 * (sp + .15); } }
    if(sp > 0.){ vec3 hD = normalize(uLT + V); float fv = pow(1. - max(0., dot(n, V)), 4.); spec += uSunC * sp * pow(max(0., dot(n, hD)), 48.) * sh * 1.4 + sp * fv * .3 * uAmbS;
      if(uIbl.x > 0.) spec += envP(wp, reflect(-V, n), .35) * sp * (.04 + .96 * fv) * .6 * uIbl.x * ao; }
    if(skin) spec += pow(1. - max(0., dot(n, V)), 3.) * .07 * (uAmbS + uSunC * .3);
    if(eye){ vec3 rr = reflect(-V, n); vec3 hD = normalize(uLT + V);
      spec += uSunC * pow(max(0., dot(n, hD)), 500.) * 4. * sh + smoothstep(.965, .985, dot(rr, normalize(V + vec3(.25, .75, 0.)))) * (uAmbS * .8 + .35); }
    if(wet > 0.){ vec3 rr = reflect(-V, n); vec3 gl2 = vec3(0.);
      for(int s = 0; s < 128; s++){ if(s >= tn) break; vec4 LP, LC; tileL(s, LP, LC); vec3 Lv = LP.xyz - wp; float dd = length(Lv); vec3 l = Lv / max(dd, .0001); vec3 q = rr - l; q.y *= .22;
        gl2 += LC.rgb * LC.w * exp(-dot(q, q) * 55.) * 2.2 / (1. + dd * .07); }
      spec += (gl2 + mix(uAmbG, uAmbS, .85) * .16 * pow(1. - max(0., dot(n, V)), 2.)) * wet; }
    }
    if(mc > .5){
      float cc = mc - 1., ro = clamp(mod(cc, 16.) / 15., .05, 1.), me = mod(floor(cc / 16.), 16.) / 15., co = floor(cc / 256.);
      ro = mix(ro, .1, wet);
      if(uReal > 0.){ ro = clamp(ro + roM, .04, 1.); me = clamp(me * meM + meA, 0., 1.); }
      vec3 F0 = mix(vec3(.04), alb, me), dC = alb * (1. - me);
      float NoV = max(dot(n, V), 1e-3);
      vec3 Lo = brdf(n, V, uLT, F0, ro, dC) * uSunC * uAD.y * sh;
      for(int s = 0; s < 128; s++){ if(s >= tn) break; vec4 LP, LC; tileL(s, LP, LC); vec3 Lv = LP.xyz - wp; float dd = length(Lv), rad = max(LP.w, .001);
        if(dd < rad){ float f = clamp(1. - dd / rad, 0., 1.), at = f * f / (1. + dd * dd * .06); Lo += brdf(n, V, Lv / max(dd, 1e-4), F0, ro, dC) * LC.rgb * LC.w * at * 1.6; } }
      vec3 Rr = reflect(-V, n);
      vec3 Fa = F0 + (max(vec3(1. - ro), F0) - F0) * pow(1. - NoV, 5.);
      vec3 hemi = mix(uAmbG, uAmbS, n.y * .5 + .5); if(uIbl.x > 0.) hemi = mix(hemi, shIrr(n), uIbl.y); hemi *= uAD.x;
      vec3 spE = envC(Rr, ro) * Fa; if(uIbl.x > 0.){ vec2 bl = texture(uBRDF, vec2(NoV, ro)).rg; spE = mix(spE, envP(wp, Rr, ro) * (F0 * bl.x + bl.y), uIbl.x); }
      col = dC * hemi * ao + spE * ao + Lo;
      if(co > .5){ float Fc = .04 + .96 * pow(1. - NoV, 5.); vec3 cE = uIbl.x > 0. ? mix(envC(Rr, .03), envP(wp, Rr, .03), uIbl.x) : envC(Rr, .03);
        col = col * (1. - Fc * .9) + brdf(n, V, uLT, vec3(.04), .06, vec3(0.)) * uSunC * uAD.y * sh + cE * Fc * ao; }
    } else col = alb * L + spec;
  }
  float fog = (1. - exp(-z * uFogD)) * mix(1., exp(-max(0., wp.y) * .04), .6);
  vec3 fC = uFogC;
  // photoreal: the haze is dust lit by the sun, so looking toward the sun it glows (forward scattering)
  if(uReal > 0.){ float mu = max(dot(-V, uLT), 0.); fC = pow(max(uFogC, vec3(0.)), vec3(2.2)) + uSunC * (pow(mu, 8.) * .5 + pow(mu, 2.) * .09) * uReal; }
  col = mix(col, fC, clamp(fog, 0., 1.));
  col = mix(col, uOut / 255., edge);
  return vec4(san(col), 1.);
}

void main(){
  vec2 fc = gl_FragCoord.xy;
  ivec2 ip = ivec2(fc);
  ivec2 mx = ivec2(uRes) - 1;
  ivec2 dc = ivec2(floor(fc / uDS));
  float by = B[(dc.y & 3) * 4 + (dc.x & 3)] / 16.;
  float d = texelFetch(uD, ip, 0).r;

  vec2 nd = (fc / uRes) * 2. - 1.;
  if(uHQ > .5){ oc = shadeHQ(ip, mx, d, nd, by); return; }
  if(d >= .99999){
    float hGrad = clamp(1. - fc.y / uRes.y, 0., 1.);
    float horizonGlow = exp(-abs(hGrad - 0.55) * 9.0) * 0.22;
    vec3 skyBase = mix(uSky0, uSky1, smoothstep(0.0, 1.0, hGrad)) + vec3(horizonGlow * 255.);
    float v = clamp(hGrad * 6. + horizonGlow * 3., 0., 6.);
    float lo = floor(v), k = min(6., lo + ((v - lo) > by ? 1. : 0.)) / 6.;
    oc = vec4(boostExuberance(mix(uSky0, uSky1, k) + vec3(horizonGlow * 140.), vec3(0., 1., 0.)) / 255., 1.);
    return;
  }

  vec4 a = texelFetch(uA, ip, 0); vec3 n; float sp, mc; uint id; int tx; gbU(ip, n, sp, id, tx, mc);
  vec3 col = a.rgb * 255.;
  float em = a.a, z = lin(d);

  // Crisp silhouette & crease outlines
  vec2 offs[4] = vec2[4](vec2(uTh,0.), vec2(-uTh,0.), vec2(0.,uTh), vec2(0.,-uTh));
  for(int k = 0; k < 4; k++){
    ivec2 q = clamp(ip + ivec2(offs[k]), ivec2(0), mx);
    uint qi = texelFetch(uM, q, 0).z;
    float qz = lin(texelFetch(uD, q, 0).r);
    if(qi != id && z <= qz + .25){ oc = vec4(uOut / 255., 1.); return; }
  }

  float x1 = nd.x * z / (2. * uF / uRes.x);
  float y1 = nd.y * z / (2. * uF / uRes.y);
  float z1 = z * uRot.z + y1 * uRot.w;
  vec3 wp = vec3(x1 * uRot.x + z1 * uRot.y, y1 * uRot.z - z * uRot.w, -x1 * uRot.y + z1 * uRot.x) + uCam.xyz;
  vec3 viewVec = uCam.xyz - wp;
  float vLen = max(length(viewVec), .0001);
  vec3 V = viewVec / vLen;

  float lum = 1.;
  vec3 tint = vec3(1.), tmul = vec3(1.), specAdd = vec3(0.);

  if(em < .5){
    float ndotl = dot(n, uLT);
    float dir = max(0., ndotl) * uAD.y;
    if(uShOn > .5 && dir > 0.){
      float bias = max(.0008, .0032 * (1. - clamp(ndotl, 0., 1.)));
      vec4 lp = uLVP * vec4(wp + n * .07, 1.);
      vec3 sc = lp.xyz / lp.w * .5 + .5;
      float sh = 0.;
      float ang = (by - .5) * 6.28318;
      float ca = cos(ang), sa = sin(ang);
      for(int k = 0; k < 8; k++){
        vec2 rotP = vec2(POIS[k].x * ca - POIS[k].y * sa, POIS[k].x * sa + POIS[k].y * ca);
        sh += texture(uSh, vec3(sc.xy + rotP * uShT * 1.4, sc.z - bias));
      }
      sh *= .125;
      dir *= mix(.26, 1.05, sh);
    }

    lum = uAD.x + dir;

    for(int k = 0; k < 8; k++){
      if(k >= uLN) break;
      vec3 L = uLP[k].xyz - wp;
      float dd = length(L);
      float radL = max(uLP[k].w, .001);
      if(dd < radL){
        float fall = clamp(1. - dd / radL, 0., 1.);
        float aa = fall * fall / (1. + dd * dd * .08);
        float nl = max(0., dot(n, L / max(dd, .0001))) * .75 + .25;
        lum += aa * uLC[k].w * nl * 1.25;
        tint += aa * (uLC[k].rgb - 1.) * .75;
        vec3 hL = normalize(L / max(dd, .0001) + V);
        specAdd += uLC[k].rgb * aa * pow(max(0., dot(n, hL)), 28.) * .45;
      }
    }

    if(sp > 0.){
      vec3 hD = normalize(uLT + V);
      float phong = pow(max(0., dot(n, hD)), 32.) * .85;
      float rim = pow(1. - max(0., dot(n, V)), 3.2) * .35;
      specAdd += vec3(sp * (phong + rim));
    }

    if(tx > 0 && tx < 10) lum *= tex(tx, wp, uTM);
    else if(tx >= 10){
      vec3 an = abs(n);
      vec2 uv = (an.y >= an.x && an.y >= an.z) ? wp.xz : (an.x > an.z ? wp.zy : wp.xy);
      float lod = clamp(floor(log2(max(z / 16., 1.))), 0., 4.);
      tmul = textureLod(uAtlas, vec3(uv * .5, float(tx - 10)), lod).rgb * 1.65;
    }

    if(uAO > 0.){
      float oc2 = 0.;
      for(int k = 0; k < 12; k++){
        ivec2 q = clamp(ip + ivec2(AOF[k] * uDS), ivec2(0), mx);
        float dz = z - lin(texelFetch(uD, q, 0).r);
        if(dz > .12 + z * .008 && dz < z * .45 + 2.5) oc2 += (k < 8 ? 1.0 : 0.65);
      }
      lum *= clamp(1. - (oc2 / 10.6) * uAO, 0.25, 1.0);
    }

    lum *= 1. - min(.76, z / max(uFog, .001));
  } else {
    lum = 1.15; // vibrant emissive boost
  }

  float v = clamp(lum, 0., 1.15) * 4.;
  float lo = floor(v);
  float k = min(4.6, lo + ((v - lo) > by ? 1. : 0.)) / 4.;

  vec3 rgb = col * tmul * k * max(vec3(.28), tint) + specAdd * 255.;
  rgb = min(vec3(255.), boostExuberance(rgb, n));

  if(uHF > 0. && em < .5){
    float f = min(.86, (1. - exp(-z * uHF)) * exp(-max(0., wp.y) * .035));
    float f5 = f * 5., l5 = floor(f5), kk = min(5., l5 + ((f5 - l5) > by ? 1. : 0.)) / 5.;
    rgb = mix(rgb, uSky1, kk);
  }

  if(uQ > .5){
    vec3 lv = vec3(31., 63., 31.);
    rgb = floor(rgb / 255. * lv + by) / lv * 255.;
  }

  oc = vec4(san(rgb / 255.), 1.);
}`};
// ---- image-based lighting: capture (forward-lit static scene + sky into a cubemap), GGX prefilter per roughness mip, split-sum BRDF table
const GL_IBL={
 ef:`#version 300 es
precision highp float;
in vec3 vN; flat in vec3 vC; flat in vec4 vA; out vec4 o;
uniform vec3 uLT, uSunC, uAmbS, uAmbG, uFogC, uP; uniform vec2 uAD; uniform float uFogD; uniform int uLN; uniform vec4 uLP[8]; uniform vec4 uLC[8];
void main(){ vec3 n = normalize(vN), a = vC / 255.; if(vA.z > .5){ o = vec4(a * 2.2, 1.); return; }
  vec3 L = mix(uAmbG, uAmbS, n.y * .5 + .5) * uAD.x + uSunC * max(dot(n, uLT), 0.) * uAD.y * .85; o = vec4(a * L, 1.); }`,
 v:`#version 300 es
out vec2 vUV;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUV = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`,
 com:`
vec3 faceDir(int f, vec2 uv){ float s = uv.x * 2. - 1., t = uv.y * 2. - 1.;
  return f == 0 ? vec3(1., -t, -s) : f == 1 ? vec3(-1., -t, s) : f == 2 ? vec3(s, 1., t) : f == 3 ? vec3(s, -1., -t) : f == 4 ? vec3(s, -t, 1.) : vec3(-s, -t, -1.); }
float vdc(int i){ float r = 0., f = .5; int n = i; for(int k = 0; k < 12; k++){ if(n == 0) break; r += f * float(n - (n / 2) * 2); n /= 2; f *= .5; } return r; }
vec3 ggxH(vec2 X, vec3 N, float ro){ float a = ro * ro, ph = 6.28318 * X.x, ct = sqrt((1. - X.y) / (1. + (a * a - 1.) * X.y)), st = sqrt(1. - ct * ct);
  vec3 h = vec3(st * cos(ph), st * sin(ph), ct), up = abs(N.z) < .999 ? vec3(0., 0., 1.) : vec3(1., 0., 0.), tx = normalize(cross(up, N)), ty = cross(N, tx); return normalize(tx * h.x + ty * h.y + N * h.z); }`,
 sky:`#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform int uFace; uniform vec3 uSky0, uSky1, uLT, uSunC, uAmbG; uniform float uStar;
__COM__
void main(){ vec3 d = normalize(faceDir(uFace, vUV)); float h = d.y; vec3 s = mix(uSky1, uSky0, pow(clamp(h, 0., 1.), .5)) / 255.;
  if(h < 0.) s = mix(uSky1 / 255., uAmbG * .5, clamp(-h * 5., 0., 1.)); float sd = max(dot(d, uLT), 0.); s += uSunC * (pow(sd, 900.) * 6. + pow(sd, 40.) * .25 + pow(sd, 6.) * .12); o = vec4(s, 1.); }`,
 pre:`#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform samplerCube uSrc; uniform int uFace; uniform float uRo, uRes;
__COM__
void main(){ vec3 N = normalize(faceDir(uFace, vUV)); if(uRo < .01){ o = vec4(textureLod(uSrc, N, 0.).rgb, 1.); return; }
  vec3 acc = vec3(0.); float ws = 0., a2 = pow(uRo, 4.), sat = 4. * 3.14159 / (6. * uRes * uRes);
  for(int i = 0; i < 64; i++){ vec2 X = vec2((float(i) + .5) / 64., vdc(i)); vec3 H = ggxH(X, N, uRo), L = normalize(2. * dot(N, H) * H - N); float NoL = dot(N, L);
    if(NoL > 0.){ float NoH = max(dot(N, H), 0.), dd = NoH * NoH * (a2 - 1.) + 1., D = a2 / (3.14159 * dd * dd), pdf = D * .25 + 1e-4, lod = max(.5 * log2((1. / (64. * pdf)) / sat) + 1., 0.);
      acc += textureLod(uSrc, L, lod).rgb * NoL; ws += NoL; } }
  o = vec4(acc / max(ws, 1e-4), 1.); }`,
 lut:`#version 300 es
precision highp float; in vec2 vUV; out vec4 o;
__COM__
void main(){ float NoV = max(vUV.x, 1e-3), ro = max(vUV.y, .02); vec3 V = vec3(sqrt(1. - NoV * NoV), 0., NoV), N = vec3(0., 0., 1.); float A = 0., B = 0., k = ro * ro * .5;
  for(int i = 0; i < 128; i++){ vec2 X = vec2((float(i) + .5) / 128., vdc(i)); vec3 H = ggxH(X, N, ro), L = normalize(2. * dot(V, H) * H - V); float NoL = max(L.z, 0.), NoH = max(H.z, 0.), VoH = max(dot(V, H), 0.);
    if(NoL > 0.){ float G = NoL / (NoL * (1. - k) + k) * NoV / (NoV * (1. - k) + k), Gv = G * VoH / max(NoH * NoV, 1e-4), Fc = pow(1. - VoH, 5.); A += (1. - Fc) * Gv; B += Fc * Gv; } }
  o = vec4(A / 128., B / 128., 0., 1.); }`};
['sky','pre','lut'].forEach(k=>GL_IBL[k]=GL_IBL[k].replace('__COM__',GL_IBL.com));
const GL_PX={
 v:`#version 300 es
out vec2 vUV;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUV = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`,
 down:`#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uThr;
vec3 sn(vec3 c){ if(any(isnan(c)) || any(isinf(c))) return vec3(0.); return clamp(c, vec3(0.), vec3(64.)); }
void main(){ vec3 c = (sn(texture(uT, vUV + uPx * vec2(-.5, -.5)).rgb) + sn(texture(uT, vUV + uPx * vec2(.5, -.5)).rgb) + sn(texture(uT, vUV + uPx * vec2(-.5, .5)).rgb) + sn(texture(uT, vUV + uPx * vec2(.5, .5)).rgb)) * .25;
  if(uThr > 0.){ float l = max(c.r, max(c.g, c.b)); c *= max(0., l - uThr) / max(l, 1e-4); }
  o = vec4(c, 1.); }`,
 blur:`#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uDir;
const float W[5] = float[5](.227027, .1945946, .1216216, .054054, .016216);
void main(){ vec3 c = texture(uT, vUV).rgb * W[0]; for(int i = 1; i < 5; i++){ c += texture(uT, vUV + uDir * float(i)).rgb * W[i]; c += texture(uT, vUV - uDir * float(i)).rgb * W[i]; } o = vec4(c, 1.); }`,
 rays:`#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uD; uniform vec2 uSun;
void main(){ vec2 dl = (uSun - vUV) / 40.; vec2 p = vUV; float acc = 0., w = 1.;
  for(int i = 0; i < 40; i++){ p += dl; if(p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) break; acc += (texture(uD, p).r >= .99999 ? 1. : 0.) * w; w *= .965; }
  o = vec4(vec3(acc / 40. * clamp(1. - length((uSun - vUV) * vec2(1.7, 1.)) * .85, 0., 1.)), 1.); }`,
 comp:`#version 300 es
precision highp float; in vec2 vUV; out vec4 o;
uniform sampler2D uS, uB, uQ, uR, uD, uE, uX, uK;
uniform mat4 uRep; uniform float uMB, uRad, uStk, uMBn; uniform vec3 uStkC; uniform vec4 uShk;
uniform float uExp, uBloom, uRays, uVig, uGrain, uTime, uSat, uCon, uCA, uFade, uHasR, uLens, uPix, uJit, uScan, uMono, uPulse; uniform vec3 uMonoC;
uniform vec3 uRaysC, uLift, uGamma, uGain, uTint, uDof, uFadeC; uniform vec2 uRes; uniform float uSharp;
float lin(float d){ return 2. * .1 * 600. / ((600. + .1) - (d * 2. - 1.) * (600. - .1)); }
float hsh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = vUV; vec3 c;
  vec2 q0 = uv - .5; float r2 = dot(q0, q0);
  if(uLens != 0.){ uv = .5 + q0 * (1. + uLens * r2) / (1. + uLens * .25); if(uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.){ o = vec4(0., 0., 0., 1.); return; } }
  if(uJit > 0.){ float bnd = floor(uv.y * 48.), tk = floor(uTime * .35); uv.x += (hsh(vec2(bnd, tk)) - .5) * uJit * step(.93, hsh(vec2(tk * .37, floor(uv.y * 9.)))); }
  if(uPix > 1.){ uv = (floor(uv * uRes / uPix) + .5) * uPix / uRes; }
  // impact shockwave: a ring that pushes the image outward from the point of contact, splitting colour at its edge
  if(uShk.w > 0.){ vec2 dv = (uv - uShk.xy) * vec2(uRes.x / uRes.y, 1.); float dd = length(dv), ring = exp(-pow((dd - uShk.z) * 14., 2.)); uv -= normalize(dv + 1e-5) * vec2(uRes.y / uRes.x, 1.) * ring * uShk.w * .035;
    float sp = ring * uShk.w * .006; c = vec3(texture(uS, uv + vec2(sp, 0.)).r, texture(uS, uv).g, texture(uS, uv - vec2(sp, 0.)).b); }
  else if(uCA > 0.){ vec2 off = (uv - .5) * uCA; c = vec3(texture(uS, uv + off).r, texture(uS, uv).g, texture(uS, uv - off).b); } else c = texture(uS, uv).rgb;
  // contrast-limited sharpening (Auto): lifts the detail TAA softens and the upscale blurs, clamped to the neighbours so it cannot ring
  if(uSharp > 0. && uShk.w <= 0.){ vec2 px = 1. / uRes; vec3 sa = texture(uS, uv + vec2(px.x, 0.)).rgb, sb = texture(uS, uv - vec2(px.x, 0.)).rgb, sd = texture(uS, uv + vec2(0., px.y)).rgb, se = texture(uS, uv - vec2(0., px.y)).rgb;
    vec3 mn = min(min(sa, sb), min(sd, se)), mx = max(max(sa, sb), max(sd, se)); c = clamp(c + (c - (sa + sb + sd + se) * .25) * uSharp * 2., min(mn, c), max(mx, c)); }
  // camera motion blur (reprojects depth with last frame's camera) plus an optional radial speed blur
  if(uMB > 0. || uRad > 0.){
    float dz = texture(uD, uv).r; vec4 pp = uRep * vec4(uv * 2. - 1., dz * 2. - 1., 1.); vec2 pv = pp.w > 1e-4 ? pp.xy / pp.w * .5 + .5 : uv;
    vec2 vel = ((uv - pv) * uMB + (uv - .5) * uRad) * smoothstep(uMBn, uMBn * 2.2, lin(dz)); float vl = length(vel); if(vl > .06) vel *= .06 / vl;
    if(vl > .0008){ vec3 acc = c; for(int i = 1; i < 8; i++){ float f = float(i) / 7. - .5; acc += texture(uS, uv - vel * f).rgb; } c = acc / 8.; }
  }
  if(any(isnan(c)) || any(isinf(c))) c = vec3(0.);
  vec3 bl = texture(uB, uv).rgb;
  if(uDof.z > 0.){ float z = lin(texture(uD, uv).r); c = mix(c, bl, clamp(abs(z - uDof.x) / max(uDof.y, .01), 0., 1.) * uDof.z); }
  c += (texture(uQ, uv).rgb + texture(uE, uv).rgb * .85 + texture(uX, uv).rgb * .7) * uBloom + bl * uBloom * .12;
  if(uStk > 0.) c += texture(uK, uv).rgb * uStkC * uStk;
  if(uHasR > .5) c += texture(uR, uv).r * uRaysC * uRays;
  c *= uExp;
  c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = clamp(c, 0., 1.);
  c = pow(max(c * uGain + uLift * (1. - c), 0.), 1. / uGamma);
  float l = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l), c, uSat); c = (c - .5) * uCon + .5; c *= uTint;
  if(uMono > 0.){ float lm = dot(c, vec3(.299, .587, .114)); c = mix(c, lm * uMonoC, uMono); }
  if(uScan > 0.) c *= 1. - uScan * (.5 + .5 * sin(vUV.y * uRes.y * 1.4));
  vec2 q = vUV - .5; c *= 1. - uVig * dot(q, q) * 2.4;
  if(uPulse > 0.) c = mix(c, vec3(.55, .02, .03), uPulse * smoothstep(.12, .55, dot(q, q) * 2.4));
  c += (hsh(uv * uRes + fract(uTime * .0137) * 91.) - .5) * uGrain;
  c = mix(c, uFadeC, uFade);
  o = vec4(clamp(c, 0., 1.), 1.);
}`,
 // temporal anti-aliasing: reproject last frame's result with depth and the previous camera, clip it to this frame's 3x3 colour spread (YCoCg), blend ~10%
 taa:`#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uC, uH, uD; uniform mat4 uRep; uniform vec2 uPx; uniform float uFirst;
vec3 toY(vec3 c){ return vec3(.25 * c.r + .5 * c.g + .25 * c.b, .5 * c.r - .5 * c.b, -.25 * c.r + .5 * c.g - .25 * c.b); }
vec3 frY(vec3 y){ return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
vec3 tm(vec3 c){ return c / (1. + max(c.r, max(c.g, c.b))); } vec3 itm(vec3 c){ return c / max(1e-4, 1. - max(c.r, max(c.g, c.b))); }
void main(){ vec3 c = texture(uC, vUV).rgb; if(any(isnan(c)) || any(isinf(c))) c = vec3(0.); if(uFirst > .5){ o = vec4(c, 1.); return; }
  vec3 m1 = vec3(0.), m2 = vec3(0.); float dz = 1.;
  for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++){ vec2 q = vUV + vec2(float(x), float(y)) * uPx; vec3 s = toY(tm(texture(uC, q).rgb)); m1 += s; m2 += s * s; dz = min(dz, texture(uD, q).r); }
  m1 /= 9.; m2 /= 9.; vec3 sg = sqrt(max(m2 - m1 * m1, 0.)), mn = m1 - sg * 1.25, mx = m1 + sg * 1.25;
  vec4 pp = uRep * vec4(vUV * 2. - 1., dz * 2. - 1., 1.); vec2 pv = pp.w > 1e-4 ? pp.xy / pp.w * .5 + .5 : vUV;
  if(pv.x < 0. || pv.x > 1. || pv.y < 0. || pv.y > 1.){ o = vec4(c, 1.); return; }
  vec3 h = clamp(toY(tm(texture(uH, pv).rgb)), mn, mx), yc = toY(tm(c)); float mv = length((vUV - pv) / uPx), wt = mix(.1, .35, clamp(mv / 12., 0., 1.));
  o = vec4(itm(max(frY(mix(h, yc, wt)), 0.)), 1.); }`,
 fxaa:`#version 300 es
precision highp float; in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform vec2 uPx;
float lu(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
void main(){
  vec3 cM = texture(uT, vUV).rgb;
  float lNW = lu(texture(uT, vUV + vec2(-1., -1.) * uPx).rgb), lNE = lu(texture(uT, vUV + vec2(1., -1.) * uPx).rgb),
        lSW = lu(texture(uT, vUV + vec2(-1., 1.) * uPx).rgb), lSE = lu(texture(uT, vUV + vec2(1., 1.) * uPx).rgb), lM = lu(cM);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if(lMax - lMin < max(.0312, lMax * .125)){ o = vec4(cM, 1.); return; }
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
  float rd = 1. / (min(abs(dir.x), abs(dir.y)) + max((lNW + lNE + lSW + lSE) * .03125, .0078125));
  dir = clamp(dir * rd, vec2(-8.), vec2(8.)) * uPx;
  vec3 a = .5 * (texture(uT, vUV + dir * (1. / 3. - .5)).rgb + texture(uT, vUV + dir * (2. / 3. - .5)).rgb);
  vec3 b = a * .5 + .25 * (texture(uT, vUV - dir * .5).rgb + texture(uT, vUV + dir * .5).rgb);
  float lb = lu(b); o = vec4((lb < lMin || lb > lMax) ? a : b, 1.);
}`,
 pv:`#version 300 es
precision highp float;
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iP; layout(location=2) in vec4 iC; layout(location=3) in vec4 iM;
uniform mat4 uVP; uniform vec3 uRt, uUp;
out vec2 vQ; out vec4 vC; out vec3 vM; out float vZ;
void main(){ vec2 q0 = vec2(aQ.x, aQ.y * (1. + iM.w)); float c = cos(iM.x), s = sin(iM.x); vec2 q = vec2(q0.x * c - q0.y * s, q0.x * s + q0.y * c);
  vec3 w = iP.xyz + (uRt * q.x + uUp * q.y) * iP.w; vQ = aQ; vC = iC; vM = iM.xyz; vec4 p = uVP * vec4(w, 1.); vZ = p.w; gl_Position = p; }`,
 pf:`#version 300 es
precision highp float;
uniform sampler2D uD; uniform vec3 uL;
in vec2 vQ; in vec4 vC; in vec3 vM; in float vZ; out vec4 o;
float lin(float d){ return 2. * .1 * 600. / ((600. + .1) - (d * 2. - 1.) * (600. - .1)); }
void main(){ float r = length(vQ); if(r > 1.) discard;
  float a = vC.a * smoothstep(1., .15, r) * (.82 + .18 * sin(atan(vQ.y, vQ.x) * 5. + vM.x * 7.) * r);
  a *= clamp((lin(texelFetch(uD, ivec2(gl_FragCoord.xy), 0).r) - vZ) / .9, 0., 1.);
  if(a < .003) discard;
  vec3 col = vC.rgb * (vM.z > .5 ? uL : vec3(1.)) * (vM.y > .5 ? 1.6 : 1.);
  if(any(isnan(col)) || isnan(a)) discard;
  o = vec4(col * a, a * (1. - vM.y)); }`};
const GL_TILES=(()=>{const h=(x,y,q)=>{const v=Math.sin(x*127.1+y*311.7+q*74.7)*43758.5453;return v-Math.floor(v)},
 n2=(x,y,q,f)=>{const P=64/f;x/=f;y/=f;const xi=Math.floor(x),yi=Math.floor(y),u=x-xi,v=y-yi,m=i=>((i%P)+P)%P,a=h(m(xi),m(yi),q),b=h(m(xi+1),m(yi),q),c=h(m(xi),m(yi+1),q),d=h(m(xi+1),m(yi+1),q);return(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v},T=6.2832;
 return[(x,y)=>{const r=y>>4,bx=(x+(r&1)*16)%32;return(bx<2||y%16<2)?.45:.78+.22*(n2(x,y,1,4)-.5)},
  (x,y)=>.68+.34*n2(x,y,2,3)+(h(x,y,3)>.93?.3:0),
  (x,y)=>.62+.34*n2(x,y,4,5)-(h(x,y,5)>.975?.3:0),
  (x,y)=>.6+.25*Math.sin(x/64*T*5+n2(x,y,6,8)*3)+.15*n2(x,y,7,2),
  (x,y)=>{const u=(x%8)-4,v=((y+((x>>3)&1)*4)%8)-4,d=Math.abs(u)+Math.abs(v);return(d<3.4?1-d*.07:.5)+.12*(n2(x,y,8,4)-.5)},
  (x,y)=>.5+.5*(Math.sin((y+n2(x,y,9,10)*12)/64*T*4)>0?1:.25)*.9,
  (x,y)=>{const r=y>>3,u=((x+(r&1)*4)%8)-4,v=y%8;return(v<4?.62:.98)-Math.abs(u)*.035},
  (x,y)=>.6+.55*Math.abs(Math.sin((x+n2(x,y,10,6)*9)/64*T*3)*Math.sin((y+n2(x,y,11,6)*9)/64*T*3)),
  (x,y)=>.5+.5*n2(x,y,12,6)+.3*(h(x>>2,y>>2,13)-.5),
  (x,y)=>.82+.22*h(x,y,14),
  (x,y)=>{const e=x<3||y<3||x>60||y>60,r=((x%48)<4&&(y%48)<4);return e?.5:r?1.2:.86+.1*n2(x,y,15,8)},
  (x,y)=>{const r=y>>4,v=y%16,sx=((x+r*23)%64)<1;return(v<1||sx)?.42:.8+.12*n2(x,y,16,8)+.07*Math.sin(x/64*T*7+n2(x,y,17,8)*5)-(v>13?.08:0)}, // 21 planks
  (x,y)=>.74+.18*n2(x,y,18,16)+.1*n2(x,y,19,4)-(h(x,y,20)>.985?.22:0),                                                                     // 22 plaster
  (x,y)=>{const r=y>>3,u=(x+(r&1)*4)%8,v=y%8;return(v>6?.5:.88-v*.025)-(u<1?.22:0)+.08*n2(x,y,21,8)},                                     // 23 shingles
  (x,y)=>{const r=y>>3,u=(x+(r&1)*8)%16,v=y%8;return(v<1||u<1)?.55:.82+.14*n2(x,y,22,8)+.12*(h(x>>4,r,23)-.5)}]})();                       // 24 brick
function glAtlas(){const n=GL_TILES.length,d=new Uint8Array(n*64*64*4);GL_TILES.forEach((f,l)=>{for(let y=0;y<64;y++)for(let x=0;x<64;x++){const v=Math.max(0,Math.min(255,f(x,y)*170)),o=((l*64+y)*64+x)*4;d[o]=d[o+1]=d[o+2]=v;d[o+3]=255}});return{d,n}}
function R3GL(g,W,H,opt){
 const sc=GFX.scale,dn=GFX.down,OW=Math.round(W*sc/dn),OH=Math.round(H*sc/dn),cvs=opt&&opt.canvas||document.createElement('canvas');
 // Auto runs for a game page (the 2D canvas on top) and, when asked with opt.aq, for a renderer that draws straight into its own canvas (daynight.js apps)
 const AQ=GFX.auto&&g&&!(opt&&opt.canvas)||opt&&opt.aq?AQG(GFX.aqStart(opt&&opt.aqKey),l=>GFX.aqSave(l,opt&&opt.aqKey)):null;let AF=AQ?AQL[AQ.lvl].f:1,LV=AQ?AQL[AQ.lvl]:null,AQT=0;
 let w=Math.max(16,Math.round(OW*AF)),h=Math.max(16,Math.round(OH*AF));cvs.width=w;cvs.height=h;
 const gl=cvs.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
 if(!gl||!gl.getExtension('EXT_color_buffer_float'))return null;
 // programs are queued and only checked in settle(): asking for LINK_STATUS right away makes the driver compile one at a time
 const KPC=gl.getExtension('KHR_parallel_shader_compile'),PEND=[];
 const prog=(v,f)=>{const mk=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);return x},p=gl.createProgram(),vs=mk(gl.VERTEX_SHADER,v),fs=mk(gl.FRAGMENT_SHADER,f);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);PEND.push([p,vs,fs]);return p};
 const settle=()=>{for(const [p,vs,fs] of PEND.splice(0)){if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getShaderInfoLog(vs)||gl.getShaderInfoLog(fs)||gl.getProgramInfoLog(p))}};
 const pG=prog(GL_SH.gv,GL_SH.gf),pGI=prog(GL_SH.gvi,GL_SH.gf),pGC=prog(GL_SH.gvc,GL_SH.gf),pS=prog(GL_SH.sv,GL_SH.sf),pSI=prog(GL_SH.svi,GL_SH.sf),pSC=prog(GL_SH.svc,GL_SH.sf),pQ=prog(GL_SH.qv,GL_SH.qf),U=(p,n)=>gl.getUniformLocation(p,n);
 [pG,pGI,pGC].forEach(p=>{const bi=gl.getUniformBlockIndex(p,'Frame');if(bi!==gl.INVALID_INDEX)gl.uniformBlockBinding(p,bi,0)}); // the occlusion cut-out reads the Frame block
 const tex2=(ifmt,fmt,type,tw,th,filt)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,ifmt,tw,th,0,fmt,type,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filt);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filt);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t};
 const tA=tex2(gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,w,h,gl.NEAREST),tM=tex2(gl.RGBA16UI,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,w,h,gl.NEAREST),tD=tex2(gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,w,h,gl.NEAREST);
 const SM=sc>2.5?4096:2048,tS=tex2(gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,SM,SM,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
 const fG=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fG);[tA,tM].forEach((t,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0));gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tD,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('G-buffer incomplete');
 const fS=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fS);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tS,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('shadow map incomplete');
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const vao=gl.createVertexArray(),vbo=gl.createBuffer(),qvao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
 [[0,3,0],[1,3,3],[2,3,6],[3,4,9]].forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,52,o*4)});gl.bindVertexArray(null);
 const AT=glAtlas(),tAt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,tAt);gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,64,64,AT.n,0,gl.RGBA,gl.UNSIGNED_BYTE,AT.d);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.NEAREST_MIPMAP_NEAREST);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.REPEAT);
 const cube=[];[[[1,0,0],[.5,0,-.5],[.5,0,.5],[.5,1,.5],[.5,1,-.5]],[[-1,0,0],[-.5,0,.5],[-.5,0,-.5],[-.5,1,-.5],[-.5,1,.5]],[[0,1,0],[-.5,1,-.5],[.5,1,-.5],[.5,1,.5],[-.5,1,.5]],[[0,-1,0],[-.5,0,.5],[.5,0,.5],[.5,0,-.5],[-.5,0,-.5]],[[0,0,1],[-.5,0,.5],[-.5,1,.5],[.5,1,.5],[.5,0,.5]],[[0,0,-1],[.5,0,-.5],[.5,1,-.5],[-.5,1,-.5],[-.5,0,-.5]]].forEach(f=>[1,2,3,1,3,4].forEach(i=>cube.push(...f[i],...f[0])));
 const cvbo=gl.createBuffer(),ivbo=gl.createBuffer(),vaoI=gl.createVertexArray();gl.bindVertexArray(vaoI);gl.bindBuffer(gl.ARRAY_BUFFER,cvbo);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(cube),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
 gl.bindBuffer(gl.ARRAY_BUFFER,ivbo);[[2,3,0],[3,3,3],[4,1,6],[5,3,7],[6,4,10]].forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,56,o*4);gl.vertexAttribDivisor(l,1)});gl.bindVertexArray(null);
 let ib2=new Float32Array(14*4000),inn=0;
 // rounded meshes: unit sphere filling a 1x1x1 box footprint (base at y=0) and the capsule ring layout used by capP(), two LODs each
 const mkSph=(RG,SG)=>{const o=[],P=(i,j)=>{const ph=i/RG*Math.PI,th=j/SG*6.2832,x=Math.sin(ph)*Math.cos(th),y=Math.cos(ph),z=Math.sin(ph)*Math.sin(th);return[x*.5,.5+y*.5,z*.5,x,y,z]};
  for(let i=0;i<RG;i++)for(let j=0;j<SG;j++){const a=P(i,j),b=P(i+1,j),c=P(i+1,j+1),d=P(i,j+1);o.push(...a,...b,...c,...a,...c,...d)}return o};
 const mkCap=(SG,C)=>{const rg=[],o=[];for(let k=0;k<=C;k++)rg.push([0,k/C]);for(let k=C;k>=0;k--)rg.push([1,k/C]);const P=(r,j)=>{const th=j/SG*6.2832;return[r[0],r[1],0,0,Math.cos(th),Math.sin(th)]};
  for(let r=0;r<rg.length-1;r++)for(let j=0;j<SG;j++){const a=P(rg[r],j),b=P(rg[r+1],j),c=P(rg[r+1],j+1),d=P(rg[r],j+1);o.push(...a,...b,...c,...a,...c,...d)}return o};
 const BOXL=[[2,3,0],[3,3,3],[4,1,6],[5,3,7],[6,4,10]],CAPL=[[2,4,0],[3,4,4],[5,3,8],[6,4,11]];
 const mkStream=(mesh,lay,st)=>{const mb=gl.createBuffer(),ib=gl.createBuffer(),va=gl.createVertexArray();gl.bindVertexArray(va);gl.bindBuffer(gl.ARRAY_BUFFER,mb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
  gl.bindBuffer(gl.ARRAY_BUFFER,ib);lay.forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,st*4,o*4);gl.vertexAttribDivisor(l,1)});gl.bindVertexArray(null);
  return{va,ib,mb,lay,vc:mesh.length/6,st,a:new Float32Array(st*256),n:0}};
 const EH=mkStream(mkSph(12,20),BOXL,14),EL=mkStream(mkSph(6,10),BOXL,14),CH=mkStream(mkCap(18,5),CAPL,15),CL=mkStream(mkCap(8,2),CAPL,15),EX=mkStream(mkSph(20,34),BOXL,14),CX=mkStream(mkCap(26,7),CAPL,15),RS=[EH,EL,CH,CL,EX,CX];
  // ---- shader variants: one source, #define switches, programs cached by key
 const VC={},variant=(name,vs,fs,defs)=>{const k=name+'|'+defs.join(',');if(VC[k])return VC[k];const inj=x=>x.replace('#version 300 es','#version 300 es\n'+defs.map(d=>'#define '+d).join('\n'));
  const p=prog(inj(vs),inj(fs));settle();const bi=gl.getUniformBlockIndex(p,'Frame');if(bi!==gl.INVALID_INDEX)gl.uniformBlockBinding(p,bi,0);return VC[k]=p};
 // ---- the shared per-frame block (std140: view-projection, light view-projection, misc), uploaded once per frame
 const FUBO=gl.createBuffer(),FD=new Float32Array(44),OCC=new Float32Array(8);gl.bindBuffer(gl.UNIFORM_BUFFER,FUBO);gl.bufferData(gl.UNIFORM_BUFFER,FD.byteLength,gl.DYNAMIC_DRAW);gl.bindBufferBase(gl.UNIFORM_BUFFER,0,FUBO);
 const frameUBO=(VP,LVP,w,h,t)=>{FD.set(VP,0);FD.set(LVP,16);FD[32]=R.snap||0;FD[33]=w;FD[34]=h;FD[35]=t||0;FD.set(OCC,36);gl.bindBuffer(gl.UNIFORM_BUFFER,FUBO);gl.bufferSubData(gl.UNIFORM_BUFFER,0,FD);gl.bindBufferBase(gl.UNIFORM_BUFFER,0,FUBO)};
 // ---- state cache for the new paths: skip redundant program, VAO and texture binds
 const GS={p:null,v:null,t:[]},useP=p=>{if(GS.p!==p){gl.useProgram(p);GS.p=p}},useV=v=>{if(GS.v!==v){gl.bindVertexArray(v);GS.v=v}},useT=(u,t)=>{if(GS.t[u]!==t){gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,t);GS.t[u]=t}},resetGS=()=>{GS.p=null;GS.v=null;GS.t.length=0};
 // ---- GPU skinning: meshes uploaded once; each frame only bone dual quaternions (one texture row per draw) and morph weights
 const KB=72,KR=96,KM={},KQ=[],KBD=new Float32Array(KB*2*4*KR),KBT=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,KBT);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,KB*2,KR,0,gl.RGBA,gl.FLOAT,null);[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST));
 let kUp=-1;const TXS={};
 const drawK=sh=>{if(!KQ.length)return;if(kUp!==fN){kUp=fN;gl.bindTexture(gl.TEXTURE_2D,KBT);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,KB*2,Math.min(KR,KQ.length),gl.RGBA,gl.FLOAT,KBD)}resetGS();
  for(let i=0;i<KQ.length&&i<KR;i++){const q=KQ[i],M=q.M,mo=!!(M.mt&&q.mw),tsh=sh&&q.cutSh&&M.uv&&q.tex&&TXS[q.tex],tx=!sh&&M.uv&&q.tex&&TXS[q.tex]||tsh,p=variant('skin',GL_SK.v,sh?(tsh?GL_SK.sft:GL_SH.sf):tx?GL_SK.ft:GL_SH.gf,(sh?['SHADOW']:[]).concat(mo?['MORPH']:[]).concat(tx?['TEX']:[]).concat(M.smooth&&!sh&&!tx?['SMOOTHC']:[]));useP(p);useV(M.vao);
   if(tx){useT(7,TXS[q.tex].t);gl.uniform1i(Uc(p,'uTex'),7)}
   useT(5,KBT);gl.uniform1i(Uc(p,'uBones'),5);gl.uniform1i(Uc(p,'uRow'),i);if(!sh){gl.uniform3f(Uc(p,'uTint'),q.tint[0],q.tint[1],q.tint[2]);gl.uniform1f(Uc(p,'uEm'),q.em)}
   if(mo){useT(6,M.mt);gl.uniform1i(Uc(p,'uMorph'),6);const w=q.mw;gl.uniform4f(Uc(p,'uMW0'),w[0]||0,w[1]||0,w[2]||0,w[3]||0);gl.uniform4f(Uc(p,'uMW1'),w[4]||0,w[5]||0,w[6]||0,w[7]||0);gl.uniform1i(Uc(p,'uMWid'),M.mw);gl.uniform1i(Uc(p,'uMRows'),M.mr)}
   gl.drawArrays(gl.TRIANGLES,0,M.vc)}gl.activeTexture(gl.TEXTURE0);resetGS()};
 let fN=0;
 // ---- clustered lights: up to 128 per frame. Each frame the CPU bins every light's screen-space bounds into 32-pixel tiles (31 lights per tile).
 // light clusters: TSZ-pixel tiles x NZ depth slices, exponential from ZN to ZF (slice = ln(z/ZN) * ZK); index list CIW x CIH bytes
 let MAXL=128,TSZ=w>1600?64:32,TX=Math.ceil(w/TSZ),TY=Math.ceil(h/TSZ),NZ=16,ZN=.5,ZK=NZ/Math.log(600/ZN),NC=TX*TY*NZ,CIW=512,CIH=128,
  LDd=new Float32Array(MAXL*8),CGd=new Uint32Array(NC),CCn=new Uint16Array(NC),CId=new Uint8Array(CIW*CIH),LB=new Int16Array(MAXL*6),
  tLD=tex2(gl.RGBA32F,gl.RGBA,gl.FLOAT,MAXL*2,1,gl.NEAREST),tCG=tex2(gl.R32UI,gl.RED_INTEGER,gl.UNSIGNED_INT,TX,TY*NZ,gl.NEAREST),tCI=tex2(gl.R8UI,gl.RED_INTEGER,gl.UNSIGNED_BYTE,CIW,CIH,gl.NEAREST);
 // ---- cascaded shadow maps (cinematic mode): three 2048 layers, each a bounding sphere of one frustum slice, snapped to whole texels so edges do not shimmer
 const NCS=3,SMC=sc>2?2048:1536;let CS=null;const csmInit=()=>{if(CS)return CS;const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.DEPTH_COMPONENT24,SMC,SMC,NCS,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v));
  const fb=[];for(let i=0;i<NCS;i++){const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,t,0,i);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('cascade target');fb.push(f)}
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);return CS={t,fb,M:[0,1,2].map(()=>null),MA:new Float32Array(48),sp:[0,0,0],tx:[0,0,0],age:[0,0,0],at:[0,0,0]}};
 const lightMat=(c,ext,back)=>{const f=[-LT[0],-LT[1],-LT[2]],up0=Math.abs(f[1])>.99?[1,0,0]:[0,1,0],cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)},dt=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
   rt=nm(cr(f,up0)),up=cr(rt,f),tx=2*ext/SMC,qr=Math.floor(dt(c,rt)/tx)*tx-dt(c,rt),qu=Math.floor(dt(c,up)/tx)*tx-dt(c,up),cc=[c[0]+rt[0]*qr+up[0]*qu,c[1]+rt[1]*qr+up[1]*qu,c[2]+rt[2]*qr+up[2]*qu],
   eye=[cc[0]+LT[0]*(ext+back),cc[1]+LT[1]*(ext+back),cc[2]+LT[2]*(ext+back)],zf=2*(ext+back),kk=2/zf;
  return tp([rt[0]/ext,rt[1]/ext,rt[2]/ext,-dt(rt,eye)/ext,up[0]/ext,up[1]/ext,up[2]/ext,-dt(up,eye)/ext,f[0]*kk,f[1]*kk,f[2]*kk,-dt(f,eye)*kk-1,0,0,0,1])};
 const fitCascades=far=>{const C=csmInit(),n0=.3,lam=.72,fwd=[sw*cp,-sp,cw*cp],rgt=[cw,0,-sw],upv=[sw*sp,cp,cw*sp],S=[n0];for(let i=1;i<=NCS;i++){const u=i/NCS;S.push(lam*n0*Math.pow(far/n0,u)+(1-lam)*(n0+(far-n0)*u))}
  for(let i=0;i<NCS;i++){const a=Math.max(n0,S[i]*.85),b=S[i+1],P=[];for(const z of [a,b]){const hx=z*(w/2)/F,hy=z*(h/2)/F;for(const sx of [-1,1])for(const sy of [-1,1])P.push([cx+fwd[0]*z+rgt[0]*hx*sx+upv[0]*hy*sy,cy+fwd[1]*z+rgt[1]*hx*sx+upv[1]*hy*sy,cz+fwd[2]*z+rgt[2]*hx*sx+upv[2]*hy*sy])}
   const c=[0,1,2].map(k=>P.reduce((q,p)=>q+p[k],0)/8);let r=0;for(const p of P)r=Math.max(r,Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2]));r=Math.ceil(r*(i===NCS-1?1.12:1)*4)/4;
   // the far cascade is 'cold': it is redrawn every other frame unless the camera has moved, the rest every frame
   const cold=i===NCS-1&&C.M[i]&&C.age[i]<1&&Math.hypot(c[0]-C.at[0],c[1]-C.at[1],c[2]-C.at[2])<r*.04&&C.sr===r;C.sp[i]=S[i+1];C.tx[i]=2*r/SMC;
   if(cold){C.age[i]++;C.M[i].skip=1;continue}C.age[i]=0;if(i===NCS-1){C.at=c;C.sr=r}C.M[i]=lightMat(c,r,60);C.MA.set(C.M[i],i*16)}return C};
 // ---- image-based lighting: the static (baked) world and sky are captured into a cubemap from a probe point only when they change ('cold' data),
 //      prefiltered into roughness mips (GGX), read back once for 9 spherical-harmonic irradiance terms; a split-sum BRDF table is made once
 const ES=128,EM=6;let IB=null,probeP=null,probeBox=null,probeForce=0;
 const iblInit=()=>{if(IB)return IB;const cube=lv=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_CUBE_MAP,t);gl.texStorage2D(gl.TEXTURE_CUBE_MAP,lv,gl.RGBA16F,ES,ES);
   [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_R,gl.CLAMP_TO_EDGE]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_CUBE_MAP,k,v));return t};
  const I={tC:cube(8),tP:cube(EM),fb:gl.createFramebuffer(),rb:gl.createRenderbuffer(),lut:tex2(gl.RG16F,gl.RG,gl.HALF_FLOAT,64,64,gl.LINEAR),sh:new Float32Array(27),sig:'',cool:0,n:0,
   pE:prog(GL_SH.gv,GL_IBL.ef),pEI:prog(GL_SH.gvi,GL_IBL.ef),pEC:prog(GL_SH.gvc,GL_IBL.ef),pSk:prog(GL_IBL.v,GL_IBL.sky),pPf:prog(GL_IBL.v,GL_IBL.pre),pLu:prog(GL_IBL.v,GL_IBL.lut)};settle();
  gl.bindRenderbuffer(gl.RENDERBUFFER,I.rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,ES,ES);
  const lf=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,lf);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,I.lut,0);gl.viewport(0,0,64,64);gl.useProgram(I.pLu);gl.bindVertexArray(qvao);gl.drawArrays(gl.TRIANGLES,0,3);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(lf);return IB=I};
 // GL cube-face axes: s, t on the face and the major axis (so a world direction d lands at s = d.sA / d.ma, t = d.tA / d.ma)
 const FACE=[[[0,0,-1],[0,-1,0],[1,0,0]],[[0,0,1],[0,-1,0],[-1,0,0]],[[1,0,0],[0,0,1],[0,1,0]],[[1,0,0],[0,0,-1],[0,-1,0]],[[1,0,0],[0,-1,0],[0,0,1]],[[-1,0,0],[0,-1,0],[0,0,-1]]];
 const captureEnv=(P,drawB)=>{const I=iblInit(),fx=R.fx||{},fv=(k,d)=>fx[k]===undefined?d:fx[k],dt=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],n0=.05,f0=400,k1=(f0+n0)/(f0-n0),k2=-2*f0*n0/(f0-n0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,I.fb);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,I.rb);gl.viewport(0,0,ES,ES);
  const sC=fv('sunC',[1,1,1]),aS=fv('ambS',[.6,.7,.9]),aG=fv('ambG',[.45,.4,.35]);
  for(let f=0;f<6;f++){const [sA,tA,ma]=FACE[f];gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+f,I.tC,0);gl.clearBufferfv(gl.DEPTH,0,[1]);
   gl.disable(gl.DEPTH_TEST);gl.useProgram(I.pSk);gl.uniform1i(Uc(I.pSk,'uFace'),f);gl.uniform3f(Uc(I.pSk,'uSky0'),...sk[0]);gl.uniform3f(Uc(I.pSk,'uSky1'),...sk[1]);gl.uniform3f(Uc(I.pSk,'uLT'),...LT);gl.uniform3f(Uc(I.pSk,'uSunC'),...sC);gl.uniform3f(Uc(I.pSk,'uAmbG'),...aG);gl.bindVertexArray(qvao);gl.drawArrays(gl.TRIANGLES,0,3);
   gl.enable(gl.DEPTH_TEST);const M=tp([sA[0],sA[1],sA[2],-dt(sA,P),tA[0],tA[1],tA[2],-dt(tA,P),k1*ma[0],k1*ma[1],k1*ma[2],-k1*dt(ma,P)+k2,ma[0],ma[1],ma[2],-dt(ma,P)]);
   [[I.pE,0],[I.pEI,1],[I.pEC,2]].forEach(([p,k])=>{gl.useProgram(p);gl.uniformMatrix4fv(Uc(p,'uVP'),false,M);gl.uniform1f(Uc(p,'uSnap'),0);gl.uniform2f(Uc(p,'uRes2'),ES,ES);gl.uniform3f(Uc(p,'uLT'),...LT);gl.uniform3f(Uc(p,'uSunC'),...sC);gl.uniform3f(Uc(p,'uAmbS'),...aS);gl.uniform3f(Uc(p,'uAmbG'),...aG);gl.uniform2f(Uc(p,'uAD'),R.A,R.D);drawB(k)})}
  gl.bindTexture(gl.TEXTURE_CUBE_MAP,I.tC);gl.generateMipmap(gl.TEXTURE_CUBE_MAP);gl.disable(gl.DEPTH_TEST);
  // GGX prefilter: mip m holds roughness m/(EM-1)
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,null);gl.useProgram(I.pPf);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_CUBE_MAP,I.tC);gl.uniform1i(Uc(I.pPf,'uSrc'),0);gl.uniform1f(Uc(I.pPf,'uRes'),ES);gl.bindVertexArray(qvao);
  for(let m=0;m<EM;m++){const sz=ES>>m;gl.viewport(0,0,sz,sz);gl.uniform1f(Uc(I.pPf,'uRo'),m/(EM-1));for(let f=0;f<6;f++){gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+f,I.tP,m);gl.uniform1i(Uc(I.pPf,'uFace'),f);gl.drawArrays(gl.TRIANGLES,0,3)}}
  // irradiance: read the 16x16 mip of the capture back once and project it onto 9 spherical harmonics (folded with the cosine lobe and 1/pi)
  const L=3,sz=ES>>L,px=new Float32Array(sz*sz*4),c=new Float64Array(27);let wsum=0;
  for(let f=0;f<6;f++){gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+f,I.tC,L);gl.readPixels(0,0,sz,sz,gl.RGBA,gl.FLOAT,px);const [sA,tA,ma]=FACE[f];
   for(let y=0;y<sz;y++)for(let x=0;x<sz;x++){const s=(x+.5)/sz*2-1,t=(y+.5)/sz*2-1,d=[ma[0]+sA[0]*s+tA[0]*t,ma[1]+sA[1]*s+tA[1]*t,ma[2]+sA[2]*s+tA[2]*t],l=Math.hypot(...d),X=d[0]/l,Y=d[1]/l,Z=d[2]/l,dw=4/(sz*sz)/Math.pow(1+s*s+t*t,1.5),o=(y*sz+x)*4;
    const Yb=[.282095,.488603*Y,.488603*Z,.488603*X,1.092548*X*Y,1.092548*Y*Z,.315392*(3*Z*Z-1),1.092548*X*Z,.546274*(X*X-Y*Y)];for(let k=0;k<9;k++)for(let ch=0;ch<3;ch++)c[k*3+ch]+=px[o+ch]*Yb[k]*dw;wsum+=dw}}
  const A=[1,2/3,2/3,2/3,1/4,1/4,1/4,1/4,1/4],sc0=4*Math.PI/wsum;for(let k=0;k<27;k++)I.sh[k]=c[k]*sc0*A[Math.floor(k/3)];
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DEPTH_TEST);I.n++;R.stats.probes=I.n};
 const zsl=z=>z<=ZN?0:Math.min(NZ-1,Math.floor(Math.log(z/ZN)*ZK));
 // each light's screen rectangle (in tiles) and depth range (in slices); count per cluster, prefix-sum into offsets, then fill the list.
 // In the rain (fx.wet) a light also reaches every nearer slice: wet ground shows glints of lights that are far beyond their radius.
 const binLights=wet=>{CCn.fill(0);let over=0,nl=Math.min(lt.length,MAXL);for(let i=0;i<nl;i++){const L=lt[i],o=i*8,b=i*6;LDd[o]=L[0];LDd[o+1]=L[1];LDd[o+2]=L[2];LDd[o+3]=L[6];LDd[o+4]=L[3];LDd[o+5]=L[4];LDd[o+6]=L[5];LDd[o+7]=L[7];LB[b]=-1;
   const x=L[0]-cx,y=L[1]-cy,z=L[2]-cz,x1=x*cw-z*sw,z1=x*sw+z*cw,y1=y*cp+z1*sp,z2=-y*sp+z1*cp,r=L[6];if(z2+r<.1)continue;let a0=0,a1=TX-1,b0=0,b1=TY-1;
   if(z2-r>.5){const sx=w/2+x1/z2*F,sy=h/2+y1/z2*F,rr=r*F/(z2-r);a0=Math.max(0,Math.floor((sx-rr)/TSZ));a1=Math.min(TX-1,Math.floor((sx+rr)/TSZ));b0=Math.max(0,Math.floor((sy-rr)/TSZ));b1=Math.min(TY-1,Math.floor((sy+rr)/TSZ));if(a0>a1||b0>b1)continue}
   const s0=wet?0:zsl(Math.max(z2-r,0)),s1=zsl(z2+r);LB[b]=a0;LB[b+1]=a1;LB[b+2]=b0;LB[b+3]=b1;LB[b+4]=s0;LB[b+5]=s1;
   for(let sl=s0;sl<=s1;sl++)for(let ty=b0;ty<=b1;ty++){const row=(sl*TY+ty)*TX;for(let tx=a0;tx<=a1;tx++)CCn[row+tx]++}}
  let off=0;const cap=CIW*CIH;for(let c=0;c<NC;c++){let k=CCn[c];if(off+k>cap){over+=off+k-cap;k=Math.max(0,cap-off)}CGd[c]=off*256+k;off+=k;CCn[c]=0}
  for(let i=0;i<nl;i++){const b=i*6;if(LB[b]<0)continue;for(let sl=LB[b+4];sl<=LB[b+5];sl++)for(let ty=LB[b+2];ty<=LB[b+3];ty++){const row=(sl*TY+ty)*TX;for(let tx=LB[b];tx<=LB[b+1];tx++){const c=row+tx,g=CGd[c],k=CCn[c];if(k<(g&255)){CId[(g>>>8)+k]=i;CCn[c]=k+1}}}}
  R.stats.lightRefs=off;R.stats.clusters=NC;
  // upload on units 6, 7 and 2 (where the lighting pass reads them) so the G-buffer bindings stay put
  gl.activeTexture(gl.TEXTURE0+6);gl.bindTexture(gl.TEXTURE_2D,tLD);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,MAXL*2,1,gl.RGBA,gl.FLOAT,LDd);
  gl.activeTexture(gl.TEXTURE0+7);gl.bindTexture(gl.TEXTURE_2D,tCG);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,TX,TY*NZ,gl.RED_INTEGER,gl.UNSIGNED_INT,CGd);
  const rows=Math.max(1,Math.ceil(off/CIW));gl.activeTexture(gl.TEXTURE0+2);gl.bindTexture(gl.TEXTURE_2D,tCI);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,CIW,rows,gl.RED_INTEGER,gl.UNSIGNED_BYTE,CId,0);
  gl.activeTexture(gl.TEXTURE0);return over+Math.max(0,lt.length-MAXL)};
 // ---- retained geometry: R.bake(key,fn) records everything fn draws into static GPU buffers (own VAOs), once.
 //      R.drawBaked(key) then costs one draw call per primitive kind and no CPU work. Bake per tile so tiles can be culled.
 const BAKED={},BQ=[];let BK=0;
 const slot=S=>{if((S.n+1)*S.st>S.a.length){const nb=new Float32Array(S.a.length*2);nb.set(S.a);S.a=nb}return S.n++*S.st};
 // soft particles: instanced camera-facing quads, sorted back to front, premultiplied alpha (additive when alpha out is 0)
 const UC=new Map(),Uc=(p,n)=>{let m=UC.get(p);if(!m)UC.set(p,m={});return n in m?m[n]:(m[n]=gl.getUniformLocation(p,n))};
 const pP=prog(GL_PX.pv,GL_PX.pf),_settled=settle(),pq=gl.createBuffer(),pib=gl.createBuffer(),pvao=gl.createVertexArray();gl.bindVertexArray(pvao);gl.bindBuffer(gl.ARRAY_BUFFER,pq);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,1,1,-1,-1,1,1,-1,1]),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,8,0);gl.bindBuffer(gl.ARRAY_BUFFER,pib);[[1,4,0],[2,4,4],[3,4,8]].forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,48,o*4);gl.vertexAttribDivisor(l,1)});gl.bindVertexArray(null);
 let pbuf=new Float32Array(12*512);const fxp=P3FX();
 // post stack targets (made on first use of R.fx): HDR scene, half-res blur pair, quarter-res bloom pair
 let PO=null;const postInit=()=>{if(PO)return PO;const hw=Math.max(1,w>>1),hh=Math.max(1,h>>1),qw=Math.max(1,w>>2),qh=Math.max(1,h>>2),T=(a,b)=>tex2(gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,a,b,gl.LINEAR),
   fbo=t=>{const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('post target');return f};
  const ew=Math.max(1,w>>3),eh=Math.max(1,h>>3),xw=Math.max(1,w>>4),xh=Math.max(1,h>>4);
  const tL=T(w,h),tH0=T(hw,hh),tH1=T(hw,hh),tQ0=T(qw,qh),tQ1=T(qw,qh),tE0=T(ew,eh),tE1=T(ew,eh),tX0=T(xw,xh),tX1=T(xw,xh),tK0=T(ew,eh),tK1=T(ew,eh),tO=tex2(gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,w,h,gl.LINEAR);
  PO={tL,tH0,tH1,tQ0,tQ1,tE0,tE1,tX0,tX1,tK0,tK1,tO,fL:fbo(tL),fH0:fbo(tH0),fH1:fbo(tH1),fQ0:fbo(tQ0),fQ1:fbo(tQ1),fE0:fbo(tE0),fE1:fbo(tE1),fX0:fbo(tX0),fX1:fbo(tX1),fK0:fbo(tK0),fK1:fbo(tK1),fO:fbo(tO),hw,hh,qw,qh,ew,eh,xw,xh,
   pD:prog(GL_PX.v,GL_PX.down),pB:prog(GL_PX.v,GL_PX.blur),pR:prog(GL_PX.v,GL_PX.rays),pC:prog(GL_PX.v,GL_PX.comp),pF:prog(GL_PX.v,GL_PX.fxaa)};settle();
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);return PO};
 let TT=null;const taaInit=()=>{if(TT)return TT;const t=[0,1].map(()=>tex2(gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,w,h,gl.LINEAR)),f=t.map(x=>{const b=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,b);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,x,0);return b});
  TT={t,f,i:0,ok:0,p:prog(GL_PX.v,GL_PX.taa)};settle();gl.bindFramebuffer(gl.FRAMEBUFFER,null);return TT};
 const pass=(f,vw,vh,p,tx,set)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.viewport(0,0,vw,vh);gl.useProgram(p);tx.forEach(([t,n],i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(Uc(p,n),i)});if(set)set(p);gl.bindVertexArray(qvao);gl.drawArrays(gl.TRIANGLES,0,3)};
 // particles without per-frame garbage ('dehydrated'): fixed typed arrays for attributes, depths and a sort index, grown only when the count rises
 let PKa=new Float32Array(12*512),PZa=new Float32Array(512),PIa=new Uint32Array(512),pN=0;const pSort=(a,b)=>PZa[b]-PZa[a];
 const pEach=(p,s,r,g,b,a)=>{const dx=p.x-cx,dy=p.y-cy,dz=p.z-cz,x1=dx*cw-dz*sw,z1=dx*sw+dz*cw,y1=dy*cp+z1*sp,z2=-dy*sp+z1*cp;if(z2<.15||a<.004||s<=0)return;let rot=p.rot,st=0;
   if(p.k.st){const X1=p.vx*cw-p.vz*sw,Z1=p.vx*sw+p.vz*cw,Y1=p.vy*cp+Z1*sp,Z2=-p.vy*sp+Z1*cp,zz=Math.max(.15,z2+Z2*4),sx=(x1+X1*4)/zz-x1/z2,sy=(y1+Y1*4)/zz-y1/z2;rot=Math.atan2(sy,sx)-Math.PI/2;st=Math.min(4,Math.hypot(p.vx,p.vy,p.vz)*p.k.st*10)}
   if(pN>=PZa.length){const n=PZa.length*2,a2=new Float32Array(12*n),z=new Float32Array(n),ix=new Uint32Array(n);a2.set(PKa);z.set(PZa);PKa=a2;PZa=z;PIa=ix}
   const o=pN*12;PKa[o]=p.x;PKa[o+1]=p.y;PKa[o+2]=p.z;PKa[o+3]=s;PKa[o+4]=r;PKa[o+5]=g;PKa[o+6]=b;PKa[o+7]=a;PKa[o+8]=rot;PKa[o+9]=p.k.add?1:0;PKa[o+10]=p.k.lit?1:0;PKa[o+11]=st;PZa[pN]=z2;PIa[pN]=pN;pN++};
 const drawParts=VP=>{fxp.step(R.ts||1);if(!fxp.L.length)return;pN=0;fxp.each(pEach);const it={length:pN};
  if(!pN)return;PIa.subarray(0,pN).sort(pSort);if(pbuf.length<pN*12)pbuf=new Float32Array(pN*12+1200);for(let q=0;q<pN;q++){const src=PIa[q]*12,dst=q*12;for(let k=0;k<12;k++)pbuf[dst+k]=PKa[src+k]}const o=pN*12;
  gl.bindBuffer(gl.ARRAY_BUFFER,pib);gl.bufferData(gl.ARRAY_BUFFER,pbuf.subarray(0,o),gl.DYNAMIC_DRAW);gl.useProgram(pP);gl.uniformMatrix4fv(Uc(pP,'uVP'),false,VP);gl.uniform3f(Uc(pP,'uRt'),cw,0,-sw);gl.uniform3f(Uc(pP,'uUp'),sw*sp,cp,cw*sp);
  const fx=R.fx,aS=fx&&fx.ambS||[.6,.7,.9],sC=fx&&fx.sunC||[1,1,1],lc=fx?[0,1,2].map(k=>aS[k]*R.A+sC[k]*R.D*.55*Math.max(.15,LT[1])):[0,0,0].map(()=>Math.min(1.2,R.A+R.D*.6));gl.uniform3f(Uc(pP,'uL'),lc[0],lc[1],lc[2]);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tD);gl.uniform1i(Uc(pP,'uD'),0);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.bindVertexArray(pvao);gl.drawArraysInstanced(gl.TRIANGLES,0,6,it.length);gl.disable(gl.BLEND);R.stats.parts=it.length};
 const FWQ=[],LP8=new Float32Array(32),LC8=new Float32Array(32),STR=13,NR=.1,FR=600,LT0=[.4,.8,-.35].map((v,i,a)=>v/Math.hypot(...a));let F0=h*.95,F=F0,LT=LT0;
 let vb=new Float32Array(STR*60000),vn=0,cx=0,cy=0,cz=0,cw=1,sw=0,cp=1,sp=0,sk=[[20,28,60],[120,170,220]],lt=[],sh=[];
 const inv4=m=>{const a=m,o=new Array(16);o[0]=a[5]*a[10]*a[15]-a[5]*a[11]*a[14]-a[9]*a[6]*a[15]+a[9]*a[7]*a[14]+a[13]*a[6]*a[11]-a[13]*a[7]*a[10];o[4]=-a[4]*a[10]*a[15]+a[4]*a[11]*a[14]+a[8]*a[6]*a[15]-a[8]*a[7]*a[14]-a[12]*a[6]*a[11]+a[12]*a[7]*a[10];
  o[8]=a[4]*a[9]*a[15]-a[4]*a[11]*a[13]-a[8]*a[5]*a[15]+a[8]*a[7]*a[13]+a[12]*a[5]*a[11]-a[12]*a[7]*a[9];o[12]=-a[4]*a[9]*a[14]+a[4]*a[10]*a[13]+a[8]*a[5]*a[14]-a[8]*a[6]*a[13]-a[12]*a[5]*a[10]+a[12]*a[6]*a[9];
  o[1]=-a[1]*a[10]*a[15]+a[1]*a[11]*a[14]+a[9]*a[2]*a[15]-a[9]*a[3]*a[14]-a[13]*a[2]*a[11]+a[13]*a[3]*a[10];o[5]=a[0]*a[10]*a[15]-a[0]*a[11]*a[14]-a[8]*a[2]*a[15]+a[8]*a[3]*a[14]+a[12]*a[2]*a[11]-a[12]*a[3]*a[10];
  o[9]=-a[0]*a[9]*a[15]+a[0]*a[11]*a[13]+a[8]*a[1]*a[15]-a[8]*a[3]*a[13]-a[12]*a[1]*a[11]+a[12]*a[3]*a[9];o[13]=a[0]*a[9]*a[14]-a[0]*a[10]*a[13]-a[8]*a[1]*a[14]+a[8]*a[2]*a[13]+a[12]*a[1]*a[10]-a[12]*a[2]*a[9];
  o[2]=a[1]*a[6]*a[15]-a[1]*a[7]*a[14]-a[5]*a[2]*a[15]+a[5]*a[3]*a[14]+a[13]*a[2]*a[7]-a[13]*a[3]*a[6];o[6]=-a[0]*a[6]*a[15]+a[0]*a[7]*a[14]+a[4]*a[2]*a[15]-a[4]*a[3]*a[14]-a[12]*a[2]*a[7]+a[12]*a[3]*a[6];
  o[10]=a[0]*a[5]*a[15]-a[0]*a[7]*a[13]-a[4]*a[1]*a[15]+a[4]*a[3]*a[13]+a[12]*a[1]*a[7]-a[12]*a[3]*a[5];o[14]=-a[0]*a[5]*a[14]+a[0]*a[6]*a[13]+a[4]*a[1]*a[14]-a[4]*a[2]*a[13]-a[12]*a[1]*a[6]+a[12]*a[2]*a[5];
  o[3]=-a[1]*a[6]*a[11]+a[1]*a[7]*a[10]+a[5]*a[2]*a[11]-a[5]*a[3]*a[10]-a[9]*a[2]*a[7]+a[9]*a[3]*a[6];o[7]=a[0]*a[6]*a[11]-a[0]*a[7]*a[10]-a[4]*a[2]*a[11]+a[4]*a[3]*a[10]+a[8]*a[2]*a[7]-a[8]*a[3]*a[6];
  o[11]=-a[0]*a[5]*a[11]+a[0]*a[7]*a[9]+a[4]*a[1]*a[11]-a[4]*a[3]*a[9]-a[8]*a[1]*a[7]+a[8]*a[3]*a[5];o[15]=a[0]*a[5]*a[10]-a[0]*a[6]*a[9]-a[4]*a[1]*a[10]+a[4]*a[2]*a[9]+a[8]*a[1]*a[6]-a[8]*a[2]*a[5];
  const d=a[0]*o[0]+a[1]*o[4]+a[2]*o[8]+a[3]*o[12];if(!d)return null;for(let i=0;i<16;i++)o[i]/=d;return o};let pVP=null,pCam=null;
 const mul=(a,b)=>{const o=new Array(16).fill(0);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)o[i*4+j]+=a[i*4+k]*b[k*4+j];return o},tp=m=>[m[0],m[4],m[8],m[12],m[1],m[5],m[9],m[13],m[2],m[6],m[10],m[14],m[3],m[7],m[11],m[15]];
 const push=(P,Ns,n,col,id,tx,em,s)=>{if((vn+3)*STR>vb.length){const nb=new Float32Array(vb.length*2);nb.set(vb);vb=nb}
  for(let k=0;k<P.length;k++){const q=P[k],m=Ns?Ns[k]:n;let o=vn*STR;vb[o++]=q[0];vb[o++]=q[1];vb[o++]=q[2];vb[o++]=m[0];vb[o++]=m[1];vb[o++]=m[2];vb[o++]=col[0];vb[o++]=col[1];vb[o++]=col[2];vb[o++]=id;vb[o++]=tx;vb[o++]=em;vb[o++]=s;vn++}};
 const R={A:.5,D:.6,t:0,fog:70,ao:.3,hfog:0,shadow:0,spec:0,ts:1,zoom:1,sun:null,fx:null,wind:null,pix:Math.max(1,Math.round(3*sc/1.6/dn)),line:Math.max(1,Math.round(2*sc/1.6/dn)),shadowR:55,gl:true,snap:0,q565:0,stats:{},
  cam(x,y,z,yaw,pitch){cx=x;cy=y;cz=z;cw=Math.cos(yaw);sw=Math.sin(yaw);cp=Math.cos(pitch);sp=Math.sin(pitch);F=F0*(R.zoom||1)},
  emit(...a){fxp.emit(...a)},
  // mesh: {P,N,C (0-255),A (id,tx,em,spec),J,W: per-vertex arrays (3,3,3,4,4,4 floats), T: optional morph targets [Float32Array(3*vc)]} as non-indexed triangles
  skinMesh(key,m){if(KM[key])return KM[key];const vc=m.P.length/3,uv=!!m.U,st=uv?23:21,d=new Float32Array(vc*st);for(let i=0;i<vc;i++){const o=i*st;d.set(m.P.subarray(i*3,i*3+3),o);d.set(m.N.subarray(i*3,i*3+3),o+3);d.set(m.C.subarray(i*3,i*3+3),o+6);d.set(m.A.subarray(i*4,i*4+4),o+9);d.set(m.J.subarray(i*4,i*4+4),o+13);d.set(m.W.subarray(i*4,i*4+4),o+17);if(uv)d.set(m.U.subarray(i*2,i*2+2),o+21)}
   const vbo=gl.createBuffer(),vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,d,gl.STATIC_DRAW);[[0,3,0],[1,3,3],[2,3,6],[3,4,9],[4,4,13],[5,4,17]].concat(uv?[[6,2,21]]:[]).forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,st*4,o*4)});gl.bindVertexArray(null);
   const M={vao,vbo,vc,nb:m.nb||KB,uv,tex:m.tex||null,smooth:!!m.smooth};if(m.T&&m.T.length){const W=Math.min(2048,vc),rows=Math.ceil(vc/W),D=new Float32Array(W*rows*m.T.length*4);m.T.forEach((T,t)=>{for(let i=0;i<vc;i++){const o=((t*rows+Math.floor(i/W))*W+(i%W))*4;D[o]=T[i*3];D[o+1]=T[i*3+1];D[o+2]=T[i*3+2]}});
    M.mt=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,M.mt);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,W,rows*m.T.length,0,gl.RGBA,gl.FLOAT,D);[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST));M.mw=W;M.mr=rows}return KM[key]=M},
  // free a skinned mesh a game no longer needs (call between frames, before any skinDraw of the frame)
  skinFree(key){const M=KM[key];if(!M)return;gl.deleteBuffer(M.vbo);gl.deleteVertexArray(M.vao);if(M.mt)gl.deleteTexture(M.mt);delete KM[key]},
  // dq: Float32Array of 8 floats per bone (real xyzw, dual xyzw); mw: up to 8 morph weights; tint multiplies vertex colour; em lights it up
  skinDraw(key,dq,o){const M=KM[key];if(!M||KQ.length>=KR)return false;o=o||{};KBD.set(dq.subarray?dq.subarray(0,Math.min(dq.length,KB*8)):dq.slice(0,KB*8),KQ.length*KB*8);KQ.push({M,mw:o.mw||null,tint:o.tint||[1,1,1],em:o.em||0,tex:o.tex||M.tex,cutSh:o.cutSh?1:0});return true},
  // textures by key, for UV-mapped meshes (skinMesh m.tex or skinDraw o.tex): an image/bitmap/canvas, or {ktx2: ArrayBuffer} for GPU-compressed data
  texUpdate(key,src){const T=TXS[key];if(!T||!src||src.ktx2)return this.texture(key,src);gl.bindTexture(gl.TEXTURE_2D,T.t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.generateMipmap(gl.TEXTURE_2D);return T.info},
  texture(key,src){if(TXS[key])return TXS[key].info;if(!src)return null;const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);let info;
   if(src.ktx2){let K=KTX2(src.ktx2);if(K.vk===0||K.super===1||K.super===2){if(!R.basis)throw new Error('KTX2: Basis Universal / Zstandard data needs a transcoder (set R.basis)');K=R.basis(src.ktx2)}
    const F=KTX_VK[K.vk];if(!F)throw new Error('KTX2: vkFormat '+K.vk+' is not supported');if(F[1]&&!gl.getExtension(F[1]))throw new Error('KTX2: this GPU has no '+F[1]);
    K.levels.forEach((L,i)=>{const lw=Math.max(1,K.w>>i),lh=Math.max(1,K.h>>i);if(F[1])gl.compressedTexImage2D(gl.TEXTURE_2D,i,F[0],lw,lh,0,L);else gl.texImage2D(gl.TEXTURE_2D,i,gl.RGBA8,lw,lh,0,gl.RGBA,gl.UNSIGNED_BYTE,L)});
    if(!F[1]&&K.genMips)gl.generateMipmap(gl.TEXTURE_2D);const mip=K.levels.length>1||(!F[1]&&K.genMips);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,mip&&!(K.genMips&&!F[1])?K.levels.length-1:1000);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);info={w:K.w,h:K.h,levels:K.levels.length,format:F[1]||'RGBA8',vk:K.vk}}
   else{gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,src);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);info={w:src.width,h:src.height,levels:0,format:'RGBA8'}}
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
   const af=gl.getExtension('EXT_texture_filter_anisotropic');if(af)gl.texParameterf(gl.TEXTURE_2D,af.TEXTURE_MAX_ANISOTROPY_EXT,4);TXS[key]={t,info};return info},
  skinned:k=>!!KM[k],
  bake(key,fn){if(BAKED[key])return BAKED[key];const v0=vn,i0=inn,s0=RS.map(S=>S.n);BK=1;try{fn(R)}catch(e){vn=v0;inn=i0;RS.forEach((S,k)=>S.n=s0[k]);throw e}finally{BK=0}
   const B={key,vc:vn-v0,bc:inn-i0,rs:[],tris:0};
   if(B.vc){B.vbo=gl.createBuffer();B.vao=gl.createVertexArray();gl.bindVertexArray(B.vao);gl.bindBuffer(gl.ARRAY_BUFFER,B.vbo);gl.bufferData(gl.ARRAY_BUFFER,vb.slice(v0*STR,vn*STR),gl.STATIC_DRAW);[[0,3,0],[1,3,3],[2,3,6],[3,4,9]].forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,52,o*4)})}
   if(B.bc){B.ibo=gl.createBuffer();B.vaoI=gl.createVertexArray();gl.bindVertexArray(B.vaoI);gl.bindBuffer(gl.ARRAY_BUFFER,cvbo);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
    gl.bindBuffer(gl.ARRAY_BUFFER,B.ibo);gl.bufferData(gl.ARRAY_BUFFER,ib2.slice(i0*14,inn*14),gl.STATIC_DRAW);BOXL.forEach(([l,n,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,gl.FLOAT,false,56,o*4);gl.vertexAttribDivisor(l,1)})}
   RS.forEach((S,k)=>{const n=S.n-s0[k];if(n<=0)return;const ib=gl.createBuffer(),va=gl.createVertexArray();gl.bindVertexArray(va);gl.bindBuffer(gl.ARRAY_BUFFER,S.mb);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
    gl.bindBuffer(gl.ARRAY_BUFFER,ib);gl.bufferData(gl.ARRAY_BUFFER,S.a.slice(s0[k]*S.st,S.n*S.st),gl.STATIC_DRAW);S.lay.forEach(([l,nn,o])=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,nn,gl.FLOAT,false,S.st*4,o*4);gl.vertexAttribDivisor(l,1)});B.rs.push({e:S.lay===BOXL,va,ib,n,vc:S.vc})});
   gl.bindVertexArray(null);B.tris=Math.round(B.vc/3+B.bc*12+B.rs.reduce((a,q)=>a+q.n*q.vc/3,0));vn=v0;inn=i0;RS.forEach((S,k)=>S.n=s0[k]);return BAKED[key]=B},
  drawBaked(key){const B=BAKED[key];if(B)BQ.push(B);return !!B},
  unbake(key){const B=BAKED[key];if(!B)return;[B.vbo,B.ibo,...B.rs.map(q=>q.ib)].forEach(b=>b&&gl.deleteBuffer(b));[B.vao,B.vaoI,...B.rs.map(q=>q.va)].forEach(a=>a&&gl.deleteVertexArray(a));delete BAKED[key]},
  baked:k=>!!BAKED[k],
  // physically based material for what is drawn next (cinematic mode): rough 0..1, metal 0..1, coat = clear lacquer layer (car paint). R.pbr() goes back to the classic look.
  pbr(spec,rough,metal,coat){R.spec=rough===undefined?(spec||0):Math.min(1,spec||0)+2*(1+Math.round(Math.max(0,Math.min(1,rough))*15)+16*Math.round(Math.max(0,Math.min(1,metal||0))*15)+(coat?256:0))},
  sky(a,b){sk=[a,b]},
  // reflection probe for image-based lighting (R.fx.ibl): captured from p; box = [minx,miny,minz,maxx,maxy,maxz] corrects reflections for a room-sized space
  probe(p,box){probeP=p.slice();probeBox=box||null;probeForce=1},
  light(x,y,z,r,gg,b,rad,I){if(lt.length<MAXL)lt.push([x,y,z,r,gg,b,rad,I||1])},
  clear(){vn=0;inn=0;lt.length=0;RS.forEach(S=>S.n=0);BQ.length=0;KQ.length=0;FWQ.length=0},
  // a custom pass for this frame: fn(ctx) runs after lighting, before particles (see the forward passes in the frame)
  forward(fn,kind){if(kind)fn.aqk=kind;FWQ.push(fn)},
  // N (optional): one outward normal per vertex for smooth shading; without it the face is flat-shaded.
  poly(P,col,id,ctr,em,tx,N){if(!P||P.length<3)return;const a=P[0];let nx=0,ny=0,nz=0;for(let i=0;i<P.length;i++){const q=P[i],r=P[(i+1)%P.length];nx+=(q[1]-r[1])*(q[2]+r[2]);ny+=(q[2]-r[2])*(q[0]+r[0]);nz+=(q[0]-r[0])*(q[1]+r[1])}
   const nl=Math.hypot(nx,ny,nz);if(!(nl>1e-9))return;nx/=nl;ny/=nl;nz/=nl;const r=ctr||[cx,cy,cz],d=(a[0]-r[0])*nx+(a[1]-r[1])*ny+(a[2]-r[2])*nz;
   if(ctr?d<0:d>0){nx=-nx;ny=-ny;nz=-nz}if(ctr&&(cx-a[0])*nx+(cy-a[1])*ny+(cz-a[2])*nz<=0&&!R.shadow)return;
   const n=[nx,ny,nz];for(let i=1;i<P.length-1;i++)push([P[0],P[i],P[i+1]],N?[N[0],N[i],N[i+1]]:null,n,col,id,tx||0,em?1:0,R.spec)},
  box(x,y,z,sx,sy,sz,col,id,em,tx){R.boxY(x,y,z,sx,sy,sz,0,col,id,em,tx)},
  boxY(x,y,z,sx,sy,sz,yaw,col,id,em,tx){if((inn+1)*14>ib2.length){const nb=new Float32Array(ib2.length*2);nb.set(ib2);ib2=nb}let o=inn*14;ib2[o++]=x;ib2[o++]=y;ib2[o++]=z;ib2[o++]=sx;ib2[o++]=sy;ib2[o++]=sz;ib2[o++]=yaw;ib2[o++]=col[0];ib2[o++]=col[1];ib2[o++]=col[2];ib2[o++]=id;ib2[o++]=tx||0;ib2[o++]=em?1:0;ib2[o++]=R.spec;inn++},
  // cones/cylinders: n < 7 stays faceted on purpose (pyramids, crates); n >= 7 gets smooth side normals so it reads as round
  cone(x,y,z,r,hh,n,col,id,tx){const c=[x,y+hh*.35,z],bs=[],sl=Math.hypot(r,hh)||1,N=k=>{const t=k/n*6.2832;return[Math.cos(t)*hh/sl,r/sl,Math.sin(t)*hh/sl]};for(let i=0;i<n;i++){const t=i/n*6.2832;bs.push([x+Math.cos(t)*r,y,z+Math.sin(t)*r])}R.poly(bs,col,id,c,0,tx);
   for(let i=0;i<n;i++)R.poly([bs[i],bs[(i+1)%n],[x,y+hh,z]],col,id,c,0,tx,n>=7?[N(i),N(i+1),N(i+.5)]:undefined)},
  cyl(x,y,z,r,hh,n,col,id,tx){const c=[x,y+hh/2,z],lo=[],hi=[],N=k=>{const t=k/n*6.2832;return[Math.cos(t),0,Math.sin(t)]};for(let i=0;i<n;i++){const t=i/n*6.2832,qx=x+Math.cos(t)*r,qz=z+Math.sin(t)*r;lo.push([qx,y,qz]);hi.push([qx,y+hh,qz])}R.poly(lo,col,id,c,0,tx);R.poly(hi,col,id,c,0,tx);
   for(let i=0;i<n;i++)R.poly([lo[i],lo[(i+1)%n],hi[(i+1)%n],hi[i]],col,id,c,0,tx,n>=7?[N(i),N(i+1),N(i+1),N(i)]:undefined)},
  // ellipsoid inscribed in the same footprint as boxY(x,y,z,sx,sy,sz,yaw): base at y, full sizes sx/sy/sz, turned by yaw
  ell(x,y,z,sx,sy,sz,yaw,col,id,em,tx){const m=Math.max(sx,sy,sz),dx=x-cx,dy=y+sy/2-cy,dz=z-cz,d2=dx*dx+dy*dy+dz*dz,S=BK?EH:m*m>d2*.05?EX:m*m>d2*.01?EH:EL,o=slot(S),a=S.a;
   a[o]=x;a[o+1]=y;a[o+2]=z;a[o+3]=sx;a[o+4]=sy;a[o+5]=sz;a[o+6]=yaw||0;a[o+7]=col[0];a[o+8]=col[1];a[o+9]=col[2];a[o+10]=id;a[o+11]=tx||0;a[o+12]=em?1:0;a[o+13]=R.spec},
  ball(x,y,z,r,col,id,em,tx){R.ell(x,y-r,z,2*r,2*r,2*r,0,col,id,em,tx)},
  // tapered capsule from point p (radius ra) to point q (radius rb): two spheres joined by their tangent cone. rb near 0 = rounded horn/cone.
  cap(p,q,ra,rb,col,id,em,tx){const m=Math.max(ra,rb)*2,dx=(p[0]+q[0])/2-cx,dy=(p[1]+q[1])/2-cy,dz=(p[2]+q[2])/2-cz,d2=dx*dx+dy*dy+dz*dz,S=BK?CH:m*m>d2*.035?CX:m*m>d2*.0064?CH:CL,o=slot(S),a=S.a;
   a[o]=p[0];a[o+1]=p[1];a[o+2]=p[2];a[o+3]=ra;a[o+4]=q[0];a[o+5]=q[1];a[o+6]=q[2];a[o+7]=rb;a[o+8]=col[0];a[o+9]=col[1];a[o+10]=col[2];a[o+11]=id;a[o+12]=tx||0;a[o+13]=em?1:0;a[o+14]=R.spec},
  // smooth tube through points P with radii rs (necks, tails, rails): consecutive capsules share their joint spheres
  chain(P,rs,col,id,em,tx){for(let i=0;i<P.length-1;i++)R.cap(P[i],P[i+1],rs[i],rs[i+1],col,id,em,tx)},
  shatter(x,y,z,sx,sy,sz,col,n,pw){for(let i=0;i<n;i++){const r=()=>Math.random()-.5,px_=x+r()*sx,py=y+r()*sy,pz=z+r()*sz,s=.3+Math.random()*.4,dx=px_-x,dy=py-y,dz=pz-z,l=Math.hypot(dx,dy,dz)||1;
   sh.push({p:[px_,py,pz],v:[dx/l*pw*(.5+Math.random()),Math.abs(dy/l)*pw+pw*.8*Math.random(),dz/l*pw*(.5+Math.random())],a:[Math.random()*6,Math.random()*6],w:[r()*.4,r()*.4],t:90+(Math.random()*30|0),c:col,
    l:[[0,0,0],[r()*sx*s*2,r()*sy*s*2,r()*sz*s*2],[r()*sx*s*2,r()*sy*s*2,r()*sz*s*2]]})}},
  drawShards(){sh=sh.filter(s=>--s.t>0);sh.forEach((s,k)=>{s.v[1]-=.012;for(let i=0;i<3;i++)s.p[i]+=s.v[i];if(s.p[1]<=0){s.p[1]=0;s.v[1]*=-.4;s.v[0]*=.8;s.v[2]*=.8;s.w[0]*=.7;s.w[1]*=.7}s.a[0]+=s.w[0];s.a[1]+=s.w[1];
   const ca=Math.cos(s.a[0]),sa=Math.sin(s.a[0]),cb=Math.cos(s.a[1]),sb=Math.sin(s.a[1]);R.poly(s.l.map(q=>{const y=q[1]*ca-q[2]*sa,z0=q[1]*sa+q[2]*ca,x=q[0]*cb+z0*sb,z=-q[0]*sb+z0*cb;return[s.p[0]+x,s.p[1]+y,s.p[2]+z]}),s.c,900+(k%60))})},
  vis(x,z,r){const dx=x-cx,dz=z-cz;if(dx*dx+dz*dz<r*r)return true;const f=dx*sw+dz*cw,l=dx*cw-dz*sw;return f>-r&&Math.abs(l)<=(f+r)*(w/2/F)*1.2+r},
  proj(p){const x=p[0]-cx,y=p[1]-cy,z=p[2]-cz,x1=x*cw-z*sw,z1=x*sw+z*cw,y1=y*cp+z1*sp,z2=-y*sp+z1*cp;return z2<.1?null:[(w/2+x1/z2*F)*W/w,(h/2-y1/z2*F)*H/h,z2]},
  flush(o){if(OFF&&g){AQT=0;R.offscreen=1;return}R.offscreen=0;aqTick();if(R.sun){const l=Math.hypot(...R.sun)||1;LT=R.sun.map(v=>v/l)}else LT=LT0;if(R.wind)fxp.wind=R.wind;
   const T=[1,0,0,-cx,0,1,0,-cy,0,0,1,-cz,0,0,0,1],Ry=[cw,0,-sw,0,0,1,0,0,sw,0,cw,0,0,0,0,1],Rx=[1,0,0,0,0,cp,sp,0,0,-sp,cp,0,0,0,0,1],k1=(FR+NR)/(FR-NR),k2=-2*FR*NR/(FR-NR),
    Pm=[2*F/w,0,0,0,0,2*F/h,0,0,0,0,k1,k2,0,0,1,0],VPr=mul(Pm,mul(Rx,mul(Ry,T))),TAA=!!(R.fx&&R.fx.taa)&&!(LV&&LV.taa===0),hal=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r},ji=(fN%8)+1,
    JX=TAA?(hal(ji,2)-.5)*2/w:0,JY=TAA?(hal(ji,3)-.5)*2/h:0,PmJ=TAA?[2*F/w,0,JX,0,0,2*F/h,JY,0,0,0,k1,k2,0,0,1,0]:Pm,VP=tp(TAA?mul(PmJ,mul(Rx,mul(Ry,T))):VPr);
   // occlusion cut-out (GL_OCC): where the followed character is on screen, how big, and the depth limits
   OCC.fill(0);{const f=R.focus;if(f&&f.length>=3&&R.occ!==0){const r=VPr,pj=(x,y,z)=>{const X=r[0]*x+r[1]*y+r[2]*z+r[3],Y=r[4]*x+r[5]*y+r[6]*z+r[7],Z=r[8]*x+r[9]*y+r[10]*z+r[11],W=r[12]*x+r[13]*y+r[14]*z+r[15];return W>.05?[(X/W*.5+.5)*w,(Y/W*.5+.5)*h,Z/W*.5+.5]:null},
     sc=f[3]||1,c=pj(f[0],f[1],f[2]),dx=f[0]-cx,dy=f[1]-cy,dz=f[2]-cz,ds=Math.hypot(dx,dy,dz),m=Math.min(f[4]>0?f[4]+.4:.5*sc,ds*.6),k=ds>1e-3?1-m/ds:0,fw=[cp*sw,-sp,cp*cw],
     th=pj(cx+dx*k,cy+dy*k,cz+dz*k),ex=pj(f[0]+cw*.85*sc,f[1],f[2]-sw*.85*sc),ey=pj(f[0]+sp*sw*1.25*sc,f[1]+cp*1.25*sc,f[2]+sp*cw*1.25*sc),n0=pj(cx+fw[0]*.2,cy+fw[1]*.2,cz+fw[2]*.2),n1=pj(cx+fw[0]*.34,cy+fw[1]*.34,cz+fw[2]*.34);
     if(c&&th&&ex&&ey&&n0&&n1){OCC[0]=c[0];OCC[1]=c[1];OCC[2]=Math.min(h*.45,Math.max(h*.05,Math.hypot(ex[0]-c[0],ex[1]-c[1])));OCC[3]=Math.min(h*.5,Math.max(h*.07,Math.hypot(ey[0]-c[0],ey[1]-c[1])));
      OCC[4]=th[2];OCC[5]=R.occ===undefined?1:+R.occ;OCC[6]=n0[2];OCC[7]=n1[2]}}}
   gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,vb.subarray(0,vn*STR),gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,ivbo);gl.bufferData(gl.ARRAY_BUFFER,ib2.subarray(0,inn*14),gl.DYNAMIC_DRAW);
   RS.forEach(S=>{if(S.n){gl.bindBuffer(gl.ARRAY_BUFFER,S.ib);gl.bufferData(gl.ARRAY_BUFFER,S.a.subarray(0,S.n*S.st),gl.DYNAMIC_DRAW)}});
   const drawRS=L=>L.forEach(S=>{if(S.n){gl.bindVertexArray(S.va);gl.drawArraysInstanced(gl.TRIANGLES,0,S.vc,S.n)}});
   // baked tiles: kind 0 = triangles, 1 = boxes and ellipsoids (instanced program), 2 = capsules
   const drawB=k=>{for(const B of BQ){if(k===0&&B.vc){gl.bindVertexArray(B.vao);gl.drawArrays(gl.TRIANGLES,0,B.vc)}if(k===1){if(B.bc){gl.bindVertexArray(B.vaoI);gl.drawArraysInstanced(gl.TRIANGLES,0,36,B.bc)}for(const q of B.rs)if(q.e){gl.bindVertexArray(q.va);gl.drawArraysInstanced(gl.TRIANGLES,0,q.vc,q.n)}}if(k===2)for(const q of B.rs)if(!q.e){gl.bindVertexArray(q.va);gl.drawArraysInstanced(gl.TRIANGLES,0,q.vc,q.n)}}};
   gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
   let LVP=new Array(16).fill(0);LVP[0]=LVP[5]=LVP[10]=LVP[15]=1;
   const useIBL=!!(R.fx&&R.fx.ibl>0);if(useIBL){const I=iblInit(),P=probeP||[cx+sw*3,Math.max(1,cy),cz+cw*3],sig=BQ.map(B=>B.key).join(',')+'|'+P.map(v=>v.toFixed(1))+'|'+LT.map(v=>v.toFixed(2))+'|'+sk.join();
    if(I.cool>0)I.cool--;if((sig!==I.sig&&I.cool<=0)||probeForce){if(!probeP)probeP=P;captureEnv(probeP,drawB);I.sig=sig;I.cool=30;probeForce=0}}
   const useCSM=!!(R.fx&&R.shadow&&R.fx.csm!==0)&&!(LV&&LV.csm===0);
   if(R.shadow){const ext=R.shadowR,fx=sw,fz=cw,foc=[cx+fx*ext*.5,0,cz+fz*ext*.5],dist=ext*2,eye=[foc[0]+LT[0]*dist,foc[1]+LT[1]*dist,foc[2]+LT[2]*dist],f=[-LT[0],-LT[1],-LT[2]],up0=Math.abs(f[1])>.99?[1,0,0]:[0,1,0];
    const cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],nm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)},dt=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],rt=nm(cr(f,up0)),up=cr(rt,f),zn=1,zf=dist*2,kk=2/(zf-zn);
    LVP=tp([rt[0]/ext,rt[1]/ext,rt[2]/ext,-dt(rt,eye)/ext,up[0]/ext,up[1]/ext,up[2]/ext,-dt(up,eye)/ext,f[0]*kk,f[1]*kk,f[2]*kk,(-dt(f,eye)-zn)*kk-1,0,0,0,1]);
    fN++;const shPass=(fb,sz,M)=>{gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,sz,sz);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);frameUBO(VP,M,w,h,R.t);gl.useProgram(pS);gl.uniformMatrix4fv(U(pS,'uLVP'),false,M);gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,vn);drawB(0);gl.useProgram(pSI);gl.uniformMatrix4fv(U(pSI,'uLVP'),false,M);gl.bindVertexArray(vaoI);if(inn)gl.drawArraysInstanced(gl.TRIANGLES,0,36,inn);drawRS([EH,EL,EX]);drawB(1);
     gl.useProgram(pSC);gl.uniformMatrix4fv(U(pSC,'uLVP'),false,M);drawRS([CH,CL,CX]);drawB(2);drawK(1)};
    if(useCSM){const C=fitCascades(Math.min(R.shadowR*2.2,180));for(let i=0;i<NCS;i++){if(C.M[i].skip){C.M[i].skip=0;continue}shPass(C.fb[i],SMC,C.M[i])}}else shPass(fS,SM,LVP)}
   gl.bindFramebuffer(gl.FRAMEBUFFER,fG);gl.viewport(0,0,w,h);gl.clearBufferfv(gl.COLOR,0,[0,0,0,0]);gl.clearBufferuiv(gl.COLOR,1,[0,0,0,0]);gl.clearBufferfv(gl.DEPTH,0,[1]);
   if(!R.shadow){fN++}frameUBO(VP,LVP,w,h,R.t);gl.useProgram(pG);gl.uniformMatrix4fv(U(pG,'uVP'),false,VP);gl.uniform1f(U(pG,'uSnap'),R.snap);gl.uniform2f(U(pG,'uRes2'),w,h);gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,vn);drawB(0);
   gl.useProgram(pGI);gl.uniformMatrix4fv(U(pGI,'uVP'),false,VP);gl.uniform1f(U(pGI,'uSnap'),R.snap);gl.uniform2f(U(pGI,'uRes2'),w,h);gl.bindVertexArray(vaoI);if(inn)gl.drawArraysInstanced(gl.TRIANGLES,0,36,inn);drawRS([EH,EL,EX]);drawB(1);
   gl.useProgram(pGC);gl.uniformMatrix4fv(U(pGC,'uVP'),false,VP);gl.uniform1f(U(pGC,'uSnap'),R.snap);gl.uniform2f(U(pGC,'uRes2'),w,h);drawRS([CH,CL,CX]);drawB(2);drawK(0);
   const rn=RS.reduce((a,S)=>a+S.n,0),rd=RS.filter(S=>S.n).length;
   const bt=BQ.reduce((a,B)=>a+B.tris,0),bd=BQ.reduce((a,B)=>a+(B.vc?1:0)+(B.bc?1:0)+B.rs.length,0);R.stats={tris:Math.round(vn/3+inn*12+RS.reduce((a,S)=>a+S.n*S.vc/3,0)),bakedTris:bt,bakedTiles:BQ.length,boxes:inn,round:rn,draws:((R.shadow?4+rd:2)+rd+1)+bd*(R.shadow?2:1),lights:lt.length,cascades:useCSM?NCS:0,probes:IB?IB.n:0,skinned:KQ.length,skinVerts:KQ.reduce((a,q)=>a+q.M.vc,0)};
   const FX=R.fx,P=FX?postInit():null,fv=(k,d)=>FX[k]===undefined?d:FX[k];gl.bindFramebuffer(gl.FRAMEBUFFER,FX?P.fL:null);gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.useProgram(pQ);
   [[tA,'uA',0],[tM,'uM',1],[tCI,'uCI',2],[tD,'uD',3],[tS,'uSh',4],[tCG,'uCG',7]].forEach(([t,n,i])=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(U(pQ,n),i)});gl.activeTexture(gl.TEXTURE0+5);gl.bindTexture(gl.TEXTURE_2D_ARRAY,tAt);gl.uniform1i(U(pQ,'uAtlas'),5);
   const u2=(n,a,b)=>gl.uniform2f(U(pQ,n),a,b),u1=(n,a)=>gl.uniform1f(U(pQ,n),a),u3=(n,v)=>gl.uniform3f(U(pQ,n),v[0],v[1],v[2]);
   u2('uRes',w,h);gl.uniform4f(U(pQ,'uCam'),cx,cy,cz,0);gl.uniform4f(U(pQ,'uRot'),cw,sw,cp,sp);u1('uF',F);u2('uAD',R.A,R.D);u1('uFog',R.fog);u1('uHF',R.hfog);u1('uAO',LV&&LV.ao===0?0:R.ao);u1('uTM',R.t);u1('uDS',R.pix);u1('uTh',R.line);
   u1('uShOn',R.shadow?1:0);u1('uQ',R.q565?1:0);u1('uShT',1/SM*1.2);u3('uLT',LT);u3('uSky0',sk[0]);u3('uSky1',sk[1]);u3('uOut',o);gl.uniform1i(U(pQ,'uLN'),Math.min(8,lt.length));gl.uniformMatrix4fv(U(pQ,'uLVP'),false,LVP);
   const lp=LP8.fill(0),lc=LC8.fill(0);for(let i=0;i<Math.min(8,lt.length);i++){const L=lt[i];lp[i*4]=L[0];lp[i*4+1]=L[1];lp[i*4+2]=L[2];lp[i*4+3]=L[6];lc[i*4]=L[3];lc[i*4+1]=L[4];lc[i*4+2]=L[5];lc[i*4+3]=L[7]}gl.uniform4fv(U(pQ,'uLP[0]'),lp);gl.uniform4fv(U(pQ,'uLC[0]'),lc);
   gl.activeTexture(gl.TEXTURE0+8);gl.bindTexture(gl.TEXTURE_2D_ARRAY,useCSM?CS.t:null);gl.uniform1i(U(pQ,'uShA'),8);gl.activeTexture(gl.TEXTURE0);
   gl.uniform4f(U(pQ,'uCSp'),useCSM?CS.sp[0]:0,useCSM?CS.sp[1]:0,useCSM?CS.sp[2]:0,useCSM?1:0);if(useCSM){gl.uniformMatrix4fv(U(pQ,'uCV[0]'),false,CS.MA);gl.uniform3f(U(pQ,'uCTx'),CS.tx[0],CS.tx[1],CS.tx[2]);gl.uniform1f(U(pQ,'uCSz'),SMC)}
   gl.activeTexture(gl.TEXTURE0+9);gl.bindTexture(gl.TEXTURE_CUBE_MAP,useIBL?IB.tP:null);gl.uniform1i(U(pQ,'uEnv'),9);gl.activeTexture(gl.TEXTURE0+10);gl.bindTexture(gl.TEXTURE_2D,useIBL?IB.lut:null);gl.uniform1i(U(pQ,'uBRDF'),10);gl.activeTexture(gl.TEXTURE0);
   gl.uniform4f(U(pQ,'uIbl'),useIBL?Math.min(1,R.fx.ibl):0,useIBL?(R.fx.iblD===undefined?.6:R.fx.iblD):0,EM-1,0);if(useIBL){gl.uniform3fv(U(pQ,'uSH[0]'),IB.sh);const b=probeBox;gl.uniform1f(U(pQ,'uPbBox'),b?1:0);if(b){gl.uniform3f(U(pQ,'uPbMin'),b[0],b[1],b[2]);gl.uniform3f(U(pQ,'uPbMax'),b[3],b[4],b[5]);gl.uniform3f(U(pQ,'uPbPos'),probeP[0],probeP[1],probeP[2])}}
   u1('uHQ',FX?1:0);if(FX){R.stats.lightOverflow=binLights(fv('wet',0)>0);gl.activeTexture(gl.TEXTURE0+6);gl.bindTexture(gl.TEXTURE_2D,tLD);gl.uniform1i(U(pQ,'uLD'),6);gl.activeTexture(gl.TEXTURE0+7);gl.bindTexture(gl.TEXTURE_2D,tCG);gl.uniform1i(U(pQ,'uCG'),7);gl.activeTexture(gl.TEXTURE0+2);gl.bindTexture(gl.TEXTURE_2D,tCI);gl.uniform1i(U(pQ,'uCI'),2);gl.uniform1i(U(pQ,'uTS'),TSZ);gl.uniform1i(U(pQ,'uTY'),TY);gl.uniform1i(U(pQ,'uNZ'),NZ);gl.uniform2f(U(pQ,'uCZ'),ZN,ZK);gl.activeTexture(gl.TEXTURE0);u1('uWet',fv('wet',0));u3('uSunC',fv('sunC',[1,1,1]));u3('uAmbS',fv('ambS',[.6,.7,.9]));u3('uAmbG',fv('ambG',[.45,.4,.35]));u3('uFogC',fv('fogC',sk[1].map(v=>v/255)));u1('uFogD',fv('fogD',.004));u1('uOutA',fv('outline',.5));u1('uCloud',fv('clouds',0));u1('uStar',fv('stars',0));u1('uReal',fv('real',0));u1('uRTm',(R.t||0)/60);u3('uDC',fv('dustC',[.36,.17,.1]))}
   gl.bindVertexArray(qvao);gl.drawArrays(gl.TRIANGLES,0,3);
   // custom forward passes (daynight.js water and the like), after lighting and before particles: they get the scene's depth and lit colour
   if(FWQ.length){const P2=FX?P:null,ctx={gl,VP,w,h,tD,fG,fbo:P2?P2.fL:null,color:P2?P2.tL:null,cam:[cx,cy,cz],sun:LT,sky:sk,sunC:FX?fv('sunC',[1,1,1]):[1,1,1],ambS:FX?fv('ambS',[.6,.7,.9]):[.6,.7,.9],ambG:FX?fv('ambG',[.45,.4,.35]):[.45,.4,.35],A:R.A,D:R.D,fogD:FX?fv('fogD',.004):.004,fogC:FX?fv('fogC',sk[1].map(v=>v/255)):sk[1].map(v=>v/255),t:(R.t||0)/60,near:NR,far:FR,hq:!!FX};
    for(const f of FWQ.splice(0)){if(LV&&(LV.haze===0||LV.refl===0||LV.face===0)&&LV[f.aqk||aqKind(f)]===0)continue;try{f(ctx)}catch(e){console.error(e)}}resetGS();gl.bindFramebuffer(gl.FRAMEBUFFER,FX?P.fL:null);gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.bindVertexArray(null);gl.activeTexture(gl.TEXTURE0)}
   drawParts(VP);
   if(FX){const hx=1/P.hw,hy=1/P.hh;
    // camera reprojection (last frame's camera, unjittered): shared by TAA and motion blur; skipped on cuts
    const cam=[cx,cy,cz,Math.atan2(sw,cw),Math.atan2(sp,cp)],cut=!pCam||Math.hypot(cam[0]-pCam[0],cam[1]-pCam[1],cam[2]-pCam[2])>6||Math.abs(Math.atan2(Math.sin(cam[3]-pCam[3]),Math.cos(cam[3]-pCam[3])))>.35||Math.abs(cam[4]-pCam[4])>.3;
    const iv=inv4(VPr),rep=pVP&&iv&&!cut?tp(mul(pVP,iv)):null;pVP=VPr;pCam=cam;let SRC=P.tL;
    if(TAA){const T=taaInit(),d=T.i^1;pass(T.f[d],w,h,T.p,[[P.tL,'uC'],[T.t[T.i],'uH'],[tD,'uD']],p=>{gl.uniformMatrix4fv(Uc(p,'uRep'),false,rep||[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);gl.uniform2f(Uc(p,'uPx'),1/w,1/h);gl.uniform1f(Uc(p,'uFirst'),rep&&T.ok?0:1)});T.i=d;T.ok=1;SRC=T.t[d]}else if(TT)TT.ok=0;
    pass(P.fH0,P.hw,P.hh,P.pD,[[SRC,'uT']],p=>{gl.uniform2f(Uc(p,'uPx'),1/w,1/h);gl.uniform1f(Uc(p,'uThr'),0)});
    pass(P.fH1,P.hw,P.hh,P.pB,[[P.tH0,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),1.4*hx,0));pass(P.fH0,P.hw,P.hh,P.pB,[[P.tH1,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),0,1.4*hy));
    pass(P.fQ0,P.qw,P.qh,P.pD,[[P.tH0,'uT']],p=>{gl.uniform2f(Uc(p,'uPx'),hx,hy);gl.uniform1f(Uc(p,'uThr'),fv('thr',.85))});
    for(let k=0;k<2;k++){pass(P.fQ1,P.qw,P.qh,P.pB,[[P.tQ0,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),1.6/P.qw,0));pass(P.fQ0,P.qw,P.qh,P.pB,[[P.tQ1,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),0,1.6/P.qh))}
    let hasR=0;const ry=fv('rays',0);if(ry>0){const d=[LT[0]*500,LT[1]*500,LT[2]*500],x1=d[0]*cw-d[2]*sw,z1=d[0]*sw+d[2]*cw,y1=d[1]*cp+z1*sp,z2=-d[1]*sp+z1*cp;
     if(z2>1){const su=(w/2+x1/z2*F)/w,sv=1-(h/2-y1/z2*F)/h;if(su>-.4&&su<1.4&&sv>-.4&&sv<1.4){hasR=1;pass(P.fH1,P.hw,P.hh,P.pR,[[tD,'uD']],p=>gl.uniform2f(Uc(p,'uSun'),su,sv))}}}
    // wider bloom: 1/8 and 1/16 resolution levels; optional anamorphic streaks (long horizontal glints from bright lights)
    pass(P.fE0,P.ew,P.eh,P.pD,[[P.tQ0,'uT']],p=>{gl.uniform2f(Uc(p,'uPx'),1/P.qw,1/P.qh);gl.uniform1f(Uc(p,'uThr'),0)});
    pass(P.fE1,P.ew,P.eh,P.pB,[[P.tE0,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),1.5/P.ew,0));pass(P.fE0,P.ew,P.eh,P.pB,[[P.tE1,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),0,1.5/P.eh));
    pass(P.fX0,P.xw,P.xh,P.pD,[[P.tE0,'uT']],p=>{gl.uniform2f(Uc(p,'uPx'),1/P.ew,1/P.eh);gl.uniform1f(Uc(p,'uThr'),0)});
    pass(P.fX1,P.xw,P.xh,P.pB,[[P.tX0,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),1.5/P.xw,0));pass(P.fX0,P.xw,P.xh,P.pB,[[P.tX1,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),0,1.5/P.xh));
    const stk=fv('streak',0);if(stk>0){pass(P.fK0,P.ew,P.eh,P.pB,[[P.tQ0,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),2/P.ew,0));pass(P.fK1,P.ew,P.eh,P.pB,[[P.tK0,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),6/P.ew,0));pass(P.fK0,P.ew,P.eh,P.pB,[[P.tK1,'uT']],p=>gl.uniform2f(Uc(p,'uDir'),16/P.ew,0))}
    // camera motion blur: map this frame's pixels back through last frame's camera; skipped on cuts
    const mb=rep?fv('mblur',0):0;
    const sC=fv('sunC',[1,1,1]),dof=fv('dof',null),aa=fv('aa',TAA?0:1);
    pass(aa?P.fO:null,w,h,P.pC,[[SRC,'uS'],[P.tH0,'uB'],[P.tQ0,'uQ'],[P.tH1,'uR'],[tD,'uD'],[P.tE0,'uE'],[P.tX0,'uX'],[P.tK0,'uK']],p=>{const f1=(n,v)=>gl.uniform1f(Uc(p,n),v),f3=(n,v)=>gl.uniform3f(Uc(p,n),v[0],v[1],v[2]);
     gl.uniformMatrix4fv(Uc(p,'uRep'),false,rep||[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);const sk=fv('shock',null);gl.uniform4f(Uc(p,'uShk'),sk?sk[0]:0,sk?sk[1]:0,sk?sk[2]:0,sk?sk[3]:0);f1('uMB',mb);f1('uMBn',fv('mbNear',0));f1('uRad',fv('rad',0));f1('uStk',stk);f3('uStkC',fv('streakC',[.45,.7,1.25]));
     f1('uExp',fv('exp',1));f1('uBloom',fv('bloom',.5));f1('uRays',ry);f1('uHasR',hasR);f1('uVig',fv('vig',.3));f1('uGrain',fv('grain',.03));f1('uTime',R.t||0);f1('uSat',fv('sat',1));f1('uCon',fv('con',1));f1('uCA',fv('ca',0));f1('uFade',fv('fade',0));f1('uLens',fv('lens',0));f1('uPix',fv('pix',0)*(w/800));f1('uJit',fv('jit',0));f1('uScan',fv('scan',0));f1('uMono',fv('mono',0));f1('uPulse',fv('pulse',0));f3('uMonoC',fv('monoC',[1,1,1]));
     f3('uRaysC',fv('raysC',sC.map(v=>v*.5)));f3('uLift',fv('lift',[0,0,0]));f3('uGamma',fv('gamma',fv('real',0)?[2.2,2.2,2.2]:[1,1,1]));f3('uGain',fv('gain',[1,1,1]));f3('uTint',fv('tint',[1,1,1]));f3('uFadeC',fv('fadeC',[0,0,0]));f3('uDof',dof||[0,1,0]);gl.uniform2f(Uc(p,'uRes'),w,h);f1('uSharp',AQ?fv('sharp',AF<.99?.5:TAA?.25:0):0)});
    if(aa)pass(null,w,h,P.pF,[[P.tO,'uT']],p=>gl.uniform2f(Uc(p,'uPx'),1/w,1/h))}else{pVP=null;pCam=null}
   if(!g)return;g.imageSmoothingEnabled=!!AQ&&w<g.canvas.width-1;if(g.imageSmoothingEnabled)g.imageSmoothingQuality='high';g.drawImage(cvs,0,0,W,H);if(GFX.stats){const t=R.stats;g.fillStyle='rgba(0,0,0,.6)';g.fillRect(4,4,330,18);g.fillStyle='#5dffa0';g.font='11px monospace';g.textAlign='left';g.fillText(GFX.label()+(AQ?' L'+AQ.lvl+' '+Math.round(AQ.fps)+'fps':'')+' '+w+'x'+h+' · tris '+(t.tris|0)+' · inst '+t.boxes+'+'+t.round+' · fx '+(t.parts||0)+' · draws '+t.draws,8,17)}}};

 // ---- Auto quality: resize the screen-sized targets in place (texImage2D on the same textures keeps every framebuffer that holds them), the
 //      light clusters, the focal length, the post chain and the TAA history; programs, meshes, baked geometry and textures stay as they are
 // ---- while the game is scrolled out of sight (the page is being read) the GPU rests: the game keeps running, nothing is drawn until it is back
 let OFF=0;if(g&&g.canvas&&typeof IntersectionObserver!=='undefined')try{new IntersectionObserver(es=>{for(const e of es)OFF=e.isIntersecting?0:1},{threshold:0}).observe(g.canvas)}catch(e){}
 let AQN=0;const re2=(t,ifmt,fmt,type,tw,th)=>{gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,ifmt,tw,th,0,fmt,type,null)};
 R.resize=(nw,nh)=>{nw=Math.max(16,Math.round(nw));nh=Math.max(16,Math.round(nh));if(nw===w&&nh===h)return false;w=nw;h=nh;cvs.width=w;cvs.height=h;gl.activeTexture(gl.TEXTURE0+15);
  re2(tA,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,w,h);re2(tM,gl.RGBA16UI,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,w,h);re2(tD,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,w,h);
  TX=Math.ceil(w/TSZ);TY=Math.ceil(h/TSZ);NC=TX*TY*NZ;CGd=new Uint32Array(NC);CCn=new Uint16Array(NC);re2(tCG,gl.R32UI,gl.RED_INTEGER,gl.UNSIGNED_INT,TX,TY*NZ);
  F0=h*.95;F=F0*(R.zoom||1);
  if(PO){const P=PO,H16=(t,a,b)=>re2(t,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,a,b);P.hw=Math.max(1,w>>1);P.hh=Math.max(1,h>>1);P.qw=Math.max(1,w>>2);P.qh=Math.max(1,h>>2);P.ew=Math.max(1,w>>3);P.eh=Math.max(1,h>>3);P.xw=Math.max(1,w>>4);P.xh=Math.max(1,h>>4);
   H16(P.tL,w,h);H16(P.tH0,P.hw,P.hh);H16(P.tH1,P.hw,P.hh);H16(P.tQ0,P.qw,P.qh);H16(P.tQ1,P.qw,P.qh);H16(P.tE0,P.ew,P.eh);H16(P.tE1,P.ew,P.eh);H16(P.tX0,P.xw,P.xh);H16(P.tX1,P.xw,P.xh);H16(P.tK0,P.ew,P.eh);H16(P.tK1,P.ew,P.eh);re2(P.tO,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,w,h)}
  if(TT){for(const t of TT.t)re2(t,gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT,w,h);TT.ok=0}pVP=null;pCam=null;
  gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);resetGS();AQN++;return true};
 // the level the game is at, for games that want to drop their own extras too (R.aq.lvl, R.aq.f, and the effect switches)
 R.aq=AQ?Object.assign({lvl:AQ.lvl,fps:0},AQL[AQ.lvl]):null;
 // a test or a settings page can pin a level: R.aqSet(n); R.aqSet(-1) hands it back to the governor
 R.aqSet=n=>{if(!AQ)return;AQ.pin=n>=0?Math.min(AQL.length-1,n|0):undefined;if(AQ.pin!==undefined){AQ.lvl=AQ.pin;aqApply()}};
 function aqApply(){LV=AQL[AQ.lvl];AF=LV.f;R.resize(OW*AF,OH*AF);R.aq=Object.assign({lvl:AQ.lvl,fps:AQ.fps,resized:AQN},LV);GFX.aqNow=R.aq}
 function aqTick(){if(!AQ)return;GFX.aqNow=R.aq;if(!R.fx||AQ.pin!==undefined){AQT=0;return}const now=performance.now();if(AQT&&AQ.feed(now-AQT))aqApply();else if(R.aq)R.aq.fps=AQ.fps;AQT=now}
 return R}
// ======================================================================= skin3d (GPU skinning, glTF)
// skin3d.js — K3: GPU skinning on the CPU side.
// Meshes are built once in a bind pose with up to 4 bone weights per vertex and uploaded with R.skinMesh.
// Each frame only bone transforms are sent, as dual quaternions (R.skinDraw), so elbows, wrists and shoulders keep their volume
// when they bend and twist (no "candy-wrapper" collapse). Morph targets (muscle flex, fist clench, shoulder brace, breath) are
// driven from joint angles. Spring chains give scarves, capes, hair and tails follow-through after fast moves.
// K3.retarget turns any rig3d pose (the joints C3.draw returns) into bone transforms, so a skinned body can perform every rig pose.
(function(){
const V={add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],sc:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 cr:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len:a=>Math.hypot(a[0],a[1],a[2]),nm:a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]},lerp:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]};
// ---- quaternions [x,y,z,w]
const qMul=(a,b)=>[a[3]*b[0]+b[3]*a[0]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]+b[3]*a[1]+a[2]*b[0]-a[0]*b[2],a[3]*b[2]+b[3]*a[2]+a[0]*b[1]-a[1]*b[0],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const qRot=(q,v)=>{const u=[q[0],q[1],q[2]],t=V.sc(V.cr(u,v),2);return V.add(V.add(v,V.sc(t,q[3])),V.cr(u,t))};
const qAxis=(ax,a)=>{const s=Math.sin(a/2),n=V.nm(ax);return[n[0]*s,n[1]*s,n[2]*s,Math.cos(a/2)]};
const qNorm=q=>{const l=Math.hypot(q[0],q[1],q[2],q[3])||1;return[q[0]/l,q[1]/l,q[2]/l,q[3]/l]};
function qFromTo(a,b){a=V.nm(a);b=V.nm(b);const d=V.dot(a,b);if(d<-.99999){let ax=V.cr([1,0,0],a);if(V.len(ax)<1e-4)ax=V.cr([0,1,0],a);return qAxis(ax,Math.PI)}const c=V.cr(a,b);return qNorm([c[0],c[1],c[2],1+d])}
// rotation that takes the bone's bind direction onto its current direction, then rolls it so its bind "forward" points where it should
function aim(bd,bf,cd,cf){const q1=qFromTo(bd,cd);cd=V.nm(cd);const f1=qRot(q1,bf),pf=V.sub(cf,V.sc(cd,V.dot(cf,cd))),p1=V.sub(f1,V.sc(cd,V.dot(f1,cd)));if(V.len(pf)<1e-4||V.len(p1)<1e-4)return q1;
 const a=Math.atan2(V.dot(cd,V.cr(p1,pf)),V.dot(p1,pf));return qMul(qAxis(cd,a),q1)}
// dual quaternion of a skin transform: bind (identity rotation at bindPos) to world (rotation q, joint at pos)
function boneDQ(q,pos,bp,out,i){const r=qRot(q,bp),t=[pos[0]-r[0],pos[1]-r[1],pos[2]-r[2]],d=qMul([t[0],t[1],t[2],0],q),o=i*8;out[o]=q[0];out[o+1]=q[1];out[o+2]=q[2];out[o+3]=q[3];out[o+4]=d[0]*.5;out[o+5]=d[1]*.5;out[o+6]=d[2]*.5;out[o+7]=d[3]*.5}
// ---- mesh builder: non-indexed triangles with colour, material and up to 4 bone weights
function MB(){const P=[],N=[],C=[],A=[],J=[],W=[];return{P,N,C,A,J,W,
 v(p,n,c,a,j,w){P.push(p[0],p[1],p[2]);N.push(n[0],n[1],n[2]);C.push(c[0],c[1],c[2]);A.push(a[0],a[1],a[2],a[3]);J.push(j[0]||0,j[1]||0,j[2]||0,j[3]||0);W.push(w[0]||0,w[1]||0,w[2]||0,w[3]||0)},
 done(nb,T){return{P:new Float32Array(P),N:new Float32Array(N),C:new Float32Array(C),A:new Float32Array(A),J:new Float32Array(J),W:new Float32Array(W),nb,T}}}}
// a skinned tube through rings: rings = [{c:[x,y,z], r:[ry,rz] (half-depth along the frame's u, half-width along w), u, w, j:[b0,b1], k: blend}]
function tube(m,rings,col,mat,seg,cap){seg=seg||10;const ring=R=>{const pts=[];for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a),n=V.nm(V.add(V.sc(R.u,ca/R.r[0]),V.sc(R.w,sa/R.r[1])));pts.push([V.add(R.c,V.add(V.sc(R.u,ca*R.r[0]),V.sc(R.w,sa*R.r[1]))),n])}return pts};
 const W=R=>[R.j,[1-R.k,R.k]];for(let k=0;k<rings.length-1;k++){const A=ring(rings[k]),B=ring(rings[k+1]),[ja,wa]=W(rings[k]),[jb,wb]=W(rings[k+1]);
  for(let i=0;i<seg;i++){const q=[[A[i],ja,wa],[B[i],jb,wb],[B[i+1],jb,wb],[A[i+1],ja,wa]];[[0,1,2],[0,2,3]].forEach(t=>t.forEach(x=>m.v(q[x][0][0],q[x][0][1],col,mat,q[x][1],q[x][2])))}}
 if(cap)[0,rings.length-1].forEach((k,e)=>{const R=rings[k],P=ring(R),[j,w]=W(R),ax=V.nm(V.cr(R.u,R.w)),n=e?ax:V.sc(ax,-1);for(let i=0;i<seg;i++){[R.c,P[i][0],P[i+1][0]].forEach(p=>m.v(p,n,col,mat,j,w))}})}
// ---- spring chain: verlet nodes hanging from an anchor, pulled back toward a rest direction, colliding with spheres
function Chain(n,len){this.n=n;this.len=len;this.p=[];this.o=[];this.init=0}
Chain.prototype.step=function(anchor,rest,dt,o){o=o||{};const g=o.g===undefined?-9.8:o.g,st=o.stiff||.06,dm=o.damp===undefined?.9:o.damp,dir0=V.nm(rest),D=o.dirs?o.dirs.map(V.nm):null;let dir=dir0;dt=Math.min(.05,dt);
 if(!this.init){let p=anchor.slice();for(let i=0;i<=this.n;i++){if(i)p=V.add(p,V.sc(D?D[i-1]||dir0:dir0,this.len));this.p[i]=p.slice();this.o[i]=p.slice()}this.init=1}
 this.p[0]=anchor.slice();for(let i=1;i<=this.n;i++){if(D)dir=D[i-1]||dir0;const p=this.p[i],q=this.o[i],v=V.sc(V.sub(p,q),dm);this.o[i]=p.slice();
  const want=V.add(this.p[i-1],V.sc(dir,this.len)),pull=V.sc(V.sub(want,p),st);this.p[i]=V.add(V.add(p,v),V.add(pull,[(o.wind||[0,0,0])[0]*dt,g*dt*dt,(o.wind||[0,0,0])[2]*dt]))}
 for(let it=0;it<3;it++)for(let i=1;i<=this.n;i++){const a=this.p[i-1],b=this.p[i],d=V.sub(b,a),l=V.len(d)||1e-4;this.p[i]=V.add(a,V.sc(d,this.len/l));
  if(o.col)for(const c of o.col){const e=V.sub(this.p[i],c.c),el=V.len(e);if(el<c.r)this.p[i]=V.add(c.c,V.sc(e,c.r/(el||1e-4)))}if(this.p[i][1]<.02)this.p[i][1]=.02}};
// bones for a chain: each joint aimed at the next node, rolled toward 'fwd'
Chain.prototype.dq=function(out,fwd,bind){for(let i=0;i<this.n;i++){const d=V.sub(this.p[i+1],this.p[i]),q=aim([0,-1,0],[1,0,0],d,fwd||[1,0,0]);boneDQ(q,this.p[i],bind[i],out,i)}return out};
// a chain mesh in its bind pose, hanging along -y from the origin; ribbon (flat, two-sided) or tube
function chainMesh(n,len,o){const m=MB(),sub=o.sub||3,col=o.c,col2=o.c2||col,mat=[o.id||60,o.tx||0,o.em||0,o.sp===undefined?.3:o.sp],bind=[];for(let i=0;i<n;i++)bind.push([0,-i*len,0]);
 const rings=[];for(let k=0;k<=n*sub;k++){const u=k/sub,y=-u*len,b=Math.min(n-1,Math.max(0,Math.floor(u-.5))),f=Math.min(1,Math.max(0,u-.5-b)),t=u/n,w=(o.w0||.2)+((o.w1===undefined?o.w0:o.w1)-(o.w0||.2))*t;
  rings.push({c:[0,y,0],r:[o.ribbon?(o.th||.012):w*.5,w*.5],u:[1,0,0],w:[0,0,1],j:[b,Math.min(n-1,b+1)],k:u<.5?0:f})}
 if(o.ribbon){for(let k=0;k<rings.length-1;k++){const A=rings[k],B=rings[k+1],cc=k%2?col:col2;for(const s of [1,-1]){const n0=[s,0,0],q=[[[0,A.c[1],-A.r[1]],A],[[0,B.c[1],-B.r[1]],B],[[0,B.c[1],B.r[1]],B],[[0,A.c[1],A.r[1]],A]],ord=s>0?[[0,1,2],[0,2,3]]:[[0,2,1],[0,3,2]];
   ord.forEach(t=>t.forEach(x=>{const [p,R]=q[x];m.v([p[0]+s*.004,p[1],p[2]],n0,cc,mat,R.j,[1-R.k,R.k])}))}}}
 else tube(m,rings,col,mat,o.seg||8,1);const M=m.done(n);M.bind=bind;return M}
// ---- the mannequin: a full skinned human body (16 bones) with corrective morphs, retargetable to any rig pose
const BONES=[['pelvis','pelvis','chest',[0,1,0],[1,0,0]],['chest','chest','neck',[0,1,0],[1,0,0]],['neck','neck','head',[0,1,0],[1,0,0]],['head','head',null,[0,1,0],[1,0,0]],
 ['uaL','shL','elL',[0,-1,0],[1,0,0]],['faL','elL','haL',[0,-1,0],[1,0,0]],['hL','haL',null,[0,-1,0],[1,0,0]],['uaR','shR','elR',[0,-1,0],[1,0,0]],['faR','elR','haR',[0,-1,0],[1,0,0]],['hR','haR',null,[0,-1,0],[1,0,0]],
 ['thL','hiL','knL',[0,-1,0],[1,0,0]],['shnL','knL','ftL',[0,-1,0],[1,0,0]],['fL','ftL','toL',[1,0,0],[0,1,0]],['thR','hiR','knR',[0,-1,0],[1,0,0]],['shnR','knR','ftR',[0,-1,0],[1,0,0]],['fR','ftR','toR',[1,0,0],[0,1,0]]];
const BIND={pelvis:[0,.95,0],chest:[0,1.3,0],neck:[0,1.47,0],head:[0,1.58,0],shL:[0,1.42,.19],elL:[0,1.14,.21],haL:[0,.88,.22],shR:[0,1.42,-.19],elR:[0,1.14,-.21],haR:[0,.88,-.22],
 hiL:[0,.92,.1],knL:[0,.51,.1],ftL:[0,.09,.1],toL:[.17,.03,.1],hiR:[0,.92,-.1],knR:[0,.51,-.1],ftR:[0,.09,-.1],toR:[.17,.03,-.1]};
const BI={};BONES.forEach((b,i)=>BI[b[0]]=i);
function body(o){o=o||{};const m=MB(),col=o.c||[176,130,84],c2=o.c2||col,c3=o.c3||[60,40,30],mat=[o.id||61,o.tx||21,o.em||0,o.sp===undefined?.35:o.sp],mat2=[o.id||61,0,o.em||0,.5],T=[];
 const seg=(a,b,ra,rb,ja,jb,cc,mm,n,ext)=>{const A=BIND[a],B=BIND[b],d=V.nm(V.sub(B,A)),u=Math.abs(d[1])>.9?[1,0,0]:[0,1,0],w=V.nm(V.cr(d,u)),u2=V.nm(V.cr(w,d)),rings=[];n=n||6;
  for(let k=-1;k<=n+1;k++){const t=Math.max(-.12,Math.min(1.12,k/n+(ext||0)*(k<0?-1:k>n?1:0))),c=V.lerp(A,B,t),r=(ra+(rb-ra)*Math.max(0,Math.min(1,t)))*(k<0||k>n?.82:1),kk=t<.15?.5-t/.3*.5:t>.85?(t-.85)/.3:0;
   rings.push({c,r:[r,r],u:u2,w,j:t<.15?[ja,ja2(ja)]:t>.85?[ja,jb]:[ja,ja],k:t<.15?Math.max(0,.5-t/.3):t>.85?Math.min(.5,kk):0})}tube(m,rings,cc,mm,10)};
 const PAR={pelvis:0,chest:0,neck:1,head:2,uaL:1,faL:4,hL:5,uaR:1,faR:7,hR:8,thL:0,shnL:10,fL:11,thR:0,shnR:13,fR:14},ja2=j=>PAR[BONES[j][0]];
 // torso (pelvis -> chest -> neck), elliptical; head; limbs; hands and feet
 const torso=[[.86,.15,.17],[.98,.14,.16],[1.1,.13,.15],[1.22,.14,.17],[1.34,.15,.19],[1.42,.14,.18],[1.47,.07,.07]];const tr=[];torso.forEach(([y,d,w])=>{const j=y<1.16?[0,1]:[1,2],k=y<1.16?Math.max(0,(y-1.02)/.28):y>1.44?.5:0;tr.push({c:[0,y,0],r:[d,w],u:[1,0,0],w:[0,0,1],j,k})});tube(m,tr,c2,mat,14,1);
 const hr=[];for(let k=0;k<=8;k++){const a=k/8*Math.PI,y=1.6-Math.cos(a)*.13,r=Math.sin(a)*.1+.005;hr.push({c:[.01,y,0],r:[r*1.05,r*.92],u:[1,0,0],w:[0,0,1],j:[3,3],k:0})}tube(m,hr,col,mat,12);
 seg('neck','head',.055,.05,2,3,col,mat,3);seg('shL','elL',.062,.05,4,5,col,mat);seg('elL','haL',.05,.038,5,6,col,mat);seg('shR','elR',.062,.05,7,8,col,mat);seg('elR','haR',.05,.038,8,9,col,mat);
 seg('hiL','knL',.085,.06,10,11,c2,mat);seg('knL','ftL',.06,.045,11,12,c2,mat);seg('hiR','knR',.085,.06,13,14,c2,mat);seg('knR','ftR',.06,.045,14,15,c2,mat);
 const box=(c,sz,j,cc,mm)=>{const [x,y,z]=c,[a,b,d]=sz;const F=[[[1,0,0],[[a,-b,-d],[a,b,-d],[a,b,d],[a,-b,d]]],[[-1,0,0],[[-a,-b,d],[-a,b,d],[-a,b,-d],[-a,-b,-d]]],[[0,1,0],[[-a,b,-d],[-a,b,d],[a,b,d],[a,b,-d]]],[[0,-1,0],[[-a,-b,d],[-a,-b,-d],[a,-b,-d],[a,-b,d]]],[[0,0,1],[[-a,-b,d],[a,-b,d],[a,b,d],[-a,b,d]]],[[0,0,-1],[[a,-b,-d],[-a,-b,-d],[-a,b,-d],[a,b,-d]]]];
  F.forEach(([n,q])=>[[0,1,2],[0,2,3]].forEach(t=>t.forEach(i=>m.v([x+q[i][0],y+q[i][1],z+q[i][2]],n,cc,mm,[j,j],[1,0]))))};
 box([.012,.8,.22],[.045,.075,.03],6,c3,mat2);box([.012,.8,-.22],[.045,.075,.03],9,c3,mat2);box([.07,.045,.1],[.13,.045,.05],12,c3,mat2);box([.07,.045,-.1],[.13,.045,.05],15,c3,mat2);
 // corrective morph targets, as deltas: 0 flex L, 1 flex R, 2 fists, 3 shoulder brace, 4 breath
 const vc=m.P.length/3;for(let t=0;t<5;t++)T.push(new Float32Array(vc*3));
 for(let i=0;i<vc;i++){const p=[m.P[i*3],m.P[i*3+1],m.P[i*3+2]],n=[m.N[i*3],m.N[i*3+1],m.N[i*3+2]],j=m.J[i*4],w=m.W[i*4];
  if((j===4||j===7)&&p[1]>1.18&&p[1]<1.38&&n[0]>-.2){const k=Math.sin((p[1]-1.18)/.2*Math.PI)*w*.018,t=j===4?0:1;T[t][i*3]=n[0]*k;T[t][i*3+1]=n[1]*k;T[t][i*3+2]=n[2]*k}
  if((j===6||j===9)&&p[1]<.82){T[2][i*3+1]=(.8-p[1])*.45;T[2][i*3]=-.01}
  if(p[1]>1.36&&p[1]<1.5&&Math.abs(p[2])>.05&&Math.abs(p[2])<.2&&(j===1||j===2)){T[3][i*3+1]=.022}
  if((j===1||j===0)&&p[1]>1.1&&p[1]<1.42){T[4][i*3]=n[0]*.012;T[4][i*3+2]=n[2]*.008}}
 const M=m.done(16,T);return M}
// joints from C3.draw's output for the mannequin bones
function joints(J){return{pelvis:J.pelvis,chest:J.spine[2],neck:J.neck,head:J.head,shL:J.sh[0],elL:J.el[0],haL:J.hand[0],shR:J.sh[1],elR:J.el[1],haR:J.hand[1],hiL:J.hip[0],knL:J.kn[0],ftL:J.ft[0],toL:J.toe[0],hiR:J.hip[1],knR:J.kn[1],ftR:J.ft[1],toR:J.toe[1]}}
// retarget: bone dual quaternions plus automatic corrective weights (flex from elbow bend, fists while striking, brace while guarding)
function retarget(J,out,o){o=o||{};const P=joints(J),fw=J.fwd||[1,0,0],up=[0,1,0];
 BONES.forEach(([nm,a,b,bd,bf],i)=>{let cd;if(b)cd=V.sub(P[b],P[a]);else if(nm==='head')cd=V.sub(P.head,P.neck);else cd=nm[0]==='h'?V.sub(P[a],nm==='hL'?P.elL:P.elR):bd;
  const cf=nm==='fL'||nm==='fR'?up:nm==='head'&&J.face?V.nm(J.face):fw,q=aim(bd,bf,cd,cf),bp=BIND[a];boneDQ(q,nm==='head'?P.neck:P[a],nm==='head'?BIND.neck:bp,out,i)});
 const bend=(s,e,h)=>{const u=V.nm(V.sub(P[e],P[s])),f=V.nm(V.sub(P[h],P[e]));return Math.max(0,Math.min(1,(1-V.dot(u,f))*.9))};
 return[bend('shL','elL','haL'),bend('shR','elR','haR'),o.fist===undefined?.6:o.fist,o.brace||0,o.breath===undefined?(Math.sin((o.t||0)*.05)*.5+.5):o.breath,0,0,0]}
// ---- glTF 2.0 loader (.glb or .gltf JSON + buffers): meshes, skins and animations for the GPU skinning path.
// Materials become vertex colour (baseColorFactor, COLOR_0, emissiveFactor); textures are not sampled by this renderer yet.
const CT={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},NC={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},NM={5120:127,5121:255,5122:32767,5123:65535};
function glb(buf){const dv=new DataView(buf);if(dv.getUint32(0,true)!==0x46546C67)throw new Error('not a GLB file');let o=12,json=null,bin=null;
 while(o+8<=buf.byteLength){const len=dv.getUint32(o,true),type=dv.getUint32(o+4,true);if(type===0x4E4F534A)json=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,o+8,len)));else if(type===0x004E4942)bin=buf.slice(o+8,o+8+len);o+=8+len}
 return gltf(json,[bin])}
function gltf(J,bufs){const A=(J.accessors||[]).map(a=>{const bv=J.bufferViews[a.bufferView],T=CT[a.componentType],n=NC[a.type],es=T.BYTES_PER_ELEMENT,st=(bv.byteStride||n*es)/es,off=(bv.byteOffset||0)+(a.byteOffset||0),buf=bufs[bv.buffer||0];
  const src=new T(buf,off,((a.count-1)*st+n)),out=a.normalized?new Float32Array(a.count*n):new T(a.count*n),k=a.normalized?1/NM[a.componentType]:1;for(let i=0;i<a.count;i++)for(let c=0;c<n;c++)out[i*n+c]=src[i*st+c]*k;return out});
 return{J,A,bufs,nodes:J.nodes||[],meshes:J.meshes||[],skins:J.skins||[],anims:J.animations||[],scene:(J.scenes||[{nodes:[0]}])[J.scene||0]}}
const m4=(a,b)=>{const o=new Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s}return o};   // column-major
const trs=(t,q,s)=>{const [x,y,z,w]=q,[sx,sy,sz]=s;return[(1-2*(y*y+z*z))*sx,(2*(x*y+z*w))*sx,(2*(x*z-y*w))*sx,0,(2*(x*y-z*w))*sy,(1-2*(x*x+z*z))*sy,(2*(y*z+x*w))*sy,0,(2*(x*z+y*w))*sz,(2*(y*z-x*w))*sz,(1-2*(x*x+y*y))*sz,0,t[0],t[1],t[2],1]};
function mq(m){const sx=Math.hypot(m[0],m[1],m[2])||1,sy=Math.hypot(m[4],m[5],m[6])||1,sz=Math.hypot(m[8],m[9],m[10])||1,a=m[0]/sx,b=m[4]/sy,c=m[8]/sz,d=m[1]/sx,e=m[5]/sy,f=m[9]/sz,g=m[2]/sx,h=m[6]/sy,k=m[10]/sz,tr=a+e+k;let q;
 if(tr>0){const s=Math.sqrt(tr+1)*2;q=[(h-f)/s,(c-g)/s,(d-b)/s,s/4]}else if(a>e&&a>k){const s=Math.sqrt(1+a-e-k)*2;q=[s/4,(b+d)/s,(c+g)/s,(h-f)/s]}else if(e>k){const s=Math.sqrt(1+e-a-k)*2;q=[(b+d)/s,s/4,(f+h)/s,(c-g)/s]}else{const s=Math.sqrt(1+k-a-e)*2;q=[(c+g)/s,(f+h)/s,s/4,(d-b)/s]}return qNorm(q)}
// one primitive list -> the non-indexed arrays R.skinMesh takes (unskinned meshes get every vertex on joint 0)
function gltfMesh(D,mi,o){o=o||{};const M=D.meshes[mi],m=MB(),U=[];let nb=1,image=null,uvAll=true;
 for(const [pk,pr] of M.primitives.entries()){if(o.prims&&!o.prims.includes(pk))continue;if((pr.mode===undefined?4:pr.mode)!==4)continue;const at=pr.attributes,P=D.A[at.POSITION],N=at.NORMAL!==undefined?D.A[at.NORMAL]:null,CO=at.COLOR_0!==undefined?D.A[at.COLOR_0]:null,cn=CO?NC[D.J.accessors[at.COLOR_0].type]:0,
   JJ=at.JOINTS_0!==undefined?D.A[at.JOINTS_0]:null,WW=at.WEIGHTS_0!==undefined?D.A[at.WEIGHTS_0]:null,mat=(D.J.materials||[])[pr.material]||{},pb=mat.pbrMetallicRoughness||{},bc=pb.baseColorFactor||[1,1,1,1],em=mat.emissiveFactor||[0,0,0],
   I=pr.indices!==undefined?D.A[pr.indices]:null,n=I?I.length:P.length/3,mt=[o.id||62,0,Math.max(em[0],em[1],em[2]),o.sp===undefined?.35:o.sp],UV=at.TEXCOORD_0!==undefined?D.A[at.TEXCOORD_0]:null,ti=pb.baseColorTexture?texImage(D,pb.baseColorTexture.index):null;
  if(!UV)uvAll=false;if(image===null&&ti!==null)image=ti;
  for(let t=0;t<n;t+=3){const ix=[0,1,2].map(k=>I?I[t+k]:t+k);let fn=null;if(!N){const p=ix.map(i=>[P[i*3],P[i*3+1],P[i*3+2]]);fn=V.nm(V.cr(V.sub(p[1],p[0]),V.sub(p[2],p[0])))}
   for(const i of ix){const c=CO?[CO[i*cn]*255*bc[0],CO[i*cn+1]*255*bc[1],CO[i*cn+2]*255*bc[2]]:[bc[0]*255,bc[1]*255,bc[2]*255];const j=JJ?[JJ[i*4],JJ[i*4+1],JJ[i*4+2],JJ[i*4+3]]:[0,0,0,0];if(JJ)nb=Math.max(nb,...j.map(x=>x+1));
    m.v([P[i*3],P[i*3+1],P[i*3+2]],N?[N[i*3],N[i*3+1],N[i*3+2]]:fn,c,mt,j,WW?[WW[i*4],WW[i*4+1],WW[i*4+2],WW[i*4+3]]:[1,0,0,0]);U.push(UV?UV[i*2]:0,UV?UV[i*2+1]:0)}}}
 const out=m.done(nb);out.nb=nb;if(uvAll&&U.length)out.U=new Float32Array(U);out.image=image;return out}
// a mesh split by material (each part keeps one base-colour image)
function gltfParts(D,mi,o){const M=D.meshes[mi],G={};M.primitives.forEach((pr,k)=>{const key=String(pr.material===undefined?-1:pr.material);(G[key]=G[key]||[]).push(k)});return Object.values(G).map(prims=>gltfMesh(D,mi,Object.assign({},o,{prims})))}
const texImage=(D,ti)=>{const T=(D.J.textures||[])[ti];if(!T)return null;const bu=T.extensions&&T.extensions.KHR_texture_basisu;return bu?bu.source:T.source===undefined?null:T.source};
// an image as the renderer's texture source: PNG/JPEG -> ImageBitmap, image/ktx2 -> {ktx2}; base resolves relative URIs
async function gltfImage(D,ii,base){const im=(D.J.images||[])[ii];if(!im)throw new Error('no image '+ii);let bytes,type=im.mimeType||'';
 if(im.bufferView!==undefined){const bv=D.J.bufferViews[im.bufferView];bytes=new Uint8Array(D.bufs[bv.buffer||0],bv.byteOffset||0,bv.byteLength)}
 else{const r=await fetch(new URL(im.uri,base||location.href));bytes=new Uint8Array(await r.arrayBuffer());if(!type)type=/\.ktx2$/i.test(im.uri)?'image/ktx2':/\.jpe?g$/i.test(im.uri)?'image/jpeg':'image/png'}
 if(type==='image/ktx2')return{ktx2:bytes.slice().buffer};return createImageBitmap(new Blob([bytes],{type}))}
// pose: sample animation ai at time t (seconds, looping), walk the node tree, and write one dual quaternion per skin joint (jointWorld x inverseBind)
function gltfPose(D,si,ai,t,out,root){const N=D.nodes,L=N.map(n=>({t:(n.translation||[0,0,0]).slice(),r:(n.rotation||[0,0,0,1]).slice(),s:(n.scale||[1,1,1]).slice(),m:n.matrix}));
 const an=ai>=0?D.anims[ai]:null;if(an){let dur=0;an.samplers.forEach(s=>{const T=D.A[s.input];dur=Math.max(dur,T[T.length-1])});const tt=dur>0?t%dur:0;
  for(const ch of an.channels){const s=an.samplers[ch.sampler],T=D.A[s.input],O=D.A[s.output],path=ch.target.path;if(path==='weights'||ch.target.node===undefined)continue;const n=path==='rotation'?4:3,cs=s.interpolation==='CUBICSPLINE'?3:1;
   let k=0;while(k<T.length-2&&T[k+1]<=tt)k++;const u=s.interpolation==='STEP'||T.length<2?0:cl((tt-T[k])/((T[k+1]-T[k])||1),0,1),g=(i,c)=>O[(i*cs+(cs===3?1:0))*n+c];
   let v=[];for(let c=0;c<n;c++)v.push(T.length<2?g(0,c):g(k,c)+(g(Math.min(k+1,T.length-1),c)-g(k,c))*u);
   if(path==='rotation'&&T.length>1){const a=[0,1,2,3].map(c=>g(k,c)),b=[0,1,2,3].map(c=>g(k+1,c)),d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];v=qNorm(a.map((x,c)=>x+((d<0?-b[c]:b[c])-x)*u))}
   const l=L[ch.target.node];l[path==='translation'?'t':path==='rotation'?'r':'s']=v;l.m=null}}
 const W=new Array(N.length),walk=(i,P)=>{const l=L[i],M=m4(P,l.m||trs(l.t,l.r,l.s));W[i]=M;(N[i].children||[]).forEach(c=>walk(c,M))};
 const R0=root||[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];(D.scene.nodes||[]).forEach(i=>walk(i,R0));N.forEach((n,i)=>{if(!W[i])walk(i,R0)});
 const sk=D.skins[si];if(!sk){out.set([0,0,0,1,0,0,0,0]);return out}const IB=sk.inverseBindMatrices!==undefined?D.A[sk.inverseBindMatrices]:null;
 sk.joints.forEach((ni,j)=>{const ib=IB?Array.from(IB.subarray(j*16,j*16+16)):[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],M=m4(W[ni],ib),q=mq(M),tq=[M[12],M[13],M[14]],d=qMul([tq[0],tq[1],tq[2],0],q),o=j*8;
  out[o]=q[0];out[o+1]=q[1];out[o+2]=q[2];out[o+3]=q[3];out[o+4]=d[0]*.5;out[o+5]=d[1]*.5;out[o+6]=d[2]*.5;out[o+7]=d[3]*.5});return out}
const cl=(v,a,b)=>v<a?a:v>b?b:v;
K3={V,qMul,qRot,qAxis,qFromTo,aim,boneDQ,MB,tube,Chain,chainMesh,body,BONES,BIND,joints,retarget,glb,gltf,gltfMesh,gltfParts,gltfImage,gltfPose,trs,m4};
})();

// ======================================================================= vault (sealed saves)
// vault.js: data that survives damage, borrowing the four ways DNA is kept readable for a long time.
//   Redundancy + error correction  -> saves are sealed with Reed-Solomon parity (GF(256), 16 parity bytes per 255-byte block: up to 8 damaged
//                                     bytes per block are repaired) and interleaved, so a burst of damage is spread thin across blocks.
//   Integrity (the "is this strand intact?" check) -> a CRC-32 of the original text; a copy that fails it is never loaded.
//   Several copies                  -> load() takes every copy it has (server, this browser), newest first, and uses the first that verifies.
//   Dehydration (nothing left to rot) -> pool() hands out reusable objects so hot loops allocate nothing.
// Sealed text looks like "DNA1." + base64. Anything without that prefix is treated as a plain legacy save, so old saves still load.
(function(){
const EXP=new Uint8Array(512),LOG=new Uint8Array(256);{let x=1;for(let i=0;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11d}for(let i=255;i<512;i++)EXP[i]=EXP[i-255]}
const gmul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0,gdiv=(a,b)=>{if(!b)throw new Error('gf div 0');return a?EXP[(LOG[a]+255-LOG[b])%255]:0},gpow=(a,n)=>EXP[((LOG[a]*n)%255+255)%255],ginv=a=>EXP[255-LOG[a]];
const pScale=(p,x)=>p.map(c=>gmul(c,x)),pAdd=(p,q)=>{const r=new Array(Math.max(p.length,q.length)).fill(0);for(let i=0;i<p.length;i++)r[i+r.length-p.length]=p[i];for(let i=0;i<q.length;i++)r[i+r.length-q.length]^=q[i];return r},
 pMul=(p,q)=>{const r=new Array(p.length+q.length-1).fill(0);for(let j=0;j<q.length;j++)for(let i=0;i<p.length;i++)r[i+j]^=gmul(p[i],q[j]);return r},pEval=(p,x)=>{let y=p[0];for(let i=1;i<p.length;i++)y=gmul(y,x)^p[i];return y},
 pDiv=(a,b)=>{const o=a.slice();for(let i=0;i<a.length-(b.length-1);i++){const c=o[i];if(c)for(let j=1;j<b.length;j++)if(b[j])o[i+j]^=gmul(b[j],c)}const s=o.length-(b.length-1);return[o.slice(0,s),o.slice(s)]};
const GEN={},gen=n=>{if(GEN[n])return GEN[n];let g=[1];for(let i=0;i<n;i++)g=pMul(g,[1,gpow(2,i)]);return GEN[n]=g};
function rsEncode(msg,n){const g=gen(n),o=new Array(msg.length+n).fill(0);for(let i=0;i<msg.length;i++)o[i]=msg[i];for(let i=0;i<msg.length;i++){const c=o[i];if(c)for(let j=1;j<g.length;j++)o[i+j]^=gmul(g[j],c)}for(let i=0;i<msg.length;i++)o[i]=msg[i];return o}
// decode one block: syndromes, Berlekamp-Massey error locator, Chien search, Forney magnitudes. Returns [data, fixedCount] or throws.
function rsDecode(msg,n){let m=Array.from(msg);const syn=m2=>{const s=[0];for(let i=0;i<n;i++)s.push(pEval(m2,gpow(2,i)));return s};let S=syn(m);if(Math.max(...S)===0)return[m.slice(0,-n),0];
 let L=[1],old=[1];for(let i=0;i<n;i++){const K=i+1;let d=S[K];for(let j=1;j<L.length;j++)d^=gmul(L[L.length-1-j],S[K-j]);old=old.concat([0]);if(d){if(old.length>L.length){const nl=pScale(old,d);old=pScale(L,ginv(d));L=nl}L=pAdd(L,pScale(old,d))}}
 while(L.length&&L[0]===0)L.shift();const errs=L.length-1;if(errs*2>n)throw new Error('too many errors');
 const Lr=L.slice().reverse(),pos=[];for(let i=0;i<m.length;i++)if(pEval(Lr,gpow(2,i))===0)pos.push(m.length-1-i);if(pos.length!==errs)throw new Error('cannot locate errors');
 const cp=pos.map(p=>m.length-1-p);let el=[1];for(const i of cp)el=pMul(el,pAdd([1],[gpow(2,i),0]));const ev=pDiv(pMul(S.slice().reverse(),el),[1].concat(new Array(el.length).fill(0)))[1].reverse();
 const X=cp.map(c=>gpow(2,-(255-c))),E=new Array(m.length).fill(0);
 X.forEach((Xi,i)=>{const Xinv=ginv(Xi);let lp=1;X.forEach((Xj,j)=>{if(j!==i)lp=gmul(lp,1^gmul(Xinv,Xj))});const y=gmul(Xi,pEval(ev.slice().reverse(),Xinv));if(!lp)throw new Error('cannot correct');E[pos[i]]=gdiv(y,lp)});
 m=pAdd(m,E);S=syn(m);if(Math.max(...S)!==0)throw new Error('could not correct');return[m.slice(0,-n),errs]}
// CRC-32 (IEEE)
const CT=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;CT[n]=c>>>0}
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CT[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
const enc=s=>new TextEncoder().encode(s),dec=b=>new TextDecoder().decode(b);
const b64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s)},unb64=s=>{const t=atob(s),b=new Uint8Array(t.length);for(let i=0;i<t.length;i++)b[i]=t.charCodeAt(i);return b};
const NS=16,BK=255-NS;
// seal: header (magic, length, CRC) + text, cut into 239-byte blocks, 16 parity bytes each, then interleaved
function seal(text){const p=enc(text),h=new Uint8Array(12+p.length),dv=new DataView(h.buffer);h.set([68,78,65,49]);dv.setUint32(4,p.length,true);dv.setUint32(8,crc32(p),true);h.set(p,12);
 const blocks=[];for(let i=0;i<h.length;i+=BK)blocks.push(rsEncode(h.subarray(i,i+BK),NS));const tot=blocks.reduce((a,b)=>a+b.length,0),o=new Uint8Array(tot);let k=0;
 for(let q=0;q<255;q++)for(const b of blocks)if(q<b.length)o[k++]=b[q];return'DNA1.'+b64(o)}
// unseal: {ok, data, fixed (bytes repaired), legacy} -- never throws
function unseal(s){if(typeof s!=='string')return{ok:false,why:'not text'};if(!s.startsWith('DNA1.'))return{ok:true,data:s,fixed:0,legacy:1};
 let raw;try{raw=unb64(s.slice(5).replace(/[^A-Za-z0-9+/=]/g,''))}catch(e){return{ok:false,why:'base64'}}const nb=Math.ceil(raw.length/255),last=raw.length-255*(nb-1);if(nb<1||last<=NS)return{ok:false,why:'length'};
 const lens=Array.from({length:nb},(_,i)=>i<nb-1?255:last),B=lens.map(l=>new Array(l));let k=0;for(let q=0;q<255;q++)for(let b=0;b<nb;b++)if(q<lens[b])B[b][q]=raw[k++];
 const out=[];let fixed=0;try{for(const b of B){const [d,e]=rsDecode(b,NS);fixed+=e;for(const x of d)out.push(x)}}catch(e){return{ok:false,why:e.message}}
 const h=new Uint8Array(out),dv=new DataView(h.buffer);if(h.length<12||h[0]!==68||h[1]!==78||h[2]!==65||h[3]!==49)return{ok:false,why:'header'};const n=dv.getUint32(4,true),p=h.subarray(12,12+n);
 if(p.length!==n||crc32(p)!==dv.getUint32(8,true))return{ok:false,why:'checksum'};return{ok:true,data:dec(p),fixed}}
// load from several copies: newest first, first one that verifies and parses wins; reports which copy and what was repaired
function load(copies,parse){parse=parse||JSON.parse;const tried=[];for(const c of copies){if(!c||c.data==null)continue;const u=unseal(c.data);if(!u.ok){tried.push((c.from||'copy')+': '+u.why);continue}
  try{return{value:parse(u.data),from:c.from,age:c.age,fixed:u.fixed,legacy:!!u.legacy,tried}}catch(e){tried.push((c.from||'copy')+': unreadable')}}return{value:null,tried}}
// dehydration: a pool of reusable objects for hot loops (nothing is created per frame once it is warm)
function pool(make){const free=[],used=[];return{get(){const o=free.pop()||make();used.push(o);return o},reset(){while(used.length)free.push(used.pop())},get size(){return free.length+used.length}}}
const sha256=async b=>{const d=await crypto.subtle.digest('SHA-256',b);return Array.from(new Uint8Array(d),x=>x.toString(16).padStart(2,'0')).join('')};
const api={seal,unseal,load,crc32,rsEncode,rsDecode,pool,sha256,NS};VAULT=api;
})();

// ======================================================================= matter3d (fluids, swarms, collision world, steering)
// matter3d.js — matter for the SayUp 3D engine (both renderers; no dependencies; one global, M3).
//  M3.Swarm   particles that flow like a liquid and can hold a shape: each one springs toward a target while it is bound,
//             falls, bounces and rolls when it is knocked loose, and keeps its distance from its neighbours. Neighbours are found
//             with a counting-sort spatial hash (no allocation per step); spacing is relaxed in position (like position-based
//             fluids) and velocities are smoothed toward the neighbours' (XSPH viscosity), so a loose swarm pours, pools and
//             sloshes instead of passing through itself. Typed arrays throughout; 2,000 particles step in about a millisecond.
//  M3.World   static collision: axis-aligned boxes in a grid hash. move() walks a capsule (radius, height) through it with
//             sliding, step-up onto low ledges, gravity, ground and ceiling; raycast() finds the first box a ray hits.
//  M3.steer / M3.spin   smooth turning: angular velocity eases toward its goal, so a tap turns a little and holding keeps turning.
// World units are metres, y is up. Angles follow the games' convention: heading a faces (cos a, sin a) in x, z.
const M3=(function(){
const PI=Math.PI,cl=(v,a,b)=>v<a?a:v>b?b:v,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

// ---------------------------------------------------------------- turning
// steer: turn heading s.a toward goal at up to `rate` rad/s; the angular velocity s.av eases in (accel) and slows near the goal
function steer(s,goal,dt,o){o=o||{};const rate=o.rate||9,acc=o.accel||14,gain=o.gain||10;s.av=s.av||0;
 const d=wrap(goal-s.a),want=cl(d*gain,-rate,rate),k=Math.abs(want)<Math.abs(s.av)||want*s.av<0?(o.brake||45):acc;s.av+=(want-s.av)*(1-Math.exp(-k*dt));
 let step=s.av*dt;if(Math.abs(step)>Math.abs(d)&&Math.sign(step)===Math.sign(d)){step=d;s.av*=.5}s.a=wrap(s.a+step);return s.a}
// spin: tank-style turning from an axis -1..1; a short tap gives a small turn, holding ramps up to `rate`, release settles quickly
function spin(s,axis,dt,o){o=o||{};const rate=o.rate||4.2,up=o.up||9,down=o.down||16;s.av=s.av||0;const want=cl(axis,-1,1)*rate;
 s.av+=(want-s.av)*(1-Math.exp(-(axis?up:down)*dt));if(!axis&&Math.abs(s.av)<.02)s.av=0;s.a=wrap(s.a+s.av*dt);return s.a}

// ---------------------------------------------------------------- the static world
class World{
 constructor(cell){this.cell=cell||4;this.B=[];this.G=new Map();this.tag=0}
 // box: [x0,y0,z0,x1,y1,z1]; o.tag lets queries ignore groups (o.solid=false makes a box raycast-only)
 add(b,o){o=o||{};const q={b:[Math.min(b[0],b[3]),Math.min(b[1],b[4]),Math.min(b[2],b[5]),Math.max(b[0],b[3]),Math.max(b[1],b[4]),Math.max(b[2],b[5])],tag:o.tag||0,solid:o.solid!==false,id:this.B.length,on:true,data:o.data};
  this.B.push(q);const c=this.cell,i0=Math.floor(q.b[0]/c),i1=Math.floor(q.b[3]/c),k0=Math.floor(q.b[2]/c),k1=Math.floor(q.b[5]/c);
  for(let i=i0;i<=i1;i++)for(let k=k0;k<=k1;k++){const key=i*73856093^k*19349663;let L=this.G.get(key);if(!L)this.G.set(key,L=[]);L.push(q)}return q}
 clear(){this.B=[];this.G.clear()}
 // boxes whose footprint touches the rectangle (each box once)
 query(x0,z0,x1,z1,out){out=out||[];const c=this.cell,t=++this.tag;for(let i=Math.floor(x0/c);i<=Math.floor(x1/c);i++)for(let k=Math.floor(z0/c);k<=Math.floor(z1/c);k++){const L=this.G.get(i*73856093^k*19349663);if(!L)continue;
  for(const q of L)if(q.on&&q._t!==t){q._t=t;if(q.b[3]>=x0&&q.b[0]<=x1&&q.b[5]>=z0&&q.b[2]<=z1)out.push(q)}}return out}
 // the top of the highest box under a circle at height y (within `reach` above), or `floor`
 ground(x,z,r,y,reach,floor){let g=floor===undefined?-1e9:floor;for(const q of this.query(x-r,z-r,x+r,z+r)){if(!q.solid)continue;const b=q.b;if(b[4]<=y+reach&&b[4]>g&&x+r*.7>b[0]&&x-r*.7<b[3]&&z+r*.7>b[2]&&z-r*.7<b[5])g=b[4]}return g}
 // walk a capsule: p {x,y,z,vy,r,h}; dx,dz this step's horizontal move; o.g gravity (m/s²), o.step ledge height, o.floor
 move(p,dx,dz,dt,o){o=o||{};const r=p.r||.3,h=p.h||1.7,st=o.step===undefined?.32:o.step,fl=o.floor===undefined?0:o.floor,mask=o.mask;
  // horizontal, in sub-steps no longer than half the radius so fast movers cannot tunnel through thin walls
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/(r*.5)));let hit=0;
  for(let s=0;s<n;s++){p.x+=dx/n;p.z+=dz/n;
   for(let it=0;it<2;it++)for(const q of this.query(p.x-r,p.z-r,p.x+r,p.z+r)){if(!q.solid||(mask&&mask(q)))continue;const b=q.b;if(b[4]<=p.y+st||b[1]>=p.y+h)continue;
    const cx=cl(p.x,b[0],b[3]),cz=cl(p.z,b[2],b[5]);let ex=p.x-cx,ez=p.z-cz,d=Math.hypot(ex,ez);
    if(d>=r)continue;hit=1;
    if(d<1e-6){const L=[p.x-b[0],b[3]-p.x,p.z-b[2],b[5]-p.z],m=Math.min(...L);if(m===L[0])p.x=b[0]-r;else if(m===L[1])p.x=b[3]+r;else if(m===L[2])p.z=b[2]-r;else p.z=b[5]+r}
    else{p.x=cx+ex/d*r;p.z=cz+ez/d*r}}}
  // vertical: gravity, ground (stepping up onto anything lower than `step`), ceiling
  p.vy=(p.vy||0)-(o.g===undefined?20:o.g)*dt;let ny=p.y+p.vy*dt;const g=this.ground(p.x,p.z,r,p.y,st,fl);
  if(ny<=g){ny=g;if(p.vy<0)p.vy=0;p.gr=1}else p.gr=ny-g<.04&&p.vy<=0?1:0;
  if(p.vy>0)for(const q of this.query(p.x-r*.7,p.z-r*.7,p.x+r*.7,p.z+r*.7)){if(!q.solid)continue;const b=q.b;if(b[1]>=p.y+h-.01&&b[1]<ny+h){ny=b[1]-h;p.vy=0}}
  p.y=ny;p.hit=hit;return p}
 // first box hit by a ray from o along d (normalised) within maxT: {t, q, n} or null
 raycast(o,d,maxT,filter){const x1=o[0]+d[0]*maxT,z1=o[2]+d[2]*maxT;let best=null;
  for(const q of this.query(Math.min(o[0],x1),Math.min(o[2],z1),Math.max(o[0],x1),Math.max(o[2],z1))){if(filter&&!filter(q))continue;const b=q.b;let t0=0,t1=maxT,ax=-1;
   for(let k=0;k<3;k++){const inv=1/(d[k]||1e-12);let a=(b[k]-o[k])*inv,c=(b[k+3]-o[k])*inv;if(a>c){const w=a;a=c;c=w}if(a>t0){t0=a;ax=k}if(c<t1)t1=c;if(t0>t1)break}
   if(t0<=t1&&t0>=0&&(!best||t0<best.t)){const n=[0,0,0];if(ax>=0)n[ax]=d[ax]>0?-1:1;best={t:t0,q,n}}}return best}
 // can a point see another (nothing solid between)?
 clear2(a,b,filter){const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],L=Math.hypot(d[0],d[1],d[2])||1e-9;const h=this.raycast(a,[d[0]/L,d[1]/L,d[2]/L],L,filter||(q=>q.solid));return!h}
}

// ---------------------------------------------------------------- the swarm
class Swarm{
 constructor(cap,o){o=o||{};this.cap=cap;this.n=0;this.r=o.radius||.03;this.h=this.r*2.1;
  this.p=new Float32Array(cap*3);this.v=new Float32Array(cap*3);this.t=new Float32Array(cap*3);this.q=new Float32Array(cap*3);
  this.bind=new Float32Array(cap);this.grp=new Int16Array(cap);this.col=new Uint8Array(cap);this.age=new Float32Array(cap);this.seed=new Float32Array(cap);this.alive=new Uint8Array(cap);
  this.k=o.stiffness||60;this.damp=o.damping||9;this.g=o.gravity===undefined?9.8:o.gravity;this.drag=o.drag||.6;this.bounce=o.bounce===undefined?.35:o.bounce;this.fric=o.friction===undefined?.75:o.friction;
  this.visc=o.viscosity===undefined?.12:o.viscosity;this.sep=o.separation===undefined?.6:o.separation;this.cohere=o.cohesion||0;this.curl=o.curl||0;this.floor=o.floor||0;this.time=0;
  const T=1<<Math.ceil(Math.log2(Math.max(64,cap*2)));this.TS=T;this.start=new Int32Array(T+1);this.cnt=new Int32Array(T);this.idx=new Int32Array(cap);this.cell=new Int32Array(cap);this.free=[]}
 // add a particle; returns its index (or -1 when full)
 spawn(x,y,z,vx,vy,vz,o){let i=this.free.length?this.free.pop():this.n<this.cap?this.n++:-1;if(i<0)return-1;o=o||{};const j=i*3;
  this.p[j]=x;this.p[j+1]=y;this.p[j+2]=z;this.v[j]=vx||0;this.v[j+1]=vy||0;this.v[j+2]=vz||0;this.t[j]=x;this.t[j+1]=y;this.t[j+2]=z;
  this.bind[i]=o.bind||0;this.grp[i]=o.grp||0;this.col[i]=o.col||0;this.age[i]=0;this.seed[i]=o.seed!==undefined?o.seed:Math.random();this.alive[i]=1;return i}
 kill(i){if(!this.alive[i])return;this.alive[i]=0;this.bind[i]=0;this.free.push(i)}
 target(i,x,y,z){const j=i*3;this.t[j]=x;this.t[j+1]=y;this.t[j+2]=z}
 // knock particles loose: every bound one in group g within radius r of c (or the nearest `count`), flung away from c
 scatter(c,count,speed,o){o=o||{};const L=[];for(let i=0;i<this.n;i++)if(this.alive[i]&&this.bind[i]>0&&(o.grp===undefined||this.grp[i]===o.grp)){const j=i*3,d=Math.hypot(this.p[j]-c[0],this.p[j+1]-c[1],this.p[j+2]-c[2]);L.push([d,i])}
  L.sort((a,b)=>a[0]-b[0]);const out=[];for(let m=0;m<Math.min(count,L.length);m++){const i=L[m][1],j=i*3;let dx=this.p[j]-c[0],dy=this.p[j+1]-c[1]+.4,dz=this.p[j+2]-c[2];const d=Math.hypot(dx,dy,dz)||1;
   const s=speed*(.6+.8*this.seed[i]),dir=o.dir;this.v[j]=dx/d*s+(dir?dir[0]*speed:0);this.v[j+1]=Math.abs(dy/d)*s*.8+speed*.5;this.v[j+2]=dz/d*s+(dir?dir[2]*speed:0);this.bind[i]=0;this.grp[i]=o.to===undefined?-1:o.to;out.push(i)}return out}
 // pull loose particles near c toward it; ones that arrive join group g (bound). Returns how many joined this step.
 absorb(c,radius,g,dt,o){o=o||{};let joined=0;const pull=o.pull||14,take=o.max||1e9,r2=radius*radius;
  for(let i=0;i<this.n&&joined<take;i++){if(!this.alive[i]||this.bind[i]>0||(o.from!==undefined&&this.grp[i]!==o.from))continue;const j=i*3,dx=c[0]-this.p[j],dy=c[1]-this.p[j+1],dz=c[2]-this.p[j+2],d2=dx*dx+dy*dy+dz*dz;
   if(d2>r2)continue;const d=Math.sqrt(d2)||1e-6;if(d<(o.catch||.35)){this.bind[i]=.15;this.grp[i]=g;joined++;continue}
   const a=pull*(1-d/radius*.5)*dt;this.v[j]+=dx/d*a;this.v[j+1]+=dy/d*a+this.g*dt*.9;this.v[j+2]+=dz/d*a}return joined}
 count(g,bound){let n=0;for(let i=0;i<this.n;i++)if(this.alive[i]&&this.grp[i]===g&&(bound===undefined||(bound?this.bind[i]>0:this.bind[i]===0)))n++;return n}
 // one step: springs (bound), gravity (loose), integrate, relax spacing, smooth velocities, collide
 step(dt,world){if(dt<=0)return;this.time+=dt;const n=this.n,p=this.p,v=this.v,t=this.t,q=this.q,B=this.bind,k=this.k,dp=this.damp,g=this.g,fl=this.floor,cu=this.curl,tm=this.time;
  for(let i=0;i<n;i++){if(!this.alive[i])continue;const j=i*3;this.age[i]+=dt;q[j]=p[j];q[j+1]=p[j+1];q[j+2]=p[j+2];
   if(B[i]>0){if(B[i]<1)B[i]=Math.min(1,B[i]+dt*1.6);const b=B[i],kk=k*b,dd=dp*Math.sqrt(b);
    let ax=(t[j]-p[j])*kk-v[j]*dd,ay=(t[j+1]-p[j+1])*kk-v[j+1]*dd,az=(t[j+2]-p[j+2])*kk-v[j+2]*dd;
    if(cu){const s=this.seed[i]*40;ax+=Math.sin(tm*3.1+s+p[j+1]*7)*cu;ay+=Math.sin(tm*2.7+s*1.3+p[j+2]*7)*cu;az+=Math.sin(tm*3.3+s*.7+p[j]*7)*cu}
    v[j]+=ax*dt;v[j+1]+=ay*dt;v[j+2]+=az*dt}
   else{const dr=Math.exp(-this.drag*dt);v[j]*=dr;v[j+1]=v[j+1]*dr-g*dt;v[j+2]*=dr}
   p[j]+=v[j]*dt;p[j+1]+=v[j+1]*dt;p[j+2]+=v[j+2]*dt}
  this.relax(dt);
  // collisions for loose particles: the floor and solid boxes
  const r=this.r;
  for(let i=0;i<n;i++){if(!this.alive[i]||B[i]>0)continue;const j=i*3;let gy=fl;
   if(world){for(const qq of world.query(p[j]-r,p[j+2]-r,p[j]+r,p[j+2]+r)){if(!qq.solid)continue;const b=qq.b;if(p[j]<b[0]||p[j]>b[3]||p[j+2]<b[2]||p[j+2]>b[5])continue;
     if(p[j+1]<b[4]+r&&p[j+1]>b[1]-r){if(q[j+1]>=b[4]-r*.5||p[j+1]>b[4]-.08){gy=Math.max(gy,b[4])}else{// came in from the side: push back out along the shallowest axis
       const L=[p[j]-b[0],b[3]-p[j],p[j+2]-b[2],b[5]-p[j+2]],m=Math.min(...L);if(m===L[0]){p[j]=b[0]-r;v[j]=-Math.abs(v[j])*this.bounce}else if(m===L[1]){p[j]=b[3]+r;v[j]=Math.abs(v[j])*this.bounce}else if(m===L[2]){p[j+2]=b[2]-r;v[j+2]=-Math.abs(v[j+2])*this.bounce}else{p[j+2]=b[5]+r;v[j+2]=Math.abs(v[j+2])*this.bounce}}}}}
   if(p[j+1]<gy+r){p[j+1]=gy+r;if(v[j+1]<0)v[j+1]=-v[j+1]*this.bounce;if(Math.abs(v[j+1])<.25)v[j+1]=0;const f=Math.exp(-this.fric*8*dt);v[j]*=f;v[j+2]*=f}}}
 // neighbour pass: positions pushed apart to a rest spacing, velocities smoothed toward their neighbours (XSPH)
 relax(dt){const n=this.n,p=this.p,v=this.v,h=this.h,ih=1/h,T=this.TS-1,cnt=this.cnt,st=this.start,idx=this.idx,cell=this.cell;if(n<2||(!this.sep&&!this.visc))return;
  cnt.fill(0);for(let i=0;i<n;i++){if(!this.alive[i]){cell[i]=-1;continue}const j=i*3,c=((Math.floor(p[j]*ih)*73856093)^(Math.floor(p[j+1]*ih)*19349663)^(Math.floor(p[j+2]*ih)*83492791))&T;cell[i]=c;cnt[c]++}
  let s=0;for(let c=0;c<=T;c++){st[c]=s;s+=cnt[c]}st[T+1]=s;const fill=cnt;for(let c=0;c<=T;c++)fill[c]=st[c];for(let i=0;i<n;i++)if(cell[i]>=0)idx[fill[cell[i]]++]=i;
  const sep=this.sep,vis=this.visc,coh=this.cohere,h2=h*h,B=this.bind;
  for(let i=0;i<n;i++){if(cell[i]<0)continue;const j=i*3,x=p[j],y=p[j+1],z=p[j+2],gx=Math.floor(x*ih),gy=Math.floor(y*ih),gz=Math.floor(z*ih);let vx=0,vy=0,vz=0,w=0;
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c2=-1;c2<=1;c2++){const c=(((gx+a)*73856093)^((gy+b)*19349663)^((gz+c2)*83492791))&T;for(let m=st[c];m<st[c+1];m++){const o=idx[m];if(o<=i)continue;const k=o*3,dx=p[k]-x,dy=p[k+1]-y,dz=p[k+2]-z,d2=dx*dx+dy*dy+dz*dz;if(d2>=h2*2.6||d2<1e-12)continue;
     const d=Math.sqrt(d2);if(d<h&&sep){const push=(h-d)/d*.5*sep*(B[i]>0&&B[o]>0?.35:1);p[j]-=dx*push;p[j+1]-=dy*push;p[j+2]-=dz*push;p[k]+=dx*push;p[k+1]+=dy*push;p[k+2]+=dz*push}
     else if(coh&&!(B[i]>0)&&!(B[o]>0)){const pull=(d-h)/d*coh*dt;p[j]+=dx*pull;p[j+1]+=dy*pull;p[j+2]+=dz*pull;p[k]-=dx*pull;p[k+1]-=dy*pull;p[k+2]-=dz*pull}
     if(vis&&d<h*1.3){const wv=1-d/(h*1.3);vx+=(v[k]-v[j])*wv;vy+=(v[k+1]-v[j+1])*wv;vz+=(v[k+2]-v[j+2])*wv;w+=wv;v[k]-=(v[k]-v[j])*wv*vis*.5;v[k+1]-=(v[k+1]-v[j+1])*wv*vis*.5;v[k+2]-=(v[k+2]-v[j+2])*wv*vis*.5}}}
   if(w>0){v[j]+=vx*vis*.5;v[j+1]+=vy*vis*.5;v[j+2]+=vz*vis*.5}}}
 // visit every live particle within r of c
 near(c,r,fn){const r2=r*r;for(let i=0;i<this.n;i++){if(!this.alive[i])continue;const j=i*3,dx=this.p[j]-c[0],dy=this.p[j+1]-c[1],dz=this.p[j+2]-c[2];if(dx*dx+dy*dy+dz*dz<=r2)fn(i)}}
}

// ---------------------------------------------------------------- shape samplers: points on a humanoid made of capsules, on a sphere, on text
// A body is a list of segments [a, b, ra, rb] (points and radii). surface() returns n stable placements (segment, along, around)
// so the same particle keeps the same spot on the body while the body moves.
function placements(segs,n,seed){const area=segs.map(s=>{const L=Math.hypot(s[1][0]-s[0][0],s[1][1]-s[0][1],s[1][2]-s[0][2]);return(L+(s[2]+s[3]))*(s[2]+s[3])*PI}),tot=area.reduce((a,b)=>a+b,0),out=[];
 let r=seed||1;const rnd=()=>{r=(r*16807)%2147483647;return r/2147483647};
 for(let k=0;k<n;k++){let u=rnd()*tot,s=0;while(s<segs.length-1&&u>area[s]){u-=area[s];s++}out.push([s,rnd()*1.2-.1,rnd()*PI*2,.75+rnd()*.25])}return out}
// world point for a placement on posed segments
function onSeg(seg,pl,out){const a=seg[0],b=seg[1],t=cl(pl[1],0,1),x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t,r=(seg[2]+(seg[3]-seg[2])*t)*pl[3];
 let dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];const L=Math.hypot(dx,dy,dz)||1e-6;dx/=L;dy/=L;dz/=L;
 // a frame around the segment
 let ux=0,uy=1,uz=0;if(Math.abs(dy)>.9){ux=1;uy=0}let sx=dy*uz-dz*uy,sy=dz*ux-dx*uz,sz=dx*uy-dy*ux;const sl=Math.hypot(sx,sy,sz)||1;sx/=sl;sy/=sl;sz/=sl;const fx=sy*dz-sz*dy,fy=sz*dx-sx*dz,fz=sx*dy-sy*dx;
 const c=Math.cos(pl[2]),s=Math.sin(pl[2]);let ex=0,ey=0,ez=0;
 // capsule ends: placements past 0 or 1 wrap over the end caps
 if(pl[1]<0||pl[1]>1){const e=pl[1]<0?-pl[1]/.1:(pl[1]-1)/.1,k=Math.min(1,e)*PI/2,sg=pl[1]<0?-1:1;ex=dx*Math.sin(k)*sg;ey=dy*Math.sin(k)*sg;ez=dz*Math.sin(k)*sg;const cc=Math.cos(k);
  out[0]=x+(sx*c+fx*s)*r*cc+ex*r;out[1]=y+(sy*c+fy*s)*r*cc+ey*r;out[2]=z+(sz*c+fz*s)*r*cc+ez*r;return out}
 out[0]=x+(sx*c+fx*s)*r;out[1]=y+(sy*c+fy*s)*r;out[2]=z+(sz*c+fz*s)*r;return out}
// points that spell text in a vertical plane (for titles made of particles); needs a 2D canvas
function textPoints(str,n,o){o=o||{};if(typeof document==='undefined')return[];const W=o.w||512,H=o.h||128,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 g.fillStyle='#fff';g.font=o.font||'900 96px "Big Shoulders Display", Impact, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(str,W/2,H/2);const d=g.getImageData(0,0,W,H).data,P=[];
 for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2)if(d[(y*W+x)*4+3]>128)P.push([x/W-.5,.5-y/H]);const out=[];if(!P.length)return out;
 for(let k=0;k<n;k++){const q=P[Math.floor((k*2654435761>>>0)%P.length)];out.push([q[0]*(o.width||6),q[1]*(o.width||6)*H/W])}return out}

return{Swarm,World,steer,spin,wrap,placements,onSeg,textPoints,version:'1.0.0'};
})();


// ======================================================================= API
// ============================================================================================================
// daynight.js API layer: a scene graph, camera, controls, picking, labels, tweens, particles, physics, models
// and saves on top of the Poly3D-GL renderer above (R3GL, with the R3 CPU renderer as a fallback).
//
// World: Y is up, +X is right and +Z points away from a camera at yaw 0 (left-handed, like Unity).
// Angles are radians. Yaw turns right, positive pitch tilts down, roll tips the right side down.
// Colours: '#ff3ea5', '#f3a', 'rgb(255,62,165)', 0xff3ea5, [255,62,165] or a name such as 'pink'.
// ============================================================================================================
const DN = { version: '1.5.0' };

// ---------------------------------------------------------------- small helpers
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
};
const v3 = (v, d) => v === undefined || v === null ? (d || [0, 0, 0]).slice() : typeof v === 'number' ? [v, v, v] : [+v[0] || 0, +v[1] || 0, +v[2] || 0];

const NAMED = {
  white: 0xffffff, black: 0x000000, gray: 0x808080, grey: 0x808080, silver: 0xc0c0c0, red: 0xff3b3b, orange: 0xff7a3d,
  amber: 0xffb02e, gold: 0xf5b73b, yellow: 0xffe14d, lime: 0x9dff3d, green: 0x3dff8a, teal: 0x2ee6c6, cyan: 0x3ff0ff,
  sky: 0x5fb8ff, blue: 0x3d6bff, indigo: 0x5b3dff, violet: 0x8a5cff, purple: 0xa23dff, magenta: 0xff3df0, pink: 0xff3ea5,
  rose: 0xff5d8a, peach: 0xffb89a, brown: 0x8a5a3c, night: 0x0b0618
};
// any colour form -> [r,g,b] 0-255
function color(c, d) {
  if (c === undefined || c === null) return d ? d.slice() : [255, 255, 255];
  if (Array.isArray(c)) return c.length >= 3 && c[0] <= 1 && c[1] <= 1 && c[2] <= 1 && (c[0] % 1 || c[1] % 1 || c[2] % 1)
    ? [c[0] * 255, c[1] * 255, c[2] * 255] : [c[0], c[1], c[2]];
  if (typeof c === 'number') return [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const s = String(c).trim().toLowerCase();
  if (NAMED[s] !== undefined) return color(NAMED[s]);
  if (s[0] === '#') {
    const h = s.slice(1);
    if (h.length === 3 || h.length === 4) return [0, 1, 2].map(i => parseInt(h[i] + h[i], 16));
    return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) || 0);
  }
  const m = s.match(/rgba?\(([^)]+)\)/);
  if (m) return m[1].split(/[\s,\/]+/).slice(0, 3).map(Number);
  return d ? d.slice() : [255, 255, 255];
}
DN.color = color;
DN.V3 = V3;
DN.clamp = clamp;
DN.lerp = lerp;

// seeded random numbers and smooth 2D noise, handy for procedural worlds
DN.random = function (seed) {
  let s = (seed === undefined ? Math.random() * 4294967296 : seed) >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  return r;
};
DN.noise = function (x, y, seed) {
  const h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7 + (seed || 0) * 74.7) * 43758.5453; return v - Math.floor(v); };
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), su), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), su), sv);
};

// Catmull-Rom curve through points: curve.at(t) for 0..1, curve.sample(n) for n+1 evenly spaced points, curve.length
DN.curve = function (points, closed) {
  const P = points.map(p => v3(p)), n = P.length;
  const seg = closed ? n : n - 1;
  const get = i => closed ? P[(i % n + n) % n] : P[clamp(i, 0, n - 1)];
  const at = t => {
    t = clamp(t, 0, 1) * seg; const i = Math.min(Math.floor(t), seg - 1), f = t - i;
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2), f2 = f * f, f3 = f2 * f;
    return [0, 1, 2].map(k => .5 * (2 * p1[k] + (-p0[k] + p2[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * f3));
  };
  // arc-length table so that at(t) can also be walked at an even speed with atLength(u)
  const N = Math.max(16, seg * 24), L = [0]; let prev = at(0);
  for (let i = 1; i <= N; i++) { const q = at(i / N); L.push(L[i - 1] + V3.dist(prev, q)); prev = q; }
  const length = L[N];
  const atLength = u => {
    const d = clamp(u, 0, 1) * length; let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] < d) lo = m; else hi = m; }
    const f = (d - L[lo]) / ((L[hi] - L[lo]) || 1); return at((lo + f) / N);
  };
  const tangent = t => V3.norm(V3.sub(at(Math.min(1, t + 1e-3)), at(Math.max(0, t - 1e-3))));
  const sample = k => { const o = []; for (let i = 0; i <= k; i++) o.push(atLength(i / k)); return o; };
  return { points: P, at, atLength, tangent, sample, length };
};

// ---------------------------------------------------------------- rotation matrices (3 columns: local X, Y, Z axes in world space)
const rY = (v, c, s) => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
const rX = (v, c, s) => [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
const rZ = (v, c, s) => [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]];
function eulerM(p, y, r) {
  const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r);
  const t = v => rY(rX(rZ(v, cr, sr), cp, sp), cy, sy);
  return [...t([1, 0, 0]), ...t([0, 1, 0]), ...t([0, 0, 1])];
}
const mApply = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
const mMul = (a, b) => [...mApply(a, [b[0], b[1], b[2]]), ...mApply(a, [b[3], b[4], b[5]]), ...mApply(a, [b[6], b[7], b[8]])];
const mT = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
// a rotation whose Y axis points along d (used by from/to shapes)
function alignY(d) {
  const y = V3.norm(d), ref = Math.abs(y[1]) < .95 ? [0, 1, 0] : [1, 0, 0];
  const x = V3.norm(V3.cross(ref, y)), z = V3.cross(x, y);
  return [...x, ...y, ...z];
}
// rotation matrix -> quaternion [x,y,z,w]
function mQuat(m) {
  const t = m[0] + m[4] + m[8];
  let x, y, z, w;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (m[5] - m[7]) / s; y = (m[6] - m[2]) / s; z = (m[1] - m[3]) / s; }
  else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; w = (m[5] - m[7]) / s; x = s / 4; y = (m[3] + m[1]) / s; z = (m[6] + m[2]) / s; }
  else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; w = (m[6] - m[2]) / s; x = (m[3] + m[1]) / s; y = s / 4; z = (m[7] + m[5]) / s; }
  else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; w = (m[1] - m[3]) / s; x = (m[6] + m[2]) / s; y = (m[7] + m[5]) / s; z = s / 4; }
  return [x, y, z, w];
}
// yaw/pitch that make a forward (+Z) axis point along d
const aimAngles = d => { const n = V3.norm(d); return { yaw: Math.atan2(n[0], n[2]), pitch: Math.atan2(-n[1], Math.hypot(n[0], n[2])) }; };
DN.math = { eulerM, mApply, mMul, alignY, mQuat, aimAngles };

// ---------------------------------------------------------------- events
class Emitter {
  constructor() { this._ev = {}; }
  on(type, fn) { (this._ev[type] = this._ev[type] || []).push(fn); return this; }
  once(type, fn) { const w = (...a) => { this.off(type, w); fn.apply(this, a); }; return this.on(type, w); }
  off(type, fn) { const l = this._ev[type]; if (l) this._ev[type] = fn ? l.filter(f => f !== fn) : []; return this; }
  emit(type, ...a) { const l = this._ev[type]; if (!l || !l.length) return false; for (const f of l.slice()) { try { f.apply(this, a); } catch (e) { console.error('[daynight]', type, e); } } return true; }
  has(type) { const l = this._ev[type]; return !!(l && l.length); }
}
DN.Emitter = Emitter;

// ---------------------------------------------------------------- scene graph
let NODE_ID = 0;
class Node extends Emitter {
  constructor(o) {
    super(); o = o || {};
    this.type = 'group';
    this.uid = ++NODE_ID;
    this.name = o.name || '';
    this.position = v3(o.position);
    this.rotation = v3(o.rotation);
    if (o.yaw !== undefined) this.rotation[1] = o.yaw;
    if (o.pitch !== undefined) this.rotation[0] = o.pitch;
    if (o.roll !== undefined) this.rotation[2] = o.roll;
    this.scale = o.scale === undefined ? [1, 1, 1] : v3(o.scale);
    this.visible = o.visible !== false;
    this.pickable = o.pickable !== false;
    this.children = [];
    this.parent = null;
    this.data = o.data || {};
    this.body = null;
    this._wp = this.position.slice(); this._wm = eulerM(0, 0, 0); this._ws = [1, 1, 1];
    if (o.on) for (const k in o.on) this.on(k, o.on[k]);
    if (o.update) this.on('update', o.update);
  }
  get x() { return this.position[0]; } set x(v) { this.position[0] = v; }
  get y() { return this.position[1]; } set y(v) { this.position[1] = v; }
  get z() { return this.position[2]; } set z(v) { this.position[2] = v; }
  get pitch() { return this.rotation[0]; } set pitch(v) { this.rotation[0] = v; }
  get yaw() { return this.rotation[1]; } set yaw(v) { this.rotation[1] = v; }
  get roll() { return this.rotation[2]; } set roll(v) { this.rotation[2] = v; }
  get app() { let n = this; while (n.parent) n = n.parent; return n._app || null; }
  add(...nodes) {
    for (const n of nodes) {
      if (!n || n === this) continue;
      if (n.parent) n.parent.remove(n);
      n.parent = this; this.children.push(n);
      const app = this.app; if (app) n.traverse(c => app._attach(c));
    }
    return nodes[0];
  }
  remove(...nodes) {
    for (const n of nodes) {
      const i = this.children.indexOf(n); if (i < 0) continue;
      const app = this.app; if (app) n.traverse(c => app._detach(c));
      this.children.splice(i, 1); n.parent = null;
    }
    return this;
  }
  destroy() { if (this.parent) this.parent.remove(this); this.emit('destroy'); this._ev = {}; }
  set(o) {
    for (const k in o) {
      const v = o[k];
      if (k === 'position' || k === 'rotation' || k === 'scale') this[k] = v3(v);
      else if (k === 'color' && this.material) this.material.color = color(v);
      else if (this.material && k in this.material && k !== 'color') this.material[k] = v;
      else this[k] = v;
    }
    return this;
  }
  traverse(fn) { fn(this); for (const c of this.children.slice()) c.traverse(fn); return this; }
  find(name) { let r = null; this.traverse(n => { if (!r && n !== this && (n.name === name || n.uid === name)) r = n; }); return r; }
  findAll(test) { const r = []; this.traverse(n => { if (n !== this && (typeof test === 'function' ? test(n) : n.name === test)) r.push(n); }); return r; }
  worldPosition() { return this._wp.slice(); }
  // turn so +Z faces a world point (or another node)
  lookAt(t) { const p = t instanceof Node ? t._wp : t, a = aimAngles(V3.sub(p, this._wp)); this.rotation[1] = a.yaw; this.rotation[0] = a.pitch; return this; }
  forward() { return [this._wm[6], this._wm[7], this._wm[8]]; }
  localToWorld(p) { return V3.add(this._wp, mApply(this._wm, [p[0] * this._ws[0], p[1] * this._ws[1], p[2] * this._ws[2]])); }
  _world(pp, pm, ps) {
    const lp = this.position;
    this._wp = pp ? V3.add(pp, mApply(pm, [lp[0] * ps[0], lp[1] * ps[1], lp[2] * ps[2]])) : lp.slice();
    const lm = eulerM(this.rotation[0], this.rotation[1], this.rotation[2]);
    this._wm = pm ? mMul(pm, lm) : lm;
    this._ws = ps ? [ps[0] * this.scale[0], ps[1] * this.scale[1], ps[2] * this.scale[2]] : this.scale.slice();
  }
}
DN.Node = Node;
DN.group = o => new Node(o);

// ---------------------------------------------------------------- materials
// pattern names for the GPU texture atlas; numbers 1-8 are the classic world-space patterns
const PATTERNS = { blocks: 10, speckle: 11, stone: 12, waves: 13, diamond: 14, stripes: 15, tiles: 16, weave: 17, rock: 18, sand: 19, panels: 20, planks: 21, plaster: 22, shingles: 23, bricks: 24 };
DN.patterns = PATTERNS;
class Material {
  constructor(o) {
    o = o || {};
    this.color = color(o.color, [220, 220, 230]);
    this.emissive = +o.emissive || 0;
    this.metalness = o.metalness === undefined ? 0 : +o.metalness;
    this.roughness = o.roughness === undefined ? .6 : +o.roughness;
    this.specular = o.specular === undefined ? .35 : +o.specular;
    this.clearcoat = !!o.clearcoat;
    this.pattern = o.pattern === undefined ? 0 : o.pattern;
    this.outline = o.outline !== false;
  }
  tx() { const p = this.pattern; return typeof p === 'number' ? p : PATTERNS[p] || 0; }
}
DN.Material = Material;

// ---------------------------------------------------------------- shapes
const SHAPES = ['box', 'sphere', 'ellipsoid', 'capsule', 'cylinder', 'cone', 'tube', 'plane', 'mesh', 'model'];
class Mesh extends Node {
  constructor(kind, o) {
    super(o); o = o || {};
    this.type = kind;
    this.material = o.material instanceof Material ? o.material : new Material(o);
    this.size = v3(o.size, [1, 1, 1]);
    if (o.width !== undefined) this.size[0] = o.width;
    if (o.height !== undefined) this.size[1] = o.height;
    if (o.depth !== undefined) this.size[2] = o.depth;
    this.radius = o.radius === undefined ? (kind === 'tube' ? .3 : .5) : o.radius;
    this.radius2 = o.radius2 === undefined ? this.radius : o.radius2;
    this.height = o.height === undefined ? 1 : o.height;
    this.segments = o.segments || 20;
    this.points = o.points ? o.points.map(p => v3(p)) : null;
    this.faces = o.faces || null;
    this.from = o.from ? v3(o.from) : null;
    this.to = o.to ? v3(o.to) : null;
    this.castShadow = o.castShadow !== false;
    if (kind === 'plane' && o.size && o.size.length === 2) this.size = [o.size[0], 0, o.size[1]];
  }
  get color() { return this.material.color; } set color(c) { this.material.color = color(c); }
  get emissive() { return this.material.emissive; } set emissive(v) { this.material.emissive = v; }
  // rough bounding radius in world units, for culling and picking
  bound() {
    const s = Math.max(Math.abs(this._ws[0]), Math.abs(this._ws[1]), Math.abs(this._ws[2]));
    switch (this.type) {
      case 'sphere': return this.radius * s;
      case 'capsule': case 'cylinder': case 'cone':
        if (this.from && this.to) return V3.dist(this.from, this.to) / 2 * s + Math.max(this.radius, this.radius2) * s;
        return Math.hypot(this.height / 2 + (this.type === 'capsule' ? this.radius : 0), this.radius) * s;
      case 'tube': { if (!this.points) return 0; let r = 0; const c = this._center(); for (const p of this.points) r = Math.max(r, V3.dist(p, c)); return (r + this.radius) * s; }
      case 'mesh': { if (!this.faces) return 0; let r = 0; for (const f of this.faces) for (const p of f) r = Math.max(r, V3.len(p)); return r * s; }
      case 'model': return (this._modelR || 1) * s;
      default: return Math.hypot(this.size[0] * this._ws[0], this.size[1] * this._ws[1], this.size[2] * this._ws[2]) / 2;
    }
  }
  _center() { if (!this.points) return [0, 0, 0]; const c = [0, 0, 0]; for (const p of this.points) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } return V3.scale(c, 1 / this.points.length); }
}
DN.Mesh = Mesh;
SHAPES.forEach(k => { if (k !== 'model') DN[k] = o => new Mesh(k, o); });

// ---------------------------------------------------------------- lights, emitters, labels
class Light extends Node {
  constructor(o) { super(o); o = o || {}; this.type = 'light'; this.color = color(o.color, [255, 240, 220]); this.intensity = o.intensity === undefined ? 1.5 : o.intensity; this.range = o.range || 10; this.pickable = false; }
}
DN.Light = Light;
DN.light = o => new Light(o);

class ParticleEmitter extends Node {
  constructor(o) {
    super(o); o = o || {}; this.type = 'emitter'; this.pickable = false;
    this.kind = o.kind || 'spark'; this.rate = o.rate === undefined ? 30 : o.rate; this.active = o.active !== false;
    this.direction = o.direction ? v3(o.direction) : null; this.speed = o.speed; this.size = o.size; this.spread = o.spread; this.tint = o.color ? color(o.color) : null;
    this._acc = 0;
  }
  burst(n) { const a = this.app; if (a) a.burst(this.kind, this._wp, n || 20, this._opts()); return this; }
  _opts() {
    const o = {};
    if (this.direction) o.d = mApply(this._wm, this.direction);
    if (this.speed !== undefined) o.sp = this.speed;
    if (this.size !== undefined) o.sz = this.size;
    if (this.spread !== undefined) o.r = this.spread;
    if (this.tint) o.c = [this.tint[0] / 255, this.tint[1] / 255, this.tint[2] / 255, 1];
    return o;
  }
}
DN.ParticleEmitter = ParticleEmitter;
DN.emitter = o => new ParticleEmitter(o);

class Label extends Node {
  constructor(o) {
    super(typeof o === 'string' ? { text: o } : o); o = typeof o === 'string' ? { text: o } : (o || {});
    this.type = 'label'; this.pickable = false;
    this.el = document.createElement('div');
    this.el.className = 'dn-label' + (o.className ? ' ' + o.className : '');
    if (o.html !== undefined) this.el.innerHTML = o.html; else this.el.textContent = o.text === undefined ? '' : o.text;
    if (o.onClick) { this.el.style.pointerEvents = 'auto'; this.el.style.cursor = 'pointer'; this.el.addEventListener('click', e => o.onClick(e, this)); }
    if (o.style) Object.assign(this.el.style, o.style);
    this.offset = v3(o.offset, [0, 0, 0]);
    this.anchor = o.anchor || 'bottom'; // bottom: the label sits above the point; center: on it
    this.fade = o.fade || null;          // [near, far] distance fade
    this.maxDistance = o.maxDistance || Infinity;
    this.screen = null;
  }
  get text() { return this.el.textContent; } set text(t) { if (this.el.textContent !== String(t)) this.el.textContent = t; }
  set html(h) { this.el.innerHTML = h; }
}
DN.Label = Label;
DN.label = o => new Label(o);

// ---------------------------------------------------------------- glTF models (through skin3d / K3 and GPU skinning)
const modelCache = {};
class Model extends Mesh {
  constructor(src, o) {
    super('model', o); o = o || {};
    this.src = src; this.animation = o.animation === undefined ? 0 : o.animation; this.speed = o.speed === undefined ? 1 : o.speed;
    this.time = 0; this.playing = o.autoplay !== false; this.tint = o.tint ? color(o.tint) : null; this.loadScale = o.scale && typeof o.scale === 'number' ? o.scale : 1;
    this.scale = [1, 1, 1]; this.parts = null; this._modelR = 1;
    this.ready = this._load(src, o).catch(e => { console.error('[daynight] model failed to load:', src, e); this.emit('error', e); throw e; });
    this.ready.catch(() => { });
  }
  async _load(src, o) {
    let buf, base = location.href;
    if (src instanceof ArrayBuffer) buf = src;
    else { base = new URL(src, location.href).href; const key = base; buf = await (modelCache[key] = modelCache[key] || fetch(base).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })); }
    const head = new Uint32Array(buf, 0, 1)[0];
    let D;
    if (head === 0x46546C67) D = K3.glb(buf);
    else {
      const J = JSON.parse(new TextDecoder().decode(buf));
      const bufs = await Promise.all((J.buffers || []).map(b => b.uri && b.uri.startsWith('data:') ? fetch(b.uri).then(r => r.arrayBuffer()) : fetch(new URL(b.uri, base)).then(r => r.arrayBuffer())));
      D = K3.gltf(J, bufs);
    }
    this.gltf = D;
    const k = this.loadScale, parts = [], nodes = D.J.nodes || [];
    // world matrix of every node, so static meshes land where the file puts them
    const W = new Array(nodes.length);
    const walk = (i, M) => { const n = nodes[i]; const L = n.matrix ? n.matrix : K3.trs(n.translation || [0, 0, 0], n.rotation || [0, 0, 0, 1], n.scale || [1, 1, 1]); W[i] = K3.m4(M, L); (n.children || []).forEach(c => walk(c, W[i])); };
    const roots = (D.J.scenes && D.J.scenes[D.J.scene || 0] ? D.J.scenes[D.J.scene || 0].nodes : nodes.map((n, i) => i));
    const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    roots.forEach(i => walk(i, ID));
    let rmax = 0;
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni]; if (n.mesh === undefined) continue;
      const skinned = n.skin !== undefined;
      for (const m of K3.gltfParts(D, n.mesh, { id: 0 })) {
        const M = W[ni] || ID;
        for (let i = 0; i < m.P.length; i += 3) {
          let x = m.P[i], y = m.P[i + 1], z = m.P[i + 2];
          if (!skinned) { const nx = M[0] * x + M[4] * y + M[8] * z + M[12], ny = M[1] * x + M[5] * y + M[9] * z + M[13], nz = M[2] * x + M[6] * y + M[10] * z + M[14]; x = nx; y = ny; z = nz;
            const a = m.N[i], b = m.N[i + 1], c = m.N[i + 2], nn = [M[0] * a + M[4] * b + M[8] * c, M[1] * a + M[5] * b + M[9] * c, M[2] * a + M[6] * b + M[10] * c], l = Math.hypot(...nn) || 1; m.N[i] = nn[0] / l; m.N[i + 1] = nn[1] / l; m.N[i + 2] = nn[2] / l; }
          // glTF is right-handed with +Z toward the viewer: flip Z into daynight's left-handed world
          m.P[i] = x * k; m.P[i + 1] = y * k; m.P[i + 2] = -z * k; m.N[i + 2] = -m.N[i + 2];
          rmax = Math.max(rmax, Math.hypot(m.P[i], m.P[i + 1], m.P[i + 2]));
        }
        // flipping Z mirrors the triangles: swap two vertices of each to keep them facing out
        const st = { P: 3, N: 3, C: 3, A: 4, J: 4, W: 4, U: 2 };
        for (const key in st) { const arr = m[key]; if (!arr) continue; const s = st[key]; for (let t = 0; t < arr.length; t += 3 * s) for (let c = 0; c < s; c++) { const a = arr[t + s + c]; arr[t + s + c] = arr[t + 2 * s + c]; arr[t + 2 * s + c] = a; } }
        const key = 'dnm' + this.uid + '_' + parts.length;
        let tex = null;
        if (m.image !== null && m.image !== undefined && m.U) { try { tex = { key: key + 't', src: await K3.gltfImage(D, m.image, base) }; m.tex = tex.key; } catch (e) { console.warn('[daynight] texture skipped', e); } }
        parts.push({ key, mesh: m, skin: skinned ? n.skin : -1, tex, dq: new Float32Array(Math.max(1, m.nb) * 8) });
      }
    }
    this._modelR = rmax || 1;
    this.parts = parts;
    this.animations = (D.J.animations || []).map((a, i) => a.name || 'animation ' + i);
    const app = this.app; if (app) app._uploadModel(this);
    this.emit('load', this);
    return this;
  }
  play(i) { if (i !== undefined) { this.animation = typeof i === 'string' ? Math.max(0, this.animations.indexOf(i)) : i; this.time = 0; } this.playing = true; return this; }
  stop() { this.playing = false; return this; }
}
DN.Model = Model;
DN.model = (src, o) => new Model(src, o);

// ---------------------------------------------------------------- screens: a video, canvas or image shown on a flat panel (new in 1.3)
// The picture is uploaded once and refreshed from the source: every new video frame, or a canvas at `fps` times a second.
// Its front faces the node's forward direction; it glows like a real screen unless `glow: false`.
class Screen extends Mesh {
  constructor(o) {
    o = o || {}; super('screen', o);
    const w = o.width || 1.6; this.size = [w, o.height || w * 9 / 16, 0];
    this.source = o.source || null; this.brightness = o.brightness === undefined ? 1 : o.brightness;
    this.fps = o.fps || 0; this.glow = o.glow !== false; this.castShadow = false;
    this._tk = null; this._R = null; this._last = -1; this._frame = -1; this._dq = new Float32Array(8);
  }
  get width() { return this.size[0]; } set width(v) { this.size[0] = v; }
  get height() { return this.size[1]; } set height(v) { this.size[1] = v; }
  setSource(src) { this.source = src; this._tk = null; return this; }
  refresh() { this._last = -1; this._frame = -1; return this; }
  bound() { return Math.hypot(this.size[0], this.size[1]) / 2 * Math.max(Math.abs(this._ws[0]), Math.abs(this._ws[1])); }
}
DN.screen = o => new Screen(o);
function quadMesh(w, h, em) {
  const P = [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], U = [0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0], n = 6;
  const N = new Float32Array(n * 3), C = new Float32Array(n * 3).fill(235), A = new Float32Array(n * 4), J = new Float32Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { N[i * 3 + 2] = -1; A.set([190, 0, em, .2], i * 4); W[i * 4] = 1; }
  return { P: new Float32Array(P), N, C, A, J, W, U: new Float32Array(U), nb: 1 };
}

// ---------------------------------------------------------------- tweens
const EASE = {
  linear: t => t,
  inQuad: t => t * t, outQuad: t => t * (2 - t), inOutQuad: t => t < .5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
  inCubic: t => t * t * t, outCubic: t => (--t) * t * t + 1, inOutCubic: t => t < .5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1,
  outQuint: t => 1 + (--t) * t * t * t * t, inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  outElastic: t => t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI) / 3) + 1,
  outBounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; }
};
DN.ease = EASE;
class Tween {
  constructor(target, to, o) {
    o = typeof o === 'number' ? { duration: o } : (o || {});
    this.target = target; this.duration = Math.max(1e-4, o.duration === undefined ? .6 : o.duration); this.delay = o.delay || 0;
    this.ease = typeof o.ease === 'function' ? o.ease : EASE[o.ease || 'outCubic'] || EASE.outCubic;
    this.loop = o.loop || 0; this.yoyo = !!o.yoyo; this.onUpdate = o.onUpdate; this.onComplete = o.onComplete;
    this.t = 0; this.done = false; this.to = to; this.from = null;
    this.promise = new Promise(r => this._resolve = r);
  }
  _start() {
    const cp = v => Array.isArray(v) ? v.slice() : v;
    this.from = {};
    for (const k in this.to) {
      let cur = k === 'color' && this.target.material ? this.target.material.color : this.target[k];
      this.from[k] = cp(cur);
      if (k === 'color') this.to[k] = color(this.to[k]);
    }
  }
  _step(dt) {
    if (this.done) return true;
    if (this.delay > 0) { this.delay -= dt; return false; }
    if (!this.from) this._start();
    this.t += dt; let p = Math.min(1, this.t / this.duration), e = this.ease(p);
    for (const k in this.to) {
      const a = this.from[k], b = this.to[k];
      let v;
      if (Array.isArray(b)) v = b.map((bv, i) => lerp(a[i], bv, e)); else if (typeof b === 'number') v = lerp(a, b, e); else continue;
      if (k === 'color' && this.target.material) this.target.material.color = v; else if (Array.isArray(v) && Array.isArray(this.target[k])) { for (let i = 0; i < v.length; i++) this.target[k][i] = v[i]; } else this.target[k] = v;
    }
    if (this.onUpdate) this.onUpdate(e, this.target);
    if (p >= 1) {
      if (this.loop === true || this.loop > 0) {
        if (this.loop !== true) this.loop--;
        this.t = 0; if (this.yoyo) { const f = this.from; this.from = {}; for (const k in this.to) { this.from[k] = Array.isArray(this.to[k]) ? this.to[k].slice() : this.to[k]; } this.to = f; }
        return false;
      }
      this.done = true; if (this.onComplete) this.onComplete(this.target); this._resolve(this.target); return true;
    }
    return false;
  }
  stop() { this.done = true; this._resolve(this.target); return this; }
  then(a, b) { return this.promise.then(a, b); }
}
DN.Tween = Tween;

// ---------------------------------------------------------------- physics: spheres and boxes with gravity, bounces and friction
class Physics {
  constructor(o) { o = o || {}; this.gravity = v3(o.gravity, [0, -9.8, 0]); this.ground = o.ground === undefined ? 0 : o.ground; this.bodies = []; this.iterations = o.iterations || 2; }
  // node.body = {mass, velocity, restitution, friction, shape:'sphere'|'box', radius, size, static}
  add(node, o) {
    o = o || {};
    const isBox = o.shape ? o.shape === 'box' : (node.type === 'box' || node.type === 'plane');
    const s = node._ws || node.scale;
    node.body = {
      shape: isBox ? 'box' : 'sphere',
      mass: o.static ? 0 : (o.mass === undefined ? 1 : o.mass),
      velocity: v3(o.velocity), restitution: o.restitution === undefined ? .45 : o.restitution, friction: o.friction === undefined ? .4 : o.friction,
      radius: o.radius || (node.radius !== undefined && node.type === 'sphere' ? node.radius * Math.max(s[0], s[1], s[2]) : .5),
      half: o.size ? V3.scale(v3(o.size), .5) : node.size ? [node.size[0] * s[0] / 2, Math.max(.01, node.size[1] * s[1]) / 2, node.size[2] * s[2] / 2] : [.5, .5, .5],
      sleeping: false, still: 0, onGround: false
    };
    if (!this.bodies.includes(node)) this.bodies.push(node);
    return node;
  }
  remove(node) { this.bodies = this.bodies.filter(b => b !== node); node.body = null; }
  impulse(node, v) { const b = node.body; if (!b || !b.mass) return; b.velocity = V3.add(b.velocity, V3.scale(v3(v), 1 / b.mass)); b.sleeping = false; b.still = 0; }
  step(dt) {
    const B = this.bodies.filter(n => n.body && n.parent);
    for (const n of B) {
      const b = n.body; if (!b.mass || b.sleeping) continue;
      b.velocity = V3.add(b.velocity, V3.scale(this.gravity, dt));
      n.position = V3.add(n.position, V3.scale(b.velocity, dt));
      b.onGround = false;
      if (this.ground !== null) {
        const ext = b.shape === 'sphere' ? b.radius : b.half[1];
        if (n.position[1] - ext < this.ground) {
          n.position[1] = this.ground + ext; b.onGround = true;
          if (b.velocity[1] < 0) b.velocity[1] = Math.abs(b.velocity[1]) < 1 ? 0 : -b.velocity[1] * b.restitution;
          const f = Math.max(0, 1 - b.friction * 6 * dt); b.velocity[0] *= f; b.velocity[2] *= f;
        }
      }
    }
    for (let it = 0; it < this.iterations; it++) {
      if (B.length > 40) this._gridPairs(B);   // many bodies: only neighbours in a uniform grid are tested
      else for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) this._pair(B[i], B[j]);
    }
    const W = this.world || (this.app && this.app.world);
    if (W) for (const n of B) this._solid(n, W, dt);
    for (const n of B) {
      const b = n.body; if (!b.mass) continue;
      if (V3.len(b.velocity) < .05 && b.onGround) { if (++b.still > 30) { b.sleeping = true; b.velocity = [0, 0, 0]; } } else b.still = 0;
    }
  }
  _gridPairs(B) {
    let ext = .5; for (const n of B) { const b = n.body; ext = Math.max(ext, b.shape === 'sphere' ? b.radius : Math.max(b.half[0], b.half[1], b.half[2])); }
    const c = Math.min(8, ext * 2), G = new Map(), key = (x, y, z) => x * 73856093 ^ y * 19349663 ^ z * 83492791;
    B.forEach((n, i) => { const p = n.position, k = key(Math.floor(p[0] / c), Math.floor(p[1] / c), Math.floor(p[2] / c)); (G.get(k) || G.set(k, []).get(k)).push(i); });
    B.forEach((n, i) => { const p = n.position, x = Math.floor(p[0] / c), y = Math.floor(p[1] / c), z = Math.floor(p[2] / c);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { const L = G.get(key(x + dx, y + dy, z + dz)); if (L) for (const j of L) if (j > i) this._pair(n, B[j]); } });
  }
  // a body against the solid boxes of a DN.World: pushed out along the shallowest way, bouncing and resting on top
  _solid(n, W, dt) {
    const b = n.body; if (!b.mass || b.sleeping) return; const sph = b.shape === 'sphere', h = sph ? [b.radius, b.radius, b.radius] : b.half, N = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
    const p0 = n.position;
    for (const q of W.query(p0[0] - h[0], p0[2] - h[2], p0[0] + h[0], p0[2] + h[2])) {
      if (!q.solid) continue; const B = q.b, p = n.position; let nrm = null, depth = 0;
      if (sph) {
        const c = [clamp(p[0], B[0], B[3]), clamp(p[1], B[1], B[4]), clamp(p[2], B[2], B[5])], d = V3.sub(p, c), l = V3.len(d); if (l >= b.radius) continue;
        if (l > 1e-6) { nrm = V3.scale(d, 1 / l); depth = b.radius - l; }
        else { const o = [p[0] - B[0], B[3] - p[0], p[1] - B[1], B[4] - p[1], p[2] - B[2], B[5] - p[2]], k = o.indexOf(Math.min(...o)); nrm = N[k]; depth = o[k] + b.radius; }
      } else {
        const o = [p[0] + h[0] - B[0], B[3] - (p[0] - h[0]), p[1] + h[1] - B[1], B[4] - (p[1] - h[1]), p[2] + h[2] - B[2], B[5] - (p[2] - h[2])]; if (o.some(v => v <= 0)) continue;
        const k = o.indexOf(Math.min(...o)); nrm = N[k]; depth = o[k];
      }
      n.position = V3.add(p, V3.scale(nrm, depth)); const vn = V3.dot(b.velocity, nrm);
      if (vn < 0) b.velocity = V3.sub(b.velocity, V3.scale(nrm, vn * (1 + (Math.abs(vn) < 1 ? 0 : b.restitution))));
      if (nrm[1] > .5) { b.onGround = true; const f = Math.max(0, 1 - b.friction * 6 * dt); b.velocity[0] *= f; b.velocity[2] *= f; }
    }
  }
  _pair(A, C) {
    const a = A.body, c = C.body; if (!a.mass && !c.mass) return; if (a.sleeping && c.sleeping) return;
    let nrm = null, depth = 0;
    const pa = A.position, pc = C.position;
    if (a.shape === 'sphere' && c.shape === 'sphere') {
      const d = V3.sub(pc, pa), l = V3.len(d), r = a.radius + c.radius; if (l >= r || l < 1e-6) return; nrm = V3.scale(d, 1 / l); depth = r - l;
    } else if (a.shape === 'box' && c.shape === 'box') {
      const d = V3.sub(pc, pa), o = [0, 1, 2].map(k => a.half[k] + c.half[k] - Math.abs(d[k]));
      if (o[0] <= 0 || o[1] <= 0 || o[2] <= 0) return; const k = o[0] < o[1] ? (o[0] < o[2] ? 0 : 2) : (o[1] < o[2] ? 1 : 2);
      nrm = [0, 0, 0]; nrm[k] = Math.sign(d[k]) || 1; depth = o[k];
    } else {
      const sph = a.shape === 'sphere' ? A : C, box = sph === A ? C : A, sb = sph.body, bb = box.body;
      const q = [0, 1, 2].map(k => clamp(sph.position[k], box.position[k] - bb.half[k], box.position[k] + bb.half[k]));
      const d = V3.sub(sph.position, q), l = V3.len(d); if (l >= sb.radius) return;
      let n1 = l > 1e-6 ? V3.scale(d, 1 / l) : [0, 1, 0]; depth = sb.radius - l;
      nrm = sph === A ? V3.scale(n1, -1) : n1;
    }
    const ia = a.mass ? 1 / a.mass : 0, ic = c.mass ? 1 / c.mass : 0, s = ia + ic; if (!s) return;
    A.position = V3.sub(pa, V3.scale(nrm, depth * ia / s)); C.position = V3.add(pc, V3.scale(nrm, depth * ic / s));
    const rv = V3.dot(V3.sub(c.velocity, a.velocity), nrm); if (rv > 0) return;
    const e = Math.min(a.restitution, c.restitution), j = -(1 + e) * rv / s;
    a.velocity = V3.sub(a.velocity, V3.scale(nrm, j * ia)); c.velocity = V3.add(c.velocity, V3.scale(nrm, j * ic));
    if (nrm[1] < -.5 && a.mass) a.onGround = true; if (nrm[1] > .5 && c.mass) c.onGround = true;
    a.sleeping = c.sleeping = false; a.still = c.still = 0;
  }
}
DN.Physics = Physics;

// ---------------------------------------------------------------- environments (sky, sun, ambient, fog, post effects)
const ENV = {
  neon: { sky: [[12, 5, 30], [104, 30, 100]], sun: [-.35, .55, .6], sunColor: [1.05, .55, .85], ambient: .5, diffuse: .85, ambSky: [.42, .32, .85], ambGround: [.36, .14, .3],
    fog: 140, fogD: .007, fogColor: [.26, .08, .3], outline: [14, 4, 28], fx: { bloom: .7, thr: .78, vig: .45, grain: .02, sat: 1.15, con: 1.1, exp: 1.35, outline: .25, lift: [.015, 0, .035], gain: [1.05, .96, 1.05] } },
  sunset: { sky: [[40, 50, 110], [255, 150, 90]], sun: [-.9, .18, .35], sunColor: [1.6, .85, .45], ambient: .45, diffuse: 1.1, ambSky: [.5, .55, .8], ambGround: [.55, .4, .3],
    fog: 200, fogD: .006, outline: [10, 6, 30], fx: { clouds: .6, bloom: .6, rays: 1, vig: .4, grain: .03, sat: 1.1, con: 1.06, outline: .4, lift: [.03, .015, 0], gain: [1.05, 1, .9] } },
  day: { sky: [[70, 130, 230], [200, 225, 250]], sun: [.4, .85, .3], sunColor: [1.45, 1.35, 1.2], ambient: .5, diffuse: 1, ambSky: [.6, .7, .9], ambGround: [.45, .4, .35],
    fog: 260, fogD: .004, outline: [20, 24, 40], fx: { clouds: .5, bloom: .35, vig: .25, grain: .015, sat: 1.05, con: 1.04, outline: .35 } },
  noir: { sky: [[8, 8, 12], [60, 62, 70]], sun: [.5, .7, -.4], sunColor: [1.1, 1.1, 1.15], ambient: .35, diffuse: 1, ambSky: [.35, .35, .4], ambGround: [.2, .2, .22],
    fog: 90, fogD: .02, outline: [0, 0, 0], fx: { bloom: .4, vig: .55, grain: .05, sat: .2, con: 1.2, outline: .5 } },
  studio: { sky: [[34, 34, 44], [90, 88, 100]], sun: [.5, .8, -.6], sunColor: [1.3, 1.25, 1.2], ambient: .6, diffuse: 1, ambSky: [.7, .7, .75], ambGround: [.4, .38, .36],
    fog: 400, fogD: .002, outline: [10, 10, 16], fx: { bloom: .3, vig: .3, grain: .01, sat: 1, con: 1.02, outline: .3 } },
  space: { sky: [[2, 2, 10], [16, 10, 40]], sun: [.6, .4, .7], sunColor: [1.5, 1.4, 1.3], ambient: .25, diffuse: 1.2, ambSky: [.3, .3, .5], ambGround: [.1, .1, .15],
    fog: 900, fogD: .0005, outline: [0, 0, 6], fx: { stars: 1, bloom: .7, vig: .35, grain: .02, sat: 1.1, con: 1.1, outline: .2 } }
};
DN.environments = ENV;

// ---------------------------------------------------------------- styles for the overlay, injected once per page
let STYLED = false;
function injectStyle() {
  if (STYLED || typeof document === 'undefined') return; STYLED = true;
  const s = document.createElement('style');
  s.textContent = `.dn-stage{position:relative;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;background:#0b0618}
.dn-stage>canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block;outline:none}
.dn-overlay{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.dn-label{position:absolute;left:0;top:0;will-change:transform;white-space:nowrap;font:600 12px/1.25 system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;
 background:rgba(18,8,38,.62);border:1px solid rgba(255,255,255,.16);padding:4px 9px;border-radius:999px;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
 box-shadow:0 4px 18px rgba(0,0,0,.35);text-shadow:0 1px 2px rgba(0,0,0,.5)}
.dn-label.dn-plain{background:none;border:0;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none;padding:0}
.dn-fallback{position:absolute;inset:0;display:grid;place-items:center;color:#cfc6ff;font:14px system-ui;text-align:center;padding:1rem}`;
  document.head.appendChild(s);
}

// ---------------------------------------------------------------- GPU resource tracking, so a resize can rebuild the renderer without leaking
function trackGL(gl) {
  if (gl.__dn) return gl.__dn;
  const T = { gen: [] };
  const wrap = (make, del) => { const f = gl[make].bind(gl); gl[make] = function () { const o = f.apply(null, arguments); if (o) T.gen.push([del, o]); return o; }; };
  [['createTexture', 'deleteTexture'], ['createBuffer', 'deleteBuffer'], ['createFramebuffer', 'deleteFramebuffer'], ['createRenderbuffer', 'deleteRenderbuffer'],
   ['createVertexArray', 'deleteVertexArray'], ['createProgram', 'deleteProgram'], ['createShader', 'deleteShader']].forEach(([a, b]) => { if (gl[a]) wrap(a, b); });
  T.free = () => { for (const [del, o] of T.gen) { try { gl[del](o); } catch (e) { } } T.gen = []; };
  gl.__dn = T; return T;
}

// ---------------------------------------------------------------- the app
const QUALITY = { low: .6, medium: .85, high: 1, ultra: 1.5 };
class App extends Emitter {
  constructor(target, o) {
    super(); o = o || {}; injectStyle();
    this.options = o;
    // the stage: a positioned element that holds the canvas and the label overlay
    let el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) { el = document.createElement('div'); el.style.cssText = 'position:fixed;inset:0'; document.body.appendChild(el); }
    if (el.tagName === 'CANVAS') { const wrap = document.createElement('div'); wrap.style.cssText = `width:${el.clientWidth || el.width}px;height:${el.clientHeight || el.height}px`; el.replaceWith(wrap); wrap.appendChild(el); this.canvas = el; el = wrap; }
    this.el = el; el.classList.add('dn-stage');
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    if (!el.clientHeight && !o.height) el.style.height = (o.height || Math.round((el.clientWidth || 640) * 9 / 16)) + 'px';
    if (!this.canvas) { this.canvas = document.createElement('canvas'); el.appendChild(this.canvas); }
    this.canvas.tabIndex = 0; this.canvas.setAttribute('aria-label', o.label || '3D scene');
    if (o.role !== false) this.canvas.setAttribute('role', 'img');
    this.overlay = document.createElement('div'); this.overlay.className = 'dn-overlay'; el.appendChild(this.overlay);

    this.scene = new Node({ name: 'scene' }); this.scene._app = this;
    this.camera = new Camera(this, o.camera);
    this.time = 0; this.frame = 0; this.timeScale = 1; this.running = false; this.paused = false;
    this.quality = o.quality || 'auto';
    this.look = o.look || (o.cinematic === false ? 'classic' : 'cinematic');
    this.env = {}; this.environment(o.environment || 'neon');
    if (o.sky) this.sky(o.sky[0], o.sky[1]);
    if (o.fog !== undefined) this.env.fog = o.fog;
    if (o.fx) Object.assign(this.env.fx, o.fx);
    this.shadows = o.shadows !== false; this.shadowRadius = o.shadowRadius || 0;
    this.ao = o.ao === undefined ? .3 : o.ao;
    this.world = o.world || null;   // a DN.World of solid boxes that physics bodies, fluids and characters respect
    this.physics = o.physics ? new Physics(o.physics === true ? {} : o.physics) : null;
    if (this.physics) this.physics.app = this;
    this.textures = {}; this._models = new Set(); this._labels = new Set(); this._sounds = new Set(); this._tweens = [];
    this._hover = null; this._pointer = null; this._down = null; this._fixedAcc = 0; this._fps = 60; this._fpsT = 0; this._fpsN = 0;
    this.controls = null;
    this._build();
    this._bindInput();
    // keep the drawing buffer matched to the element
    if (typeof ResizeObserver !== 'undefined') { this._ro = new ResizeObserver(() => this._queueResize()); this._ro.observe(el); }
    else window.addEventListener('resize', this._onWinResize = () => this._queueResize());
    // stop drawing while the stage is scrolled out of view
    if (typeof IntersectionObserver !== 'undefined') { this._io = new IntersectionObserver(es => { this._offscreen = !es[0].isIntersecting; }); this._io.observe(el); }
    if (o.controls !== false && o.controls !== 'none') this.controls = o.controls === 'fly' ? new FlyControls(this, o.controlsOptions) : new OrbitControls(this, Object.assign({}, o.orbit || {}, o.controlsOptions || {}));
    if (o.autoStart !== false) this.start();
  }

  // ---------- renderer
  _size() {
    const r = this.el.getBoundingClientRect();
    return [Math.max(2, Math.round(this.options.width || r.width || this.el.clientWidth || 640)), Math.max(2, Math.round(this.options.height || r.height || this.el.clientHeight || 360))];
  }
  _scale(W, H) {
    const q = this.quality, dpr = Math.min(window.devicePixelRatio || 1, 2), coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer:coarse)').matches;
    let s = q === 'auto' ? Math.min(dpr, coarse ? 1.25 : 1.5) * (coarse ? .8 : 1) : typeof q === 'number' ? q : (QUALITY[q] || 1) * Math.min(dpr, 1.5);
    const maxPix = this.options.maxPixels || 2560 * 1440;
    if (W * H * s * s > maxPix) s = Math.sqrt(maxPix / (W * H));
    return Math.max(.25, s);
  }
  _build() {
    const [W, H] = this._size(); this.W = W; this.H = H;
    this.R = null; this.gpu = false;
    const wantGL = this.quality !== 'retro' && GFX.ok;
    if (wantGL) {
      try {
        const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
        if (!gl) throw new Error('no WebGL2');
        this._track = trackGL(gl); this._track.free();
        const keep = [GFX.scale, GFX.down, GFX.hd];
        GFX.scale = this._scale(W, H); GFX.down = 1; GFX.hd = true;
        // quality 'auto' (the default) also runs the renderer's governor: it holds 50 fps by lowering the drawing size and the costliest effects a step at a time,
        // and raises them again when there is room; each app remembers its step on this device (options.id names it, or the page's path). autoQuality: false keeps the size fixed.
        const aq = this.quality === 'auto' && this.options.autoQuality !== false, aqKey = 'dn:' + (this.options.id || (typeof location !== 'undefined' ? location.pathname : ''));
        try { this.R = R3GL(null, W, H, { canvas: this.canvas, aq, aqKey }); } finally { GFX.scale = keep[0]; GFX.down = keep[1]; GFX.hd = keep[2]; }
        this.gpu = true; this.gl = gl;
        if (!this._glEv) {
          this._glEv = true;
          this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this._lost = true; this.emit('contextlost'); });
          this.canvas.addEventListener('webglcontextrestored', () => { this._lost = false; this.gl.__dn = null; this._build(); this.emit('contextrestored'); });
        }
      } catch (e) {
        console.warn('[daynight] WebGL2 renderer unavailable, using the CPU renderer:', e && e.message);
        this.R = null;
        if (this.gl) { const fresh = document.createElement('canvas'); fresh.tabIndex = 0; this.canvas.replaceWith(fresh); this.canvas = fresh; this.gl = null; if (this._unbind) this._bindInput(); }
      }
    }
    if (!this.R) {
      const g = this.canvas.getContext('2d');
      this.canvas.width = W; this.canvas.height = H;
      if (!g) { this._fail('This browser cannot draw 3D here.'); return; }
      this.R = R3(g, W, H, 320, Math.max(90, Math.round(320 * H / W)));
      this.gpu = false;
    }
    // re-upload textures and models after a rebuild
    for (const k in this.textures) this._uploadTexture(k);
    for (const m of this._models) this._uploadModel(m);
    this.emit('rebuild', this.R);
  }
  // where Auto stands: { lvl (0 best to 8), f (drawing size as a share), fps, and the effects it has switched off }, or null when the size is fixed
  get qualityInfo() { return this.R && this.R.aq ? Object.assign({}, this.R.aq) : null; }
  // pin Auto to a step (0 to 8), or hand it back to the governor with -1
  setQualityLevel(n) { if (this.R && this.R.aqSet) this.R.aqSet(n); return this; }
  _fail(msg) { const d = document.createElement('div'); d.className = 'dn-fallback'; d.textContent = msg; this.el.appendChild(d); }
  _queueResize() {
    clearTimeout(this._rz);
    this._rz = setTimeout(() => {
      const [W, H] = this._size();
      if (Math.abs(W - this.W) < 2 && Math.abs(H - this.H) < 2) return;
      if (this.gl && this.gl.isContextLost && this.gl.isContextLost()) return;
      this._build(); this.emit('resize', W, H); if (!this.running) this.render();
    }, this.options.resizeDelay === undefined ? 120 : this.options.resizeDelay);
  }

  // ---------- scene shortcuts
  add(...n) { return this.scene.add(...n); }
  // a third-person character on a node: WASD/arrows relative to the camera, smooth turning, Shift runs, Space jumps
  character(node, o) { if (this.controls) this.controls.dispose(); this.controls = new CharacterController(this, node, o); return this.controls; }
  remove(...n) { this.scene.remove(...n); return this; }
  find(name) { return this.scene.find(name); }
  _attach(n) {
    if (n instanceof Model) { this._models.add(n); this._uploadModel(n); }
    if (n instanceof Label) { this._labels.add(n); this.overlay.appendChild(n.el); }
    if (n.type === 'sound') this._sounds.add(n);
    if (n.body && this.physics && !this.physics.bodies.includes(n)) this.physics.bodies.push(n);
    n.emit('added', this);
  }
  _detach(n) {
    if (n instanceof Model) this._models.delete(n);
    if (n instanceof Label) { this._labels.delete(n); n.el.remove(); }
    if (n.type === 'sound') { this._sounds.delete(n); n.stop && n.stop(); }
    if (this.physics && n.body) this.physics.bodies = this.physics.bodies.filter(b => b !== n);
    if (this._hover === n) this._hover = null;
    n.emit('removed', this);
  }
  label(text, o) { o = Object.assign({}, typeof text === 'object' && !(text instanceof Node) ? text : { text }, o || {}); const at = o.at; delete o.at; const L = new Label(o); if (at instanceof Node) at.add(L); else { if (at) L.position = v3(at); this.add(L); } return L; }
  texture(key, src) { this.textures[key] = src; this._uploadTexture(key); return key; }
  _uploadTexture(k) { if (this.R && this.R.texture) try { this.R.texture(k, this.textures[k]); } catch (e) { console.warn('[daynight] texture', k, e); } }
  _uploadModel(m) {
    if (!m.parts || !this.R || !this.R.skinMesh) return;
    for (const p of m.parts) { if (p.tex) this.R.texture(p.tex.key, p.tex.src); this.R.skinMesh(p.key, p.mesh); }
  }

  // ---------- environment
  environment(name) {
    const e = typeof name === 'string' ? ENV[name] : name;
    if (!e) { console.warn('[daynight] unknown environment', name); return this; }
    const base = ENV.neon;
    this.env = {
      name: typeof name === 'string' ? name : 'custom',
      sky: (e.sky || base.sky).map(c => color(c)), sun: v3(e.sun || base.sun), sunColor: (e.sunColor || base.sunColor).slice(),
      ambient: e.ambient === undefined ? base.ambient : e.ambient, diffuse: e.diffuse === undefined ? base.diffuse : e.diffuse,
      ambSky: (e.ambSky || base.ambSky).slice(), ambGround: (e.ambGround || base.ambGround).slice(),
      fog: e.fog === undefined ? base.fog : e.fog, fogD: e.fogD === undefined ? base.fogD : e.fogD, fogColor: e.fogColor || null,
      outline: color(e.outline || base.outline), fx: Object.assign({}, e.fx || {})
    };
    return this;
  }
  sky(top, bottom) { this.env.sky = [color(top), color(bottom === undefined ? top : bottom)]; return this; }
  sun(dir, col, intensity) { if (dir) this.env.sun = v3(dir); if (col !== undefined) { const c = color(col), k = intensity === undefined ? 1.4 : intensity; this.env.sunColor = c.map(v => v / 255 * k); } return this; }
  ambient(k, skyCol, groundCol) { if (k !== undefined) this.env.ambient = k; if (skyCol) this.env.ambSky = color(skyCol).map(v => v / 255); if (groundCol) this.env.ambGround = color(groundCol).map(v => v / 255); return this; }
  fog(distance, density, col) { this.env.fog = distance; if (density !== undefined) this.env.fogD = density; if (col) this.env.fogColor = color(col).map(v => v / 255); return this; }
  fx(o) { if (o === null) this.look = 'classic'; else { this.look = 'cinematic'; Object.assign(this.env.fx, o); } return this; }
  reflections(at, box) { if (this.R && this.R.probe) this.R.probe(v3(at), box || null); this._ibl = true; return this; }

  // ---------- particles and effects
  // one burst of particles: app.burst('spark', [x,y,z] or node, count, {d:[dx,dy,dz], sp, sz, r, c:[r,g,b,a]})
  burst(kind, at, n, o) { const p = at instanceof Node ? at._wp : v3(at); if (this.R) this.R.emit(kind, p[0], p[1], p[2], n || 20, o); return this; }
  shatter(node, o) {
    o = o || {}; if (!this.R) return this;
    const p = node._wp, s = node.size ? [node.size[0] * node._ws[0], node.size[1] * node._ws[1], node.size[2] * node._ws[2]] : [1, 1, 1];
    this.R.shatter(p[0], p[1] - s[1] / 2, p[2], s[0], s[1], s[2], node.material ? node.material.color : [200, 200, 200], o.pieces || 12, o.power || 1);
    if (o.hide !== false) node.visible = false; return this;
  }
  tween(target, to, o) { const t = new Tween(target, to, o); this._tweens.push(t); return t; }
  wait(sec) { return this.tween({ v: 0 }, { v: 1 }, { duration: sec, ease: 'linear' }).promise; }
  defineParticle(name, preset) { P3P[name] = preset; return this; }
  enablePhysics(o) { if (!this.physics) { this.physics = new Physics(o); this.physics.app = this; } return this.physics; }

  // ---------- picking: what is under a point on the stage?
  pick(x, y, o) {
    o = o || {};
    const ray = this.camera.ray(x, y); let best = null;
    this.scene.traverse(n => {
      if (!(n instanceof Mesh) || !n._shown || !n.pickable) return;
      if (o.filter && !o.filter(n)) return;
      const d = hitTest(n, ray.origin, ray.dir);
      if (d !== null && d > 0 && (!best || d < best.distance)) best = { object: n, distance: d, point: V3.add(ray.origin, V3.scale(ray.dir, d)) };
    });
    return best;
  }

  // ---------- loop
  start() { if (this.running) return this; this.running = true; this._last = performance.now(); const tick = now => { if (!this.running) return; this._raf = requestAnimationFrame(tick); this._tick(now); }; this._raf = requestAnimationFrame(tick); return this; }
  stop() { this.running = false; cancelAnimationFrame(this._raf); return this; }
  pause(on) { this.paused = on === undefined ? !this.paused : !!on; return this; }
  _tick(now) {
    let dt = Math.min(.1, Math.max(0, (now - this._last) / 1000)); this._last = now;
    this._fpsN++; this._fpsT += dt; if (this._fpsT >= .5) { this._fps = this._fpsN / this._fpsT; this._fpsN = 0; this._fpsT = 0; }
    if (this._offscreen && !this.options.alwaysRender) return;
    this.step(this.paused ? 0 : dt * this.timeScale, dt);
    if (!this._lost) this.render();
  }
  // advance the world by dt seconds (called for you by the loop; call it yourself after stop() for offline rendering)
  step(dt, realDt) {
    this.dt = dt; this.time += dt; this.frame++;
    if (this.controls) this.controls.update(realDt === undefined ? dt : realDt);
    this.emit('update', dt, this.time);
    if (dt > 0) {
      this._fixedAcc += dt; const F = 1 / 60; let k = 0;
      while (this._fixedAcc >= F && k < 5) { this._fixedAcc -= F; k++; if (this.physics) this.physics.step(F); this.emit('fixed', F); }
      if (k === 5) this._fixedAcc = 0;
    }
    if (dt > 0) this.scene.traverse(n => { if (n._simulate) n._simulate(dt, this); });   // fluids and other simulated nodes
    if (this._tweens.length) this._tweens = this._tweens.filter(t => !t._step(dt));
    this.scene.traverse(n => { if (n !== this.scene && n._ev.update && n._ev.update.length) n.emit('update', dt, this.time); });
    return this;
  }
  render() {
    const R = this.R; if (!R) return this;
    const e = this.env, cam = this.camera;
    // world transforms
    const walk = (n, pp, pm, ps, vis) => { n._world(pp, pm, ps); n._shown = vis && n.visible; for (const c of n.children) walk(c, n._wp, n._wm, n._ws, n._shown); };
    for (const c of this.scene.children) walk(c, null, null, null, true);
    // renderer state
    R.t = this.time * 60; R.ts = clamp(this.dt * 60 || 0, 0, 3);
    R.A = e.ambient; R.D = e.diffuse; R.fog = e.fog; R.ao = this.ao; R.shadow = this.shadows ? 1 : 0; R.sun = e.sun.slice(); R.zoom = cam.zoom;
    if (this.shadowRadius) R.shadowR = this.shadowRadius;
    if (this.gpu && this.look === 'cinematic') {
      const fx = Object.assign({ sunC: e.sunColor, ambS: e.ambSky, ambG: e.ambGround, fogD: e.fogD, taa: 0, csm: 1, ibl: this._ibl ? .8 : 0 }, e.fx);
      if (e.fogColor) fx.fogC = e.fogColor;
      R.fx = fx;
    } else R.fx = null;
    R.sky(e.sky[0], e.sky[1]);
    // camera.focus = [x, y, z] (set by a following camera): walls and trees between the camera and that point are cut away round it
    R.focus = cam.focus || null;
    R.cam(cam.position[0], cam.position[1], cam.position[2], cam.yaw, cam.pitch);
    R.clear();
    this.emit('beforedraw', R);
    // lights first, then everything else
    this.scene.traverse(n => { if (n instanceof Light && n._shown) R.light(n._wp[0], n._wp[1], n._wp[2], n.color[0] / 255, n.color[1] / 255, n.color[2] / 255, n.range, n.intensity); });
    let id = 0;
    this.scene.traverse(n => {
      if (!n._shown) return;
      if (n instanceof Mesh) { id = id % 250 + 1; drawMesh(this, R, n, n.material.outline ? id : 255); }
      else if (n._draw) n._draw(R, this);
      else if (n instanceof ParticleEmitter && n.active && n.rate > 0) { n._acc += n.rate * this.dt; const k = Math.floor(n._acc); if (k > 0) { n._acc -= k; R.emit(n.kind, n._wp[0], n._wp[1], n._wp[2], k, n._opts()); } }
    });
    if (R.drawShards) R.drawShards();
    this.emit('draw', R);
    R.flush(e.outline);
    if (R.spec !== undefined) R.spec = 0;
    // labels follow their points
    this._placeLabels();
    this._hoverCheck();
    // spatial audio follows the camera
    if (this._sounds.size || (DN._audio && DN._audio.owner === this)) DN.audio._sync(this);
    this.emit('render', this.dt);
    return this;
  }
  _placeLabels() {
    if (!this._labels.size) return;
    const cp = this.camera.position;
    for (const L of this._labels) {
      if (!L._shown) { if (L.el.style.display !== 'none') L.el.style.display = 'none'; continue; }
      const p = V3.add(L._wp, L.offset), s = this.R.proj(p), d = V3.dist(p, cp);
      if (!s || d > L.maxDistance || s[0] < -200 || s[1] < -200 || s[0] > this.W + 200 || s[1] > this.H + 200) { if (L.el.style.display !== 'none') L.el.style.display = 'none'; L.screen = null; continue; }
      if (L.el.style.display === 'none') L.el.style.display = '';
      const ty = L.anchor === 'center' ? '-50%' : L.anchor === 'top' ? '0' : '-100%';
      L.el.style.transform = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,${ty})`;
      L.el.style.zIndex = String(100000 - Math.round(s[2] * 10));
      if (L.fade) L.el.style.opacity = String(clamp(1 - (d - L.fade[0]) / Math.max(1e-3, L.fade[1] - L.fade[0]), 0, 1));
      L.screen = s;
    }
  }

  // ---------- input: hover and click events on objects
  _bindInput() {
    const c = this.canvas;
    if (this._unbind) this._unbind();
    const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const move = e => { this._pointer = pos(e); this._pointerEvent = e; this._hoverDirty = true; };
    const leave = () => { this._pointer = null; this._setHover(null, null); };
    const down = e => { this._down = { p: pos(e), t: performance.now(), id: e.pointerId }; const hit = this._pickAt(pos(e)); if (hit) this._dispatch(hit.object, 'pointerdown', hit, e); };
    const up = e => {
      const d = this._down; this._down = null; if (!d) return; const p = pos(e);
      const hit = this._pickAt(p); if (hit) this._dispatch(hit.object, 'pointerup', hit, e);
      if (Math.hypot(p[0] - d.p[0], p[1] - d.p[1]) < 6 && performance.now() - d.t < 600) {
        if (hit) this._dispatch(hit.object, 'click', hit, e);
        this.emit('click', hit ? Object.assign({ x: p[0], y: p[1], originalEvent: e }, hit) : { object: null, x: p[0], y: p[1], originalEvent: e });
      }
    };
    const dbl = e => { const p = pos(e), hit = this._pickAt(p); if (hit) this._dispatch(hit.object, 'dblclick', hit, e); this.emit('dblclick', hit || { object: null, x: p[0], y: p[1] }); };
    c.addEventListener('pointermove', move); c.addEventListener('pointerleave', leave); c.addEventListener('pointerdown', down); c.addEventListener('pointerup', up); c.addEventListener('dblclick', dbl);
    this._unbind = () => { c.removeEventListener('pointermove', move); c.removeEventListener('pointerleave', leave); c.removeEventListener('pointerdown', down); c.removeEventListener('pointerup', up); c.removeEventListener('dblclick', dbl); };
  }
  _hoverCheck() { if (this._hoverDirty && this._pointer && !(this._down && this.controls && this.controls.dragging)) { this._hoverDirty = false; const h = this._pickAt(this._pointer); this._setHover(h ? h.object : null, h); } }
  _pickAt(p) { return this.pick(p[0], p[1], { filter: n => { for (let q = n; q; q = q.parent) if (q.has('click') || q.has('pointerdown') || q.has('pointerup') || q.has('pointerenter') || q.has('pointerleave') || q.has('dblclick') || q.cursor) return true; return this.has('click') || this.has('dblclick'); } }); }
  _dispatch(node, type, hit, e) {
    let stopped = false; const ev = Object.assign({ type, target: node, originalEvent: e, x: this._pointer ? this._pointer[0] : 0, y: this._pointer ? this._pointer[1] : 0, stopPropagation() { stopped = true; } }, hit);
    for (let n = node; n && !stopped; n = n.parent) { ev.currentTarget = n; n.emit(type, ev); }
  }
  _setHover(n, hit) {
    if (n === this._hover) return;
    const old = this._hover; this._hover = n;
    if (old) for (let q = old; q; q = q.parent) { if (n && isAncestor(q, n)) break; q.emit('pointerleave', { type: 'pointerleave', target: old }); }
    if (n) for (let q = n; q; q = q.parent) { if (old && isAncestor(q, old)) break; q.emit('pointerenter', Object.assign({ type: 'pointerenter', target: n }, hit)); }
    let cur = '';
    for (let q = n; q; q = q.parent) if (q.cursor || q.has('click')) { cur = q.cursor || 'pointer'; break; }
    this.canvas.style.cursor = cur || (this.controls && this.controls.cursor) || '';
  }

  // ---------- saves, sealed by the vault (checksums + Reed-Solomon repair, two copies)
  save(key, data) {
    const s = VAULT.seal(JSON.stringify(data));
    try { localStorage.setItem('dn:' + key, s); localStorage.setItem('dn:' + key + ':b', s); } catch (e) { return false; }
    return true;
  }
  load(key, fallback) {
    let a = null, b = null; try { a = localStorage.getItem('dn:' + key); b = localStorage.getItem('dn:' + key + ':b'); } catch (e) { }
    const copies = [[a, 'main'], [b, 'backup']].filter(x => x[0]).map(([data, from]) => ({ data, from }));
    if (!copies.length) return fallback;
    const r = VAULT.load(copies);
    if (r.value === null || r.value === undefined) return fallback;
    if (r.fixed || r.from === 'backup') this.save(key, r.value); // heal the damaged copy
    return r.value;
  }

  // ---------- utilities
  snapshot(type, quality) { this.render(); return this.canvas.toDataURL(type || 'image/png', quality); }
  get fps() { return this._fps; }
  stats() { return Object.assign({ fps: Math.round(this._fps), gpu: this.gpu, width: this.W, height: this.H, objects: this._count(), quality: this.qualityInfo }, this.R && this.R.stats || {}); }
  _count() { let n = 0; this.scene.traverse(() => n++); return n - 1; }
  destroy() {
    this.stop(); if (this._ro) this._ro.disconnect(); if (this._io) this._io.disconnect(); if (this._onWinResize) window.removeEventListener('resize', this._onWinResize);
    if (this._unbind) this._unbind(); if (this.controls) this.controls.dispose();
    for (const s of this._sounds) s.stop && s.stop();
    if (this._track) this._track.free();
    if (this.gl) { const x = this.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    this.overlay.remove(); this.canvas.remove(); this.el.classList.remove('dn-stage'); this.emit('destroy'); this._ev = {};
  }
}
DN.App = App;
DN.create = (target, o) => new App(target, o);
const isAncestor = (a, n) => { for (let q = n; q; q = q.parent) if (q === a) return true; return false; };

// ---------------------------------------------------------------- drawing one mesh
const yawOnly = m => Math.abs(m[4] - 1) < 1e-4;
const yawOf = m => Math.atan2(m[6], m[8]);
const BOX_F = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [3, 2, 6, 7], [0, 3, 7, 4], [1, 5, 6, 2]];
function setMat(R, mt) {
  if (R.pbr) R.pbr(mt.specular, mt.roughness, mt.metalness, mt.clearcoat); else R.spec = mt.specular;
}
function ring(n, r, y) { const o = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; o.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return o; }
function drawMesh(app, R, n, id) {
  const mt = n.material, col = mt.color, em = mt.emissive, tx = mt.tx(), p = n._wp, m = n._wm, s = n._ws;
  // skip what the camera cannot see
  if (n.type !== 'plane' && n.type !== 'tube' && R.vis) {
    const b = n.bound(); if (b < 50 && !app.camera.sees(p, b)) return;
  }
  setMat(R, mt);
  const W = q => [p[0] + m[0] * q[0] * s[0] + m[3] * q[1] * s[1] + m[6] * q[2] * s[2], p[1] + m[1] * q[0] * s[0] + m[4] * q[1] * s[1] + m[7] * q[2] * s[2], p[2] + m[2] * q[0] * s[0] + m[5] * q[1] * s[1] + m[8] * q[2] * s[2]];
  switch (n.type) {
    case 'box': {
      const sx = n.size[0] * s[0], sy = n.size[1] * s[1], sz = n.size[2] * s[2];
      if (yawOnly(m)) { R.boxY(p[0], p[1] - sy / 2, p[2], sx, sy, sz, -yawOf(m), col, id, em, tx); break; }
      const h = V3.scale(n.size, .5), C = [[-h[0], -h[1], -h[2]], [h[0], -h[1], -h[2]], [h[0], h[1], -h[2]], [-h[0], h[1], -h[2]], [-h[0], -h[1], h[2]], [h[0], -h[1], h[2]], [h[0], h[1], h[2]], [-h[0], h[1], h[2]]].map(W);
      for (const f of BOX_F) R.poly(f.map(i => C[i]), col, id, p, em, tx);
      break;
    }
    case 'plane': {
      const h = [n.size[0] / 2, 0, n.size[2] / 2], C = [[-h[0], 0, -h[2]], [h[0], 0, -h[2]], [h[0], 0, h[2]], [-h[0], 0, h[2]]].map(W);
      R.poly(C, col, id, W([0, -1, 0]), em, tx); break;
    }
    case 'sphere': R.ball(p[0], p[1], p[2], n.radius * Math.max(s[0], s[1], s[2]), col, id, em, tx); break;
    case 'ellipsoid': { const sx = n.size[0] * s[0], sy = n.size[1] * s[1], sz = n.size[2] * s[2]; R.ell(p[0], p[1] - sy / 2, p[2], sx, sy, sz, -yawOf(m), col, id, em, tx); break; }
    case 'capsule': {
      const k = Math.max(s[0], s[2]); let a, b;
      if (n.from && n.to) { a = W(n.from); b = W(n.to); } else { a = W([0, -n.height / 2, 0]); b = W([0, n.height / 2, 0]); }
      R.cap(a, b, n.radius * k, n.radius2 * k, col, id, em, tx); break;
    }
    case 'cylinder': case 'cone': {
      let mm = m, pp = p, hh = n.height * s[1];
      if (n.from && n.to) { const a = W(n.from), b = W(n.to); pp = V3.lerp(a, b, .5); hh = V3.dist(a, b); mm = alignY(V3.sub(b, a)); }
      const r = n.radius * Math.max(s[0], s[2]), seg = n.segments;
      if (yawOnly(mm) && !em) { if (n.type === 'cone') R.cone(pp[0], pp[1] - hh / 2, pp[2], r, hh, seg, col, id, tx); else R.cyl(pp[0], pp[1] - hh / 2, pp[2], r, hh, seg, col, id, tx); break; }
      const Wm = q => V3.add(pp, mApply(mm, q));
      const lo = ring(seg, r, -hh / 2).map(Wm), N = ring(seg, 1, 0).map(q => mApply(mm, q));
      if (n.type === 'cone') {
        const tip = Wm([0, hh / 2, 0]);
        for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; R.poly([lo[i], lo[j], tip], col, id, pp, em, tx); }
      } else {
        const hi = ring(seg, r, hh / 2).map(Wm);
        for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; R.poly([lo[i], lo[j], hi[j], hi[i]], col, id, pp, em, tx, [N[i], N[j], N[j], N[i]]); }
        R.poly(hi, col, id, pp, em, tx);
      }
      R.poly(lo, col, id, pp, em, tx);
      break;
    }
    case 'tube': {
      if (!n.points || n.points.length < 2) break;
      const P = n.points.map(W), k = Math.max(s[0], s[1], s[2]);
      const rs = Array.isArray(n.radius) ? n.radius.map(r => r * k) : P.map(() => n.radius * k);
      R.chain(P, rs, col, id, em, tx); break;
    }
    case 'mesh': {
      if (!n.faces) break;
      for (const f of n.faces) R.poly(f.map(W), col, id, n.closed === false ? undefined : p, em, tx);
      break;
    }
    case 'screen': {
      const src = n.source; if (!src || !R.skinDraw || !R.skinMesh || !R.texture) break;
      const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height;
      if (!w || !h || (src.readyState !== undefined && src.readyState < 2)) break;
      if (n._R !== R) { n._R = R; n._tk = null; }
      const qk = 'dn_scr' + n.uid + '_' + n.size[0].toFixed(3) + 'x' + n.size[1].toFixed(3) + (n.glow ? 'g' : '');
      if (!(R.skinned && R.skinned(qk))) R.skinMesh(qk, quadMesh(n.size[0], n.size[1], n.glow ? .9 : 0));
      const tk = 'dn_scrt' + n.uid + '_' + w + 'x' + h, video = src.videoWidth !== undefined;
      try {
        if (n._tk !== tk) { n._tk = tk; R.texture(tk, src); n._last = app.time; n._frame = video ? src.currentTime : 0; }
        else if (video ? src.currentTime !== n._frame : (!n.fps || app.time - n._last >= 1 / n.fps || n._last < 0)) { (R.texUpdate || R.texture).call(R, tk, src); n._last = app.time; n._frame = video ? src.currentTime : 0; }
      } catch (e) { break; }
      const q = mQuat(m), D2 = K3.qMul([p[0], p[1], p[2], 0], q), dq = n._dq, b = n.brightness * (n.glow ? .5 : 1);
      dq[0] = q[0]; dq[1] = q[1]; dq[2] = q[2]; dq[3] = q[3]; dq[4] = D2[0] * .5; dq[5] = D2[1] * .5; dq[6] = D2[2] * .5; dq[7] = D2[3] * .5;
      R.skinDraw(qk, dq, { tex: tk, tint: [b, b, b] });
      break;
    }
    case 'model': {
      if (!n.parts || !R.skinDraw) break;
      const D = n.gltf;
      if (n.playing && D.J.animations && D.J.animations.length) n.time += app.dt * n.speed;
      const q = mQuat(m), tint = n.tint ? n.tint.map(v => v / 255) : [1, 1, 1];
      for (const part of n.parts) {
        const dq = part.dq;
        if (part.skin >= 0) {
          // pose in the file's own space, then carry the whole skeleton by this node's transform (with the Z flip)
          K3.gltfPose(D, part.skin, D.J.animations && D.J.animations.length ? Math.min(n.animation, D.J.animations.length - 1) : -1, n.time, dq);
          for (let b = 0; b < dq.length / 8; b++) {
            const o = b * 8, r = [-dq[o], -dq[o + 1], dq[o + 2], dq[o + 3]], d = [-dq[o + 4], -dq[o + 5], dq[o + 6], dq[o + 7]];
            // mirror the bone into daynight's world (quaternion x,y negate); its translation is -2 * d' * conj(r'); then apply the node transform
            const rc = [-r[0], -r[1], -r[2], r[3]], t2 = K3.qMul(d, rc), t = [-t2[0] * 2 * n.loadScale, -t2[1] * 2 * n.loadScale, -t2[2] * 2 * n.loadScale];
            const R2 = K3.qMul(q, r), T2 = V3.add(p, K3.qRot(q, t)), D2 = K3.qMul([T2[0], T2[1], T2[2], 0], R2);
            dq[o] = R2[0]; dq[o + 1] = R2[1]; dq[o + 2] = R2[2]; dq[o + 3] = R2[3]; dq[o + 4] = D2[0] * .5; dq[o + 5] = D2[1] * .5; dq[o + 6] = D2[2] * .5; dq[o + 7] = D2[3] * .5;
          }
        } else {
          const D2 = K3.qMul([p[0], p[1], p[2], 0], q);
          dq[0] = q[0]; dq[1] = q[1]; dq[2] = q[2]; dq[3] = q[3]; dq[4] = D2[0] * .5; dq[5] = D2[1] * .5; dq[6] = D2[2] * .5; dq[7] = D2[3] * .5;
        }
        R.skinDraw(part.key, dq, { tint, em });
      }
      break;
    }
  }
}

// ---------------------------------------------------------------- ray tests for picking
function hitTest(n, o, d) {
  const b = n.bound(), c = n._wp;
  const oc = V3.sub(o, c), bb = V3.dot(oc, d), cc = V3.dot(oc, oc) - b * b, disc = bb * bb - cc;
  if (disc < 0) return null; // misses the bounding sphere
  const m = n._wm, s = n._ws;
  if (n.type === 'box' || n.type === 'plane') {
    // ray against an oriented box in its local frame
    const h = [n.size[0] * s[0] / 2, Math.max(.02, n.size[1] * s[1] / 2), n.size[2] * s[2] / 2];
    const mi = mT(m), lo = mApply(mi, oc), ld = mApply(mi, d);
    let t0 = -Infinity, t1 = Infinity;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(ld[k]) < 1e-9) { if (Math.abs(lo[k]) > h[k]) return null; continue; }
      let a = (-h[k] - lo[k]) / ld[k], e = (h[k] - lo[k]) / ld[k]; if (a > e) [a, e] = [e, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, e); if (t0 > t1) return null;
    }
    return t0 > 0 ? t0 : t1 > 0 ? t1 : null;
  }
  if (n.type === 'sphere') { const t = -bb - Math.sqrt(disc); return t > 0 ? t : -bb + Math.sqrt(disc); }
  if (n.type === 'ellipsoid') {
    const r = [n.size[0] * s[0] / 2, n.size[1] * s[1] / 2, n.size[2] * s[2] / 2], mi = mT(m), lo = mApply(mi, oc), ld = mApply(mi, d);
    const so = [lo[0] / r[0], lo[1] / r[1], lo[2] / r[2]], sd = [ld[0] / r[0], ld[1] / r[1], ld[2] / r[2]];
    const A = V3.dot(sd, sd), B = V3.dot(so, sd), C = V3.dot(so, so) - 1, q = B * B - A * C; if (q < 0) return null; return (-B - Math.sqrt(q)) / A;
  }
  if (n.type === 'tube' && n.points) {
    // nearest approach to each segment of the path
    const P = n.points.map(q => n.localToWorld(q)); let best = null; const rr = (Array.isArray(n.radius) ? Math.max(...n.radius) : n.radius) * Math.max(s[0], s[1], s[2]);
    for (let i = 0; i < P.length - 1; i++) { const t = raySeg(o, d, P[i], P[i + 1], rr); if (t !== null && (best === null || t < best)) best = t; }
    return best;
  }
  if ((n.type === 'capsule' || n.type === 'cylinder' || n.type === 'cone')) {
    let a, e; if (n.from && n.to) { a = n.localToWorld(n.from); e = n.localToWorld(n.to); } else { a = n.localToWorld([0, -n.height / 2, 0]); e = n.localToWorld([0, n.height / 2, 0]); }
    return raySeg(o, d, a, e, Math.max(n.radius, n.radius2) * Math.max(s[0], s[2]));
  }
  return -bb - Math.sqrt(disc);
}
// distance along the ray to the first point within r of segment ab (approximate, good for picking)
function raySeg(o, d, a, b, r) {
  const u = V3.sub(b, a), w = V3.sub(o, a), A = V3.dot(d, d), B = V3.dot(d, u), C = V3.dot(u, u), Dd = V3.dot(d, w), E = V3.dot(u, w), den = A * C - B * B;
  let sc = den > 1e-9 ? (B * E - C * Dd) / den : 0, tc = den > 1e-9 ? (A * E - B * Dd) / den : E / C;
  tc = clamp(tc, 0, 1); sc = Math.max(0, (V3.dot(d, V3.sub(V3.add(a, V3.scale(u, tc)), o))) / A);
  const pr = V3.add(o, V3.scale(d, sc)), qs = V3.add(a, V3.scale(u, tc)), dist = V3.dist(pr, qs);
  if (dist > r) return null; return Math.max(0, sc - Math.sqrt(Math.max(0, r * r - dist * dist)));
}

// ---------------------------------------------------------------- camera
class Camera {
  constructor(app, o) {
    o = o || {}; this.app = app;
    this.position = v3(o.position, [0, 4, -12]); this.yaw = o.yaw || 0; this.pitch = o.pitch === undefined ? .25 : o.pitch; this.zoom = 1;
    if (o.fov) this.fov = o.fov;
    if (o.target) this.lookAt(o.target);
  }
  get fov() { return 2 * Math.atan(.5 / (.95 * this.zoom)) * 180 / Math.PI; }
  set fov(deg) { this.zoom = .5 / (.95 * Math.tan(clamp(deg, 5, 150) * Math.PI / 360)); }
  lookAt(t) { const p = t instanceof Node ? t._wp : v3(t), a = aimAngles(V3.sub(p, this.position)); this.yaw = a.yaw; this.pitch = a.pitch; return this; }
  forward() { const cp = Math.cos(this.pitch); return [cp * Math.sin(this.yaw), -Math.sin(this.pitch), cp * Math.cos(this.yaw)]; }
  right() { return [Math.cos(this.yaw), 0, -Math.sin(this.yaw)]; }
  up() { const sp = Math.sin(this.pitch); return [sp * Math.sin(this.yaw), Math.cos(this.pitch), sp * Math.cos(this.yaw)]; }
  // a world-space ray through a point on the stage (CSS pixels from its top-left corner)
  ray(x, y) {
    const app = this.app, F = .95 * app.H * this.zoom, a = (x - app.W / 2) / F, b = (app.H / 2 - y) / F;
    const z1 = b * Math.sin(this.pitch) + Math.cos(this.pitch), wy = b * Math.cos(this.pitch) - Math.sin(this.pitch);
    const wx = a * Math.cos(this.yaw) + z1 * Math.sin(this.yaw), wz = -a * Math.sin(this.yaw) + z1 * Math.cos(this.yaw);
    return { origin: this.position.slice(), dir: V3.norm([wx, wy, wz]) };
  }
  // a world point -> {x, y, depth} on the stage, or null when it is behind the camera
  project(p) {
    p = p instanceof Node ? p._wp : p; const app = this.app, F = .95 * app.H * this.zoom;
    const x = p[0] - this.position[0], y = p[1] - this.position[1], z = p[2] - this.position[2], cw = Math.cos(this.yaw), sw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const x1 = x * cw - z * sw, z1 = x * sw + z * cw, y1 = y * cp + z1 * sp, z2 = -y * sp + z1 * cp;
    if (z2 < .1) return null; return { x: app.W / 2 + x1 / z2 * F, y: app.H / 2 - y1 / z2 * F, depth: z2 };
  }
  sees(p, r) {
    const app = this.app, F = .95 * app.H * this.zoom, x = p[0] - this.position[0], y = p[1] - this.position[1], z = p[2] - this.position[2], cw = Math.cos(this.yaw), sw = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const x1 = x * cw - z * sw, z1 = x * sw + z * cw, y1 = y * cp + z1 * sp, z2 = -y * sp + z1 * cp;
    if (z2 < -r) return false; const zz = Math.max(.1, z2), m = r * 1.2;
    return !(Math.abs(x1) - m > (zz + m) * app.W / 2 / F || Math.abs(y1) - m > (zz + m) * app.H / 2 / F);
  }
  // glide somewhere: camera.flyTo({position, target, duration})
  flyTo(o) {
    const app = this.app, c = app.controls;
    if (c && c.focus && o.target) return c.focus(o.target, o.distance, o);
    const to = {}; if (o.position) to.position = v3(o.position);
    const tw = app.tween(this, to, { duration: o.duration || 1, ease: o.ease || 'inOutCubic', onUpdate: () => { if (o.target) this.lookAt(o.target); } });
    return tw;
  }
}
DN.Camera = Camera;

// ---------------------------------------------------------------- orbit controls (mouse, touch, pen, wheel and keys)
class OrbitControls {
  constructor(app, o) {
    o = o || {}; this.app = app; const cam = app.camera;
    this.target = v3(o.target, [0, 0, 0]);
    this.distance = o.distance || V3.dist(cam.position, this.target) || 12;
    this.yaw = o.yaw === undefined ? cam.yaw : o.yaw; this.pitch = o.pitch === undefined ? Math.max(.1, cam.pitch) : o.pitch;
    if (!o.yaw && !o.pitch && app.options.camera && app.options.camera.position) { const a = aimAngles(V3.sub(this.target, cam.position)); this.yaw = a.yaw; this.pitch = a.pitch; }
    this.minDistance = o.minDistance || 1.5; this.maxDistance = o.maxDistance || 400; this.minPitch = o.minPitch === undefined ? -.2 : o.minPitch; this.maxPitch = o.maxPitch === undefined ? 1.45 : o.maxPitch;
    this.damping = o.damping === undefined ? .14 : o.damping; this.rotateSpeed = o.rotateSpeed || 1; this.zoomSpeed = o.zoomSpeed || 1; this.panSpeed = o.panSpeed || 1;
    this.enableRotate = o.rotate !== false; this.enableZoom = o.zoom !== false; this.enablePan = o.pan !== false; this.keys = o.keys !== false;
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.autoRotate = reduce ? 0 : (o.autoRotate === true ? .12 : o.autoRotate || 0); this.autoRotateDelay = o.autoRotateDelay === undefined ? 4 : o.autoRotateDelay;
    this.v = [0, 0, 0]; this.pv = [0, 0]; this.idle = 99; this.dragging = false; this.cursor = 'grab'; this.wantDistance = this.distance;
    this._ptrs = new Map(); this._bind(); this.update(0);
  }
  _bind() {
    const c = this.app.canvas, P = this._ptrs;
    const pos = e => [e.clientX, e.clientY];
    this._h = {
      down: e => { if (e.button === 1) return; P.set(e.pointerId, pos(e)); this._mode = (e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey) ? 'pan' : 'rotate'; this.idle = 0; this.dragging = false; try { c.setPointerCapture(e.pointerId); } catch (x) { } c.style.cursor = 'grabbing'; },
      move: e => {
        if (!P.has(e.pointerId)) return; const prev = P.get(e.pointerId), cur = pos(e); P.set(e.pointerId, cur); this.idle = 0;
        const dx = cur[0] - prev[0], dy = cur[1] - prev[1]; if (Math.abs(dx) + Math.abs(dy) > 1) this.dragging = true;
        if (P.size === 2) {
          const [a, b] = [...P.values()], other = a === cur ? b : a, d1 = Math.hypot(cur[0] - other[0], cur[1] - other[1]), d0 = Math.hypot(prev[0] - other[0], prev[1] - other[1]);
          if (this.enableZoom && d0 > 0) this.wantDistance = clamp(this.wantDistance * d0 / Math.max(1, d1), this.minDistance, this.maxDistance);
          if (this.enablePan) this._pan(dx / 2, dy / 2);
          return;
        }
        if (this._mode === 'pan') { if (this.enablePan) this._pan(dx, dy); }
        else if (this.enableRotate) { const k = 2.6 * this.rotateSpeed / Math.max(300, this.app.H); this.v[0] += dx * k; this.v[1] += dy * k; }
      },
      up: e => { P.delete(e.pointerId); if (!P.size) { c.style.cursor = this.cursor; setTimeout(() => this.dragging = false, 0); } },
      wheel: e => { if (!this.enableZoom) return; e.preventDefault(); this.idle = 0; const k = Math.exp(clamp(e.deltaY, -120, 120) * .0012 * this.zoomSpeed); this.wantDistance = clamp(this.wantDistance * k, this.minDistance, this.maxDistance); },
      menu: e => { if (this.enablePan) e.preventDefault(); },
      key: e => {
        if (!this.keys || e.target !== c) return; const s = .06; this.idle = 0;
        if (e.key === 'ArrowLeft') this.v[0] -= s; else if (e.key === 'ArrowRight') this.v[0] += s; else if (e.key === 'ArrowUp') this.v[1] -= s; else if (e.key === 'ArrowDown') this.v[1] += s;
        else if (e.key === '+' || e.key === '=') this.wantDistance = Math.max(this.minDistance, this.wantDistance * .85); else if (e.key === '-') this.wantDistance = Math.min(this.maxDistance, this.wantDistance / .85); else return;
        e.preventDefault();
      }
    };
    c.addEventListener('pointerdown', this._h.down); c.addEventListener('pointermove', this._h.move); c.addEventListener('pointerup', this._h.up); c.addEventListener('pointercancel', this._h.up);
    c.addEventListener('wheel', this._h.wheel, { passive: false }); c.addEventListener('contextmenu', this._h.menu); c.addEventListener('keydown', this._h.key);
    c.style.cursor = this.cursor;
  }
  _pan(dx, dy) {
    const cam = this.app.camera, k = this.distance * this.panSpeed / Math.max(300, this.app.H) * 1.1, r = cam.right(), u = cam.up();
    this.target = V3.add(this.target, V3.add(V3.scale(r, -dx * k), V3.scale(u, dy * k)));
  }
  dispose() { const c = this.app.canvas, h = this._h; c.removeEventListener('pointerdown', h.down); c.removeEventListener('pointermove', h.move); c.removeEventListener('pointerup', h.up); c.removeEventListener('pointercancel', h.up); c.removeEventListener('wheel', h.wheel); c.removeEventListener('contextmenu', h.menu); c.removeEventListener('keydown', h.key); }
  set(o) { if (o.target) this.target = v3(o.target); if (o.distance) this.distance = this.wantDistance = o.distance; if (o.yaw !== undefined) this.yaw = o.yaw; if (o.pitch !== undefined) this.pitch = o.pitch; this.update(0); return this; }
  // glide the orbit to look at a new point
  focus(target, distance, o) {
    o = o || {}; const app = this.app; const t = target instanceof Node ? target.worldPosition() : v3(target);
    const st = { target: this.target.slice(), d: this.distance, yaw: this.yaw, pitch: this.pitch };
    const end = { target: t, d: distance || this.distance, yaw: o.yaw === undefined ? this.yaw : o.yaw, pitch: o.pitch === undefined ? this.pitch : o.pitch };
    let dy = end.yaw - st.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); end.yaw = st.yaw + dy;
    this.idle = 0;
    return app.tween({ k: 0 }, { k: 1 }, { duration: o.duration || .9, ease: o.ease || 'inOutCubic', onUpdate: e => { this.target = V3.lerp(st.target, end.target, e); this.distance = this.wantDistance = lerp(st.d, end.d, e); this.yaw = lerp(st.yaw, end.yaw, e); this.pitch = lerp(st.pitch, end.pitch, e); this.idle = 0; } });
  }
  update(dt) {
    const f = Math.pow(1 - this.damping, (dt || 1 / 60) * 60);
    this.yaw += this.v[0]; this.pitch = clamp(this.pitch + this.v[1], this.minPitch, this.maxPitch);
    this.v[0] *= f; this.v[1] *= f; if (Math.abs(this.v[0]) < 1e-5) this.v[0] = 0; if (Math.abs(this.v[1]) < 1e-5) this.v[1] = 0;
    this.distance += (this.wantDistance - this.distance) * (1 - Math.pow(.8, (dt || 1 / 60) * 60));
    this.idle += dt || 0;
    if (this.autoRotate && this.idle > this.autoRotateDelay && !this._ptrs.size) this.yaw += this.autoRotate * (dt || 0);
    const cam = this.app.camera; cam.yaw = this.yaw; cam.pitch = this.pitch;
    const fw = cam.forward(); cam.position = V3.sub(this.target, V3.scale(fw, this.distance));
  }
}
DN.OrbitControls = OrbitControls;

// ---------------------------------------------------------------- fly controls: WASD or arrows to move, drag to look, Q/E down/up, Shift faster,
// the wheel sets the speed; on touch, one finger looks and two fingers move. Options: speed, lookSpeed, smooth (0 = instant),
// ground: (x, z) => lowest height (the camera stays clearance above it), clearance, bounds: [minX, minZ, maxX, maxZ]
class FlyControls {
  constructor(app, o) {
    o = o || {}; this.app = app; this.speed = o.speed || 8; this.lookSpeed = o.lookSpeed || 1; this.keys = {}; this.cursor = 'crosshair'; this.dragging = false;
    this.smooth = o.smooth === undefined ? 1 : o.smooth; this.ground = o.ground || null; this.clearance = o.clearance === undefined ? 1.5 : o.clearance; this.bounds = o.bounds || null;
    this.minSpeed = o.minSpeed || .5; this.maxSpeed = o.maxSpeed || 400; this.vel = [0, 0, 0]; this.touchMove = [0, 0]; this._ptr = new Map();
    const c = app.canvas; this._p = null;
    this._h = {
      kd: e => { if (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; this.keys[e.code] = true; if (/^(Arrow|Space)/.test(e.code) && e.target === c) e.preventDefault(); },
      ku: e => { this.keys[e.code] = false; },
      blur: () => { this.keys = {}; },
      down: e => { this._ptr.set(e.pointerId, [e.clientX, e.clientY]); if (this._ptr.size === 1) { this._p = [e.clientX, e.clientY]; this.dragging = false; } try { c.setPointerCapture(e.pointerId); } catch (x) { } c.focus({ preventScroll: true }); },
      move: e => {
        if (!this._ptr.has(e.pointerId)) return;
        const prev = this._ptr.get(e.pointerId); this._ptr.set(e.pointerId, [e.clientX, e.clientY]);
        if (this._ptr.size >= 2) { const k = 1 / Math.max(120, app.H * .25); this.touchMove[0] = clamp(this.touchMove[0] + (e.clientX - prev[0]) * k, -1, 1); this.touchMove[1] = clamp(this.touchMove[1] - (e.clientY - prev[1]) * k, -1, 1); this.dragging = true; return; }
        if (!this._p) return; const dx = e.clientX - this._p[0], dy = e.clientY - this._p[1]; this._p = [e.clientX, e.clientY]; if (Math.abs(dx) + Math.abs(dy) > 1) this.dragging = true;
        const k = 2.4 * this.lookSpeed / Math.max(300, app.H); app.camera.yaw += dx * k; app.camera.pitch = clamp(app.camera.pitch + dy * k, -1.45, 1.45);
      },
      up: e => { this._ptr.delete(e.pointerId); if (this._ptr.size < 2) this.touchMove = [0, 0]; if (!this._ptr.size) { this._p = null; setTimeout(() => this.dragging = false, 0); } else { const q = [...this._ptr.values()][0]; this._p = q.slice(); } },
      wheel: e => { e.preventDefault(); this.speed = clamp(this.speed * Math.pow(1.0015, -e.deltaY), this.minSpeed, this.maxSpeed); app.emit('flyspeed', this.speed); }
    };
    window.addEventListener('keydown', this._h.kd); window.addEventListener('keyup', this._h.ku); window.addEventListener('blur', this._h.blur);
    c.addEventListener('pointerdown', this._h.down); c.addEventListener('pointermove', this._h.move); c.addEventListener('pointerup', this._h.up); c.addEventListener('pointercancel', this._h.up);
    c.addEventListener('wheel', this._h.wheel, { passive: false });
    c.style.cursor = this.cursor;
  }
  update(dt) {
    const k = this.keys, cam = this.app.camera, f = cam.forward(), r = cam.right(), fast = k.ShiftLeft || k.ShiftRight ? 3 : 1;
    let mv = [0, 0, 0];
    if (k.KeyW || k.ArrowUp) mv = V3.add(mv, f); if (k.KeyS || k.ArrowDown) mv = V3.sub(mv, f);
    if (k.KeyD || k.ArrowRight) mv = V3.add(mv, r); if (k.KeyA || k.ArrowLeft) mv = V3.sub(mv, r);
    if (k.KeyE || k.Space) mv[1] += 1; if (k.KeyQ) mv[1] -= 1;
    if (this.touchMove[0] || this.touchMove[1]) { mv = V3.add(mv, V3.add(V3.scale(f, this.touchMove[1]), V3.scale(r, this.touchMove[0]))); }
    const L = V3.len(mv), want = L > 0 ? V3.scale(mv, this.speed * fast / Math.max(1, L)) : [0, 0, 0];
    const a = this.smooth ? Math.min(1, dt * 7 / this.smooth) : 1;
    this.vel = V3.add(this.vel, V3.scale(V3.sub(want, this.vel), a));
    let p = V3.add(cam.position, V3.scale(this.vel, dt));
    if (this.bounds) { const b = this.bounds; p[0] = clamp(p[0], b[0], b[2]); p[2] = clamp(p[2], b[1], b[3]); }
    if (this.ground) { const g = this.ground(p[0], p[2]) + this.clearance; if (p[1] < g) { p[1] = g; if (this.vel[1] < 0) this.vel[1] = 0; } }
    cam.position = p;
  }
  dispose() { const c = this.app.canvas, h = this._h; window.removeEventListener('keydown', h.kd); window.removeEventListener('keyup', h.ku); window.removeEventListener('blur', h.blur); c.removeEventListener('pointerdown', h.down); c.removeEventListener('pointermove', h.move); c.removeEventListener('pointerup', h.up); c.removeEventListener('pointercancel', h.up); c.removeEventListener('wheel', h.wheel); }
}
DN.FlyControls = FlyControls;

// ---------------------------------------------------------------- engine access for power users
DN.engine = { GFX, R3, R3GL: typeof R3GL === 'function' ? R3GL : null, K3: () => K3, particles: P3P };
DN.vault = VAULT;
DN.supported = () => ({ webgl2: GFX.ok, audio: typeof (window.AudioContext || window.webkitAudioContext) === 'function' });

// ============================================================================================================
// daynight.js audio: 3D spatial sound on the Web Audio API.
// One AudioContext per page. The listener rides on the camera of the app that draws, so a sound to the right of
// the camera is heard on the right, and it fades and muffles with distance (HRTF panning, inverse distance model).
// Browsers keep audio silent until the person interacts with the page: the context is resumed on the first
// pointer, key or touch input, and one-shot sounds asked for before that are skipped instead of piling up.
// Sources: a URL (decoded once and cached), an AudioBuffer, or a built-in synth preset (no files needed):
//   blip, chime, coin, hit, thud, zap, whoosh, click, laser, powerup, error, hum (loop), engine (loop), wind (loop), drone (loop)
// ============================================================================================================
const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;

// world (left-handed, +Z forward) -> Web Audio (right-handed, -Z forward): flip Z
const toAudio = v => [v[0], v[1], -v[2]];
function setParam(p, v, t) { if (!p) return false; if (t) p.setTargetAtTime(v, t, .03); else p.value = v; return true; }

// ---- synth presets, rendered straight into an AudioBuffer (mono)
const SYNTH = {
  blip: { d: .14, f: (t, d) => Math.sin(2 * Math.PI * (880 + 900 * t / d) * t) * Math.exp(-t * 22) },
  click: { d: .03, f: t => (Math.random() * 2 - 1) * Math.exp(-t * 220) },
  chime: { d: 1.4, f: t => (Math.sin(2 * Math.PI * 660 * t) + .5 * Math.sin(2 * Math.PI * 990 * t) + .25 * Math.sin(2 * Math.PI * 1320 * t) + .12 * Math.sin(2 * Math.PI * 1760 * t)) * Math.exp(-t * 3.2) * .5 * Math.min(1, t * 400) },
  coin: { d: .32, f: t => Math.sign(Math.sin(2 * Math.PI * (t < .07 ? 988 : 1319) * t)) * .35 * Math.exp(-t * 9) },
  hit: { d: .28, f: t => ((Math.random() * 2 - 1) * Math.exp(-t * 30) * .8 + Math.sin(2 * Math.PI * (120 - 160 * t) * t) * Math.exp(-t * 14)) * .8 },
  thud: { d: .35, f: t => Math.sin(2 * Math.PI * (70 - 60 * t) * t) * Math.exp(-t * 12) },
  zap: { d: .3, f: (t, d) => { const f = 1400 - 1200 * (t / d); return ((f * t) % 1 * 2 - 1) * .5 * Math.exp(-t * 7); } },
  laser: { d: .22, f: (t, d) => Math.sin(2 * Math.PI * (1800 * Math.exp(-t * 14) + 200) * t) * Math.exp(-t * 10) * .7 },
  powerup: { d: .6, f: (t, d) => Math.sign(Math.sin(2 * Math.PI * (300 + 900 * t / d) * t)) * .25 * (1 - t / d) },
  error: { d: .4, f: t => Math.sign(Math.sin(2 * Math.PI * (t < .18 ? 220 : 165) * t)) * .3 * Math.exp(-t * 3) },
  whoosh: { d: .7, noise: true, f: (t, d, n, st) => { const k = Math.sin(Math.PI * t / d); st.a += (n - st.a) * (.02 + .25 * k); return st.a * k * 1.4; } },
  hum: { d: 1, loop: true, f: t => (Math.sin(2 * Math.PI * 55 * t) * .6 + Math.sin(2 * Math.PI * 110 * t) * .3 + Math.sin(2 * Math.PI * 165 * t) * .12) * .6 },
  drone: { d: 2, loop: true, f: t => (Math.sin(2 * Math.PI * 73.5 * t) + .6 * Math.sin(2 * Math.PI * 110 * t + Math.sin(2 * Math.PI * .5 * t)) + .3 * Math.sin(2 * Math.PI * 147 * t)) * .3 },
  engine: { d: 1, loop: true, f: t => { const ph = (40 * t) % 1; return (Math.exp(-ph * 6) * 2 - .6) * .35 + Math.sin(2 * Math.PI * 80 * t) * .15; } },
  wind: { d: 3, loop: true, noise: true, f: (t, d, n, st) => { st.a += (n - st.a) * .03; st.b += (st.a - st.b) * .2; return st.b * (.7 + .3 * Math.sin(2 * Math.PI * t / d)) * 2.2; } }
};

class Audio3D extends Emitter {
  constructor() {
    super();
    this.ctx = null; this.owner = null; this.muted = false; this.volume = 1; this.unlocked = false;
    this.buffers = {}; this.pending = {}; this._sources = new Set();
    this.autoSuspend = true;
    this._unlock = () => this.unlock();
    if (typeof window !== 'undefined') ['pointerdown', 'keydown', 'touchend', 'mousedown'].forEach(k => window.addEventListener(k, this._unlock, { capture: true, passive: true }));
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.autoSuspend) return;
      if (document.hidden) this.ctx.suspend().catch(() => { }); else if (this.unlocked) this.ctx.resume().catch(() => { });
    });
  }
  get supported() { return !!AC; }
  get running() { return !!this.ctx && this.ctx.state === 'running'; }
  // the context and the mixing graph: sources -> master -> compressor -> speakers, with a reverb send
  _init() {
    if (this.ctx || !AC) return this.ctx;
    const c = this.ctx = new AC({ latencyHint: 'interactive' });
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.volume;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.attack.value = .004; this.comp.release.value = .2;
    this.master.connect(this.comp); this.comp.connect(c.destination);
    this.reverbIn = c.createGain(); this.reverbIn.gain.value = 1;
    this.convolver = c.createConvolver(); this.reverbOut = c.createGain(); this.reverbOut.gain.value = .9;
    this.reverbIn.connect(this.convolver); this.convolver.connect(this.reverbOut); this.reverbOut.connect(this.master);
    this.room(2.2, 2.6);
    c.onstatechange = () => this.emit('state', c.state);
    return c;
  }
  // resume the context (browsers only allow this inside a user gesture; daynight calls it on the first input for you)
  unlock() {
    const c = this._init(); if (!c) return Promise.resolve(false);
    if (c.state === 'running') { this._markUnlocked(); return Promise.resolve(true); }
    return c.resume().then(() => { this._markUnlocked(); return true; }).catch(() => false);
  }
  _markUnlocked() {
    if (this.unlocked) return; this.unlocked = true;
    ['pointerdown', 'keydown', 'touchend', 'mousedown'].forEach(k => window.removeEventListener(k, this._unlock, { capture: true }));
    this.emit('unlock');
  }
  mute(on) { this.muted = on === undefined ? !this.muted : !!on; if (this.master) setParam(this.master.gain, this.muted ? 0 : this.volume, this.ctx.currentTime); this.emit('mute', this.muted); return this.muted; }
  setVolume(v) { this.volume = clamp(v, 0, 2); if (this.master && !this.muted) setParam(this.master.gain, this.volume, this.ctx.currentTime); return this; }
  // a generated room impulse: seconds of tail and how fast it decays
  room(seconds, decay) {
    const c = this._init(); if (!c) return this;
    const len = Math.max(1, Math.floor(c.sampleRate * clamp(seconds || 2, .1, 8))), b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay || 2.5); }
    this.convolver.buffer = b; return this;
  }
  // a synth preset as an AudioBuffer
  synth(name, o) {
    o = o || {}; const c = this._init(); if (!c) return null;
    const key = 'synth:' + name + (o.pitch ? ':' + o.pitch : '');
    if (this.buffers[key]) return this.buffers[key];
    const P = SYNTH[name]; if (!P) throw new Error('daynight audio: no synth preset "' + name + '"');
    const sr = c.sampleRate, d = P.d, n = Math.floor(sr * d), b = c.createBuffer(1, n, sr), out = b.getChannelData(0), st = { a: 0, b: 0 }, pitch = o.pitch || 1;
    for (let i = 0; i < n; i++) { const t = i / sr * pitch; out[i] = P.f(t, d, P.noise ? Math.random() * 2 - 1 : 0, st); }
    if (P.loop) { const fade = Math.min(n >> 3, Math.floor(sr * .05)); for (let i = 0; i < fade; i++) { const k = i / fade; out[i] = out[i] * k + out[n - fade + i] * (1 - k); } b.__loop = n - fade; }
    else { const tail = Math.min(n, Math.floor(sr * .01)); for (let i = 0; i < tail; i++) out[n - 1 - i] *= i / tail; }
    return this.buffers[key] = b;
  }
  // fetch and decode a sound file once
  load(url) {
    const c = this._init(); if (!c) return Promise.reject(new Error('no Web Audio'));
    const u = new URL(url, location.href).href;
    if (this.buffers[u]) return Promise.resolve(this.buffers[u]);
    return this.pending[u] = this.pending[u] || fetch(u).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => c.decodeAudioData(a, res, rej))).then(b => this.buffers[u] = b);
  }
  _buffer(src) {
    if (!src) return null;
    if (typeof AudioBuffer !== 'undefined' && src instanceof AudioBuffer) return Promise.resolve(src);
    if (typeof src === 'string' && SYNTH[src]) return Promise.resolve(this.synth(src));
    return this.load(src);
  }
  // fire-and-forget: audio.play('hit', {at:[x,y,z], volume, rate})
  play(src, o) {
    o = o || {}; const c = this._init(); if (!c) return null;
    if (c.state !== 'running' && !o.queue) return null;
    const s = new Sound(src, Object.assign({ autoplay: true, oneShot: true }, o));
    s._standalone = true; this._sources.add(s); s.on('ended', () => this._sources.delete(s));
    return s;
  }
  // called by the drawing app each frame: listener on the camera, sources on their nodes
  _sync(app) {
    if (!this.ctx) return;
    this.owner = this.owner && this.owner.running ? this.owner : app;
    if (this.owner !== app) return;
    const cam = app.camera, L = this.ctx.listener, t = this.ctx.currentTime, p = toAudio(cam.position), f = toAudio(cam.forward()), u = toAudio(cam.up());
    if (L.positionX) { L.positionX.value = p[0]; L.positionY.value = p[1]; L.positionZ.value = p[2]; L.forwardX.value = f[0]; L.forwardY.value = f[1]; L.forwardZ.value = f[2]; L.upX.value = u[0]; L.upY.value = u[1]; L.upZ.value = u[2]; }
    else { L.setPosition(p[0], p[1], p[2]); L.setOrientation(f[0], f[1], f[2], u[0], u[1], u[2]); }
    const dt = Math.max(1e-3, app.dt || 1 / 60);
    const lv = this._lp ? V3.scale(V3.sub(cam.position, this._lp), 1 / dt) : [0, 0, 0]; this._lp = cam.position.slice();
    for (const s of app._sounds) s._update(cam, lv, dt, t);
    for (const s of this._sources) s._update(cam, lv, dt, t);
  }
}

// ---- one sound: a node in the scene graph (so it can ride on another node) or a standalone one-shot
class Sound extends Node {
  constructor(src, o) {
    super(o); o = o || {}; const A = DN.audio;
    this.type = 'sound'; this.pickable = false; this.src = src;
    this.loop = !!o.loop; this._volume = o.volume === undefined ? 1 : o.volume; this._rate = o.rate === undefined ? 1 : o.rate;
    this.spatial = o.spatial !== false; this.doppler = !!o.doppler; this.reverb = o.reverb === undefined ? .18 : o.reverb;
    this.refDistance = o.refDistance || 2; this.maxDistance = o.maxDistance || 120; this.rolloff = o.rolloff === undefined ? 1 : o.rolloff;
    this.occlusion = o.occlusion || 0; this.at = o.at || null; this.oneShot = !!o.oneShot; this.cone = o.cone || null;
    this.playing = false; this._src = null; this._wantPlay = !!o.autoplay; this._prev = null;
    const c = A._init(); if (!c) return;
    this.gain = c.createGain(); this.gain.gain.value = this._volume;
    this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 22000;
    this.send = c.createGain(); this.send.gain.value = this.reverb;
    if (this.spatial) {
      this.panner = c.createPanner(); const pn = this.panner;
      pn.panningModel = o.panning || 'HRTF'; pn.distanceModel = o.distanceModel || 'inverse';
      pn.refDistance = this.refDistance; pn.maxDistance = this.maxDistance; pn.rolloffFactor = this.rolloff;
      if (this.cone) { pn.coneInnerAngle = this.cone[0]; pn.coneOuterAngle = this.cone[1]; pn.coneOuterGain = this.cone[2] === undefined ? .2 : this.cone[2]; }
      this.gain.connect(this.filter); this.filter.connect(pn); pn.connect(A.master); pn.connect(this.send);
    } else { this.gain.connect(this.filter); this.filter.connect(A.master); this.filter.connect(this.send); }
    this.send.connect(A.reverbIn);
    this.ready = A._buffer(src).then(b => { this.buffer = b; if (this._wantPlay) this.play(); return this; }).catch(e => { console.warn('[daynight] sound failed:', src, e && e.message); this.emit('error', e); });
    if (o.at) this._placeNow();
  }
  get volume() { return this._volume; } set volume(v) { this._volume = v; if (this.gain) setParam(this.gain.gain, v, DN.audio.ctx.currentTime); }
  get rate() { return this._rate; } set rate(v) { this._rate = v; if (this._src) this._src.playbackRate.value = v; }
  play(o) {
    o = o || {}; const A = DN.audio, c = A.ctx; if (!c) return this;
    if (!this.buffer) { this._wantPlay = true; return this; }
    if (this.oneShot && c.state !== 'running' && !o.queue) { this.emit('ended'); return this; }
    this.stop(true);
    const s = this._src = c.createBufferSource(); s.buffer = this.buffer; s.loop = this.loop; s.playbackRate.value = this._rate;
    if (this.loop && this.buffer.__loop) { s.loopStart = 0; s.loopEnd = this.buffer.__loop / this.buffer.sampleRate; }
    s.connect(this.gain); s.onended = () => { if (this._src === s) { this.playing = false; this._src = null; this.emit('ended'); if (this.oneShot) this._dispose(); } };
    this._placeNow();
    s.start(c.currentTime + (o.delay || 0), o.offset || 0); this.playing = true; this._wantPlay = false;
    return this;
  }
  stop(quiet) { this._wantPlay = false; if (this._src) { const s = this._src; this._src = null; try { s.onended = null; s.stop(); } catch (e) { } this.playing = false; if (!quiet) this.emit('ended'); } return this; }
  fadeTo(v, sec) { if (this.gain) { const t = DN.audio.ctx.currentTime; this.gain.gain.cancelScheduledValues(t); this.gain.gain.setValueAtTime(this.gain.gain.value, t); this.gain.gain.linearRampToValueAtTime(v, t + (sec || .5)); } this._volume = v; return this; }
  _dispose() { try { this.gain.disconnect(); this.filter.disconnect(); this.send.disconnect(); if (this.panner) this.panner.disconnect(); } catch (e) { } }
  _pos() { return this.at instanceof Node ? this.at._wp : this.at ? v3(this.at) : this._wp; }
  _placeNow() { if (!this.panner) return; const p = toAudio(this._pos()), pn = this.panner; if (pn.positionX) { pn.positionX.value = p[0]; pn.positionY.value = p[1]; pn.positionZ.value = p[2]; } else pn.setPosition(p[0], p[1], p[2]); }
  _update(cam, lv, dt, t) {
    if (!this.panner) return;
    const wp = this._pos(), p = toAudio(wp), pn = this.panner;
    if (pn.positionX) { pn.positionX.value = p[0]; pn.positionY.value = p[1]; pn.positionZ.value = p[2]; } else pn.setPosition(p[0], p[1], p[2]);
    if (this.cone) { const f = toAudio(this.at instanceof Node ? this.at.forward() : this.forward()); if (pn.orientationX) { pn.orientationX.value = f[0]; pn.orientationY.value = f[1]; pn.orientationZ.value = f[2]; } else pn.setOrientation(f[0], f[1], f[2]); }
    // Doppler shift by hand (Web Audio dropped its own): pitch rises while source and listener close in
    if (this.doppler && this._src) {
      const sv = this._prev ? V3.scale(V3.sub(wp, this._prev), 1 / dt) : [0, 0, 0], dir = V3.norm(V3.sub(wp, cam.position));
      const vs = V3.dot(sv, dir), vl = V3.dot(lv, dir), k = clamp((343 + vl) / (343 + vs), .5, 2);
      this._src.playbackRate.setTargetAtTime(this._rate * k, t, .05);
    }
    this._prev = wp.slice();
    // occlusion 0..1 muffles the sound (set it yourself, e.g. when a wall is between)
    const fq = 22000 * Math.pow(1 - clamp(this.occlusion, 0, .98), 2.2) + 300;
    if (Math.abs(this.filter.frequency.value - fq) > 50) this.filter.frequency.setTargetAtTime(fq, t, .05);
  }
}
DN.Sound = Sound;
DN.sound = (src, o) => new Sound(src, o);
DN.synthPresets = Object.keys(SYNTH);
DN.defineSynth = (name, seconds, fn, loop) => { SYNTH[name] = { d: seconds, f: fn, loop: !!loop }; };
Object.defineProperty(DN, 'audio', { get() { return DN._audio || (DN._audio = new Audio3D()); } });
// app.sound(src, {at}) adds a sound to the scene; app.play('hit', {at}) fires one and forgets it
App.prototype.sound = function (src, o) { o = o || {}; const s = new Sound(src, Object.assign({ autoplay: true }, o)); const at = o.at; if (at instanceof Node) { s.at = null; at.add(s); } else this.add(s); DN.audio.owner = DN.audio.owner || this; return s; };
App.prototype.play = function (src, o) { DN.audio.owner = DN.audio.owner || this; return DN.audio.play(src, o); };
Object.defineProperty(App.prototype, 'audio', { get() { DN.audio.owner = DN.audio.owner || this; return DN.audio; } });

// ============================================================================================================
// daynight.js 1.2: matter. Fluids and swarms of particles that flow, scatter and gather into shapes; a collision
// world of boxes that bodies, fluids and characters respect; and a third-person character controller with smooth,
// camera-relative turning. Built on matter3d.js (M3), the same code that drives the Mini Man game.
// ============================================================================================================
DN.matter = M3;
DN.steer = M3.steer;
DN.spin = M3.spin;

// ---------------------------------------------------------------- the collision world: solid axis-aligned boxes
class World extends M3.World {
  constructor(o) { o = o || {}; super(o.cell || 4); this.floor = o.floor === undefined ? 0 : o.floor; }
  // a solid box from its two corners; returns a handle with .on (set false to switch it off, e.g. an open door)
  box(min, max, o) { return this.add([min[0], min[1], min[2], max[0], max[1], max[2]], o); }
  // every visible box under root becomes a solid (rotated boxes use their bounding box); filter(node) can skip some
  addScene(root, filter) {
    const out = [];
    const walk = (n, pp, pm, ps) => { n._world(pp, pm, ps); for (const c of n.children) walk(c, n._wp, n._wm, n._ws); };
    walk(root, root.parent ? root.parent._wp : null, root.parent ? root.parent._wm : null, root.parent ? root.parent._ws : null);
    root.traverse(n => {
      if (!(n instanceof Mesh) || n.type !== 'box' || !n.visible || (filter && !filter(n))) return;
      const h = [n.size[0] * n._ws[0] / 2, n.size[1] * n._ws[1] / 2, n.size[2] * n._ws[2] / 2], m = n._wm, e = [0, 1, 2].map(i => Math.abs(m[i]) * h[0] + Math.abs(m[3 + i]) * h[1] + Math.abs(m[6 + i]) * h[2]);
      out.push(this.add([n._wp[0] - e[0], n._wp[1] - e[1], n._wp[2] - e[2], n._wp[0] + e[0], n._wp[1] + e[1], n._wp[2] + e[2]], { tag: n.name || 'box', data: n }));
    });
    return out;
  }
  lineOfSight(a, b) { return this.clear2(a, b); }
}
DN.World = World;
DN.world = o => new World(o);

// ---------------------------------------------------------------- fluids and swarms
// A node holding many small particles. Loose particles fall, splash, slide and settle (position-based, with viscosity and
// spacing so they flow like a liquid); bound particles spring toward targets, so the same particles can pour, scatter,
// gather and hold a shape.
class Fluid extends Node {
  constructor(o) {
    super(o); o = o || {}; this.type = 'fluid'; this.pickable = false;
    this.capacity = o.count || o.capacity || 600;
    const r = o.radius || .05;
    this.swarm = new M3.Swarm(this.capacity, { radius: r, stiffness: o.stiffness || 60, damping: o.damping || 9, gravity: o.gravity === undefined ? 9.8 : o.gravity, viscosity: o.viscosity, separation: o.separation, cohesion: o.cohesion, curl: o.curl, bounce: o.bounce, friction: o.friction, drag: o.drag, floor: o.floor || 0 });
    this.colors = (o.colors || [o.color || '#5fd8ff']).map(c => color(c));
    this.size = o.size || r * 1.15; this.emissive = o.emissive === undefined ? .5 : o.emissive; this.metalness = o.metalness === undefined ? .1 : o.metalness; this.roughness = o.roughness === undefined ? .15 : o.roughness;
    this.world = o.world || null; this._shape = null; this._pts = null; this.time = 0; this.maxAge = o.maxAge || 0;
  }
  get count() { const s = this.swarm; let n = 0; for (let i = 0; i < s.n; i++) if (s.alive[i]) n++; return n; }
  get bound() { const s = this.swarm; let n = 0; for (let i = 0; i < s.n; i++) if (s.alive[i] && s.bind[i] > 0) n++; return n; }
  // pour n loose particles from a point, with a velocity and a little spread
  pour(n, at, velocity, spread) {
    const p = at instanceof Node ? at._wp : v3(at, this._wp || this.position), v = v3(velocity, [0, 0, 0]), sp = spread === undefined ? .15 : spread, s = this.swarm; let k = 0;
    for (; k < n; k++) { const i = s.spawn(p[0] + (Math.random() - .5) * sp, p[1] + (Math.random() - .5) * sp, p[2] + (Math.random() - .5) * sp, v[0] + (Math.random() - .5) * sp * 4, v[1] + (Math.random() - .5) * sp * 4, v[2] + (Math.random() - .5) * sp * 4, { col: Math.floor(Math.random() * this.colors.length) }); if (i < 0) break; }
    return k;
  }
  // hold a shape: an array of points, or fn(i, count, time) -> point, in this node's local space. Loose particles join it;
  // with fill: true, missing particles are made at the node so the whole shape is drawn
  shape(src, o) {
    o = o || {}; this._shape = src; this._pts = Array.isArray(src) ? src.map(p => v3(p)) : null; const s = this.swarm, want = this._pts ? Math.min(this._pts.length, this.capacity) : this.capacity;
    for (let i = 0; i < s.n; i++) if (s.alive[i]) s.bind[i] = Math.max(s.bind[i], .1);
    if (o.fill) { const p = this._wp || this.position; for (let k = this.count; k < want; k++) { const i = s.spawn(p[0], p[1], p[2], 0, 0, 0, { bind: .1, col: k % this.colors.length }); if (i < 0) break; } }
    return this;
  }
  // a word made of particles, standing in the node's XY plane
  text(str, o) { o = o || {}; const P = M3.textPoints(str, o.count || this.capacity, { width: o.width || 6, font: o.font }); return this.shape(P.map(q => [q[0], q[1], 0]), o); }
  // let go: every particle falls and flows
  release() { const s = this.swarm; for (let i = 0; i < s.n; i++) s.bind[i] = 0; this._shape = null; this._pts = null; return this; }
  // knock bound particles loose from a point (nearest first); returns how many
  scatter(at, count, speed) { const p = at instanceof Node ? at._wp : v3(at); const out = this.swarm.scatter(p, count || 50, speed || 3); return out.length; }
  // pull loose particles near a point back into the shape; call it every frame while gathering
  gather(at, radius, dt) { const p = at instanceof Node ? at._wp : v3(at); return this.swarm.absorb(p, radius || 2, 0, dt || this.app && this.app.dt || 1 / 60, { pull: 16 }); }
  clear() { const s = this.swarm; for (let i = 0; i < s.n; i++) s.kill(i); return this; }
  _local(q) { const p = this._wp || this.position, m = this._wm || [1, 0, 0, 0, 1, 0, 0, 0, 1], s = this._ws || this.scale; return [p[0] + m[0] * q[0] * s[0] + m[3] * q[1] * s[1] + m[6] * q[2] * s[2], p[1] + m[1] * q[0] * s[0] + m[4] * q[1] * s[1] + m[7] * q[2] * s[2], p[2] + m[2] * q[0] * s[0] + m[5] * q[1] * s[1] + m[8] * q[2] * s[2]]; }
  _simulate(dt, app) {
    const s = this.swarm; this.time += dt; if (dt <= 0) return;
    if (this._shape) {
      const n = this._pts ? this._pts.length : this.capacity, f = typeof this._shape === 'function' ? this._shape : null; let k = 0;
      for (let i = 0; i < s.n; i++) { if (!s.alive[i] || s.bind[i] <= 0) continue; const q = this._local(f ? f(k, n, this.time) : this._pts[k % n]); s.target(i, q[0], q[1], q[2]); k++; }
    }
    if (this.maxAge) for (let i = 0; i < s.n; i++) if (s.alive[i] && !s.bind[i] && s.age[i] > this.maxAge) s.kill(i);
    s.step(Math.min(dt, 1 / 30), this.world || (app && app.world) || null);
  }
  _draw(R) {
    const s = this.swarm, C = this.colors, em = this.emissive > .5 ? 1 : 0;
    if (R.pbr) R.pbr(.6, this.roughness, this.metalness, 1); else R.spec = .6;
    for (let i = 0; i < s.n; i++) { if (!s.alive[i]) continue; const j = i * 3; R.ball(s.p[j], s.p[j + 1], s.p[j + 2], this.size, C[s.col[i] % C.length], 240, em); }
  }
}
DN.Fluid = Fluid;
DN.fluid = o => new Fluid(o);

// ---------------------------------------------------------------- a third-person character: walk, run, jump, smooth turning
// WASD or arrows move relative to the camera; the character turns smoothly toward where you push (a tap turns a little,
// holding keeps turning, and it never overshoots). Shift runs, Space jumps. Drag (or a second finger) turns the camera;
// on touch screens the left half of the stage is a joystick. With a World it walks up steps and slides along walls.
class CharacterController extends Emitter {
  constructor(app, node, o) {
    super(); o = o || {}; this.app = app; this.world = o.world || app.world || null;
    this.speed = o.speed || 2.6; this.runSpeed = o.runSpeed || 5.6; this.jumpSpeed = o.jump || 6.2; this.gravity = o.gravity || 20; this.radius = o.radius || .3; this.height = o.height || 1.7; this.stepHeight = o.step || .35;
    this.turnRate = o.turnRate || 10; this.follow = o.camera !== false; this.distance = o.distance || 4.2; this.cameraHeight = o.cameraHeight === undefined ? 1.5 : o.cameraHeight; this.pitch = o.pitch === undefined ? .3 : o.pitch;
    this.ground = o.ground === undefined ? 0 : o.ground; this.cursor = 'grab'; this.dragging = false; this.keys = {}; this.moving = 0; this.running = false; this._tp = new Map();
    this.camYaw = 0; this.s = { a: 0, av: 0 }; this.body = { x: 0, y: 0, z: 0, vy: 0, r: this.radius, h: this.height, gr: 1 };
    if (node) this.attach(node);
    this._bind();
  }
  attach(node) { this.node = node; const p = node.position; Object.assign(this.body, { x: p[0], y: p[1], z: p[2], vy: 0 }); this.s.a = node.rotation[1] || 0; this.camYaw = this.s.a; this._cp = null; return this; }
  _bind() {
    const c = this.app.canvas, typing = () => document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r.width]; };
    this._h = {
      kd: e => { if (typing()) return; this.keys[e.code] = true; if (/^(Arrow|Space)/.test(e.code) && (e.target === c || e.target === document.body)) e.preventDefault(); },
      ku: e => { this.keys[e.code] = false; },
      down: e => { const [x, y, w] = pos(e), stick = e.pointerType === 'touch' && x < w * .45; this._tp.set(e.pointerId, { x, y, sx: x, sy: y, stick }); this.dragging = false; try { c.setPointerCapture(e.pointerId); } catch (x2) { } },
      move: e => { const q = this._tp.get(e.pointerId); if (!q) return; const [x, y] = pos(e), dx = x - q.x; q.x = x; q.y = y; if (!q.stick) { if (Math.abs(dx) > 1) this.dragging = true; this.camYaw += dx * .006; this._man = this.app.time; } },
      up: e => { this._tp.delete(e.pointerId); setTimeout(() => this.dragging = false, 0); }
    };
    window.addEventListener('keydown', this._h.kd); window.addEventListener('keyup', this._h.ku);
    c.addEventListener('pointerdown', this._h.down); c.addEventListener('pointermove', this._h.move); c.addEventListener('pointerup', this._h.up); c.addEventListener('pointercancel', this._h.up);
    c.style.cursor = this.cursor;
  }
  // the movement wanted this frame: x right, y forward (each -1..1), run and jump
  input() {
    const k = this.keys, o = { x: (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), y: (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), run: !!(k.ShiftLeft || k.ShiftRight), jump: !!k.Space };
    for (const q of this._tp.values()) if (q.stick) { const dx = (q.x - q.sx) / 50, dy = (q.y - q.sy) / 50, m = Math.hypot(dx, dy); if (m > .12) { o.x = clamp(dx, -1, 1); o.y = clamp(-dy, -1, 1); o.run = m > 1.05; } }
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of pads || []) { if (!g) continue; const ax = g.axes[0] || 0, ay = g.axes[1] || 0; if (Math.hypot(ax, ay) > .2) { o.x = ax; o.y = -ay; } if (g.buttons[0] && g.buttons[0].pressed) o.jump = true; if (g.buttons[10] && g.buttons[10].pressed) o.run = true; const rx = g.axes[2] || 0; if (Math.abs(rx) > .2) { this.camYaw += rx * .04; this._man = this.app.time; } }
    return o;
  }
  update(dt) {
    if (!this.node || !dt) return; dt = Math.min(dt, 1 / 20);
    const i = this.input(), b = this.body, mag = Math.min(1, Math.hypot(i.x, i.y)), was = b.gr;
    let sp = 0;
    if (mag > .05) {
      const fx = Math.sin(this.camYaw), fz = Math.cos(this.camYaw), rx = Math.cos(this.camYaw), rz = -Math.sin(this.camYaw), dx = fx * i.y + rx * i.x, dz = fz * i.y + rz * i.x, goal = Math.atan2(dx, dz);
      M3.steer(this.s, goal, dt, { rate: this.turnRate, accel: 18, brake: 50 });
      sp = (i.run ? this.runSpeed : this.speed) * mag * Math.max(.25, Math.cos(M3.wrap(goal - this.s.a)));
    }
    else this.s.av *= Math.exp(-14 * dt);
    this.moving += (sp - this.moving) * (1 - Math.exp(-(sp > this.moving ? 10 : 14) * dt)); this.running = i.run && sp > 0;
    if (i.jump && !this._jk && b.gr) { b.vy = this.jumpSpeed; b.gr = 0; this.emit('jump'); } this._jk = i.jump;
    const vx = Math.sin(this.s.a) * this.moving, vz = Math.cos(this.s.a) * this.moving;
    if (this.world) this.world.move(b, vx * dt, vz * dt, dt, { g: this.gravity, step: this.stepHeight, floor: this.ground });
    else { b.x += vx * dt; b.z += vz * dt; b.vy -= this.gravity * dt; b.y += b.vy * dt; b.gr = 0; if (b.y <= this.ground) { b.y = this.ground; b.vy = 0; b.gr = 1; } }
    if (b.gr && !was) this.emit('land');
    this.node.position = [b.x, b.y, b.z]; this.node.rotation[1] = this.s.a;
    // the camera: behind the shoulder; drifts round behind you as you move; pulled in by walls
    if (this.follow) {
      const t = this.app.time; if (mag > .05 && !(this._man && t - this._man < 1.2)) { const d = M3.wrap(this.s.a - this.camYaw); if (Math.abs(d) < 2.2) this.camYaw += d * (1 - Math.exp(-(.45 + this.moving * .2) * dt)); }
      if (this.keys.KeyQ) { this.camYaw -= 2.4 * dt; this._man = t; } if (this.keys.KeyE) { this.camYaw += 2.4 * dt; this._man = t; }
      const cam = this.app.camera, tp = [b.x, b.y + this.cameraHeight, b.z]; cam.yaw = this.camYaw; cam.pitch = this.pitch; const fw = cam.forward(); let d = this.distance;
      if (this.world) { const back = [-fw[0], -fw[1], -fw[2]], h = this.world.raycast(tp, back, d + .3, q => q.solid); if (h) d = Math.max(.6, h.t - .3); }
      const want = V3.sub(tp, V3.scale(fw, d));
      this._cp = this._cp ? V3.lerp(this._cp, want, 1 - Math.exp(-(d < (this._ld || d) - .05 ? 28 : 10) * dt)) : want; this._ld = d; cam.position = this._cp.slice(); cam.focus = [b.x, b.y + this.cameraHeight * .8, b.z, 1, 0, 1];
    }
    this.emit('move', this.moving);
  }
  dispose() { if (this.app.camera) this.app.camera.focus = null; const c = this.app.canvas, h = this._h; window.removeEventListener('keydown', h.kd); window.removeEventListener('keyup', h.ku); c.removeEventListener('pointerdown', h.down); c.removeEventListener('pointermove', h.move); c.removeEventListener('pointerup', h.up); c.removeEventListener('pointercancel', h.up); }
}
DN.CharacterController = CharacterController;

// ============================================================================================================
// daynight.js 1.4: nature. Procedural terrain with forests and beaches, an ocean of Gerstner waves with
// refraction, sun glitter, foam and interactive ripples (a wave-equation simulation on the GPU), a sky that
// follows the time of day, and animated animals: birds, fish, deer and dolphins.
// ============================================================================================================

// ---------------------------------------------------------------- noise: seeded gradient noise, fBm and ridges
function makeNoise(seed) {
  const rnd = DN.random(seed === undefined ? 1 : seed), perm = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
  const p = []; for (let i = 0; i < 256; i++) p.push(i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = rnd() * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const h00 = perm[X + perm[Y]], h10 = perm[X + 1 + perm[Y]], h01 = perm[X + perm[Y + 1]], h11 = perm[X + 1 + perm[Y + 1]];
    const a = GX[h00] * xf + GY[h00] * yf, b = GX[h10] * (xf - 1) + GY[h10] * yf, c = GX[h01] * xf + GY[h01] * (yf - 1), d = GX[h11] * (xf - 1) + GY[h11] * (yf - 1);
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.4;
  };
  const fbm = (x, y, oct, lac, gain) => { oct = oct || 5; lac = lac || 2; gain = gain || .5; let s = 0, a = .5, f = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * n2(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= gain; f *= lac; } return s / n; };
  const ridged = (x, y, oct) => { oct = oct || 4; let s = 0, a = .5, f = 1, w = 1, n = 0; for (let i = 0; i < oct; i++) { let r = 1 - Math.abs(n2(x * f + i * 31.7, y * f + i * 5.3)); r *= r * w; w = clamp(r * 2, 0, 1); s += r * a; n += a; a *= .5; f *= 2.1; } return s / n; };
  return { n2, fbm, ridged };
}
DN.makeNoise = makeNoise;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- a mesh builder in the skinned-mesh format (static, GPU-resident)
function MeshBuilder() {
  const P = [], N = [], C = [], A = [];
  const B = {
    tri(a, b, c, col, att, na, nb, nc, cb, cc) {
      let n = na;
      if (!n) { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; n = V3.norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); }
      P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      N.push(...n, ...(nb || n), ...(nc || n));
      const cs = [col, cb || col, cc || col]; for (let k = 0; k < 3; k++) { C.push(cs[k][0], cs[k][1], cs[k][2]); A.push(att[0], att[1], att[2], att[3]); }
    },
    // a cone or cylinder along +Y from base centre b: radius r0 at the bottom, r1 at the top
    frustum(b, h, r0, r1, seg, col, att, cap, lean) {
      const lx = lean ? lean[0] : 0, lz = lean ? lean[1] : 0;
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const p0 = [b[0] + c0 * r0, b[1], b[2] + s0 * r0], p1 = [b[0] + c1 * r0, b[1], b[2] + s1 * r0];
        const q0 = [b[0] + lx + c0 * r1, b[1] + h, b[2] + lz + s0 * r1], q1 = [b[0] + lx + c1 * r1, b[1] + h, b[2] + lz + s1 * r1];
        const ny = (r0 - r1) / h, n0 = V3.norm([c0, ny, s0]), n1 = V3.norm([c1, ny, s1]);
        if (r1 > 1e-4) { B.tri(p0, q1, q0, col, att, n0, n1, n0); B.tri(p0, p1, q1, col, att, n0, n1, n1); }
        else B.tri(p0, p1, q0, col, att, n0, n1, V3.norm([(c0 + c1) / 2, ny, (s0 + s1) / 2]));
        if (cap) B.tri(b, p1, p0, col, att, [0, -1, 0], [0, -1, 0], [0, -1, 0]);
      }
    },
    // a lumpy ball (canopies, rocks, bushes): an icosahedron, subdivided once, pushed in and out by noise
    blob(c, rx, ry, rz, col, att, rnd, rough) {
      const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(V3.norm);
      let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      const mid = {}, M = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (mid[k] === undefined) { mid[k] = V.length; V.push(V3.norm(V3.lerp(V[a], V[b], .5))); } return mid[k]; };
      const F2 = []; for (const [a, b, d] of F) { const ab = M(a, b), bd = M(b, d), da = M(d, a); F2.push([a, ab, da], [b, bd, ab], [d, da, bd], [ab, bd, da]); } F = F2;
      const k = V.map(() => 1 + (rnd() - .5) * (rough || .3)), W = V.map((v, i) => [c[0] + v[0] * rx * k[i], c[1] + v[1] * ry * k[i], c[2] + v[2] * rz * k[i]]);
      for (const [a, b, d] of F) {
        const u = V3.sub(W[b], W[a]), v = V3.sub(W[d], W[a]), m = [(W[a][0] + W[b][0] + W[d][0]) / 3 - c[0], (W[a][1] + W[b][1] + W[d][1]) / 3 - c[1], (W[a][2] + W[b][2] + W[d][2]) / 3 - c[2]];
        let n = V3.norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]); if (V3.dot(n, m) < 0) n = V3.scale(n, -1);
        B.tri(W[a], W[b], W[d], col, att, n, n, n);
      }
    },
    get count() { return P.length / 9; },
    build() {
      const vc = P.length / 3, J = new Float32Array(vc * 4), Wt = new Float32Array(vc * 4); for (let i = 0; i < vc; i++) Wt[i * 4] = 1;
      return { P: new Float32Array(P), N: new Float32Array(N), C: new Float32Array(C), A: new Float32Array(A), J, W: Wt, nb: 1 };
    }
  };
  return B;
}
const NO_OUT = 255;

// ---------------------------------------------------------------- terrain: an island (or open land) from noise, with beaches, forests, rocks and snow
const TERRAIN_COLORS = { seabed: [70, 92, 86], wet: [168, 150, 108], sand: [228, 208, 160], grass: [96, 152, 64], meadow: [136, 170, 74], forest: [60, 110, 50], rock: [124, 114, 102], cliff: [96, 90, 84], snow: [240, 244, 250],
  trunk: [96, 66, 44], leaf: [58, 124, 56], pine: [38, 92, 58], palm: [88, 150, 60], stone: [140, 136, 128] };
class Terrain extends Node {
  constructor(o) {
    o = o || {}; super(o); this.type = 'terrain';
    this.size = o.size || 400; this.resolution = Math.round(clamp(o.resolution || 160, 8, 360)); this.seed = o.seed === undefined ? 7 : o.seed;
    this.height = o.height === undefined ? 38 : o.height; this.depth = o.depth === undefined ? 16 : o.depth;
    this.island = o.island !== false; this.features = o.features || 1; this.water = o.water === undefined ? 0 : o.water;
    this.colors = Object.assign({}, TERRAIN_COLORS, o.colors || {});
    this.trees = o.trees === undefined ? Math.round(this.size * this.size / 650) : o.trees;
    this.rocks = o.rocks === undefined ? Math.round(this.size * this.size / 2600) : o.rocks;
    this.heightFn = o.heightFn || null; this.castShadow = o.castShadow !== false;
    this._dq = new Float32Array(8); this._ver = 0;
    this.build();
  }
  // height (above the node) for normalized coordinates nx, nz in -0.5..0.5
  _shape(nx, nz) {
    if (this.heightFn) return this.heightFn(nx * this.size, nz * this.size, this._nz);
    const N = this._nz, f = this.features, H = this.height, D = this.depth;
    const warpX = N.fbm(nx * 2.2 + 3.1, nz * 2.2 - 1.7, 3) * .22, warpZ = N.fbm(nx * 2.2 - 7.4, nz * 2.2 + 4.2, 3) * .22;
    const x = nx + warpX * .5, z = nz + warpZ * .5;
    let mask = 1;
    if (this.island) { const d = Math.hypot(x, z) * 2; mask = 1 - smooth(.32, .98, d + N.fbm(nx * 3 + 9, nz * 3 - 2, 3) * .25); }
    const hills = N.fbm(x * 4 * f, z * 4 * f, 5) * .5 + .5, ridge = N.ridged(x * 5 * f + 11, z * 5 * f + 7, 5);
    const peaks = smooth(.35, .9, mask) * (ridge * .75 + hills * .25);
    let e = mask * (.16 + .32 * hills * hills) + peaks * .7;
    // shelves: a gentle beach band and a little terracing on the hills
    let h = -D + (H + D) * e;
    if (h > 0 && h < 3) h = h < .8 ? h * .55 : .44 + (h - .8) * 1.15;
    return h;
  }
  build() {
    this._nz = makeNoise(this.seed); this._ver++;
    const n = this.resolution, S = this.size, cell = S / n, H = this._H = new Float32Array((n + 1) * (n + 1));
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) H[j * (n + 1) + i] = this._shape(i / n - .5, j / n - .5);
    const at = (i, j) => H[clamp(j, 0, n) * (n + 1) + clamp(i, 0, n)];
    const NRM = new Float32Array((n + 1) * (n + 1) * 3);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const v = V3.norm([at(i - 1, j) - at(i + 1, j), 2 * cell, at(i, j - 1) - at(i, j + 1)]), o = (j * (n + 1) + i) * 3; NRM[o] = v[0]; NRM[o + 1] = v[1]; NRM[o + 2] = v[2]; }
    this._N = NRM;
    const C = this.colors, W = this.water, N2 = this._nz, mb = MeshBuilder();
    const P = (i, j) => [i * cell - S / 2, at(i, j), j * cell - S / 2], Nn = (i, j) => { const o = (clamp(j, 0, n) * (n + 1) + clamp(i, 0, n)) * 3; return [NRM[o], NRM[o + 1], NRM[o + 2]]; };
    const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    // colours blend across each triangle (a smooth-colour mesh): sand by the water, grass and forest floor, rock on slopes, snow on the peaks
    const paint = (x, y, z, ny) => {
      const v = N2.n2(x * .09, z * .09) * .5 + .5, v2 = N2.n2(x * .02 + 40, z * .02) * .5 + .5, rel = (y - W) / Math.max(1, this.height);
      let col = mixc(mixc(C.meadow, C.grass, v), C.forest, smooth(.45, .75, v2));
      const rock = clamp(smooth(.74, .58, ny) + smooth(.6, .74, rel) * smooth(.86, .72, ny), 0, 1), snow = smooth(.74, .84, rel + v * .06) * smooth(.62, .8, ny);
      const sand = smooth(W + 2.4 + v * .8, W + 1.1, y) * smooth(.45, .62, ny), wet = smooth(W + .35, W - .5, y);
      col = mixc(col, mixc(C.rock, C.cliff, smooth(.7, .45, ny)), rock); col = mixc(col, C.snow, snow); col = mixc(col, C.sand, sand); col = mixc(col, mixc(C.wet, C.seabed, smooth(-.5, -6, y - W)), wet);
      const k = .93 + v * .14, tx = wet > .5 ? 19 : 11, sp = wet > .5 ? .3 : snow > .5 ? .45 : rock > .5 ? .22 : sand > .5 ? .15 : .08;
      return { col: [col[0] * k, col[1] * k, col[2] * k], att: [NO_OUT, tx, 0, sp] };
    };
    const VC = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const o = (j * (n + 1) + i) * 3; VC.push(paint(i * cell - S / 2, at(i, j), j * cell - S / 2, NRM[o + 1])); }
    const vc = (i, j) => VC[j * (n + 1) + i];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), na = Nn(i, j), nb = Nn(i + 1, j), nc = Nn(i + 1, j + 1), nd = Nn(i, j + 1);
      const ca = vc(i, j), cb = vc(i + 1, j), cc = vc(i + 1, j + 1), cd = vc(i, j + 1);
      const flip = (i + j) & 1;   // alternate the diagonal so slopes do not streak
      if (flip) { mb.tri(a, d, b, ca.col, ca.att, na, nd, nb, cd.col, cb.col); mb.tri(b, d, c, cb.col, cb.att, nb, nd, nc, cd.col, cc.col); }
      else { mb.tri(a, d, c, ca.col, ca.att, na, nd, nc, cd.col, cc.col); mb.tri(a, c, b, ca.col, ca.att, na, nc, nb, cc.col, cb.col); }
    }
    this._mesh = mb.build(); this._mesh.smooth = true;
    // flora: conifers up high, broadleaf trees in the forest, palms on the beach, rocks anywhere
    const fb = MeshBuilder(), rnd = DN.random(this.seed * 31 + 5), leafA = [NO_OUT, 11, 0, .06], barkA = [NO_OUT, 21, 0, .05], rockA = [NO_OUT, 18, 0, .2];
    this.treeSpots = [];
    let tries = 0, placed = 0;
    while (placed < this.trees && tries < this.trees * 30) {
      tries++;
      const x = (rnd() - .5) * S * .96, z = (rnd() - .5) * S * .96, y = this.heightAt(x, z, true), nrm = this.normalAt(x, z, true), rel = (y - W) / Math.max(1, this.height);
      if (y < W + .9 || nrm[1] < .78 || rel > .7) continue;
      const forest = N2.n2(x * .02 + 40, z * .02) * .5 + .5, beach = y < W + 2.4;
      if (!beach && rnd() > .25 + forest * .9) continue;
      const s = .75 + rnd() * .6, tint = .85 + rnd() * .3, tc = c => [c[0] * tint, c[1] * tint, c[2] * tint];
      if (beach) {
        if (rnd() > .35) continue;
        const h = 5.5 * s, lx = (rnd() - .5) * 1.6, lz = (rnd() - .5) * 1.6;
        fb.frustum([x, y - .2, z], h, .2 * s, .13 * s, 6, C.trunk, barkA, false, [lx, lz]);
        const top = [x + lx, y - .2 + h, z + lz];
        for (let k = 0; k < 7; k++) {
          const a = k / 7 * Math.PI * 2 + rnd(), L = 2.6 * s, tip = [top[0] + Math.cos(a) * L, top[1] - 1.1 * s, top[2] + Math.sin(a) * L], side = [-Math.sin(a) * .5 * s, 0, Math.cos(a) * .5 * s];
          const mid = [top[0] + Math.cos(a) * L * .5, top[1] + .25 * s, top[2] + Math.sin(a) * L * .5];
          fb.tri(top, V3.add(mid, side), tip, tc(C.palm), leafA); fb.tri(top, tip, V3.sub(mid, side), tc(C.palm), leafA);
        }
      } else if (rel > .32 || rnd() < .35) {
        const h = 7 * s;
        fb.frustum([x, y - .3, z], 1.6 * s, .22 * s, .16 * s, 6, C.trunk, barkA);
        for (let k = 0; k < 3; k++) fb.frustum([x, y + 1 * s + k * 1.9 * s, z], h * (.5 - k * .1), (2.1 - k * .55) * s, 0, 8, tc(C.pine), leafA, true);
      } else {
        fb.frustum([x, y - .3, z], 2.6 * s, .26 * s, .18 * s, 6, C.trunk, barkA);
        fb.blob([x, y + 3.6 * s, z], 2.2 * s, 1.8 * s, 2.2 * s, tc(C.leaf), leafA, rnd, .35);
      }
      this.treeSpots.push([x, y, z, s]); placed++;
    }
    for (let k = 0, t = 0; k < this.rocks && t < this.rocks * 20; t++) {
      const x = (rnd() - .5) * S * .9, z = (rnd() - .5) * S * .9, y = this.heightAt(x, z, true);
      if (y < W - 2) continue;
      const s = .5 + rnd() * rnd() * 2.6; fb.blob([x, y + s * .2, z], s * 1.2, s * .7, s, C.stone.map(v => v * (.85 + rnd() * .25)), rockA, rnd, .5); k++;
    }
    this._flora = fb.count ? fb.build() : null;
    this._keys = null;
    return this;
  }
  // terrain height under a world point (local = true: x, z are relative to the terrain's centre)
  heightAt(x, z, local) {
    const p = local ? [0, 0, 0] : this._wp, n = this.resolution, S = this.size, u = ((x - p[0]) / S + .5) * n, v = ((z - p[2]) / S + .5) * n;
    if (u < 0 || v < 0 || u > n || v > n) return p[1] - this.depth;
    const i = Math.min(n - 1, Math.floor(u)), j = Math.min(n - 1, Math.floor(v)), fu = u - i, fv = v - j, H = this._H, r = n + 1;
    // the same split as the mesh, so things stand exactly on the triangles
    const a = H[j * r + i], b = H[j * r + i + 1], c = H[(j + 1) * r + i + 1], d = H[(j + 1) * r + i];
    let h; if ((i + j) & 1) h = fu + fv < 1 ? a + (b - a) * fu + (d - a) * fv : c + (d - c) * (1 - fu) + (b - c) * (1 - fv);
    else h = fu < fv ? a + (c - d) * fu + (d - a) * fv : a + (b - a) * fu + (c - b) * fv;
    return p[1] + h;
  }
  normalAt(x, z, local) { const e = this.size / this.resolution * .5; return V3.norm([this.heightAt(x - e, z, local) - this.heightAt(x + e, z, local), 2 * e, this.heightAt(x, z - e, local) - this.heightAt(x, z + e, local)]); }
  // is this world point dry land, at least `margin` above the water?
  isLand(x, z, margin) { return this.heightAt(x, z) > this._wp[1] + this.water + (margin || 0); }
  // march a ray (origin, unit direction) to the ground: the hit point or null
  raycast(o, d, maxD) {
    maxD = maxD || 800; let t = 0, prev = o[1] - this.heightAt(o[0], o[2]);
    const step = this.size / this.resolution * .5;
    while (t < maxD) {
      const t2 = t + step, x = o[0] + d[0] * t2, y = o[1] + d[1] * t2, z = o[2] + d[2] * t2, cur = y - this.heightAt(x, z);
      if (cur < 0) { const k = prev / (prev - cur), tt = t + step * k; return [o[0] + d[0] * tt, o[1] + d[1] * tt, o[2] + d[2] * tt]; }
      prev = cur; t = t2;
    }
    return null;
  }
  // a random spot that passes test(x, y, z), or null
  randomSpot(test, rnd, tries) { rnd = rnd || Math.random; for (let k = 0; k < (tries || 200); k++) { const x = this._wp[0] + (rnd() - .5) * this.size * .9, z = this._wp[2] + (rnd() - .5) * this.size * .9, y = this.heightAt(x, z); if (!test || test(x, y, z)) return [x, y, z]; } return null; }
  bound() { return this.size * .75; }
  _draw(R) {
    if (!R.skinMesh || !R.skinDraw) return;
    if (this._R !== R) { this._R = R; this._keys = null; }
    if (!this._keys) { const k = 'dn_ter' + this.uid + '_' + this._ver; R.skinMesh(k, this._mesh); this._keys = [k]; if (this._flora) { R.skinMesh(k + 'f', this._flora); this._keys.push(k + 'f'); } }
    const p = this._wp, dq = this._dq; dq[0] = 0; dq[1] = 0; dq[2] = 0; dq[3] = 1; dq[4] = p[0] * .5; dq[5] = p[1] * .5; dq[6] = p[2] * .5; dq[7] = 0;
    for (const k of this._keys) R.skinDraw(k, dq);
  }
}
DN.Terrain = Terrain;
DN.terrain = o => new Terrain(o);

// ---------------------------------------------------------------- ocean: Gerstner waves, refraction, glitter, foam and ripples
const SEA = {
  calm: { amp: .3, len: 18, steep: .35, spread: .9 },
  breezy: { amp: .85, len: 30, steep: .55, spread: 1.1 },
  stormy: { amp: 2.3, len: 58, steep: .78, spread: 1.3 }
};
const WATER_VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec3 aP;
uniform mat4 uVP; uniform vec3 uC; uniform float uT; uniform vec4 uW[8]; uniform vec4 uW2[8]; uniform int uWN;
uniform sampler2D uRip; uniform vec4 uRipC; uniform float uRipK;
out vec3 vW; out vec2 vXZ; out float vH; out float vDist;
void main(){
  vec2 xz = uC.xz + aP.xy; vec3 p = vec3(xz.x, uC.y, xz.y); float sp = aP.z;
  for(int i = 0; i < 8; i++){ if(i >= uWN) break; vec4 a = uW[i], b = uW2[i];
    float f = smoothstep(sp * 2.5, sp * 6., 6.2831853 / a.z);
    float ph = a.z * dot(a.xy, xz) - b.y * uT + b.z, c = cos(ph), s = sin(ph);
    p.x += b.x * a.w * a.x * c * f; p.z += b.x * a.w * a.y * c * f; p.y += a.w * s * f; }
  if(uRipC.w > 0.){ vec2 uv = (xz - uRipC.xy) / uRipC.z + .5; if(uv.x > 0. && uv.y > 0. && uv.x < 1. && uv.y < 1.) p.y += textureLod(uRip, uv, 0.).r * uRipK; }
  vW = p; vXZ = xz; vH = p.y - uC.y; vDist = length(aP.xy);
  gl_Position = uVP * vec4(p, 1.);
}`;
const WATER_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec3 vW; in vec2 vXZ; in float vH; in float vDist; out vec4 o;
uniform sampler2D uD, uRefr, uRip; uniform vec4 uRipC; uniform float uRipK, uRipPx;
uniform vec3 uCam, uLT, uSunC, uSky0, uSky1, uAmbS, uFogC, uDeep, uShal;
uniform vec4 uW[8]; uniform vec4 uW2[8]; uniform int uWN;
uniform float uT, uFogD, uGlit, uFoam, uClar, uAmp, uHQ, uR, uNear, uFar, uA, uDf; uniform vec2 uRes;
float lin(float d){ return 2. * uNear * uFar / ((uFar + uNear) - (d * 2. - 1.) * (uFar - uNear)); }
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }
vec3 sky(vec3 d){ float h = clamp(d.y, 0., 1.); vec3 c = mix(uSky1, uSky0, pow(h, .5));
  float s = max(dot(d, uLT), 0.); return c + uSunC * (pow(s, 6.) * .1 + pow(s, 48.) * .35) * smoothstep(-.05, .05, uLT.y); }
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy); vec2 uv = gl_FragCoord.xy / uRes;
  float sd = texelFetch(uD, ip, 0).r, zs = sd >= .99999 ? 1e5 : lin(sd), zw = lin(gl_FragCoord.z);
  if(zw > zs + .02) discard;
  vec3 V = normalize(uCam - vW), n = vec3(0., 1., 0.);
  for(int i = 0; i < 8; i++){ if(i >= uWN) break; vec4 a = uW[i], b = uW2[i];
    float ph = a.z * dot(a.xy, vXZ) - b.y * uT + b.z, wa = a.z * a.w, c = cos(ph), s = sin(ph);
    n.x -= a.x * wa * c; n.z -= a.y * wa * c; n.y -= b.x * wa * s; }
  // small waves that only shade (finer than the mesh): drifting noise in two octaves and three slow swells
  float dd = max(1., length(uCam - vW) * .03);
  vec2 q = vXZ * .8 + vec2(uT * .32, uT * .17), q2 = vXZ * 2.1 - vec2(uT * .5, -uT * .27); float e = .08;
  float h0 = vn(q) + vn(q2) * .45, hx = vn(q + vec2(e, 0.)) + vn(q2 + vec2(e * 2.6, 0.)) * .45, hz = vn(q + vec2(0., e)) + vn(q2 + vec2(0., e * 2.6)) * .45;
  n.xz -= vec2(hx - h0, hz - h0) / e * .05 / dd;
  for(int j = 0; j < 3; j++){ float fj = float(j), an = fj * 2.39996 + .7, L = 1.3 + fj * .9; vec2 dr = vec2(cos(an), sin(an)); float k = 6.2831853 / L;
    n.xz -= dr * .045 * cos(k * dot(dr, vXZ) - sqrt(9.8 * k) * uT + fj * 1.7) / dd; }
  float rip = 0.;
  if(uRipC.w > 0.){ vec2 ru = (vXZ - uRipC.xy) / uRipC.z + .5;
    if(ru.x > .003 && ru.y > .003 && ru.x < .997 && ru.y < .997){ float px = uRipPx, tw = uRipC.z * px * 2.;
      rip = texture(uRip, ru).r * uRipK;
      n.x -= (texture(uRip, ru + vec2(px, 0)).r - texture(uRip, ru - vec2(px, 0)).r) / tw * uRipK * 2.6;
      n.z -= (texture(uRip, ru + vec2(0, px)).r - texture(uRip, ru - vec2(0, px)).r) / tw * uRipK * 2.6; } }
  n = normalize(n); if(dot(n, V) < 0.) n = normalize(n + V * (-dot(n, V) + .02));
  float NoV = max(dot(n, V), 0.), F = .02 + .98 * pow(1. - NoV, 5.);
  vec3 Rr = reflect(-V, n); Rr.y = max(Rr.y, .02);
  vec3 refl = sky(normalize(Rr));
  vec3 lightAmt = uAmbS * uA * .8 + uSunC * max(uLT.y, 0.) * uDf * .55;
  float thick = max(zs - zw, 0.); vec3 under;
  if(uHQ > .5){
    vec2 off = n.xz * .04 * clamp(thick * .35, 0., 1.); vec2 ru = clamp(uv + off, vec2(.001), vec2(.999));
    float s2 = texture(uD, ru).r; float z2 = s2 >= .99999 ? 1e5 : lin(s2); if(z2 < zw){ ru = uv; z2 = zs; }
    float th = max(z2 - zw, 0.);
    vec3 ab = exp(-th * vec3(.42, .1, .075) * uClar), bg = texture(uRefr, ru).rgb;
    under = bg * ab + mix(uShal, uDeep, 1. - exp(-th * .2)) * lightAmt * (1. - ab.g);
  } else under = mix(uShal, uDeep, 1. - exp(-thick * .2)) * lightAmt;
  float sss = pow(max(dot(V, -uLT), 0.), 3.) * clamp(vH / max(uAmp * 1.5, .05), 0., 1.);
  under += uShal * uSunC * sss * .35;
  vec3 col = mix(under, refl, F);
  // the sun on the water: a broad sheen, a hot core and glitter from countless tiny facets
  vec3 Hh = normalize(uLT + V); float nh = max(dot(n, Hh), 0.), up = smoothstep(-.03, .06, uLT.y);
  col += uSunC * (pow(nh, 1400.) * 70. + pow(nh, 160.) * 1.4 + pow(nh, 18.) * .05) * up;
  vec2 gp = vXZ * 4.5 + vec2(uT * .6, uT * .35), gc = floor(gp);
  float h1 = hsh(gc + floor(uT * 7.) * .371), h2 = hsh(gc.yx + 13.17), h3 = hsh(gc + 7.7 + floor(uT * 3.));
  vec3 fn = normalize(n + vec3(h1 - .5, 0., h2 - .5) * .42);
  vec2 sp = fract(gp) - vec2(.25 + h2 * .5, .25 + h1 * .5); float fw = length(fwidth(gp));
  float g = pow(max(dot(fn, Hh), 0.), 2600.) * step(.55, h3) * smoothstep(.16 + fw * .5, .02, length(sp));
  col += uSunC * g * 160. * uGlit * up * (1. - smoothstep(.4, 1.6, fw));
  // foam on the shore, on breaking crests and in fresh ripples
  float shore = 1. - smoothstep(0., 1.4, thick), crest = smoothstep(.62, 1.05, vH / max(uAmp * 1.25, .05)), rf = smoothstep(.05, .22, abs(rip));
  float nz = vn(vXZ * 1.7 + vec2(uT * .25, -uT * .1)) * .6 + vn(vXZ * 5.3 - uT * .4) * .4;
  float foam = clamp((shore * 1.1 + crest * .8 + rf * .9) * uFoam, 0., 1.) * smoothstep(.42, .72, nz + shore * .35 + rf * .3);
  vec3 fc = vec3(.94, .97, 1.) * (uAmbS * uA + uSunC * max(dot(n, uLT), 0.) * uDf);
  col = mix(col, fc, foam * .9);
  float fog = (1. - exp(-zw * uFogD)) * mix(1., exp(-max(0., vW.y) * .04), .6), edge = smoothstep(uR * .78, uR, vDist);
  col = mix(col, uFogC, clamp(max(fog, edge), 0., 1.));
  if(any(isnan(col))) col = uDeep;
  o = vec4(clamp(col, 0., 64.), uHQ > .5 ? 1. : clamp(.6 + F + thick * .15 + foam, 0., 1.));
}`;
const SIM_VS = `#version 300 es
void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 0., 1.); }`;
const SIM_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uS; uniform ivec2 uShift; uniform int uRes, uND; uniform float uC2, uDamp; uniform vec4 uDrops[16]; out vec4 o;
vec2 S(ivec2 p){ ivec2 q = p + uShift; if(q.x < 0 || q.y < 0 || q.x >= uRes || q.y >= uRes) return vec2(0.); return texelFetch(uS, q, 0).rg; }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); vec2 s = S(p);
  float lap = S(p + ivec2(1, 0)).r + S(p - ivec2(1, 0)).r + S(p + ivec2(0, 1)).r + S(p - ivec2(0, 1)).r - 4. * s.r;
  float h = (2. * s.r - s.g + uC2 * lap) * uDamp;
  vec2 uv = (vec2(p) + .5) / float(uRes);
  for(int i = 0; i < 16; i++){ if(i >= uND) break; vec4 d = uDrops[i]; vec2 q = (uv - d.xy) / d.z; float r2 = dot(q, q); if(r2 < 6.) h += d.w * exp(-r2 * 2.); }
  float e = min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y)); h *= smoothstep(0., .05, e);
  o = vec4(clamp(h, -4., 4.), s.r, 0., 1.);
}`;
class Ocean extends Node {
  constructor(o) {
    o = o || {}; super(o); this.type = 'ocean';
    this.radius = o.radius || 560; this.deepColor = color(o.color, [12, 64, 88]); this.shallowColor = color(o.shallow, [36, 168, 168]);
    this.clarity = o.clarity === undefined ? 1 : o.clarity; this.glitter = o.glitter === undefined ? 1 : o.glitter; this.foam = o.foam === undefined ? .75 : o.foam;
    this.wind = o.wind === undefined ? .7 : o.wind; this.waveSpeed = o.waveSpeed || 1;
    this.setWaves(o.waves === undefined || o.waves === null ? 'breezy' : o.waves);
    const rp = o.ripples === undefined ? {} : o.ripples;
    this.ripples = rp === false ? null : { size: rp.size || 110, res: rp.resolution || 384, damping: rp.damping || .986, rate: rp.rate || 40, height: rp.height || 1, follow: rp.follow === undefined ? 'camera' : rp.follow };
    this._drops = []; this._tracked = []; this._acc = 0; this._rc = null; this._shift = [0, 0]; this._g = null; this.pickable = false;
  }
  // 'calm', 'breezy', 'stormy', a number (0 flat .. 3 storm) or a list of {direction (radians), length (m), amplitude (m), steepness}
  setWaves(w) {
    let L = [];
    if (Array.isArray(w)) L = w.map(v => ({ dir: v.direction || 0, len: v.length || 10, amp: v.amplitude === undefined ? .3 : v.amplitude, q: v.steepness === undefined ? .5 : v.steepness }));
    else {
      let p = typeof w === 'number' ? { amp: .1 + w * .8, len: 14 + w * 16, steep: .3 + Math.min(.5, w * .17), spread: .8 + w * .17 } : SEA[w] || SEA.breezy;
      if (typeof w === 'number' && w <= 0) p = { amp: 0, len: 10, steep: 0, spread: 1 };
      const rnd = DN.random(11);
      for (let i = 0; i < 8; i++) { const len = p.len * Math.pow(.62, i) + .8, a = p.amp * Math.pow(.62, i) * (i ? .55 : 1); L.push({ dir: this.wind + (rnd() - .5) * p.spread * 2, len, amp: a, q: p.steep }); }
    }
    L = L.slice(0, 8); const n = L.length, sumA = L.reduce((s, v) => s + v.amp, 0);
    this.waves = L.map((v, i) => { const k = Math.PI * 2 / v.len, wv = Math.sqrt(9.8 * k); return { d: [Math.cos(v.dir), Math.sin(v.dir)], k, A: v.amp, Q: v.amp > 0 ? Math.min(1, v.q / (k * v.amp * n)) : 0, w: wv, ph: i * 1.7 }; });
    this._amp = sumA; this._W = new Float32Array(32); this._W2 = new Float32Array(32);
    this.waves.forEach((v, i) => { this._W.set([v.d[0], v.d[1], v.k, v.A], i * 4); this._W2.set([v.Q, v.w, v.ph, 0], i * 4); });
    return this;
  }
  get level() { return this._wp[1]; }
  _time() { const a = this.app; return (a ? a.time : 0) * this.waveSpeed; }
  // the water surface height at a world point (waves only; ripples live on the GPU)
  heightAt(x, z, t) {
    t = t === undefined ? this._time() : t; let y = 0, px = x, pz = z;
    // one fixed-point step undoes most of the sideways Gerstner shift
    for (let it = 0; it < 2; it++) { let dx = 0, dz = 0; y = 0; for (const v of this.waves) { const ph = v.k * (v.d[0] * px + v.d[1] * pz) - v.w * t + v.ph, c = Math.cos(ph); dx += v.Q * v.A * v.d[0] * c; dz += v.Q * v.A * v.d[1] * c; y += v.A * Math.sin(ph); } px = x - dx; pz = z - dz; }
    return this._wp[1] + y;
  }
  normalAt(x, z, t) {
    t = t === undefined ? this._time() : t; const n = [0, 1, 0];
    for (const v of this.waves) { const ph = v.k * (v.d[0] * x + v.d[1] * z) - v.w * t + v.ph, wa = v.k * v.A, c = Math.cos(ph), s = Math.sin(ph); n[0] -= v.d[0] * wa * c; n[2] -= v.d[1] * wa * c; n[1] -= v.Q * wa * s; }
    return V3.norm(n);
  }
  // a ripple: strength 1 is a stone, 3 a cannonball; radius in metres
  splash(x, z, strength, radius) { if (!this.ripples) return this; if (this._drops.length < 64) this._drops.push([x, z, Math.max(.9, radius || 1), -.3 * (strength === undefined ? 1 : strength)]); return this; }
  // anything tracked makes ripples and a wake while it touches the water
  track(node, o) { o = o || {}; this._tracked.push({ node, r: o.radius || .5, k: o.strength === undefined ? 1 : o.strength, last: null, dist: 0, inside: false }); return this; }
  untrack(node) { this._tracked = this._tracked.filter(t => t.node !== node); return this; }
  // where a camera ray (origin, unit direction) meets the mean water level, or null
  raycast(o, d) { if (Math.abs(d[1]) < 1e-5) return null; const t = (this._wp[1] - o[1]) / d[1]; return t > 0 ? [o[0] + d[0] * t, this._wp[1], o[2] + d[2] * t] : null; }
  _simulate(dt) {
    if (!this.ripples) return;
    this._acc += dt;
    for (const t of this._tracked) {
      const p = t.node.position && t.node.parent === null ? t.node.position : (t.node._wp || t.node.position), s = this.heightAt(p[0], p[2]), d = p[1] - s, inside = d < t.r && d > -(t.r + 1.5);
      if (inside && !t.inside) this.splash(p[0], p[2], 1.4 * t.k, t.r * 1.2);
      if (inside && t.last) { const d = Math.hypot(p[0] - t.last[0], p[2] - t.last[2]); t.dist += d; const sp = d / Math.max(dt, 1e-3); if (t.dist > .25 && sp > .2) { t.dist = 0; this.splash(p[0], p[2], Math.min(1.2, sp * .12) * t.k, t.r); } }
      t.inside = inside; t.last = p.slice();
    }
  }
  _draw(R, app) {
    if (!R.forward) return;
    if (this._R !== R) { this._R = R; this._free(); }
    const cam = app.camera.position, rp = this.ripples;
    if (rp) {
      let fx, fz;
      if (rp.follow === 'camera') { fx = cam[0]; fz = cam[2]; } else if (rp.follow && rp.follow._wp) { fx = rp.follow._wp[0]; fz = rp.follow._wp[2]; } else if (Array.isArray(rp.follow)) { fx = rp.follow[0]; fz = rp.follow[1]; } else { fx = this._wp[0]; fz = this._wp[2]; }
      const px = rp.size / rp.res, cx = Math.round(fx / px) * px, cz = Math.round(fz / px) * px;
      if (!this._rc) this._rc = [cx, cz];
      else { this._shift[0] += Math.round((cx - this._rc[0]) / px); this._shift[1] += Math.round((cz - this._rc[1]) / px); this._rc = [cx, cz]; }
    }
    const snap = { t: this._time(), cam: cam.slice(), level: this._wp[1], cx: this._wp[0], cz: this._wp[2] };
    R.forward(ctx => this._render(ctx, snap));
  }
  _free() { const g = this._g; if (!g) return; const gl = g.gl; try { [g.pW, g.pS].forEach(p => gl.deleteProgram(p)); [g.vb, g.ib].forEach(b => gl.deleteBuffer(b)); [g.vao, g.evao].forEach(v => gl.deleteVertexArray(v)); g.sT.forEach(t => gl.deleteTexture(t)); g.sF.forEach(f => gl.deleteFramebuffer(f)); if (g.rT) { gl.deleteTexture(g.rT); gl.deleteTexture(g.dT); gl.deleteFramebuffer(g.rF); gl.deleteFramebuffer(g.wF); } } catch (e) { } this._g = null; }
  _init(gl) {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error('[daynight ocean] ' + gl.getShaderInfoLog(x)); return x; };
    const pr = (v, f) => { const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('[daynight ocean] ' + gl.getProgramInfoLog(p)); gl.deleteShader(a); gl.deleteShader(b); return p; };
    const g = { gl, pW: pr(WATER_VS, WATER_FS), pS: pr(SIM_VS, SIM_FS), U: new Map() };
    // rings around the camera: fine near, coarse far; aP = (dx, dz, spacing)
    const NR = 120, NS = 180, R0 = this.radius, V = [0, 0, .05], I = [], rad = i => R0 * Math.pow(i / NR, 2.4);
    for (let i = 1; i <= NR; i++) { const r = rad(i), spc = Math.max(.05, Math.max(r - rad(i - 1), 2 * Math.PI * r / NS)); for (let s = 0; s < NS; s++) { const a = s / NS * Math.PI * 2; V.push(Math.cos(a) * r, Math.sin(a) * r, spc); } }
    const id = (i, s) => i === 0 ? 0 : 1 + (i - 1) * NS + (s % NS);
    for (let s = 0; s < NS; s++) I.push(0, id(1, s + 1), id(1, s));
    for (let i = 1; i < NR; i++) for (let s = 0; s < NS; s++) { const a = id(i, s), b = id(i, s + 1), c = id(i + 1, s + 1), d = id(i + 1, s); I.push(a, b, c, a, c, d); }
    g.vao = gl.createVertexArray(); gl.bindVertexArray(g.vao);
    g.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    g.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.STATIC_DRAW); g.n = I.length;
    gl.bindVertexArray(null); g.evao = gl.createVertexArray();
    // ripple state: height now and a step ago, two ping-pong targets
    const rp = this.ripples || { res: 4 }, res = rp.res; g.sT = []; g.sF = []; g.cur = 0; g.res = res;
    for (let k = 0; k < 2; k++) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, res, res, 0, gl.RGBA, gl.HALF_FLOAT, null);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE));
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
      g.sT.push(t); g.sF.push(f);
    }
    return g;
  }
  _targets(g, ctx) {
    const gl = g.gl, w = ctx.w, h = ctx.h;
    if (g.rT && g.rw === w && g.rh === h && g.rc === ctx.color) return;
    if (g.rT) { gl.deleteTexture(g.rT); gl.deleteTexture(g.dT); gl.deleteFramebuffer(g.rF); gl.deleteFramebuffer(g.wF); }
    const tex = (ifmt, fmt, type, filt) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, null); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, filt)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)); return t; };
    g.rT = tex(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR); g.dT = tex(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST);
    g.rF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, g.rF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g.rT, 0);
    g.wF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, g.wF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ctx.color, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, g.dT, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('[daynight ocean] water target');
    g.rw = w; g.rh = h; g.rc = ctx.color;
  }
  _step(g, drops) {
    const gl = g.gl, rp = this.ripples, u = n => { let m = g.U.get(n); if (m === undefined) { m = gl.getUniformLocation(g.pS, n); g.U.set(n, m); } return m; };
    gl.useProgram(g.pS); gl.bindVertexArray(g.evao); gl.viewport(0, 0, g.res, g.res); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.uniform1i(u('uRes'), g.res); gl.uniform1f(u('uC2'), .42); gl.uniform1f(u('uDamp'), rp.damping); gl.uniform1i(u('uS'), 0);
    gl.uniform2i(u('uShift'), this._shift[0], this._shift[1]); this._shift[0] = 0; this._shift[1] = 0;
    const D = new Float32Array(64); let nd = 0;
    if (drops) for (const d of drops) { if (nd >= 16) break; const ux = (d[0] - this._rc[0]) / rp.size + .5, uz = (d[1] - this._rc[1]) / rp.size + .5; if (ux < 0 || uz < 0 || ux > 1 || uz > 1) continue; D.set([ux, uz, d[2] / rp.size, d[3]], nd * 4); nd++; }
    gl.uniform1i(u('uND'), nd); gl.uniform4fv(u('uDrops[0]'), D);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.sT[g.cur]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, g.sF[1 - g.cur]); gl.drawArrays(gl.TRIANGLES, 0, 3); g.cur = 1 - g.cur;
  }
  _render(ctx, snap) {
    const gl = ctx.gl;
    if (this._failed === gl) return;
    if (!this._g || this._g.gl !== gl) { this._free(); try { this._g = this._init(gl); } catch (e) { this._failed = gl; console.error(e); return; } }
    const g = this._g, rp = this.ripples, hq = ctx.hq && ctx.fbo && ctx.color;
    // ripples: fixed-rate steps, the frame's drops go in with the first one
    if (rp && this._rc) {
      let n = Math.min(4, Math.floor(this._acc * rp.rate)); this._acc -= n / rp.rate; if (this._acc > 1) this._acc = 0;
      if (!n && (this._drops.length || this._shift[0] || this._shift[1])) n = 1;
      const drops = this._drops.splice(0);
      for (let k = 0; k < n; k++) this._step(g, k ? null : drops);
    }
    if (hq) {
      this._targets(g, ctx);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ctx.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, g.rF); gl.blitFramebuffer(0, 0, ctx.w, ctx.h, 0, 0, ctx.w, ctx.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ctx.fG); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, g.wF); gl.blitFramebuffer(0, 0, ctx.w, ctx.h, 0, 0, ctx.w, ctx.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, g.wF);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, ctx.fbo); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.viewport(0, 0, ctx.w, ctx.h); const df = gl.getParameter(gl.DEPTH_FUNC);
    const p = g.pW, u = n => { const k = 'w' + n; let m = g.U.get(k); if (m === undefined) { m = gl.getUniformLocation(p, n); g.U.set(k, m); } return m; };
    gl.useProgram(p);
    gl.uniformMatrix4fv(u('uVP'), false, ctx.VP);
    gl.uniform3f(u('uC'), snap.cam[0], snap.level, snap.cam[2]); gl.uniform1f(u('uT'), snap.t);
    gl.uniform4fv(u('uW[0]'), this._W); gl.uniform4fv(u('uW2[0]'), this._W2); gl.uniform1i(u('uWN'), this.waves.length);
    const on = rp && this._rc ? 1 : 0;
    gl.uniform4f(u('uRipC'), on ? this._rc[0] : 0, on ? this._rc[1] : 0, rp ? rp.size : 1, on); gl.uniform1f(u('uRipK'), rp ? rp.height : 0); gl.uniform1f(u('uRipPx'), 1 / g.res);
    const s0 = ctx.sky[0], s1 = ctx.sky[1], dc = this.deepColor, sc = this.shallowColor;
    gl.uniform3f(u('uCam'), ctx.cam[0], ctx.cam[1], ctx.cam[2]); gl.uniform3f(u('uLT'), ctx.sun[0], ctx.sun[1], ctx.sun[2]); gl.uniform3f(u('uSunC'), ctx.sunC[0], ctx.sunC[1], ctx.sunC[2]);
    gl.uniform3f(u('uSky0'), s0[0] / 255, s0[1] / 255, s0[2] / 255); gl.uniform3f(u('uSky1'), s1[0] / 255, s1[1] / 255, s1[2] / 255);
    gl.uniform3f(u('uAmbS'), ctx.ambS[0], ctx.ambS[1], ctx.ambS[2]); gl.uniform3f(u('uFogC'), ctx.fogC[0], ctx.fogC[1], ctx.fogC[2]);
    gl.uniform3f(u('uDeep'), dc[0] / 255, dc[1] / 255, dc[2] / 255); gl.uniform3f(u('uShal'), sc[0] / 255, sc[1] / 255, sc[2] / 255);
    gl.uniform1f(u('uFogD'), ctx.fogD); gl.uniform1f(u('uGlit'), this.glitter); gl.uniform1f(u('uFoam'), this.foam); gl.uniform1f(u('uClar'), 1 / Math.max(.05, this.clarity)); gl.uniform1f(u('uAmp'), Math.max(.05, this._amp));
    gl.uniform1f(u('uHQ'), hq ? 1 : 0); gl.uniform1f(u('uR'), this.radius); gl.uniform1f(u('uNear'), ctx.near); gl.uniform1f(u('uFar'), ctx.far); gl.uniform1f(u('uA'), ctx.A); gl.uniform1f(u('uDf'), ctx.D); gl.uniform2f(u('uRes'), ctx.w, ctx.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ctx.tD); gl.uniform1i(u('uD'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, hq ? g.rT : null); gl.uniform1i(u('uRefr'), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, g.sT[g.cur]); gl.uniform1i(u('uRip'), 2);
    gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthFunc(df);
  }
  bound() { return this.radius; }
}
DN.Ocean = Ocean;
DN.ocean = o => new Ocean(o);

// ---------------------------------------------------------------- time of day: sun, sky, light and fog from the clock
const SKY_KEYS = [
  // sun elevation (degrees): sky top, horizon, sun colour, ambient, sky ambient, ground ambient, fog density
  [-18, [6, 9, 26], [18, 26, 58], [.22, .28, .45], .32, [.22, .27, .48], [.08, .08, .12], .006],
  [-6, [22, 30, 78], [190, 110, 96], [.6, .4, .45], .36, [.4, .38, .6], [.2, .15, .18], .0055],
  [3, [60, 86, 170], [255, 168, 104], [1.6, .82, .45], .42, [.55, .55, .78], [.45, .32, .26], .005],
  [14, [70, 120, 215], [236, 206, 170], [1.55, 1.2, .85], .48, [.6, .66, .86], [.45, .4, .32], .0034],
  [40, [56, 118, 230], [190, 220, 250], [1.45, 1.36, 1.22], .5, [.6, .7, .9], [.45, .4, .35], .0027]
];
App.prototype.timeOfDay = function (hours, o) {
  o = o || {}; const hr = ((hours % 24) + 24) % 24; this._tod = hr;
  const maxEl = o.maxElevation === undefined ? 62 : o.maxElevation, el = Math.sin((hr - 6) / 12 * Math.PI) * maxEl * (hr > 6 && hr < 18 ? 1 : 1.2);
  const az = (o.azimuth === undefined ? 0 : o.azimuth) + (hr - 6) / 12 * Math.PI;
  let i = 0; while (i < SKY_KEYS.length - 2 && el > SKY_KEYS[i + 1][0]) i++;
  const a = SKY_KEYS[i], b = SKY_KEYS[i + 1], t = clamp((el - a[0]) / (b[0] - a[0]), 0, 1), L = (x, y) => Array.isArray(x) ? x.map((v, k) => v + (y[k] - v) * t) : x + (y - x) * t;
  const e = this.env, er = el * Math.PI / 180, below = el < -2;
  // below the horizon the light comes from the moon, high in the opposite sky
  const dir = below ? [-Math.cos(az) * .5, .75, -Math.sin(az) * .5 + .3] : [Math.cos(az) * Math.cos(er), Math.max(.04, Math.sin(er)), Math.sin(az) * Math.cos(er) * .6 + .35 * Math.cos(er)];
  e.sky = [L(a[1], b[1]), L(a[2], b[2])]; e.sun = V3.norm(dir); e.sunColor = L(a[3], b[3]); e.ambient = L(a[4], b[4]); e.ambSky = L(a[5], b[5]); e.ambGround = L(a[6], b[6]); e.fogD = L(a[7], b[7]); e.fogColor = null;
  e.diffuse = below ? .55 : 1;
  const low = clamp(1 - Math.abs(el) / 18, 0, 1);
  Object.assign(e.fx, { rays: low * (below ? 0 : 1), stars: clamp((-el - 4) / 10, 0, 1), clouds: o.clouds === undefined ? .45 : o.clouds, bloom: .45 + low * .2, exp: below ? 1.15 : 1 });
  this.emit('timeofday', hr, el);
  return this;
};

// ---------------------------------------------------------------- animals: birds, fish, deer and dolphins, drawn straight from their bodies
const ANIMAL_DEF = {
  birds: { count: 24, radius: 60, height: 22, color: [238, 238, 236], wing: [150, 156, 166], beak: [240, 170, 60] },
  fish: { count: 36, radius: 18, color: [176, 196, 214], fin: [120, 150, 180] },
  deer: { count: 6, radius: 30, color: [150, 98, 58], belly: [214, 190, 160] },
  dolphins: { count: 3, radius: 40, color: [118, 132, 146], belly: [210, 214, 220] }
};
class Animals extends Node {
  constructor(kind, o) {
    o = o || {}; super(o); this.type = 'animals'; this.kind = kind;
    const d = ANIMAL_DEF[kind]; if (!d) throw new Error('[daynight] unknown animals: ' + kind);
    this.opts = Object.assign({}, d, o); this.terrain = o.terrain || null; this.ocean = o.ocean || null; this.pickable = false;
    this.center = v3(o.center || [0, 0, 0]); this.rnd = DN.random(o.seed === undefined ? 3 : o.seed); this.list = []; this.flee = o.flee !== false;
    // fish and dolphins need deep water: move the centre off the land if it has to
    if ((kind === 'fish' || kind === 'dolphins') && this.terrain) { const need = kind === 'fish' ? 3 : 4.5, rr = this.opts.radius * .8, ok = (x, z) => { if (this._ground(x, z) > this._water() - need) return false; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; if (this._ground(x + Math.cos(a) * rr, z + Math.sin(a) * rr) > this._water() - 1.5) return false; } return true; }; if (!ok(this.center[0], this.center[2])) { let best = null; for (let r = 8; r < 260 && !best; r += 8) for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283, x = this.center[0] + Math.cos(a) * r, z = this.center[2] + Math.sin(a) * r; if (ok(x, z)) { best = [x, this.center[1], z]; break; } } if (best) this.center = best; } }
    for (let i = 0; i < this.opts.count; i++) this.list.push(this._spawn(i));
  }
  _ground(x, z) { return this.terrain ? this.terrain.heightAt(x, z) : 0; }
  _water() { return this.ocean ? this.ocean._wp[1] : (this.terrain ? this.terrain._wp[1] + this.terrain.water : 0); }
  _spawn(i) {
    const r = this.rnd, c = this.center, R = this.opts.radius, k = this.kind;
    const ang = r() * Math.PI * 2, dist = Math.sqrt(r()) * R, x = c[0] + Math.cos(ang) * dist, z = c[2] + Math.sin(ang) * dist;
    if (k === 'birds') return { p: [x, c[1] + this.opts.height + (r() - .5) * 8, z], v: [Math.cos(ang + 1.6) * 6, 0, Math.sin(ang + 1.6) * 6], ph: r() * 6, flap: 1, up: [0, 1, 0], s: .85 + r() * .3 };
    if (k === 'fish') { let px = x, pz = z; for (let t = 0; t < 30 && this.terrain && this._ground(px, pz) > this._water() - 1.6; t++) { const a2 = r() * 6.283, d2 = Math.sqrt(r()) * R; px = c[0] + Math.cos(a2) * d2; pz = c[2] + Math.sin(a2) * d2; } const y = Math.max(this._water() - 1 - r() * 2, this._ground(px, pz) + .6); return { p: [px, Math.min(y, this._water() - .6), pz], v: [Math.cos(ang) * 1.2, 0, Math.sin(ang) * 1.2], ph: r() * 6, s: .7 + r() * .5 }; }
    if (k === 'deer') { let p = [x, 0, z]; if (this.terrain) { const q = this._landNear(x, z); if (q) p = q; } p[1] = this._ground(p[0], p[2]); return { p, yaw: r() * 6.28, speed: 0, mode: 'graze', t: r() * 4, ph: r() * 6, head: 0, target: null, s: .9 + r() * .25, stag: i === 0 }; }
    if (k === 'dolphins') return { a: r() * 6.28, rad: R * (.55 + r() * .45), dir: r() < .5 ? 1 : -1, leap: -1, cool: 2 + r() * 5, p: [x, this._water() - 1.2, z], v: [0, 0, 0], s: .9 + r() * .2, ph: r() * 6 };
  }
  _landNear(x, z) { const T = this.terrain, w = this._water(); for (let k = 0; k < 60; k++) { const a = this.rnd() * 6.28, d = this.rnd() * this.opts.radius, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (T.heightAt(px, pz) > w + 2 && T.normalAt(px, pz)[1] > .85) return [px, 0, pz]; } return null; }
  _simulate(dt, app) {
    if (dt <= 0) return; dt = Math.min(dt, .05);
    const L = this.list, o = this.opts, c = this.center, cam = app.camera.position, k = this.kind;
    if (k === 'birds' || k === 'fish') {
      const fish = k === 'fish', maxS = fish ? 2.4 : 11, minS = fish ? .6 : 6, nr = fish ? 1.6 : 6, sep = fish ? .6 : 2.6, w = this._water();
      for (const a of L) {
        let al = [0, 0, 0], co = [0, 0, 0], se = [0, 0, 0], n = 0;
        for (const b of L) { if (a === b) continue; const dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 > nr * nr * 4) continue; n++; al = V3.add(al, b.v); co = V3.add(co, b.p); if (d2 < sep * sep) se = V3.sub(se, V3.scale([dx, dy, dz], 1 / Math.max(.05, d2))); }
        let acc = [0, 0, 0];
        if (n) { acc = V3.add(acc, V3.scale(V3.sub(V3.scale(al, 1 / n), a.v), .8)); acc = V3.add(acc, V3.scale(V3.sub(V3.scale(co, 1 / n), a.p), fish ? .5 : .3)); }
        acc = V3.add(acc, V3.scale(se, fish ? 2.5 : 6));
        const home = [c[0] - a.p[0], 0, c[2] - a.p[2]], hd = Math.hypot(home[0], home[2]); if (hd > o.radius) acc = V3.add(acc, V3.scale(home, (hd - o.radius) / hd * (fish ? .6 : .25)));
        if (fish) {
          const floor = this.terrain ? this._ground(a.p[0], a.p[2]) + .5 : w - 8, top = w - .5, mid = (Math.max(floor, w - 4) + top) / 2;
          acc[1] += (mid - a.p[1]) * .8; if (a.p[1] < floor + .4) acc[1] += 4; if (a.p[1] > top) acc[1] -= 4;
          if (floor > top - .3) acc = V3.add(acc, V3.scale(home, 1 / Math.max(1, hd) * 3));
          const dc = V3.dist(a.p, cam); if (this.flee && dc < 4) acc = V3.add(acc, V3.scale(V3.norm(V3.sub(a.p, cam)), 8));
        } else {
          const want = c[1] + o.height + Math.sin(a.ph * .1) * 4, gy = this._ground(a.p[0], a.p[2]) + 8; acc[1] += (Math.max(want, gy) - a.p[1]) * .4;
          acc = V3.add(acc, [Math.sin(app.time * .2 + a.ph) * 1.5, 0, Math.cos(app.time * .17 + a.ph) * 1.5]);
        }
        if (!fish) { const gy = this._ground(a.p[0], a.p[2]); if (a.p[1] < gy + 4) { acc[1] += (gy + 4 - a.p[1]) * 3; } }
        const vOld = a.v.slice();
        a.v = V3.add(a.v, V3.scale(acc, dt)); let sp = V3.len(a.v); if (sp > maxS) a.v = V3.scale(a.v, maxS / sp); if (sp < minS) a.v = V3.scale(a.v, minS / Math.max(sp, 1e-3)); sp = V3.len(a.v);
        a.p = V3.add(a.p, V3.scale(a.v, dt));
        if (fish) {
          const floor = this.terrain ? this._ground(a.p[0], a.p[2]) + .4 : w - 8, top = w - .45;
          if (floor > top - .25) { a.p[0] -= a.v[0] * dt * 2; a.p[2] -= a.v[2] * dt * 2; const h2 = V3.norm([c[0] - a.p[0], 0, c[2] - a.p[2]]); a.v = V3.scale(h2, Math.max(1, V3.len(a.v))); if (this._ground(a.p[0], a.p[2]) + .4 > top - .25) { a.p[0] += (c[0] - a.p[0]) * .25; a.p[2] += (c[2] - a.p[2]) * .25; } }
          const fl2 = this.terrain ? this._ground(a.p[0], a.p[2]) + .4 : floor;
          if (a.p[1] < fl2) { a.p[1] = fl2; a.v[1] = Math.max(0, a.v[1]); } if (a.p[1] > top) { a.p[1] = top; a.v[1] = Math.min(0, a.v[1]); }
        }
        if (!fish) { const gy = this._ground(a.p[0], a.p[2]) + 2.5; if (a.p[1] < gy) { a.p[1] = gy; a.v[1] = Math.max(a.v[1], 1); } }
        // banking: lean into the turn
        const turn = (vOld[0] * a.v[2] - vOld[2] * a.v[0]) / Math.max(1e-3, sp * sp) / dt;
        a.bank = (a.bank || 0) + (clamp(-turn * (fish ? .2 : 1.4), -.9, .9) - (a.bank || 0)) * Math.min(1, dt * 3);
        // birds flap when climbing or slow and glide otherwise
        if (!fish) { const climb = a.v[1] / sp; a.flap = a.flap + ((climb > .05 || sp < 8 || Math.sin(app.time * .3 + a.ph * 3) > .4 ? 1 : 0) - a.flap) * Math.min(1, dt * 2); a.ph += dt * (fish ? 0 : 9.5) * (.3 + a.flap * .7); }
        else a.ph += dt * (6 + sp * 4);
      }
    } else if (k === 'deer') {
      const w = this._water();
      for (const a of L) {
        a.t -= dt; const dc = Math.hypot(a.p[0] - cam[0], a.p[2] - cam[2]);
        if (this.flee && dc < 14 && cam[1] - a.p[1] < 12 && a.mode !== 'run') { a.mode = 'run'; a.t = 3 + this.rnd() * 2; const aw = Math.atan2(a.p[2] - cam[2], a.p[0] - cam[0]); a.target = [a.p[0] + Math.cos(aw) * 26, 0, a.p[2] + Math.sin(aw) * 26]; }
        if (a.t <= 0) {
          if (a.mode === 'graze' || a.mode === 'look') { a.mode = 'walk'; a.t = 4 + this.rnd() * 6; const q = this.terrain ? this._landNear(c[0], c[2]) : [c[0] + (this.rnd() - .5) * o.radius, 0, c[2] + (this.rnd() - .5) * o.radius]; a.target = q || a.p.slice(); }
          else { a.mode = this.rnd() < .7 ? 'graze' : 'look'; a.t = 3 + this.rnd() * 5; a.target = null; }
        }
        let want = 0;
        if (a.target) {
          const dx = a.target[0] - a.p[0], dz = a.target[2] - a.p[2], d = Math.hypot(dx, dz);
          if (d < 1.2) { a.target = null; a.mode = 'graze'; a.t = 3 + this.rnd() * 4; }
          else { const ty = Math.atan2(dx, dz); let dy = ty - a.yaw; while (dy > Math.PI) dy -= 6.2832; while (dy < -Math.PI) dy += 6.2832; a.yaw += clamp(dy, -dt * 2.2, dt * 2.2); want = a.mode === 'run' ? 7.5 : 1.3; }
        }
        a.speed += (want - a.speed) * Math.min(1, dt * 3);
        const nx = a.p[0] + Math.sin(a.yaw) * a.speed * dt, nz = a.p[2] + Math.cos(a.yaw) * a.speed * dt;
        if (!this.terrain || (this._ground(nx, nz) > w + .8 && this.terrain.normalAt(nx, nz)[1] > .7)) { a.p[0] = nx; a.p[2] = nz; } else { a.yaw += 1.5; a.target = null; }
        a.p[1] = this._ground(a.p[0], a.p[2]);
        a.ph += dt * (a.speed * 2.6 + (a.speed > .05 ? 2 : 0));
        a.head += ((a.mode === 'graze' && a.speed < .3 ? 1 : a.mode === 'look' ? -.4 : 0) - a.head) * Math.min(1, dt * 2.5);
      }
    } else if (k === 'dolphins') {
      const w = this._water();
      for (const a of L) {
        a.a += dt * a.dir * 7 / a.rad; let x = c[0] + Math.cos(a.a) * a.rad, z = c[2] + Math.sin(a.a) * a.rad;
        if (this.terrain && this._ground(x, z) > w - 3.5 && a.leap < 0) { a.rad = Math.max(8, a.rad * .9); x = c[0] + Math.cos(a.a) * a.rad; z = c[2] + Math.sin(a.a) * a.rad; }
        let y = w - 1.3 + Math.sin(app.time * 1.3 + a.ph) * .3;
        if (a.leap < 0) { a.cool -= dt; if (a.cool < 0) { a.leap = 0; if (this.ocean) this.ocean.splash(x, z, 1.6, 1); } }
        if (a.leap >= 0) { a.leap += dt; const T = 1.5, s = a.leap / T; y = w - 1.3 + Math.sin(Math.min(1, s) * Math.PI) * 3.6; if (s >= 1) { a.leap = -1; a.cool = 3 + this.rnd() * 6; if (this.ocean) this.ocean.splash(x, z, 2.2, 1.2); if (this.app) this.app.burst('splash', [x, w, z], 26, { r: .6 }); } }
        const np = [x, y, z]; a.v = V3.scale(V3.sub(np, a.p), 1 / dt); a.p = np;
        if (a.leap >= 0 && this.app && Math.abs(y - w) < .3) this.app.burst('splash', [x, w, z], 6, { r: .4 });
      }
    }
  }
  _draw(R, app) {
    const cam = app.camera, k = this.kind, o = this.opts;
    for (const a of this.list) {
      if (!cam.sees(a.p, k === 'deer' ? 3 : 2)) continue;
      if (Math.hypot(a.p[0] - cam.position[0], a.p[2] - cam.position[2]) > (k === 'fish' ? 80 : 260)) continue;
      if (k === 'birds') drawBird(R, a, o); else if (k === 'fish') drawFish(R, a, o); else if (k === 'deer') drawDeer(R, a, o); else drawDolphin(R, a, o);
    }
  }
}
// a body frame from a velocity: forward f, right r, up u (rolled by bank)
function frame(v, bank) {
  const f = V3.norm(v), r0 = Math.hypot(f[0], f[2]) < 1e-3 ? [1, 0, 0] : V3.norm([f[2], 0, -f[0]]), u0 = [f[1] * r0[2] - f[2] * r0[1], f[2] * r0[0] - f[0] * r0[2], f[0] * r0[1] - f[1] * r0[0]];
  const cb = Math.cos(bank || 0), sb = Math.sin(bank || 0), r = V3.add(V3.scale(r0, cb), V3.scale(u0, sb)), u = V3.add(V3.scale(u0, cb), V3.scale(r0, -sb));
  return { f, r, u: u[1] < 0 ? V3.scale(u, -1) : u };
}
const at = (p, F, x, y, z) => [p[0] + F.r[0] * x + F.u[0] * y + F.f[0] * z, p[1] + F.r[1] * x + F.u[1] * y + F.f[1] * z, p[2] + F.r[2] * x + F.u[2] * y + F.f[2] * z];
function drawBird(R, a, o) {
  const s = a.s, F = frame(a.v, a.bank), p = a.p, W = (x, y, z) => at(p, F, x * s, y * s, z * s);
  R.cap(W(0, 0, -.24), W(0, .01, .18), .075 * s, .06 * s, o.color, NO_OUT);
  R.ball(...W(0, .05, .25), .055 * s, o.color, NO_OUT);
  R.poly([W(-.02, .04, .29), W(.02, .04, .29), W(0, .03, .38)], o.beak, NO_OUT);
  R.poly([W(-.09, 0, -.22), W(.09, 0, -.22), W(0, 0, -.4)], o.wing, NO_OUT);
  const fl = Math.sin(a.ph) * .75 * a.flap + .12 * (1 - a.flap), fl2 = fl * 1.4 + .1;
  for (const sd of [-1, 1]) {
    const sh = W(sd * .05, .03, .04), sh2 = W(sd * .05, .03, -.1);
    const el = [sd * (.05 + .3 * Math.cos(fl)), .03 + .3 * Math.sin(fl)], tip = [el[0] + sd * .32 * Math.cos(fl2), el[1] + .32 * Math.sin(fl2)];
    const e1 = W(el[0], el[1], .06), e2 = W(el[0], el[1], -.12), t1 = W(tip[0], tip[1], -.02), t2 = W(tip[0], tip[1], -.12);
    R.poly([sh, e1, e2, sh2], o.color, NO_OUT); R.poly([e1, t1, t2, e2], o.wing, NO_OUT);
  }
}
function drawFish(R, a, o) {
  const s = a.s, F = frame(a.v, a.bank), p = a.p, sw = Math.sin(a.ph) * .07, W = (x, y, z) => at(p, F, x * s, y * s, z * s);
  R.cap(W(sw * .5, 0, -.2), W(-sw * .2, 0, .14), .05 * s, .075 * s, o.color, NO_OUT);
  R.poly([W(sw, 0, -.22), W(sw * 2.2, .1, -.36), W(sw * 2.2, -.1, -.36)], o.fin, NO_OUT);
  R.poly([W(0, .06, .02), W(0, .13, -.06), W(0, .05, -.12)], o.fin, NO_OUT);
}
function drawDeer(R, a, o) {
  const s = a.s, p = a.p, cy = Math.cos(a.yaw), syw = Math.sin(a.yaw), F = { f: [syw, 0, cy], r: [cy, 0, -syw], u: [0, 1, 0] }, W = (x, y, z) => at(p, F, x * s, y * s, z * s), col = o.color;
  const run = a.mode === 'run', lift = run ? Math.abs(Math.sin(a.ph)) * .12 : 0, bh = 1.02 + lift;
  R.cap(W(0, bh, -.48), W(0, bh + .05, .42), .25 * s, .27 * s, col, NO_OUT);
  R.ball(...W(0, bh + .08, -.62), .07 * s, [245, 245, 240], NO_OUT);
  // neck and head: up when looking, down to the grass when grazing
  const hd = a.head, nb = W(0, bh + .14, .5), ht = hd > 0 ? [0, bh + .9 - hd * 1.45, .78 + hd * .25] : [0, bh + .78 - hd * .3, .72], nt = W(...ht);
  R.cap(nb, nt, .12 * s, .085 * s, col, NO_OUT);
  const snout = W(ht[0], ht[1] - .1 - hd * .05, ht[2] + .26); R.cap(nt, snout, .1 * s, .06 * s, col, NO_OUT);
  R.ball(...snout, .04 * s, [40, 30, 26], NO_OUT);
  for (const sd of [-1, 1]) { R.poly([W(sd * .06, ht[1] + .06, ht[2] - .02), W(sd * .22, ht[1] + .2, ht[2] - .1), W(sd * .09, ht[1] + .02, ht[2] - .12)], col, NO_OUT); }
  if (a.stag) for (const sd of [-1, 1]) { const b = W(sd * .05, ht[1] + .08, ht[2] - .05), t1 = W(sd * .25, ht[1] + .55, ht[2] - .2), t2 = W(sd * .4, ht[1] + .7, ht[2] + .05), t3 = W(sd * .12, ht[1] + .5, ht[2] + .1); R.cap(b, t1, .025 * s, .018 * s, [210, 190, 160], NO_OUT); R.cap(t1, t2, .018 * s, .01 * s, [210, 190, 160], NO_OUT); R.cap(V3.lerp(b, t1, .5), t3, .016 * s, .01 * s, [210, 190, 160], NO_OUT); }
  // legs: a walk (or a gallop) swings each one about its hip; feet stay on the ground
  const legs = [[-.16, .36, 0], [.16, .36, Math.PI], [-.16, -.4, Math.PI], [.16, -.4, 0]];
  for (const [lx, lz, off] of legs) {
    const hip = W(lx, bh - .1, lz), sp = a.speed > .05 ? Math.min(1, a.speed / 1.3) : 0, sw = Math.sin(a.ph + off + (run && lz < 0 ? .8 : 0)) * (run ? .55 : .3) * sp;
    const lift2 = Math.max(0, Math.cos(a.ph + off)) * .16 * sp, fx = p[0] + (F.r[0] * lx + F.f[0] * (lz + sw)) * s, fz = p[2] + (F.r[2] * lx + F.f[2] * (lz + sw)) * s;
    const foot = [fx, (R.__dnGround ? R.__dnGround(fx, fz) : p[1]) + .04 + lift2, fz], knee = V3.lerp(hip, foot, .5); knee[0] += F.f[0] * .07 * s * (lz > 0 ? 1 : -1); knee[2] += F.f[2] * .07 * s * (lz > 0 ? 1 : -1);
    R.cap(hip, knee, .07 * s, .045 * s, col, NO_OUT); R.cap(knee, foot, .04 * s, .028 * s, col, NO_OUT); R.ball(...foot, .035 * s, [44, 34, 28], NO_OUT);
  }
}
function drawDolphin(R, a, o) {
  const s = a.s, v = V3.len(a.v) > .1 ? a.v : [Math.cos(a.a + 1.57 * a.dir), 0, Math.sin(a.a + 1.57 * a.dir)], F = frame(v, 0), p = a.p, W = (x, y, z) => at(p, F, x * s, y * s, z * s), col = o.color;
  const fl = Math.sin(a.ph + (a.p[1] * 2)) * .08;
  R.cap(W(0, fl, -1), W(0, 0, .6), .12 * s, .3 * s, col, NO_OUT);
  R.cap(W(0, -.02, .6), W(0, -.05, 1.05), .22 * s, .07 * s, col, NO_OUT);
  R.cap(W(0, -.12, -.6), W(0, -.12, .5), .1 * s, .2 * s, o.belly, NO_OUT);
  R.poly([W(0, .25, .1), W(0, .62, -.28), W(0, .22, -.38)], col, NO_OUT);
  R.poly([W(0, fl, -1), W(-.45, fl * 2, -1.3), W(-.3, fl * 2, -1.05)], col, NO_OUT); R.poly([W(0, fl, -1), W(.45, fl * 2, -1.3), W(.3, fl * 2, -1.05)], col, NO_OUT);
  for (const sd of [-1, 1]) R.poly([W(sd * .2, -.15, .35), W(sd * .55, -.35, .05), W(sd * .22, -.18, .1)], col, NO_OUT);
}
DN.Animals = Animals;
DN.animals = (kind, o) => {
  const a = new Animals(kind, o);
  // deer feet need the ground while drawing
  if (kind === 'deer' && a.terrain) { const T = a.terrain, d = a._draw.bind(a); a._draw = (R, app) => { R.__dnGround = (x, z) => T.heightAt(x, z); d(R, app); R.__dnGround = null; }; }
  return a;
};

DN.license = 'MIT';
if (typeof module !== 'undefined' && module.exports) module.exports = DN;
root.DN = root.daynight = DN;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : this);
