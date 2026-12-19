import * as T from 'three'
import {asset} from './assets.js'

const $=s=>document.querySelector(s)
const fmt=n=>n.toLocaleString('en-US')
const utc=t=>new Date(t).toISOString().slice(0,16).replace('T',' ')
const rad=180/Math.PI,day=86400000
const Z=new T.Vector3(0,0,1),X=new T.Vector3(1,0,0)
const aliases={25544:'国际空间站',48274:'中国空间站 · 天和',20580:'哈勃空间望远镜'}
const countries={US:'美国',PRC:'中国',CIS:'苏联 / 俄罗斯',UK:'英国',JPN:'日本',FR:'法国',IND:'印度',GER:'德国',ESA:'欧洲航天局',IT:'意大利',SKOR:'韩国',ISS:'国际合作',CA:'加拿大'}
const types={active:'在役卫星',station:'空间站',china:'中国在役卫星',starlink:'星链',inactive:'失效卫星',debris:'碎片',rocket:'火箭体',unknown:'状态未知'}
const colors={active:[.34,1,.79],station:[1,.85,.35],china:[1,.76,.38],starlink:[.39,.76,1],inactive:[1,.5,.24],debris:[1,.34,.34],rocket:[.91,.55,1],unknown:[.8,.81,.87]}
const groups={active:'在役卫星',station:'空间站',starlink:'星链',china:'中国卫星',inactive:'失效卫星',rocket:'火箭体',debris:'碎片',unknown:'其他',all:'全部目标'}
const name=s=>aliases[s.id]||s.name
const matches=(s,key)=>key==='all'||(key==='active'?s.active:key==='china'?s.kind==='PAY'&&s.owner==='PRC':s.type===key)
const dateLine=s=>utc(s)+' UTC'
const v3=()=>new T.Vector3()
const quat=()=>new T.Quaternion()

function cloud(){
  const dots=new T.Points(new T.BufferGeometry(),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{seconds:{value:0},ratio:{value:Math.min(devicePixelRatio,2)},dim:{value:1}},
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float ratio, seconds, dim;
      attribute vec3 velocity;
      attribute vec4 tint;
      varying vec4 rgba;
      void main(){
        vec3 p=position+velocity*seconds;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        if(length(position)<6000.)gl_Position=vec4(2.,2.,2.,1.);
        gl_PointSize=ratio*tint.w;
        rgba=vec4(tint.rgb,dim*(tint.w>4.?1.:tint.w>2.?.83:.64));
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      varying vec4 rgba;
      void main(){
        #include <logdepthbuf_fragment>
        float d=length(gl_PointCoord-.5);
        gl_FragColor=vec4(rgba.rgb,rgba.a*(1.-smoothstep(.22,.5,d)));
      }`
  }))
  dots.frustumCulled=false
  return dots
}
function line(color,opacity){
  const path=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false}))
  path.frustumCulled=false
  return path
}

export class EarthLayer {
  constructor(scene){
    this.scene=scene
    this.filter='active'
    this.enabled=true
    this.version=0
    this.query=''
    this.country=''
    this.alt=''
    this.panel=$('#leo-panel')
    this.tag=$('#leo-tag')
    this.tag.onclick=()=>this.selected?.id===48274?this.onInspect?.():this.open()
    this.stationTag=document.createElement('button')
    this.stationTag.id='tiangong-tag'
    this.stationTag.hidden=true
    this.stationTag.setAttribute('aria-label','查看天宫空间站 3D 造型')
    this.stationTag.innerHTML='<span>天宫空间站</span><small>查看 3D ↗</small>'
    document.body.append(this.stationTag)
    this.stationTag.onclick=()=>{
      const item=this.filtered?.find(s=>s.id===48274)
      if(item)this.choose(item,false)
    }
    this.lastRefresh=0
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.stop()})
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!this.scene.station?.active&&!$('dialog').open&&!this.panel.hidden)this.close()
    })
  }
  beforeCamera(now){
    if(!this.follow||!this.frame?.detail||this.scene.travel||this.outOfRange)return
    const p=this.scene.pose
    const dt=(this.scene.ms-this.frame.ms)/1000
    const target=this.at(this.chosen,Math.abs(dt)<15?dt:0).applyQuaternion(this.group.quaternion).normalize()
    const view=Z.clone().applyQuaternion(p.q)
    const change=quat().setFromUnitVectors(view,target)
    p.q.slerp(change.multiply(p.q),Math.min(1,(now-this.followStart)/600))
  }
  update(now){
    this.stationTag.hidden=true
    const s=this.scene,earth=s.items[399]
    const near=s.mode==='focus'&&s.id===399&&!s.travel&&!document.hidden&&s.pose.dist<earth.b.radius*32
    if(!near){
      if(this.running)this.stop()
      return
    }
    if(!this.running)this.start()
    if(!this.items||!this.enabled||this.failure)return
    if(Date.now()-this.lastRefresh>6*3600000 && Date.now()-this.published>day&&navigator.onLine){
      this.lastRefresh=Date.now()
      this.worker.postMessage({kind:'refresh'})
    }
    const diff=this.frame?(s.ms-this.frame.ms)/1000:Infinity
    const outOfRange=Math.abs(s.ms-this.published)>14*day
    if(outOfRange!==this.outOfRange){
      this.outOfRange=outOfRange
      this.text()
      this.telemetry()
    }
    this.group.visible=!outOfRange&&!!this.frame
    this.tag.hidden=true
    if(outOfRange)return
    if(!this.busy&&(this.dirty||Math.abs(diff)>(this.selected?1:5))&&(this.dirty||now-this.sent>90)){
      this.busy=true
      this.sent=now
      this.worker.postMessage({kind:'frame',ms:s.ms,version:this.version,selected:this.selected?.i,
        indices:this.dirty?this.filtered.map(i=>i.i):undefined})
      this.dirty=false
    }
    if(!this.frame)return
    const dt=Math.abs(diff)<15?diff:0
    const gmst=this.frame.gmst+7.292115e-5*dt
    // TEME -> Earth-fixed via GMST -> Three's +Y polar mesh -> J2000.
    this.group.quaternion.copy(earth.rotation).multiply(quat().setFromAxisAngle(X,-Math.PI/2))
      .multiply(quat().setFromAxisAngle(Z,-gmst))
    this.dots.material.uniforms.seconds.value=dt
    this.track.visible=!!this.paths&&!!this.frame.detail&&s.showTracks
    this.ground.visible=!!this.paths&&!!this.frame.detail&&this.showGround
    if(this.paths)this.ground.rotation.z=gmst-this.paths.gmst
    if(this.selected&&this.frame.detail){
      const pos=this.at(this.chosen,dt).applyQuaternion(this.group.quaternion)
      const world=pos.clone().add(earth.mesh.position)
      const ndc=world.clone().project(s.camera)
      if(ndc.z<1&&ndc.z>0&&this.visible(world)){
        this.tag.hidden=false
        this.tag.classList.toggle('no-label',!s.showNames)
        this.tag.style.transform='translate('+((ndc.x+1)*s.w/2)+'px,'+((1-ndc.y)*s.h/2)+'px)'
      }
    }
    this.group.position.copy(earth.mesh.position)
    this.stationTarget(now,dt)
  }
  requestZoomInspect(){this.zoomUntil=performance.now()+1200}
  stationTarget(now,dt){
    const s=this.scene
    if(s.station.active||!this.frame||this.outOfRange||!s.showNames)return
    const index=this.filtered.findIndex(item=>item.id===48274)
    if(index<0)return
    const local=this.at(index,dt)
    if(local.lengthSq()<36000000)return
    const world=local.applyQuaternion(this.group.quaternion).add(this.group.position)
    const ndc=world.clone().project(s.camera)
    if(ndc.z<=0||ndc.z>=1||!this.visible(world))return
    const x=(ndc.x+1)*s.w/2,y=(1-ndc.y)*s.h/2
    if(x<16||x>s.w-16||y<100||y>s.h-160)return
    this.stationTag.hidden=this.selected?.id===48274
    this.stationTag.style.transform=`translate(${x}px,${y}px)`
    // Only enter during an intentional zoom near the visible target. Ordinary
    // Earth browsing, hidden-side targets and expired states never trigger it.
    const [cx,cy]=s.pose.center
    if(now<this.zoomUntil&&world.length()<2000&&Math.hypot(x-cx*s.w,y-cy*s.h)<80){
      this.zoomUntil=0
      if(this.selected?.id===48274)this.onInspect?.()
      else this.choose(this.filtered[index],false)
    }
  }
  at(k,dt){
    return v3().fromArray(this.frame.positions,k*3).addScaledVector(v3().fromArray(this.frame.velocities,k*3),dt)
  }
  visible(point){
    const center=this.scene.items[399].mesh.position
    const t=center.dot(point)/point.lengthSq()
    return t<=0||t>=1||point.clone().multiplyScalar(t).distanceTo(center)>6371
  }
  start(){
    this.running=true
    this.outOfRange=false
    this.published=null
    this.offline=false
    this.failure=false
    this.busy=false
    this.trigger=$('#leo-toggle')
    this.trigger.hidden=false
    this.trigger.onclick=()=>this.open()
    this.text()
    if(!this.enabled)return
    this.group=new T.Group()
    this.group.visible=false
    this.dots=cloud()
    this.track=line(0xffcc72,.94)
    this.ground=line(0x60ffdf,.92)
    this.group.add(this.dots,this.track,this.ground)
    this.scene.scene.add(this.group)
    this.load().catch(e=>{if(this.running&&e.name!=='AbortError')this.failed(e)})
  }
  async load(){
    const ac=this.controller=new AbortController()
    if(!this.buffer){
      const inline=$('#leo-snapshot')
      if(inline)this.buffer=Uint8Array.from(atob(inline.textContent),c=>c.charCodeAt(0)).buffer
      else{
        const result=await fetch(asset('leo.bin'),{signal:ac.signal})
        if(!result.ok)throw Error('HTTP '+result.status)
        this.buffer=await result.arrayBuffer()
      }
    }
    if(ac.signal.aborted)return
    const code=$('#leo-worker')
    const url=code?URL.createObjectURL(new Blob([code.textContent],{type:'text/javascript'})):null
    const worker=this.worker=url?new Worker(url):new Worker(new URL('./leo.worker.js',import.meta.url),{type:'module',name:'leo-sgp4'})
    this.workerBlob=url
    worker.onerror=e=>{if(worker===this.worker)this.failed(e)}
    worker.onmessage=({data})=>{
      if(worker!==this.worker)return
      if(data.kind==='error')return this.failed(data.message)
      if(data.kind==='snapshot'){this.buffer=data.buffer;return}
      if(data.kind==='offline'){this.offline=true;this.text();return}
      if(data.kind==='catalog'){
        this.offline=false
        this.published=data.published
        this.items=data.items
        this.items.sort((a,b)=>Number(b.type==='station')-Number(a.type==='station')||a.id-b.id)
        this.items.forEach(item=>item.search=[name(item),item.name,item.id,item.intl,item.owner,countries[item.owner],types[item.type]].join(' ').toLowerCase())
        this.selected=this.items.find(item=>item.id===this.selected?.id)
        this.filterChanged()
        if(!this.panel.hidden)this.open()
        return
      }
      this.busy=false
      if(data.version!==this.version)return
      this.frame=data
      const geo=this.dots.geometry
      for(const [key,array] of [['position',data.positions],['velocity',data.velocities]]){
        const prev=geo.getAttribute(key)
        if(prev){prev.array.set(array);prev.needsUpdate=true}
        else geo.setAttribute(key,new T.BufferAttribute(array,3))
      }
      if(data.paths){
        this.paths=data.paths
        for(const key of ['track','ground']){
          const g=this[key].geometry,array=new Float32Array(data.paths[key])
          if(!g.attributes.position)g.setAttribute('position',new T.BufferAttribute(array,3))
          else {g.attributes.position.array.set(array);g.attributes.position.needsUpdate=true}
        }
      }
      if(this.selected)this.telemetry()
    }
    worker.postMessage({kind:'load',buffer:this.buffer})
  }
  failed(error){
    console.warn('卫星数据加载失败',error)
    this.close()
    this.failure=true
    this.buffer=null
    this.text()
  }
  stop(){
    this.stationTag.hidden=true
    this.zoomUntil=0
    if(!this.running)return
    if(this.workerBlob)URL.revokeObjectURL(this.workerBlob)
    this.controller?.abort()
    this.worker?.terminate()
    this.worker=null
    this.trigger.hidden=true
    this.close()
    if(this.group){
      this.scene.scene.remove(this.group)
      for(const node of this.group.children){node.geometry.dispose();node.material.dispose()}
    }
    this.group=this.dots=this.track=this.ground=this.frame=this.items=this.filtered=null
    this.running=false
  }
  text(){
    const stamp=this.published?dateLine(this.published):''
    this.trigger.querySelector('span').textContent=!this.enabled?'开启卫星':this.failure?'重试加载':!this.items?'载入卫星…':
      this.outOfRange?'轨道超期':(this.filter==='active'?'卫星':groups[this.filter])+' · '+fmt(this.filtered.length)
    const status=this.outOfRange?'模拟时间超出轨道有效期':(this.offline?'离线快照 · ':'轨道数据 · ')+stamp
    this.trigger.title=status
    if($('#leo-time')){
      $('#leo-time').textContent=status
      $('#leo-replay').hidden=!this.outOfRange
      $('#leo-replay').onclick=()=>this.onSnapshot(this.published)
    }
  }
  filterChanged(){
    const search=this.query.trim().toLowerCase()
    this.filtered=this.items.filter(s=>matches(s,this.filter)&&(!this.country||s.owner===this.country)&&
      (!this.alt||Math.min(3,Math.floor((s.per+s.apo)/1000))===Number(this.alt))&&s.search.includes(search))
    this.chosen=this.selected?this.filtered.indexOf(this.selected):-1
    this.frame=this.paths=null
    this.group.visible=false
    this.dots.geometry.dispose()
    const geo=this.dots.geometry=new T.BufferGeometry()
    const tint=new Float32Array(this.filtered.length*4)
    this.filtered.forEach(({type},i)=>tint.set([...colors[type],type==='station'?7:type==='starlink'?1.95:2.6],i*4))
    geo.setAttribute('tint',new T.BufferAttribute(tint,4))
    this.version++
    this.dirty=true
    this.text()
  }
  pick(x,y){
    if(!this.group?.visible||!this.frame)return false
    const s=this.scene,halfW=s.w/2,halfH=s.h/2
    const dt=this.dots.material.uniforms.seconds.value
    let best=(s.small?6:3.2)**2,pick=null
    const p=v3(),v=v3(),projected=v3()
    for(let k=0;k<this.filtered.length;k++){
      p.fromArray(this.frame.positions,k*3)
      if(p.lengthSq()<36000000)continue
      p.addScaledVector(v.fromArray(this.frame.velocities,k*3),dt).applyQuaternion(this.group.quaternion).add(this.group.position)
      projected.copy(p).project(s.camera)
      const d=((projected.x+1)*halfW-x)**2+((1-projected.y)*halfH-y)**2
      if(d<best&&projected.z<1&&projected.z>0&&this.visible(p)){best=d;pick=this.filtered[k]}
    }
    if(pick)this.choose(pick,false)
    return !!pick
  }
  close(){
    this.tag.hidden=this.panel.hidden=true
    this.panel.replaceChildren()
    $('#card').hidden=false
    this.clearChoice()
  }
  clearChoice(){
    if(this.selected){
      this.selected=this.paths=null
      this.follow=false
      this.tag.hidden=true
      this.dots.material.uniforms.dim.value=1
      this.version++
      this.dirty=true
    }
  }
  choose(item,follow){
    this.clearChoice()
    this.selected=item
    this.frame=null
    this.group.visible=false
    this.chosen=this.filtered.indexOf(item)
    this.follow=follow
    this.followStart=performance.now()
    this.tag.querySelector('span').textContent=name(item)
    this.dots.material.uniforms.dim.value=.27
    this.dirty=true
    this.version++
    this.open()
    if(item.id===48274)this.onInspect?.()
  }
  open(){
    if(!this.enabled||this.failure){
      this.enabled=true
      this.stop()
      return
    }
    $('#card').hidden=true
    this.panel.hidden=false
    this.panel.innerHTML=`<div class="leo-header"><strong>近地轨道</strong><button id="leo-power">关闭图层</button><button id="leo-close" aria-label="收起卫星面板">×</button></div>
      <div id="leo-time"></div><button id="leo-replay" hidden>切换到快照时间</button><div id="leo-content"></div>`
    $('#leo-close').onclick=()=>this.close()
    $('#leo-power').onclick=()=>{this.enabled=false;this.stop()}
    this.text()
    if(!this.items){$('#leo-content').textContent='正在读取轨道数据…';return}
    if(this.selected)this.details()
    else this.list()
  }
  list(){
    $('#leo-content').innerHTML=`
      <input id="leo-search" type="search" placeholder="搜索名称、NORAD 编号或国际编号" aria-label="搜索卫星">
      <div class="leo-filters"><select id="leo-group" aria-label="目标类别"></select><select id="leo-country" aria-label="归属"></select>
      <select id="leo-alt" aria-label="平均高度"><option value="">全部高度</option><option value="0">低于 500 km</option><option value="1">500–999 km</option><option value="2">1,000–1,499 km</option><option value="3">1,500–2,000 km</option></select></div>
      <div id="leo-count"></div><div id="leo-results"></div>`
    const group=$('#leo-group'),country=$('#leo-country'),input=$('#leo-search')
    for(const [key,label] of Object.entries(groups))group.add(new Option(label+' · '+fmt(this.items.filter(s=>matches(s,key)).length),key))
    country.add(new Option('全部归属',''))
    for(const code of [...new Set(this.items.map(s=>s.owner))].filter(Boolean).sort())
      country.add(new Option(countries[code]||code,code))
    group.value=this.filter
    country.value=this.country
    $('#leo-alt').value=this.alt
    input.value=this.query
    const render=()=>{
      this.filter=group.value
      this.country=country.value
      this.alt=$('#leo-alt').value
      this.query=input.value
      this.filterChanged()
      this.page=0
      this.results()
    }
    group.onchange=country.onchange=$('#leo-alt').onchange=input.oninput=render
    this.page=0
    this.results()
  }
  results(){
    const list=$('#leo-results'),count=$('#leo-count')
    const total=this.filtered.length
    count.innerHTML=`<span>${fmt(total)} 个目标</span><button id="leo-prev" aria-label="上一页">‹</button>${total?this.page+1:0} / ${Math.ceil(total/30)}<button id="leo-next" aria-label="下一页">›</button>`
    $('#leo-prev').disabled=this.page===0
    $('#leo-next').disabled=(this.page+1)*30>=total
    $('#leo-prev').onclick=()=>{this.page--;this.results()}
    $('#leo-next').onclick=()=>{this.page++;this.results()}
    list.replaceChildren()
    if(!total)list.textContent='没有匹配的目标，可切换到「全部目标」重试。'
    for(const item of this.filtered.slice(30*this.page,30*this.page+30)){
      const b=document.createElement('button')
      b.innerHTML='<i></i><span></span><small></small>'
      b.firstChild.style.background='rgb('+colors[item.type].map(c=>Math.round(c*255)).join(',')+')'
      b.children[1].textContent=name(item)
      b.lastChild.textContent='#'+item.id
      b.onclick=()=>this.choose(item,true)
      list.append(b)
    }
    list.scrollTop=0
  }
  details(){
    const s=this.selected
    $('#leo-content').innerHTML=`<button id="leo-back">‹  返回列表</button>
      <h3></h3><div id="leo-kind"></div><div id="leo-actions"><button id="leo-follow"></button><button id="leo-ground">地面轨迹</button></div>
      <div id="leo-live">正在计算…</div><dl id="leo-fields"></dl>`
    if(s.id===48274){
      const inspect=document.createElement('button')
      inspect.id='leo-inspect'
      inspect.textContent='查看空间站 3D 造型'
      inspect.onclick=()=>this.onInspect?.()
      $('#leo-actions').after(inspect)
    }
    $('#leo-back').onclick=()=>{this.clearChoice();this.list()}
    $('#leo-content h3').textContent=name(s)
    $('#leo-kind').textContent=types[s.type]+' · NORAD '+s.id+' · '+(countries[s.owner]||s.owner||'归属未知')
    const display=()=>{
      $('#leo-follow').textContent=this.follow?'停止跟随':'跟随卫星'
      $('#leo-follow').ariaPressed=String(this.follow)
      $('#leo-ground').ariaPressed=String(!!this.showGround)
    }
    $('#leo-follow').onclick=()=>{this.follow=!this.follow;this.followStart=performance.now();display()}
    $('#leo-ground').onclick=()=>{this.showGround=!this.showGround;display()}
    display()
    const fixed=[['国际编号',s.intl],['发射日期',s.launch||'未知'],['近地点 / 远地点',s.per+' / '+s.apo+' km'],
      ['倾角',s.inc.toFixed(2)+'°'],['绕地周期',(1440/s.motion).toFixed(2)+' 分钟'],['轨道历元',dateLine(s.epoch)]]
    for(const [k,v] of fixed){
      const row=document.createElement('div')
      row.innerHTML='<dt></dt><dd></dd>'
      row.firstChild.textContent=k
      row.lastChild.textContent=v
      $('#leo-fields').append(row)
    }
    this.telemetry()
  }
  telemetry(){
    const live=$('#leo-live')
    if(!live)return
    const d=this.frame?.detail
    live.textContent=this.outOfRange?'该时刻超出轨道预测范围':!d?'暂无该时刻的有效位置':
      d.height.toFixed(1)+' km  ·  '+d.speed.toFixed(2)+' km/s  ·  '+Math.abs(d.latitude*rad).toFixed(2)+'°'+(d.latitude>=0?'N':'S')+'  '+Math.abs(d.longitude*rad).toFixed(2)+'°'+(d.longitude>=0?'E':'W')
  }
}
