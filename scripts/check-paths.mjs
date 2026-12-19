import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  for(const [mount,entry] of [['/',''],['/demo/solar/',''],['/site/apps/sun/','index.html']]){
    const page=await browser.newPage({reducedMotion:'reduce'})
    const base='http://localhost'+mount
    const errors=[],loaded=new Set()
    page.on('pageerror',err=>errors.push(err.message))
    page.on('requestfailed',req=>errors.push(req.url()))
    // Only this directory exists on the simulated host. Root-relative URLs fail.
    await page.route('**/*',async route=>{
      const url=route.request().url()
      if(!url.startsWith(base)){
        errors.push(url)
        return route.fulfill({status:404})
      }
      const path=url.slice(base.length)||'index.html'
      try {
        const buffer=await readFile(new URL('../dist/'+path,import.meta.url))
        const type={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',bin:'application/octet-stream'}[path.split('.').at(-1)]
        loaded.add(path)
        await route.fulfill({body:buffer,contentType:type})
      } catch {
        errors.push(path)
        await route.fulfill({status:404})
      }
    })
    await page.goto(base+entry,{waitUntil:'networkidle'})
    assert.deepEqual(errors,[])
    await page.waitForSelector('#loading',{state:'detached',timeout:8000})
    assert(!Array.from(loaded).some(file=>/leo\.bin|leo\.worker/.test(file)))
    assert.equal(page.workers().length,0)
    await page.click('[data-body="399"]')
    await page.waitForFunction(()=>document.querySelector('#leo-toggle')?.textContent.includes('·'),null,{timeout:10000})
    assert.equal(page.workers().length,1)
    assert(loaded.has('leo.bin'))
    assert(page.workers()[0].url().startsWith(base+'assets/leo.worker-'))
    await page.waitForLoadState('networkidle')
    await page.click('#details')
    await page.waitForSelector('#motion',{timeout:5000})
    assert.deepEqual(errors,[])
    for(const file of ['de440s.bin','maps/8k_saturn.jpg','maps/8k_earth_daymap.jpg','thumbs/8k_earth_daymap.jpg','maps/8k_stars_milky_way.jpg'])
      assert(loaded.has(file),file)
    console.log(mount+entry,loaded.size,'resources, Earth details OK')
    await page.close()
  }
} finally {
  await browser.close()
}
