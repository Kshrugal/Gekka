// Bind a setup prepared offline once, then follow only that endpoint's UID.
function bindSetups(){
 let changed=false
 for(const p of db.profiles){
   if(!p.device?.startsWith('model:'))continue
   const candidates=outputs.filter(d=>adapter(d)&&'model:'+adapter(d).model===p.device)
   if(candidates.length!==1)continue
   const d=candidates[0]
   p.device=d.id;p.dac=name(d)
   const key=JSON.stringify(d.id)
   db.equalizers??={}
   const start=p.autoCurve||p.equalization
   if(start&&!db.equalizers[key])db.equalizers[key]={side:1,curves:[cloneEQ(p.equalization||flatEQ()),cloneEQ(start)]}
   db.preferred[d.id]??=p.id
   changed=true
 }
 if(changed)saveEQ()
}
const khz=rate=>rate?rate/1000+' kHz':'—'
const playback=d=>d?.owner?d.owner+' · exclusive':!d?.playing?'Idle':d.players?.join(' + ')||'Playing'
const physical=d=>d?.physicalRate?[khz(d.physicalRate),d.physicalBits?d.physicalBits+' bit':''].filter(Boolean).join(' / '):'Unavailable'
function routeDetails(d,refresh=false){
 if(!d)return
 const rates=d.rates||[]
 const values=[
   ['Output',name(d)],['System name',d.name],['Manufacturer',d.maker],
   ['Playback',playback(d)],['Analyzer',d.exclusivePID?'Read-only player tap':''],['Mixer',format(d)],['Hardware stream',physical(d)],
   ['DAC input',d===active()&&hardware?signalText(hardware[5]):''],
   ['Controls',[d.volume>=0?'System volume':'',adapter(d)?.label?'USB adapter':'',d.rateWritable&&rates.length>1?'Sample rate':''].filter(Boolean).join(' · ')||'Monitor only'],
   ['Rates (kHz)',rates.map(v=>v/1000).join('  /  ')]
 ]
 const details=values.filter(([,v])=>v).map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')
 if(refresh){
   $('#routeDetails').innerHTML=details
   rateGuard()
   return
 }
 eqDialog('Signal path','<dl id="routeDetails">'+details+'</dl>'+
 '<p>These formats describe the output. A player can resample tracks before they reach it. Check the player for the original codec, bit depth and bitrate.</p>'+
 (d.rateWritable&&rates.length>1?options('routeRate','Device sample rate',rates.map(r=>[r,khz(r)]),d.rate)+
 '<div class="actions"><small id="rateHint"></small>'+button('Set rate','setRate','primary')+'</div>':''))
 form.dataset.route=d.id
 if($('#routeRate'))$('#routeRate').onchange=rateGuard
 rateGuard()
}
function rateGuard(){
 const picker=$('#routeRate')
 if(!picker||!dialog.open)return
 const d=outputs.find(o=>o.id===form.dataset.route)
 const why=!d?'Disconnected':d.owner?'Exit exclusive mode first.':d.playing?'Pause playback first.':d.id===active()?.id&&eqOn()?'Bypass EQ first.':!d.rates?.includes(+picker.value)?'Rate unavailable.':d.rate===+picker.value?'Current rate':''
 $('#rateHint').textContent=why||'Changes the device for all apps.'
 $('[data-key=setRate]').disabled=!!why
}
function rateResult(ok){
 if($('#routeRate')&&dialog.open)dialog.close()
 notify(ok?'Device rate verified':'Rate unchanged or unverified. Check the output.')
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-key]')
 if(!el)return
 if(el.dataset.key==='routeDetails')routeDetails(outputs.find(o=>o.id===el.dataset.id))
 if(el.dataset.key==='setRate'&&!el.disabled){
   el.disabled=true
   send('rate:'+JSON.stringify({id:form.dataset.route,rate:+$('#routeRate').value}))
 }
})

// Keep automatic playback independent from the editor's unapplied draft.
function recallTarget(){
 const p=selected()
 return matches(p,active())?p:slots()
}
let recallAttempted=false,flatCheck=false
function autoStart(d){
 if(!d?.active||!d.playing||d.owner||!d.rate||d.channels!==2||engine!=='off'||recallAttempted)return
 const saved=recallTarget().autoCurve
 if(!saved)return
 recallAttempted=true
 pushEQ(saved)
}
function trimFor(c,rate){
 const bands=enabledBands(c),filters=bands.map(b=>eqTransfer(b,rate))
 let peak=0
 for(const f of [0,rate/2,...bands.map(b=>b[1])])peak=Math.max(peak,response(filters,f,rate))
 for(let i=0;i<1024;i++)peak=Math.max(peak,response(filters,10*(rate/20)**(i/1024),rate))
 return -Math.ceil(peak*10)/10
}
function recallControls(){
 const bar=$('#recallBar')
 if(!bar)return
 const d=active(),target=recallTarget(),saved=target.autoCurve
 const label=matches(selected(),d)?selected().name:d?name(d):'No output'
 bar.innerHTML='<strong>'+esc(label)+'</strong><span>'+esc(saved?'Auto · '+saved.name:'Manual')+'</span>'+
   (saved?button('Load saved','loadAuto'):'')+
   button(saved?'Disable auto':'Auto recall','rememberEQ',saved?'primary':'')+
   button('Half gains','halfEQ')+button(flatCheck?'Restore EQ':'Flat check','flatCheck',flatCheck?'primary':'')
 $('[data-key=rememberEQ]').disabled=!d
 $('[data-key=flatCheck]').disabled=!pendingEQ||!['active','apo'].includes(engine)
 $('[data-key=flatCheck]').title='Compare without filters at the same preamp setting'
 $('[data-key=rememberEQ]').title='Recall this curve when shared playback starts. Apply updates the remembered curve.'
}
document.addEventListener('click',e=>{
 const key=e.target.closest('[data-key]')?.dataset.key
 if(key==='loadAuto')useEQ(recallTarget().autoCurve)
 if(key==='rememberEQ'){
   const target=recallTarget()
   if(target.autoCurve){delete target.autoCurve;notify('Auto recall off. Current playback stays unchanged.')}
   else {
     target.autoCurve=cloneEQ(curve())
     recallAttempted=false
     if(eqOn())pushEQ()
     else {autoStart(active());if(!active()?.playing)notify('Saved for shared playback on this output.')}
   }
   saveEQ();recallControls()
 }
 if(key==='flatCheck'&&pendingEQ){
   audition=false
   pushEQ(pendingEQ.draft,!flatCheck)
 }
 if(key==='halfEQ'){
   const c=cloneEQ(curve())
   delete c.targetBase;delete c.targetGains
   for(const b of c.bands)b[2]=Math.round(b[2]*5)/10
   c.name=c.name.replace(/ · ½$/,'')+' · ½'
   c.pre=Math.max(-60,trimFor(c,eqRate())-1)
   useEQ(c)
 }
})
