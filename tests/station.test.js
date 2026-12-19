import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3} from 'three'
import {elements} from '../src/leo-data.js'
import {orientation} from '../src/ephemeris.js'
import {stationRecord,stationState,sunlightFraction} from '../src/station-orbit.js'
const data=JSON.parse(gunzipSync(readFileSync('public/leo.bin')))
const record=stationRecord(elements(data.rows.find(r=>r[0]===48274)))
const ms=(record.jdsatepoch-2440587.5)*86400000
test('station state uses kilometre SGP4 position and an orthonormal orbital reference',()=>{
  const earth=orientation('Earth',ms).rotation
  const a=stationState(record,ms,earth),b=stationState(record,ms+1000,orientation('Earth',ms+1000).rotation)
  assert(a.height>300&&a.height<500)
  assert(a.position.length()>6700&&a.position.length()<6900)
  assert(Math.abs(a.position.distanceTo(b.position)-a.velocity.length())<.02)
  const forward=new Vector3(0,-1,0).applyQuaternion(a.attitude)
  const down=new Vector3(0,0,1).applyQuaternion(a.attitude)
  assert(Math.abs(forward.dot(a.position.clone().normalize()))<1e-12)
  assert(forward.dot(a.velocity.clone().normalize())>.999)
  assert(down.dot(a.position.clone().normalize())<-.999999)
  assert.equal(stationState(record,ms+15*86400000,earth),null)
})
test('sunlight respects Earth occultation rather than artificial studio lights',()=>{
  const sun=new Vector3(149597870,0,0)
  assert.equal(sunlightFraction(new Vector3(6778,0,0),sun),1)
  assert.equal(sunlightFraction(new Vector3(-6778,0,0),sun),0)
  assert.equal(sunlightFraction(new Vector3(0,6778,0),sun),1)
})
