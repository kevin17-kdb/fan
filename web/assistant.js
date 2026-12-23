import {calculator,cell,get,put} from './calc.js'

// A tiny multinomial naive Bayes classifier for local English questions.
// Only the intent is inferred. No learned model supplies spreadsheet numbers.
const examples={
 budget:['cheapest combination minimum possible total','reduce spending stay under budget','how can we save money','lowest cost options cheaper choice','can we fit within limit cap afford','minimize price costs savings'],
 impact:['biggest impact which change matters most','largest difference highest risk','what affects total most','how much difference effect on formulas','most expensive edit'],
 summary:['what changed summarize edits','show conflicts summary changes','who changed what compare versions','how many differences updates','explain what happened disputed values'],
 recovery:['how to recover my draft offline','where saved backup restore edits','lost browser tab sync handoff','get work back device'],
 publish:['how do I publish merge','share final spreadsheet download export','resolve approve submit save version','next steps finish']
}
const tokens=s=>(s.toLowerCase().match(/[a-z]+/g)||[]).filter(t=>!['the','a','i','it','to','which','do','what','can','my','we','on','how','is','of','and','this'].includes(t))
const vocab=new Set()
const model=Object.entries(examples).map(([intent,set])=>{
 const words=tokens(set.join(' ')),counts=new Map()
 for(const w of words){vocab.add(w);counts.set(w,1+(counts.get(w)||0))}
 return {intent,counts,n:words.length}
})
export function intent(query){
 const words=tokens(query).filter(w=>vocab.has(w))
 if(!words.length)return 'unknown'
 const scores=model.map(m=>[m.intent,words.reduce((a,w)=>a+Math.log(((m.counts.get(w)||0)+1)/(m.n+vocab.size)),0)])
 return scores.sort((a,b)=>b[1]-a[1])[0][0]
}
export function targets(rows){
 const keys=[]
 rows.forEach((row,y)=>row.forEach((v,x)=>{if(v.startsWith('='))keys.push(cell(y,x))}))
 return keys.reverse()
}
export function explore(rows,draft,head,keys,target,cap=Infinity){
 if(!keys.length)throw Error('No open decisions. Reopen a choice to explore alternatives.')
 if(!target)throw Error('Select a numeric formula in the workbook first.')
 const count=2**keys.length
 if(keys.length>10||count*rows.length*rows[0].length>2000000)throw Error('Too many combinations. Resolve some differences first.')
 const work=rows.map(row=>row.slice())
 let cheapest,fit,valid=0
 const baseline=calculator(work)(target),effects=[]
 for(let mask=0;mask<count;mask++){
  let edits=0
  const choices={}
  keys.forEach((key,i)=>{
   const local=mask&(1<<i)
   if(local) edits++
   choices[key]=get(local?draft:head,key)
   put(work,key,choices[key])
  })
  const value=calculator(work)(target)
  if(!Number.isFinite(value))continue
  valid++
  if(mask && !(mask&(mask-1))&&Number.isFinite(baseline))effects.push({key:keys[Math.log2(mask)],delta:value-baseline})
  const option={value,edits,choices}
  if(!cheapest||value<cheapest.value)cheapest=option
  if(value<=cap&&(!fit||edits<fit.edits||edits===fit.edits&&value<fit.value))fit=option
 }
 if(!valid)throw Error('No numeric outcomes for this formula. Check the references.')
 return {valid,count,baseline,cheapest,fit,effects:effects.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta))}
}
