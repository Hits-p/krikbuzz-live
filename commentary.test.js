const assert=require('node:assert/strict')
const narrate=require('./commentary')
global.fetch=()=>{throw Error('Unexpected network request')}
const patterns={0:/no runs|dot ball|scoreless|No run/,1:/single|one run|One run/,2:/two|Two/,4:/four|Four|boundary/,6:/six|Six|maximum/,W:/dismiss|out|wicket/,Wd:/wide/i,Nb:/no-ball/i}
const variants=new Map()
for(let seq=1;seq<=34560;seq++){
 const result=Object.keys(patterns)[seq%8]
 const ball={seq,result,team:'IND',score:84,wickets:3,batter:'Dev',bowler:'Sam',stats:{Dev:32},overs:'9.3',overRuns:7,legal:!['Wd','Nb'].includes(result),end:result==='W'&&seq%17===0}
 const line=narrate(ball)
 assert.deepEqual(line,narrate(ball))
 assert.equal(line.source,'local-trigram')
 assert.ok(line.commentary.includes(' — '))
 assert.match(line.commentary.split(' — ')[0],patterns[result])
 assert.doesNotMatch(line.commentary,/undefined|NaN|BAT|BOWL|SCORE|TOTAL|RUNS|TEAM|OV|\n/)
 if(ball.end)assert.match(line.commentary,/84\/3/)
 if(!variants.has(result))variants.set(result,new Set())
 variants.get(result).add(line.commentary)
}
for(const lines of variants.values())assert.ok(lines.size>=6)
console.log('34560 local commentaries passed across eight outcomes')
