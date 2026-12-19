import {json2satrec,sgp4,gstime,jday,eciToGeodetic} from 'satellite.js'
import {catalog,compact,describe,elements,gpURL,catURL,day} from './leo-data.js'

let data,items,records,active,selection,lastOrbit
const cacheKey='solar-leo-v1'
const cacheURL='https://api.satellitedata.dev/v1/gp-current'
const maxAge=14*day

function activate(next){
  data=next
  items=data.rows.map((row,i)=>({...describe(row,i),inc:row[6]}))
  // Initialise SGP4 lazily per object, only for the requested layer.
  records=new Array(items.length)
  lastOrbit=null
  postMessage({kind:'catalog',published:data.published,items})
}

async function load(buffer){
  const decoded=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
  let initial=await new Response(decoded).json()
  try {
    const cached=await (await caches.open(cacheKey)).match(cacheURL)
    if(cached){
      const recent=await cached.json()
      if(recent.published>initial.published) initial=recent
    }
  } catch { /* file:// or non-secure origin */ }
  activate(initial)
}

async function refresh(){
  if(Date.now()-data.published<day)return
  try{
    const request=async url=>{
      const res=await fetch(url,{signal:AbortSignal.timeout(30000),referrerPolicy:'no-referrer'})
      if(!res.ok)throw Error(res.status)
      return res
    }
    const gp=await request(gpURL)
    const published=Date.parse(gp.headers.get('last-modified'))
    if(!(published>data.published))return
    const csv=await gp.text()
    let meta
    try{meta=catalog(await (await request(catURL)).text())}
    catch{meta=new Map(data.rows.map(r=>[r[0],r.slice(15)]))}
    const next=compact(csv,meta,published)
    activate(next)
    try{
      const body=Response.json(next)
      const saved=body.clone()
      const compressed=body.body.pipeThrough(new CompressionStream('gzip'))
      const buffer=await new Response(compressed).arrayBuffer()
      postMessage({kind:'snapshot',buffer},[buffer])
      await (await caches.open(cacheKey)).put(cacheURL,saved)
    }catch{}
  }catch{postMessage({kind:'offline'})}
}

function state(i,jd){
  const rec=records[i]??=json2satrec(elements(data.rows[i]))
  const result=sgp4(rec,(jd-rec.jdsatepoch)*1440)
  return result&&Number.isFinite(result.position.x+result.position.y+result.position.z)?result:null
}

function orbit(i,ms,gmst){
  const period=86400000/items[i].motion,track=[],ground=[]
  for(let n=-96;n<=96;n++){
    const date=new Date(ms+n*period/192)
    const pv=state(i,jday(date))
    if(!pv)return null
    const {x,y,z}=pv.position
    track.push(x,y,z)
    const theta=gstime(date)-gmst,cs=Math.cos(theta),sn=Math.sin(theta)
    // Rotate the subsatellite point back to Earth at the reference time.
    const geo=eciToGeodetic(pv.position,gstime(date))
    const cos=Math.cos(geo.latitude),sin=Math.sin(geo.latitude)
    const N=6378.137/Math.sqrt(1-.00669437999*sin*sin)
    const h=(N+10)*cos/Math.hypot(x,y)
    ground.push((x*cs+y*sn)*h,(y*cs-x*sn)*h,(N*(1-.00669437999)+10)*sin)
  }
  return {track,ground,gmst}
}

function frame({ms,indices,selected,version}){
  if(indices)active=indices
  const date=new Date(ms),jd=jday(date),gmst=gstime(date)
  const positions=new Float32Array(active.length*3),velocities=new Float32Array(active.length*3)
  let detail=null,paths
  for(let k=0;k<active.length;k++){
    const i=active[k],s=items[i]
    if(!s||Math.abs(ms-s.epoch)>maxAge || (s.launch&&ms<Date.parse(s.launch)))continue
    const pv=state(i,jd)
    if(!pv)continue
    const p=pv.position,v=pv.velocity
    positions[k*3]=p.x; positions[k*3+1]=p.y; positions[k*3+2]=p.z
    velocities[k*3]=v.x; velocities[k*3+1]=v.y; velocities[k*3+2]=v.z
    if(i===selected){
      detail={...eciToGeodetic(p,gmst),speed:Math.hypot(v.x,v.y,v.z),omm:elements(data.rows[i])}
      if(selection!==i||lastOrbit==null||Math.abs(ms-lastOrbit)>60000){
        paths=orbit(i,ms,gmst)
        lastOrbit=ms
      }
    }
  }
  if(!detail)lastOrbit=null
  selection=selected
  postMessage({kind:'frame',positions,velocities,ms,gmst,version,detail,paths},[positions.buffer,velocities.buffer])
}

self.onmessage=async ({data:msg})=>{
  try{
    if(msg.kind==='load')await load(msg.buffer)
    else if(msg.kind==='refresh')await refresh()
    else if(msg.kind==='frame')frame(msg)
  }catch(e){postMessage({kind:'error',message:String(e)})}
}
