export function pool(api,prefix){
 const workers=new Map()
 function launch(id){
  const w=new Worker('/worker.js',{type:'module'})
  workers.set(id,w)
  async function poll(result={}){
   if(workers.get(id)!==w)return
   try{
    const unit=await api('work',{node:id,...result})
    if(workers.get(id)!==w)return
    if(unit.ticket)return w.postMessage(unit)
   }catch{}
   setTimeout(()=>poll(),650)
  }
  w.onmessage=e=>poll(e.data)
  poll()
 }
 return n=>{
  for(const [id,w] of workers)if(Number(id.split('-').pop())>n){workers.delete(id);w.terminate()}
  for(let i=1;i<=n;i++)if(!workers.has(prefix+'-'+i))launch(prefix+'-'+i)
 }
}
