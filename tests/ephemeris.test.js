import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {Ephemeris,MIN,MAX,tdb,orientation,AU} from '../src/ephemeris.js'
import {bodies} from '../src/catalog.js'

const e=new Ephemeris(readFileSync('public/de440s.bin').buffer)
const ms=Date.UTC(2026,11,19)
test('JPL Horizons Saturn barycenter wrt Sun, geometric ICRF, 2461393.5 TDB',()=>{
  // Horizons API, COMMAND=6 CENTER=500@10 REF_PLANE=FRAME VEC_TABLE=2
  const s=e.state(6,(2461393.5-2451545)*86400)
  assert(s.pos.distanceTo(new Vector3(1367616070.892302,325390851.7530669,75501358.44786991))<.001)
  assert(s.vel.distanceTo(new Vector3(-2.790990806884955,8.614608610424121,3.678151721095687))<1e-9)
})
test('UTC to ephemeris time includes leap seconds',()=>{
  assert(Math.abs(tdb(ms)-(2461393.5-2451545)*86400-69.184)<.002)
})
test('all orbit samples fit the data window and intersect the body at the selected time',()=>{
  for(const time of [MIN,ms,MAX])for(const b of bodies){
    const t=tdb(time)
    const {pos,vel}=e.state(b.id,t)
    const numerical=e.state(b.id,t+10).pos.sub(e.state(b.id,t-10).pos).divideScalar(20)
    assert(numerical.distanceTo(vel)<1e-6)
    assert(pos.length()<31*AU)
    if(!b.days) continue
    const points=e.track(b,time,720)
    if(b.id===301)pos.sub(e.state(399,t).pos)
    assert(points[360].distanceTo(pos)<.001)
  }
})
test('rotation direction, angular rate and axis agree with the physical parameters',()=>{
  for(const b of bodies){
    const a=orientation(b.key,ms),c=orientation(b.key,ms+3600000)
    const v=new Vector3(1,0,0).applyQuaternion(a.rotation)
    const w=new Vector3(1,0,0).applyQuaternion(c.rotation)
    const rate=Math.atan2(v.clone().cross(w).dot(a.pole),v.dot(w))
    assert(Math.abs(rate*b.spin*24/(2*Math.PI)-1)<.005,b.key)
    assert(new Vector3(0,1,0).applyQuaternion(a.rotation).distanceTo(a.pole)<1e-10)
  }
})
test('lunar distance, orbit speed and Earth-facing hemisphere',()=>{
  const time=tdb(ms)
  const moon=e.state(301,time),earth=e.state(399,time)
  const nearSide=new Vector3(1,0,0).applyQuaternion(orientation('Moon',ms).rotation)
  const geo=moon.pos.sub(earth.pos)
  assert(geo.length()>350000 && geo.length()<410000)
  assert(nearSide.dot(geo.normalize())<-.97)
  const speed=moon.vel.distanceTo(earth.vel)
  assert(speed>.9&&speed<1.2)
})
