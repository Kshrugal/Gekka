// Machined dial scale, printed independently of the moving index.
function scalePlate(max){
 let marks=''
 for(let i=0;i<=50;i++){
   const angle=i*5.72-143
   marks+='<path transform="rotate('+angle+')" d="M0 -105v'+(i%5?4:9)+'"/>'
   if(i%10===0){
     const a=angle*Math.PI/180
     marks+='<text x="'+116*Math.sin(a)+'" y="'+(4-116*Math.cos(a))+'">'+i*max/50+'</text>'
   }
 }
 return '<svg class="scalePlate" viewBox="-128 -128 256 256" aria-hidden="true">'+marks+'</svg>'
}
const digits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg']
function digitCell(ch){
 const activeSegments=digits[ch]||'g'
 return '<svg viewBox="0 0 44 78" aria-hidden="true">'+
 ['M6 4H38','M40 6V37','M40 41V72','M6 74H38','M4 41V72','M4 6V37','M6 39H38'].map((path,i)=>
 '<path d="'+path+'" class="'+(activeSegments.includes('abcdefg'[i])?'on':'')+'"/>').join('')+'</svg>'
}
function updateDial(n,max){
 const enabled=$('.dial').getAttribute('aria-disabled')==='false'
 const angle=enabled?286*n/max-143:-143
 $('.indexMark').setAttribute('transform','rotate('+angle+')')
 const value=enabled?String(n).padStart(2,'0'):'--'
 $('.digits').innerHTML=[...value].map(digitCell).join('')
}
function assembleDeck(d){
 const volume=$('.volume'), dial=$('.dial'), title=$('.volhead h2')
 const display=document.createElement('section')
 display.className='display'
 $('.home').prepend(display)
 display.append($('.intro'),$('#spectrum'))
 const readout=document.createElement('div')
 readout.className='level'
 readout.innerHTML='<div class="legend">'+title.textContent+'<span lang="ja">音量</span></div><div class="numeric"><div class="digits"></div></div>'
 readout.querySelector('.numeric').append($('.face'))
 readout.append($('.blocks'))
 display.append(readout)
 const eq=document.createElement('button')
 eq.id='liveEQ';eq.dataset.key='Equalizer';eq.title='Open parametric EQ'
 readout.append(eq)
 $('.readout b').remove()
 $('.identity').prepend($('.readout'))
 const max=+dial.getAttribute('aria-valuemax')
 title.textContent='Volume'
 dial.insertAdjacentHTML('beforeend',scalePlate(max)+'<div class="spindle"><svg viewBox="-100 -100 200 200" aria-hidden="true"><g class="indexMark"><path d="M0 -95V-67"/></g></svg></div>')
 $('.console').append(volume)
 if(!hardware){
   const panel=$('.paramList')
   panel.classList.add('routing')
   panel.innerHTML='<h2>Output selector '+jp('出力切替')+'</h2><div class="ports"></div><p></p>'
   for(const o of outputs){
     const port=document.createElement('button')
     port.dataset.key='pin'
     port.dataset.id=o.id
     port.setAttribute('aria-pressed',o.id===d?.id)
     port.innerHTML=icon(o.transport==='Built-in'?'headphones':'Outputs')+'<span>'+esc(name(o))+'</span>'
     panel.querySelector('.ports').append(port)
   }
   const bank=document.createElement('div')
   bank.className='displayBank'
   bank.innerHTML='<h2>Display '+jp('表示切替')+'</h2><div class="segments"></div>'
   views.forEach((name,i)=>{
     const key=document.createElement('button')
     key.dataset.view=i
     key.textContent=name
     key.onclick=()=>setView(i)
     bank.lastChild.append(key)
   })
   panel.append(bank)
   panel.querySelector('p').textContent=failure||(!d?'Connect an audio device to begin.':'Select an output to monitor. Playback routing stays with your player.')
   bank.insertAdjacentHTML('beforebegin','<div class="routeFoot">'+button('Automatic','pin',db.pin?'':'primary')+button('All outputs','Outputs')+(d?button('Signal path','routeDetails','',d.id):'')+'</div>')
 }
}
