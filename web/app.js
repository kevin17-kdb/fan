import {initInterview} from './interview.js'
import {defaults,render as previewTile} from './render.js'
import {floor} from './floor.js'
import {pool} from './compute.js'
const $=id=>document.getElementById(id)
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const local=['localhost','127.0.0.1'].includes(location.hostname)
let engine='Ollama',aiReady=false,model=''
let token=location.hash.startsWith('#join=')?location.hash.slice(6):sessionStorage.studio
const prefix=Array.from(crypto.getRandomValues(new Uint8Array(3)),n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
let slots=Number(localStorage.slots??(local?4:1))
let state={nodes:{},runs:[],active:{}},page='orbit',current,selected='',timer,archive='',cursor=0,playing=false,online=false
const histories=new Map(),setSlots=pool(api,prefix),map=floor($('floor'),selectNode)
const pages={orbit:['Orbit','Compute floor','M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'],
 nexus:['Nexus','Render jobs','M3 4h18v16H3zM3 10h18M8 4v16'],
 chronos:['Chronos','Run replay','M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v6l4 2'],
 synapse:['Synapse','Performance','M3 20V9M9 20V4M15 20V13M21 20V7'],interview:['Careers','Career studio','M3 3h18v14H9l-6 4zM7 8h10M7 12h6']}
const icon=path=>'<svg width="16" height="16" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round" viewBox="0 0 24 24"><path d="'+path+'"/></svg>'
const stat=(label,value,unit='')=>`<div class="stat"><small>${label}</small><strong>${value} <span>${unit}</span></strong></div>`
const btn=(act,text,cls='')=>`<button data-act="${act}" class="${cls}">${text}</button>`
const secs=t=>(t/1000).toFixed(2)+'s'
const display=id=>id.startsWith(prefix+'-')?'Node '+id.slice(-1).padStart(2,'0'):id
const labels={started:'Render started',assigned:'Assigned',finished:'Delivered',lost:'Heartbeat lost',offline:'Worker disconnected',timeout:'Lease expired',joined:'Worker joined',restored:'Worker restored',complete:'Image complete',stopped:'Job stopped'}
function show(id,html){if($(id).innerHTML!==html)$(id).innerHTML=html}
function notify(msg){clearTimeout(timer);$('toast').textContent=msg;timer=setTimeout(()=>$('toast').textContent='',4500)}
function modal(name,html){
 $('modal').innerHTML=`<div class="line"><h2>${name}</h2>${btn('close','✕')}</div><div class="stack">${html}</div>`
 if(!$('modal').open)$('modal').showModal()
}
async function api(path,data={}){
 const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Studio':token},body:JSON.stringify(data),signal:AbortSignal.timeout(['job-search','ask','interview','fit'].includes(path)?215000:['jobs','job'].includes(path)?30000:5500)})
 const body=await res.json()
 if(!res.ok)throw Error(body.error)
 return body
}
function drawTile(canvas,frame){
 const [tile,data]=frame,w=canvas.width/16,h=canvas.height/10,ctx=canvas.getContext('2d'),pixels=ctx.createImageData(w,h),raw=atob(data)
 for(let i=0,j=0;i<raw.length;i+=3,j+=4){
  pixels.data[j]=raw.charCodeAt(i);pixels.data[j+1]=raw.charCodeAt(i+1);pixels.data[j+2]=raw.charCodeAt(i+2);pixels.data[j+3]=255
 }
 ctx.putImageData(pixels,tile%16*w,Math.floor(tile/16)*h)
}
async function sync(job){
 if(!job)return
 if(!histories.has(job.id)){
  const canvas=document.createElement('canvas');canvas.width=job.width;canvas.height=job.height
  histories.set(job.id,{events:[],frames:[],canvas})
 }
 const obj=histories.get(job.id)
 if(obj.final)return
 const chunk=await api('read',{id:job.id,ev:obj.events.length,fr:obj.frames.length})
 obj.events.push(...chunk.events)
 for(const frame of chunk.frames){obj.frames.push(frame);drawTile(obj.canvas,frame)}
 obj.final=job.status!=='running'&&obj.frames.length===job.done
}
function workers(){
 return Object.entries(state.nodes).sort().map(([id,n])=>({id,label:display(id),off:!n.online||!n.enabled,busy:id in state.active}))
}
function rows(events){
 return events.map(e=>`<div class="event"><time>+${secs(e.t)}</time><i class="${['offline','lost','timeout'].includes(e.kind)?'off':e.kind==='assigned'?'idle':''}"></i>${e.node?display(e.node)+' · ':''}${labels[e.kind]}${e.tile==null?'':' #'+e.tile}${e.ms==null&&e.tile!=null&&e.kind!=='assigned'?' · requeued':''}<small>${e.ms==null?'':e.ms+' ms'}</small></div>`).join('')
}
function orbit(){
 const nodes=workers(),active=nodes.filter(n=>!n.off),j=current,h=j&&histories.get(j.id),ev=h?.events||[]
 map.update(nodes,selected)
 show('count',active.length+' of '+nodes.length+' workers online')
 show('metrics',stat('Active workers',active.filter(n=>n.busy).length,'/ '+active.length)+stat('Tiles complete',j?j.done:'—',j?'/ 160':'')+stat('Throughput',j?.elapsed?(1000*j.done/j.elapsed).toFixed(1):'—','tiles/s')+stat('Elapsed',j?secs(j.elapsed):'—'))
 show('workers',nodes.map((n,i)=>`<button class="worker ${n.id===selected?'selected':''}" data-node="${n.id}"><span class="cube">${String(i+1).padStart(2,'0')}</span><b>${n.label}</b><div class="grow"></div><i class="${n.off?'off':n.busy?'':'idle'}"></i><small>${n.off?'Offline':n.busy?'Tile '+state.active[n.id]:'Ready'}</small> ›</button>`).join('')||'<p class="pad">Waiting for workers…</p>')
 $('cover').hidden=!!j;$('pixels').hidden=!j
 if(j&&h){
  const c=$('pixels')
  if(c.width!==j.width||c.height!==j.height){c.width=j.width;c.height=j.height}
  c.getContext('2d').clearRect(0,0,c.width,c.height);c.getContext('2d').drawImage(h.canvas,0,0)
 }
 show('scene',(j?.scene||'Eclipse')+'<small>'+(j?j.width+' × '+j.height:'Sample scene')+'</small>')
 show('jobstatus','<span class="badge good">'+(j?.status||'Preview')+'</span>')
 show('job',!j?btn('launch','▷  Render Eclipse','primary'):j.status==='running'?`<div class="track"><div style="width:${j.done/1.6}%"></div></div>${btn('stop','Stop render')}`:j.status==='complete'?btn('download','↓  Save PNG','primary'):btn('launch','Start a new render','primary'))
 const activity=ev.filter(e=>e.kind!=='assigned').slice(-5).reverse()
 show('events',activity.length?rows(activity):'<div class="event"><i class="idle"></i>Ready to distribute 160 tiles. Start a render, then select a worker to test recovery.</div>')
}
function selectNode(id){
 if(!state.nodes[id])return
 selected=id
 const n=state.nodes[id],h=histories.get(current?.id)
 modal(display(id),`<p>${id.startsWith(prefix)?'Web Worker in this tab':'Worker in another browser session'} · ${id}</p><p>${h?.events.filter(e=>e.kind==='finished'&&e.node===id).length||0} tiles delivered in the current run. ${id in state.active?'Currently processing tile '+state.active[id]+'.':''}</p>
 <p>Disconnecting revokes this worker’s assignment. Another available worker can finish the tile. Reconnect it at any time.</p>
 ${btn('toggle',n.enabled?'Disconnect worker':'Reconnect worker',n.enabled?'warn':'primary')}`)
}
let spheres=[],editIndex=0
function editor(){
 const box=$('editor')
 if(!box||!spheres.length)return
 const edit=spheres[editIndex]
 box.innerHTML=`<canvas id="sample" width="320" height="180"></canvas>
 <div class="actions"><select id="object" aria-label="Sphere">${spheres.map((_,i)=>'<option value="'+i+'" '+(i===editIndex?'selected':'')+'>Sphere '+(i+1)+'</option>').join('')}</select><button type="button" data-act="add">＋ Add</button><button type="button" data-act="remove">Remove</button></div>
 ${['Horizontal','Height','Depth','Radius'].map((name,i)=>`<label>${name}<input type="range" min="${[-5,0.05,1,0.05][i]}" max="${[5,5,10,2][i]}" step="0.01" value="${edit[i]}" data-axis="${i}"></label>`).join('')}`
 $('object').onchange=e=>{editIndex=+e.target.value;editor()}
 for(const el of box.querySelectorAll('[data-axis]'))el.oninput=()=>{
  edit[+el.dataset.axis]=+el.value
  edit[1]=Math.max(edit[1],edit[3]);edit[2]=Math.max(edit[2],edit[3]+.51)
  for(const inp of box.querySelectorAll('[data-axis]'))inp.value=edit[+inp.dataset.axis]
  preview()
 }
 preview()
}
function preview(){
 const canvas=$('sample')
 if(!canvas)return
 for(let tile=0;tile<160;tile++){
  const bytes=previewTile({width:320,height:180,tile,scene:$('settings').elements.scene.value,samples:1,spheres})
  drawTile(canvas,[tile,btoa(String.fromCharCode(...bytes))])
 }
}
function newJob(){
 spheres=defaults.map(v=>v.slice());editIndex=0
 modal('New render',`<form class="stack" id="settings"><label>Scene<select name="scene"><option>Eclipse</option><option>Solstice</option><option>Glacier</option></select></label><details id="custom"><summary>Customize sphere positions and sizes</summary><div id="editor"></div></details><label>Resolution<select name="width"><option value="640">640 × 360</option><option selected value="1280">1280 × 720</option><option value="1920">1920 × 1080</option></select></label><label>Samples per pixel<select name="samples"><option value="1">1 · Fast preview</option><option value="4">4 · Standard</option><option selected value="16">16 · Fine</option><option value="36">36 · Ultra</option></select></label><p>Uses available browser workers. Keep participating tabs open. Higher quality takes more CPU time.</p><button class="primary">Start render</button></form>`)
 $('custom').ontoggle=()=>{if($('custom')?.open)editor()}
 $('settings').elements.scene.onchange=preview
}
function analytics(ev){
 const done=ev.filter(e=>e.kind==='finished')
 const times=done.map(e=>e.ms).sort((a,b)=>a-b)
 const quantile=(arr,p)=>arr.length?arr[Math.ceil(p*arr.length)-1]:0
 const groups=[...new Set(ev.map(e=>e.node).filter(Boolean))].map(id=>{
  const ts=done.filter(e=>e.node===id).map(e=>e.ms).sort((a,b)=>a-b)
  return {name:display(id),count:ts.length,median:quantile(ts,.5),p95:quantile(ts,.95)}
 })
 return {groups,done,median:quantile(times,.5),p95:quantile(times,.95),peak:times.at(-1)||1,retries:ev.filter(e=>['offline','timeout','lost'].includes(e.kind)&&e.tile!=null).length}
}
function advice(ev){
 const a=analytics(ev)
 if(!a.done.length)return 'Start a render to collect tile timings. For a useful comparison, run the same scene with one and then four workers.'
 return a.retries+(a.retries===1?' tile':' tiles')+' requeued. Median delivery took '+a.median+' ms and p95 took '+a.p95+' ms. '+(a.p95>2*a.median?'Tail latency is more than twice the median. Check slower workers and repeat with fewer concurrent tabs.':'Compare the same scene and quality with another worker count to measure scaling.')
}
let computeStarted=false,interviewStarted=false
function navigate(name){
 const practice=name==='interview'
 $('interview').hidden=!practice
 for(const id of ['invite','help','ai','online','new'])$(id).hidden=practice
 if(practice&&!interviewStarted){
  initInterview($('interview'),api,aiReady,engine)
  interviewStarted=true
 }
 if(!practice&&!computeStarted){
  computeStarted=true;setSlots(slots);poll()
 }
 if(location.pathname!==(practice?'/interview':'/'))history.replaceState(null,'',practice?'/interview':'/')

 page=name;playing=false;archive='';cursor=0;selected=''
 show('nav',Object.entries(pages).map(([id,[title,,path]])=>`<button data-page="${id}" class="${page===id?'on':''}">${icon(path)}${title}</button>`).join(''))
 $('title').textContent=pages[page][1]
 $('over').textContent='STUDIO 01   /   '+pages[page][0].toUpperCase()
 $('orbit').hidden=$('feed').hidden=name!=='orbit';$('other').hidden=name==='orbit'||practice
 $('other').innerHTML=''
 paint()
}
function paint(){
 if(page==='interview')return
 $('new').disabled=current?.status==='running'||!online
 if(page==='orbit')return orbit()
 const j=state.runs.find(v=>v.id===archive)||current
 if(!j)return show('other','<section class="empty"><h2>No renders yet</h2><p>Run a scene to explore its history and timing data.</p>'+btn('launch','Start your first render','primary')+'</section>')
 const h=histories.get(j.id)
 if(page==='nexus'){
  show('other',`<section><div class="line"><h2>Recent renders</h2><small>Last six runs · this server session</small></div><div class="table"><table><thead><tr><th>Scene</th><th>Resolution</th><th>Samples</th><th>Tiles</th><th>Elapsed</th><th>Status</th><th>Inspect</th></tr></thead><tbody>${state.runs.map(r=>`<tr><td>${r.scene}</td><td>${r.width} × ${r.height}</td><td>${r.samples}</td><td>${r.done}/160</td><td>${secs(r.elapsed)}</td><td class="good">${r.status}</td><td><div class="actions"><button data-replay="${r.id}">Replay</button><button data-profile="${r.id}">Profile</button></div></td></tr>`).join('')}</tbody></table></div></section><section class="pad stack"><h2>How the queue works</h2><p>One image runs at a time. Workers pull tiles from the center outward. A missing heartbeat or an expired assignment releases the tile back into the queue. Save your image before restarting the server.</p></section>`)
  return
 }
 if(!h||(!h.final&&j.status!=='running'))return show('other','<p>Loading recorded tiles…</p>')
 const title=`<div class="line"><h2>${j.scene} · ${j.width} × ${j.height}</h2><div class="actions">${btn('trace','↓ Trace JSON')}${j.status==='complete'?btn('download','↓ Save PNG'):''}</div></div>`
 if(page==='synapse'){
  const a=analytics(h.events)
  return show('other',`<section>${title}<div class="stats">${stat('Median delivery',a.median,'ms')+stat('p95 delivery',a.p95,'ms')+stat('Requeued',a.retries,'tiles')+stat('Completed',a.done.length,'/ 160')}</div></section>
  <div class="grid"><section class="pad stack"><h2>Tile delivery time</h2><div class="chart">${a.done.map(e=>`<div class="${e.ms>=a.p95?'slow':''}" title="Tile ${e.tile} · ${e.ms} ms" style="height:${Math.max(1,100*e.ms/a.peak)}%"></div>`).join('')}</div><small>In completion order · purple marks the slowest 5% including ties. Times include transfer.</small></section>
  <section class="pad stack"><h2>Run analysis</h2><p>${advice(h.events)}</p>${btn('ask','✧ Ask AI about this run','accent')}</section></div>
  <section class="table"><table><thead><tr><th>Worker</th><th>Tiles</th><th>Median</th><th>p95</th></tr></thead><tbody>${a.groups.map(g=>`<tr><td>${g.name}</td><td>${g.count}</td><td>${g.median} ms</td><td>${g.p95} ms</td></tr>`).join('')}</tbody></table></section>`)
 }
 if(!$('slider')||$('slider').dataset.id!==j.id||$('slider').dataset.status!==j.status){
  $('other').innerHTML=`<section>${title}</section><div class="grid"><section class="pad stack"><canvas id="replay" width="${j.width}" height="${j.height}"></canvas><input id="slider" type="range" min="0" value="0" data-id="${j.id}" data-status="${j.status}" aria-label="Replay event"><div class="actions">${btn('play','Play','primary')}${btn('prev','‹')}${btn('next','›')}${btn('fault','Find interruption')}<span id="position"></span></div></section><section><div class="line"><h2>Recorded events</h2></div><div id="log"></div></section></div>`
  $('slider').oninput=e=>{playing=false;cursor=+e.target.value;replay()}
 }
 replay()
}
function replay(){
 if(!$('slider'))return
 const h=histories.get($('slider').dataset.id),end=h.events.length-1
 cursor=Math.min(end,Math.max(0,cursor));$('slider').max=end;$('slider').value=cursor
 const ev=h.events.slice(0,cursor+1),count=ev.filter(e=>e.kind==='finished').length,c=$('replay')
 if(count!==Number(c.dataset.drawn)||!c.dataset.drawn){
  const prev=Number(c.dataset.drawn||0)
  if(prev>count)c.getContext('2d').clearRect(0,0,c.width,c.height)
  for(let i=prev>count?0:prev;i<count&&i<h.frames.length;i++)drawTile(c,h.frames[i])
  c.dataset.drawn=Math.min(count,h.frames.length)
 }
 if(cursor===end)playing=false
 document.querySelector('[data-act=play]').textContent=playing?'Pause':'Play'
 $('position').textContent=(cursor+1)+' / '+(end+1)
 show('log',rows(ev.slice(-11).reverse()))
}
setInterval(()=>{if(playing&&page==='chronos'){cursor++;replay()}},65)
function activeJob(){return state.runs.find(j=>j.id===archive)||current}
function ai(){
 const j=activeJob(),events=histories.get(j?.id)?.events||[]
 modal('✧  Performance assistant',`<span class="label">LOCAL METRICS</span><p>${advice(events)}</p><span class="label">${esc(engine)} · ${aiReady?'CONFIGURED':'SETUP NEEDED'}</span>
 ${!aiReady?'<p>Open AI settings for setup instructions. Timing summaries are available now.</p>':!j?'<p>Start a render first.</p>':`<form class="stack" id="question" data-job="${j.id}"><input name="question" required maxlength="400" value="What should I change for my next run?"><small>Send your question, worker IDs, job settings, timings and interruption counts to ${engine}. Image pixels stay here.</small><button class="accent">Send to ${engine}</button><p id="answer"></p></form>`}`)
}
async function action(a){
 const j=activeJob(),h=histories.get(j?.id)
 if(a==='add'&&spheres.length<8){editIndex=spheres.length;spheres.push([0,1,3,.35]);editor()}
 if(a==='remove'&&spheres.length>1){spheres.splice(editIndex,1);editIndex=0;editor()}
 if(a==='launch')newJob()
 if(a==='ask')ai()
 if(a==='close')$('modal').close()
 if(a==='toggle'){await api('toggle',{node:selected});$('modal').close();selected=''}
 if(a==='stop'){await api('stop',{id:j.id})}
 if(a==='play'){if(cursor>=h.events.length-1)cursor=0;playing=!playing;replay()}
 if(['next','prev'].includes(a)){playing=false;cursor+=a==='next'?1:-1;replay()}
 if(a==='fault'){
  const idx=h.events.findIndex((e,i)=>i>cursor&&['offline','lost','timeout'].includes(e.kind))
  if(idx<0)return notify('No later interruptions in this trace.')
  cursor=idx;playing=false;replay()
 }
 if(a==='trace'||a==='download'){
  if(!h.final)return notify('Still collecting tiles. Try again when complete.')
  const link=document.createElement('a')
  link.download=j.scene+'-'+j.id+(a==='trace'?'.json':'.png')
  link.href=a==='trace'?URL.createObjectURL(new Blob([JSON.stringify({job:j,events:h.events},null,2)],{type:'application/json'})):h.canvas.toDataURL()
  link.click();if(a==='trace')setTimeout(()=>URL.revokeObjectURL(link.href),1500)
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 const v=b.dataset
 if(v.page)navigate(v.page)
 if(v.node)selectNode(v.node)
 if(v.zoom)map.zoom(+v.zoom)
 if(v.act)action(v.act).catch(err=>notify(err.message))
 if(v.replay||v.profile){navigate(v.replay?'chronos':'synapse');archive=v.replay||v.profile;paint()}
})
$('help').onclick=()=>modal('Run a fault test','<p>1. Start a fine or ultra render in Orbit. Each server on the map represents a browser worker. Multiple workers may share one device.</p><p>2. Click a busy node and disconnect it. Watch the remaining nodes finish the image.</p><p>3. Open Chronos and find the interruption. Compare tile timings in Synapse. Nexus lists saved runs for this session.</p>')
$('new').onclick=newJob
$('ai').onclick=ai
$('provider').onclick=()=>{
 modal('AI settings',`<span class="label">${engine} · ${aiReady?'Configured':'Setup needed'}</span>
 <p>Model · ${esc(model)}</p>
 ${engine==='Ollama'?`<p>AI runs on the Nexus host. No paid provider key is needed. Install <a href="https://ollama.com/download" target="_blank" rel="noopener noreferrer" style="color:var(--green)">Ollama</a>, start it and run this in a terminal on that computer.</p><code>ollama pull ${esc(model)}</code><small>Reload after setup. Download your interview report first.</small>`:'<p>Hosted mode uses OPENAI_API_KEY on the server. Charges may apply. Restart with NEXUS_AI=ollama for local inference.</p>'}
 ${local?'<button id="copyLocal" class="primary">Copy Nexus API key</button><small>This key is for scripts calling your local Nexus AI endpoints. It expires on restart. Keep it private. The website already authenticates automatically.</small>':''}`)
 if(local)$('copyLocal').onclick=async e=>{
  const b=e.currentTarget
  try{
   const {key}=await api('local-key')
   await navigator.clipboard.writeText(key)
   b.textContent='Copied to clipboard'
  }catch{b.textContent='Allow clipboard access and retry'}
 }
}
$('history').onclick=()=>navigate('chronos')
$('configure').onclick=()=>modal('Local workers',`<form class="stack" id="slots"><label>CPU workers in this tab<select name="n">${[0,1,2,3,4,5,6,7,8].map(i=>'<option '+(i===slots?'selected':'')+'>'+i+'</option>').join('')}</select></label><p>Zero switches to monitoring only. Removed workers expire after seven seconds. Maximum 16 workers across the studio.</p><button class="primary">Save</button></form>`)
$('invite').onclick=()=>modal('Connect a trusted device',`<p>For another computer on private Wi-Fi, start the server with HOST=0.0.0.0 before rendering. Replace HOST-IP below with its LAN address. On this computer, use another browser tab.</p><input readonly value="${esc(local?'http://HOST-IP:'+location.port:location.origin)}/#join=${esc(token)}"><small>Anyone with this link has full studio control, including configured AI usage. HTTP traffic is unencrypted. Use a trusted network only.</small>`)
document.addEventListener('submit',async e=>{
 if(e.target.closest('#interview'))return
 e.preventDefault()
 const form=e.target,d=Object.fromEntries(new FormData(form)),button=form.querySelector('button')
 button.disabled=true
 try{
  if(form.id==='settings'){
   if(!workers().some(n=>!n.off))throw Error('Connect or enable a worker first.')
   await api('start',{...d,spheres,width:+d.width,samples:+d.samples})
   navigate('orbit')
  }
  if(form.id==='slots'){slots=+d.n;localStorage.slots=slots;setSlots(slots)}
  if(form.id==='question'){
   const result=form.querySelector('#answer');result.textContent='Reviewing…'
   result.textContent=(await api('ask',{...d,id:form.dataset.job})).text
   return
  }
  $('modal').close()
 }catch(err){if(form.id==='question')form.querySelector('#answer').textContent=err.message;else form.insertAdjacentHTML('beforeend','<small class="warn">'+esc(err.message)+'</small>')}
 finally{button.disabled=false}
})
async function poll(){
 try{
  state=await api('state')
  current=state.runs[0]
  for(const id of histories.keys())if(!state.runs.some(j=>j.id===id))histories.delete(id)
  await sync(current)
  if(archive&&archive!==current?.id)await sync(activeJob())
  online=true
  show('online','<i></i> Coordinator online')
  paint()
 }catch(error){
  online=false;show('online','<i class="off"></i> Reconnecting')
  if(error.message.includes('invite')&&local)token=(await (await fetch('/session')).json()).token
 }finally{setTimeout(poll,current?.status==='running'?275:700)}
}
async function start(){
 if(local)token=(await (await fetch('/session')).json()).token
 if(!token)throw Error('Use the complete invite link from the host.')
 sessionStorage.studio=token;history.replaceState(null,'',location.pathname)
 const caps=await api('capabilities');engine=caps.engine||'Ollama';aiReady=caps.ai;model=caps.model||'qwen2.5:3b'
 if(localStorage.nexusAlerts&&location.pathname!=='/interview'){initInterview($('interview'),api,aiReady,engine);interviewStarted=true}
 navigate(location.pathname==='/interview'?'interview':'orbit')
}
start().catch(e=>modal('Connection required','<p>'+esc(e.message)+'</p>'))
