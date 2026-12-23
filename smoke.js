const assert=require('node:assert/strict')
const port=19283
const admin={email:'admin@example.test',password:'test-admin-only'}
const child=require('node:child_process').spawn(process.execPath,['server.js'],{stdio:'inherit',env:{...process.env,PORT:port,DB_PATH:':memory:',AI_KEY:'',GROQ_API_KEY:'',ADMIN_EMAIL:admin.email,ADMIN_PASSWORD:admin.password}})
const root='http://127.0.0.1:'+port
const match='matches/demo/'
async function api(path,data,token,status=200){
 const r=await fetch(root+'/api/'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token},body:JSON.stringify(data)})
 const json=await r.json()
 assert.equal(r.status,status,path+JSON.stringify(json))
 return json
}
async function run(){
 for(let n=0;n<30;n++){
 try{await api('health');break}catch{await new Promise(r=>setTimeout(r,100))}
 }
 const f=(await api('auth/signup',{email:'fan@example.test',password:'password123',name:'Fan',role:'admin'})).token
 const a=(await api('auth/login',admin)).token
 await api(match+'simulate',{},f,403)
 const p={innings:1,over:2,bucket:'11+'}
 await api(match+'predictions',p,f)
 await api(match+'predictions',p,f,409)
 const card=await api(match+'scorecard')
 assert.equal(card.score,card.batters.reduce((s,b)=>s+b.runs,card.wd+card.nb))
 assert.equal(card.score,card.bowlers.reduce((s,b)=>s+b.runs,0))
 assert.equal(card.inferred,false)
 let b
 do{b=await api(match+'simulate',{},a)}while(b.legalBalls<12&&!b.end)
 assert.equal((await api(match+'leaderboard')).leaderboard[0].points,b.overRuns>=11?10:b.overRuns>=6?3:0)
 await api(match+'predictions',p,f,409)
 await api(match+'chat',{text:'idiot'},f,422)
 for(let i=0;i<4;i++)await api(match+'chat',{text:'Hello'},f)
 await api(match+'chat',{text:'Hello'},f,429)
 assert.match((await api(match+'ask',{question:'Who is the top scorer?'},f)).answer,/runs/)
 const since=b.seq-2
 assert.equal((await api(match+'balls?since='+since)).balls[0].seq,since+1)
 await Promise.all([1,2].map(()=>new Promise((resolve,reject)=>{
 const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws?matchId=demo&since='+since)
 const timeout=setTimeout(()=>reject(Error('Replay timeout')),6000)
 let seq=since
 ws.onmessage=e=>{
 const event=JSON.parse(e.data)
 if(event.type!=='ball')return
 assert.equal(event.seq,++seq)
 if(seq>b.seq){clearTimeout(timeout);ws.close();resolve()}
 }
 })))
 console.log('API, scoring, chat and two replay streams passed')
}
run().finally(()=>child.kill())

