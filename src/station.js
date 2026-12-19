import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {stationRecord,stationState,sunlightFraction} from './station-orbit.js'
import {asset} from './assets.js'
import {northUp} from './view-orientation.js'

// The detail view shares the solar explorer's canvas and renderer. Its local
// local orbital frame is rigidly mapped to the same kilometre world as Earth.
export class StationView{
  constructor(space,canvas){
    this.space=space
    this.canvas=canvas
    this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(32,1,.001,1000)
    this.controls=new OrbitControls(this.camera,canvas)
    Object.assign(this.controls,{enabled:false,enableDamping:true,enablePan:false,enableZoom:false,autoRotateSpeed:.65,rotateSpeed:.7})
    this.controls.addEventListener('start',()=>{this.rotate(false);this.northAligned=false})
    this.direction=new T.Vector3(1,-.85,-.4).normalize()
    this.sun=new T.DirectionalLight(0xfff8ee,3)
    this.scene.add(this.sun,new T.AmbientLight(0x92b5dc,.035))
  }
  async load(){
    const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(asset('models/tiangong.glb'))
    const model=gltf.scene
    model.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(model)
    if(bounds.isEmpty())throw Error('模型没有可显示的几何体')
    model.position.sub(bounds.getCenter(new T.Vector3())).multiplyScalar(.001)
    model.scale.setScalar(.001)
    // All rendered geometry and camera distances now use kilometres.
    this.radius=bounds.getBoundingSphere(new T.Sphere()).radius*.001
    this.scene.add(model)
    this.loaded=true
  }
  async open(){
    this.active=true
    this.controls.enabled=false
    this.rotate(false)
    this.space.keys.clear()
    this.space.leo.tag.hidden=true
    this.canvas.dataset.station='loading'
    this.onStatus?.('正在加载空间站模型…')
    try{
      this.pending??=this.load().catch(error=>{this.pending=null;throw error})
      await this.pending
      if(!this.active)return
      this.resize()
      this.reset()
      this.controls.enabled=true
      this.onStatus?.('正在计算轨道位置…')
    }catch(error){
      if(!this.active)return
      console.warn('空间站模型加载失败',error)
      this.canvas.dataset.station='error'
      this.onStatus?.('模型加载失败，请重试。',true)
    }
  }
  close(){
    this.active=false
    this.controls.enabled=false
    this.rotate(false)
    delete this.canvas.dataset.station
  }
  resize(){
    if(!this.loaded)return
    const {w,h,small}=this.space
    const previous=this.fit
    // Reserve the existing information card and navigation areas.
    const width=small?w*.88:w*.57,height=small?h*.29:h*.62
    this.fit=this.radius/Math.sin(T.MathUtils.degToRad(16))*h/Math.min(width,height)*.85
    this.camera.aspect=w/h
    this.camera.near=this.radius*.001
    this.camera.far=1e12
    const center=small?[.5,.29]:[.68,.44]
    this.camera.setViewOffset(w,h,(.5-center[0])*w,(.5-center[1])*h,w,h)
    this.camera.updateProjectionMatrix()
    this.controls.minDistance=this.radius*1.05
    this.controls.maxDistance=20000
    if(previous)this.camera.position.multiplyScalar(this.fit/previous)
    this.controls.update()
  }
  reset(){
    if(!this.loaded)return
    this.northAligned=false
    this.camera.fov=32
    this.camera.updateProjectionMatrix()
    this.controls.enableDamping=false
    this.controls.update()
    this.controls.target.set(0,0,0)
    this.camera.position.copy(this.direction).multiplyScalar(this.fit)
    this.controls.update()
    this.controls.enableDamping=true
  }
  rotate(value){
    this.controls.autoRotate=value
    this.onRotate?.(value)
  }
  zoom(delta){
    if(!this.loaded)return
    // Lens zoom changes Earth and station by the same magnification, without
    // moving either object or changing the observer's orbital position.
    const tangent=Math.tan(T.MathUtils.degToRad(this.camera.fov/2))*Math.exp(delta)
    this.camera.fov=T.MathUtils.clamp(T.MathUtils.radToDeg(2*Math.atan(tangent)),5,100)
    this.camera.updateProjectionMatrix()
  }
  prepare(dt){
    const s=this.space,leo=s.leo,omm=leo.frame?.detail?.omm
    if(omm&&this.omm!==omm){this.omm=omm;this.record=stationRecord(omm)}
    this.state=this.record?stationState(this.record,s.ms,s.items[399].rotation):null
    if(!this.loaded||!this.state){
      if(this.loaded){
        this.canvas.dataset.station='unavailable'
        delete this.canvas.dataset.altitude
        this.onStatus?.('当前时刻无有效轨道位置，请返回轨道面板切换到快照时间。')
      }
      return null
    }
    this.controls.update(dt)
    const {position,attitude,height,latitude,longitude}=this.state
    const cameraEarth=this.camera.position.clone().applyQuaternion(attitude).add(position)
    if(cameraEarth.length()<6379.137){
      cameraEarth.setLength(6379.137)
      this.camera.position.copy(cameraEarth.sub(position).applyQuaternion(attitude.clone().invert()))
      this.controls.update()
    }
    const sunFromEarth=s.items[399].pos.clone().negate()
    if(this.northAligned){
      const world=attitude.clone().multiply(this.camera.quaternion)
      this.camera.quaternion.copy(attitude.clone().invert().multiply(northUp(world)))
    }
    const light=sunlightFraction(position,sunFromEarth)
    this.sun.intensity=3*light
    this.sun.position.copy(sunFromEarth.sub(position).normalize().applyQuaternion(attitude.clone().invert()))
    this.canvas.dataset.station='ready'
    this.canvas.dataset.fieldOfView=String(this.camera.fov)
    const epoch=(this.record.jdsatepoch-2440587.5)*86400000
    this.canvas.dataset.orbitEpoch=String(epoch)
    const status=document.querySelector('#station-status')
    if(status)status.title=`SGP4 估算；轨道历元 ${new Date(epoch).toISOString()}；距历元 ${((s.ms-epoch)/3600000).toFixed(1)} 小时。LVLH 参考姿态不含实测姿态或太阳翼角度。`
    this.onStatus?.(`${height.toFixed(1)} km · ${(this.state.velocity.length()).toFixed(2)} km/s · LVLH 姿态近似${light===0?' · 地影中':''}`)
    this.canvas.dataset.altitude=height.toFixed(3)
    this.canvas.dataset.latitude=latitude.toFixed(8)
    this.canvas.dataset.longitude=longitude.toFixed(8)
    const offset=this.camera.position.clone().applyQuaternion(attitude)
    const pivot=s.items[399].pos.clone().add(position)
    return {pivot,dist:offset.length(),q:attitude.clone().multiply(this.camera.quaternion),center:s.small?[.5,.29]:[.68,.44]}
  }
  draw(){
    const {renderer}=this.space
    if(!this.loaded||!this.state)return
    // Same projection, kilometre distances and shared depth buffer as Earth.
    const mapping=renderer.toneMapping
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.render(this.scene,this.camera)
    renderer.toneMapping=mapping
  }
}
