const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {randomUUID}=require('node:crypto')
const {mkdtempSync,rmSync}=require('node:fs')
const {join}=require('node:path')
const assert=require('node:assert/strict')
const test=require('node:test')
const root='http://127.0.0.1:19407'
const match='/api/matches/demo/'
async function request(path,data,token,expected=200){
 const r=await fetch(root+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(4000)})
 assert.equal(r.status,expected,path)
 return r.json()
}
test('Production restart preserves the match and fan data',async t=>{
 const dir=mkdtempSync(join(require('node:os').tmpdir(),'krikbuzz-check-'))
 const fan={email:'fan@example.test',password:randomUUID(),name:'Reviewer'}
 const admin={email:'admin@example.test',password:randomUUID()}
 const env={...process.env,TURSO_DATABASE_URL:'',TURSO_AUTH_TOKEN:'',NODE_ENV:'production',DB_PATH:join(dir,'test.db'),PORT:19407,ADMIN_EMAIL:admin.email,ADMIN_PASSWORD:admin.password,GROQ_API_KEY:'',AI_KEY:''}
 let server
 async function stop(){
 if(server&&server.exitCode===null&&server.signalCode===null){
 const exited=once(server,'exit')
 server.kill()
 await exited
 }
 }
 t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true})})
 async function start(){
 server=spawn(process.execPath,['server.js'],{env,stdio:'inherit'})
 for(let i=0;i<60;i++){
 if(server.exitCode!==null)throw Error('Test server failed to start')
 try{if((await request('/api/health')).status==='ok')return}catch{}
 await new Promise(r=>setTimeout(r,100))
 }
 throw Error('No server response')
 }
 await start()
 const {token}=await request('/api/auth/signup',fan)
 const pick={innings:1,over:2,bucket:'6-10'}
 await request(match+'predictions',pick,token)
 await request(match+'chat',{text:'Nice shot!'},token)
 const key=await request(match+'push')
 const before=(await request('/api/matches')).matches[0].last
 await stop()
 await start()
 assert.equal((await request('/api/auth/login',fan)).user.name,fan.name)
 assert.deepEqual(await request(match+'push'),key)
 assert.equal((await request(match+'chat')).messages[0].text,'Nice shot!')
 assert.equal((await request(match+'balls?since='+before.seq)).balls[0].seq,before.seq+1)
 await request(match+'predictions',pick,token,409)
 const auth=await request('/api/auth/login',admin)
 let ball
 do{ball=await request(match+'simulate',{},auth.token)}while(ball.legalBalls<12&&!ball.end)
 assert.equal((await request(match+'leaderboard')).leaderboard[0].name,fan.name)
 const manifest=await request('/manifest.webmanifest')
 for(const path of ['/','/sw.js','/voice.js','/scorecard.js','/scoreview.js','/pwa.js','/style.css','/stadium.svg',...manifest.icons.map(i=>i.src)])assert.equal((await fetch(root+path)).status,200,path)
 for(const path of ['/.env','/match.db','/server.js','/.git/config'])await request(path,undefined,null,404)
})

