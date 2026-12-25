const version='krikbuzz-shell-v4'
const files=['/','/style.css','/stadium.svg','/voice.js','/scorecard.js','/scoreview.js','/pwa.js','/manifest.webmanifest','/icon192.png','/icon512.png']
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(version)
 await cache.addAll(files)
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('krikbuzz-shell-')&&name!==version)await caches.delete(name)
 await clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(event.request.method!=='GET'||url.origin!==location.origin||!files.includes(url.pathname))return
 event.respondWith((async()=>{
 const cache=await caches.open(version)
 try{
 const response=await fetch(event.request,{signal:AbortSignal.timeout(3500)})
 if(response.ok){await cache.put(url.pathname,response.clone());return response}
 }catch{}
 return await cache.match(url.pathname)||Response.error()
 })())
})
self.addEventListener('push',event=>{
 if(!event.data)return
 const {title,body,seq}=event.data.json()
 event.waitUntil(self.registration.showNotification(title,{body,icon:'/icon192.png',tag:'demo-wicket-'+seq}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
 const windows=await clients.matchAll({type:'window',includeUncontrolled:true})
 const tab=windows.find(w=>new URL(w.url).pathname==='/')
 if(!tab)return clients.openWindow('/#top')
 tab.postMessage('show-match')
 return tab.focus()
 })())
})
