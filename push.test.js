const assert=require('node:assert/strict')
const test=require('node:test')
const {DatabaseSync}=require('node:sqlite')
const setup=require('./push')
const vm=require('node:vm')
const fs=require('node:fs')
const ball={seq:23,result:'W',batter:'Dev',team:'IND',overs:'3.4',score:32,wickets:2,bowler:'Leo'}
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/demo',keys:{auth:'A'.repeat(22),p256dh:'B'.repeat(87)}}
test('Push only for wickets, opt-out, expiry and stale endpoints',async()=>{
 const db=new DatabaseSync(':memory:')
 const sent=[]
 const hub=setup(db,async(_,msg,options)=>sent.push([JSON.parse(msg),options.TTL]))
 assert.equal(setup(db).publicKey,hub.publicKey)
 assert.throws(()=>hub.subscribe(1,{...sub,endpoint:'http://localhost:3000'}))
 hub.subscribe(1,sub)
 hub.subscribe(1,sub)
 await hub.wicket({...ball,result:'4'})
 assert.equal(sent.length,0)
 await hub.wicket(ball)
 assert.equal(sent.length,1)
 assert.equal(sent[0][0].title,'Wicket! IND 32/2')
 assert.match(sent[0][0].body,/Dev out · Leo/)
 assert.equal(sent[0][1],45)
 hub.subscribe(1,{...sub,off:true})
 await hub.wicket(ball)
 hub.subscribe(1,sub)
 db.exec('UPDATE subscriptions SET expires=1')
 await hub.wicket(ball)
 assert.equal(sent.length,1)
 const stale=setup(db,async()=>{throw {statusCode:410}})
 stale.subscribe(1,sub)
 await stale.wicket(ball)
 assert.equal(db.prepare('SELECT count(*) n FROM subscriptions').get().n,0)
 db.close()
})
test('Service worker displays the event and focuses the match on click',async()=>{
 const events={}
 let shown,opened
 const self={addEventListener:(key,fn)=>events[key]=fn,registration:{showNotification:(...args)=>shown=args}}
 vm.runInNewContext(fs.readFileSync('sw.js','utf8'),{self,clients:{matchAll:async()=>[],openWindow:url=>opened=url}})
 let pending
 const waitUntil=p=>pending=p
 events.push({data:{json:()=>({title:'Wicket!',body:'Dev out',seq:23})},waitUntil})
 await pending
 assert.equal(shown[1].tag,'demo-wicket-23')
 events.notificationclick({notification:{close(){}},waitUntil})
 await pending
 assert.equal(opened,'/#top')
})
