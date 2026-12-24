const test=require('node:test')
const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const {setupRecaps,buildRecap,validateRecap}=require('./recap')
const balls=Array.from({length:120},(_,i)=>({innings:1,team:'IND',over:Math.floor(i/6)+1,
 seq:i+1,deliveryCount:i+1,batter:'Dev',bowler:'Leo',legal:true,result:'2',runs:2,end:i===119}))
const input=buildRecap(balls)
const keys=['partnership','over','batting']
const story=['batting','partnership']
test('Malformed or unsupported highlights always fall back to three scorecard facts',()=>{
 for(const raw of ['',JSON.stringify({keys,summary:'Dev made 600 runs'}),JSON.stringify({story,keys:['over','over','dots']}),JSON.stringify({story,keys:['over','dots','invented']})]){
 const result=validateRecap(raw,input)
 assert.equal(result.source,'scorecard')
 assert.equal(result.highlights.length,3)
 }
})
test('Publish before AI resolves and restore on restart',async()=>{
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE balls(seq INTEGER PRIMARY KEY,data)')
 for(const b of balls)db.prepare('INSERT INTO balls VALUES(?,?)').run(b.seq,JSON.stringify(b))
 const events=[]
 let watching=false,calls=0,resolve
 const pending=new Promise(r=>resolve=r)
 const service=setupRecaps(db,event=>events.push(event),()=>{calls++;return pending},()=>watching)
 const tick=()=>new Promise(r=>setImmediate(r))
 assert.equal(service.latest(),null)
 service.enqueue(balls.at(-1))
 await tick()
 assert.equal(events[0].recap.source,'scorecard')
 assert.equal(events[0].recap.score,'IND 240/0 (20.0 ov)')
 assert.equal(calls,0)
 watching=true
 service.restore(balls.at(-1))
 service.restore(balls.at(-1))
 await tick()
 assert.equal(calls,1)
 resolve(JSON.stringify({story,keys}))
 await tick()
 assert.equal(events[1].recap.source,'groq')
 assert.equal(service.latest().summary,story.map(k=>input.facts[k]).join(' '))
 assert.deepEqual(service.latest().highlights,keys.map(k=>input.facts[k]))
 service.restore({seq:121,deliveryCount:1})
 await tick()
 assert.equal(events.length,2)
 db.close()
})
