const assert=require('node:assert/strict')
const test=require('node:test')
process.env.GROQ_API_KEY='test-placeholder'
const groq=require('./groq')
const ball={batter:'Dev',result:'4',score:14,team:'IND',stats:{Dev:10,Jay:4},overs:'1.3',overRuns:4}
const replies=['top','999','fours','BLOCK','ALLOW','uncertain',429,'ALLOW',429,'top']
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
 assert.equal(calls,10)
})
