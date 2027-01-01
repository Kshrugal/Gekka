// Only the current OS media session lives here. Nothing is written to the library.
let track=null,progressTimer=0,anchor=0,position=0
const clockLabel=s=>duration(Math.max(0,s)).replace(/^00:/,'')
function nowPlaying(info){
 if(!compact)return
 track=info?.title?info:null
 anchor=performance.now()
 const age=track?.stamp?(Date.now()/1000-track.stamp):0
 position=Number.isFinite(track?.position)?track.position:null
 if(position!=null&&track.playing&&age>0&&age<86400)position+=age*(track.rate||1)
 paintTrack()
}
function progress(){
 const bar=$('#scrub')
 if(!bar||bar.matches(':active'))return
 const total=track?.duration||0
 const t=position==null?null:Math.max(0,position+(track?.playing?(performance.now()-anchor)*(track.rate||1)/1000:0))
 const current=total>0?Math.min(t,total):t
 bar.disabled=!(track?.canSeek&&total>0&&t!=null)
 bar.max=total>0?total:1
 bar.value=current||0
 bar.style.setProperty('--fill',100*bar.value/bar.max+'%')
 $('#played').textContent=t==null?'—:—':clockLabel(current)
 $('#length').textContent=total>0?clockLabel(total):'—:—'
 bar.setAttribute('aria-valuetext',$('#played').textContent+' / '+$('#length').textContent)
}
function paintTrack(){
 const panel=$('#record')
 if(!panel)return
 const img=$('#sleeve')
 const art=track?.art
 if(/^data:image\/(jpeg|png|webp);base64,/.test(art)){
   if(img.getAttribute('src')!==art)img.src=art
   img.hidden=false
 }else{img.removeAttribute('src');img.hidden=true}
 const label=(id,value)=>{const el=$(id);el.textContent=value;el.title=value}
 label('#trackSource',track?.source||'MEDIA')
 label('#trackState',!track?'STANDBY':track.playing?'PLAYING':'PAUSED')
 label('#song',track?.title||'No active track')
 label('#credit',track?[track.artist,track.album].filter(Boolean).join('  ·  '):'Start music in your player')
 const key=$('[data-key=playPause]')
 key.textContent=track?(track.playing?'Ⅱ':'▶'):'▶ / Ⅱ'
 key.setAttribute('aria-label',track?(track.playing?'Pause':'Play'):'Play or pause')
 key.title=key.getAttribute('aria-label')
 progress()
}
function mountPlayer(){
 $('main').insertAdjacentHTML('afterbegin','<section id="record"><div class="sleeve"><img hidden alt="" id="sleeve"></div><div class="trackInfo"><div class="trackLine"><span id="trackSource"></span><span id="trackState"></span></div><strong id="song"></strong><span id="credit"></span><div class="timeLine"><time id="played"></time><input id="scrub" aria-label="Playback position" type="range" min="0" step="0.1"><time id="length"></time></div></div></section>')
 $('#sleeve').onerror=e=>e.target.hidden=true
 $('#scrub').oninput=e=>{e.target.style.setProperty('--fill',100*e.target.value/e.target.max+'%');$('#played').textContent=clockLabel(+e.target.value)}
 $('#scrub').onchange=e=>{
   if(track?.canSeek)send('media:seek:'+Math.round(+e.target.value*1000))
 }
 for(const [action,title] of [['previous','Previous track'],['nextTrack','Next track'],['minus','Volume down'],['increase','Volume up']]){
   const key=$('.transport [data-key='+action+']')
   key.title=title;key.setAttribute('aria-label',title)
 }
 paintTrack()
 if(!progressTimer)progressTimer=setInterval(progress,500)
}
function unmountPlayer(){
 clearInterval(progressTimer);progressTimer=0;track=null;position=null
}
