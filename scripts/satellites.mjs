import {readFile,writeFile} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {catalog,compact,gpURL,catURL,describe} from '../src/leo-data.js'
async function download(url){
  const res=await fetch(url,{signal:AbortSignal.timeout(60000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  return [await res.text(),Date.parse(res.headers.get('last-modified'))]
}
const [gpPath,catPath,time]=process.argv.slice(2)
const [csv,published]=gpPath?[await readFile(gpPath,'utf8'),Date.parse(time)]:await download(gpURL)
const cat=catPath?await readFile(catPath,'utf8'):(await download(catURL))[0]
const data=compact(csv,catalog(cat),published)
await writeFile('public/leo.bin',gzipSync(JSON.stringify(data),{level:9}))
console.log(new Date(published).toISOString(),data.rows.length,'LEO objects')
const counts={}
for(const {type} of data.rows.map(describe))counts[type]=(counts[type]||0)+1
console.log(counts)
