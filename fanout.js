const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const local=!process.argv[2]
const root=local?'http://127.0.0.1:19286':new URL(process.argv[2]).origin
const child=local?spawn(process.execPath,['server.js'],{stdio:'inherit',env:{...process.env,TURSO_DATABASE_URL:'',TURSO_AUTH_TOKEN:'',TEST_CLOCK:'1',PORT:19286,DB_PATH:':memory:',GROQ_API_KEY:'',AI_KEY:'',ADMIN_EMAIL:''}}):null
const sockets=[]
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function get(path){
 const res=await fetch(root+'/api/'+path,{signal:AbortSignal.timeout(8000)})
 assert.equal(res.status,200)
 return res.json()
}
function stream(since){
 const ws=new WebSocket(root.replace(/^http/,'ws')+'/ws?matchId=demo&since='+since)
 const events=[]
 const opened=new Promise((resolve,reject)=>{
 ws.onopen=resolve
 ws.onerror=()=>reject(Error('WebSocket connection failed'))
 })
 ws.onmessage=e=>{
 const b=JSON.parse(e.data)
 if(b.type==='ball')events.push({seq:b.seq,sent:local?b.tick:b.sentAt,at:Number(process.hrtime.bigint())/1e6})
 }
 sockets.push(ws)
 return {ws,opened,events}
}
async function until(fn){
 const deadline=Date.now()+25000
 while(!fn()){
 assert.ok(Date.now()<deadline,'Delivery deadline exceeded')
 await sleep(25)
 }
}
async function run(){
 if(local)for(let i=0;i<50;i++){
 try{await get('health');break}catch{await sleep(100)}
 }
 assert.deepEqual(await get('health'),{status:'ok'})
 const head=async()=>(await get('matches')).matches.find(m=>m.id==='demo').last.seq
 const since=await head()
 const clients=Array.from({length:50},()=>stream(since))
 await Promise.all(clients.map(c=>c.opened))
 // A request returning sequence N started before N+1 was generated.
 // Use that local time to bound latency without trusting clock sync.
 const bounds=new Map()
 const first=await head()+(local?1:2)
 if(!local){
 const end=Date.now()+23000
 while(Date.now()<end){
 const started=Number(process.hrtime.bigint())/1e6
 const current=await head()
 bounds.set(current+1,started)
 if(current>=first+4)break
 await sleep(70)
 }
 }
 await until(()=>clients.every(c=>c.events.at(-1)?.seq>=first+4))
 const delays=[]
 for(const {events} of clients){
 events.forEach((e,i)=>assert.equal(e.seq,since+i+1))
 const live=events.filter(e=>e.seq>=first&&e.seq<first+5)
 assert.equal(live.length,5)
 for(const [i,e] of live.entries()){
 if(i)assert.ok(e.sent-live[i-1].sent<=3000,'Simulator interval exceeded 3 seconds')
 delays.push(e.at-(local?e.sent:bounds.get(e.seq)))
 }
 }
 const last=clients[0].events.at(-1).seq
 clients[0].ws.close()
 await until(()=>clients[1].events.at(-1).seq>=last+2)
 const reconnect=stream(last)
 await reconnect.opened
 await until(()=>reconnect.events.length>=3)
 const history=await get('matches/demo/balls?since='+last)
 assert.deepEqual(reconnect.events.slice(0,3).map(b=>b.seq),[last+1,last+2,last+3])
 assert.deepEqual(history.balls.slice(0,3).map(b=>b.seq),[last+1,last+2,last+3])
 delays.sort((a,b)=>a-b)
 console.log({root,measurement:local?'local':'remote upper bound',clients:50,deliveries:delays.length,minMs:delays[0],p95ms:delays[237],maxMs:delays.at(-1),replay:'ordered + live'})
 assert.ok(delays[0]>=0&&delays.at(-1)<1000,'Latency or clock skew outside threshold')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 sockets.forEach(ws=>ws.close())
 child?.kill()
})
