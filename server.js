const openDatabase=require('./database')
const {randomBytes,scrypt,timingSafeEqual,createHash}=require('node:crypto')
const derive=require('node:util').promisify(scrypt)
const {WebSocketServer}=require('ws')
const env=process.env
const db=openDatabase()
if(!env.TURSO_DATABASE_URL)db.exec('PRAGMA journal_mode=WAL')
db.exec(
 'CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email UNIQUE,name,salt,hash,role);'+
 'CREATE TABLE IF NOT EXISTS sessions(token PRIMARY KEY,uid,expires);'+
 'CREATE TABLE IF NOT EXISTS balls(seq INTEGER PRIMARY KEY,data);'+
 'CREATE TABLE IF NOT EXISTS picks(uid,innings,overNo,bucket,points,PRIMARY KEY(uid,innings,overNo));'+
 'CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY,uid,text,time);')
const sql=q=>db.prepare(q)
// A trigger keeps scoring atomic with the ball without extra cloud round trips.
db.exec(`CREATE TRIGGER IF NOT EXISTS settle_over AFTER INSERT ON balls
 WHEN json_extract(NEW.data,'$.end') OR
 (json_extract(NEW.data,'$.legal') AND json_extract(NEW.data,'$.legalBalls')%6=0)
 BEGIN
 UPDATE picks SET points=CASE abs(
   (CASE bucket WHEN '0-5' THEN 0 WHEN '6-10' THEN 1 ELSE 2 END) -
   (CASE WHEN json_extract(NEW.data,'$.overRuns')<=5 THEN 0
         WHEN json_extract(NEW.data,'$.overRuns')<=10 THEN 1 ELSE 2 END))
   WHEN 0 THEN 10 WHEN 1 THEN 3 ELSE 0 END
 WHERE innings=json_extract(NEW.data,'$.innings') AND overNo=json_extract(NEW.data,'$.over');
 DELETE FROM picks WHERE json_extract(NEW.data,'$.end')
 AND innings=json_extract(NEW.data,'$.innings') AND overNo>json_extract(NEW.data,'$.over');
 END;`)
const alerts=require('./push')(db)
const hub=new WebSocketServer({noServer:true,maxPayload:1024})
function send(c,event){
 if(c.bufferedAmount>1000000)return c.terminate()
 if(c.readyState===1)c.send(JSON.stringify(event))
}
function broadcast(event){
 for(const c of hub.clients){
 if(c.replaying&&event.type==='ball')continue
 send(c,event)
 }
}
// Fetch bounded pages and catch up to the moving head before switching to live.
const replayPage=sql('SELECT seq,data FROM balls WHERE seq>? ORDER BY seq LIMIT 64')
function replay(c,since){
 if(c.readyState!==1)return
 c.replaying=true
 if(c.bufferedAmount>256000)return setTimeout(()=>replay(c,since),30)
 const page=replayPage.all(since)
 for(const row of page)c.send(row.data)
 const cursor=page.at(-1)?.seq??since
 if(cursor<last.seq)setImmediate(()=>replay(c,cursor))
 else c.replaying=false
}
const buckets=['0-5','6-10','11+']
const board=()=>sql('SELECT uid,name,sum(points) points FROM picks JOIN users ON uid=id WHERE points IS NOT NULL GROUP BY uid ORDER BY points DESC,uid').all()
const history=since=>sql('SELECT data FROM balls WHERE seq>? ORDER BY seq').all(since).map(r=>JSON.parse(r.data))
let last=JSON.parse(sql('SELECT data FROM balls ORDER BY seq DESC LIMIT 1').get()?.data||'null')
if(last&&!last.deliveryCount)last.deliveryCount=sql("SELECT count(*) n FROM balls WHERE json_extract(data,'$.innings')=?").get(last.innings).n
function target(){
 if(!last)return {innings:1,over:1}
 return last.end||last.over===20?{innings:last.innings+1,over:1}:{innings:last.innings,over:last.over+1}
}
const groq=require('./groq')
const recaps=require('./recap').setupRecaps(db,broadcast,groq.summarize,()=>hub.clients.size>0)
const narrate=require('./commentary')
const cricket=require('./scorecard')
const players=[cricket.teams.IND,cricket.teams.AUS]
const insertBall='INSERT OR IGNORE INTO balls VALUES(?,?)'
const localInsert=sql(insertBall)
// One primary round trip. The trigger settles any predictions in this write.
async function persist(b){
 const data=JSON.stringify(b)
 if(!env.TURSO_DATABASE_URL)return localInsert.run(b.seq,data).changes
 const response=await fetch(env.TURSO_DATABASE_URL.replace('libsql:','https:')+'/v2/pipeline',{
 method:'POST',redirect:'error',signal:AbortSignal.timeout(4000),
 headers:{Authorization:'Bearer '+env.TURSO_AUTH_TOKEN,'Content-Type':'application/json'},
 body:JSON.stringify({requests:[{type:'execute',stmt:{sql:insertBall,args:[
 {type:'integer',value:String(b.seq)},{type:'text',value:data}
 ]}},{type:'close'}]})
 })
 if(!response.ok)throw Error('Cloud write failed')
 const count=(await response.json()).results[0].response?.result?.affected_row_count
 if(count!==0&&count!==1)throw Error('Cloud write not confirmed')
 return count
}
let inFlight
function deliver(){
 if(!inFlight)inFlight=deliverOne().finally(()=>{inFlight=null})
 return inFlight
}
async function deliverOne(){
 const p=last?.end?null:last
 const innings=p?.innings??(last?.innings||0)+1
 const side=(innings-1)%2
 const result=['0','0','1','1','1','2','4','4','6','W','Wd','Nb'][Math.floor(Math.random()*12)]
 const legal=!['Wd','Nb'].includes(result)
 const runs=legal?Number(result)||0:1
 const count=p?.legalBalls||0
 const over=Math.floor(count/6)+1
 const legalBalls=count+Number(legal)
 const wickets=(p?.wickets||0)+Number(result==='W')
 const score=(p?.score||0)+runs
 const overRuns=(p?.over===over?p.overRuns:0)+runs
 const end=wickets===10||legalBalls===120
 let strike=p?.strike??0, partner=p?.partner??1
 const batter=players[side][strike]
 const stats={...p?.stats}
 stats[batter]=(stats[batter]||0)+(legal?runs:0)
 if(result==='W')strike=wickets+1
 if(legal&&runs%2)[strike,partner]=[partner,strike]
 if(legal&&legalBalls%6===0)[strike,partner]=[partner,strike]
 const b={type:'ball',sentAt:Date.now(),seq:(last?.seq||0)+1,innings,deliveryCount:(p?.deliveryCount||0)+1,team:side?'AUS':'IND',over,legalBalls,legal,runs,result,
 score,wickets,overRuns,end,strike,partner,batter,bowler:cricket.bowlerFor(side?'AUS':'IND',over),stats,overs:Math.floor(legalBalls/6)+'.'+legalBalls%6,
 runRate:legalBalls?+(score*6/legalBalls).toFixed(2):0,
 commentary:batter+' · '+({W:'Out!',Wd:'Wide',Nb:'No ball',0:'Dot ball',1:'One run',4:'Four!',6:'Six!'}[result]||runs+' runs')}
 // Bounded local inference, no network or second database write.
 try { Object.assign(b,narrate(b)) } catch { b.source='scorecard' }
 if(env.TEST_CLOCK==='1')b.tick=Number(process.hrtime.bigint())/1e6
 const settle=end||(legal&&legalBalls%6===0)
 if(!await persist(b)){
 // During a rolling deploy the old process can still be writing.
 db.sync?.()
 for(const saved of history(b.seq-1)){last=saved;broadcast(saved)}
 return last
 }
 last=b
 broadcast(b)
 // Refresh before the next request can read the local scorecard.
 if(env.TURSO_DATABASE_URL)db.sync()
 if(b.result==='W')setImmediate(()=>alerts.wicket(b).catch(()=>console.warn('Wicket delivery failed')))
 if(end)recaps.enqueue(b)
 if(settle)broadcast({type:'board',leaderboard:board()})
 return b
}
const digest=t=>createHash('sha256').update(t).digest('hex')
const random=()=>randomBytes(32).toString('hex')
function check(ok,status,message){if(!ok)throw {status,message}}
async function auth(body,signup){
 const email=String(body.email||'').trim().toLowerCase(),name=String(body.name||'').trim()
 const password=body.password
 check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&typeof password==='string'&&password.length>=8,400,'Enter an email and at least 8 password characters')
 const lookup=()=>sql('SELECT * FROM users WHERE email=?').get(email)
 let u=lookup()
 const salt=u?.salt||random(),hash=await derive(password,salt,64)
 if(signup){
 check(email!==env.ADMIN_EMAIL?.toLowerCase()&&!lookup(),409,'Email unavailable')
 check(name&&name.length<=40,400,'Enter a display name up to 40 characters')
 sql("INSERT INTO users(email,name,salt,hash,role) VALUES(?,?,?,?,'fan')").run(email,name,salt,hash)
 u=lookup()
 }else check(u&&timingSafeEqual(hash,u.hash),401,'Invalid login')
 const token=random()
 sql('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),u.id,Date.now()+86400000)
 return {token,user:{id:u.id,email,name:u.name,role:u.role}}
}
const recent=()=>sql('SELECT name,text,time FROM chat JOIN users ON uid=users.id ORDER BY chat.id DESC LIMIT 50').all().reverse()
const attempts=new Map()
const recordings=new Map()
async function transcribe(req,uid){
 const mime=(req.headers['content-type']||'').split(';')[0]
 check(['audio/webm','audio/mp4','audio/ogg','audio/wav'].includes(mime),415,'Unsupported recording format')
 check(groq.status().ai,503,'Voice needs Groq. Type your question instead.')
 const times=(recordings.get(uid)||[]).filter(t=>Date.now()-t<60000)
 check(times.length<5,429,'Voice limit reached. Try again in a minute.')
 recordings.set(uid,[...times,Date.now()])
 let bytes=0
 const chunks=[]
 for await(const part of req){
 bytes+=part.length
 check(bytes<=1048576,413,'Recording too large')
 chunks.push(part)
 }
 check(bytes>0,400,'Empty recording')
 const text=await groq.transcribe(new Blob(chunks,{type:mime}))
 check(text,422,'No speech detected. Try again.')
 check(text.length<=250,422,'Please ask a shorter question.')
 return {text}
}
async function route(req,url,body){
 const path=url.pathname
 if(req.method==='GET'){
 if(path==='/api/health')return {status:'ok'}
 if(path==='/api/matches/demo/push')return {publicKey:alerts.publicKey}
 if(path==='/api/matches')return {serverTime:Date.now(),matches:[{id:'demo',last,next:target(),...groq.status()}]}
 if(path==='/api/matches/demo/summary')return {recap:recaps.latest()}
 if(path==='/api/matches/demo/scorecard')return cricket.scorecard(history(last.seq-last.deliveryCount))
 if(path==='/api/matches/demo/balls')return {balls:history(Number(url.searchParams.get('since'))||0)}
 if(path==='/api/matches/demo/leaderboard')return {leaderboard:board()}
 if(path==='/api/matches/demo/chat')return {messages:recent()}
 }
 check(req.method==='POST',404,'Unknown route')
 if(['/api/auth/signup','/api/auth/login'].includes(path))return auth(body,path.endsWith('signup'))
 check(path.startsWith('/api/matches/demo/'),404,'Unknown match')
 const u=sql('SELECT users.* FROM sessions JOIN users ON uid=id WHERE token=? AND expires>?').get(digest(req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]||''),Date.now())
 check(u,401,'Please sign in')
 switch(path.slice('/api/matches/demo/'.length)){
 case 'transcribe':return transcribe(req,u.id)
 case 'push':return alerts.subscribe(u.id,body)
 case 'simulate':check(u.role==='admin',403,'Admin only');return deliver()
 case 'predictions':{
 if(inFlight)await inFlight
 const {innings,over,bucket}=body,t=target()
 check(buckets.includes(bucket),400,'Unknown bucket')
 check(innings===t.innings&&over===t.over,409,'Over locked. Try the next over.')
 check(sql('INSERT OR IGNORE INTO picks VALUES(?,?,?,?,NULL)').run(u.id,innings,over,bucket).changes,409,'Already predicted')
 return {innings,over,bucket}
 }
 case 'chat':{
 const text=String(body.text||'').trim(),time=Date.now()
 check(text&&text.length<=300,400,'Enter 1–300 characters')
 const times=(attempts.get(u.id)||[]).filter(t=>time-t<10000)
 check(times.length<5,429,'Slow down. Limit is 5 per 10 seconds.')
 attempts.set(u.id,[...times,time])
 const verdict=await groq.moderate(text)
 check(verdict!=='UNAVAILABLE',503,'Moderation unavailable. Please try later.')
 check(verdict==='ALLOW',422,'Message blocked by moderation')
 sql('INSERT INTO chat(uid,text,time) VALUES(?,?,?)').run(u.id,text,time)
 const event={type:'chat',name:u.name,text,time}
 broadcast(event);return event
 }
 case 'ask':{
 check(typeof body.question==='string'&&body.question.trim()&&body.question.length<=250,400,'Enter 1–250 characters')
 const snapshot=last
 return groq.answer(body.question,snapshot,history(snapshot.seq-snapshot.deliveryCount))
 }
 default:check(false,404,'Unknown route')
 }
}
const assets=new Map([
 ['/sw.js',['sw.js','text/javascript']],
 ['/pwa.js',['pwa.js','text/javascript']],
 ['/manifest.webmanifest',['manifest.webmanifest','application/manifest+json']],
 ['/icon192.png',['icon192.png','image/png']],
 ['/icon512.png',['icon512.png','image/png']],
 ['/voice.js',['voice.js','text/javascript; charset=utf-8']],
 ['/scorecard.js',['scorecard.js','text/javascript; charset=utf-8']],
 ['/scoreview.js',['scoreview.js','text/javascript; charset=utf-8']],
 ['/',['index.html','text/html; charset=utf-8']],
 ['/style.css',['style.css','text/css']],
 ['/stadium.svg',['stadium.svg','image/svg+xml']]
])
const server=require('node:http').createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost')
 if(assets.has(url.pathname)){
 const [file,type]=assets.get(url.pathname)
 res.setHeader('Content-Type',type)
 return res.end(require('node:fs').readFileSync(file))
 }
 res.setHeader('Content-Type','application/json')
 res.setHeader('Cache-Control','no-store')
 if(url.pathname==='/api/matches/demo/transcribe'){
 return res.end(JSON.stringify(await route(req,url,{})))
 }
 let raw=''
 req.setEncoding('utf8')
 for await(const chunk of req){raw+=chunk;check(raw.length<=8192,413,'Too large')}
 res.end(JSON.stringify(await route(req,url,JSON.parse(raw||'{}')||{})))
 }catch(e){res.statusCode=e.status||(e instanceof SyntaxError?400:500);res.end(JSON.stringify({error:e.status?e.message:'Request failed'}))}
})
server.on('upgrade',(req,socket,head)=>{
 const url=new URL(req.url,'http://localhost')
 if(url.pathname!='/ws'||url.searchParams.get('matchId')!=='demo')return socket.destroy()
 hub.handleUpgrade(req,socket,head,c=>{
 c.on('error',()=>c.terminate())
 if(hub.clients.size===1)setImmediate(()=>{try{recaps.restore(last)}catch{console.warn('Recap refresh unavailable')}})
 replay(c,Number(url.searchParams.get('since'))||0)
 })
})
async function start(){
 if(env.ADMIN_EMAIL&&env.ADMIN_PASSWORD?.length>=12){
 const salt=random()
 sql("INSERT INTO users(email,name,salt,hash,role) VALUES(?,'Admin',?,?,'admin') ON CONFLICT(email) DO UPDATE SET salt=excluded.salt,hash=excluded.hash WHERE role='admin'").run(env.ADMIN_EMAIL.toLowerCase(),salt,await derive(env.ADMIN_PASSWORD,salt,64))
 }
 recaps.restore(last)
 await deliver()
 server.listen(env.PORT||3000,()=>{
 const tick=()=>deliver().catch(()=>console.warn('Delivery delayed, retrying next tick'))
 setInterval(tick,2500)
 })
}
start()
