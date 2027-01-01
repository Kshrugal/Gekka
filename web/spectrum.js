for(const key of document.querySelectorAll('[data-window]'))
 key.onclick=()=>send('win:'+key.dataset.window)
const dragbar=document.querySelector('#dragbar')
dragbar.onmousedown=e=>{if(!e.button)send(e.detail===2?'win:full':'win:drag')}

// Pack left and right into one complex transform. Adding mirrored bin
// powers measures both channels even when they have opposite polarity.
const N=4096, bands=64
const table=f=>Float32Array.from({length:N},(_,i)=>f(i))
const hann=table(i=>.5-.5*Math.cos(2*Math.PI*i/(N-1)))
const cosine=table(i=>Math.cos(2*Math.PI*i/N)),sine=table(i=>-Math.sin(2*Math.PI*i/N))
const reverse=new Uint16Array(N), re=new Float32Array(N), im=new Float32Array(N)
for(let i=1;i<N;i++)reverse[i]=(reverse[i>>1]>>1)|((i&1)*N/2)
const instantDB=new Float32Array(bands)
const levels=new Float32Array(bands),peaks=new Float32Array(bands)
function spectrumFFT(bytes,rate){
 for(let i=0;i<N;i++){
   const k=reverse[i], scale=hann[i]/32768
   re[k]=bytes.getInt16(4*i,true)*scale
   im[k]=bytes.getInt16(4*i+2,true)*scale
 }
 for(let h=1;h<N;h*=2){
   for(let j=0;j<h;j++){
     const t=j*N/(2*h), c=cosine[t],s=sine[t]
     for(let a=j;a<N;a+=2*h){
       const b=a+h, x=c*re[b]-s*im[b], y=s*re[b]+c*im[b]
       re[b]=re[a]-x; im[b]=im[a]-y
       re[a]+=x; im[a]+=y
     }
   }
 }
 let live=false
 const bin=i=>Math.max(1,Math.round(32*2**(9*i/bands)*N/rate))
 for(let i=0;i<bands;i++){
   let power=0
   const first=bin(i),end=Math.min(N/2,Math.max(first+1,bin(i+1)))
   for(let k=first;k<end;k++)
     power=Math.max(power,re[k]**2+im[k]**2+re[N-k]**2+im[N-k]**2)
   const db=10*Math.log10(power*4/(N*N))
   instantDB[i]=Math.max(-120,db)
   const v=Math.max(0,Math.min(1,(db+78)/78))
   if(v>0)live=true
   levels[i]=Math.max(v,levels[i]-.065)
   peaks[i]=Math.max(v,peaks[i]-.018)
 }
 return live
}

const scope=document.createElement('section')
scope.className='analyzer'
scope.innerHTML='<div><strong>SPECTRUM</strong><small>OFF</small><button type="button" title="Analyze playback on this output">Start</button></div><div class="tube"><canvas aria-label="Playback frequency spectrum"></canvas><div class="hz">'+['32','64','125','250','500','1K','2K','4K','8K','16K Hz'].map(x=>'<span>'+x+'</span>').join('')+'</div></div>'
const screenFFT=scope.querySelector('canvas'),powerKey=scope.querySelector('button')
let listening='',route='',timeout
const views=['Spectrum','Stereo','Waveform']
const scaleLabels=[
 ['32','64','125','250','500','1K','2K','4K','8K','16K Hz'],
 ['−60','−50','−40','−30','−20','−10','0 dBFS'],
 ['L / R','10 ms','20 ms','30 ms','40 ms']
]
const modeKey=document.createElement('button')
modeKey.className='modeKey'
modeKey.title='Change analyzer view'
scope.querySelector('strong').replaceWith(modeKey)
const channelPeak=[0,0],trace=[new Float32Array(512),new Float32Array(512)]
function setView(i){
 db.display=i
 send(JSON.stringify(db))
 updateView()
 pulse('select')
}
modeKey.onclick=()=>setView((db.display+1)%views.length)
function updateView(){
 if(!Number.isInteger(db.display)||!views[db.display])db.display=0
 modeKey.textContent=views[db.display]+' ›'
 screenFFT.setAttribute('aria-label',views[db.display]+' display')
 scope.querySelector('.hz').innerHTML=scaleLabels[db.display].map(x=>'<span>'+x+'</span>').join('')
 document.querySelectorAll('[data-view]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.view===db.display))
 drawScope()
}
function stereoFrame(bytes,rate){
 const length=Math.min(N,Math.round(rate*.04))
 for(let side=0;side<2;side++){
   let peak=0
   for(let i=0;i<N;i++)peak=Math.max(peak,Math.abs(bytes.getInt16(4*i+2*side,true))/32768)
   channelPeak[side]=Math.max(peak,channelPeak[side]*.87)
   for(let i=0;i<512;i++){
     const index=N-length+Math.floor(i*length/512)
     trace[side][i]=bytes.getInt16(4*index+side*2,true)/32768
   }
 }
 scaleLabels[2]=Array.from({length:5},(_,i)=>i?+(i*250*length/rate).toFixed(1)+' ms':'L / R')
 if(db.display===2)scope.querySelectorAll('.hz span').forEach((el,i)=>{
   if(el.textContent!==scaleLabels[2][i])el.textContent=scaleLabels[2][i]
 })
}
function drawStereo(ctx,w,h){
 const ink='#79ffda'
 for(let side=0;side<2;side++){
   const y=h*(side+.5)/2
   ctx.fillStyle=ink
   ctx.font='bold 12px monospace'
   ctx.fillText('LR'[side],0,y+4)
   if(db.display===1){
     const cells=60+20*Math.log10(channelPeak[side])
     const dx=(w-16)/60
     for(let i=0;i<60;i++){
       ctx.fillStyle=i>=cells?'#1a3739':i>=54?'#ff7941':ink
       ctx.fillRect(16+Math.floor(i*dx),Math.round(y-h*.15),Math.max(1,Math.floor(dx)-2),Math.floor(h*.3))
     }
   }else{
     ctx.fillStyle='#214144'
     ctx.fillRect(16,Math.round(y),w-16,1)
     ctx.strokeStyle=side?'#ff995e':ink
     ctx.lineWidth=1.5
     ctx.beginPath()
     trace[side].forEach((v,i)=>ctx.lineTo(16+i*(w-16)/511,Math.round(y-v*h*.235)))
     ctx.stroke()
   }
 }
}
function drawScope(){
 const w=screenFFT.clientWidth,h=screenFFT.clientHeight
 if(!w||!h)return
 if(screenFFT.width!==w||screenFFT.height!==h){screenFFT.width=w;screenFFT.height=h}
 const ctx=screenFFT.getContext('2d'),rows=Math.max(1,Math.floor(h/4))
 ctx.clearRect(0,0,w,h)
 if(db.display)return drawStereo(ctx,w,h)
 for(let i=0;i<bands;i++){
   const x=Math.floor(i*w/bands), width=Math.floor((i+1)*w/bands)-x-2
   for(let j=0;j<rows;j++){
     const peak=j===Math.ceil(peaks[i]*rows)-1
     ctx.fillStyle=peak?'#ff9759':j>=levels[i]*rows?'#173130':j>rows*.78?'#ffba64':'#63ffcf'
     ctx.fillRect(x,h-4*j-3,width,3)
   }
 }
}
new ResizeObserver(drawScope).observe(screenFFT)
function scopeState(text){
 scope.dataset.state=text
 if(text!=='LIVE'&&reading)clearMeters()
 const label=scope.querySelector('small')
 if(label.textContent!==text)label.textContent=text
 powerKey.textContent=text==='UNAVAILABLE'?'Retry':db.analyze?'Auto':'Off'
 powerKey.title='Toggle automatic playback analysis'
 powerKey.setAttribute('aria-pressed',String(db.analyze))
}
function clearScope(state){
 clearTimeout(timeout)
 channelPeak.fill(0);trace.forEach(line=>line.fill(0))
 levels.fill(0);peaks.fill(0);drawScope();scopeState(state)
}
function stopScope(){
 if(listening)send('scope:')
 listening=''
 clearScope('OFF')
}
function scopeError(){
 listening=''
 clearScope('UNAVAILABLE')
 notify(active()?.owner?'Player tap unavailable. Check system audio access or use shared playback.':'Check system audio access or try shared playback.')
}
function mountScope(d){
 const key=d?JSON.stringify([d.id,d.rate,d.owner,d.exclusivePID,d.physicalBits]):''
 if(key!==route){stopScope();route=key;resetMeters()}
 powerKey.disabled=!d
 document.querySelector('#spectrum')?.append(scope)
 updateView()
 const processTap=d?.owner&&Number.isInteger(d.exclusivePID)&&d.exclusivePID>0
 const ready=d&&db.analyze&&!document.hidden&&d.playing&&(!d.owner||processTap)
 if(!ready){
   if(listening)stopScope()
   scopeState(!db.analyze?'OFF':d?.owner?'EXCLUSIVE':'IDLE')
 }else if(!listening&&scope.dataset.state!=='UNAVAILABLE'){
   // A same-route restart must respect Hold. Route changes reset it above.
   if(!frozenAt)resetMeters()
   listening=d.id
   scopeState('WAITING')
   timeout=setTimeout(()=>clearScope('NO SIGNAL'),1800)
   send(processTap?'processScope:'+d.exclusivePID+':'+listening:'scope:'+listening)
 }
}
powerKey.onclick=()=>{
 if(scope.dataset.state==='UNAVAILABLE')scopeState('IDLE')
 else db.analyze=!db.analyze
 save()
}
let lastDisplay=0
function audioFrame(rate,data){
 if(db.eco&&performance.now()-lastDisplay<60)return
 lastDisplay=performance.now()
 if(!listening||!rate)return
 const raw=atob(data)
 if(raw.length!==N*4)return
 const bytes=new Uint8Array(raw.length)
 for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i)
 const view=new DataView(bytes.buffer)
 stereoFrame(view,rate)
 const live=spectrumFFT(view,rate)
 analyzeFrame(view,rate)
 scopeState(live?'LIVE':'NO SIGNAL')
 drawScope()
 clearTimeout(timeout)
 timeout=setTimeout(()=>clearScope('NO SIGNAL'),400)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopScope();else if(loaded&&['Live','Monitor'].includes(page))mountScope(active())})
window.addEventListener('pagehide',stopScope)
