const version='branchroom-v2'
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['/','/style.css','/app.js','/calc.js','/assistant.js','/logo.svg'])).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET' && new URL(e.request.url).origin===location.origin)
  e.respondWith(fetch(e.request).catch(()=>caches.open(version).then(c=>c.match(e.request))))
})
