const webpush=require('web-push')
function setupPush(db,send=webpush.sendNotification.bind(webpush)){
 db.exec('CREATE TABLE IF NOT EXISTS pushKeys(id INTEGER PRIMARY KEY, data TEXT); CREATE TABLE IF NOT EXISTS subscriptions(endpoint TEXT PRIMARY KEY,uid INTEGER,data TEXT,expires INTEGER)')
 db.prepare('INSERT OR IGNORE INTO pushKeys VALUES(1,?)').run(JSON.stringify(webpush.generateVAPIDKeys()))
 const keys=JSON.parse(db.prepare('SELECT data FROM pushKeys WHERE id=1').get().data)
 const subject=process.env.VAPID_SUBJECT||'https://krikbuzz.example.com'
 const remove=db.prepare('DELETE FROM subscriptions WHERE endpoint=? AND uid=?')
 const clean=db.prepare('DELETE FROM subscriptions WHERE expires<=?')
 function subscribe(uid,body){
 let url
 try{url=new URL(body.endpoint)}catch{}
 const valid=url&&url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&
 (['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com','web.push.apple.com'].includes(url.hostname)||url.hostname.endsWith('.push.apple.com')||url.hostname.endsWith('.notify.windows.com'))
 if(!valid)throw {status:400,message:'Unsupported push service'}
 if(body.off){remove.run(url.href,uid);return {expires:0}}
 const {auth,p256dh}=body.keys||{}
 if(!/^[a-zA-Z0-9_-]{22}$/.test(auth)||!/^[a-zA-Z0-9_-]{87}$/.test(p256dh))throw {status:400,message:'Invalid push subscription'}
 clean.run(Date.now())
 const expires=Date.now()+3600000
 const data=JSON.stringify({endpoint:url.href,keys:{auth,p256dh}})
 if(db.prepare('SELECT count(*) n FROM subscriptions WHERE uid=? AND endpoint<>?').get(uid,url.href).n>=4)throw {status:429,message:'Device limit reached'}
 db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?)').run(url.href,uid,data,expires)
 return {expires}
 }
 async function wicket(b){
 if(b.result!=='W')return
 clean.run(Date.now())
 const payload=JSON.stringify({seq:b.seq,title:'Wicket! '+b.team+' '+b.score+'/'+b.wickets,
 body:b.batter+' out · '+b.bowler+' takes the wicket at '+b.overs+' overs.'})
 const rows=db.prepare('SELECT * FROM subscriptions').all()
 for(let i=0;i<rows.length;i+=8){
 await Promise.all(rows.slice(i,i+8).map(async row=>{
 try{await send(JSON.parse(row.data),payload,{TTL:45,timeout:5000,vapidDetails:{subject,...keys}})}
 catch(e){
 if([404,410].includes(e.statusCode))remove.run(row.endpoint,row.uid)
 else console.warn('Push delivery unavailable',e.statusCode||'network')
 }
 }))
 }
 }
 return {publicKey:keys.publicKey,subscribe,wicket}
}
module.exports=setupPush
