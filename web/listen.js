// Equal energy per octave (pink reference), integrated as power, not averaged dB.
function matchedBanks(curves,rate){
 const sides=curves.map(source=>{
   const c=cloneEQ(source),bands=enabledBands(c)
   if(bands.some(b=>!validBand(b)||b[1]>=rate/2))throw Error('Check the bands against this output rate.')
   const filters=bands.map(b=>eqTransfer(b,rate))
   const base=Math.min(c.pre,trimFor(c,rate))
   let sum=0
   for(let n=0;n<1024;n++){
     const f=20*(Math.min(20000,rate*.49)/20)**((n+.5)/1024)
     sum+=10**(response(filters,f,rate)/10)
   }
   return {c,base,level:base+10*Math.log10(sum/1024)}
 })
 const target=Math.min(...sides.map(s=>s.level))
 for(const s of sides){
   s.cut=s.level-target
   s.c.pre=s.base-s.cut
   if(!Number.isFinite(s.c.pre)||s.c.pre< -60)throw Error('Reduce the gain difference between banks.')
 }
 return sides
}
let matchSession=null
function compareEQ(){
 if(!pendingEQ||!['active','apo'].includes(engine)||flatCheck)return notify('Enable shared EQ and exit Flat check first.')
 const saved=cloneEQ(pendingEQ.draft),route=eqRoute
 let sides
 try{sides=matchedBanks(slots().curves,eqRate())}catch(e){return notify(e.message)}
 audition=false;clearTimeout(auditionTimer)
 const session={route,heard:false}
 matchSession=session
 eqDialog('Level match · A / B',options('matchSource','Compare',[[0,'Bank A and bank B'],[1,'Applied EQ and flat']],0)+
   '<p>Estimated using equal energy per octave. Only the louder side is attenuated. Actual loudness varies with the track.</p><div class="abListen"></div><p>Closing restores the previous EQ. Banks and automatic recall stay unchanged.</p>')
 function paintSides(){
   $('.abListen').innerHTML=sides.map(({c,cut},i)=>
     '<button type="button" aria-pressed="false"><strong>'+('AB'[i])+'</strong><b>'+esc(c.name)+'</b><span>Match '+(cut>.005?'−':'')+cut.toFixed(2)+' dB</span><span>Preamp '+c.pre.toFixed(2)+' dB</span></button>').join('')
   const keys=[...form.querySelectorAll('.abListen button')]
   keys.forEach((el,i)=>el.onclick=()=>{
     if(route!==eqRoute||!['active','apo'].includes(engine))return
     session.heard=true
     keys.forEach(k=>k.setAttribute('aria-pressed',String(k===el)))
     pushEQ(sides[i].c,false,true)
   })
 }
 paintSides()
 $('#matchSource').onchange=e=>{
   if(session.heard&&eqOn())pushEQ(saved,false,true)
   session.heard=false
   sides=matchedBanks(+e.target.value?[saved,flatEQ()]:slots().curves,eqRate())
   paintSides()
 }
 dialog.addEventListener('close',()=>{
   if(matchSession!==session)return
   matchSession=null
   if(session.heard&&eqOn()&&route===eqRoute)pushEQ(saved,false,true)
 },{once:true})
}
const targetBands=[[1,105,.71],[0,450,.8],[0,2600,1],[2,8000,.71]]
function targetEditor(){
 const origin=curve(),route=eqRoute
 const initial=origin.targetBase||origin
 eqDialog('Custom target','<p>Adjust the response relative to '+esc(initial.name)+'. Start with your AutoEq correction or a flat bank.</p>'+
 '<div class="targetGrid">'+['Bass · 105 Hz','Body · 450 Hz','Presence · 2.6 kHz','Air · 8 kHz'].map((v,i)=>'<label>'+v+'<input type="range" min="-6" max="6" step=".5" value="'+(origin.targetGains?.[i]||0)+'"><b></b></label>').join('')+'</div><div class="actions">'+button('Load draft','setTarget','primary')+'</div>')
 const sliders=[...form.querySelectorAll('.targetGrid input')]
 sliders.forEach(el=>{el.oninput=()=>el.nextElementSibling.textContent=(+el.value>0?'+':'')+el.value+' dB';el.oninput()})
 $('[data-key=setTarget]').onclick=()=>{
   if(route!==eqRoute||origin!==curve())return dialog.close()
   const c=cloneEQ(initial),gains=sliders.map(x=>+x.value)
   targetBands.forEach(([t,f,q],i)=>{if(gains[i])c.bands.push([t,f,gains[i],q])})
   if(c.bands.length>20)return $('#eqError').textContent='Make room for the target filters first (20 bands maximum).'
   if(gains.some(Boolean)){
     c.targetBase=cloneEQ(initial);c.targetGains=gains;c.name+=' · Custom'
     c.pre=Math.min(c.pre,trimFor(c,eqRate()))
   }
   chartMode='filters';useEQ(c);dialog.close()
 }
}
document.addEventListener('click',e=>{
 const key=e.target.closest('[data-key]')?.dataset.key
 if(key==='matchEQ')compareEQ()
 if(key==='targetEQ')targetEditor()
})

let compact=false
function setCompact(value){
 if(compact===value||dialog.open)return
 if(!value)unmountPlayer()
 compact=value
 document.body.classList.toggle('mini',value)
 page='Live';send(value?'mini:on':'mini:off');render()
}
function compactDeck(){
 if(!compact)return
 const d=active()
 const main=$('main')
 main.insertAdjacentHTML('beforeend','<section class="transport">'+
 button('◀◀','previous')+button('▶ / Ⅱ','playPause','primary')+button('▶▶','nextTrack')+
 '<span id="elapsed"></span>'+button('−','minus')+button('+','increase')+button('Expand','expand')+'</section>')
 mountPlayer()
 $('#elapsed').textContent=duration(session.seconds)
 $('.device').disabled=true
 $('#liveEQ').disabled=true
}
function shortcut(action){
 if(dialog.open||!loaded)return
 if(action==='mini')return setCompact(!compact)
 if(action==='eq')return toggleEQ()
 if(action==='A'||action==='B'){
   if(!['active','apo'].includes(engine)||active()?.owner)return notify('Enable shared EQ first.')
   slots().side=action==='A'?0:1
   audition=false;chosenBand=0;chartMode='filters';baseShape=compareShape=null
   saveEQ();drawEditor();pushEQ()
   return
 }
}
function shortcutStatus(ok){
 if(!ok){db.shortcuts=false;saveEQ();notify('Shortcut unavailable. Check other apps.');if($('#refresh'))settings()}
}
document.addEventListener('click',e=>{
 const k=e.target.closest('[data-key]')?.dataset.key
 if(k==='mini'||k==='expand')setCompact(!compact)
 if(['previous','playPause','nextTrack'].includes(k))send('media:'+(k==='playPause'&&track?(track.playing?'pause':'play'):k))
 if(k==='shortcuts'){db.shortcuts=!db.shortcuts;saveEQ();settings();send(db.shortcuts?'keys:on':'keys:off')}
 if(k==='eco'){db.eco=!db.eco;saveEQ();settings();send(db.eco?'eco:on':'eco:off');animateSignal()}
})
document.addEventListener('keydown',e=>{
 if(!compact)return
 if(e.key==='Escape')setCompact(false)
 if(['1','2','3','4','5',','].includes(e.key))e.stopImmediatePropagation()
})

let session={seconds:0,devices:new Map()},lastTick=performance.now()
function duration(seconds){
 const n=Math.floor(seconds)
 return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':')
}
setInterval(()=>{
 const now=performance.now(),elapsed=(now-lastTick)/1000
 lastTick=now
 const d=active()
 if(!d?.playing||elapsed>3)return
 session.seconds+=elapsed
 session.devices.set(name(d),(session.devices.get(name(d))||0)+elapsed)
 if($('#elapsed'))$('#elapsed').textContent=duration(session.seconds)
 if($('#stats'))paintStats()
},1000)
function paintStats(){
 $('#stats').innerHTML='<b>Playback activity · '+duration(session.seconds)+'</b>'+[...session.devices].map(([n,t])=>'<p>'+esc(n)+' · '+duration(t)+'</p>').join('')
}
function sessionDialog(){
 eqDialog('Listening session','<div id="stats"></div><p>Time the selected output reported playback since launch. Open streams can include silence. No audio or track names are stored.</p>'+button('Reset session','resetSession'))
 paintStats()
 $('[data-key=resetSession]').onclick=()=>{session.seconds=0;session.devices.clear();paintStats()}
}

function mixStatus(text){
 notify(text)
 if($('#mixNote'))$('#mixNote').textContent=text
}
function openMixer(){
 const d=active()
 if(!d||d.owner)return notify('Use shared playback to mix apps.')
 if(trackpad&&(!d.active||eqOn()))return notify('Select the system default and bypass EQ to mix.')
 eqDialog('App mixer','<p id="mixNote">'+(trackpad?'One shared stereo app at a time. A private audio tap reduces its level. Stopping playback, quitting or releasing restores normal volume. Lower output volume first.':'Adjust shared Windows sessions on this output. Windows can retain these levels.')+'</p><div id="mixRows"></div>')
 $('#mixRows').dataset.output=d.id
 if(trackpad)mixerList(d.id,d.apps||[])
 else send('mix:'+JSON.stringify({id:d.id,pid:0,level:-1}))
}
function mixerList(id,apps){
 const box=$('#mixRows')
 if(!box||box.dataset.output!==id||active()?.id!==id)return
 const d=active(),unique=new Map(apps.map(a=>[a.pid,a]))
 box.innerHTML=[...unique.values()].map(a=>{
   const n=a.level??(d.mixPID===a.pid?d.mixLevel:100)
   return '<label>'+esc(a.name)+'<input aria-label="'+esc(a.name)+' volume" type="range" min="'+(trackpad?1:0)+'" max="100" value="'+n+'" data-pid="'+a.pid+'"><b>'+n+'%</b></label>'
 }).join('')||'<p>No sessions found. Start playback and reopen Mixer.</p>'
 if(trackpad)box.insertAdjacentHTML('beforeend',button('Release app','releaseMix'))
 const update=(pid,level)=>{
   if(active()?.id===id&&!active()?.owner)send('mix:'+JSON.stringify({id,pid,level}))
 }
 box.oninput=e=>e.target.nextElementSibling.textContent=e.target.value+'%'
 box.onchange=e=>update(+e.target.dataset.pid,+e.target.value)
 if(trackpad)$('[data-key=releaseMix]').onclick=()=>{update(0,100);dialog.close()}
}

function readBackup(raw){
 function check(ok){if(!ok)throw Error('Invalid Gekka backup')}
 const record=o=>o&&typeof o==='object'&&!Array.isArray(o)
 const text=v=>typeof v==='string'
 const range=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max
 check(raw.length<=4194304)
 const data=JSON.parse(raw,(k,v)=>{
   check(!['__proto__','constructor','prototype'].includes(k))
   return v
 })
 check(record(data)&&Array.isArray(data.iems)&&Array.isArray(data.profiles)&&record(data.limits)&&record(data.preferred))
 function validate(c,depth=0){
   check(record(c)&&text(c.name)&&Number.isFinite(c.pre)&&c.pre<=0&&c.pre>=-60&&Array.isArray(c.bands)&&c.bands.length<=20)
   check(c.bands.every(b=>Array.isArray(b)&&b.length===4&&validBand(b)))
   if(c.muted)check(Array.isArray(c.muted)&&c.muted.every(v=>v===null||typeof v==='boolean'))
   if(c.measurement!=null)check(range(c.measurement,catalog.length-1))
   if(c.targetBase){
     check(!depth&&Array.isArray(c.targetGains)&&c.targetGains.length===4&&c.targetGains.every(n=>Number.isFinite(n)&&Math.abs(n)<=6))
     validate(c.targetBase,1)
   }
 }
 for(const item of [...data.iems,...data.profiles])check(record(item)&&text(item.name)&&text(item.id))
 for(const p of data.profiles){
   check(text(p.device)&&['plug','dac','notes','iem'].every(k=>p[k]==null||text(p[k])))
   if(p.memory)check(record(p.memory.values)&&Object.values(p.memory.values).every(Number.isInteger))
   if(p.caps)check(record(p.caps)&&Object.values(p.caps).every(n=>range(n,100)))
   if(p.autoCurve)validate(p.autoCurve)
   if(p.equalization)validate(p.equalization)
 }
 for(const k of ['shortcuts','eco','auto','analyze','motion','grain','haptics'])if(k in data)check(typeof data[k]==='boolean')
 check(text(data.current)&&text(data.pin))
 check(record(data.equalizers||{})&&Array.isArray(data.presets||[]))
 for(const s of Object.values(data.equalizers||{})){
   check(record(s)&&range(s.side,1)&&Array.isArray(s.curves)&&s.curves.length===2)
   s.curves.forEach(c=>validate(c))
 }
 for(const c of data.presets||[])validate(c)
 check(Object.values(data.limits).every(n=>range(n,100))&&[160,320,1000].includes(data.refresh))
 if(data.pair)check(Array.isArray(data.pair)&&data.pair.every(n=>range(n,4)))
 return data
}
let rollback=null
function previewBackup(raw){
 let data
 try{data=readBackup(raw)}catch{notify('Invalid library. Nothing changed.');return}
 if(eqOn()||outputs.some(d=>d.mixPID)||pending)return notify('Bypass EQ and release app mixing first.')
 if(dialog.open)dialog.close()
 eqDialog('Restore library?', '<p>'+data.iems.length+' earphones · '+data.profiles.length+' setups · '+(data.presets||[]).length+' presets</p><p>This replaces settings and drafts, including volume limits and automatic EQ rules. Restore only trusted files. You can undo this restore until you quit.</p>'+button('Replace library','replace','primary'))
 $('[data-key=replace]').onclick=()=>{
   if(eqOn()||outputs.some(d=>d.mixPID)||pending)return notify('Stop EQ and mixing first.')
   rollback=JSON.stringify(db)
   db=data;recallAttempted=true;audition=false;pendingEQ=null
   dialog.close();follow();page='Library'
   send(db.shortcuts?'keys:on':'keys:off');send(db.eco?'eco:on':'eco:off')
   eqRoute=eqRouteKey(active());baseShape=compareShape=null;chosenBand=0;chartMode='filters'
   syncDevice(true);save();notify('Library restored. Review auto recall before switching outputs.')
 }
}
document.addEventListener('click',e=>{
 const k=e.target.closest('[data-key]')?.dataset.key
 if(k==='backup'){saveEQ();send('library:save')}
 if(k==='restoreBackup')send('library:open')
 if(k==='rollback'&&rollback)previewBackup(rollback)
})
