import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {json2satrec,sgp4,jday,eciToGeodetic,gstime} from 'satellite.js'
import {describe,elements} from '../src/leo-data.js'

const {published,rows}=JSON.parse(gunzipSync(readFileSync('public/leo.bin')))
const items=rows.map(describe)
test('LEO snapshot has unique catalog IDs, valid apogees and separate object classes',()=>{
  assert(rows.length>10000)
  assert.equal(new Set(items.map(it=>it.id)).size,items.length)
  assert(items.every(s=>s.apo<=2000 && s.apo>=s.per && s.per>=0 && Number.isFinite(s.epoch)))
  for(const type of ['station','active','starlink','china','debris','rocket','inactive','unknown']){
    assert(items.some(s=>s.type===type),type)
  }
  assert(items.every(s=>!s.active||s.kind==='PAY'))
})
test('SGP4 propagates both stations and a six-digit catalog number from the bundled elements',()=>{
  const date=new Date(published)
  for(const id of [25544,48274,items.find(s=>s.active&&s.id>99999).id]){
    const s=items.find(item=>item.id===id)
    const rec=json2satrec(elements(rows[s.i]))
    assert.equal(+rec.satnum,id)
    const t=(jday(date)-rec.jdsatepoch)*1440
    const {position:p,velocity:v}=sgp4(rec,t)
    const {height}=eciToGeodetic(p,gstime(date))
    assert(height>s.per-60&&height<s.apo+60)
    const speed=Math.hypot(v.x,v.y,v.z)
    assert(speed>6&&speed<9)
    const later=sgp4(rec,t+1/60).position
    assert(Math.abs(Math.hypot(later.x-p.x,later.y-p.y,later.z-p.z)-speed)<.01)
  }
})
