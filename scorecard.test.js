const assert=require('node:assert/strict')
const {scorecard,bowlerFor,teams}=require('./scorecard')
function play(results){
 let legalBalls=0,strike=0,partner=1,wickets=0
 return scorecard(results.map((result,index)=>{
 const legal=!['Wd','Nb'].includes(result)
 const over=Math.floor(legalBalls/6)+1
 const runs=legal?Number(result)||0:1
 const batter=teams.IND[strike]
 if(legal)legalBalls++
 if(result==='W')strike=++wickets+1
 if(legal&&runs%2)[strike,partner]=[partner,strike]
 if(legal&&legalBalls%6===0)[strike,partner]=[partner,strike]
 return {innings:1,team:'IND',seq:index+1,over,result,batter,bowler:bowlerFor('IND',over),legal,runs,end:wickets===10||legalBalls===120,strike}
 }))
}
const c=play(['Wd','Nb','4','1','W','6','0','0'])
assert.equal(c.score,13)
assert.equal(c.overs,'1.0')
assert.equal(c.batters[0].balls,3)
assert.equal(c.batters[0].sr,'166.67')
assert.equal(c.boundaries,10)
assert.equal(c.bowlers[0].economy,'13.00')
assert.equal(c.bowlers[0].wickets,1)
assert.equal(c.bowlers[0].dots,3)
assert.deepEqual(c.partnerships.map(p=>p.runs),[7,6])
assert.deepEqual(c.falls,[{batter:'Kabir',score:7,wicket:1,overs:'0.3'}])
const full=play(Array(120).fill('0'))
assert.equal(full.bowlers.length,5)
assert.ok(full.bowlers.every(b=>b.maidens===4&&b.overs==='4.0'))
assert.deepEqual(full.phases.map(p=>p.balls),[36,54,30])
assert.equal(play(Array(10).fill('W')).batters.length,11)
assert.equal(play(['Wd']).bowlers[0].economy,'—')
console.log('Scorecard fixtures passed')
