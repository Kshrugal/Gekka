// EQ edits are local drafts until Apply. A and B are stored separately per output.
const shapes=['PK','LSC','HSC'],titles=['Peak','Low shelf','High shelf']
const flatEQ=()=>({name:'Flat',pre:0,bands:[60,250,1000,4000,12000].map((f,i)=>[i===0?1:i===4?2:0,f,0,.71])})
const cloneEQ=x=>JSON.parse(JSON.stringify(x))
const enabledBands=c=>c.bands.filter((b,i)=>!c.muted?.[i])
let eqRoute='',engine='off',pendingEQ=null,chosenBand=0,eqDrag=null
let chartMode='filters',compareShape=null,baseShape=null
let audition=false,auditionTimer
function liveEdit(){
 clearTimeout(auditionTimer)
 if(!audition||!['active','apo'].includes(engine))return
 const source=curve(),key=eqRoute
 auditionTimer=setTimeout(()=>{
   if(audition&&source===curve()&&eqRoute===key&&['active','apo'].includes(engine)&&!dialog.open)pushEQ()
 },trackpad?70:260)
}
const eqOn=()=>['active','apo','waiting','starting'].includes(engine)
const eqRate=()=>active()?.rate||48000
function slots(){
 db.equalizers??={}
 const key=JSON.stringify(active()?.id||'offline')
 return db.equalizers[key]??={side:0,curves:[flatEQ(),flatEQ()]}
}
function curve(){const s=slots();return s.curves[s.side]}
function edited(){
 const c=curve()
 delete c.targetBase;delete c.targetGains
 saveEQ()
}
function saveEQ(){send(JSON.stringify(db))}
function useEQ(c){
 audition=false;clearTimeout(auditionTimer)
 baseShape=compareShape=null
 const s=slots()
 s.curves[s.side]=cloneEQ(c)
 chosenBand=0;saveEQ();drawEditor()
}
// Session-only, with one timeline per output bank. Snapshot completed edits only.
const histories=new WeakMap()
function checkpoint(){
 const s=slots()
 if(!histories.has(s)) histories.set(s,s.curves.map(c=>({list:[JSON.stringify(c)],at:0})))
 const timelines=histories.get(s)
 if(eqDrag===null){
   s.curves.forEach((c,i)=>{
     const h=timelines[i],value=JSON.stringify(c)
     if(h.list[h.at]===value)return
     h.list.splice(h.at+1,Infinity,value)
     if(h.list.length>51)h.list.shift()
     h.at=h.list.length-1
   })
 }
 const h=timelines[s.side]
 $('[data-key=undoEQ]').disabled=h.at===0
 $('[data-key=redoEQ]').disabled=h.at===h.list.length-1
 return h
}
function stepHistory(delta){
 if(page!=='Equalizer'||dialog.open||eqDrag!==null)return
 const h=checkpoint()
 if(!h.list[h.at+delta])return
 h.at+=delta
 chartMode='filters'
 useEQ(JSON.parse(h.list[h.at]))
 notify('Draft restored · '+(eqOn()?'Apply to hear changes':'EQ bypassed'))
}
document.addEventListener('keydown',e=>{
 if(page!=='Equalizer'||dialog.open||e.altKey||!(e.ctrlKey||e.metaKey)||e.target.matches('input,textarea,select,[contenteditable]'))return
 const key=e.key.toLowerCase()
 if(key!=='z'&&key!=='y')return
 e.preventDefault()
 stepHistory(key==='y'||e.shiftKey?1:-1)
})
let graphFrame=0
function queueGraph(){
 if(graphFrame)return
 graphFrame=requestAnimationFrame(()=>{
   graphFrame=0
   if($('#response')){eqGraph();eqLabel()}
 })
}
function eqStatus(state){
 if(state==='unlinked'){
   engine='Equalizer APO needs a link.'
   eqLabel()
   if(!dialog.open){
     eqDialog('Connect Equalizer APO','<p>Gekka will back up config.txt and append <code>Include: Gekka.txt</code> in the standard Equalizer APO config folder. Existing effects will still run. Check for overlapping EQ settings before enabling.</p><div class="actions">'+button('Back up and link','linkApo','primary')+'</div>')
     $('[data-key=linkApo]').onclick=()=>{dialog.close();send('eq:link')}
   }
   return
 }
 if(state==='linked'){notify('Linked. Enable EQ when ready.');state='off'}
 if((state==='active'||state==='apo')&&pendingEQ?.route===eqRoute&&!pendingEQ.temporary&&!flatCheck&&recallTarget().autoCurve){
   recallTarget().autoCurve=cloneEQ(pendingEQ.draft);saveEQ()
 }
 engine=state
 if(!eqOn()){flatCheck=false;audition=false;clearTimeout(auditionTimer)}
 if(!eqOn()&&state!=='off')notify(state)
 eqLabel()
}
function eqLabel(){
 recallControls()
 const on=eqOn()
 const state=flatCheck&&on?'FLAT CHECK':engine==='active'?'EQ ON':engine==='apo'?'APO FILE SENT':engine==='waiting'?'WAITING FOR AUDIO':engine==='starting'?'CONNECTING':engine==='off'?'BYPASS':'CHECK ROUTE'
 const label=document.querySelector('#eqBadge')
 if(label){
   label.textContent=state
   label.dataset.on=String(on)
 }
 const tab=document.querySelector('nav [data-key=Equalizer]')
 if(tab)tab.classList.toggle('litEQ',on)
 const live=document.querySelector('#liveEQ')
 if(live){
   live.textContent=on?state+' · '+(pendingEQ?.draft.name||''):'EQ · '+state
   live.classList.toggle('processing',on)
 }
 const power=document.querySelector('[data-key=eqPower]')
 if(!power)return
 const edit=$('[data-key=auditionEQ]')
 edit.disabled=!['active','apo'].includes(engine)
 edit.setAttribute('aria-pressed',String(audition))
 power.textContent=on?'Bypass':'Enable EQ'
 power.classList.toggle('primary',!on)
 const d=active()
 const route=!d?'Connect an output.':d.owner?'Exclusive playback · use shared mode for EQ.':!d.active?'Select this device as the system output first.':d.channels!==2?'A stereo output is required.':''
 const dirty=on&&(flatCheck||JSON.stringify(curve())!==JSON.stringify(pendingEQ?.draft))
 power.disabled=!on&&!!route
 $('[data-key=commitEQ]').disabled=!dirty||!!route||engine==='starting'
 $('#eqNote').textContent=route||(engine==='waiting'?'Play audio within 15 seconds and allow system audio access.':flatCheck?'Filters bypassed · same preamp.':engine==='apo'?'APO configuration written. Verify installation on this endpoint.':engine==='starting'?'Opening audio path…':!on&&engine!=='off'?engine:dirty?'Changes pending · Apply to hear this curve.':on&&pendingEQ?'Shared stereo · '+pendingEQ.pre+' dB preamp'+(pendingEQ.pre<pendingEQ.draft.pre?' (trim protected)':''):'Preview only · enable to process shared playback.')
}
function eqRouteKey(d){
 return JSON.stringify([d?.id,d?.rate,d?.channels,!!d?.owner,d?.active,d?.port,matches(selected(),d)?db.current:''])
}
function checkEQRoute(d){
 const key=eqRouteKey(d)
 if(eqRoute===key)return autoStart(d)
 if(matchSession){matchSession=null;dialog.close()}
 if(eqOn())send('eq:off')
 audition=false;clearTimeout(auditionTimer)
 eqRoute=key;baseShape=compareShape=null;chartMode='filters';chosenBand=0;engine='off';pendingEQ=null;eqDrag=null
 recallAttempted=flatCheck=false
 autoStart(d)
}
function pushEQ(source=curve(),flat=false,temporary=false){
 clearTimeout(auditionTimer)
 const d=active()
 if(!d||!d.rate||!d.active||d.owner||d.channels!==2)return notify('Use the default shared stereo output.')
 const draft=cloneEQ(source)
 if(draft.bands.some(b=>!validBand(b))||draft.pre>0||draft.pre< -60)return notify('Review the EQ settings first.')
 if(enabledBands(draft).some(b=>b[1]>=d.rate/2))return notify('A band is above the output frequency range.')
 if(!trackpad&&!window.chrome?.webview)return notify('Use the desktop app for audio processing.')
 const pre=Math.min(draft.pre,trimFor(draft,d.rate))
 if(!Number.isFinite(pre)||pre< -60)return notify('Reduce EQ boosts before applying.')
 flatCheck=flat
 recallAttempted=true
 pendingEQ={draft,temporary,id:d.id,pre,route:eqRoute}
 engine='starting';eqLabel()
 send('eq:'+JSON.stringify({id:d.id,rate:d.rate,bands:flat?[]:enabledBands(draft),pre}))
}
function toggleEQ(){
 if(eqOn()){recallAttempted=true;flatCheck=false;audition=false;clearTimeout(auditionTimer);send('eq:off')}
 else pushEQ()
}
function quickAction(action){
 if(dialog.open)return
 if(action==='eq'){toggleEQ();return}
 if(compact&&pages.includes(action))setCompact(false)
 if(action==='up'||action==='down'){
   if(page!=='Live')$('nav [data-key=Live]').click()
   step(action==='up'?1:-1)
 }else if(pages.includes(action))$('nav [data-key='+action+']').click()
}
function validBand(b){
 return b.every(Number.isFinite)&&shapes[b[0]]&&b[1]>=10&&b[1]<=22000&&Math.abs(b[2])<=24&&b[3]>=.1&&b[3]<=20
}
function parseEQ(text,name){
 const bands=[],muted=[]
 let pre=0
 for(const raw of text.split(/\r?\n/)){
   const line=raw.trim()
   if(!line||line.startsWith('#'))continue
   const gain=line.match(/^Preamp:\s*([-+.\d]+)\s*dB$/i)
   if(gain){pre=Number(gain[1]);continue}
   const m=line.match(/^Filter\s*\d*:\s*(?:ON|OFF)\s+(PK|LSC|HSC)\s+Fc\s+([.\d]+)\s*Hz\s+Gain\s+([-+.\d]+)\s*dB\s+Q\s+([.\d]+)$/i)
   if(!m)throw Error('Expected PK, LSC or HSC with Fc, Gain and Q.')
   const b=[shapes.indexOf(m[1].toUpperCase()),Number(m[2]),Number(m[3]),Number(m[4])]
   if(!validBand(b))throw Error('Band outside the supported range.')
   if(/:\s*OFF/i.test(line))muted[bands.length]=true
   bands.push(b)
 }
 if(!bands.length||bands.length>20||!Number.isFinite(pre)||pre< -60||pre>0)throw Error('Use 1–20 bands and a preamp from −60 to 0 dB.')
 return muted.length?{name,pre,bands,muted}:{name,pre,bands}
}
function eqText(c){
 return ['Preamp: '+c.pre+' dB',...c.bands.map(([type,f,g,q],i)=>'Filter '+(i+1)+(c.muted?.[i]?': OFF ':': ON ')+shapes[type]+' Fc '+f+' Hz Gain '+g+' dB Q '+q)].join('\n')
}
function eqTransfer([type,f,g,q],rate){
 const a=10**(g/40),w=2*Math.PI*f/rate,c=Math.cos(w),alpha=Math.sin(w)/(2*q)
 const x=a+1,y=a-1,z=2*Math.sqrt(a)*alpha
 if(type===0)return [1+alpha*a,-2*c,1-alpha*a,1+alpha/a,-2*c,1-alpha/a]
 if(type===1)return [a*(x-y*c+z),2*a*(y-x*c),a*(x-y*c-z),x+y*c+z,-2*(y+x*c),x+y*c-z]
 return [a*(x+y*c+z),-2*a*(y+x*c),a*(x+y*c-z),x-y*c+z,2*(y-x*c),x-y*c-z]
}
function response(filters,f,rate){
 const w=2*Math.PI*f/rate,c=Math.cos(w),s=Math.sin(w)
 const power=(a,b,d)=>((a+d)*c+b)**2+((a-d)*s)**2
 let sum=0
 for(const [a,b,d,e,g,h] of filters)sum+=10*Math.log10(power(a,b,d)/power(e,g,h))
 return sum
}
function eqGraph(){
 const canvas=$('#response')
 if(!canvas)return
 const w=canvas.clientWidth,h=canvas.clientHeight,scale=window.devicePixelRatio||1
 if(!w||!h)return
 canvas.width=w*scale;canvas.height=h*scale
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale)
 const compare=chartMode==='measure'&&baseShape
 const draft=curve(),rate=eqRate()
 const fs=draft.bands.map((b,i)=>draft.muted?.[i]?[1,0,0,1,0,0]:eqTransfer(b,rate))
 const width=w-60,height=h-44
 const span=compare?24:Math.max(12,...draft.bands.map(b=>Math.ceil(Math.abs(b[2])/6)*6))
 const x=f=>38+width*Math.log10(f/20)/3,y=v=>18+height*(.5-v/(span*2))
 ctx.font='11px monospace';ctx.lineWidth=1
 for(const f of [20,30,40,50,60,70,80,90,100,200,300,400,500,600,700,800,900,1000,2000,3000,4000,5000,6000,7000,8000,9000,10000,20000]){
   const major=[20,50,100,200,500,1000,2000,5000,10000,20000].includes(f)
   ctx.fillStyle=major?'#26403b':'#152725';ctx.fillRect(x(f),18,1,height)
   if(major){ctx.textAlign='center';ctx.fillStyle='#a5c8bd';ctx.fillText(f<1000?f:f/1000+'k',x(f),h-7)}
 }
 for(let j=-2;j<=2;j++){
   const v=j*span/2
   ctx.fillStyle=j===0?'#54746b':'#26403b';ctx.fillRect(38,y(v),width,1)
   ctx.textAlign='right';ctx.fillStyle='#a5c8bd';ctx.fillText(v>0?'+'+v:v,30,y(v)+4)
 }
 const line=(points,color,thick=2)=>{
   ctx.strokeStyle=color;ctx.lineWidth=thick;ctx.beginPath()
   for(const [f,g] of points)ctx.lineTo(x(f),y(g))
   ctx.stroke()
 }
 ctx.save();ctx.beginPath();ctx.rect(38,12,width,height+12);ctx.clip()
 const points=Array.from({length:601},(_,i)=>{const f=20*10**(i/200);return [f,response(fs,f,rate)]})
 if(compare){
   line(compare.target,'#859797',1.5)
   if(compareShape)line(compareShape.raw,'#ff9158')
   line(compare.raw,'#72f8cb')
 }else{
   const b=fs[chosenBand]
   if(b)line(points.map(([f])=>[f,response([b],f,rate)]),'#db7947',1.4)
   ctx.shadowColor='#48edb457';ctx.shadowBlur=7
   line(points,'#7cfcce',2.5);ctx.shadowBlur=0
   draft.bands.forEach(([,f,g],i)=>{
     const px=x(f),py=y(g)
     ctx.fillStyle=draft.muted?.[i]?'#47504e':i===chosenBand?'#ff8151':'#183b32';ctx.strokeStyle='#a4ffdc';ctx.lineWidth=1.3
     ctx.beginPath();ctx.arc(px,py,9,0,Math.PI*2);ctx.fill();ctx.stroke()
     ctx.fillStyle=i===chosenBand?'#091210':'#dffff4';ctx.textAlign='center';ctx.fillText(i+1,px,py+4)
   })
 }
 ctx.restore()
 const peak=Math.max(0,...points.map(p=>p[1]),...enabledBands(draft).map(b=>response(fs,b[1],rate)),response(fs,0,rate),response(fs,rate/2,rate))
 const legend=$('#probeLabel')
 canvas.onpointerleave=()=>{legend.textContent=compare?'Aligned at 1 kHz':'Drag points · double-click to add'}
 canvas.inspect=f=>{
   const near=series=>series.reduce((a,b)=>Math.abs(a[0]-f)<Math.abs(b[0]-f)?a:b)[1]
   legend.textContent=f+' Hz  /  '+(compare?near(compare.raw).toFixed(1)+(compareShape?' vs '+near(compareShape.raw).toFixed(1):''):(response(fs,f,rate)+draft.pre).toFixed(1))+' dB'
 }
 const suggested=trimFor(draft,rate)
 const head=$('[data-key=headroom]')
 head.textContent='Auto trim '+suggested.toFixed(1)+' dB'
 head.dataset.trim=Math.max(-60,suggested)
 head.classList.toggle('needsTrim',draft.pre+peak>.05)
 $('#eqLegend').textContent=compare?'Mint · '+compare.name+'    /    Gray · target'+(compareShape?'    /    Orange · '+compareShape.name:'')+'    /    Aligned at 1 kHz':'Mint · combined response     /     Orange · selected filter     /     Before preamp'
 canvas.coords=(u,v)=>[Math.max(20,Math.min(20000,Math.round(20*10**(3*(u-38)/width)))),Math.max(-24,Math.min(24,Math.round(span*20*(.5-(v-18)/height))/10))]
 canvas.nearest=(u,v)=>draft.bands.findIndex(([,f,g])=>Math.hypot(u-x(f),v-y(g))<14)
}
function eqPanel(){
 return '<section class="eqPanel"><div class="eqTitle"><h2>Parametric EQ</h2><span id="eqBadge"></span><div id="eqNote"></div>'+button('Live edits','auditionEQ')+button('Apply','commitEQ')+button('Enable EQ','eqPower','primary')+'</div>'+
 '<div class="eqBar"><div id="banks"></div>'+button('Copy A → B','copyBank')+'<strong id="eqName"></strong>'+button('Presets','eqPresets')+button('Import / export','eqText')+button('AutoEq','autoEq','outline')+'</div>'+
 '<div class="eqBar" id="recallBar"></div>'+
 '<div class="eqScreen"><canvas id="response" aria-label="Equalizer response in decibels. Drag a numbered band to edit."></canvas><div><span id="eqLegend"></span>'+button('Target','targetEQ')+button('Match A/B','matchEQ')+button('Compare headphones','compareModels')+'</div></div>'+
 '<div class="eqBar trim"><label>Preamp <input aria-label="Preamp" type="number" min="-60" max="0" step=".1" id="trim"> dB</label>'+button('Auto trim','headroom')+'<span id="probeLabel">Drag points · double-click to add</span><div class="historyKeys">'+button('Undo','undoEQ')+button('Redo','redoEQ')+'</div>'+button('Reset','resetEQ')+button('+ Band','addBand')+'</div><div id="bandList"></div></section>'
}
function drawEditor(){
 if(!$('#response'))return
 checkpoint()
 $('[data-key=undoEQ]').title='Undo draft change (⌘ / Ctrl + Z)'
 $('[data-key=redoEQ]').title='Redo draft change (⌘ / Ctrl + Shift + Z)'
 const s=slots(),c=curve()
 if(chartMode==='filters'&&eqCache.has(c.measurement)&&baseShape?.name!==catalog[c.measurement][0]){
   baseShape=measurement(eqCache.get(c.measurement).csv,c.measurement)
   compareShape=null
 }
 $('#banks').innerHTML=[0,1].map(i=>button('AB'[i],'bank',i===s.side?'primary':'',i)).join('')
 $('[data-key=copyBank]').textContent=s.side?'Copy B → A':'Copy A → B'
 $('#trim').value=c.pre
 $('#eqName').textContent=c.name
 $('#eqName').title=c.name+' · '+(active()?.name||'No output')
 const linked=selected()
 if(linked?.equalization&&matches(linked,active())){
   $('#eqName').innerHTML=button('Load setup EQ','setupCurve')+' '+esc(c.name)
 }
 $('#bandList').innerHTML=c.bands.map(([t,f,g,q],i)=>'<div class="bandRow '+(i===chosenBand?'picked':'')+'" data-band="'+i+'">'+
 '<button class="bandEnable" title="Toggle band" aria-label="Enable band '+(i+1)+'" aria-pressed="'+(!c.muted?.[i])+'" data-key="toggleBand" data-id="'+i+'">'+(i+1)+'</button><select aria-label="Band '+(i+1)+' type">'+titles.map((v,n)=>'<option value="'+n+'" '+(n===t?'selected':'')+'>'+v+'</option>').join('')+'</select>'+
 [['Hz',f,10,22000,1],['dB',g,-24,24,.1],['Q',q,.1,20,.01]].map(([label,value,min,max,step])=>'<label><input aria-label="Band '+(i+1)+' '+label+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'">'+label+'</label>').join('')+
 '<button data-key="removeBand" data-id="'+i+'" aria-label="Remove band '+(i+1)+'">×</button></div>').join('')
 const canvas=$('#response')
 canvas.onpointerdown=e=>{
   if(chartMode==='measure'||e.button!==0)return
   const i=canvas.nearest(e.offsetX,e.offsetY)
   if(i<0)return
   chosenBand=i;eqDrag=e.pointerId;canvas.setPointerCapture(eqDrag);drawEditor()
 }
 canvas.onpointermove=e=>{
   const [f,g]=canvas.coords(e.offsetX,e.offsetY)
   canvas.inspect(f)
   if(eqDrag!==e.pointerId)return
   c.bands[chosenBand].splice(1,2,f,g)
   const inputs=$('.picked').querySelectorAll('input');inputs[0].value=f;inputs[1].value=g
   queueGraph();liveEdit()
 }
 canvas.ondblclick=e=>{
   if(chartMode==='measure'||c.bands.length>=20||canvas.nearest(e.offsetX,e.offsetY)>=0)return
   const [f,g]=canvas.coords(e.offsetX,e.offsetY)
   chosenBand=c.bands.push([0,f,g,1])-1;edited();drawEditor();liveEdit()
 }
 canvas.onlostpointercapture=()=>{
   if(!canvas.isConnected||eqDrag===null)return
   eqDrag=null;edited();checkpoint();liveEdit()
 }
 $('#bandList').onchange=e=>{
   const el=e.target.closest('.bandRow')
   const b=Array.from(el.querySelectorAll('select,input'),v=>v.value===''?NaN:Number(v.value))
   if(validBand(b)){
     chosenBand=+el.dataset.band;c.bands[chosenBand]=b;edited();liveEdit();chartMode='filters'
   }else notify('Check frequency, gain and Q limits.')
   drawEditor()
 }
 $('#trim').onchange=e=>{
   c.pre=Math.min(0,Math.max(-60,Number(e.target.value)))
   saveEQ();drawEditor();liveEdit()
 }
 $('[data-key=compareModels]').textContent=chartMode==='measure'?'Return to filters':'Compare headphones'
 eqGraph();eqLabel()
}
function eqDialog(title,body){
 form.onsubmit=e=>e.preventDefault()
 form.innerHTML=heading(title,button('Done','cancel'))+body+'<p id="eqError" role="status"></p>'
 dialog.showModal()
}
function showPresets(){
 db.presets??=[]
 eqDialog('EQ presets','<div class="eqBar"><input id="presetName" maxlength="70" placeholder="Preset name">'+button('Save copy','saveCurve')+'</div><div id="savedEQ"></div>')
 const show=()=>$('#savedEQ').innerHTML=db.presets.map((p,i)=>row('bits',p.name,p.bands.length+' bands · '+p.pre+' dB',button('Load','loadCurve','',i)+button('Delete','delCurve','',i))).join('')||'<p>Save the current bank to use it on another output.</p>'
 show()
 $('#presetName').value=curve().name
 $('#presetName').select()
 $('[data-key=saveCurve]').onclick=()=>{
   const title=$('#presetName').value.trim()
   if(!title)return
   const copy=cloneEQ(curve());copy.name=title
   db.presets.unshift(copy);saveEQ();show()
 }
 $('#savedEQ').onclick=e=>{
   const target=e.target.closest('button')
   if(!target)return
   const i=+target.dataset.id
   if(target.dataset.key==='loadCurve'){chartMode='filters';useEQ(db.presets[i]);dialog.close()}
   else if(target.textContent==='Delete')target.textContent='Confirm'
   else{db.presets.splice(i,1);saveEQ();show()}
 }
}
function importEQ(){
 eqDialog('Equalizer APO text','<p>Copy the current bank or replace the text with an AutoEq parametric preset.</p><textarea spellcheck="false" id="eqCode"></textarea>'+button('Load draft','loadText'))
 $('#eqCode').value=eqText(curve());$('#eqCode').select()
 $('[data-key=loadText]').onclick=()=>{
   try{chartMode='filters';useEQ(parseEQ($('#eqCode').value,'Imported'));dialog.close()}
   catch(e){$('#eqError').textContent=e.message}
 }
}
const afulIndex=catalog.findIndex(([name])=>name==='AFUL Performer 7')
const eqCache=new Map([[afulIndex,bundledAFUL]])
for(const [name,model] of Object.entries(offlineModels)){
 const index=catalog.findIndex(([label])=>label===name)
 if(index>=0)eqCache.set(index,model)
}
const localModels=[...eqCache.keys()].reverse()
async function autoData(index){
 if(eqCache.has(index))return eqCache.get(index)
 const path=catalog[index][1],leaf=path.split('/').pop()
 if(path.includes('..')||!leaf)throw Error('Invalid catalog path')
 const url='https://raw.githubusercontent.com/jaakkopasanen/AutoEq/master/results/'+path+'/'+leaf
 async function get(suffix){
   const r=await fetch(url+suffix,{credentials:'omit',signal:AbortSignal.timeout(15000)})
   if(!r.ok)throw Error('AutoEq download failed. Try another measurement or import the filter text.')
   return r.text()
 }
 const [txt,csv]=await Promise.all([get('%20ParametricEQ.txt'),get('.csv')])
 const value={txt,csv};eqCache.set(index,value);return value
}
function measurement(csv,index){
 const rows=csv.trim().split(/\r?\n/),fields=rows.shift().split(',')
 const columns=['frequency','smoothed','target'].map(k=>fields.indexOf(k))
 if(columns.includes(-1))throw Error('Missing measurement columns.')
 const data=rows.map(r=>r.split(',')).map(r=>columns.map(i=>Number(r[i]))).filter(r=>r.every(Number.isFinite)&&r[0]>0)
 if(data.length<5)throw Error('Measurement data incomplete.')
 const at=data.reduce((a,b)=>Math.abs(a[0]-1000)<Math.abs(b[0]-1000)?a:b)
 const points=i=>data.map(r=>[r[0],r[i]-at[i]])
 return {name:catalog[index][0],raw:points(1),target:points(2)}
}
function catalogDialog(compare){
 const routeAtOpen=eqRoute
 eqDialog(compare?'Compare headphones':'AutoEq · '+catalog.length.toLocaleString()+' models',
 '<p>Choose a measurement source. Both AFUL 5+2 and Performer 7 are included. Other results load from AutoEq on GitHub when selected.</p>'+
 '<input type="search" id="modelSearch" placeholder="Search headphones and IEMs" autocomplete="off"><div id="models"></div>')
 const input=$('#modelSearch'),list=$('#models'),error=$('#eqError')
 input.value=iem(selected()||{})||''
 function show(){
   const terms=input.value.toLowerCase().trim().split(/\s+/)
   const result=[]
   if(!input.value)result.push(...localModels)
   for(let i=0;i<catalog.length&&result.length<60;i++)
     if(!result.includes(i)&&terms.every(t=>(catalog[i][0]+(i===afulIndex?' 5+2':'')).toLowerCase().includes(t)))result.push(i)
   list.innerHTML=result.map(i=>row('headphones',catalog[i][0],decodeURIComponent(catalog[i][1].split('/')[0])+(i===afulIndex?' · 5+2':'')+(eqCache.has(i)?' · available locally':''),button(compare?(baseShape?'Compare':'Set reference'):'Load draft','model','',i))).join('')||'<p>No exact match. Try fewer words.</p>'
 }
 input.oninput=show;show();input.select()
 list.onclick=async e=>{
   const el=e.target.closest('button')
   if(!el||input.disabled)return
   const index=+el.dataset.id
   input.disabled=true;error.textContent='Reading measurement…'
   try{
     const data=await autoData(index)
     if(!dialog.open||!input.isConnected)return
     if(routeAtOpen!==eqRoute)throw Error('Output changed. Open the catalog again.')
     const shape=measurement(data.csv,index)
     if(!compare){
       const c=parseEQ(data.txt,shape.name)
       c.measurement=index
       baseShape=shape;compareShape=null
       chartMode='filters';useEQ(c);dialog.close()
     }else if(!baseShape){
       baseShape=shape;input.value='';show();error.textContent='Reference · '+shape.name+'. Choose another model.'
     }else{
       compareShape=shape;chartMode='measure';dialog.close();drawEditor()
     }
   }catch(e){error.textContent=e.message}
   finally{input.disabled=false}
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button[data-key]')
 if(!el)return
 const {key,id}=el.dataset
 switch(key){
 case 'undoEQ':stepHistory(-1);return
 case 'redoEQ':stepHistory(1);return
 case 'setupCurve':chartMode='filters';useEQ(selected().equalization);return
 case 'auditionEQ':audition=!audition;eqLabel();return
 case 'eqPower':toggleEQ();return
 case 'commitEQ':pushEQ();return
 case 'eqPresets':showPresets();return
 case 'eqText':importEQ();return
 case 'autoEq':catalogDialog(false);return
 case 'compareModels':
   if(chartMode==='measure'){chartMode='filters';drawEditor()}else catalogDialog(true)
   return
 case 'bank':audition=false;clearTimeout(auditionTimer);slots().side=Number(id);chosenBand=0;baseShape=null;compareShape=null;break
 case 'copyBank':{
   const s=slots()
   if(el.textContent.indexOf('Confirm')<0){el.textContent='Confirm copy';return}
   s.curves[1-s.side]=cloneEQ(curve());break
 }
 case 'toggleBand':{
   chosenBand=+id
   const muted=curve().muted??=[]
   muted[chosenBand]=!muted[chosenBand]
   break
 }
 case 'resetEQ':
   if(el.textContent!=='Confirm'){el.textContent='Confirm';return}
   el.textContent='Reset';useEQ(flatEQ());break
 case 'removeBand':curve().muted?.splice(+id,1);curve().bands.splice(+id,1);chosenBand=0;break
 case 'headroom':curve().pre=Number(el.dataset.trim);break
 case 'addBand':
   if(curve().bands.length>=20)return notify('20 bands maximum')
   chosenBand=curve().bands.push([0,1000,0,1])-1;break
 default:return
 }
 chartMode='filters';if(['removeBand','toggleBand','addBand'].includes(key))edited();else saveEQ();drawEditor()
 if(['headroom','toggleBand','removeBand'].includes(key))liveEdit()
})
window.addEventListener('resize',eqGraph)
