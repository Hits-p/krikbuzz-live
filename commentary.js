// Groq gpt-oss-20b examples, edited for cricket accuracy and expanded
// with scorecard slots. Only simulator facts can fill the capitalized slots.
const corpus = {
  0: ['BAT scores no runs','BAT takes no runs','A dot ball for BAT','BOWL keeps BAT scoreless','No run for BAT'],
  1: ['BAT records one run','BAT scores one run','BAT takes a single','BAT adds a single','One run for BAT'],
  2: ['BAT adds two runs','BAT records two runs','BAT scores two','BAT takes two','Two runs for BAT'],
  4: ['BAT scores four runs','BAT records four runs','BAT adds four more','Four for BAT','A boundary for BAT'],
  6: ['BAT scores six runs','BAT records six runs','BAT adds six more','Six for BAT','A maximum for BAT'],
  W: ['BAT is dismissed for RUNS','BOWL dismisses BAT for RUNS','BAT is out for RUNS','BOWL takes the wicket of BAT'],
  Wd: ['Wide ball called','BOWL delivers a wide','A wide from BOWL','Wide called against BOWL'],
  Nb: ['No-ball called','BOWL delivers a no-ball','A no-ball from BOWL','No-ball called against BOWL']
}
const context = {
  score: ['TEAM at SCORE','TEAM now at SCORE','TEAM at SCORE after OV overs'],
  over: ['TOTAL from the over so far','That makes TOTAL in this over','TOTAL from the over so far for TEAM'],
  batter: ['BAT now on RUNS','BAT moves to RUNS','That takes BAT to RUNS'],
  extra: ['One extra for TEAM','One extra and another delivery to come','An extra for TEAM'],
  end: ['TEAM finish on SCORE','Innings over at SCORE','TEAM close on SCORE after OV overs']
}
// Fit a conditional trigram model once. Repeated transitions carry
// proportionally more probability. The two previous words form the key.
function train(lines) {
  const transitions = new Map()
  for (const line of lines) {
    let a = '^', b = '^'
    for (const word of [...line.split(' '), '$']) {
      const key = a+' '+b
      if (!transitions.has(key)) transitions.set(key, [])
      transitions.get(key).push(word)
      a = b
      b = word
    }
  }
  return transitions
}
const fit = groups => Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,train(v)]))
const results = fit(corpus), details = fit(context)
function narrate(ball) {
  const {seq,team,batter,bowler,result,score,wickets,overs,overRuns,stats,end,legal} = ball
  const values = {BAT:batter,BOWL:bowler,TEAM:team,SCORE:score+'/'+wickets,
    OV:overs,TOTAL:overRuns+(overRuns===1?' run':' runs'),RUNS:stats[batter]}
  // Seed from the delivery so replay is reproducible without storing RNG state.
  let seed = Math.imul(seq, 0x9e3779b1) || 1
  function sample(options) {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return options[(seed >>> 0) % options.length]
  }
  function generate(model) {
    const words = ['^','^']
    for (let i=0; i<14; i++) {
      const word = sample(model.get(words.at(-2)+' '+words.at(-1)))
      if (word === '$') break
      words.push(word)
    }
    return words.slice(2).map(w=>values[w] ?? w).join(' ')
  }
  const focus = end ? 'end' : result==='W' ? 'score' : !legal ? 'extra' :
    sample(result==='0' ? ['score','over'] : ['score','over','batter'])
  const action = generate(results[result])
  const detail = generate(details[focus])
  return {source:'local-trigram',commentary:action+' ? '+detail+'.'}
}
module.exports = narrate
