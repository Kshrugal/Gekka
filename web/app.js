const trackpad=!!window.webkit?.messageHandlers?.gekka
function pulse(pattern='tick'){
 if(trackpad&&db.haptics)send('haptic:'+pattern)
}
const $=s=>document.querySelector(s)
const paths={
 mini:'M2 4h20v16H2z M11 11h8v6h-8z',
 Equalizer:'M4 6h16M4 12h16M4 18h16',
 Monitor:'M3 20V9m6 11V4m6 16v-7m6 7V6',
 Live:'M2 12h4l3-8 5 16 3-8h5',
 Outputs:'M3 6h18v12H3z M6 12h4 M16 10a2 2 0 1 0 .01 0',
 Library:'M4 4v16M9 4v16M14 5l6 14',
 headphones:'M3 15V11a9 9 0 0 1 18 0v4 M3 13h4v8H5q-2 0-2-2z M21 13h-4v8h2q2 0 2-2z',
 settings:'M6 3v5m0 4v9M3 8h6v4H3z M17 3v10m0 4v4m-3-8h6v4h-6z',
 scan:'M21 10A9 9 0 1 0 20 17 M21 4v6h-6',
 plus:'M5 12h14M12 5v14',
 link:'M9 15l6-6 M10 7l2-2a5 5 0 0 1 7 7l-2 2 M14 17l-2 2a5 5 0 0 1-7-7l2-2',
 bits:'M12 3l10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',
 channels:'M9 12a4 4 0 1 0 0 .01 M23 12a4 4 0 1 0 0 .01',
 next:'M9 5l7 7-7 7',
 down:'M6 9l6 6 6-6'
}
const icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
let db={analyze:true,grain:true,iems:[],profiles:[],current:'',auto:true,motion:true,preferred:{},haptics:true,refresh:160,limits:{},pin:''}
let outputs=[],page='Live',timer,loaded=false,scanned=false
const active=()=>outputs.find(d=>d.id===db.pin)||outputs.find(d=>d.owner&&adapter(d))||outputs.find(d=>d.active)
const iem=p=>db.iems.find(i=>i.id===p.iem)?.name
const selected=()=>db.profiles.find(p=>p.id===db.current)
const matches=(p,d)=>p&&d&&p.device===d.id
const name=d=>d.port==='jack'?'Apple Internal DAC':d.name||d.maker||'Unnamed output'
const format=d=>[d.transport,d.rate?d.rate/1000+' kHz':'',d.bits?d.bits+'-bit':'',d.channels?d.channels+' ch':''].filter(Boolean).join('  ·  ')
function send(s){
 if(window.webkit?.messageHandlers?.gekka) window.webkit.messageHandlers.gekka.postMessage(s)
 else if(window.chrome?.webview) window.chrome.webview.postMessage(s)
 else if(s.startsWith('control:'))queueMicrotask(()=>controlReply({token:JSON.parse(s.slice(8)).token,status:0}))
 else if(s==='load') restore(localStorage.gekka)
 else if(s==='scan') receive(outputs)
 else if(s.startsWith('{'))localStorage.gekka=s
}
function save(){send(JSON.stringify(db));render()}
function notify(text){$('output').textContent=text;clearTimeout(timer);timer=setTimeout(()=>$('output').textContent='',2800)}
function restore(s){
 if(s){
   const data=JSON.parse(s)
   // Retire the old bundled example only when untouched. Preserve custom edits.
   const sample=data.profiles.find(p=>p.id==='daily'&&p.name==='Daily'&&p.iem==='aful'&&!p.device&&!p.notes&&p.plug==='Unspecified'&&p.dac==='Tanchjim Luna')
   if(sample && data.iems.some(i=>i.id==='aful'&&i.name==='AFUL Performer 5+2')){
     data.profiles=data.profiles.filter(p=>p!==sample)
     if(!data.profiles.some(p=>p.iem==='aful')) data.iems=data.iems.filter(i=>i.id!=='aful')
   }
   delete data.theme
   delete data.deckVersion
   Object.assign(db,data)
 }
 loaded=true
 if(db.shortcuts)send("keys:on")
 if(db.eco)send("eco:on")
 render()
 send('scan')
}
function follow(){
 const d=active()
 if(!db.auto)return
 const available=db.profiles.filter(p=>matches(p,d))
 const preferred=available.find(p=>p.id===db.preferred[d?.id])
 db.current=(preferred||available.find(p=>p.id===db.current)||available[0])?.id||''
}
function receive(list){
 if(!loaded)return
 const old=active()?.id,hadJack=outputs.some(d=>d.port==="jack")
 outputs=list.slice().sort((a,b)=>Number(b.active)-Number(a.active))
 bindSetups()
 const jack=outputs.some(d=>d.port==='jack')
 if(scanned&&jack!==hadJack)notify(jack?'Headphones connected':'Headphones disconnected')
 if(dialog.open&&$('#routeDetails')){
   const device=outputs.find(o=>o.id===form.dataset.route)
   if(!device)dialog.close()
   else routeDetails(device,true)
 }
 if(old!==active()?.id&&dialog.open&&$('#recallInfo'))dialog.close()
 if(old!==active()?.id&&dialog.open&&($('#compareStatus')||$('#limit')||form.querySelector('button[type=submit]')))dialog.close()
 if(!scanned||old!==active()?.id)follow()
 syncDevice(!scanned||old!==active()?.id)
 scanned=true
 if(page==='Equalizer'&&old===active()?.id&&$('#response')){
   checkEQRoute(active());eqLabel();eqGraph()
 }else if(!dragging||old!==active()?.id)render()
}
function choose(p){
 db.current=p.id
 if(p.device)db.preferred[p.device]=p.id
}
const button=(text,key,cls='',id='')=>`<button type="button" data-key="${key}" data-id="${esc(id)}" class="${cls}">${text}</button>`
const row=(key,name,detail,controls='')=>`<div class="row"><div class="icon">${icon(key)}</div><div class="info"><h3>${esc(name)}</h3><p>${esc(detail)}</p></div>${controls}</div>`
const pages=['Live','Outputs','Library','Monitor','Equalizer']
const control=(key,title)=>`<button data-key="${key}" aria-label="${title}" title="${title}">${icon(key)}<span>${key==="scan"?"Rescan":key==="mini"?"Mini":"Settings"}</span></button>`
$('.tools').innerHTML=control('mini','Floating player')+control('scan','Rescan outputs')+control('settings','Settings')
const heading=(title,action='')=>`<div class="heading"><h2>${title}</h2>${action}</div>`
const profileInfo=p=>[p.dac,iem(p),p.plug==='Unspecified'?'':p.plug].filter(Boolean).join('  ·  ')
const jp=text=>'<span class="signalOnly jp" lang="ja" aria-hidden="true">'+text+'</span>'
function live(d){
 const p=selected(),linked=db.profiles.filter(v=>matches(v,d))
 const status=[hardware?'DAC connected':failure||(adapter(d)&&pending?'Reading DAC…':d?.port==='jack'?'Headphones':d?'System output':'No outputs detected'),d?.transport,d?.owner?'Exclusive':d?.playing?(d.players?.[0]?.slice(0,18)||'Playing'):d?'Idle':null,d?.id===db.pin?'Pinned':null,hardware?'FW '+hardware[0]:null].filter(Boolean)
 const rate=hardware?signalText(hardware[5]):d?.rate?d.rate/1000+' kHz':'—'
 return `<div class="intro">
 <div class="identity"><div class="status">${status.map(s=>'<span>'+esc(s)+'</span>').join('')}</div>
 <h1>${d?button(esc(name(d))+icon('down'),'Outputs','device'):button(outputs.length?'View outputs':'Rescan outputs',outputs.length?'Outputs':'scan')}</h1></div>
 <div class="metrics" ${d?`data-key="routeDetails" data-id="${esc(d.id)}" title="Signal path and sample rates"`:''}><div class="scope signalOnly" aria-hidden="true"><i>+　<span lang="ja">信号経路</span></i> Signal path</div><div><small>${hardware?'DAC input':'System rate'}</small><strong id="signal">${esc(rate)}</strong></div>
 <div><small>OS format</small><strong>${d?.bits?d.bits+' bit / '+(d.channels===2?'Stereo':(d.channels||'—')+' ch'):'—'}</strong></div></div></div>
 <div class="console">${volumePanel(d)}${hardwareControls(d)}</div>
 <div id="spectrum"></div>
 <section class="setup">
 <div class="icon">${icon('headphones')}</div><div class="info"><small>Listening setup${jp("リスニング設定")}</small>
 ${p?`<h3>${esc([iem(p),p.name,p.plug==='Unspecified'?'':p.plug,matches(p,d)?'':'Unlinked'].filter(Boolean).join('  /  '))}</h3>`:'<p>Save earphones, a volume limit and listening preferences.</p>'}</div>
 ${linked.length&&(!matches(p,d)||linked.length>1)?'<select id="quick" aria-label="Switch setup">'+(matches(p,d)?'':'<option value="">Choose setup</option>')+linked.map(v=>`<option value="${esc(v.id)}" ${p===v?'selected':''}>${esc(v.name)}</option>`).join('')+'</select>':''}
 ${memoryStrip(p,d)}
 ${p?button('Edit','profile','bare',p.id):''}
 ${d?button(icon('plus')+(p?' New setup':' Save setup'),'profile','outline',d.id):button('Library','Library')}</section>`
}
function render(){
 const d=active()
 document.body.classList.toggle('grain',db.grain)
 const focusKey=document.activeElement?.closest('main')?(document.activeElement.matches('.dial')?'.dial':document.activeElement.matches('.step')?'[data-key='+document.activeElement.dataset.key+']':null):null
 document.body.classList.toggle('still',!db.motion)
 document.body.classList.toggle('offline',!d)
 $('nav').innerHTML=pages.map(k=>button(icon(k)+'<span>'+k+'</span>',k,page===k?'selected':'')).join('')
 const main=$('main')
 main.className=page==='Live'?'home':'list'
 checkEQRoute(d)
 if(page==='Equalizer'){main.innerHTML=eqPanel();drawEditor()}else if(page==='Live'){
   main.innerHTML=live(d)
   assembleDeck(d);compactDeck()
   paint()
   if(focusKey)$(focusKey)?.focus({preventScroll:true})
 }else if(page==='Monitor'){
   main.innerHTML=monitorPanel(d)
 }else if(page==='Outputs'){
   main.innerHTML=heading('Audio outputs',db.pin?button('Return to automatic','pin'):'<small>Automatic</small>')+
   '<section class="glass">'+(outputs.map(o=>row('Outputs',name(o),[o.maker,format(o)].filter(Boolean).join(' · '),
   (o.owner?'<small>Exclusive</small>':o.active?'<small>Default</small>':'')+button('Details','routeDetails','',o.id)+button(o.id===db.pin?'Unpin':'Pin','pin','',o.id===db.pin?'':o.id)+button('Save setup','profile','',o.id))).join('')||
   row('scan','No outputs detected','Connect an audio device to get started.',button('Rescan','scan')))+'</section>'+
   '<p class="note">Pin a device to control it without changing playback. Auto follows a supported exclusive DAC on macOS, then the default output.</p>'
 }else{
   const searching=document.activeElement===$('#findSetup')
   main.innerHTML=libraryPanel(d)
   filterLibrary()
   if(searching)$('#findSetup').focus({preventScroll:true})
 }
 mountScope(['Live','Monitor'].includes(page)?d:null)
 eqLabel()
 refreshMonitor()
 animateSignal()
}
const dialog=$('dialog'),form=$('form')
dialog.addEventListener('cancel',e=>{if(batch||trial)e.preventDefault()
 if(trial&&!pending&&!trial.waiting)switchBlind(trial.original,'finish')})
function options(id,label,choices,value){
 return `<label>${label}<select id="${id}">${choices.map(([k,v])=>`<option value="${k}" ${k===value?'selected':''}>${v}</option>`).join('')}</select></label>`
}
function settings(){
 form.onsubmit=null
 const system=!hardware
 form.innerHTML=heading('Settings')+
 options('refresh','Hardware refresh',[[160,'Fast · 160 ms'],[320,'Balanced · 320 ms'],[1000,'Relaxed · 1 second']],db.refresh)+
 (active()?`<label>Output limit · ${system?'System':'DAC'} <strong id="cap">${outputLimit(system)}</strong><input type="range" min="0" max="${system?100:60}" id="limit" value="${outputLimit(system)}"></label><p>Gekka uses the lower of the output and setup limits. The DAC buttons and other apps can still go higher.</p>`:'')+
 row('scan','Auto-select setups','Recall the last setup for each device.',button(db.auto?'On':'Off','auto',db.auto?'primary':''))+
 (trackpad?row('Live','Trackpad haptics','On supported Mac trackpads.',button(db.haptics?'On':'Off','haptics',db.haptics?'primary':'')):'')+
 row('Live','Automatic analyzer','Analyze playback locally in Live and Monitor.',button(db.analyze?'On':'Off','analyze',db.analyze?'primary':''))+
 row('bits','Film grain','Add a fine texture to the panel.',button(db.grain?'On':'Off','grain',db.grain?'primary':''))+
 row('Live','Efficiency mode','Reduce animation and analyzer updates.',button(db.eco?'On':'Off','eco',db.eco?'primary':''))+
 row('bits','Global shortcuts','Ctrl + Alt / Option + G for Mini, E for EQ, A or B to apply a bank while EQ is on.',button(db.shortcuts?'On':'Off','shortcuts',db.shortcuts?'primary':''))+
 row('Library','Library backup','Includes private notes and settings.',button('Export','backup')+button('Restore','restoreBackup'))+
 (rollback?button('Undo restore','rollback'):'')+
 row('Live','Motion','Animate globes and transitions.',button(db.motion?'On':'Off','motion',db.motion?'primary':''))+
 '<div class="actions"><small>1–5 Views &nbsp; / &nbsp; , Settings</small>'+button('Done','cancel')+'</div>'
 const id=active()?.id
 $('#refresh').onchange=e=>{db.refresh=Number(e.target.value);save()}
 if($('#limit')){
   if(limit(system)<outputLimit(system))$('#limit').parentNode.insertAdjacentHTML('afterend','<p class="lowerCap">Active setup limit · '+limit(system)+' — change it in Edit setup.</p>')
   $('#limit').oninput=e=>$('#cap').textContent=e.target.value
   $('#limit').onchange=e=>{db.limits[JSON.stringify([id,system])]=+e.target.value;save();settings()}
 }
 if(!dialog.open)dialog.showModal()
}
function updateComparison(){
 if(trial)return blindReply()
 if(!$('#compareStatus'))return
 $('#compareStatus').textContent=hardware?'On DAC · '+filters[hardware[1]]:failure
 for(const side of ['A','B']){
   const selected=hardware?.[1]===+$('#filter'+side).value
   form.querySelector('[data-id="'+side+'"]').setAttribute('aria-pressed',String(selected))
 }
}
function compare(){
 form.onsubmit=null
 const d=active(),original=hardware[1]
 const choices=filters.map((v,i)=>[i,v])
 form.innerHTML=heading('Compare filters')+'<p>Switch between two filters as you listen. Done keeps the active filter.</p><div class="choices">'+
 ['A','B'].map((side,i)=>'<div>'+options('filter'+side,'Filter '+side,choices,db.pair?.[i]??(original+i)%5)+button('Listen '+side,'audition','',side)+'</div>').join('')+
 '</div><p id="compareStatus"></p><div class="actions">'+button('Blind test','blind')+button('Restore '+filters[original],'restoreFilter')+button('Done','cancel')+'</div>'
 updateComparison()
 form.onchange=()=>{db.pair=[+$('#filterA').value,+$('#filterB').value];updateComparison();save()}
 form.onclick=e=>{
   const el=e.target.closest('button')
   if(!el||pending||d.id!==active()?.id||!hardware)return
   const k=el.dataset.key
   if(k==='blind')return startBlind(original)
   if(k==='audition'||k==='restoreFilter'){
     const value=k==='audition'?+$('#filter'+el.dataset.id).value:original
     if(value!==hardware[1]){request(1,value);$('#compareStatus').textContent='Switching…'}
   }
 }
 dialog.addEventListener('close',()=>{trial=null;dialog.classList.remove('blind');form.onclick=null;form.onchange=null},{once:true})
 dialog.showModal()
}
function editor(key,id){
 const profile=key==='profile',items=profile?db.profiles:db.iems
 const item=items.find(v=>v.id===id)
 const openedFor=active()?.id
 const device=item?item.device:outputs.find(o=>o.id===id)?.id||active()?.id||''
 const field=(title,key,value,required=true)=>`<label>${title}<input name="${key}" maxlength="${required?100:180}" value="${esc(value||'')}" ${required?'required':''}></label>`
 const select=(title,key,values,value)=>`<label>${title}<select name="${key}">${values.map(([k,t])=>`<option value="${esc(k)}" ${value===k?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`
 const canDelete=item && (profile||!db.profiles.some(v=>v.iem===id))
 const endpoints=outputs.map(o=>[o.id,name(o)])
 for(const a of adapters)if(!outputs.some(o=>adapter(o)===a))endpoints.push(['model:'+a.model,a.label+' (next connection)'])
 if(item?.device&&!endpoints.some(([id])=>id===item.device))endpoints.unshift([item.device,item.dac+' (offline)'])
 const source=()=>outputs.find(o=>o.id===form.elements.device.value)
 form.innerHTML=heading((item?'Edit ':'New ')+(profile?'setup':'earphones'))+
 field(profile?'Setup name':'Earphone name','name',item?.name??(profile?endpoints.find(([k])=>k===device)?.[1]:''))+
 (profile?select('Output','device',[...endpoints,['','Unlinked']],device)+
 field('Source name','dac',item?.dac,false)+
 select('Earphones','iem',[['','None'],...db.iems.map(i=>[i.id,i.name]),['new','+ Add earphones…']],item?.iem)+
 field('Earphone name','newIem','',false)+
 select('Connection','plug',['Unspecified','3.5 mm','4.4 mm','2.5 mm','Other'].map(k=>[k,k]),item?.plug)+
 field('Notes','notes',item?.notes,false)+
 (active()?'<label id="setupCap">Setup limit · '+(hardware?'DAC steps':'system %')+'<input type="number" id="ceiling" placeholder="Use output limit" min="0" max="'+(hardware?60:100)+'" value="'+(item?.caps?.[hardware?'dac':'system']??'')+'"></label>':'')+
 (active()?'<label class="verify" id="eqLink"><input type="checkbox" id="linkCurve"> '+(item?.equalization?'Replace setup EQ with ':'Save EQ draft · ')+esc(curve().name)+'</label>':'')+
 (hardware?'<label class="verify" id="storeRow"><input type="checkbox" id="storeSettings"> '+(item?.memory?'Replace DAC memory':'Store current DAC settings')+' (excludes volume)</label>':''):'')+
 '<div class="actions">'+(canDelete?button('Delete','delete','bare'):'')+button('Cancel','cancel')+'<button class="primary">Save</button></div>'
 const f=form.elements
 if(profile){
   const sync=()=>{
     if($('#setupCap')){
       $('#setupCap').hidden=f.device.value!==openedFor
       $('#ceiling').disabled=$('#setupCap').hidden
     }
     if($('#eqLink'))$('#eqLink').hidden=f.device.value!==openedFor&&!f.device.value.startsWith('model:')
     if($('#storeRow'))$('#storeRow').hidden=f.device.value!==openedFor
     f.dac.parentNode.hidden=!!f.device.value
     f.newIem.parentNode.hidden=f.iem.value!=='new'
     f.newIem.required=f.iem.value==='new'
   }
   f.iem.onchange=f.device.onchange=sync
   sync()
 }
 form.onsubmit=e=>{
   e.preventDefault()
   const data=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
   if(!data.name||data.iem==='new'&&!data.newIem)return
   if(profile){
     if(source())data.dac=name(source())
     else if(data.device)data.dac=endpoints.find(([k])=>k===data.device)?.[1]||data.dac
     if(data.iem==='new'){
       data.iem=crypto.randomUUID()
       db.iems.push({id:data.iem,name:data.newIem})
     }
     delete data.newIem
   }
   const entry=item||{id:crypto.randomUUID()}
   if(profile&&entry.device!==data.device){delete entry.memory;delete entry.caps;delete entry.equalization;delete entry.autoCurve}
   if(profile&&data.device?.startsWith('model:')&&$('#linkCurve')?.checked)entry.equalization=cloneEQ(curve())
   if(profile&&openedFor===data.device&&data.device===active()?.id&&$('#ceiling')&&!$('#ceiling').disabled){
     if($('#linkCurve')?.checked)entry.equalization=cloneEQ(curve())
     entry.caps??={}
     const kind=$('#storeRow')?'dac':'system'
     if($('#ceiling').value==='')delete entry.caps[kind]
     else entry.caps[kind]=Number($('#ceiling').value)
   }
   if(profile&&hardware&&openedFor===data.device&&data.device===active()?.id&&$('#storeSettings')?.checked)entry.memory=snapshot()
   Object.assign(entry,data)
   if(!item)items.push(entry)
   if(profile){
     if(!db.auto||matches(entry,active()))choose(entry)
     else follow()
   }
   dialog.close();libraryQuery='';save();notify('Saved')
 }
 if(canDelete)form.querySelector('[data-key=delete]').onclick=e=>{
   if(e.target.textContent==='Delete'){e.target.textContent='Confirm delete';return}
   items.splice(items.indexOf(item),1)
   if(profile&&db.current===id){db.current='';follow()}
   dialog.close();save()
 }
 dialog.showModal()
 form.querySelector('input').select()
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-key]')
 if(!el)return
 const {key,id}=el.dataset
 if(pages.includes(key)){libraryQuery='';page=key;render();$('main').classList.add('enter');window.scrollTo(0,0)}
 if(key==='scan'){send('scan');notify('Checking outputs…')}
 if(key==='cancel'&&!batch)dialog.close()
 if(key==='use'){
   const p=db.profiles.find(p=>p.id===id)
   if(p.device&&!matches(p,active())){
     if(!outputs.some(d=>d.id===p.device))return notify('Connect this output or edit the setup.')
     db.pin=p.device;syncDevice(true)
   }
   choose(p);page='Live';save()
 }
 if(key==='settings'){settings();if(el.classList.contains('cap'))$('#limit')?.focus()}
 if(key==='compare')compare()
 if(key==='pin'){const old=active()?.id;db.pin=id;page='Live';follow();syncDevice(old!==active()?.id);save()}
 if(key==='analyze'||key==='auto'||key==='motion'||key==='grain'||key==='haptics'){db[key]=!db[key];if(key==='haptics')pulse('select');if(key==='auto')follow();save();settings()}
 if(key==='profile'||key==='iem')editor(key,id)
})
document.addEventListener('change',e=>{if(e.target.id==='quick'&&e.target.value){choose(db.profiles.find(p=>p.id===e.target.value));save()}})
document.addEventListener('keydown',e=>{
 if(!dialog.open&&page==='Library'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();$('#findSetup').select();return}
 if(dialog.open||e.ctrlKey||e.altKey||e.metaKey||e.repeat||e.target.matches('input,select,textarea'))return
 if(['1','2','3','4','5'].includes(e.key))$('nav').children[Number(e.key)-1].click()
 if(e.key===',')settings()
})
send('load')
