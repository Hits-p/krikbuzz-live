function setupPwa(){
 const bell=$('alerts'),install=$('install'),hint=$('appHint')
 let prompt,registration,updated=0
 const savedKey='demo-innings-v1'
 function save(){
 if(!balls.length)return
 updated=Date.now()
 try{localStorage.setItem(savedKey,JSON.stringify({updated,balls}))}catch{hint.textContent='Storage full. Offline score unavailable.'}
 }
 function restore(){
 try{
 const snapshot=JSON.parse(localStorage.getItem(savedKey))
 if(snapshot?.balls?.length){
 updated=snapshot.updated
 snapshot.balls.forEach(add)
 render()
 selectTab('stats')
 }
 }catch{}
 }
 function connected(online){
 $('status').textContent=online?'● Connected':navigator.onLine?'Reconnecting…':'Offline'
 document.querySelector('.live').textContent=online?'● LIVE':'SAVED'
 $('offline').hidden=online
 $('offline').textContent=updated?'Last saved '+new Date(updated).toLocaleString()+' · Live features paused.':'Waiting for a connection to download the scorecard.'
 for(const id of ['options','chat','ask'])$(id).inert=!online
 }
 window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault();prompt=e;install.hidden=false
 })
 install.onclick=async()=>{
 if(prompt){await prompt.prompt();prompt=null;install.hidden=true}
 else hint.textContent='Open your browser menu and choose Install app or Add to Home Screen. On iPhone use Safari → Share → Add to Home Screen.'
 }
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)install.hidden=true
 window.addEventListener('appinstalled',()=>{install.hidden=true})
 const enabled=()=>Number(localStorage.wicketUntil)>Date.now()
 function label(){
 bell.textContent=enabled()?'Alerts on · Turn off':'Wicket alerts · 1h'
 bell.setAttribute('aria-pressed',enabled())
 }
 async function disable(){
 const sub=await registration?.pushManager.getSubscription()
 if(sub){
 const endpoint=sub.endpoint
 await sub.unsubscribe()
 if(session)await api(base+'push',{endpoint,off:true}).catch(()=>{})
 }
 localStorage.removeItem('wicketUntil')
 label()
 }
 label()
 setInterval(label,15000)
 window.addEventListener('storage',label)
 const supported='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window
 if('serviceWorker' in navigator){
 navigator.serviceWorker.addEventListener('message',event=>{if(event.data==='show-match')location.hash='top'})
 navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(async reg=>{
 registration=reg
 $('offlineReady').textContent='✓ Offline ready'
 if(supported&&enabled()&&!(await reg.pushManager.getSubscription())){localStorage.removeItem('wicketUntil');label()}
 }).catch(()=>{$('offlineReady').textContent='Offline setup unavailable'})
 }else $('offlineReady').textContent='Offline mode unsupported'
 bell.onclick=async()=>{
 if(!supported){hint.textContent='Push unavailable here. Try Chrome or Edge, or install to the iPhone Home Screen.';return}
 if(!registration){hint.textContent='Offline service is starting. Try again shortly.';return}
 if(!enabled()&&!session)return dialog.showModal()
 if(!navigator.onLine&&!enabled()){hint.textContent='Connect to enable alerts.';return}
 bell.disabled=true
 try{
 if(enabled()){await disable();hint.textContent='Wicket alerts off.';return}
 const permission=await Notification.requestPermission()
 if(permission!=='granted'){hint.textContent='Alerts off. Allow notifications in site settings to enable them.';return}
 const {publicKey}=await api(base+'push')
 const sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey})
 try{
 const result=await api(base+'push',sub.toJSON())
 localStorage.wicketUntil=result.expires
 hint.textContent='Demo wickets until '+new Date(result.expires).toLocaleTimeString()+'.'
 }catch(e){await sub.unsubscribe();throw e}
 }catch(e){hint.textContent='Could not change alerts. '+e.message}
 finally{bell.disabled=false;label()}
 }
 return {save,restore,connected,disable}
}
