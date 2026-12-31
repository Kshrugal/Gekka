const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:1100,height:780}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 p.setDefaultTimeout(3000)
 await p.goto('file://'+process.cwd()+'/web/index.html')
 const click=name=>p.getByRole('button',{name,exact:true}).first().click()
 const jack={id:'jack',port:'jack',transport:'Built-in',name:'External Headphones',maker:'Apple Inc.',rate:48000,bits:32,channels:2,volume:31,physicalRate:48000,physicalBits:32,rates:[44100,48000,88200,96000],rateWritable:true,active:true}
 const speakers={...jack,port:'speakers',id:'spk',name:'MacBook Pro Speakers'}
 const luna={id:'at',name:'TANCHJIM-LUNA AT',transport:'USB',rate:96000,channels:2,active:true,playing:true}
 const receiveDevice=d=>p.evaluate(d=>receive([d]),d)
 await p.evaluate(()=>{
   window.commands=[]
   window.chrome.webview={postMessage(s){
     commands.push(s)
     if(s.startsWith('eq:'))eqStatus(s==='eq:off'?'off':'active')
   }}
   const c={name:'Gentle',bands:[[0,1000,6,1]],pre:0}
   db.iems=[{name:'Studio IEM',id:'iem'}]
   db.profiles=[{id:'one',device:'jack',name:'Wired',iem:'iem',plug:'3.5 mm',autoCurve:c},{id:'two',device:'model:2',name:'USB',iem:'iem',autoCurve:{...c,pre:-9}}]
 })
 await receiveDevice(jack)
 assert.match(await p.innerText('main'),/Apple Internal DAC/i)
 await click('Signal path')
 await p.selectOption('#routeRate','96000')
 await p.evaluate(()=>document.fonts.ready)
 await p.screenshot({path:'.build/route.png',animations:'disabled'})
 await click('Set rate')
 assert.equal(await p.evaluate(()=>commands.at(-1)),'rate:{"id":"jack","rate":96000}')
 await p.evaluate(()=>rateResult(true))
 assert.equal(await p.evaluate(()=>engine),'off')
 await receiveDevice({...jack,playing:true,players:['Player']})
 assert(await p.evaluate(()=>pendingEQ.pre<=-6&&pendingEQ.pre> -6.2))
 await click('Signal path')
 await p.selectOption('#routeRate','96000')
 assert(await p.isDisabled('[data-key=setRate]'))
 await click('Done')
 await click('Equalizer')
 await click('Load saved')
 await click('Flat check')
 assert.equal(await p.evaluate(()=>JSON.parse(commands.filter(s=>s.startsWith('eq:')).at(-1).slice(3)).bands.length),0)
 await click('Restore EQ')
 await click('Half gains')
 assert.equal(await p.evaluate(()=>curve().bands[0][2]),3)
 await receiveDevice({...speakers,playing:true})
 assert.equal(await p.evaluate(()=>engine),'off')
 assert.equal(await p.evaluate(()=>db.current),'')
 await receiveDevice(luna)
 assert.deepEqual(await p.evaluate(()=>[db.current,selected().device,pendingEQ.pre]),['two','at',-9])
 assert.equal(await p.evaluate(()=>curve().pre),-9)
 await receiveDevice({...luna,owner:'TIDAL'})
 assert.equal(await p.evaluate(()=>engine),'off')
 await receiveDevice(luna)
 assert.equal(await p.evaluate(()=>engine),'active')
 await click('Bypass')
 await receiveDevice(luna)
 assert.equal(await p.evaluate(()=>engine),'off')
 await receiveDevice({...jack,playing:true})
 assert.equal(await p.evaluate(()=>pendingEQ.draft.bands[0][2]),6)
 assert.equal(await p.evaluate(()=>curve().bands[0][2]),3)
 await click('Disable auto')
 await receiveDevice(speakers)
 await receiveDevice({...jack,playing:true})
 assert.equal(await p.evaluate(()=>engine),'off')
 assert.deepEqual(errors,[])
 console.log('Signal path, sample rate guard, playback recall, headroom, flat check, exclusive mode and bypass passed')
 }finally{await b.close()}
})()
