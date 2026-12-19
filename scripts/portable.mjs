import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
const read=path=>readFileSync('dist/'+path,'utf8')
const encode=path=>{
  const mime={svg:'image/svg+xml',jpg:'image/jpeg',png:'image/png',bin:'application/octet-stream'}[path.split('.').pop()]
  return 'data:'+mime+';base64,'+readFileSync('dist/'+path).toString('base64')
}
const files={'de440s.bin':encode('de440s.bin')}
for(const dir of ['maps','thumbs']){
  for(const name of readdirSync('dist/'+dir)){
    if(!name.startsWith('.'))files[dir+'/'+name]=encode(dir+'/'+name)
  }
}
const html=read('index.html')
  .replace('</body>',()=>'<template id="licenses">'+read('NOTICE.txt').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body>')
  .replaceAll('./logo.svg',encode('logo.svg'))
  .replace(/<link rel="preload"[^>]*>/g,'')
  .replace(/<link rel="stylesheet" crossorigin href="\/?([^"]+)">/,(_,file)=>'<style>'+read(file)+'</style>')
  .replace(/<script type="module" crossorigin src="\/?([^"]+)"><\/script>/,(_,file)=>
    '<script>window.solarFiles='+JSON.stringify(files)+'</script><script type="module">'+
    read(file).replaceAll('</script','<\\/script')+'</script>')
if(html.includes('crossorigin src=')||!html.includes('window.solarFiles=')) throw Error('Unexpected build layout')
writeFileSync('太阳系漫游.html',html)
