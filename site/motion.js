const get = s => document.querySelector(s)
const phone = get('.phone'), stage = get('.stage'), dial = get('.dial')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const pause = get('#motion')
const menu = get('.menu')
function showMenu(open) {
  menu.setAttribute('aria-expanded',String(open))
  get('nav').classList.toggle('open',open)
}
menu.onclick = () => showMenu(!get('nav').classList.contains('open'))
get('nav').onclick = () => showMenu(false)
document.addEventListener('keydown', e => { if (e.key === 'Escape') showMenu(false) })

// Stacked rounded cross-sections form the graphite case in CSS 3D space.
for (let i=1; i<=14; i++) {
  const edge=document.createElement('div')
  edge.className='slice'
  edge.style.transform='translateZ(-'+i+'px)'
  if(i===1||i===13)edge.style.boxShadow="inset 0 0 0 1px #9aafa6"
  phone.prepend(edge)
}
let x=0,y=0,tx=0,ty=0,frame=0
const clamp = t => Math.max(0, Math.min(1,t))
function update() {
  frame=0
  if (reduce.matches || document.body.classList.contains('paused')) return
  x+=(tx-x)*.1
  y+=(ty-y)*.1
  stage.style.setProperty('--x',x)
  stage.style.setProperty('--y',y)
  stage.style.setProperty('--scroll',clamp(scrollY/innerHeight))
  const box=get('.demo').getBoundingClientRect()
  const reveal=clamp((innerHeight-box.top)/(innerHeight*.65))
  dial.style.setProperty('--pitch',(58-58*reveal)+'deg')
  dial.style.setProperty('--turn',(-42+42*reveal)+'deg')
  dial.style.setProperty('--lift',((1-reveal)*100)+'px')
  if (Math.abs(tx-x)+Math.abs(ty-y)>.002) schedule()
}
function schedule(){if (!frame) frame=requestAnimationFrame(update)}
window.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse') return
  tx=2*e.clientX/innerWidth-1
  ty=2*e.clientY/innerHeight-1
  schedule()
})
document.addEventListener('pointerleave',()=>{tx=ty=0;schedule()})
window.addEventListener('scroll',schedule,{passive:true})
window.addEventListener('resize',schedule)
reduce.addEventListener('change',()=>{
  dial.removeAttribute('style')
  stage.removeAttribute('style')
  schedule()
})
pause.onclick=()=>{
  const paused=document.body.classList.toggle('paused')
  pause.textContent=paused?'Resume motion':'Pause motion'
  if(paused){dial.removeAttribute('style');stage.removeAttribute('style')}
  schedule()
}
schedule()
let reset
for(const key of dial.querySelectorAll('button')) {
  key.onclick=()=>{
    clearTimeout(reset)
    dial.querySelector('.hit')?.classList.remove('hit')
    key.classList.add('hit')
    get('output').textContent=key.dataset.key+' · Preview only'
    reset=setTimeout(()=>{
      key.classList.remove('hit')
      get('output').textContent='Try the pad · Interactive preview'
    },750)
  }
}
if(!reduce.matches && 'IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries) if(entry.isIntersecting){
      if(!reduce.matches && !document.body.classList.contains('paused'))
        entry.target.animate([{opacity:0,transform:'translateY(30px)'},{opacity:1,transform:'none'}],{duration:670,easing:'cubic-bezier(.2,.7,.25,1)'})
      observer.unobserve(entry.target)
    }
  },{threshold:.12})
  document.querySelectorAll('.details,.split>div,.split>ol').forEach(el=>observer.observe(el))
}