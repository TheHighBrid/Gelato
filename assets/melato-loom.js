/* Melato | hook-space garment renderer. Units are one garment width, seconds and radians. */
(function(){
'use strict';
if(window.MelatoLoom)return;
const PI=Math.PI,TAU=PI*2,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,
smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)},wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec2 mapUV;
layout(location=2) in vec3 detail;
uniform vec2 viewport;
uniform vec4 origin,pose,cloth;
uniform float kind;
out vec2 uv;
out vec3 surface;
out vec3 attr;
void main(){
 vec3 v=position; if(kind==3.)v.y*=pose.z;
 float yaw=pose.x, roll=pose.y, u=clamp((v.y-.16)/max(pose.z,.01),0.,1.);
 float flex=u*u*(3.-2.*u);
 if(kind < .5){
   float arm=detail.x;
   float lag=arm<0.?cloth.y:cloth.z;
   float sleeve=abs(arm);
   float bend=cloth.x*flex + sleeve*lag*u*u;
   float pleat=sin(v.x*33.+u*4.)*.006+sin(v.x*57.-u*7.)*.003;
   v.z+=flex*(pleat+.035*cloth.w+arm*lag*.56);
   v.x+=bend;
   v.y-=abs(bend)*(.18*u)+sin(u*11.+v.x*9.)*.006*flex*cloth.w;
   yaw+=flex*pose.w+arm*lag*.55*u;
 }
 if(kind==1. || kind==3. || kind==4.){yaw=0.;roll=0.;}
 if(kind==1.)v.z-=smoothstep(.094,.137,v.y)*cloth.w;
 float a=cos(yaw),b=sin(yaw);
 v.xz=mat2(a,-b,b,a)*v.xz;
 a=cos(roll);b=sin(roll);
 v.xy=mat2(a,b,-b,a)*v.xy;
 vec2 pixel=origin.xy+origin.z*v.xy;
 gl_Position=vec4(pixel/viewport*vec2(2.,-2.)+vec2(-1.,1.),-(origin.w+v.z)*.16,1.);
 surface=v;attr=detail;uv=mapUV;
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;in vec3 surface;in vec3 attr;
uniform sampler2D frontTex,backTex;
uniform vec4 tone;
uniform float kind;
out vec4 result;
void main(){
 vec3 rgb; float alpha=1.;
 if(kind==4.){
   alpha=exp(-dot(uv,uv)*4.5)*tone.z;
   rgb=vec3(.145,.102,.065);
 }else if(kind==3. || kind==1.){
   float t=uv.y;
   float chrome=.295+.26*cos(6.28*(t-.25))+.29*exp(-pow(abs(t-.26)*9.,2.))+.41*exp(-pow(abs(t-.90)*12.,2.));
   rgb=vec3(chrome)*vec3(1.,1.,.98)+.045*sin(surface.x*4.);
 }else if(kind==2.){
   float grain=sin(surface.y*690.+sin(surface.x*40.)+surface.x*64.);
   rgb=vec3(.37,.218,.132)*(.85+.19*uv.y+.08*grain);
 }else{
   if((attr.z>.5)==gl_FrontFacing)discard;
   vec4 texel=attr.z>.5?texture(backTex,uv):texture(frontTex,uv);
   if(texel.a<.27)discard;
   vec3 norm=normalize(cross(dFdx(surface),dFdy(surface)));
   if(norm.z<0.)norm=-norm;
   float edge=1.-norm.z;
   float l=dot(norm,normalize(vec3(-.55,-.57,1.)));
   float occlusion=1.-tone.x*.16*(.65+abs(surface.x));
   float rim=tone.y*edge*edge*(.55+.45*norm.x);
   rgb=texel.rgb*(.87+.18*l)*occlusion+rim*vec3(1.,.95,.87);
 }
 rgb=mix(rgb,vec3(.976,.972,.96),tone.w);
 result=vec4(rgb*alpha,alpha);
}`;
// Indexed lofts. Every ring shares endpoints so the two texture projections meet at the seam.
function grid(cols,rows,fn,V=[],I=[]){
 const start=V.length/8;
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  V.push(...fn(i/cols,j/rows));
  if(j&&i){const q=start+j*(cols+1)+i;I.push(q-cols-2,q-1,q,q-cols-2,q,q-cols-1)}
 }
 return {V,I};
}
function silhouette(image,baked){
 const w=256,h=Math.round(w*image.height/image.width),c=document.createElement('canvas');
 c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.drawImage(image,0,0,w,h);
 const pixels=ctx.getImageData(0,0,w,h).data;
 let rows=[],left=w,right=0;
 for(let y=0;y<h;y++){
  let l=w,r=0;
  for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]>130){l=Math.min(l,x);r=x}
  if(r-l>12){left=Math.min(left,l);right=Math.max(right,r)}
  rows.push([l,r]);
 }
 const first=rows.findIndex(([l,r])=>r-l>(baked?32:17)),last=rows.findLastIndex(([l,r])=>r-l>12);
 if(first<0||last<=first)throw Error('Empty rack artwork');
 const span=right-left,center=(left+right)*.5;
 function section(t){
  const row=Math.round(mix(first,last,t)),[l,r]=rows[row];
  return [(l-center)/span,(r-center)/span];
 }
 return {height:(last-first)/span,section,uv:(x,t,rev)=>[(center+(rev?-x:x)*span+.5)/w,(mix(first,last,t)+.5)/h]};
}
function garment(data,front,back){
 const a=silhouette(front,data.bakedHanger),b=back?silhouette(back,data.bakedHanger):a;
 const h=clamp(a.height,.78,1.26),sleeved=/track-jacket/.test(data.handle);
 const V=[],I=[];
 // Each arm and the trunk has its own elliptical section and bending weight.
 for(let arm of (sleeved?[0,-1,1]:[0]))for(let face of [0,1]){
  const source=face?b:a;
  grid(arm?14:32,arm?86:108,(v,t)=>{
   const y=arm?mix(.095,1,t):t;
   const [l,r]=a.section(y),[fl,fr]=source.section(y);
   const left=face?-fr:fl,right=face?-fl:fr;
   function band(lo,hi){
    if(!sleeved)return [lo,hi];
    const cut=.26+.019*Math.sin(y*PI)+.012*smooth(.72,1,y);
    const L=clamp(-cut,lo,hi),R=clamp(cut,lo,hi);
    if(arm<0)return [lo,Math.min(hi,L+.002)];
    if(arm>0)return [Math.max(lo,R-.002),hi];
    return [L,R];
   }
   let [lo,hi]=band(l,r),[s,e]=band(left,right);
   const u=.5-.5*Math.cos(PI*v),x=mix(lo,hi,u);
   const d=arm?Math.min(.119,(hi-lo)*.63):Math.min(.111,(hi-lo)*.35)*(.87+.13*Math.sin(PI*y));
   const depth=d*Math.pow(Math.sin(PI*v),.77)*(face?-1:1);
   const z=depth+(arm?.006+.012*Math.sin(PI*y):0);
   let uv=source.uv(mix(s,e,u),y,face);
   return [x,.132+y*h,z,...uv,arm,y,face];
  },V,I)
 }
 return {V,I,h};
}
class Studio{
 constructor(canvas,gl){
  this.canvas=canvas;this.gl=gl;const g=gl;
  const p=this.prog=g.createProgram();
  for(let [type,src] of [[g.VERTEX_SHADER,vertex],[g.FRAGMENT_SHADER,fragment]]){
   const sh=g.createShader(type);g.shaderSource(sh,src);g.compileShader(sh);
   if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));
   g.attachShader(p,sh);g.deleteShader(sh);
  }
  g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
  g.useProgram(p);this.U={};
  for(let k of ['viewport','origin','pose','cloth','kind','tone','frontTex','backTex'])this.U[k]=g.getUniformLocation(p,k);
  g.uniform1i(this.U.frontTex,0);g.uniform1i(this.U.backTex,1);
  this.white=g.createTexture();g.bindTexture(g.TEXTURE_2D,this.white);
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
  g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
  this.rail=this.mesh(grid(1,1,(u,v)=>[u,v-.5,0,u,v,0,0,0]));
  this.shade=this.mesh(grid(1,1,(u,v)=>[u-.5,(v-.5)*.11,0,2*u-1,2*v-1,0,0,0]));
  // Bent steel wire with the shank on the viewer side of the rod.
  this.hook=this.mesh(grid(8,52,(v,t)=>{
   const a=v*TAU,arc=PI*clamp(t/.50),tail=clamp((t-.5)*2);
   const r=.028+.0046*Math.cos(a);
   return [r*.78*Math.cos(arc)+.022*tail,
    .009-r*Math.sin(arc)+tail*.135, -r*Math.cos(arc)+.0046*Math.sin(a),0,v,0,0,0]
  }));
  this.wood=this.mesh(grid(12,44,(u,v)=>{
   const x=(v-.5)*.414;
   return [x,.204+Math.abs(x)*.46+.017*Math.cos(u*TAU),.022*Math.sin(u*TAU),0,u,0,0,0]
  }));
 }
 mesh({V,I}){
  const g=this.gl,vao=g.createVertexArray(),v=g.createBuffer(),i=g.createBuffer();
  g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,v);g.bufferData(g.ARRAY_BUFFER,new Float32Array(V),g.STATIC_DRAW);
  for(let j=0;j<3;j++){g.enableVertexAttribArray(j);g.vertexAttribPointer(j,[3,2,3][j],g.FLOAT,false,32,[0,12,20][j])}
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,i);g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),g.STATIC_DRAW);
  return {vao,v,i,n:I.length}
 }
 texture(image){
  const g=this.gl,t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,image);g.generateMipmap(g.TEXTURE_2D);return t
 }
 release(a){
  const g=this.gl;
  if(a.mesh){g.deleteBuffer(a.mesh.v);g.deleteBuffer(a.mesh.i);g.deleteVertexArray(a.mesh.vao)}
  if(a.front)g.deleteTexture(a.front);if(a.back)g.deleteTexture(a.back);
  a.front=a.back=a.mesh=null;
 }
 begin(w,h,dpr){
  const g=this.gl,c=this.canvas;
  const W=Math.round(w*dpr),H=Math.round(h*dpr);
  if(c.width!==W||c.height!==H){c.width=W;c.height=H;g.viewport(0,0,W,H)}
  g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.uniform2f(this.U.viewport,w,h);
  g.uniform4f(this.U.cloth,0,0,0,0);g.uniform4f(this.U.pose,0,0,1,0)
 }
 draw(mesh,kind,x,y,width,z,shade,shine,opacity,wash,front,back){
  const g=this.gl,u=this.U;
  g.uniform4f(u.origin,x,y,width,z);g.uniform1f(u.kind,kind);g.uniform4f(u.tone,shade,shine,opacity,wash);
  g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,front||this.white);
  g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,back||front||this.white);
  g.bindVertexArray(mesh.vao);g.drawElements(g.TRIANGLES,mesh.n,g.UNSIGNED_SHORT,0)
 }
}
function create(root,fallback,canvas,gl){
 const studio=new Studio(canvas,gl),U=studio.U,g=gl;
 const nodes=new Map(),$=s=>{if(!nodes.has(s))nodes.set(s,root.querySelector('[data-rack-'+s+']'));return nodes.get(s)},vp=$('viewport'),stage=$('stage'),art=$('art'),turn=$('turn');
 const items=[...root.querySelectorAll('[data-rack-item]')],abort=new AbortController(),signal=abort.signal;
 const motion=matchMedia('(prefers-reduced-motion: reduce)'),fr=document.documentElement.lang.startsWith('fr');
 const on=(el,event,fn,options={})=>el.addEventListener(event,fn,{signal,...options});
 const buttons=[...stage.querySelectorAll('[data-rack-side]')];
 const rack=items.map((el,i)=>{
  let data=JSON.parse(el.querySelector('script').textContent);
  if(data.back&&data.angles.some(a=>a.url===data.back&&a.degrees!==180)&&!data.angles.some(a=>a.degrees===180))data.back=null;
  return {el,data,i,x:i,v:0,s:0,sv:0,hem:0,hv:0,l:0,lv:0,r:0,rv:0,tw:0,tv:0,mid:0,oldV:0,
   heavy:/velour|fur/.test(data.handle),light:/tee|satin/.test(data.handle),h:1.06,gen:0}
 });
 const lastIndex=rack.length-1;
 let focus=Math.min(2,lastIndex),pos=focus,target=pos,speed=0,active=-1,visible=false,raf=0,stamp=0,acc=0,still=0;
 let departure=0,held=null,phase=0,dir=0,next=null,angle=0,goal=0,omega=0,coast=false,drag=null;
 let panX=0,panY=0,gripX=0,gripY=0,zoom=0,zoomGoal=0,photo=false,prevFocus,prevOverflow;
 let rect,frame,slot,unit,pitch,anchor,failed=false;
 const liftZone=document.createElement("span");liftZone.className="ml-grab";vp.append(liftZone);
 const controller={root,stage,abort,drawer:$('drawer'),sizes:$('sizes'),addBtn:$('add'),msg:$('msg'),selected:null,current:null};
 // Drawer logic is shared with the existing Shopify rack.
 Object.setPrototypeOf(controller,fallback.prototype);
 const inside=document.createElement('img');inside.className='ml-inside';inside.hidden=true;inside.draggable=false;art.append(inside);
 controller.destroy=()=>{
  if(signal.aborted)return;
  abort.abort();cancelAnimationFrame(raf);resize.disconnect();observer.disconnect();clearTimeout(wheelTimer);
  if(stage.open){stage.close();document.documentElement.style.overflow=prevOverflow}
  stage.hidden=true;stage.classList.remove('ml-hold');stage.style.removeProperty('--ml-fade');
  rack.forEach(a=>{a.gen++;studio.release(a);a.el.removeAttribute('inert')});
  for(const mesh of [studio.hook,studio.rail,studio.shade,studio.wood])studio.release({mesh});
  g.deleteTexture(studio.white);g.deleteProgram(studio.prog);
  canvas.remove();inside.remove();liftZone.remove();root.classList.remove('ml-on','ml-ready','mrack--js');delete root.__mrack;
 };
 function revert(){
  if(failed||signal.aborted)return;
  failed=true;controller.destroy();root.dataset.flat='1';root.__mrack=photoRack(root,fallback)
 }
 function wake(){
  still=0;
  if(!raf&&(visible||held)&&!document.hidden&&!signal.aborted)raf=requestAnimationFrame(tick)
 }
 function size(){
  rect=vp.getBoundingClientRect();frame=held?stage.getBoundingClientRect():rect;
  slot=held?art.getBoundingClientRect():null;
  unit=Math.min(rect.width*.71,(rect.height-26)/1.435);
  pitch=unit*(rect.width<700?.568:.615);anchor=unit*.086;
  wake()
 }
 function image(src){
  return new Promise((resolve,reject)=>{
   let img=new Image();img.crossOrigin='anonymous';img.decoding='async';
   img.onload=()=>resolve(img);img.onerror=reject;img.src=src;
  })
 }
 async function prepare(a,reverse){
  if(a.loading||a.back||(!reverse&&a.front))return;
  a.loading=true;let gen=++a.gen;
  try{
   const img=a.el.querySelector('img');
   const f=img.complete&&img.naturalWidth&&new URL(img.src,location.href).origin===location.origin?img:await image(a.data.front);
   if(signal.aborted||gen!==a.gen)return;
   if(!a.front){
    let model=garment(a.data,f,null);a.h=model.h;
    a.front=studio.texture(f);a.mesh=studio.mesh(model);wake();
   }
   if(a.data.back&&(held===a||Math.abs(pos-a.i)<1.6)){
    const b=await image(a.data.back);
    if(signal.aborted||gen!==a.gen)return;
    const model=garment(a.data,f,b);studio.release({mesh:a.mesh});
    a.back=studio.texture(b);a.mesh=studio.mesh(model);wake()
   }
  }catch(e){if(!signal.aborted&&gen===a.gen)revert()}
  finally{if(gen===a.gen)a.loading=false}
 }
 function warm(){
  if(!pitch)return;
  const near=Math.ceil(rect.width/(2*pitch)+.75);
  for(let a of rack){
   const d=Math.abs(a.i-pos);
   if(d<near+.35||a===held){
    if(!a.front||a.data.back&&!a.back&&(a===held||d<1.6))prepare(a,true)
   }else if(d>near+1.25&&(a.front||a.loading)){
    a.gen++;a.loading=false;studio.release(a)
   }else if(a.back&&d>2.4){g.deleteTexture(a.back);a.back=null}
  }
 }
 function label(i){
  if(active===i)return;
  active=i;let a=rack[i],d=a.data;
  $('caption').textContent=d.title+' / '+d.price;$('counter').textContent=String(i+1).padStart(2,'0')+' / '+rack.length;
  $('prev').disabled=i===0;$('next').disabled=i===lastIndex;
  $('live').textContent=d.title+', '+(i+1)+' / '+rack.length;
 }
 function resetRail(){
  pos=target;speed=0;
  for(const a of rack){
   a.x=a.i;a.mid=a.i-pos;
   a.v=a.s=a.sv=a.hem=a.hv=a.l=a.lv=a.r=a.rv=a.tw=a.tv=a.oldV=0
  }
 }
 function select(i,immediate=false){
  focus=clamp(i,0,lastIndex);target=focus;
  if(immediate||motion.matches)resetRail();
  wake()
 }
 function setZoom(v){
  zoomGoal=v;panX=0;panY=0;$('zoom').setAttribute('aria-pressed',String(!!v));wake()
 }
 function hideInside(){photo=false;inside.hidden=true;art.classList.remove('ml-detail');root.querySelector('[data-rack-side="open"]').setAttribute('aria-pressed','false')}
 function showInside(){
  if(!held?.data.openViews.length)return;
  if(photo){hideInside();wake();return}
  photo=true;inside.style.scale="1";inside.style.translate="none";setZoom(0);coast=false;goal=angle;omega=0;
  inside.alt=held.data.title+(fr?' • Intérieur':' • Inside');
  inside.src=held.data.openViews.at(-1).url;inside.hidden=false;art.classList.add('ml-detail');wake()
 }
 function start(i){
  if(held||!rack[i])return;
  held=rack[i];controller.selected=i;controller.current=held.data;
  const d=held.data;dir=1;clearTimeout(wheelTimer);next=null;angle=goal=omega=zoom=zoomGoal=panX=panY=gripX=gripY=0;coast=false;
  select(i);hideInside();setZoom(0);controller.closeDrawer(true);
  $('name').textContent=d.title;$('price').textContent=d.price;$('pdp').href=d.url;
  $('stage-count').textContent=(i+1)+' / '+rack.length;
  $('stage-prev').disabled=i===0;$('stage-next').disabled=i===lastIndex;
  root.querySelector('[data-rack-side="back"]').hidden=!d.back;root.querySelector('[data-rack-side="open"]').hidden=!d.openViews.length;
  turn.min=d.back?0:-36;turn.max=d.back?360:36;turn.value=0;
  stage.setAttribute('aria-label',d.title);stage.hidden=false;stage.classList.add('ml-hold');
  prevFocus=document.activeElement;prevOverflow=document.documentElement.style.overflow;
  document.documentElement.style.overflow='hidden';stage.style.setProperty('--ml-fade','0');
  stage.prepend(canvas);stage.showModal();stage.scrollTop=0;$('close').focus({preventScroll:true});size();
  if(motion.matches)phase=1
 }
 function backToRail(index=null){
  if(!held)return;
  controller.closeDrawer(true);hideInside();setZoom(0);drag=null;next=index;departure=wrap(angle);dir=-1;coast=false;goal=angle;omega=0;
  if(motion.matches)phase=0;wake()
 }
 function seat(){
  let a=held;held=null;dir=0;controller.selected=controller.current=null;
  if(!motion.matches){a.hv+=.42;a.lv-=.56;a.rv+=.51;a.sv+=.19}
  stage.close();stage.hidden=true;stage.classList.remove('ml-hold');vp.append(canvas);
  document.documentElement.style.overflow=prevOverflow;
  size();if(next!==null){const j=next;next=null;start(j)}
  else (prevFocus?.isConnected&&prevFocus!==document.body?prevFocus:vp).focus({preventScroll:true})
 }
 function requestAngle(deg){
  if(!held)return;hideInside();coast=false;if(dir<0)angle=departure;dir=1;next=null;
  goal=angle+wrap(deg*PI/180-angle);
  if(motion.matches){angle=goal;omega=0}
  wake()
 }
 // Fixed-step semi-implicit springs stay consistent on 60/120 Hz displays.
 const h=1/120,transferIn=.44,transferOut=.38;
 function spring(a,p,v,to,f,d){
  a[v]+=((to-a[p])*f*f-2*d*f*a[v])*h;a[p]+=a[v]*h
 }
 function step(){
  const reduced=motion.matches;
  if(held){
   phase=clamp(phase+h*dir/(dir>0?transferIn:transferOut));
   if(reduced)phase=dir<0?0:1;
   if(phase===0&&dir<0){seat();return}
   if(reduced){angle=goal;omega=0;coast=false;gripX=gripY=0}
   else if(!drag||drag.kind!=='spin'){
    if(coast){
     omega*=Math.exp(-4.9*h);angle+=omega*h;
     if(Math.abs(omega)<.26){coast=false;let face=Math.round(angle/PI)*PI;goal=Math.abs(face-angle)<.23?face:angle}
    }else{omega+=((goal-angle)*169-22*omega)*h;angle+=omega*h}
    if(!held.data.back){angle=clamp(angle,-.63,.63);goal=clamp(goal,-.63,.63)}
   }
   if(!drag&&!reduced){gripX*=.93;gripY*=.93}
   zoom=mix(zoom,zoomGoal,reduced?1:.13)
  }
  if(reduced){pos=target;speed=0}
  else if(drag?.kind==='sift'){pos=target;speed=0}
  else {
   speed+=((target-pos)*256-speed*29)*h;pos+=speed*h;
   if(pos<0||pos>lastIndex){pos=clamp(pos,0,lastIndex);speed=0}
  }
  if(Math.abs(pos-target)<.0001&&Math.abs(speed)<.003){pos=target;speed=0}
  const spread=smooth(0,.36,phase),finger=drag?.kind==='sift'?drag:null;
  for(let a of rack){
   const d=a.i-(held?.i??0);
   const gap=held&&d?Math.sign(d)*.62*spread*Math.exp(-.42*(Math.abs(d)-1)):0;
   const local=finger&&a.i===finger.i?clamp(finger.dx/pitch,-1.5,1.5)*.39:0;
   const aim=a.i+gap+local;
   if(reduced){a.x=aim;a.v=0;continue}
   spring(a,'x','v',aim,23,.84);
  }
  // Ordered unilateral constraints. Neighbours are displaced only once a gap closes.
  for(let pass=0;!reduced&&pass<3;pass++)for(let i=1;i<rack.length;i++){
   let a=rack[i-1],b=rack[i],compression=.76-(b.x-a.x);
   if(compression>0){
    const share=finger?.i===i-1?.08:finger?.i===i?.92:.5;
    a.x-=share*compression;b.x+=(1-share)*compression;
    let impulse=Math.max(0,a.v-b.v)*.56;
    a.v-=impulse;b.v+=impulse;a.sv-=impulse*.065;b.sv+=impulse*.065
   }
  }
  for(let a of rack){
   const vel=mix(a.oldV,(a.x-pos-a.mid)/h,.33);
   const kick=clamp(vel-a.oldV,-5,5);a.oldV=vel;a.mid=a.x-pos;
   if(reduced){a.s=a.hem=a.l=a.r=a.tw=a.sv=a.hv=a.lv=a.rv=a.tv=0;continue}
   const weight=a.heavy?.82:a.light?1.27:1;
   const spin=a===held?clamp(omega,-10,10):0,draw=a===held?Math.sin(phase*PI):0;
   a.sv+=kick*.058;a.hv-=kick*.025;
   // A weighted hanger settles before the hem and sleeves; no perpetual rubbery wobble.
   spring(a,'s','sv',a===held?-gripX*.0007:0,9.7*weight,.68);
   spring(a,'hem','hv',a.s*.39-.016*draw,12*weight,.62);
   spring(a,'l','lv',a.hem*.52-.021*draw-.005*spin,10.6*weight,.61);
   spring(a,'r','rv',a.hem*.43+.022*draw-.004*spin,11.5*weight,.62);
   spring(a,'tw','tv',clamp(-spin*.034-vel*.012,-.32,.32),13*weight,.75);
   a.s=clamp(a.s,-.19,.19);a.hem=clamp(a.hem,-.1,.1)
  }
 }
 function render(){
  if(!rect.width||!frame.height||!pitch||pitch<1)return;
  let i=clamp(Math.round(pos),0,lastIndex);
  label(i);warm();
  if(!root.classList.contains('ml-ready')){
   if(!rack[i].front||rack.some(a=>Math.abs(a.i-pos)<=1&&!a.mesh))return;
   root.classList.add('ml-ready')
  }
  let w=frame.width,H=frame.height;
  // Overlap clearing the rail, lifting the hanger and revealing the inspection surface.
  const fade=smooth(.12,.94,phase),travel=smooth(.06,.96,phase),lift=smooth(0,.25,phase)*(1-smooth(.38,.92,phase));
  const ox=held?rect.left-frame.left:0,oy=held?rect.top-frame.top:0,bar=oy+anchor;
  studio.begin(w,H,Math.min(devicePixelRatio||1,held?2:1.8,Math.sqrt(3000000/(w*H))));
  if(held){
   const opacity=fade.toFixed(3);
   if(stage.style.getPropertyValue('--ml-fade')!==opacity)stage.style.setProperty('--ml-fade',opacity);
   let rotation=held.data.back?((angle%TAU)+TAU)%TAU:angle;
   const value=String(Math.round(rotation*180/PI));
   if((document.activeElement!==turn||!turn.matches(':active'))&&turn.value!==value)turn.value=value;
   for(let b of buttons){
    let key=b.dataset.rackSide,pressed=String(photo?key==='open':key!=='open'&&Math.abs(wrap(rotation-(key==='angle'?.56:key==='back'?PI:0)))<.14);
    if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed)
   }
  }
  let visiblePieces=[];
  for(let a of rack){
   let picked=a===held,d=a.x-pos;
   let x=ox+rect.width/2+d*pitch,y=bar,W=unit,z=-Math.min(3,Math.abs(d))*.13;
   let yaw=-Math.sign(d)*smooth(0,1.55,Math.abs(d))*1.015;
   let wash=fade*.94,atten=clamp(Math.abs(d));
   if(picked){
    const aw=Math.min(slot.width*.97,slot.height/(a.h+.19));
    const endY=slot.top-frame.top+(slot.height-aw*(a.h+.14))/2;
    x=mix(x,slot.left-frame.left+slot.width/2+gripX+panX*zoom,travel);
    y=mix(bar,endY+gripY+panY*zoom,travel)-unit*.104*lift;
    const zoomScale=1+zoom*.75;
    W=mix(unit,aw*zoomScale,travel);y-=(zoomScale-1)*aw*.58*travel;
    z+=smooth(.18,.55,phase)*1.55;
    yaw=mix(yaw,dir<0?departure:angle,smooth(.22,.95,phase))+.105*Math.sin(phase*PI);
    wash=0;atten*=1-travel;
   }
   a.drawX=x;a.drawY=y;a.drawW=W;a.drawYaw=yaw;
   if(!picked&&fade>.999)continue;
   if(!a.mesh||x+W*.7<0||x-W*.7>w||picked&&photo)continue;
   visiblePieces.push({a,x,y,W,z,yaw,wash,atten,picked})
  }
  g.depthMask(false);
  for(let {a,x,y,W,z,yaw,wash,picked} of visiblePieces)
   studio.draw(studio.shade,4,x-a.s*W,y+W*(a.h+.183),W*(.95-.4*Math.abs(Math.sin(yaw))),z,0,0,.18*(1-wash),wash);
  g.depthMask(true);
  g.uniform4f(U.pose,0,0,unit*.029/w,0);
  if(fade<.999)studio.draw(studio.rail,3,0,bar,w,0,0,0,1,.935*fade);
  for(let {a,x,y,W,z,yaw,wash,atten,picked} of visiblePieces){
   g.uniform4f(U.pose,yaw,a.s,a.h,a.tw);
   g.uniform4f(U.cloth,0,0,0,Math.min(3,Math.abs(a.mid))*.13);
   studio.draw(studio.hook,1,x,y,W,(picked?smooth(.2,.5,phase)*1.55:0),0,0,1,wash);
   if(!a.data.bakedHanger&&/track-jacket/.test(a.data.handle))studio.draw(studio.wood,2,x,y,W,z,0,0,1,wash);
   g.uniform4f(U.cloth,a.hem,a.l,a.r,picked?Math.sin(PI*phase)*dir:0);
   studio.draw(a.mesh,0,x,y,W,z,atten,a.heavy?.138:.048,1,wash,a.front,a.back)
  }
 }
 function tick(now){
  raf=0;if(signal.aborted||(!visible&&!held)||document.hidden){stamp=acc=0;return}
  acc+=stamp?Math.min(.066,(now-stamp)/1000):h;stamp=now;
  while(acc>=h){step();acc-=h}
  render();
  const moving=drag||held&&(phase<1||dir<0||coast||Math.abs(omega)>.003||Math.abs(angle-goal)>.0005||Math.abs(zoomGoal-zoom)>.001||Math.abs(gripX)+Math.abs(gripY)>.1)||speed||pos!==target||
    rack.some(a=>Math.abs(a.sv)+Math.abs(a.hv)+Math.abs(a.lv)+Math.abs(a.rv)+Math.abs(a.tv)+Math.abs(a.v)>.004);
  if(moving)still=0;
  if((moving||++still<4)&&!raf)raf=requestAnimationFrame(tick);else if(!raf)stamp=0
 }
 function hit(e){
  const x=e.clientX-rect.left,y=e.clientY-rect.top;
  const sorted=rack.filter(a=>a.mesh&&Math.abs(x-a.drawX)<a.drawW*(.51-.19*Math.abs(Math.sin(a.drawYaw)))&&y>=a.drawY-10&&y<a.drawY+a.drawW*(a.h+.16));
  return sorted.sort((a,b)=>Math.abs(a.mid)-Math.abs(b.mid))[0]
 }
 function down(e){
  if(!e.isPrimary||e.button!==0||drag)return;
  const a=held||hit(e),node=e.currentTarget,canPull=!held&&e.clientY-rect.top<rect.height*.21;
  let kind='sift';
  if(held){
   if(dir<0)angle=departure;dir=1;next=null;coast=false;goal=angle;omega=0;
   kind=zoomGoal?'pan':e.clientY-slot.top<slot.height*.18?'grip':'spin';
  }
  drag={kind,canPull,i:a?.i,id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,last:e.timeStamp,v:0,base:pos,ang:angle,gx:gripX,gy:gripY,px:panX,py:panY,node};
  if(!held){target=pos;speed=0}
  if(held||canPull)node.setPointerCapture(e.pointerId);wake()
 }
 function move(e){
  if(!drag||drag.id!==e.pointerId)return;
  let d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(!d.moved&&Math.hypot(dx,dy)<5)return;
  if(!d.moved&&d.kind==='sift'&&Math.abs(dy)>Math.abs(dx)*1.25){
   if(!d.canPull||d.i==null||motion.matches){drag=null;wake();return}
   d.kind='pull';start(d.i);dir=0
  }
  if(!d.moved&&!d.node.hasPointerCapture(d.id))d.node.setPointerCapture(d.id);

  if(!d.moved&&d.kind==='spin'&&Math.abs(dy)>Math.abs(dx)*1.35)d.kind='grip';
  d.moved=true;
  if(e.timeStamp>d.last)d.v=mix(d.v,clamp((dx-d.dx)*1000/(e.timeStamp-d.last),-2400,2400),.42);
  d.dx=dx;d.dy=dy;d.last=e.timeStamp;
  if(d.kind==='sift'){
   target=clamp(d.base-dx/pitch,0,lastIndex);
   if(motion.matches)pos=target;
  }else if(d.kind==='pull'){
   phase=clamp(.025+Math.abs(dy)/(unit*.57));gripX=clamp(dx,-60,60);
  }else if(d.kind==='spin'){
   if(photo)hideInside();
   const gain=PI/(slot.width*.78);
   angle=goal=held.data.back?d.ang+dx*gain:clamp(d.ang+dx*gain,-.63,.63);
   omega=clamp(d.v*gain,-13,13);
  }else if(d.kind==='pan'){
   panX=clamp(d.px+dx,-slot.width*.4,slot.width*.4);panY=clamp(d.py+dy,-slot.height*.42,slot.height*.42);
   if(photo)inside.style.translate=panX+'px '+panY+'px';
  }else{
   gripX=clamp(d.gx+dx,-slot.width*.23,slot.width*.23);gripY=clamp(d.gy+dy,-slot.height*.13,slot.height*.32)
  }
  wake()
 }
 function end(e){
  if(!drag||e.pointerId!==drag.id)return;
  const d=drag;drag=null;
  const cancel=e.type!=='pointerup',speedNow=cancel||e.timeStamp-d.last>85||motion.matches?0:d.v;
  if(d.node.hasPointerCapture(d.id))d.node.releasePointerCapture(d.id);
  if(d.kind==='sift'){
   if(!cancel&&!d.moved&&d.i!=null)start(d.i);
   else select(Math.round(target-clamp(speedNow*.105/pitch,-1.2,1.2)))
  }else if(d.kind==='pull'){
   if(cancel||phase<.29)backToRail();else dir=1
  }else if(d.kind==='spin'){
   omega=held.data.back?clamp(speedNow*PI/(slot.width*.78),-10,10):0;coast=Math.abs(omega)>.55;
   if(!coast)omega=0;
   goal=angle
  }else if(!cancel&&d.kind==='grip'&&d.dy>slot.height*.24)backToRail();
  wake()
 }
 let wheelTimer;
 on(vp,'pointerleave',()=>{if(drag?.kind==='sift'&&!drag.moved&&!drag.node.hasPointerCapture(drag.id)){drag=null;wake()}});
 for(let el of [vp,art]){
  on(el,'pointerdown',down);on(el,'pointermove',move);
  for(let type of ['pointerup','pointercancel'])on(el,type,end);
  on(el,'lostpointercapture',e=>{if(e.target===el&&!el.hasPointerCapture(e.pointerId))end(e)});
 }
 on(vp,'wheel',e=>{
  if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;
  const v=clamp(target+e.deltaX/pitch*(e.deltaMode===1?16:1),0,lastIndex);
  if(target!==v){e.preventDefault();target=v;wake();clearTimeout(wheelTimer);wheelTimer=setTimeout(()=>select(Math.round(target)),110)}
 },{passive:false});
 on(vp,'keydown',e=>{
  if(['Enter',' '].includes(e.key)){e.preventDefault();start(active)}
  if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();select(e.key==='Home'?0:e.key==='End'?lastIndex:focus+(e.key==='ArrowRight'?1:-1),true)}
 });
 for(let direction of [-1,1]){
  let key=direction===1?'next':'prev';
  on($(key),'click',()=>select(focus+direction));
  on($('stage-'+key),'click',()=>{if(held&&rack[held.i+direction])backToRail(held.i+direction)})
 }
 on($('close'),'click',()=>backToRail());
 on(stage,'cancel',e=>{e.preventDefault();if(!$('drawer').hidden)controller.closeDrawer();else backToRail()});
 on(stage,'keydown',e=>{
  if(!$('drawer').hidden){if(e.key==='Tab')controller.trapDrawer(e);return}
  if(e.target===turn)return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();requestAngle(clamp(goal*180/PI+(e.key==='ArrowRight'?30:-30),held.data.back?-1e6:-36,held.data.back?1e6:36))}
 });
 for(let b of buttons)on(b,'click',()=>{const side=b.dataset.rackSide;if(side==='open')showInside();else requestAngle(side==='back'?180:side==='angle'?32:0)});
 on(turn,'input',()=>{hideInside();angle=goal=Number(turn.value)*PI/180;coast=false;omega=0;dir=1;next=null;wake()});
 on($('zoom'),'click',()=>{setZoom(zoomGoal?0:1);inside.style.scale=zoomGoal?'1.6':'1';inside.style.translate='none'});
 on($('avail'),'click',()=>controller.openDrawer());on($('drawer-close'),'click',()=>controller.closeDrawer());on($('add'),'click',()=>controller.addToCart());
 on(inside,'error',()=>{hideInside();wake()});
 on(canvas,'webglcontextlost',revert);
 on(stage,'scroll',size,{passive:true});on(window,'resize',size,{passive:true});
 on(motion,'change',()=>{
  if(motion.matches){resetRail();coast=false;omega=0;gripX=gripY=0;angle=goal;drag=null;if(held&&dir===0)dir=1}
  wake()
 });
 on(document,'visibilitychange',()=>{
  acc=stamp=0;
  if(document.hidden){cancelAnimationFrame(raf);raf=0;coast=false;omega=0;goal=angle}
  else wake()
 });
 const resize=new ResizeObserver(size),observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;acc=stamp=0;wake()},{rootMargin:'240px'});
 root.classList.add('mrack--js','ml-on');
 canvas.className='ml-canvas';canvas.setAttribute('aria-hidden','true');vp.append(canvas);
 for(let a of rack){a.el.inert=true;a.mid=a.i-pos}
 const hint=root.querySelector('.mrack__hint');
 if(hint)hint.textContent=fr?'Glissez pour parcourir. Tirez sur un cintre ou touchez une pièce.':'Slide to browse. Pull a hanger or tap a piece to take it off the rail.';
 const caption=$('caption');
 on(caption,'click',()=>start(active));caption.tabIndex=0;caption.setAttribute('role','button');
 on(caption,'keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();start(active)}});
 resize.observe(vp);resize.observe(art);observer.observe(root);size();return controller
}
// Maintain the product-photo path if a browser does not expose WebGL2.
function photoRack(root,Fallback){
 const flat=new Fallback(root),hint=root.querySelector('.mrack__hint');
 if(hint)hint.textContent=document.documentElement.lang.startsWith('fr')?'Glissez pour parcourir. Touchez une pièce pour voir les photos.':'Slide to browse. Tap a piece to inspect the photos.';
 for(const d of flat.data){
  if(d?.back&&d.angles.some(a=>a.url===d.back&&a.degrees!==180)&&!d.angles.some(a=>a.degrees===180))d.back=null
 }
 const tickRail=flat.tick,oldSpace=flat.makeSpace,turnViews=flat.resolveAngleBracket;
 flat.makeSpace=function(index,returning){
  const done=oldSpace.call(this,index,returning);
  if(!motionOff()&&this.selected==null)tickRail.call(this);
  return done
 };
 function motionOff(){return matchMedia('(prefers-reduced-motion: reduce)').matches}
 flat.resolveAngleBracket=function(views,yaw){
  const result=turnViews.call(this,views,yaw);
  if(result){
   // Dampen the residual tilt near the primary-photo switch.
   result.residual*=1-smooth(.19,.5,result.blend);
  }
  return result
 };
 return flat
}

window.MelatoLoom=(root,Fallback)=>{
 if(root.dataset.flat||!root.querySelector('[data-rack-item]')||!root.querySelector('[data-rack-stage]'))return null;
 try{
  let canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
  if(gl)return create(root,Fallback,canvas,gl)
 }catch(e){console.warn('Rack renderer unavailable',e)}
 return photoRack(root,Fallback)
};
})();
