import {asset} from './assets.js'
import {createElement,Focus,Orbit,Navigation,CircleQuestionMark,Maximize,Minimize,Plus,Minus,Scan,
  ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight,Pause,Play,ChevronDown,RotateCcw,X,ArrowUpRight,
  Diameter,Sun,Rotate3D,MoveHorizontal,Satellite,ArrowUp} from 'lucide'
import {bodies,byId} from './catalog.js'
import {Ephemeris,AU,MIN,MAX} from './ephemeris.js'
import {Space} from './space.js'

const $=s=>document.querySelector(s)
const icons={Focus,Orbit,Navigation,CircleQuestionMark,Maximize,Minimize,Plus,Minus,Scan,ChevronLeft,ChevronRight,
  ChevronsLeft,ChevronsRight,Pause,Play,ChevronDown,RotateCcw,X,ArrowUpRight,Diameter,Sun,Rotate3D,MoveHorizontal,Satellite,ArrowUp}
function renderIcons(){
  document.querySelectorAll('[data-icon]').forEach(el=>el.replaceWith(createElement(icons[el.dataset.icon])))
}
renderIcons()
const dialog=$('dialog'),card=$('#card')
const num=(value,places=0)=>value.toLocaleString('en-US',{maximumFractionDigits:places,minimumFractionDigits:places})
const clock={ms:Date.now(),rate:1,paused:false,live:true}
let scene
const duration=days=>days>=730?[num(days/365.25636,2),'年']:[num(days,2),'天']
const spin=b=>Math.abs(b.spin)>2?[num(Math.abs(b.spin),2),'天']:[num(Math.abs(b.spin)*24,2),'小时']
function distance(b){
  const item=scene.items[b.id]
  return b.id===301 ? [num(item.pos.distanceTo(scene.items[399].pos)),'km'] : [num(item.pos.length()/AU,3),'AU']
}
const format=([v,u])=>v+'<small>'+u+'</small>'
function renderCard(b){
  const stats=[
    ['Diameter','赤道直径',[num(b.radius*2),'km']],
    b.id===10?['Sun','表面温度',['5,772','K']]:['MoveHorizontal',b.id===301?'距地距离':'距日距离',distance(b)],
    b.id===10?['Orbit','天体质量',[b.mass,'kg']]:['Orbit',b.id===301?'绕地周期':'公转周期',duration(b.days)],
    ['Rotate3D','自转周期',spin(b)]
  ]
  card.innerHTML=`<div class="eyebrow">${b.order}<em></em>${b.kind}</div>
    <h1>${b.name}<small>${b.key}</small></h1><p>${b.intro}</p>
    <div class="stats">${stats.map(([ico,label,value])=>`<div><label><i data-icon="${ico}"></i>${label}</label><strong>${format(value)}</strong></div>`).join('')}</div>
    <button id="details">天体详情<i data-icon="ArrowUpRight"></i></button>
    ${b.id===399?'<button id="leo-toggle" hidden><i data-icon="Satellite"></i><span></span></button>':''}`
  $('#details').onclick=()=>details(b)
  renderIcons()
}
function show(html){
  $('article').innerHTML=html
  dialog.showModal()
  dialog.scrollTop=0
  scene.keys.clear()
  rates(false)
}
function rows(pairs){
  return '<dl>'+pairs.map(([name,value])=>'<div><dt>'+name+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'
}
function motion(b){
  const item=scene.items[b.id],moon=b.id===301
  const data=moon?[
    ['距地心',num(item.pos.distanceTo(scene.items[399].pos))+' km'],
    ['绕地速度',num(item.vel.distanceTo(scene.items[399].vel),3)+' km/s']
  ]:[]
  if(b.days)data.push(['距太阳中心',num(item.pos.length())+' km'],['日心速度',num(item.vel.length(),3)+' km/s'])
  data.push(['赤道自转线速度',num(2*Math.PI*b.radius/(86400*Math.abs(b.spin)),3)+' km/s'])
  return rows(data)
}
function details(b){
  const fixed=[['天体类型',b.kind],['赤道半径',num(b.radius,1)+' km'],['质量',b.mass+' kg'],
    ['恒星自转周期',spin(b).join(' ')+(b.spin<0?' · 逆行':'')]]
  if(b.days)fixed.push([b.id===301?'绕地公转周期':'恒星公转周期',num(b.days,2)+' 天'])
  show(`<h2>${b.name}<small>${b.key.toUpperCase()}</small></h2><p>${b.intro}${b.fact}</p>
    ${rows(fixed)}<h3>当前模拟时刻</h3><section id="motion">${motion(b)}</section>
    <p>${b.id===6?'土星自转采用系统 III 参考周期。':b.id===10?'太阳自转采用卡林顿参考周期。':b.id===8?'海王星采用 IAU 本初子午线模型的参考周期。':''}距离与速度随模拟时间更新。</p>`)
}
$('#help').onclick=()=>show(`<h2>漫游指南</h2>
  <h3>观察与飞行</h3><p>拖动画面环绕观察，滚轮或双指捏合缩放。点击星球查看介绍，点击标签或底部天体切换目标。全景下可放大内行星区域。右侧取景框可恢复初始视角。</p>
  <p>自由漫游时，拖动改变朝向，滚轮或右侧加减键前进后退。W / S 前后，A / D 左右，Q / E 下降上升，按住 Shift 加速。飞行速度随与最近天体的距离调整。</p>
  <h3>近地轨道</h3><p>地球特写会自动显示在役卫星。点卫星按钮可搜索编号、切换到其他类别或关闭图层。点光点查看信息，选择列表中的目标自动跟随，拖动可退出跟随。金色轨道显示一次绕行，绿色地面轨迹对应地表经过的位置。</p>
  <p>数据由 <a href="https://api.satellitedata.dev/v1/gp-current" target="_blank" rel="noopener">satellitedata.dev</a> 汇总，状态和归属来自 <a href="https://celestrak.org/satcat/" target="_blank" rel="noopener">CelesTrak</a>。轨道以远地点不超过 2,000 km 筛选。卫星点为定位标记，位置采用 SGP4 估算，超出每组轨道历元前后 14 天或计算失败时隐藏。目标数按目录统计，包含地球背面和暂无有效位置的目标。</p>
  <p>选择“中国空间站 · 天和”可在当前画面查看天宫的三维造型，拖拽旋转、滚轮或双指缩放，点击“返回地球轨道”或按 Esc 返回。造型为 Space Radar 基于公开资料重建的简化模型，按 MIT 许可使用，不代表当前对接构型或真实姿态。</p>
  <p>Orbital data from Space-Track.org, provided by USSPACECOM (18th Space Defense Squadron).</p>
  <h3>控制时间</h3><p>默认与设备时钟同步，显示世界协调时 UTC。点击时间指定日期，空格暂停或继续。点击倍率可加速或倒放，按回转箭头恢复实时。方向键可切换天体。</p>
  <h3>真实比例与数据来源</h3>
  <p>所有天体的尺寸和位置共用千米尺度。1 AU 为 149,597,870.7 千米。发光点、文字标记和导航缩略图仅用于辨识。靠近天体时会隐去远处标签与局部轨道线。</p>
  <p>位置和速度来自 <a href="https://ssd.jpl.nasa.gov/planets/eph_export.html" target="_blank" rel="noopener">NASA/JPL DE440s</a>，使用日心几何位置，未作光行时修正。火星和四颗巨行星采用各行星系统的质心。轨道线采样当前时刻前后各半个公转周期，月球轨迹以地球为中心。</p>
  <p>尺寸参考 <a href="https://ssd.jpl.nasa.gov/planets/phys_par.html" target="_blank" rel="noopener">JPL 物理参数</a>。转轴和本初子午线使用 <a href="https://github.com/cosinekitty/astronomy" target="_blank" rel="noopener">Astronomy Engine</a> 的 IAU 模型。太阳和巨行星使用参考自转，不模拟不同纬度的风速。</p>
  <p>表面和银河纹理由 <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a> 提供，按 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> 使用，缩放并调整了着色。云层、风暴、星空和光晕为视觉示意，并非实时摄影。</p>`)
$('#close').onclick=()=>dialog.close()
$('#north-up').onclick=()=>scene?.alignNorth()
dialog.onclick=e=>{const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}
dialog.onclose=()=>{$('article').innerHTML=''}
$('#fullscreen').onclick=async()=>{
  if(!document.fullscreenEnabled) return show('<h2>全屏模式</h2><p>此浏览器不支持网页全屏，请使用浏览器的全屏功能。</p>')
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
document.onfullscreenchange=()=>{
  $('#fullscreen').replaceChildren(createElement(document.fullscreenElement?Minimize:Maximize))
  $('#fullscreen').ariaLabel=$('#fullscreen').title=document.fullscreenElement?'退出全屏':'全屏'
}
function select(id,clicked=false){
  if(scene.station.active)closeStation()
  if(clicked && scene.id===id && scene.mode==='focus') return details(byId[id])
  mode('focus',id)
  if(clicked) details(byId[id])
}
function panel(){
  const {mode,id}=scene
  document.body.dataset.mode=mode
  for(const el of document.querySelectorAll('nav button,.body')){
    const active=el.dataset.mode===mode || (mode==='focus'&&Number(el.dataset.body)===id)
    el.classList.toggle('active',active)
    el.setAttribute('aria-pressed',String(active))
  }
  if(mode==='focus'){
    renderCard(byId[id])
    const bar=$('#bodies'),el=$('.body.active')
    bar.scrollTo({left:el.offsetLeft+el.offsetWidth/2-bar.clientWidth/2,behavior:'smooth'})
  }else{
    $('#flight').innerHTML=mode==='free'?'<strong>自由漫游</strong>拖动转向 · 滚轮前进或后退 · WASD 移动':'<strong>太阳系全景</strong>真实比例 · 滚轮缩放 · 点击标签飞往天体'
  }
}
function mode(m,id=scene.id){
  if(scene.station.active)closeStation()
  scene.setMode(m,id)
  panel()
}
function openStation(){
  if(scene.station.active)return
  scene.leo.zoomUntil=0
  scene.leo.stationTag.hidden=true
  scene.leo.follow=false
  document.body.dataset.station='true'
  $('#leo-panel').hidden=true
  $('#leo-tag').hidden=true
  for(const label of document.querySelectorAll('.label'))label.hidden=true
  card.hidden=false
  card.innerHTML=`<div class="eyebrow">近地轨道<em></em>中国空间站</div>
    <h1>天宫<small>TIANGONG</small></h1>
    <p>天和核心舱、问天与梦天实验舱，组成我们在轨道上的太空家园。</p>
    <div class="station-modules"><span>天和<small>核心舱</small></span><span>问天<small>实验舱</small></span><span>梦天<small>实验舱</small></span></div>
    <div id="station-status" role="status" aria-live="polite"></div>
    <div class="station-actions"><button id="station-return">‹ 返回地球轨道</button><button id="station-rotate" aria-pressed="false" disabled>自动旋转</button><button id="station-retry" hidden>重试加载</button></div>
    <p class="station-credit">SGP4 轨道估算 · 米/千米真实比例 · LVLH 姿态近似，非实测姿态；太阳翼为静态构型。<a href="https://models.spaceradar.ai/tiangong/" target="_blank" rel="noopener">Space Radar</a> · MIT License</p>`
  $('#station-return').onclick=closeStation
  $('#station-rotate').onclick=()=>scene.station.rotate(!scene.station.controls.autoRotate)
  $('#station-retry').onclick=()=>scene.station.open()
  scene.station.onStatus=(message,error=false)=>{
    if(!$('#station-status'))return
    $('#station-status').textContent=message
    $('#station-retry').hidden=!error
    $('#station-rotate').disabled=$('#space').dataset.station!=='ready'
  }
  scene.station.onRotate=value=>{
    if(!$('#station-rotate'))return
    $('#station-rotate').ariaPressed=String(value)
    $('#station-rotate').textContent=value?'停止环绕':'环绕观察'
  }
  scene.station.open()
}
function closeStation(){
  scene.leo.zoomUntil=0
  scene.station.close()
  delete document.body.dataset.station
  panel()
  if(scene.leo.running){
    scene.leo.trigger=$('#leo-toggle')
    scene.leo.trigger.hidden=false
    scene.leo.trigger.onclick=()=>scene.leo.open()
    scene.leo.text()
    if(scene.leo.selected)scene.leo.open()
  }
}
for(const el of document.querySelectorAll('nav button'))el.onclick=()=>mode(el.dataset.mode)
bodies.forEach((b,i)=>{
  const button=document.createElement('button')
  button.dataset.body=b.id
  button.className='body'
  button.style.setProperty('--d',[68,42,53,57,38,48,69,48,57,55][i]+'%')
  button.innerHTML=`<span class="orb"><i style="background-image:url('${asset('thumbs/'+b.map+'.jpg')}')"></i></span>${b.name}`
  button.onclick=()=>select(b.id)
  $('#bodies').append(button)
})
const step=delta=>select(bodies[(bodies.indexOf(byId[scene.id])+delta+bodies.length)%bodies.length].id)
$('#prev').onclick=()=>step(-1)
$('#next').onclick=()=>step(1)
$('#closer').onclick=()=>scene.zoom(-.28)
$('#farther').onclick=()=>scene.zoom(.28)
$('#reset').onclick=()=>scene.station.active?scene.station.reset():scene.mode==='free'?mode('focus'):scene.reset()
for(const [selector,prop] of [['#tracks','showTracks'],['#names','showNames']]){
  $(selector).onclick=()=>{
    scene[prop]=!scene[prop]
    $(selector).setAttribute('aria-pressed',String(scene[prop]))
  }
}

const speeds=[1,60,3600,86400,604800,2592000]
const steps=[...speeds.map(n=>-n).reverse(),...speeds]
const speedText=n=>(n<0?'−':'')+['1×','1 分 / 秒','1 时 / 秒','1 天 / 秒','7 天 / 秒','30 天 / 秒'][speeds.indexOf(Math.abs(n))]
function rates(open){
  $('#rates').hidden=!open
  $('#speed').setAttribute('aria-expanded',String(open))
}
function sync(){
  $('#live').classList.toggle('sim',!clock.live)
  $('#live span').textContent=clock.live?'实时':clock.paused?'暂停':'模拟'
  $('#pause').replaceChildren(createElement(clock.paused?Play:Pause))
  $('#pause').ariaLabel=$('#pause').title=clock.paused?'继续':'暂停'
  $('#speed span').textContent=speedText(clock.rate)
  $('#slower').disabled=clock.rate===steps[0]
  $('#faster').disabled=clock.rate===steps.at(-1)
  for(const el of $('#rates').children)el.classList.toggle('active',Number(el.dataset.rate)===clock.rate)
  rates(false)
}
function setRate(n){
  if(!n)return
  clock.live=clock.paused=false
  clock.rate=n
  sync()
}
for(const n of speeds)for(const rate of [-n,n]){
  const btn=document.createElement('button')
  btn.textContent=speedText(rate)
  btn.dataset.rate=rate
  btn.onclick=()=>setRate(rate)
  $('#rates').append(btn)
}
$('#slower').onclick=()=>setRate(steps[steps.indexOf(clock.rate)-1])
$('#faster').onclick=()=>setRate(steps[steps.indexOf(clock.rate)+1])
$('#pause').onclick=()=>{
  clock.live=false
  clock.paused=!clock.paused
  sync()
}
$('#live').onclick=$('#now').onclick=()=>{
  Object.assign(clock,{ms:Date.now(),rate:1,live:true,paused:false})
  sync()
}
$('#speed').onclick=()=>rates($('#rates').hidden)
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.player'))rates(false)})
$('#date').onclick=()=>{
  show(`<h2>设置模拟时间</h2><p>使用 UTC 时间，可选 1990 至 2060 年。</p>
    <form><input aria-label="UTC 日期和时间" type="datetime-local" required step="1" min="1990-01-01T00:00" max="2060-12-31T23:59:59" value="${new Date(clock.ms).toISOString().slice(0,19)}">
    <button>应用时间</button></form>`)
  $('form').onsubmit=e=>{
    e.preventDefault()
    const ms=Date.parse(e.currentTarget.querySelector('input[type=datetime-local]').value+'Z')
    if(!Number.isFinite(ms))return
    Object.assign(clock,{ms,live:false,rate:1,paused:true})
    sync()
    dialog.close()
  }
}
window.addEventListener('keydown',e=>{
  if(e.target.matches("input,select")||!scene||dialog.open||e.metaKey||e.ctrlKey||e.altKey)return
  if(scene.station.active){
    e.stopImmediatePropagation()
    if(e.key==='Escape')closeStation()
    if(e.key==='r'||e.key==='R')scene.station.reset()
    if(e.key==='+'||e.key==='=')scene.station.zoom(-.28)
    if(e.key==='-')scene.station.zoom(.28)
    return
  }
  if(e.key==='Escape')rates(false)
  if(e.code==='Space' && !e.repeat){e.preventDefault();$('#pause').click()}
  if(e.key==='ArrowRight')step(1)
  if(e.key==='ArrowLeft')step(-1)
  if('wasdqe'.includes(e.key.toLowerCase())&&scene.mode!=='free')mode('free')
  scene.keys.add(e.key.toLowerCase())
})
window.addEventListener('keyup',e=>scene?.keys.delete(e.key.toLowerCase()))
let previous=performance.now(),lastUpdate=0
function frame(now){
  const delta=Math.max(0,now-previous)
  previous=now
  if(clock.live)clock.ms=Date.now()
  else if(!clock.paused){
    clock.ms+=delta*clock.rate
    if(clock.ms>=MAX||clock.ms<=MIN){
      clock.ms=Math.max(MIN,Math.min(MAX,clock.ms))
      clock.paused=true
      sync()
    }
  }
  scene.compute(clock.ms)
  scene.draw(now,Math.min(.05,delta/1000))
  if(now-lastUpdate>120 || lastUpdate===0){
    lastUpdate=now
    $('time').textContent=new Date(clock.ms).toISOString().slice(0,19).replace('T','  ')
    const b=byId[scene.id]
    if(b.days && scene.mode==='focus'&&!scene.station.active){
      const target=$('.stats div:nth-child(2) strong'),val=format(distance(b))
      if(target.innerHTML!==val) target.innerHTML=val
    }
    if($('#motion'))$('#motion').innerHTML=motion(b)
  }
  requestAnimationFrame(frame)
}
try{
  const res=await fetch(asset('de440s.bin'))
  if(!res.ok)throw Error('未能加载星历数据')
  scene=new Space($('#space'),new Ephemeris(await res.arrayBuffer()),select)
  scene.leo.onInspect=openStation
  scene.leo.onSnapshot=ms=>{
    Object.assign(clock,{ms,live:false,rate:1,paused:true})
    sync()
  }
  panel()
  sync()
  frame(performance.now())
  $('#loading').remove()
}catch(error){
  console.error(error)
  $('#loading span').textContent='加载失败，请刷新页面并确认浏览器支持 WebGL 2。'
}
