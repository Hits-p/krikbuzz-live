const assert=require('node:assert/strict')
const test=require('node:test')
process.env.GROQ_API_KEY='test-placeholder'
process.env.COMMENTARY_MODE='cached'
const groq=require('./groq')
const ball={batter:'Dev',result:'4',score:14,team:'IND',stats:{Dev:10,Jay:4},overs:'1.3',overRuns:4}
const replies=['That races away!','top','999','fours','BLOCK','ALLOW','uncertain',429]
let calls=0
global.fetch=async (url,options)=>{
 calls++
 assert.equal(url,'https://api.groq.com/openai/v1/chat/completions')
 const content=replies.shift()
 if(content===429)return new Response(null,{status:429})
 return Response.json({choices:[{message:{content}}]})
}
test('Groq commentary, grounded questions, moderation and quota failures',async()=>{
 const reaction=await groq.narrate(ball)
 assert.match(reaction.commentary,/Dev · four/)
 assert.equal((await groq.narrate({...ball,batter:'Jay'})).source,'groq-cache')
 assert.equal(calls,1)
 const ask=async q=>(await groq.answer(q,ball,[ball])).answer
 assert.equal(await ask('Who leads the scoring?'),'Dev · 10 runs')
 assert.match(await ask('Tell me something else'),/can’t/)
 assert.equal(await ask('How many fours?'),'1 four.')
 assert.match(await ask('Who will win?'),/can’t/)
 assert.equal(await groq.moderate('some hostile text'),'BLOCK')
 assert.equal(await groq.moderate('Good game'),'ALLOW')
 assert.equal(await groq.moderate('ambiguous response'),'UNAVAILABLE')
 assert.equal(await groq.moderate('network error'),'UNAVAILABLE')
 assert.equal(groq.status().state,'rate limited')
 assert.equal(await groq.narrate({...ball,result:'6'}),null)
 assert.equal(calls,8)
})
