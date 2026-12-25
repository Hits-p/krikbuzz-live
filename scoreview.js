function renderCard(c){
 const el=(tag,value,cls)=>node(tag,value,cls)
 function table(title,columns,rows){
 const box=el('table','')
 const caption=el('caption',title)
 box.append(caption)
 const head=box.createTHead().insertRow()
 for(const label of columns){
 const cell=el('th',label)
 const meaning={R:'Runs',B:'Balls faced','4s':'Fours','6s':'Sixes',SR:'Strike rate',O:'Overs',M:'Maiden overs',W:'Wickets',Econ:'Economy rate',RR:'Run rate'}[label]
 if(meaning)cell.setAttribute('aria-label',meaning)
 cell.scope='col'
 head.append(cell)
 }
 const body=box.createTBody()
 for(const row of rows){
 const tr=body.insertRow()
 row.forEach((value,i)=>{
 const cell=el(i?'td':'th','')
 if(!i)cell.scope='row'
 if(value instanceof HTMLElement)cell.append(value)
 else cell.textContent=value
 tr.append(cell)
 })
 }
 return box
 }
 function player(name,detail){
 const label=el('span',name)
 label.append(el('small',detail))
 return label
 }
 const line=(a,b)=>{
 const row=el('div','','summary')
 row.append(el('span',a),el('b',b))
 return row
 }
 const note=text=>el('div',text,'cardNote')
 const summary=line(c.team+' · Innings '+c.innings,c.score+'/'+c.wickets+'  ('+c.overs+' ov)')
 const batting=table('Batting',['Batter','R','B','4s','6s','SR'],c.batters.map(b=>[
 player(b.name+(c.striker===b.name?' *':''),b.out?'Out · '+b.out:'Not out'),b.runs,b.balls,b.fours,b.sixes,b.sr]))
 const bowling=table('Bowling',['Bowler','O','M','R','W','Econ'],c.bowlers.map(b=>[
 player(b.name,b.dots+' dots · '+b.wd+' wd · '+b.nb+' nb'),b.overs,b.maidens,b.runs,b.wickets,b.economy]))
 const fall=el('div','','falls')
 for(const w of c.falls)fall.append(player(w.score+'/'+w.wicket,w.batter+' · '+w.overs+' ov'))
 $('stats').replaceChildren(summary,batting,line('Extras', (c.wd+c.nb)+'  ('+c.wd+' wd, '+c.nb+' nb)'),
 note(c.waiting.length?'Yet to bat · '+c.waiting.join(', '):'All batters have appeared.'),
 bowling,note('O overs · M maidens · Econ runs per over. '+(c.inferred?'Earlier bowlers reconstructed from the demo rotation.':'')),
 el('h3','Fall of wickets'),c.falls.length?fall:note('No wickets yet.'))
 const metrics=el('div','','metrics')
 for(const [title,value] of [['Run rate',cricket.rate(c.score*6,c.legal)],['Dot balls',c.dots],['Boundary runs',c.boundaries]]){
 const card=el('div','')
 card.append(el('small',title),el('b',value));metrics.append(card)
 }
 const chart=el('div','','bars')
 chart.tabIndex=0;chart.setAttribute('role','region');chart.setAttribute('aria-label','Runs by over')
 const peak=Math.max(1,...c.byOver.map(o=>o.runs))
 for(const o of c.byOver){
 const col=el('div','','column')
 col.title='Over '+o.over+' · '+o.bowler+' · '+o.runs+' runs · '+o.wickets+' wickets'
 col.setAttribute('aria-label',col.title)
 col.setAttribute('role','img')
 const bar=el('div','',o.wickets?'wicketBar':'')
 bar.style.height=(3+85*o.runs/peak)+'px'
 col.append(el('b',o.runs+(o.wickets?'*':'')),bar,el('small',o.over))
 chart.append(col)
 }
 const phase=table('Innings phases',['Phase','Overs','R','W','RR'],c.phases.map(p=>[
 p.name,cricket.overs(p.balls),p.runs,p.wickets,cricket.rate(p.runs*6,p.balls)]))
 const pairs=table('Partnerships',['Pair','Runs','Balls','RR'],c.partnerships.map(p=>[
 p.pair,p.runs,p.balls,cricket.rate(p.runs*6,p.balls)]))
 $('trend').replaceChildren(metrics,el('h3','Runs by over'),chart,note('An asterisk marks an over with a wicket. Dot balls include scoreless wickets.'),phase,pairs)
}
