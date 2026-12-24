const assert=require('node:assert/strict')
const test=require('node:test')
process.env.GROQ_API_KEY='test-placeholder'
const groq=require('./groq')
const ball={batter:'Dev',result:'4',score:14,team:'IND',stats:{Dev:10,Jay:4},overs:'1.3',overRuns:4}
const replies=['top','999','fours','BLOCK','ALLOW','uncertain',429,'ALLOW',429]
let calls=0
const models=[]
global.fetch=async (url,options)=>{
 calls++
 models.push(JSON.parse(options.body).model)
 assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
 const content=replies.shift()
 if(content===429)return new Response(null,{status:429})
 return Response.json({choices:[{message:{content}}]})
}
test('Groq grounded questions, moderation and quota failures',async()=>{
 const ask=async q=>(await groq.answer(q,ball,[ball])).answer
 assert.equal(await ask('Who leads the scoring?'),'Dev · 10 runs')
 assert.match(await ask('Tell me something else'),/can’t/)
 assert.equal(await ask('How many fours?'),'1 four.')
 assert.match(await ask('Who will win?'),/can’t/)
 assert.equal(await groq.moderate('some hostile text'),'BLOCK')
 assert.equal(await groq.moderate('Good game'),'ALLOW')
 assert.equal(await groq.moderate('ambiguous response'),'UNAVAILABLE')
 assert.equal(await groq.moderate('backup available'),'ALLOW')
 assert.equal(models.at(-2),'openai/gpt-oss-safeguard-20b')
 assert.equal(models.at(-1),'openai/gpt-oss-120b')
 assert.equal(await groq.moderate('backup throttled'),'UNAVAILABLE')
 assert.equal(await groq.moderate('both cooling down'),'UNAVAILABLE')
 assert.equal(groq.status().moderationState,'unavailable')
 assert.equal(await ask('Who leads the scoring?'),'Dev · 10 runs')
 assert.equal(groq.status().state,'online')
 assert.equal(calls,9)
})

test('Coalesce questions, refresh score, reserve recap capacity and enforce daily caps',async()=>{
 const clock=Date.now
 let now=clock()+86400001
 Date.now=()=>now
 try{
 const start=calls
 replies.push(429,'top')
 const q='Who is the top scorer?'
 const answers=await Promise.all(Array.from({length:50},()=>groq.answer(q,ball,[ball])))
 assert.equal(calls,start+2)
 assert.ok(answers.every(x=>x.answer==='Dev · 10 runs'))
 const updated=await groq.answer(q,{...ball,stats:{Dev:10,Jay:15}},[ball])
 assert.match(updated.answer,/Jay.*15 runs/)
 assert.equal(calls,start+2)
 const facts={batting:'Dev scored ten.',over:'Good over.',dots:'Dots.'}
 const raw=JSON.stringify({story:['batting','over'],keys:Object.keys(facts)})
 for(let i=0;i<65;i++){
   now+=61000
   replies.push(raw)
   const result=await groq.summarize('IND',facts)
   assert.equal(Boolean(result),i<60)
 }
 assert.equal(calls,start+62)
 assert.equal(groq.status().summaryState,'budget reserved')
 }finally{Date.now=clock}
})
