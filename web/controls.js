// Device adapters match complete names, then rely on native USB identity and readback.
const adapters=[
 {model:1,label:'TANCHJIM-LUNA'},
 {model:2,label:'TANCHJIM-LUNA AT'},
 {model:3,label:'TANCHJIM-SPACE'}
]
function adapter(d){
 if(d?.transport!=='USB')return
 return adapters.find(a=>d.name.toUpperCase()===a.label||d.name.toUpperCase().endsWith('('+a.label+')'))
}
let hardware=null,pending=null,failure='',serial=0,dragging=false,probe=null,misses=0,nextPoll=0
function request(key=0,value=0,system=false){
 const d=active(),model=system?0:adapter(d)?.model
 if(!d||model===undefined||pending)return
 if(key&&model&&!hardware)return
 probe=null
 pending={token:++serial,id:d.id,key,value,model}
 document.body.classList.add('busy')
 send('control:'+JSON.stringify(pending))
}
// A lightweight read never blocks a user gesture. The native host serializes USB requests.
setInterval(()=>{
 const d=active(),a=adapter(d)
 if(!a||!loaded||pending||probe||dragging||document.hidden||!['Live','Monitor'].includes(page)||Date.now()<nextPoll)return
 if(!hardware){nextPoll=Date.now()+4500;request();return}
 probe={token:++serial,id:d.id,key:8,value:0,model:a.model}
 nextPoll=Date.now()+(db.eco?Math.max(db.refresh,480):db.refresh)
 send('control:'+JSON.stringify(probe))
},80)
function controlReply({token,state,status}){
 if(probe?.token===token){
   probe=null
   if(!hardware||pending||dragging)return
   if(status!==1){
     if(++misses>=3){
       hardware=null;failure='USB disconnected';nextPoll=Date.now()+3000
       if(dialog.open&&($('#compareStatus')||$('#recallInfo')||$('#limit'))){
         dialog.close()
         notify('USB disconnected. Check settings after reconnecting.')
       }
       render()
     }
     return
   }
   misses=0
   if(hardware[3]!==state[3]){
     hardware[3]=state[3]
     showLevel(state[3])
   }
   if(!dragging&&state[4]>=-12&&state[4]<=12&&state[4]!==hardware[4]){
     hardware[4]=state[4]
     if($('#bal')){$('#bal').textContent=balanceText(state[4]);$('.balance input').value=state[4]}
   }
   if(hardware[5]!==state[5]){
     hardware[5]=state[5]
     if(dialog.open&&$('#routeDetails')&&form.dataset.route===active()?.id)routeDetails(active(),true)
     refreshMonitor()
     if($('#signal'))$('#signal').textContent=signalText(state[5])
   }
   return
 }
 if(!pending||token!==pending.token)return
 const {id,key,model}=pending
 pending=null
 document.body.classList.remove('busy')
 if(id!==active()?.id)return
 if(model)hardware=status===1?state:null
 misses=0
 nextPoll=Date.now()+(hardware?db.refresh:4500)
 failure=status===1?'':({
  '0':'USB control unavailable', '-2':'No reply from DAC',
  '-5':'Change unconfirmed. Rescan.', '-6':'Multiple matching DACs',
  '-7':'USB access unavailable', '-8':'Output changed'
 })[status]||'Control unavailable'
 const recalling=!!batch
 verifyWrite()
 updateComparison()
 if(key&&failure&&!recalling)notify(failure)
 else if(key&&!trial&&!failure)pulse(key===3?'tick':'select')
 render()
}
function syncDevice(changed){
 if(!changed)return
 abortWrites('Output changed. Recall stopped.')
 hardware=pending=probe=null;failure='';dragging=false
 document.body.classList.remove('busy')
 if(adapter(active()))request()
}
function signalText(code){
 if(code===0)return 'Idle'
 if(code>=16&&code<=25)return 'PCM '+[44.1,48,88.2,96,176.4,192,352.8,384,705.6,768][code-16]+' kHz'
 if((code>=32&&code<=35)||(code>=64&&code<=67))return (code<64?'DoP ':'DSD ')+(64<<(code%16))
 return 'Unavailable'
}
function applyControl(key,value,system=false){
 if(pending||!active())return
 const current=system?active().volume:hardware?.[key]
 if(key===3&&value>current&&value>limit(system)){showLevel(current);notify('Above your Gekka volume limit');return}
 if(current===value)return
 if(current===undefined||current===-100)return
 const louder=key===2&&value===1||key===3&&value>current+(system?8:2)
 if(!louder){request(key,value,system);return}
 const id=active().id
 render()
 form.innerHTML=heading(key===2?'Enable high gain?':'Increase volume?')+
 '<p>This can make your headphones much louder. Lower playback volume or remove your earphones first.</p><div class="actions">'+
 button('Cancel','cancel')+'<button class="primary">Apply</button></div>'
 form.onsubmit=e=>{
   e.preventDefault();dialog.close()
   if(active()?.id===id)request(key,value,system)
 }
 dialog.showModal()
}
const filters=['Fast LL','Fast PC','Slow LL','Slow PC','Non-OS']
const filterHelp=['Fast roll-off · Low latency','Fast roll-off · Phase compensated','Slow roll-off · Low latency','Slow roll-off · Phase compensated','Non-oversampling']
function segments(key,values){
 return '<div class="segments" role="group" aria-label="'+({1:'Digital filter',2:'Gain',6:'Amplifier',7:'Dynamic range'})[key]+'">'+values.map((v,i)=>`<button data-param="${key}" data-value="${i}" aria-pressed="${hardware[key]===i}">${v}</button>`).join('')+'</div>'
}
function hardwareControls(d){
 if(!hardware)return `<section class="paramList"><h2>Output${jp("出力情報")}</h2>${[['Device',d?.maker],['Connection',d?.transport],['System format',format(d||{})],['Access',d?.owner||'System']].map(([k,v])=>`<div class="line">${k}<strong>${esc(v||'—')}</strong></div>`).join('')}<p>${esc(failure||'Hardware controls appear for supported USB DACs.')}</p></section>`
 const b=hardware[4]
 return `<section class="paramList params">
 <div class="pair">
 <div class="tile"><h2>Gain${jp("ゲイン")}</h2>${segments(2,['Low','High'])}</div>
 ${hardware[6]>=0?'<div class="tile"><h2>Amplifier'+jp("アンプ")+'</h2>'+segments(6,['Class AB','Class H'])+'</div>':''}
 </div>
 <div class="filter"><div class="sectionTitle"><h2>Digital filter${jp("デジタルフィルター")}</h2>${button('<b aria-hidden="true">A/B</b> Compare filters','compare','bare')}</div>
 <p>${filterHelp[hardware[1]]}</p>${segments(1,filters)}</div>
 <div class="lower">
 ${hardware[7]>=0?'<div class="line"><span>Dynamic range</span>'+segments(7,['Off','On'])+'</div>':''}
 ${b>=-12?`<div class="line"><span>Balance</span><div class="balance"><button id="bal" class="bare" title="Reset balance" data-param="4" data-value="0">${balanceText(b)}</button>L<input type="range" min="-12" max="12" value="${b}" data-param="4" aria-label="Balance">R</div></div>`:''}
 </div></section>`
}
function balanceText(v){return v===0?'Center':(v>0?'R ':'L ')+Math.abs(v)+' dB'}
function outputLimit(system){return db.limits[JSON.stringify([active()?.id,system])]??(system?100:60)}
function limit(system){
 const p=selected(),cap=matches(p,active())?p.caps?.[system?'system':'dac']:null
 return Math.min(outputLimit(system),cap??Infinity)
}
function volumePanel(d){
 const system=!hardware,level=system?d?.volume:hardware[3],max=system?100:60
 const enabled=level>=0&&!(system&&adapter(d)&&pending)
 const title=system?'System volume':'DAC volume'
 return `<section class="volume">
 <div class="volhead"><h2>${title}</h2>${enabled?button('Limit '+limit(system)+icon('next'),'settings','cap') : ''}</div>
 <div class="dial" aria-label="${title}" role="slider" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${enabled?level:0}" aria-disabled="${!enabled}" tabindex="0" data-system="${system}" title="Drag vertically or use the arrow keys">
 <div class="readout signalOnly" aria-hidden="true"><b lang="ja" data-echo="音量">音量</b><span></span>${globe().repeat(3)}</div>
 <div class="face"><strong id="number">${enabled?level:'—'}</strong><span>${enabled?(system?'percent':'of 60'):'Unavailable'}</span></div>
 <div class="blocks signalOnly" aria-hidden="true">${'<i></i>'.repeat(30)}</div>
 <svg aria-hidden="true" viewBox="0 0 300 300">
 <circle class="rail" cx="150" cy="150" r="139" pathLength="360" stroke-dasharray="286 360" transform="rotate(127 150 150)"/>
 <circle id="arc" cx="150" cy="150" r="139" pathLength="360" transform="rotate(127 150 150)"/>
 <g id="pointer"><circle cx="150" cy="11" r="5"/></g></svg>
 </div>
 <div class="stepper">${button('−','minus','step')}<span>${enabled?'Drag to adjust':'Fixed volume'}</span>${button('+','increase','step')}</div>
 </section>`
}
function showLevel(n){
 const dial=$('.dial')
 if(!dial)return
 const max=+dial.getAttribute('aria-valuemax')
 dial.setAttribute('aria-valuenow',n)
 if(dial.getAttribute('aria-disabled')==='false')$('#number').textContent=n
 updateDial(n,max)
 {
   document.querySelectorAll('.blocks i').forEach((block,i)=>block.classList.toggle('lit',i<Math.round(n/max*30)))
 }
 $('#arc').setAttribute('stroke-dasharray',286*n/max+' 360')
 $('#pointer').setAttribute('transform','rotate('+(-143+286*n/max)+' 150 150)')
}
function paint(){if($('.dial'))showLevel(+$('.dial').getAttribute('aria-valuenow'))}
let gesture=null
function step(delta){
 const dial=$('.dial')
 if(!dial||dial.getAttribute('aria-disabled')==='true'||pending)return
 const system=dial.dataset.system==='true'
 applyControl(3,Math.min(system?100:60,Math.max(0,+dial.getAttribute('aria-valuenow')+delta)),system)
}
document.addEventListener('pointerdown',e=>{
 if(e.target.matches('input[type=range]'))dragging=true
 const dial=e.target.closest('.dial')
 if(e.button!==0||!dial||pending||dial.getAttribute('aria-disabled')==='true')return
 dial.setPointerCapture(e.pointerId)
 dragging=true
 gesture={dial,y:e.clientY,start:+dial.getAttribute('aria-valuenow'),max:+dial.getAttribute('aria-valuemax')}
})
document.addEventListener('pointermove',e=>{
 if(gesture&&dragging){
   const n=Math.min(gesture.max,Math.max(0,gesture.start+Math.round((gesture.y-e.clientY)/4)))
   if(n!==+gesture.dial.getAttribute('aria-valuenow')){showLevel(n);pulse()}
 }
})
for(const evt of ['pointerup','pointercancel'])document.addEventListener(evt,e=>{
 const g=gesture
 gesture=null
 dragging=false
 if(!g||!g.dial.isConnected)return
 if(evt==='pointercancel'){showLevel(g.start);return}
 applyControl(3,+g.dial.getAttribute('aria-valuenow'),g.dial.dataset.system==='true')
})
document.addEventListener('keydown',e=>{
 if(!e.target.matches('.dial')||!e.key.startsWith('Arrow'))return
 e.preventDefault();step(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)
})
document.addEventListener('input',e=>{
 if(e.target.dataset.param==='4'){$('#bal').textContent=balanceText(+e.target.value);if(+e.target.value===0)pulse('select')}
})
document.addEventListener('change',e=>{
 const el=e.target
 if(!el.dataset.param)return
 if(pending){render();return}
 applyControl(+el.dataset.param,+el.value)
})
document.addEventListener('click',e=>{
 const el=e.target.closest('button')
 if(!el)return
 const {key,param,value}=el.dataset
 if(param)applyControl(+param,+value)
 if(key==='minus'||key==='increase')step(key==='minus'?-1:1)
 if(key==='scan'&&adapter(active()))request()
})
