// node scripts/extract.mjs de440s.bsp
// NASA/JPL DAF/SPK, little-endian type 2 segments. Keep full double precision.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const file = readFileSync(process.argv[2])
assert.equal(file.toString('ascii',0,7),'DAF/SPK')
assert.equal(file.toString('ascii',88,96),'LTL-IEEE')
const start = (file.readInt32LE(76)-1)*1024
const records = []
// Extra coverage on either side for orbit tracks, including the Sun's own motion.
const margins = {1:1,2:1,3:1,4:2,5:7,6:16,7:44,8:84,10:84,301:1,399:1}
const seconds = year => (Date.UTC(year,0)-Date.UTC(2000,0,1,12))/1000
for (let i=0;i<file.readDoubleLE(start+16);i++) {
  const p=start+24+i*40+16
  const [id,center,frame,type,first,last]=new Int32Array(file.buffer,file.byteOffset+p,6)
  const extra=margins[id]
  if(!extra) continue
  assert.equal(frame,1)
  assert.equal(type,2)
  assert.equal(center,id>=300?3:0)
  const [initial,interval,length,count]=new Float64Array(file.buffer,file.byteOffset+(last-4)*8,4)
  const a=Math.floor((seconds(1990-extra)-initial)/interval)
  const b=Math.ceil((seconds(2061+extra)-initial)/interval)
  assert(a>=0 && b<=count)
  records.push(Buffer.from(new Float64Array([id,length,b-a]).buffer),
    file.subarray((first-1+a*length)*8,(first-1+b*length)*8))
}
assert.equal(records.length,22)
writeFileSync('public/de440s.bin',Buffer.concat(records))
