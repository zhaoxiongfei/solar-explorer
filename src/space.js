import {EarthLayer} from './leo.js'
import {StationView} from './station.js'
import {northUp} from './view-orientation.js'
import {asset} from './assets.js'
import * as T from 'three'
import {bodies,byId} from './catalog.js'
import {AU,DAY,tdb,orientation} from './ephemeris.js'
import * as shader from './shaders.js'

const vec=(...args)=>new T.Vector3(...args)
const qtn=()=>new T.Quaternion()
const {clamp,lerp,degToRad}=T.MathUtils
const axisZ=vec(0,0,1),axisY=vec(0,1,0),axisX=vec(1,0,0)
const normal=vec(0,-.397776969,.917482143)
const logLerp=(a,b,t)=>Math.exp(lerp(Math.log(a),Math.log(b),t))
const ease=t=>t*t*(3-2*t)


function facing(view,up,roll=0){
  const right=up.clone().cross(view).normalize()
  const top=view.clone().cross(right)
  return qtn().setFromRotationMatrix(new T.Matrix4().makeBasis(right,top,view))
    .multiply(qtn().setFromAxisAngle(axisZ,-roll))
}

export class Space {
  constructor(canvas,ephem,select) {
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,alpha:false})
    this.renderer.autoClear=false
    this.camera=new T.PerspectiveCamera(24,1,.01,1e12)
    this.scene=new T.Scene()
    this.sky=new T.Scene()
    this.loader=new T.TextureLoader()
    this.ephem=ephem
    this.showTracks=true
    this.showNames=true
    this.keys=new Set()
    this.items={}
    this.mode='focus'
    this.id=6
    this.select=select
    this.ringMap=this.texture('2k_saturn_ring_alpha.png')
    this.sphere=new T.SphereGeometry(1,192,128)
    for(const b of bodies) this.addBody(b)
    this.background()
    this.compute(Date.now())
    this.resize()
    this.reset(false)
    this.leo=new EarthLayer(this)
    this.station=new StationView(this,canvas)
    this.bind(canvas)
    window.addEventListener('resize',()=>this.resize())
  }
  texture(file){
    // Limit decoded GPU textures on touch devices. Keep the full maps for desktop close-ups.
    const mobile=matchMedia('(pointer: coarse)').matches
    const max=mobile ? (file.includes('daymap')||file.includes('stars') ? 4096 : 2048) : 8192
    const map=this.loader.load(asset('maps/'+file),texture=>{
      const img=texture.image
      if(img.width<=max)return
      const surface=document.createElement('canvas')
      surface.width=max
      surface.height=img.height*max/img.width
      surface.getContext('2d').drawImage(img,0,0,surface.width,surface.height)
      texture.image=surface
      texture.needsUpdate=true
    })
    map.anisotropy=4
    return map
  }
  addBody(b){
    const uniforms={ringMap:{value:this.ringMap},surface:{value:null},night:{value:null},clouds:{value:null},
      occluder:{value:new T.Vector4()},sunDistance:{value:0},radius:{value:b.radius},
      localSun:{value:vec()},light:{value:vec()},flatten:{value:(b.polar||b.radius)/b.radius},
      haze:{value:b.id===399?vec(.15,.45,1):[301,1].includes(b.id)?vec():vec(.32,.29,.26)}}
    const mesh=new T.Mesh(this.sphere,new T.ShaderMaterial({uniforms,defines:{[b.key.toUpperCase()]:1},
      vertexShader:shader.vertex,fragmentShader:shader.planet}))
    mesh.scale.set(b.radius,b.polar||b.radius,b.radius)
    this.scene.add(mesh)
    const el=document.createElement('button')
    el.className='label'
    el.style.setProperty('--tint',b.color)
    el.innerHTML='<b></b><i></i><span>'+b.name+'</span>'
    el.setAttribute('aria-label','飞往'+b.name)
    el.onclick=()=>this.select(b.id)
    document.querySelector('#labels').append(el)
    const item=this.items[b.id]={b,uniforms,mesh,el}
    if(b.id===6){
      const geo=new T.RingGeometry(1.11,2.323,768)
      item.rings=new T.Mesh(geo,new T.ShaderMaterial({uniforms,vertexShader:shader.vertex,
        fragmentShader:shader.rings,transparent:true,side:T.DoubleSide,depthWrite:false}))
      item.rings.scale.setScalar(b.radius)
      this.scene.add(item.rings)
    }
    if(b.id===10){
      const glow=document.createElement('canvas')
      glow.width=glow.height=512
      const ctx=glow.getContext('2d'),gradient=ctx.createRadialGradient(256,256,0,256,256,256)
      for(const [offset,alpha] of [[0,1],[.165,.75],[.2,.35],[.28,.15],[.5,.05],[1,0]])
        gradient.addColorStop(offset,'rgba(255,139,44,'+alpha+')')
      ctx.fillStyle=gradient
      ctx.fillRect(0,0,512,512)
      item.glow=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(glow),transparent:true,
        depthWrite:false,blending:T.AdditiveBlending}))
      this.scene.add(item.glow)
    }
  }
  loadMap(item){
    if(item.uniforms.surface.value) return
    item.uniforms.surface.value=this.texture(item.b.map+'.jpg')
    if(item.b.id===399){
      item.uniforms.night.value=this.texture('2k_earth_nightmap.jpg')
      item.uniforms.clouds.value=this.texture('8k_earth_clouds.jpg')
    }
  }
  background(){
    const map=this.texture('8k_stars_milky_way.jpg')
    map.wrapS=T.RepeatWrapping
    const dome=new T.Mesh(new T.SphereGeometry(1,48,32),new T.ShaderMaterial({
      vertexShader:shader.skyVertex,fragmentShader:shader.skyFragment,uniforms:{skyMap:{value:map}},
      side:T.BackSide,depthWrite:false,depthTest:false}))
    dome.frustumCulled=false
    dome.renderOrder=-1
    this.sky.add(dome)
    let seed=938164
    const rand=()=>((seed=Math.imul(16807,seed)>>>0)/4294967296)
    const points=[],stars=[]
    for(let i=0;i<115000;i++){
      const p=vec().setFromSphericalCoords(1,Math.acos(2*rand()-1),rand()*2*Math.PI)
      points.push(...p.toArray())
      const brightness=rand()**5
      stars.push(.92+brightness*1.6+rand()**70*2.9,.31+brightness*.65,rand())
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('star',new T.Float32BufferAttribute(stars,3))
    const field=new T.Points(geo,new T.ShaderMaterial({
      uniforms:{ratio:{value:Math.min(devicePixelRatio,2)}},transparent:true,depthWrite:false,depthTest:false,
      vertexShader:`attribute vec3 star; uniform float ratio; varying vec3 info;
        void main(){info=star; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;gl_PointSize=ratio*star.x;}`,
      fragmentShader:`varying vec3 info;void main(){
        float d=length(gl_PointCoord-.5);
        vec3 c=mix(vec3(.69,.82,1.),vec3(1.,.94,.84),info.z);
        gl_FragColor=vec4(c,info.y*(1.-smoothstep(.02,.5,d)));}`
    }))
    field.frustumCulled=false
    this.sky.add(field)
  }
  compute(ms){
    this.ms=ms
    const t=tdb(ms),sun=this.ephem.segment(10,t)
    for(const {id,key} of bodies){
      Object.assign(this.items[id],this.ephem.state(id,t,sun),orientation(key,ms))
    }
  }
  resize(){
    const w=this.w=innerWidth,h=this.h=innerHeight
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2))
    this.renderer.setSize(w,h,false)
    this.focal=h/(2*Math.tan(degToRad(this.camera.fov/2)))
    this.small=matchMedia('(max-width: 760px) and (orientation: portrait)').matches
    this.station?.resize()
    if(this.pose && this.mode!=='free'){
      this.cancel()
      const zoom=this.pose.dist/this.ideal
      this.ideal=this.distance()
      this.pose.dist=this.ideal*zoom
      this.pose.center=this.center()
      this.travel=null
    }
  }
  center(){
    if(this.mode==='overview') return [.5,this.small?.438:.435]
    if(this.mode==='free') return [.5,.5]
    return this.small?[.5,.286]:[.671,.434]
  }
  distance(){
    if(this.mode==='overview') return 35*AU*this.focal/Math.min(.43*this.w,.52*this.h)
    const sat=this.id===6
    const r=this.small ? Math.min(this.w*(sat?.204:.31),this.h*(sat?.114:.15)):
      Math.min(this.w*(sat?.151:.182),this.h*(sat?.288:.286))
    return byId[this.id].radius*Math.hypot(1,this.focal/r)
  }
  preset(){
    if(this.mode==='overview') return facing(vec(.1,-.81,.58).normalize()
      .applyAxisAngle(axisX,degToRad(23.43928)),normal)
    const item=this.items[this.id]
    if(this.id===10) return facing(vec(.7,-.5,.36).normalize(),normal)
    const sat=this.id===6
    const sun=item.pos.clone().normalize().negate()
    const up=item.pole.clone()
    if(sat && sun.dot(up)<0) up.negate()
    const view=sun.projectOnPlane(up).normalize().applyAxisAngle(up,degToRad(sat?60:47))
      .addScaledVector(up,Math.tan(degToRad(sat?15:10))).normalize()
    return facing(view,up,degToRad(sat?-20:-12))
  }
  reset(animated=true){
    this.northAligned=false
    const pose={id:this.mode==='overview'?10:this.id,dist:this.distance(),q:this.preset(),center:this.center()}
    this.ideal=pose.dist
    if(this.mode==='focus') this.loadMap(this.items[this.id])
    if(animated){
      const from=this.pose
      const span=this.pivot(from).distanceTo(this.pivot(pose))
      this.travel={start:performance.now(),from,to:pose,span,
        duration:matchMedia('(prefers-reduced-motion: reduce)').matches?1:span>1?1600:780}
    }else this.pose=pose
  }
  pivot(p){
    return p.pivot||this.items[p.id].pos
  }
  eye(p){
    return this.pivot(p).clone().addScaledVector(axisZ.clone().applyQuaternion(p.q),p.dist)
  }
  transition(now){
    if(!this.travel) return
    const {from,to,start,duration,span}=this.travel
    const t=clamp((now-start)/duration,0,1)
    if(t===1){this.pose=to;this.travel=null;return}
    const u=ease(t),q=from.q.clone().slerp(to.q,u)
    let pivot=this.pivot(from).clone(),dist=logLerp(from.dist,to.dist,u)
    if(span>Math.max(from.dist,to.dist)*.7){
      const side=t<.5?t*2:2-2*t
      dist=logLerp(t<.5?from.dist:to.dist,span*1.8,ease(side))
      pivot.lerp(this.pivot(to),ease(clamp((t-.37)/.26,0,1)))
    }else {
      // Keep the target on screen while changing many orders of magnitude.
      const weight=from.dist*u/(from.dist*u+to.dist*(1-u))
      pivot.lerp(this.pivot(to),weight)
    }
    this.pose={pivot,dist,q,center:from.center.map((n,i)=>lerp(n,to.center[i],u))}
  }
  setMode(mode,id=this.id){
    if(mode==='free'){
      this.cancel()
      const p=this.pose
      this.pose={pivot:this.pivot(p).clone(),dist:p.dist,center:[.5,.5],q:p.q.clone()}
    }
    if(this.leo.running)this.leo.stop()
    this.mode=mode
    this.id=id
    if(mode!=='free') this.reset()
  }
  cancel(){
    if(!this.travel) return
    this.pose=this.travel.to
    this.travel=null
  }
  zoom(delta){
    if(this.station.active)return this.station.zoom(delta)
    if(delta<0&&this.mode==='focus'&&this.id===399)this.leo.requestZoomInspect()
    this.cancel()
    const p=this.pose
    if(this.mode==='free'){
      p.pivot.addScaledVector(axisZ.clone().applyQuaternion(p.q),this.nearest*delta)
    }else{
      p.dist=clamp(p.dist*Math.exp(delta),byId[p.id].radius*1.015,300*AU)
    }
  }
  alignNorth(){
    if(this.station.active){this.station.northAligned=true;return}
    this.transition(performance.now())
    this.travel=null
    this.northAligned=true
    this.pose.q.copy(northUp(this.pose.q))
  }
  fly(dt){
    const p=this.pose
    let eye=this.eye(p)
    this.nearest=Math.min(...Object.values(this.items).map(i=>Math.max(10,eye.distanceTo(i.pos)-i.b.radius)))
    if(this.mode!=='free')return
    const has=k=>Number(this.keys.has(k))
    const v=vec(has('d')-has('a'),has('e')-has('q'),has('s')-has('w')).normalize()
    const motion=v.applyQuaternion(p.q).multiplyScalar(dt*this.nearest*(has('shift')?5:.85))
    eye.add(motion)
    for(const {pos,b} of Object.values(this.items)){
      const away=eye.clone().sub(pos)
      if(away.length()<b.radius*1.01) eye.copy(pos).add(away.normalize().multiplyScalar(b.radius*1.01))
    }
    p.dist=Math.max(1,this.nearest*.01)
    p.pivot=eye.addScaledVector(axisZ.clone().applyQuaternion(p.q),-p.dist)
  }
  bind(canvas){
    const pts=new Map()
    let dragged=false,startX,startY
    const pinch=()=>{const [a,b]=[...pts.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
    canvas.onpointerdown=e=>{
      canvas.setPointerCapture(e.pointerId)
      pts.set(e.pointerId,{x:e.clientX,y:e.clientY})
      if(this.station.active)return
      startX=e.clientX;startY=e.clientY;dragged=pts.size>1
    }
    canvas.onpointermove=e=>{
      const prev=pts.get(e.pointerId)
      if(!prev) return
      const dx=e.clientX-prev.x,dy=e.clientY-prev.y
      const before=pts.size===2?pinch():0
      prev.x=e.clientX;prev.y=e.clientY
      if(before>0){this.zoom(Math.log(before/Math.max(1,pinch())));return}
      if(this.station.active)return
      if(!dragged && Math.hypot(e.clientX-startX,e.clientY-startY)<4)return
      this.cancel()
      if(this.leo.follow){this.leo.follow=false;this.leo.details()}
      this.northAligned=false
      dragged=true
      const p=this.pose,free=this.mode==='free',eye=this.eye(p)
      const s=free?.0026:-.005
      p.q.multiply(qtn().setFromAxisAngle(axisY,dx*s)).multiply(qtn().setFromAxisAngle(axisX,dy*s)).normalize()
      if(free) p.pivot=eye.addScaledVector(axisZ.clone().applyQuaternion(p.q),-p.dist)
    }
    canvas.onpointercancel=e=>pts.delete(e.pointerId)
    canvas.onpointerup=e=>{
      if(this.station.active){pts.delete(e.pointerId);return}
      pts.delete(e.pointerId)
      if(dragged || this.travel)return
      if(this.leo.pick(e.clientX,e.clientY))return
      const ray=new T.Raycaster()
      ray.setFromCamera({x:2*e.clientX/this.w-1,y:1-2*e.clientY/this.h},this.camera)
      const hits=ray.intersectObjects(this.scene.children.filter(x=>x.visible&&x.isMesh))
      if(hits.length){
        const item=Object.values(this.items).find(i=>i.mesh===hits[0].object||i.rings===hits[0].object)
        this.select(item.b.id,true)
      }
    }
    canvas.onwheel=e=>{e.preventDefault();this.zoom(clamp(e.deltaY*(e.deltaMode?.035:.0017),-.55,.55))}
    window.addEventListener('blur',()=>this.keys.clear())
  }
  track(item,eye){
    const {b}=item
    if(!b.days)return
    const moon=b.id===301
    const origin=moon?this.items[399].pos:this.items[10].pos
    const scale=moon?384400:item.pos.length()
    const visible=this.showTracks && (this.mode!=='focus'||this.pose.dist>byId[this.id].radius*45) && this.nearest>scale*.0004 && eye.distanceTo(origin)<scale*400
    if(item.line)item.line.visible=visible
    if(!visible)return
    const needsUpdate=!item.line || Math.abs(this.ms-item.sampleTime)>DAY*b.days*.025
    if(needsUpdate){
      const path=this.ephem.track(b,this.ms,720)
      if(!item.line){
        item.line=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x94b2d3,transparent:true,opacity:.38,depthWrite:false}))
        this.scene.add(item.line)
      }
      item.line.geometry.setFromPoints(path)
      item.line.geometry.computeBoundingSphere()
      item.sampleTime=this.ms
    }
    item.line.position.copy(origin).sub(eye)
  }
  draw(now,dt){
    const stationActive=this.station.active
    if(stationActive)this.leo.update(now)
    if(!stationActive){
      this.transition(now)
      this.fly(dt)
      this.leo.beforeCamera(now)
      if(this.northAligned)this.pose.q.copy(northUp(this.pose.q))
    }
    const stationPose=stationActive?this.station.prepare(dt):null
    const p=stationPose||this.pose,cam=this.camera,eye=this.eye(p),w=this.w,h=this.h
    cam.fov=stationPose?this.station.camera.fov:24
    cam.near=stationPose?this.station.camera.near:.01
    cam.far=1e12
    cam.quaternion.copy(p.q)
    cam.setViewOffset(w,h,(.5-p.center[0])*w,(.5-p.center[1])*h,w,h)
    cam.updateMatrixWorld()
    const inverse=p.q.clone().invert()
    const labels=[]
    for(const item of Object.values(this.items)){
      const {b,mesh,rings,glow,uniforms,el,pos,rotation}=item
      mesh.position.copy(pos).sub(eye)
      mesh.quaternion.copy(rotation)
      const size=b.radius*this.focal/mesh.position.length()
      mesh.visible=size>.34
      if(mesh.visible){
        this.loadMap(item)
        const sun=pos.clone().negate().normalize()
        uniforms.light.value.copy(sun).applyQuaternion(inverse)
        const local=rotation.clone().invert()
        uniforms.localSun.value.copy(sun).applyQuaternion(local)
        if(b.id===301||b.id===399){
          const other=this.items[b.id===399?301:399]
          const rel=other.pos.clone().sub(pos).applyQuaternion(local)
          uniforms.sunDistance.value=pos.length()
          uniforms.occluder.value.set(rel.x,rel.y,rel.z,other.b.radius)
        }
      }
      if(rings){
        rings.position.copy(mesh.position)
        rings.quaternion.copy(rotation).multiply(qtn().setFromAxisAngle(axisX,-Math.PI/2))
        rings.visible=mesh.visible
      }
      if(glow){
        glow.position.copy(mesh.position)
        glow.scale.setScalar(Math.max(b.radius*6,mesh.position.length()*34/this.focal))
      }
      this.track(item,eye)
      const ndc=mesh.position.clone().project(cam)
      el.hidden=true
      if(stationActive || !this.showNames || ndc.z>=1 || ndc.z<0 || size>18 || (this.mode==='focus'&&p.dist<byId[this.id].radius*45) || this.travel)continue
      const x=(ndc.x+1)*w/2,y=(1-ndc.y)*h/2
      if(x<4||x>w-4||y<54||y>h-76)continue
      labels.push({x,y,el,size,id:b.id})
    }
    if(!stationActive)this.leo.update(now)
    else if(this.leo.group)this.leo.group.visible=false
    this.place(labels)
    this.renderer.clear()
    this.renderer.render(this.sky,cam)
    this.renderer.clearDepth()
    this.renderer.render(this.scene,cam)
    if(stationActive)this.station.draw()
  }
  place(labels){
    const used=[]
    labels.sort((a,b)=>b.size-a.size)
    for(const {x,y,el,size,id} of labels){
      if(id===301 && labels.some(a=>a.id===399&&Math.hypot(a.x-x,a.y-y)<13))continue
      const sign=x>this.w-80 || (x<this.w/2 && x>80)?-1:1
      const x0=sign*(10+size)+(sign<0?-41:0)
      let offset=[0,-25,25,-50,50,-75,75].find(d=>used.every(p=>Math.abs(x+x0-p.x)>54||Math.abs(y+d-p.y)>22))
      if(offset==null)continue
      used.push({x:x+x0,y:y+offset})
      el.hidden=false
      el.style.transform='translate('+x+'px,'+y+'px)'
      el.children[1].style.opacity=size>3?0:1
      el.lastChild.style.transform='translate('+x0+'px,'+(offset-11)+'px)'
      const line=el.firstChild
      line.hidden=!offset
      line.style.width=Math.hypot(10+size,offset)+'px'
      line.style.transform='rotate('+Math.atan2(offset,sign*(10+size))+'rad)'
    }
  }
}
