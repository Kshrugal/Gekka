// Only derived measurements survive a frame. History is local to this capture.
let reading=null,maximum=[0,0],historyFrames=[],lastMeter=0,frozenAt=0
let previousRoute='',events=[]
const dbfs=x=>x?(20*Math.log10(x)).toFixed(1):'−∞'
function resetMeters(){
 maximum=[0,0];historyFrames=[];lastMeter=frozenAt=0
 const freeze=document.querySelector('[data-key=freeze]')
 if(freeze)freeze.textContent='Hold history'
 clearMeters()
}
function clearMeters(){
 if(frozenAt)return
 reading=null
 paintMeters()
}
function analyzeFrame(bytes,rate){
 const now=performance.now()
 if(frozenAt||now-lastMeter<(db.eco?190:95))return
 lastMeter=now
 let a=0,b=0,cross=0,l=0,r=0
 for(let i=0;i<N;i++){
   const x=bytes.getInt16(i*4,true)/32768,y=bytes.getInt16(i*4+2,true)/32768
   a+=x*x;b+=y*y;cross+=x*y
   l=Math.max(l,Math.abs(x));r=Math.max(r,Math.abs(y))
 }
 maximum=[Math.max(maximum[0],l),Math.max(maximum[1],r)]
 reading={rate,peak:[l,r],rms:[Math.sqrt(a/N),Math.sqrt(b/N)],correlation:a*b?cross/Math.sqrt(a*b):null}
 historyFrames.push({time:now,spectrum:instantDB.slice()})
 while(historyFrames.length&&now-historyFrames[0].time>30000)historyFrames.shift()
 paintMeters()
}
function monitorPanel(d){
 return '<section class="monitor">'+heading('Signal monitor',button('Session','sessionStats')+button(d?.mixPID?'Mixer · '+d.mixLevel+'%':'Mixer','mixer',d?.mixPID?'primary':'')+(d?button('Signal path','routeDetails','',d.id):'')+button('Reset peaks','resetPeak')+button('Clear history','resetHistory'))+
 '<div class="path">'+[['Output',d?name(d):'Disconnected'],['Playback',playback(d)],['System format',format(d||{})||'—'],[hardware?'DAC input':'Hardware stream',hardware?signalText(hardware[5]):physical(d)]].map(([k,v],i)=>'<div><small>'+k+'</small><strong '+(i===3?'id="signal"':'')+'>'+esc(v)+'</strong></div>').join('')+'</div>'+
 '<section class="display"><div id="spectrum"></div><div id="meters"></div></section>'+
 '<div class="monitorStats"><span id="captureFormat"></span><span id="crest"></span><span id="margin"></span></div>'+
 '<div class="timeline"><div class="legend"><span id="historyRead">Spectrum · 30 s</span><i class="heatKey"></i>'+button(db.historyFloor===-78?'−78 dB':'−54 dB','floor')+button(frozenAt?'Resume':'Hold history','freeze')+'</div>'+
 '<div class="waterfall"><aside>16 kHz<br>2 kHz<br>256 Hz<br>32 Hz</aside><canvas aria-label="Rolling frequency intensity"></canvas></div><div class="axis"><span>−30 s</span><span>−20 s</span><span>−10 s</span><span>Latest</span></div></div>'+
 '<p class="meterHint">Hover to inspect a frequency. Adjust the floor to reveal quieter detail. Output rates can differ from the original track.</p>'+
 '<div class="logHead"><h2>Output history</h2>'+button('Clear log','clearLog')+'</div><div id="log"></div></section>'
}
function refreshMonitor(){
 const d=active()
 const state=d?[name(d),playback(d),d.transport,d.owner?'':d.active?'Default output':'Selected output',d.rate?d.rate/1000+' kHz':'',hardware?signalText(hardware[5]):failure].filter(Boolean).join('  /  '):'No output'
 if(scanned&&state!==previousRoute){
   events.unshift([new Date().toLocaleTimeString(),state])
   events.length=Math.min(40,events.length);previousRoute=state
 }
 if(!$('#log'))return
 $('#log').innerHTML=events.map(([t,v])=>'<p><time>'+esc(t)+'</time>'+esc(v)+'</p>').join('')||'<p>No changes since clearing the log.</p>'
 paintMeters()
}
function paintMeters(){
 const meters=document.querySelector('#meters')
 if(!meters)return
 const peak=reading?Math.max(...reading.peak):0
 const rms=reading?Math.hypot(...reading.rms)/Math.SQRT2:0
 $('#captureFormat').textContent=(active()?.exclusivePID?'Player tap · ':'Capture · ')+(reading?khz(reading.rate):'—')
 $('#crest').textContent='Peak / RMS · '+(rms?dbfs(peak/rms)+' dB':'—')
 $('#margin').textContent='Peak headroom · '+(peak?(-Number(dbfs(peak))).toFixed(1)+' dB':'—')
 $('#margin').classList.toggle('nearFull',peak>.99)
 const fmt=values=>values?values.map(dbfs).join('   '):'—   —'
 const rows=[['Peak',fmt(reading?.peak)],['RMS',fmt(reading?.rms)],['Max',fmt(maximum)],['Correlation',reading?.correlation?.toFixed(2)??'—']]
 meters.innerHTML='<div><b>dBFS</b><b>L　　 R</b></div>'+rows.map(([k,v])=>'<div><span>'+k+'</span><strong>'+v+'</strong></div>').join('')
 paintHistory()
}
function paintHistory(){
 const canvas=document.querySelector('.waterfall canvas')
 if(!canvas)return
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const ctx=canvas.getContext('2d'),now=frozenAt||performance.now()
 ctx.clearRect(0,0,w,h)
 ctx.fillStyle='#23433c'
 for(let j=0;j<=9;j++)ctx.fillRect(0,Math.floor(j*(h-1)/9),w,1)
 for(let j=0;j<=30;j++)ctx.fillRect(Math.floor(j*(w-1)/30),0,1,h)
 const floor=db.historyFloor===-78?-78:-54
 canvas.onpointermove=e=>{
   const t=now-30000*(1-e.offsetX/w)
   const sample=historyFrames.find(f=>Math.abs(f.time-t)<65)
   const i=Math.max(0,Math.min(bands-1,Math.floor((1-e.offsetY/h)*bands)))
   $('#historyRead').textContent=((now-t)/1000).toFixed(1)+' s ago · '+Math.round(32*2**(9*(i+.5)/bands))+' Hz · '+(sample?sample.spectrum[i].toFixed(1)+' dBFS':'—')
 }
 canvas.onpointerleave=()=>$('#historyRead').textContent='Spectrum · 30 s'
 const palette=['#10201d','#10342f','#115449','#167768','#1d9f86','#3dcd9d','#78f5bd','#d1ed96','#ffbb70','#ff6b39']
 for(const frame of historyFrames){
   const x=Math.floor(w*(1-(now-frame.time)/30000))
   if(x<0)continue
   for(let i=0;i<bands;i++){
     const db=frame.spectrum[i]
     if(db<=floor)continue
     ctx.fillStyle=palette[Math.min(9,1+Math.floor((db-floor)/(-floor-6)*9))]
     ctx.fillRect(x,Math.floor(h*(1-(i+1)/bands)),Math.ceil(w/250),Math.ceil(h/bands))
   }
 }
 if(!historyFrames.length){
   ctx.font='13px monospace';ctx.fillStyle='#a7d4c9';ctx.textAlign='center'
   ctx.fillText(listening?'Waiting for samples':'Waiting for playback on this output',w/2,h/2+5)
 }
}
setInterval(()=>{if(!frozenAt&&page==='Monitor'&&!document.hidden)paintHistory()},500)
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-key]')
 if(!el)return
 switch(el.dataset.key){
 case 'floor':
   db.historyFloor=db.historyFloor===-78?-54:-78
   el.textContent='−'+Math.abs(db.historyFloor)+' dB'
   saveEQ();paintHistory();break
 case 'sessionStats':sessionDialog();break
 case 'mixer':openMixer();break
 case 'resetPeak':maximum=[0,0];paintMeters();break
 case 'clearLog':events=[];refreshMonitor();break
 case 'resetHistory':historyFrames=[];paintHistory();break
 case 'freeze':
   frozenAt=frozenAt?0:performance.now()
   el.textContent=frozenAt?'Resume':'Hold history'
   if(!frozenAt)clearMeters()
 }
})
