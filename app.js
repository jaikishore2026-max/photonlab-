const $=id=>document.getElementById(id), PI=Math.PI, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const canvasPalettes={
 light:{bg:'#eee7dc',grid:'#ded3c1',guide:'#9b8c76',laser:'#a76a25',detector:'#167f91',housing:'#e1d5c2',housingBorder:'#a99983',well:'#f6f0e5',ink:'#3d352c',muted:'#756b5e',coupler:'#ebe2d3',couplerBorder:'#aa9b85',component:'#665b4e',heater:'#a85340',heaterFill:'#f1e1d5',heaterInk:'#765c50',marker:'#fff0cc',substrate:'#d9cdb9',substrateSide:'#b9aa92',chip:'#f0e8da',chipEdge:'#c9bba4',cladding:'#e7dfd1',silicon:'#71818a',core:'#576a73',coreLight:'#e6f4f2',siliconLight:'#d7d0c3',metal:'#8c928e',floor:'#d1c5b2',wall:'rgba(122,139,145,.24)',haze:'#e8e1d7'},
 dark:{bg:'#15120f',grid:'#2a231c',guide:'#75624e',laser:'#e5a95c',detector:'#e5a95c',housing:'#30251b',housingBorder:'#76573a',well:'#211b16',ink:'#f3ede4',muted:'#b5aa99',coupler:'#33271d',couplerBorder:'#805b38',component:'#c4b39b',heater:'#d97742',heaterFill:'#3d261c',heaterInk:'#e6b69a',marker:'#f2c276',substrate:'#211b16',substrateSide:'#15120f',chip:'#191512',chipEdge:'#59412c',cladding:'#262019',silicon:'#8f806b',core:'#c49b68',coreLight:'#f7d8a4',siliconLight:'#5b4b3b',metal:'#a8794d',floor:'#191511',wall:'rgba(180,127,74,.19)',haze:'#15120f'}
};
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
let mesh=2,mode='ideal',theta=PI/2,phi=0,inputs=[.72,.42,.28],target=[[1,0],[0,1]],raf=0,start=performance.now(),statusTimer;
let cameraMode='overview',cameraYaw=-PI/2,cameraPitch=.78,cameraDistance=760,cameraFov=62,cameraTarget={x:0,y:0,z:25},cameraPosition={x:-430,y:-105,z:56},cameraTransition=null,cameraKeys=new Set(),lastCameraFrame=0;
let motionEnabled=!reducedMotion.matches,pointerDrag=null,pulseStart=performance.now(),stageResizeObserver;
const C=(re=0,im=0)=>({re,im}),add=(a,b)=>C(a.re+b.re,a.im+b.im),mul=(a,b)=>C(a.re*b.re-a.im*b.im,a.re*b.im+a.im*b.re),conj=a=>C(a.re,-a.im),abs2=a=>a.re*a.re+a.im*a.im,expi=p=>C(Math.cos(p),Math.sin(p));
function mzi(t,p){const s=Math.sin(t/2),c=Math.cos(t/2),e=expi(p);return [[mul(e,C(s)),C(c)],[mul(e,C(c)),C(-s)]]}
function matrix3(t,p){const out=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>C(i===j?1:0)));const pairs=[[0,1],[1,2],[0,1]];pairs.forEach(([a,b],k)=>{const m=mzi(t+(k-1)*.12,p+(k-1)*.2),next=out.map(r=>r.slice());for(let i=0;i<3;i++){next[i][a]=add(mul(out[i][a],m[0][0]),mul(out[i][b],m[1][0]));next[i][b]=add(mul(out[i][a],m[0][1]),mul(out[i][b],m[1][1]))}for(let i=0;i<3;i++)out[i]=next[i]});return out}
function activeMatrix(){return mesh===2?mzi(theta,phi):matrix3(theta,phi)}
function cmul(A,B){return A.map(row=>B[0].map((_,j)=>row.reduce((s,x,k)=>add(s,mul(x,B[k][j])),C())))}
function apply(A,x){return A.map(r=>r.reduce((s,a,k)=>add(s,mul(a,C(x[k])),),C()))}
function real(A){return A.map(r=>r.map(x=>x.re))}function norm(x){return Math.sqrt(x.reduce((s,v)=>s+v*v,0))}function fmt(x,n=3){return Number(x).toFixed(n)}
const vectorLength=v=>Math.hypot(v.x,v.y,v.z);
const normalized=v=>{const length=vectorLength(v)||1;return {x:v.x/length,y:v.y/length,z:v.z/length}};
function poseForCamera(kind,config={}){
 const yaw=config.yaw??cameraYaw,pitch=config.pitch??cameraPitch;
 if(kind==='overview'){
  const distance=config.distance??cameraDistance,targetPoint=config.target??cameraTarget,cp=Math.cos(pitch);
  const position={x:targetPoint.x+distance*cp*Math.cos(yaw),y:targetPoint.y+distance*cp*Math.sin(yaw),z:targetPoint.z+distance*Math.sin(pitch)};
  return {position,forward:normalized({x:targetPoint.x-position.x,y:targetPoint.y-position.y,z:targetPoint.z-position.z}),fov:config.fov??cameraFov};
 }
 return {position:config.position??cameraPosition,forward:{x:Math.cos(pitch)*Math.cos(yaw),y:Math.cos(pitch)*Math.sin(yaw),z:Math.sin(pitch)},fov:config.fov??cameraFov};
}
function cameraView(now=performance.now()){
 let pose,viewMode=cameraMode;
 if(cameraTransition){
  const amount=clamp((now-cameraTransition.start)/cameraTransition.duration,0,1),blend=amount*amount*(3-2*amount);
  pose={position:{x:cameraTransition.from.position.x+(cameraTransition.to.position.x-cameraTransition.from.position.x)*blend,y:cameraTransition.from.position.y+(cameraTransition.to.position.y-cameraTransition.from.position.y)*blend,z:cameraTransition.from.position.z+(cameraTransition.to.position.z-cameraTransition.from.position.z)*blend},forward:normalized({x:cameraTransition.from.forward.x+(cameraTransition.to.forward.x-cameraTransition.from.forward.x)*blend,y:cameraTransition.from.forward.y+(cameraTransition.to.forward.y-cameraTransition.from.forward.y)*blend,z:cameraTransition.from.forward.z+(cameraTransition.to.forward.z-cameraTransition.from.forward.z)*blend}),fov:cameraTransition.from.fov+(cameraTransition.to.fov-cameraTransition.from.fov)*blend};
  viewMode=blend<.55?cameraMode:cameraTransition.mode;
 }else pose=poseForCamera(cameraMode);
 const yaw=Math.atan2(pose.forward.y,pose.forward.x),right={x:Math.sin(yaw),y:-Math.cos(yaw),z:0},forward=pose.forward;
 const up=normalized({x:right.y*forward.z-right.z*forward.y,y:right.z*forward.x-right.x*forward.z,z:right.x*forward.y-right.y*forward.x});
 return {...pose,right,up,mode:viewMode};
}
function requestCameraFrame(){
 lastCameraFrame=performance.now();
 if(!raf)raf=requestAnimationFrame(onFrame);
}
function transitionCamera(kind){
 const current=cameraView(),targetState=kind==='overview'
  ?{mode:'overview',yaw:-PI/2,pitch:.78,distance:760,fov:62,target:{x:0,y:0,z:25}}
  :{mode:'inside',yaw:0,pitch:-.035,distance:0,fov:84,position:{x:-430,y:mesh===2?-105:-145,z:56}};
 cameraTransition={from:{position:{...current.position},forward:{...current.forward},fov:current.fov},to:poseForCamera(targetState.mode,targetState),mode:targetState.mode,state:targetState,start:performance.now(),duration:1150};
 syncCameraControl(kind==='inside');
 requestCameraFrame();
}
function cancelCameraTransition(){
 if(!cameraTransition)return;
 const current=cameraView();
 cameraMode='inside';cameraPosition={...current.position};cameraYaw=Math.atan2(current.forward.y,current.forward.x);cameraPitch=Math.asin(clamp(current.forward.z,-1,1));cameraFov=current.fov;cameraTransition=null;
 syncCameraControl(true);
}
function updateCamera(now){
 if(cameraTransition&&now-cameraTransition.start>=cameraTransition.duration){
  const state=cameraTransition.state;cameraMode=state.mode;cameraYaw=state.yaw;cameraPitch=state.pitch;cameraFov=state.fov;
  if(state.mode==='overview'){cameraDistance=state.distance;cameraTarget={...state.target}}
  else cameraPosition={...state.position};
  cameraTransition=null;
  syncCameraControl();
 }
 const elapsed=Math.min((now-lastCameraFrame)/1000,.05);lastCameraFrame=now;
 if(!cameraKeys.size||!elapsed)return;
 const speed=(cameraKeys.has('shift')?520:230)*elapsed,turn=1.35*elapsed;
 if(cameraMode==='inside'){
  const forward={x:Math.cos(cameraPitch)*Math.cos(cameraYaw),y:Math.cos(cameraPitch)*Math.sin(cameraYaw),z:Math.sin(cameraPitch)},right={x:Math.sin(cameraYaw),y:-Math.cos(cameraYaw),z:0};
  if(cameraKeys.has('w')){cameraPosition.x+=forward.x*speed;cameraPosition.y+=forward.y*speed;cameraPosition.z+=forward.z*speed}
  if(cameraKeys.has('s')){cameraPosition.x-=forward.x*speed;cameraPosition.y-=forward.y*speed;cameraPosition.z-=forward.z*speed}
  if(cameraKeys.has('d')){cameraPosition.x+=right.x*speed;cameraPosition.y+=right.y*speed}
  if(cameraKeys.has('a')){cameraPosition.x-=right.x*speed;cameraPosition.y-=right.y*speed}
  if(cameraKeys.has('q'))cameraPosition.z-=speed;
  if(cameraKeys.has('e'))cameraPosition.z+=speed;
 }else{
  const right={x:Math.sin(cameraYaw),y:-Math.cos(cameraYaw)};
  if(cameraKeys.has('a')){cameraTarget.x-=right.x*speed;cameraTarget.y-=right.y*speed}
  if(cameraKeys.has('d')){cameraTarget.x+=right.x*speed;cameraTarget.y+=right.y*speed}
   if(cameraKeys.has('q'))cameraTarget.z-=speed;
   if(cameraKeys.has('e'))cameraTarget.z+=speed;
  if(cameraKeys.has('w'))cameraDistance*=Math.exp(-elapsed*.9);
  if(cameraKeys.has('s'))cameraDistance*=Math.exp(elapsed*.9);
 }
 if(cameraKeys.has('arrowleft'))cameraYaw-=turn;
 if(cameraKeys.has('arrowright'))cameraYaw+=turn;
 if(cameraKeys.has('arrowup'))cameraPitch=Math.min(PI/2-.01,cameraPitch+turn);
 if(cameraKeys.has('arrowdown'))cameraPitch=Math.max(-PI/2+.01,cameraPitch-turn);
}
function zoomCamera(direction){
 cancelCameraTransition();
 if(cameraMode==='inside'){
  const step=direction>0?36:-36,forward={x:Math.cos(cameraPitch)*Math.cos(cameraYaw),y:Math.cos(cameraPitch)*Math.sin(cameraYaw),z:Math.sin(cameraPitch)};
  cameraPosition.x+=forward.x*step;cameraPosition.y+=forward.y*step;cameraPosition.z+=forward.z*step;
 }else cameraDistance=direction>0?Math.max(4,cameraDistance*.78):cameraDistance*1.28;
 drawPic(performance.now());
}
function rangeProgress(el){const p=100*(+el.value-(+el.min))/(+el.max-(+el.min));el.style.setProperty('--progress',p+'%')}
function setStatus(s,kind=''){const el=$('decomposeStatus');el.textContent=s;el.className=`decompose-status ${kind}`}
function clearStatus(defaultText='Target ready · press DECOMPOSE → Φ to verify.'){setStatus(defaultText,'')}
function tooltip(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');clearTimeout(statusTimer);statusTimer=setTimeout(()=>el.classList.remove('show'),2600)}
function matrixEditor(){
 const n=mesh;
 target=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>real(activeMatrix())[i][j]));
 $('matrixEditor').classList.toggle('matrix-editor-3',n===3);
 $('matrixEditor').innerHTML=target.map((r,i)=>r.map((x,j)=>`<div class="matrix-entry"><label for="w-${i}-${j}">w${i+1}${j+1}</label><input id="w-${i}-${j}" type="number" min="-1" max="1" step="0.01" value="${fmt(x,3)}" aria-label="Target weight W row ${i+1}, column ${j+1}"></div>`).join('')).join('');
 document.querySelectorAll('.matrix-entry input').forEach(el=>el.addEventListener('input',()=>{
  const [,i,j]=el.id.match(/w-(\d+)-(\d+)/);
  const value=el.value.trim()===''?NaN:Number(el.value);
  el.setAttribute('aria-invalid',String(!Number.isFinite(value)||value<-1||value>1));
  if(!Number.isFinite(value)||value<-1||value>1){
   setStatus(el.value.trim()===''?'Matrix entry cannot be blank · enter a value from −1 to 1.':'Matrix entry is out of range · enter a value from −1 to 1.','error');
   target[+i][+j]=0;
  }else{
   target[+i][+j]=value;
   clearStatus(mesh===3?'3×3 limitation active · arbitrary decomposition is not supported.':'Target edited · press DECOMPOSE → Φ to check representability.');
  }
 }));
}
function setMatrixFromHardware(){target=real(activeMatrix());target.forEach((r,i)=>r.forEach((x,j)=>{const el=$(`w-${i}-${j}`);if(el)el.value=fmt(x,3)}))}
function weightsPreset(name){
 if(name==='identity'){theta=3*PI;phi=PI}
 if(name==='hadamard'){theta=PI/2;phi=0}
 if(name==='edge'){theta=2*Math.asin(.6);phi=0}
 if(name==='split'){theta=PI/2;phi=0}
 if(name==='random'){theta=Math.random()*4*PI;phi=0}
 syncSliders();
 setMatrixFromHardware();
 renderValues();
 setStatus(mesh===3?`${name.toUpperCase()} preset loaded · 3×3 decomposition remains unsupported.`:`${name.toUpperCase()} preset loaded · W is unitary.`,'success');
 document.querySelectorAll('[data-preset]').forEach(x=>x.classList.toggle('selected',x.dataset.preset===name));
}
function compute(){const ideal=activeMatrix(),n=mesh,x=inputs.slice(0,n);let actual=ideal.map(r=>r.map(a=>C(a.re,a.im)));if(mode==='realistic'){const thetaErr=.04*Math.sin(theta*1.7),phaseCrosstalk=.018*theta,lossAmp=10**(-(.5*.12)/20);actual=(mesh===2?mzi(theta+thetaErr,phi+phaseCrosstalk):matrix3(theta+thetaErr,phi+phaseCrosstalk)).map(r=>r.map(a=>C(a.re*lossAmp,a.im*lossAmp)))}const exact=apply(ideal,x),field=apply(actual,x),optical=field.map(z=>z.re),currents=field.map(z=>abs2(z)*.8);const err=Math.sqrt(optical.reduce((s,y,i)=>s+(y-exact[i].re)**2,0)/(optical.length||1)),scale=norm(exact.map(z=>z.re))||1,fidelity=clamp(100*(1-err/scale),0,100);return {ideal,actual,x,exact,optical,currents,err,fidelity}}
function renderValues(){
 syncSliders();const r=compute(),n=mesh;
 $('outputCompare').innerHTML=Array.from({length:n},(_,i)=>`<div class="output-cell digital"><span class="row-label">y${i+1}</span><span class="vector-value">${fmt(r.exact[i].re,4)}</span></div><div class="output-cell optical"><span class="row-label">y${i+1}</span><span class="vector-value">${fmt(r.optical[i],4)}</span></div>`).join('');
 $('fidelity').textContent=`${r.fidelity.toFixed(2)}%`;
 $('error').textContent=`${(r.err/Math.max(norm(r.exact.map(z=>z.re)),1e-9)*100).toFixed(2)}%`;
 $('photocurrent').textContent=r.currents.map((c,i)=>`y${i+1} ${fmt(c*1000,2)} μA`).join(' · ');
 const p1=20*Math.abs(Math.sin(theta/2)),p2=20*Math.abs(Math.sin(phi/2));
 $('heaterTheta').style.width=`${p1/20*100}%`;$('heaterPhi').style.width=`${p2/20*100}%`;
 $('powerTheta').textContent=`${p1.toFixed(1)} mW`;$('powerPhi').textContent=`${p2.toFixed(1)} mW`;
 $('lossReadout').textContent=mode==='ideal'?'LOSS MODEL · IDEAL':'LOSS · 0.5 dB/cm · COUPLER ±2%';
 $('modeDot').parentElement.classList.toggle('realistic',mode==='realistic');
 $('modeLabel').textContent=mode==='ideal'?'IDEAL':'REALISTIC SOI';
 const field=r.actual[0]?.[0]||C(),topology=mesh===2?'single 2 by 2 MZI with two directional couplers':'3 by 3 Reck-style mesh with three MZI cells';
 $('picCanvas').setAttribute('aria-label',`Illustrative layered photonic chip: ${topology}; ${mesh} inputs and ${mesh} Ge detector outputs; ${mode} mode; ${cameraMode==='inside'?'inside-chip walkthrough; use WASD or arrow keys to navigate':'3D orbit overview'}; θ ${theta.toFixed(3)} radians, φ ${phi.toFixed(3)} radians; input amplitudes ${r.x.map((value,i)=>`x${i+1} ${value.toFixed(2)}`).join(', ')}; output fields ${r.optical.map((value,i)=>`y${i+1} ${value.toFixed(3)}`).join(', ')}.`);
 $('componentHud').textContent=`MZI FIELD · |E₁₁| ${Math.sqrt(abs2(field)).toFixed(4)} · arg ${Math.atan2(field.im,field.re).toFixed(3)} rad · θ ${theta.toFixed(3)} / φ ${phi.toFixed(3)} rad · ${mode.toUpperCase()}`;
 pulseStart=performance.now();
 drawPic(pulseStart,r);
 if(motionEnabled&&!raf&&!$('picCanvas').hidden)raf=requestAnimationFrame(onFrame);
}
function drawPic(now,result=compute()){
 $('clock').textContent=`t = ${((now-start)/1e6).toFixed(3)} ns`;
 const canvas=$('picCanvas'),rect=canvas.getBoundingClientRect();
 if(!rect.width||!rect.height)return;
 const fallback=$('diagramFallback'),context=canvas.getContext('2d');
 if(!context){
  if(raf){cancelAnimationFrame(raf);raf=0}
  canvas.hidden=true;fallback.hidden=false;
  fallback.textContent=`Canvas drawing is unavailable. ${mesh} × ${mesh} ${mesh===2?'single MZI':'three-cell Reck-style mesh'} · ${mesh} inputs and outputs · ${mode==='ideal'?'ideal':'realistic SOI'} mode. Inputs: ${result.x.map((v,i)=>`x${i+1} ${v.toFixed(2)}`).join(', ')}. Outputs: ${result.optical.map((v,i)=>`y${i+1} ${v.toFixed(4)}`).join(', ')}.`;
  return;
 }
 canvas.hidden=false;fallback.hidden=true;
 const dpr=Math.min(devicePixelRatio||1,2),w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const c=context,p=canvasPalettes[document.documentElement.dataset.theme==='dark'?'dark':'light'];
 c.setTransform(w/1000,0,0,h/650,0,0);c.clearRect(0,0,1000,650);
 const backdrop=c.createLinearGradient(0,0,0,650);
 backdrop.addColorStop(0,p.bg);backdrop.addColorStop(.58,p.haze);backdrop.addColorStop(1,p.bg);c.fillStyle=backdrop;c.fillRect(0,0,1000,650);
 const view=cameraView(now),textScale=650/rect.height,near=4,focalLength=325/Math.tan(view.fov*PI/360);
 const toView=(x,y,z=0)=>{
  const dx=x-view.position.x,dy=y-view.position.y,dz=z-view.position.z;
  return {x:dx*view.right.x+dy*view.right.y+dz*view.right.z,y:dx*view.up.x+dy*view.up.y+dz*view.up.z,depth:dx*view.forward.x+dy*view.forward.y+dz*view.forward.z};
 };
 const projectView=point=>[500+point.x*focalLength/Math.max(near,point.depth),325-point.y*focalLength/Math.max(near,point.depth),point.depth];
 const project=(x,y,z=0)=>projectView(toView(x,y,z));
 const fogAlpha=depth=>{
  if(view.mode!=='inside')return 1;
  const amount=clamp((depth-180)/2700,0,1);
  return 1-amount*amount*(3-2*amount);
 };
 const clipPolygon=points=>{
  const clipped=[];
  for(let i=0;i<points.length;i++){
   const current=points[i],previous=points[(i+points.length-1)%points.length],currentInside=current.depth>=near,previousInside=previous.depth>=near;
   if(currentInside!==previousInside){
    const ratio=(near-previous.depth)/(current.depth-previous.depth);
    clipped.push({x:previous.x+(current.x-previous.x)*ratio,y:previous.y+(current.y-previous.y)*ratio,depth:near});
   }
   if(currentInside)clipped.push(current);
  }
  return clipped;
 };
 const polygon=(points,fill,stroke=null,lineWidth=1)=>{
  const visible=clipPolygon(points.map(([x,y,z=0])=>toView(x,y,z)));
  if(visible.length<3)return;
  c.save();c.globalAlpha=fogAlpha(visible.reduce((sum,point)=>sum+point.depth,0)/visible.length);
  c.beginPath();visible.forEach((point,i)=>{const [sx,sy2]=projectView(point);i?c.lineTo(sx,sy2):c.moveTo(sx,sy2)});c.closePath();
  c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=lineWidth;c.stroke()}c.restore();
 };
 const line=(points,color,width=1,alpha=1)=>{
  const visible=points.map(([x,y,z=18])=>toView(x,y,z));
  if(visible.length<2)return;
  c.save();c.beginPath();let depthTotal=0,depthCount=0;
  for(let i=1;i<visible.length;i++){
   let a=visible[i-1],b=visible[i];
   if(a.depth<near&&b.depth<near)continue;
   if(a.depth<near||b.depth<near){
    const ratio=(near-a.depth)/(b.depth-a.depth),intersection={x:a.x+(b.x-a.x)*ratio,y:a.y+(b.y-a.y)*ratio,depth:near};
    if(a.depth<near)a=intersection;else b=intersection;
   }
   const [ax,ay]=projectView(a),[bx,by]=projectView(b);
   c.moveTo(ax,ay);c.lineTo(bx,by);depthTotal+=a.depth+b.depth;depthCount+=2;
  }
  if(!depthCount){c.restore();return}
  c.globalAlpha=alpha*fogAlpha(depthTotal/depthCount);c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();c.restore();
 };
 const text=(value,x,y,z=42,color=p.muted,size=10,align='center')=>{
  if(rect.width<500)return;
  const point=toView(x,y,z);if(point.depth<near||fogAlpha(point.depth)<.1||(view.mode==='inside'&&point.depth>260))return;
  const [sx,sy2]=projectView(point);c.save();c.font=`${Math.max(size,8.5)*textScale}px "JetBrains Mono", ui-monospace, monospace`;c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(value,sx,sy2);c.restore();
 };
 const tag=(value,x,y,z=58,color=p.ink,size=7)=>{
  if(rect.width<500)return;
  const point=toView(x,y,z);if(point.depth<near||fogAlpha(point.depth)<.1)return;
  const [sx,sy2]=projectView(point),fontSize=Math.max(size,8.5);c.save();c.font=`${fontSize*textScale}px "JetBrains Mono", ui-monospace, monospace`;
  const width=c.measureText(value).width+8,height=fontSize*textScale+4;
  c.globalAlpha=.94;c.fillStyle=p.bg;c.fillRect(sx-width/2,sy2-height/2,width,height);
  c.strokeStyle=p.chipEdge;c.lineWidth=.7;c.strokeRect(sx-width/2,sy2-height/2,width,height);
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.fillText(value,sx,sy2);c.restore();
 };
 const block=(x,y,z,width,depth,height,top,side,border)=>{
  const corners=[[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]];
  const upper=corners.map(([dx,dy])=>[x+dx,y+dy,z+height]),lower=corners.map(([dx,dy])=>[x+dx,y+dy,z]);
  polygon([lower[1],lower[2],upper[2],upper[1]],side,border,.8);
  polygon([lower[2],lower[3],upper[3],upper[2]],side,border,.8);
  polygon(upper,top,border,.9);
  line([[x-width*.34,y-depth*.46,z+height+1],[x+width*.34,y-depth*.46,z+height+1]],p.siliconLight,.7,.75);
 };
 const drawInsideEnvironment=()=>{
  const startX=Math.floor((view.position.x-160)/120)*120,endX=startX+6200;
  polygon([[startX,-1500,27.5],[endX,-1500,27.5],[endX,1500,27.5],[startX,1500,27.5]],p.floor,p.chipEdge,.8);
  for(let y=-1400;y<=1400;y+=100)line([[startX,y,29],[endX,y,29]],p.grid,.8,.58);
  for(let index=1;index<=42;index++){
   const x=startX+index*index*3.5;
   if(x>endX)break;
   line([[x,-1500,29],[x,1500,29]],p.grid,.8,.7);
  }
  for(const side of [-1,1]){
   const wallY=side*280;
   polygon([[startX,wallY,28],[endX,wallY,28],[endX,wallY,230],[startX,wallY,230]],p.wall,p.chipEdge,.7);
   for(let x=startX+130;x<startX+2100;x+=130){
    line([[x,wallY,29],[x,wallY,220]],p.couplerBorder,1.3,.46);
    line([[x,wallY,218],[x,0,218]],p.couplerBorder,1,.28);
   }
  }
  for(let x=startX+260;x<startX+1700;x+=260){
   polygon([[x,-280,226],[x+150,-280,226],[x+150,280,226],[x,280,226]],p.wall,p.chipEdge,.6);
  }
 };
 const rows=mesh===2?[-105,105]:[-145,0,145],pairs=mesh===2?[[0,1]]:[[0,1],[1,2],[0,1]];
 const centers=mesh===2?[0]:[-205,0,205],cellWidth=mesh===2?190:130,armGap=mesh===2?31:24,railZ=48,coreZ=51;
 const cells=pairs.map(([a,b],k)=>{
  const center=centers[k],x1=center-cellWidth/2+30,x2=center+cellWidth/2-30,mid=(rows[a]+rows[b])/2;
  return {a,b,center,x1,x2,mid,armA:mid-armGap,armB:mid+armGap};
 });
 c.save();c.shadowColor=document.documentElement.dataset.theme==='dark'?'rgba(0,0,0,.4)':'rgba(36,52,61,.19)';c.shadowBlur=20;c.shadowOffsetY=12;
 block(0,0,0,890,490,18,p.substrate,p.substrateSide,p.chipEdge);
 c.restore();
 block(0,0,18,860,460,9,p.cladding,p.chipEdge,p.chipEdge);
 c.save();c.beginPath();[[-420,-220],[420,-220],[420,220],[-420,220]].forEach(([x,y],i)=>{const [sx,sy2]=project(x,y,28);i?c.lineTo(sx,sy2):c.moveTo(sx,sy2)});c.closePath();c.clip();
 for(let x=-400;x<=400;x+=80)line([[x,-215,28],[x,215,28]],p.grid,.7,.65);
 for(let y=-200;y<=200;y+=80)line([[-415,y,28],[415,y,28]],p.grid,.7,.65);
 c.restore();
 polygon([[-420,-220,28],[420,-220,28],[420,220,28],[-420,220,28]],'rgba(255,255,255,.025)',p.chipEdge,.7);
 if(view.mode==='inside')drawInsideEnvironment();
 for(let i=0;i<rows.length;i++){
  const sourceDistance=Math.hypot(-380-view.position.x,rows[i]-view.position.y,29-view.position.z);
  if(view.mode!=='inside'||sourceDistance>130)block(-380,rows[i],29,48,48,22,p.housing,p.substrateSide,p.housingBorder);
  const detectorDistance=Math.hypot(380-view.position.x,rows[i]-view.position.y,29-view.position.z);
  if(view.mode!=='inside'||detectorDistance<1600)block(380,rows[i],29,62,54,24,p.well,p.substrateSide,p.detector);
  const [dx,dy,detectorDepth]=project(380,rows[i],54);
  if(detectorDepth>near){
   c.save();c.strokeStyle=p.metal;c.lineWidth=1.2;
   for(let finger=-2;finger<=2;finger++){
    c.beginPath();c.moveTo(dx-13+finger*5,dy-9);c.lineTo(dx-13+finger*5,dy+9);c.stroke();
   }
   c.restore();
  }
 }
 for(const {a,b,center,x1,x2,mid,armA,armB} of cells){
  block(x1,mid,30,24,Math.abs(rows[b]-rows[a])*.58,23,p.coupler,p.substrateSide,p.couplerBorder);
  block(x2,mid,30,24,Math.abs(rows[b]-rows[a])*.58,23,p.coupler,p.substrateSide,p.couplerBorder);
  [[armA,Math.abs(Math.sin(theta/2)),'θ'],[armB,Math.abs(Math.sin(phi/2)),'φ']].forEach(([y,power,label])=>{
   block(center,y,30,48,18,9,p.heaterFill,p.substrateSide,p.heater);
   line([[center-19,y,40],[center-19+38*power,y,40]],p.heater,4,.45+.55*power);
   if(view.mode==='inside')tag(label,center,y-15,47,p.heaterInk,7);
   else text(label,center,y-15,47,p.heaterInk,7);
   if(mode==='realistic'||view.mode==='inside'){
    const [hx,hy]=project(center,y,40);
    c.save();c.globalAlpha=.08+(view.mode==='inside'?.28:.15)*power;c.fillStyle=p.heater;c.shadowColor=p.heater;c.shadowBlur=view.mode==='inside'?18:0;c.beginPath();c.ellipse(hx,hy,24,9,0,0,2*PI);c.fill();c.restore();
   }
  });
  block(x1,mid,54,16,24,5,p.metal,p.substrateSide,p.couplerBorder);
  block(x2,mid,54,16,24,5,p.metal,p.substrateSide,p.couplerBorder);
 }
 const outFields=result.actual.map(row=>row.reduce((sum,value,j)=>add(sum,mul(value,C(result.x[j]))),C()));
 const outputPower=outFields.map(field=>clamp(abs2(field),0,1));
 const waveguide=(points,alpha=1)=>{
  if(view.mode==='inside'){
   c.save();c.globalCompositeOperation='screen';c.shadowColor=p.laser;c.shadowBlur=22;
   line(points,p.laser,20,.17*alpha);c.restore();
  }
  line(points,p.silicon,14,alpha);
  line(points,p.core,8,alpha);
  line(points.map(([x,y])=>[x,y,coreZ]),p.coreLight,2,.82*alpha);
 };
 let cursor=-356;
 cells.forEach(({a,b,x1,x2,armA,armB})=>{
  const entry=x1-14,exit=x2+14;
  rows.forEach((y,i)=>{
   if(i!==a&&i!==b)waveguide([[cursor,y,railZ],[exit,y,railZ]]);
   else waveguide([[cursor,y,railZ],[entry,y,railZ]]);
  });
  waveguide([[entry,rows[a],railZ],[x1+8,armA,railZ]]);
  waveguide([[entry,rows[b],railZ],[x1+8,armB,railZ]]);
  waveguide([[x1+8,armA,railZ],[x2-8,armA,railZ]]);
  waveguide([[x1+8,armB,railZ],[x2-8,armB,railZ]]);
  waveguide([[x2-8,armA,railZ],[exit,rows[a],railZ]]);
  waveguide([[x2-8,armB,railZ],[exit,rows[b],railZ]]);
  cursor=exit;
 });
 rows.forEach((y,i)=>waveguide([[cursor,y,railZ],[356,y,railZ]],.98));
 cells.forEach(({a,b,center,x1,x2,mid,armA,armB},k)=>{
  const splitAlpha=.5+.5*clamp(Math.max(result.x[a],result.x[b]),0,1);
  [[armA,splitAlpha],[armB,splitAlpha]].forEach(([y,alpha])=>line([[x1+8,y,coreZ+1],[x2-8,y,coreZ+1]],p.laser,2.2,alpha));
  const [sx,sy2]=project(x1,mid,58),[rx,ry]=project(x2,mid,58);
  c.save();c.fillStyle=p.marker;c.globalAlpha=.75;c.beginPath();c.arc(sx,sy2,3.8,0,2*PI);c.fill();
  c.strokeStyle=p.marker;c.lineWidth=1.2;c.beginPath();c.arc(rx,ry,5,0,2*PI);c.stroke();c.restore();
  tag('50:50',x1,mid-78,59,p.ink,7);
  tag('OUT',x2,mid+78,59,p.ink,7);
  if(view.mode!=='inside')tag(`MZI ${k+1}`,center,mid-125,59,p.muted,7);
 });
 rows.forEach((y,i)=>{
  const source=project(-380,y,53),detector=project(380,y,56),intensity=outputPower[i],glow=.04+.96*intensity;
  line([[320,y,coreZ+3],[356,y,coreZ+3]],p.detector,4,glow);
  text(`x${i+1}  ${result.x[i].toFixed(2)}`,-380,y-39,55,p.ink,9);
  text(`y${i+1}  ${result.optical[i].toFixed(3)}`,380,y-45,57,p.ink,9);
  text('Ge',380,y+39,56,p.detector,8);
  if(detector[2]>near){
   c.save();c.globalAlpha=.08+.92*intensity;c.fillStyle=p.detector;c.shadowColor=p.detector;c.shadowBlur=12;
   c.beginPath();c.arc(detector[0],detector[1],5+5*intensity,0,2*PI);c.fill();c.restore();
  }
  if(source[2]>near){c.save();c.fillStyle=p.laser;c.shadowColor=p.laser;c.shadowBlur=5;c.fillRect(source[0]-8,source[1]-2,16,4);c.restore()}
 });
 if(motionEnabled){
  const phase=((now-pulseStart)/1800)%1,travelX=-356+phase*712,activeCell=cells.find(({x1,x2})=>travelX>=x1+8&&travelX<=x2-8);
  const pulse=(x,y,amplitude)=>{
   const z=coreZ+7,[sx,sy2,depth]=project(x,y,z);if(depth<near)return;
   const strength=clamp(amplitude,0,1);
   line([[x-25,y,z],[x+5,y,z]],p.laser,18,.2+.35*strength);
   line([[x-20,y,z+1],[x+3,y,z+1]],p.coreLight,5,.3+.5*strength);
   c.save();c.globalAlpha=.25+.75*strength;c.fillStyle=p.marker;c.shadowColor=p.laser;c.shadowBlur=18;
   c.beginPath();c.arc(sx,sy2,5,0,2*PI);c.fill();c.restore();
  };
  if(activeCell){
   const amplitude=Math.max(result.x[activeCell.a],result.x[activeCell.b])*.707;
   pulse(travelX,activeCell.armA,amplitude);
   pulse(travelX,activeCell.armB,amplitude);
  }else{
   rows.forEach((y,i)=>pulse(travelX,y,travelX>320?Math.sqrt(outputPower[i]):result.x[i]));
  }
 }
 if(rect.width<500){
  const title=view.mode==='inside'?'INSIDE CHIP · WALKTHROUGH':mesh===2?'SINGLE MZI · 2 × 2':'RECK MESH · 3 MZI CELLS';
  const detail=view.mode==='inside'?'WASD MOVE · ARROWS / DRAG LOOK':'50:50 SPLIT · θ / φ ARMS · Ge OUTPUTS';
  c.save();c.globalAlpha=.94;c.fillStyle=p.bg;c.fillRect(14,14,940,58);c.strokeStyle=p.chipEdge;c.lineWidth=.8;c.strokeRect(14,14,940,58);
  c.fillStyle=p.ink;c.textAlign='left';c.textBaseline='middle';c.font=`${8.5*textScale}px "JetBrains Mono", ui-monospace, monospace`;
  c.fillText(title,24,31);c.fillStyle=p.muted;c.font=`${7.5*textScale}px "JetBrains Mono", ui-monospace, monospace`;
  c.fillText(detail,24,53);c.restore();
 }else if(view.mode!=='inside'){
  text('CW INPUT',-380,rows[0]+42,54,p.muted,8);
  const caption=rect.width<500?(mesh===2?'MZI · 2 × 2':'RECK MESH · 3 MZI CELLS'):(mesh===2?'SINGLE PROGRAMMABLE MZI · 2 DIRECTIONAL COUPLERS':'RECK-STYLE MESH · 3 SHARED-CONTROL MZI CELLS');
  text(caption,0,-200,46,p.ink,rect.width<500?8:9);
  text(mode==='ideal'?'IDEAL MODEL':'REALISTIC SOI · ILLUSTRATIVE LOSS MODEL',0,200,40,p.muted,8);
 }else{
  c.save();c.globalAlpha=.94;c.fillStyle=p.bg;c.fillRect(14,14,310,40);c.strokeStyle=p.chipEdge;c.lineWidth=.8;c.strokeRect(14,14,310,40);
  c.fillStyle=p.ink;c.textAlign='left';c.textBaseline='middle';c.font=`${9*textScale}px "JetBrains Mono", ui-monospace, monospace`;
  c.fillText('INSIDE CHIP · WALKTHROUGH',24,27);c.fillStyle=p.muted;c.font=`${8*textScale}px "JetBrains Mono", ui-monospace, monospace`;
  c.fillText('WASD MOVE · ARROWS / DRAG LOOK',24,42);c.restore();
 }
}
function cameraWorld(e){
 const rect=$('picCanvas').getBoundingClientRect(),sx=(e.clientX-rect.left)/rect.width*1000,sy2=(e.clientY-rect.top)/rect.height*650,view=cameraView();
 const focalLength=325/Math.tan(view.fov*PI/360),horizontal=(sx-500)/focalLength,vertical=(325-sy2)/focalLength;
 const ray=normalized({x:view.forward.x+view.right.x*horizontal+view.up.x*vertical,y:view.forward.y+view.right.y*horizontal+view.up.y*vertical,z:view.forward.z+view.right.z*horizontal+view.up.z*vertical});
 const distance=Math.abs(ray.z)>1e-4?Math.max(0,(51-view.position.z)/ray.z):1000;
 return {x:view.position.x+ray.x*distance,y:view.position.y+ray.y*distance};
}
function inspect(e){
 if(pointerDrag||e.pointerType==='touch')return;
 const {x,y}=cameraWorld(e),rows=mesh===2?[-105,105]:[-145,0,145],pairs=mesh===2?[[0,1]]:[[0,1],[1,2],[0,1]],centers=mesh===2?[0]:[-205,0,205],cellWidth=mesh===2?190:130;
 if(x<-345){const i=rows.reduce((best,row,index)=>Math.abs(y-row)<Math.abs(y-rows[best])?index:best,0);$('componentHud').textContent=`CW LASER INPUT x${i+1} · λ 1550 nm · |E| ${inputs[i].toFixed(3)} · phase 0 rad`}
 else if(x>345){const i=rows.reduce((best,row,index)=>Math.abs(y-row)<Math.abs(y-rows[best])?index:best,0);$('componentHud').textContent=`GERMANIUM PHOTODETECTOR y${i+1} · responsivity 0.8 A/W · current ${fmt(compute().currents[i]*1000,2)} μA`}
 else{
  const k=centers.findIndex((center,index)=>Math.abs(x-center)<cellWidth/2&&Math.abs(y-(rows[pairs[index][0]]+rows[pairs[index][1]])/2)<Math.abs(rows[pairs[index][1]]-rows[pairs[index][0]])/2+30);
  if(k>=0&&Math.abs(x-centers[k])<cellWidth/2){$('componentHud').textContent=`MZI CELL ${k+1} · 2 directional couplers · θ ${theta.toFixed(3)} rad / φ ${phi.toFixed(3)} rad`}
  else $('componentHud').textContent='ILLUSTRATIVE CHIP VIEW · DRAG TO ROTATE · AMPLITUDE-MAPPED FIELD GLOW';
 }
}
function onFrame(now){
 updateCamera(now);drawPic(now);
 raf=!$('picCanvas').hidden&&(motionEnabled||cameraTransition||cameraKeys.size)?requestAnimationFrame(onFrame):0;
}
function buildInputs(){
 const n=mesh;
 $('inputControls').innerHTML=Array.from({length:n},(_,i)=>`<div class="input-entry"><label for="x-${i}">x${i+1}</label><input id="x-${i}" type="range" min="0" max="1" step="0.01" value="${inputs[i]}" aria-label="Coherent input amplitude x ${i+1}, normalized from zero to one"><output id="xout-${i}">${inputs[i].toFixed(2)}</output></div>`).join('');
 for(let i=0;i<n;i++){
  $(`x-${i}`).addEventListener('input',e=>{
   inputs[i]=+e.target.value;
   $(`xout-${i}`).value=inputs[i].toFixed(2);
   rangeProgress(e.target);
   clearStatus(`Input x${i+1} changed · output updated.`);
   renderValues();
  });
 }
 matrixEditor();
}
function directTargetDecompose(){
 const A=target;
 if(A.length!==2){
  setStatus('The 3×3 mesh is a shared-control Reck-style topology; arbitrary U(3) targets need independent phases per cell.','error');
  return;
 }
 if(A.flat().some(value=>!Number.isFinite(value))){
  setStatus('Matrix contains an invalid entry. Enter finite values from −1 to 1.','error');
  return;
 }
 const [[a,b],[c,d]]=A;
 const unitary=Math.abs(a*a+c*c-1)<.025&&Math.abs(b*b+d*d-1)<.025&&Math.abs(a*b+c*d)<.025;
 const phase0=Math.abs(b-c)<.025&&Math.abs(d+a)<.025,phasePi=Math.abs(b+c)<.025&&Math.abs(d-a)<.025;
 if(!unitary||(!phase0&&!phasePi)){
  setStatus('Target is not representable by this lossless single MZI. Requires WᵀW = I and the MZI phase structure.','error');
  return;
 }
 const s=phase0?a:-a;
 let t=2*Math.atan2(s,b);
 while(t<0)t+=4*PI;
 while(t>4*PI)t-=4*PI;
 theta=t;phi=phase0?0:PI;
 syncSliders();setMatrixFromHardware();renderValues();
 setStatus('Inverse MZI solve complete · θ, φ updated.','success');
}
function syncSliders(){
 theta=clamp(theta,0,4*PI);
 while(phi < -PI) phi+=2*PI;
 while(phi > PI) phi-=2*PI;
 const thetaEl=$('theta'),phiEl=$('phi');
 thetaEl.value=String(theta);
 phiEl.value=String(phi);
 rangeProgress(thetaEl);
 rangeProgress(phiEl);
 $('thetaValue').textContent=`${theta.toFixed(3)} rad`;
 $('phiValue').textContent=`${phi.toFixed(3)} rad`;
}
function syncMotionButton(){
 const button=$('motionToggle');
 button.textContent=motionEnabled?'PAUSE':'PLAY';
 const label=motionEnabled?(reducedMotion.matches?'Pause field motion; overriding reduced-motion preference':'Pause field motion'):reducedMotion.matches?'Play field motion; reduced-motion preference is active':'Play field motion';
 button.setAttribute('aria-label',label);
 button.title=motionEnabled&&reducedMotion.matches?'Field motion is enabled by explicit request despite the reduced-motion preference':'';
 button.setAttribute('aria-pressed',String(motionEnabled));
}
function setMotion(enabled){
 motionEnabled=enabled;syncMotionButton();
 if(motionEnabled){pulseStart=performance.now();if(!raf)raf=requestAnimationFrame(onFrame)}
 else if(raf){cancelAnimationFrame(raf);raf=0}
 drawPic(performance.now());
}
function syncFullscreenControl(){
 const stage=$('schematicFrame'),button=$('fullscreenToggle'),fallback=stage.classList.contains('fullscreen-fallback'),active=fallback||document.fullscreenElement===stage;
 button.textContent=active?'EXIT FULL':'FULLSCREEN';
 button.setAttribute('aria-pressed',String(active));
 button.setAttribute('aria-label',active?'Exit fullscreen view':'Enter fullscreen view');
 button.title=fallback?'Viewport-fill fallback active · press Escape or F to exit':active?'Exit fullscreen view (Escape or F)':'Enter fullscreen view (F)';
 document.documentElement.classList.toggle('fullscreen-fallback-active',fallback);
}
function syncCameraControl(inside=cameraMode==='inside'){
 const button=$('cameraPreset');
 button.textContent=inside?'OVERVIEW':'INSIDE';
 button.setAttribute('aria-label',inside?'Return to chip overview camera':'Enter inside-chip walkthrough camera');
 button.setAttribute('aria-pressed',String(inside));
 button.title=inside?'Return to overview camera':'Inside-chip walkthrough · WASD/arrow keys move · drag to look';
 $('viewHint').textContent=inside?'WASD / ARROWS MOVE · DRAG TO LOOK':'DRAG TO ORBIT · WASD / ARROWS NAVIGATE';
 const canvas=$('picCanvas'),description=canvas.getAttribute('aria-label')||'';
 canvas.setAttribute('aria-label',description.replace(/; (?:inside-chip walkthrough; use WASD or arrow keys to navigate|3D orbit overview);/,`; ${inside?'inside-chip walkthrough; use WASD or arrow keys to navigate':'3D orbit overview'};`));
}
function exitFullscreenFallback(){
 $('schematicFrame').classList.remove('fullscreen-fallback');
 syncFullscreenControl();
 drawPic(performance.now());
}
function enterFullscreenFallback(){
 $('schematicFrame').classList.add('fullscreen-fallback');
 syncFullscreenControl();
 drawPic(performance.now());
}
async function toggleFullscreenView(){
 const stage=$('schematicFrame');
 if(stage.classList.contains('fullscreen-fallback')){
  exitFullscreenFallback();
  return;
 }
 if(document.fullscreenElement===stage){
  try{await document.exitFullscreen()}
  catch{$('fullscreenToggle').title='Fullscreen exit was blocked · press Escape to leave the view'}
  return;
 }
 if(typeof stage.requestFullscreen==='function'){
  try{
   await stage.requestFullscreen();
   syncFullscreenControl();
   drawPic(performance.now());
   return;
  }catch{
   enterFullscreenFallback();
   return;
  }
 }
 enterFullscreenFallback();
}
function setTheme(theme){const dark=theme==='dark';document.documentElement.dataset.theme=dark?'dark':'light';$('themeLabel').textContent=dark?'DARK':'LIGHT';$('themeToggle').setAttribute('aria-label',`Switch to ${dark?'light':'dark'} theme`);$('themeToggle').setAttribute('aria-pressed',String(dark));localStorage.setItem('photonlab-theme',dark?'dark':'light')}
function reset(){
 mesh=2;mode='ideal';theta=PI/2;phi=0;inputs=[.72,.42,.28];
 document.querySelectorAll('[data-mesh]').forEach(b=>b.classList.toggle('selected',b.dataset.mesh==='2'));
 document.querySelectorAll('[data-preset]').forEach(b=>b.classList.toggle('selected',b.dataset.preset==='hadamard'));
 $('idealMode').classList.add('selected');$('realisticMode').classList.remove('selected');
 $('topologyLabel').textContent='SINGLE MZI · 2 INPUT / 2 OUTPUT';
 $('constraintStatus').textContent='2×2 lossless unitary target required for a single MZI.';
 buildInputs();syncSliders();setMatrixFromHardware();renderValues();
 setStatus('Lab reset · Hadamard defaults restored.','success');
}
function bind(){
 $('theta').addEventListener('input',e=>{
  theta=+e.target.value;syncSliders();setMatrixFromHardware();
  clearStatus('θ changed · target updated to the current MZI transfer.');
  renderValues();
 });
 $('phi').addEventListener('input',e=>{
  phi=+e.target.value;syncSliders();setMatrixFromHardware();
  clearStatus('φ changed · target updated to the current MZI transfer.');
  renderValues();
 });
 $('decompose').addEventListener('click',directTargetDecompose);
 $('resetLab').addEventListener('click',reset);
 $('themeToggle').addEventListener('click',()=>{setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');renderValues()});
 $('fullscreenToggle').addEventListener('click',toggleFullscreenView);
 document.addEventListener('fullscreenchange',()=>{syncFullscreenControl();drawPic(performance.now())});
 $('motionToggle').addEventListener('click',()=>setMotion(!motionEnabled));
 $('rotateLeft').addEventListener('click',()=>{cancelCameraTransition();cameraYaw-=.14;drawPic(performance.now())});
 $('rotateRight').addEventListener('click',()=>{cancelCameraTransition();cameraYaw+=.14;drawPic(performance.now())});
 $('zoomOut').addEventListener('click',()=>zoomCamera(-1));
 $('zoomIn').addEventListener('click',()=>zoomCamera(1));
 $('resetCamera').addEventListener('click',()=>transitionCamera('overview'));
 $('cameraPreset').addEventListener('click',()=>{
  const activeMode=cameraTransition?.mode||cameraMode;
  transitionCamera(activeMode==='inside'?'overview':'inside');
 });
 document.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',()=>weightsPreset(b.dataset.preset)));
 document.querySelectorAll('[data-mesh]').forEach(b=>b.addEventListener('click',()=>{
  mesh=+b.dataset.mesh;
  document.querySelectorAll('[data-mesh]').forEach(x=>x.classList.toggle('selected',x===b));
  $('topologyLabel').textContent=mesh===2?'SINGLE MZI · 2 INPUT / 2 OUTPUT':'RECK-STYLE · THREE MZI CELLS / 3 INPUT / 3 OUTPUT';
  $('constraintStatus').textContent=mesh===2?'2×2 lossless unitary target required for a single MZI.':'3×3 decomposition unsupported; shared-control mesh is illustrative.';
  inputs=[.72,.42,.28];
  buildInputs();setMatrixFromHardware();renderValues();
  document.querySelectorAll('[data-preset]').forEach(x=>x.classList.remove('selected'));
  if(mesh===3) setStatus('3×3 limitation: arbitrary matrix decomposition is not supported.','error');
  else clearStatus('2×2 mesh ready · target can be decomposed.');
 }));
 $('idealMode').addEventListener('click',()=>setMode('ideal'));
 $('realisticMode').addEventListener('click',()=>setMode('realistic'));
 $('helpButton').addEventListener('click',()=>{
  const dialog=$('modelDialog');
  if(typeof dialog.showModal==='function') dialog.showModal();
  else tooltip('Single MZI implements a unitary 2×2 transfer. 3×3 decomposition requires independent phase controls.');
 });
 $('closeModelDialog').addEventListener('click',()=>$('modelDialog').close());
 $('dialogDone').addEventListener('click',()=>$('modelDialog').close());
 $('modelDialog').addEventListener('click',event=>{if(event.target===event.currentTarget) event.currentTarget.close()});
 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
   if($('modelDialog').open){$('modelDialog').close();return}
   if($('schematicFrame').classList.contains('fullscreen-fallback')){exitFullscreenFallback();return}
   if(document.fullscreenElement===$('schematicFrame')){event.preventDefault();toggleFullscreenView();return}
  }
  const target=event.target;
  if(event.isComposing||event.repeat||event.ctrlKey||event.metaKey||event.altKey||!(target instanceof Element)||target.isContentEditable||target.matches('input, textarea, select'))return;
  const key=event.key.toLowerCase();
  if(['w','a','s','d','q','e','arrowleft','arrowright','arrowup','arrowdown'].includes(key)){
   event.preventDefault();cancelCameraTransition();cameraKeys.add(key);requestCameraFrame();return;
  }
  if(key==='f'){event.preventDefault();toggleFullscreenView()}
 });
 document.addEventListener('keyup',event=>cameraKeys.delete(event.key.toLowerCase()));
 window.addEventListener('blur',()=>cameraKeys.clear());
 const canvas=$('picCanvas');
 canvas.addEventListener('pointerdown',event=>{
  if(event.pointerType==='mouse'&&event.button!==0)return;
  pointerDrag={id:event.pointerId,x:event.clientX,y:event.clientY};
  canvas.setPointerCapture(event.pointerId);
 });
 canvas.addEventListener('pointermove',event=>{
  if(pointerDrag?.id===event.pointerId){
   const dx=event.clientX-pointerDrag.x,dy=event.clientY-pointerDrag.y;
   if(Math.abs(dx)+Math.abs(dy)>1){cancelCameraTransition();cameraYaw+=dx*.006;cameraPitch=clamp(cameraPitch+dy*.004,-PI/2+.015,PI/2-.015);pointerDrag.x=event.clientX;pointerDrag.y=event.clientY;drawPic(performance.now())}
  }else inspect(event);
 });
 canvas.addEventListener('wheel',event=>{event.preventDefault();zoomCamera(event.deltaY<0?1:-1)},{passive:false});
 const endDrag=event=>{if(pointerDrag?.id===event.pointerId)pointerDrag=null};
 canvas.addEventListener('pointerup',endDrag);
 canvas.addEventListener('pointercancel',endDrag);
 canvas.addEventListener('pointerleave',()=>{if(!pointerDrag)$('componentHud').textContent='ILLUSTRATIVE CHIP VIEW · DRAG TO ROTATE · AMPLITUDE-MAPPED FIELD GLOW'});
 const handleMotionPreference=event=>{
  if(event.matches&&motionEnabled)setMotion(false);
  else syncMotionButton();
 };
 if(typeof reducedMotion.addEventListener==='function')reducedMotion.addEventListener('change',handleMotionPreference);
 else reducedMotion.addListener(handleMotionPreference);
}
function setMode(m){
 mode=m;
 $('idealMode').classList.toggle('selected',m==='ideal');
 $('realisticMode').classList.toggle('selected',m==='realistic');
 clearStatus(m==='ideal'?'Ideal mode · digital ground truth.':'Realistic SOI mode · loss and crosstalk enabled.');
 renderValues();
}
function init(){
 setTheme(localStorage.getItem('photonlab-theme')==='dark'?'dark':'light');
 syncMotionButton();
 syncCameraControl();
 document.querySelectorAll('[data-preset]').forEach(b=>b.classList.toggle('selected',b.dataset.preset==='hadamard'));
 bind();
 buildInputs();
 syncSliders();
 setMatrixFromHardware();
 clearStatus('Target ready · press DECOMPOSE → Φ to verify.');
 renderValues();
 syncFullscreenControl();
 if(typeof ResizeObserver==='function'){
  stageResizeObserver=new ResizeObserver(()=>drawPic(performance.now()));
  stageResizeObserver.observe($('schematicFrame'));
 }
 if(motionEnabled&&!raf)raf=requestAnimationFrame(onFrame);
 window.addEventListener('resize',()=>renderValues());
}
init();
