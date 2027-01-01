// Project the visible hemisphere. The meridians slow near the silhouette as
// they rotate, while the latitude rings stay fixed relative to the poles.
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)')
let globeTimer=0
function globe(){
 return '<svg viewBox="-22 -22 44 44" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle r="20"/><g><path d="M-20 0H20 M-17.32 -10H17.32 M-17.32 10H17.32"/><path class="meridians"/></g></svg>'
}
function animateSignal(){
 clearTimeout(globeTimer)
 if(page!=='Live'||document.hidden)return
 const paths=[...document.querySelectorAll('.meridians')]
 if(!paths.length||compact)return
 const running=db.motion&&!reduceMotion.matches
 const pi=Math.PI
 function frame(){
   const time=running?performance.now()/1000:0
   paths.forEach((path,index)=>{
     const phase=time*[.48,.61,.53][index]+index*.22
     let lines=''
     for(let i=0;i<4;i++){
       const longitude=(phase+i*pi/4)%pi-pi/2
       const x=20*Math.sin(longitude)
       lines+='M0 -20A'+Math.abs(x).toFixed(3)+' 20 0 0 '+(x>0?1:0)+' 0 20'
     }
     path.setAttribute('d',lines)
   })
   if(running)globeTimer=setTimeout(frame,db.eco?100:42)
 }
 frame()
}
reduceMotion.addEventListener('change',animateSignal)
document.addEventListener('visibilitychange',animateSignal)
