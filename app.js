const $=id=>document.getElementById(id), PI=Math.PI, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const canvasPalettes={
 light:{bg:'#f5f8f9',grid:'#e3eaed',guide:'#adbcc4',laser:'#a76a25',detector:'#087e9e',housing:'#e4ebee',housingBorder:'#9eafb8',well:'#edf2f4',ink:'#344852',muted:'#73858f',coupler:'#e9eff1',couplerBorder:'#93a3ac',component:'#596d77',heater:'#b65c4a',heaterFill:'#f1e5df',heaterInk:'#765c56',marker:'#fff0cc'},
 dark:{bg:'#0f1418',grid:'#20292e',guide:'#46545b',laser:'#d3a466',detector:'#64b8d0',housing:'#202a30',housingBorder:'#53636c',well:'#172126',ink:'#c3cdd1',muted:'#82929b',coupler:'#202a30',couplerBorder:'#586872',component:'#a1afb5',heater:'#df8d79',heaterFill:'#382825',heaterInk:'#e1b4a9',marker:'#f4d8a4'}
};
let mesh=2,mode='ideal',theta=PI/2,phi=0,inputs=[.72,.42,.28],target=[[1,0],[0,1]],raf=0,start=performance.now(),statusTimer;
const C=(re=0,im=0)=>({re,im}),add=(a,b)=>C(a.re+b.re,a.im+b.im),mul=(a,b)=>C(a.re*b.re-a.im*b.im,a.re*b.im+a.im*b.re),conj=a=>C(a.re,-a.im),abs2=a=>a.re*a.re+a.im*a.im,expi=p=>C(Math.cos(p),Math.sin(p));
function mzi(t,p){const s=Math.sin(t/2),c=Math.cos(t/2),e=expi(p);return [[mul(e,C(s)),C(c)],[mul(e,C(c)),C(-s)]]}
function matrix3(t,p){const out=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>C(i===j?1:0)));const pairs=[[0,1],[1,2],[0,1]];pairs.forEach(([a,b],k)=>{const m=mzi(t+(k-1)*.12,p+(k-1)*.2),next=out.map(r=>r.slice());for(let i=0;i<3;i++){next[i][a]=add(mul(out[i][a],m[0][0]),mul(out[i][b],m[1][0]));next[i][b]=add(mul(out[i][a],m[0][1]),mul(out[i][b],m[1][1]))}for(let i=0;i<3;i++)out[i]=next[i]});return out}
function activeMatrix(){return mesh===2?mzi(theta,phi):matrix3(theta,phi)}
function cmul(A,B){return A.map(row=>B[0].map((_,j)=>row.reduce((s,x,k)=>add(s,mul(x,B[k][j])),C())))}
function apply(A,x){return A.map(r=>r.reduce((s,a,k)=>add(s,mul(a,C(x[k])),),C()))}
function real(A){return A.map(r=>r.map(x=>x.re))}function norm(x){return Math.sqrt(x.reduce((s,v)=>s+v*v,0))}function fmt(x,n=3){return Number(x).toFixed(n)}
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
function renderValues(){syncSliders();const r=compute();const n=mesh;$('outputCompare').innerHTML=Array.from({length:n},(_,i)=>`<div class="output-cell digital"><span class="row-label">y${i+1}</span><span class="vector-value">${fmt(r.exact[i].re,4)}</span></div><div class="output-cell optical"><span class="row-label">y${i+1}</span><span class="vector-value">${fmt(r.optical[i],4)}</span></div>`).join('');$('fidelity').textContent=`${r.fidelity.toFixed(2)}%`;$('error').textContent=`${(r.err/Math.max(norm(r.exact.map(z=>z.re)),1e-9)*100).toFixed(2)}%`;$('photocurrent').textContent=r.currents.map((c,i)=>`y${i+1} ${fmt(c*1000,2)} μA`).join(' · ');const p1=20*Math.abs(Math.sin(theta/2)),p2=20*Math.abs(Math.sin(phi/2));$('heaterTheta').style.width=`${p1/20*100}%`;$('heaterPhi').style.width=`${p2/20*100}%`;$('powerTheta').textContent=`${p1.toFixed(1)} mW`;$('powerPhi').textContent=`${p2.toFixed(1)} mW`;$('lossReadout').textContent=mode==='ideal'?'LOSS MODEL · IDEAL':'LOSS · 0.5 dB/cm · COUPLER ±2%';$('modeDot').parentElement.classList.toggle('realistic',mode==='realistic');$('modeLabel').textContent=mode==='ideal'?'IDEAL':'REALISTIC SOI';drawPic(performance.now(),r)}
function drawPic(now,result=compute()){
 $('clock').textContent=`t = ${((now-start)/1e6).toFixed(3)} ns`;
 const canvas=$('picCanvas'),rect=canvas.getBoundingClientRect();
 if(!rect.width||!rect.height)return;
 const dpr=Math.min(devicePixelRatio||1,2),w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const c=canvas.getContext('2d'),p=canvasPalettes[document.documentElement.dataset.theme==='dark'?'dark':'light'];
 c.setTransform(w/1000,0,0,h/650,0,0);c.fillStyle=p.bg;c.fillRect(0,0,1000,650);c.strokeStyle=p.grid;c.lineWidth=1;
 for(let x=20;x<1000;x+=32){c.beginPath();c.moveTo(x,0);c.lineTo(x,650);c.stroke()}
 for(let y=20;y<650;y+=32){c.beginPath();c.moveTo(0,y);c.lineTo(1000,y);c.stroke()}
 const n=mesh,ys=n===2?[230,420]:[170,325,480],left=120,right=810;
 const wave=(pts,color,width=3,glow=0)=>{c.save();c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=width;if(glow){c.shadowColor=color;c.shadowBlur=glow}c.stroke();c.restore()};
 for(let i=0;i<n;i++){
  wave([[left,ys[i]],[right,ys[i]]],p.guide,7);wave([[left,ys[i]],[right,ys[i]]],p.laser,1.5,2);
  c.fillStyle=p.housing;c.fillRect(30,ys[i]-17,66,34);c.strokeStyle=p.housingBorder;c.strokeRect(30,ys[i]-17,66,34);
  c.fillStyle=p.laser;c.fillRect(88,ys[i]-3,8,6);c.fillStyle=p.well;c.fillRect(820,ys[i]-17,50,34);
  c.strokeStyle=p.detector;c.strokeRect(820,ys[i]-17,50,34);c.fillStyle=p.detector;c.fillRect(837,ys[i]-2,18,4);
  c.fillStyle=p.ink;c.font='10px "JetBrains Mono",monospace';c.fillText(`x${i+1}`,38,ys[i]+4);c.fillText(`y${i+1}`,879,ys[i]+4);
  c.fillStyle=p.muted;c.font='8px "JetBrains Mono",monospace';c.fillText('Ge',825,ys[i]+29)
 }
 for(let k=0;k<(n===2?1:3);k++){
  const x=n===2?465:350+k*120,y=n===2?(ys[0]+ys[1])/2:ys[k%2]+70;
  c.fillStyle=p.coupler;c.strokeStyle=p.couplerBorder;c.lineWidth=1;c.fillRect(x-22,y-33,44,66);c.strokeRect(x-22,y-33,44,66);
  c.fillStyle=p.component;c.font='7px "JetBrains Mono",monospace';c.textAlign='center';c.fillText('DC',x,y+3)
 }
 const heaters=n===2?[[590,ys[0]],[590,ys[1]]]:[[520,ys[0]],[520,ys[1]],[660,ys[1]],[660,ys[2]]];
 heaters.forEach(([x,y],i)=>{
  c.fillStyle=p.heaterFill;c.strokeStyle=p.heater;c.fillRect(x-16,y-7,32,14);c.strokeRect(x-16,y-7,32,14);
  c.fillStyle=p.heaterInk;c.font='7px "JetBrains Mono",monospace';c.textAlign='center';c.fillText(i%2?'φ':'θ',x,y+3);
  if(mode==='realistic'){c.globalAlpha=.14;c.fillStyle=p.heater;c.fillRect(x-25,y-16,50,32);c.globalAlpha=1}
 });
 const phase=(now*.0008)%1;
 for(let i=0;i<n;i++){
  const x=left+phase*(right-left);c.beginPath();c.arc(x,ys[i],3,0,2*Math.PI);c.fillStyle=p.marker;c.shadowColor=p.laser;c.shadowBlur=4;c.fill();c.shadowBlur=0
 }
 c.fillStyle=p.muted;c.font='8px "JetBrains Mono",monospace';
 c.fillText(n===3?'3 × 3 RECK-STYLE MESH · THREE MZI CELLS':'MZI TRANSFER · SINGLE PROGRAMMABLE CELL',120,70);
 c.fillStyle=p.ink;c.fillText('INPUT ARRAY',28,ys[0]-28);c.fillText('Ge PHOTODETECTORS',816,ys[0]-28);c.textAlign='left';
 const field=result.actual[0]?.[0]||C();
 $('componentHud').textContent=`MZI FIELD · |E₁₁| ${Math.sqrt(abs2(field)).toFixed(4)} · arg ${Math.atan2(field.im,field.re).toFixed(3)} rad · unitary cell θ ${theta.toFixed(3)} / φ ${phi.toFixed(3)} rad`
}
function inspect(e){const rect=$('picCanvas').getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width*1000,y=(e.clientY-rect.top)/rect.height*650;if(x>420&&x<510){$('componentHud').textContent=`DIRECTIONAL COUPLER · nominal 50:50 · U₂(2×2) · ideal unitary`}else if(x>560&&x<700){$('componentHud').textContent=`TiN THERMO-OPTIC HEATER · Pπ ≈ 20 mW · θ=${theta.toFixed(3)} rad · φ=${phi.toFixed(3)} rad`}else if(x<115){const i=mesh===2?(y<325?0:1):Math.max(0,Math.min(2,Math.round((y-170)/155)));$('componentHud').textContent=`CW LASER INPUT x${i+1} · λ 1550 nm · |E| ${inputs[i].toFixed(3)} · phase 0 rad`}else if(x>805){$('componentHud').textContent=`GERMANIUM PHOTODETECTOR · responsivity 0.8 A/W · i ∝ |Eout|²`}else $('componentHud').textContent='HOVER A COMPONENT TO INSPECT ITS FIELD'}
function onFrame(now){drawPic(now);raf=requestAnimationFrame(onFrame)}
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
 $('themeToggle').addEventListener('click',()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'));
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
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&$('modelDialog').open) $('modelDialog').close()});
 $('picCanvas').addEventListener('pointermove',inspect);
 $('picCanvas').addEventListener('pointerleave',()=>{$('componentHud').textContent='HOVER A COMPONENT TO INSPECT ITS FIELD'});
 const frame=document.querySelector('.schematic-frame');
 frame.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch')return;
  const rect=frame.getBoundingClientRect();
  frame.style.setProperty('--tilt-y',`${((e.clientX-rect.left)/rect.width-.5)*1.4}deg`);
  frame.style.setProperty('--tilt-x',`${(.5-(e.clientY-rect.top)/rect.height)*1.2}deg`);
 });
 frame.addEventListener('pointerleave',()=>{frame.style.setProperty('--tilt-x','0deg');frame.style.setProperty('--tilt-y','0deg')});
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
 document.querySelectorAll('[data-preset]').forEach(b=>b.classList.toggle('selected',b.dataset.preset==='hadamard'));
 bind();
 buildInputs();
 syncSliders();
 setMatrixFromHardware();
 clearStatus('Target ready · press DECOMPOSE → Φ to verify.');
 renderValues();
 raf=requestAnimationFrame(onFrame);
 window.addEventListener('resize',()=>renderValues());
}
init();
