// The simulator uses the same five-over rotation for each fielding side.
const cricket=(()=>{
 const teams={
 IND:['Arjun','Kabir','Dev','Yash','Ishan','Raj','Jay','Ravi','Om','Adi','Aman'],
 AUS:['Noah','Finn','Jack','Sam','Ben','Liam','Will','Leo','Max','Tom','Alex']
 }
 const bowlerFor=(team,over)=>teams[team==='IND'?'AUS':'IND'][10-(over-1)%5]
 const overs=n=>Math.floor(n/6)+'.'+n%6
 const rate=(n,d)=>d?(n/d).toFixed(2):'—'
 function scorecard(balls){
 const last=balls.at(-1)
 if(!last)return null
 const order=teams[last.team]
 const batting={},bowling={},byOver={},falls=[],partnerships=[]
 const phases=['Powerplay · 1–6','Middle · 7–15','Death · 16–20'].map(name=>({name,runs:0,balls:0,wickets:0}))
 const ensure=name=>batting[name]??={name,runs:0,balls:0,fours:0,sixes:0,out:null}
 let pair=order.slice(0,2),stand=null,wd=0,nb=0,dots=0,legal=0,score=0
 for(const b of balls){
 if(b.innings!==last.innings)continue
 const name=b.bowler||bowlerFor(b.team,b.over)
 const bat=ensure(b.batter)
 const bowl=bowling[name]??={name,runs:0,balls:0,wickets:0,dots:0,maidens:0,wd:0,nb:0}
 const over=byOver[b.over]??={over:b.over,bowler:name,runs:0,balls:0,wickets:0}
 const phase=phases[b.over<=6?0:b.over<=15?1:2]
 if(!stand){
 pair.forEach(ensure)
 stand={pair:pair.join(' & '),runs:0,balls:0}
 partnerships.push(stand)
 }
 for(const bucket of [stand,over,phase,bowl]){
 bucket.runs+=b.runs
 if(b.legal)bucket.balls++
 }
 score+=b.runs
 if(b.legal)legal++
 if(b.result==='Wd'){wd++;bowl.wd++}
 if(b.result==='Nb'){nb++;bowl.nb++}
 if(b.result!=='Wd')bat.balls++
 if(b.legal)bat.runs+=b.runs
 if(b.result==='4')bat.fours++
 if(b.result==='6')bat.sixes++
 if(b.legal&&!b.runs){bowl.dots++;dots++}
 if(b.result==='W'){
 bat.out=name
 bowl.wickets++;phase.wickets++;over.wickets++
 falls.push({batter:b.batter,score,wicket:falls.length+1,overs:overs(legal)})
 if(falls.length<10)pair=pair.map(p=>p===b.batter?order[falls.length+1]:p)
 stand=null
 }
 if(over.balls===6&&!over.runs)bowl.maidens++
 }
 if(!last.end)pair.forEach(ensure)
 const batters=order.filter(n=>batting[n]).map(n=>({...batting[n],sr:rate(batting[n].runs*100,batting[n].balls)}))
 const bowlers=Object.values(bowling).map(b=>({...b,overs:overs(b.balls),economy:rate(b.runs*6,b.balls)}))
 const boundaries=batters.reduce((sum,b)=>sum+4*b.fours+6*b.sixes,0)
 return {innings:last.innings,team:last.team,seq:last.seq,score,overs:overs(legal),wickets:falls.length,
 striker:last.end?null:order[last.strike],batters,bowlers,wd,nb,falls,partnerships,
 phases,byOver:Object.values(byOver),dots,legal,boundaries,
 waiting:order.filter(n=>!batting[n]),inferred:balls.some(b=>b.innings===last.innings&&!b.bowler)}
 }
 return {teams,bowlerFor,overs,rate,scorecard}
})()
if(typeof module!=='undefined')module.exports=cricket
