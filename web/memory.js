// Explicit allow-list. Never store or send a volume target in a recall.
const fields=[
 [1,'Filter',v=>filters[v],0,4],
 [6,'Amplifier',v=>['Class AB','Class H'][v],0,1],
 [7,'Dynamic range',v=>['Off','On'][v],0,1],
 [4,'Balance',balanceText,-12,12],
 [2,'Gain',v=>['Low','High'][v],0,1]
]
const supported=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
function snapshot(){
 const values={}
 for(const [k,,,min,max] of fields)if(supported(hardware[k],min,max))values[k]=hardware[k]
 return {device:active().id,model:adapter(active()).model,values}
}
function memorySummary(m){
 return fields.filter(([k,,,lo,hi])=>supported(m.values[k],lo,hi))
 .map(([k,label,format])=>label+' · '+format(m.values[k])).join(' / ')
}
let undoMemory=null,batch=null
function memoryStrip(p,d){
 if(!hardware||!matches(p,d))return ''
 const changed=p.memory&&fields.some(([k])=>p.memory.values[k]!=null&&hardware[k]!==p.memory.values[k])
 return button(p.memory?(changed?'Review changes':'DAC memory'):'Store DAC','memory',changed?'outline':'',p.id)
}
function reviewMemory(p,target=p.memory,undo=false){
 if(!hardware||pending||!matches(p,active()))return
 const source=snapshot()
 if(target&&(target.device!==source.device||target.model!==source.model))return notify('Memory belongs to a different DAC.')
 const changes=[]
 const rows=fields.map(([k,label,format,min,max])=>{
   const a=source.values[k],b=target?.values[k]
   if(a==null&&b==null)return ''
   const differs=a!==b&&a!=null&&supported(b,min,max)
   if(differs)changes.push([k,b])
   return '<tr class="'+(differs?'diff':'')+'"><th>'+label+'</th><td>'+(a==null?'Unavailable':format(a))+'</td><td>'+(a==null?'Skipped':supported(b,min,max)?format(b):'—')+'</td></tr>'
 }).join('')
 form.onsubmit=null
 form.innerHTML=heading(undo?'Undo recall':'DAC memory')+'<p>'+esc(p.name)+' · '+esc(name(active()))+'</p>'+
 '<table><thead><tr><th>Setting</th><th>Current</th><th>'+(undo?'Previous':'Saved')+'</th></tr></thead><tbody>'+rows+'</tbody></table>'+
 '<p id="recallInfo">'+(changes.length?'Check the differences before applying. Volume is excluded.':target?'No applicable differences.':'Store the current settings with this setup. Volume is excluded.')+'</p>'+
 (changes.some(([k,v])=>k===2&&v===1)?'<label class="verify"><input type="checkbox" id="gainCheck"> High gain can increase loudness. I’ve lowered playback volume or removed my earphones.</label>':'')+
 '<div class="actions">'+(!undo?button(target?'Replace saved':'Store current','storeNow'):'')+
 (!undo&&undoMemory?.device===source.device?button('Undo recall','undoRecall'):'')+
 button('Close','cancel')+(changes.length?button('Apply '+changes.length,'applyMemory','primary'):'')+'</div>'
 const apply=form.querySelector('[data-key=applyMemory]')
 if($('#gainCheck')){
   apply.disabled=true
   $('#gainCheck').onchange=e=>apply.disabled=!e.target.checked
 }
 const store=form.querySelector('[data-key=storeNow]')
 if(store)store.onclick=()=>{
   if(target&&store.textContent==='Replace saved'){store.textContent='Confirm replace';return}
   p.memory=source
   dialog.close();save();notify('DAC settings stored')
 }
 const back=form.querySelector('[data-key=undoRecall]')
 if(back)back.onclick=()=>reviewMemory(p,undoMemory,true)
 if(apply)apply.onclick=()=>{
   if(pending||!hardware||active()?.id!==source.device||apply.disabled)return
   if(JSON.stringify(source)!==JSON.stringify(snapshot()))return reviewMemory(p,target,undo)
   batch={source,changes,index:0,undo}
   form.querySelectorAll('button,input').forEach(el=>el.disabled=true)
   nextWrite()
 }
 if(!dialog.open)dialog.showModal()
}
function nextWrite(){
 const {changes,index}=batch
 $('#recallInfo').textContent='Checking setting '+(index+1)+' of '+changes.length+'…'
 request(...changes[index])
}
function verifyWrite(){
 if(!batch)return
 const {source,changes,index,undo}=batch
 if(!hardware||active()?.id!==source.device||changes.slice(0,index+1).some(([key,value])=>hardware[key]!==value)){
   undoMemory=source
   abortWrites('Readback failed. Earlier changes may remain. Rescan before retrying.')
   return
 }
 if(++batch.index<changes.length){nextWrite();return}
 undoMemory=undo?null:source
 batch=null
 dialog.close()
 notify(undo?'Previous settings restored':'DAC settings verified')
}
function abortWrites(message){
 if(!batch)return
 batch=null
 dialog.close()
 notify(message)
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-key=memory]')
 if(el)reviewMemory(db.profiles.find(p=>p.id===el.dataset.id))
})

// One reference pair per run. Always read the chosen filter back, even on repeats.
let trial=null
function startBlind(original){
 const pair=[+$('#filterA').value,+$('#filterB').value]
 if(pair[0]===pair[1]){$('#compareStatus').textContent='Pick two different filters first.';return}
 trial={pair,original,id:active().id,score:0,round:1}
 dialog.classList.add('blind')
 form.onchange=null
 form.onclick=e=>{
   const key=e.target.closest('button')?.dataset.key
   if(!key||!trial||pending||trial.waiting||trial.id!==active()?.id)return
   if(key==='finishBlind'){switchBlind(trial.original,'finish');return}
   if(key==='nextBlind'){trial.round++;blindRound();return}
   if(key==='listenX'||key==='listenA'||key==='listenB'){
     const side=key.slice(-1)
     switchBlind(pair[side==='X'?trial.answer:Number(side==='B')],side)
   }
   if(key==='guessA'||key==='guessB'){
     if(!trial.heard||trial.guessed)return
     trial.guessed=true
     const correct=Number(key==='guessB')===trial.answer
     if(correct)trial.score++
     $('#compareStatus').textContent=(correct?'Correct':'Incorrect')+' · X was '+(trial.answer?'B':'A')+' · Score '+trial.score+' / '+trial.round
     $('#guess').innerHTML=button('Next round','nextBlind','primary')
   }
 }
 blindRound()
}
function blindRound(){
 trial.answer=crypto.getRandomValues(new Uint8Array(1))[0]%2
 trial.heard=trial.guessed=false
 form.innerHTML=heading('Blind comparison','<small>Round '+trial.round+'</small>')+
 '<p>A · '+filters[trial.pair[0]]+'　 B · '+filters[trial.pair[1]]+'</p><p>Listen to X, then decide which reference it matches. Repeat any sample before guessing.</p>'+
 '<div class="auditions">'+['A','B','X'].map(side=>button('Play '+side,'listen'+side)).join('')+'</div>'+
 '<p id="compareStatus">Use your player for playback. These keys change only the filter.</p>'+
 '<div class="actions"><div id="guess">'+button('X is A','guessA')+button('X is B','guessB')+'</div>'+button('End & restore','finishBlind')+'</div>'
 for(const el of form.querySelectorAll('#guess button'))el.disabled=true
}
function switchBlind(value,label){
 if(!hardware||trial.id!==active()?.id)return
 trial.waiting={value,label,time:performance.now()}
 $('#compareStatus').textContent='Checking DAC…'
 form.querySelectorAll('button').forEach(el=>el.disabled=true)
 request(1,value)
}
function blindReply(){
 const run=trial,change=run?.waiting
 if(!change)return
 if(!hardware||hardware[1]!==change.value){
   dialog.close();notify('Filter unconfirmed. Check the DAC before continuing.');return
 }
 setTimeout(()=>{
   if(trial!==run||run.id!==active()?.id)return
   run.waiting=null
   if(change.label==='finish'){dialog.close();notify('Original filter restored');return}
   if(change.label==='X')run.heard=true
   $('#compareStatus').textContent='Listening to '+change.label
   form.querySelectorAll('button').forEach(el=>el.disabled=!!el.closest('#guess')&&!run.heard)
 },Math.max(0,500-(performance.now()-change.time)))
}

let libraryQuery=''
function profileRow(p,d){
 const connected=outputs.some(o=>o.id===p.device)
 const here=matches(p,d)
 const activeSetup=selected()===p&&(!p.device||here)
 const action=activeSetup?'<small>Selected</small>':p.device&&!connected?'<small>Offline</small>':button(p.device&&!here?'Pin & select':'Select','use','',p.id)
 const details=[profileInfo(p),p.autoCurve?'Auto EQ · '+p.autoCurve.name:p.equalization?'EQ · '+p.equalization.name:null,p.caps?.dac!=null?'DAC limit '+p.caps.dac:null,p.caps?.system!=null?'System limit '+p.caps.system+'%':null,p.notes].filter(Boolean)
 const memory=p.memory?'<div class="savedValues">'+esc(memorySummary(p.memory))+'</div>':''
 return '<div class="row"><div class="icon">'+icon('headphones')+'</div><div class="info"><h3>'+esc(p.name)+'</h3><p>'+esc(details.join(' · '))+'</p>'+memory+'</div>'+
 memoryStrip(p,d)+action+button('Edit','profile','bare',p.id)+'</div>'
}
function libraryPanel(d){
 const earphones=db.iems.map(i=>row('headphones',i.name,db.profiles.filter(v=>v.iem===i.id).map(v=>v.name).join(', ')||'Unpaired',button('Edit','iem','',i.id)))
 return '<div class="library">'+heading('Listening setups','<input type="search" id="findSetup" aria-label="Search library" placeholder="Search gear, setups and notes" value="'+esc(libraryQuery)+'">'+button(icon('plus')+' New setup','profile'))+
 '<section class="glass">'+(db.profiles.map(p=>profileRow(p,d)).join('')||row('settings','No saved setups','Save your gear, volume limit and DAC settings from Live.'))+'</section>'+
 heading('Earphones',button(icon('plus')+' Add IEM','iem'))+
 '<section class="glass">'+(earphones.join('')||row('headphones','No earphones yet','Add a name for each pair of analog earphones.'))+'</section>'+
 '<p id="noResults" hidden>No matches. Try a model name or a word from your notes.</p>'+
 '<p class="note">Pin &amp; select changes which output Gekka controls. Your player keeps its current output. DAC memories require a separate review.</p></div>'
}
function filterLibrary(){
 const terms=libraryQuery.trim().toLowerCase().split(/\s+/)
 let found=false
 for(const row of document.querySelectorAll('.library .row')){
   row.hidden=!terms.every(t=>row.textContent.toLowerCase().includes(t))
   if(!row.hidden)found=true
 }
 $('#noResults').hidden=found
}
document.addEventListener('input',e=>{
 if(e.target.id==='findSetup'){libraryQuery=e.target.value;filterLibrary()}
})
