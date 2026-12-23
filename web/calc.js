export const cell=(r,c)=>String.fromCharCode(65+c)+(r+1)
export const pos=k=>[Number(k.slice(1))-1,k.charCodeAt(0)-65]
export const get=(rows,k)=>{const [r,c]=pos(k); return rows[r]?.[c]}
export function put(rows,k,v){const [r,c]=pos(k);rows[r][c]=v}

// Small, non-evaluating grammar with bounded ranges and dependency depth.
export function calculator(rows){
 const cache=new Map(),active=new Set()
 let budget=1000000
 function read(key){
  if(cache.has(key))return cache.get(key)
  if(active.has(key)||active.size>100)throw Error('#CYCLE')
  if(--budget<0)throw Error('#LIMIT')
  const raw=get(rows,key)
  if(raw===undefined)throw Error('#REF')
  if(!raw.startsWith('='))return raw
  active.add(key)
  try{
   const src=raw.slice(1).toUpperCase().replaceAll(/\s/g,'')
   const tokens=src.match(/[A-Z]+\d*|\d*\.?\d+|./g)||[]
   let i=0
   function num(k){
    const value=Number(read(k))
    if(!Number.isFinite(value))throw Error('#VALUE')
    return value
   }
   function need(x){if(tokens[i++]!==x)throw Error('#FORMULA')}
   function factor(){
    const t=tokens[i++]
    if(t==='-')return -factor()
    if(t==='('){const n=expr();need(')');return n}
    if(t==='SUM'){
     need('(');const a=tokens[i++];need(':');const b=tokens[i++];need(')')
     if(![a,b].every(x=>/^[A-Z][1-9]\d*$/.test(x)))throw Error('#REF')
     const [r,c]=pos(a),[rr,cc]=pos(b)
     if(r>rr||c>cc||rr>=rows.length||cc>=rows[0].length)throw Error('#REF')
     let n=0
     for(let y=r;y<=rr;y++)for(let x=c;x<=cc;x++){
      if(--budget<0)throw Error('#LIMIT')
      n+=num(cell(y,x))
     }
     return n
    }
    if(/^[A-Z][1-9]\d*$/.test(t))return num(t)
    if(!/^\d*\.?\d+$/.test(t))throw Error('#FORMULA')
    return Number(t)
   }
   function term(){let v=factor();while(['*','/'].includes(tokens[i]))v=tokens[i++]==='*'?v*factor():v/factor();return v}
   function expr(){let v=term();while(['+','-'].includes(tokens[i]))v=tokens[i++]==='+'?v+term():v-term();return v}
   const v=expr()
   if(i!==tokens.length||!Number.isFinite(v))throw Error('#FORMULA')
   cache.set(key,v);return v
  }finally{active.delete(key)}
 }
 return k=>{try{return read(k)}catch(e){return e.message}}
}
