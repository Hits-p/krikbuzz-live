const cricket=require('./scorecard')
const best=(rows,key)=>rows.reduce((a,b)=>a[key]>=b[key]?a:b)

function buildRecap(balls){
 const c=cricket.scorecard(balls)
 const batter=best(c.batters,'runs')
 const bowler=best(c.bowlers,'wickets')
 const stand=best(c.partnerships,'runs')
 const over=best(c.byOver,'runs')
 const facts={
 batting:batter.name+' scored '+batter.runs+' off '+batter.balls+' balls.',
 partnership:stand.pair+' added '+stand.runs+' off '+stand.balls+' balls.',
 over:'Over '+over.over+' yielded '+over.runs+' runs.',
 boundaries:'Boundaries accounted for '+c.boundaries+' of '+c.score+' runs.',
 dots:'The fielding side delivered '+c.dots+' dot balls.'
 }
 if(bowler.wickets&&!c.inferred)facts.bowling=bowler.name+' took '+bowler.wickets+' for '+bowler.runs+' in '+bowler.overs+' overs.'
 const score=c.team+' '+c.score+'/'+c.wickets+' ('+c.overs+' ov)'
 const fallback={innings:c.innings,score,source:'scorecard',
 summary:c.team+(c.wickets===10?' were bowled out':' finished their innings')+' with '+c.score+' runs. '+(c.wd+c.nb)+' came from extras.',
 highlights:[facts.batting,facts.bowling||facts.partnership,facts.over]}
 return {facts,fallback}
}

function validateRecap(raw,{facts,fallback}){
 try{
 const {keys,story}=JSON.parse(raw)
 if(!Array.isArray(story)||story.length!==2||new Set(story).size!==2||
 !story.every(k=>typeof k==='string'&&Object.hasOwn(facts,k)))return fallback
 if(!Array.isArray(keys)||keys.length!==3||new Set(keys).size!==3||
 !keys.every(k=>typeof k==='string'&&Object.hasOwn(facts,k)))return fallback
 return {...fallback,summary:story.map(k=>facts[k]).join(' '),source:'groq',highlights:keys.map(k=>facts[k])}
 }catch{return fallback}
}

function setupRecaps(db,broadcast,generate,watching=()=>true){
 let attempted=0
 db.exec('CREATE TABLE IF NOT EXISTS recaps(innings INTEGER PRIMARY KEY,data TEXT NOT NULL)')
 const latest=()=>JSON.parse(db.prepare('SELECT data FROM recaps ORDER BY innings DESC LIMIT 1').get()?.data||'null')
 function save(recap){
 db.prepare('INSERT OR REPLACE INTO recaps VALUES(?,?)').run(recap.innings,JSON.stringify(recap))
 broadcast({type:'recap',recap})
 }
 async function publish(end){
 const rows=db.prepare('SELECT data FROM balls WHERE seq BETWEEN ? AND ? ORDER BY seq').all(end.seq-end.deliveryCount+1,end.seq)
 const input=buildRecap(rows.map(row=>JSON.parse(row.data)))
 if(latest()?.innings!==end.innings)save(input.fallback)
 if(!watching()||attempted>=end.innings)return
 attempted=end.innings
 const raw=await generate(input.fallback.score,input.facts)
 const result=validateRecap(raw,input)
 if(result.source==='groq')save(result)
 }
 function enqueue(end){
 setImmediate(()=>publish(end).catch(()=>console.warn('Innings recap unavailable',end.innings)))
 }
 function restore(last){
 if(!last)return
 const seq=last.end?last.seq:last.seq-last.deliveryCount
 if(!seq)return
 const end=JSON.parse(db.prepare('SELECT data FROM balls WHERE seq=?').get(seq).data)
 const previous=latest()
 if(attempted>=end.innings||(previous?.innings===end.innings&&previous.source==='groq'))return
 if(!end.deliveryCount)end.deliveryCount=db.prepare("SELECT count(*) n FROM balls WHERE json_extract(data,'$.innings')=?").get(end.innings).n
 enqueue(end)
 }
 return {latest,enqueue,restore}
}
module.exports={buildRecap,validateRecap,setupRecaps}
