import {get,put,pos,cell,calculator} from './calc.js'
const $=s=>document.querySelector(s),main=$('#main'),dialog=$('#dialog')
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const paths={
 folder:'M3 6h7l2 2h9v12H3z',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3l-1 2 M12 17h.1',
 sheet:'M3 4h18v16H3z M3 9h18 M3 14h18 M9 9v11',merge:'M6 4v16 M18 4v5q0 4-6 4t-6 4 M3 7l3-3 3 3',
 replay:'M4 10a8.5 8.5 0 1 1 2 8 M4 4v6h6 M12 8v5l3 2',
 share:'M9 8H4v13h16V8h-5 M12 15V2 M8 6l4-4 4 4',
 tick:'M4 12l5 5L20 6',down:'M12 3v13 M7 11l5 5 5-5 M4 20h16',
 ai:'M10 3l2.4 6.6L19 12l-6.6 2.4L10 21l-2.4-6.6L1 12l6.6-2.4z M19 2v6 M16 5h6',
 sync:'M4 10a8 8 0 0 1 14-4l2 3 M20 4v5h-5 M20 14a8 8 0 0 1-14 4l-2-3 M4 20v-5h5',
 box:'M4 5h16v14H4z M4 10h16 M10 10v9'
}
const icon=k=>paths[k]?'<svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>':''
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)))
const btn=(a,t,cl='',ic='',extra='')=>`<button data-act="${a}" class="${cl}" ${extra}>${icon(ic)}${t}</button>`
let d,r,key='C4',tab='review',page=0,traces,step=3,order=1,offline=false,timer,busy=false,db
let author=localStorage.author||'You'
const idb=indexedDB.open('branchroom',1)
idb.onupgradeneeded=()=>idb.result.createObjectStore('drafts')
const ready=new Promise((ok,no)=>{idb.onsuccess=()=>{db=idb.result;ok()};idb.onerror=()=>no(idb.error)})
function storage(mode,...args){
 return new Promise((ok,no)=>{
  const tx=db.transaction('drafts',mode==='put'?'readwrite':'readonly')
  const req=tx.objectStore('drafts')[mode](...args)
  tx.oncomplete=()=>ok(req.result);tx.onabort=()=>no(tx.error)
 })
}
function status(text,warn=false){$('#saved').textContent=text;$('#saved').className=warn?'warn':''}
// A stale tab must not overwrite another tab's only draft. Serialize the
// compare and backup with the save in one IndexedDB read/write transaction.
const writer=crypto.getRandomValues(new Uint32Array(4)).join('-')
let seen
function saveLocal(){
 const snapshot=structuredClone({d,r,key,tab,writer,stamp:writer+'-'+performance.now()})
 const previous=seen
 seen=snapshot.stamp
 return new Promise((ok,no)=>{
  const tx=db.transaction('drafts','readwrite'),store=tx.objectStore('drafts')
  const read=store.get(snapshot.d.id)
  read.onsuccess=()=>{
   const old=read.result
   if(old&&old.writer!==writer&&old.stamp!==previous){
    store.put(old,'backup-'+snapshot.stamp)
    toast('Saved the other tab’s draft as a backup in Workbooks.')
   }
   store.put(snapshot,snapshot.d.id)
  }
  tx.oncomplete=()=>ok()
  tx.onabort=()=>no(tx.error)
 })
}
async function persist(){
 status('Saving…')
 try{await saveLocal();localStorage.last=d.id;status(offline?'Offline · saved locally':'Saved locally',offline)}
 catch(e){status('Draft not saved',true);throw Error('Local storage failed. Export your work.')}
}
function toast(t){clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',4200)}
function modal(title,html){
 dialog.innerHTML=`<div class="line"><h2>${esc(title)}</h2>${btn('close','✕')}</div><div class="stack">${html}</div>`
 if(!dialog.open)dialog.showModal()
}
async function api(a,data={}){
 const res=await fetch('/api/'+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(30000)})
 const result=await res.json()
 if(!res.ok)throw Error(result.error)
 return result
}
const all=()=>Object.keys(r.changes).filter(k=>r.changes[k]===4)
const pending=()=>all().filter(k=>!Object.hasOwn(d.choices,k))
const vals=()=>({base:get(r.original,key),local:get(d.rows,key),head:get(r.head,key)})
function preview(){
 const rows=structuredClone(r.head)
 for(const [k,f] of Object.entries(r.changes)){
  if(f===1)put(rows,k,get(d.rows,k))
  if(f===4&&Object.hasOwn(d.choices,k))put(rows,k,d.choices[k])
 }
 return rows
}
function recalc(k){
 const a=get(r.original,k),b=get(d.rows,k),c=get(r.head,k)
 const f=b===a?(c===a?0:2):c===a?1:b===c?3:4
 if(f)r.changes[k]=f;else delete r.changes[k]
 delete d.choices[k]
}
function focus(k){
 key=k;page=Math.floor(pos(k)[0]/80);traces=null
}
async function refresh(){
 const fresh=await api('review',d)
 if(d.target!==fresh.target){d.choices={};toast('New revision found. Please review again.')}
 d.target=fresh.target;r=fresh;offline=false
 if(tab==='review'&&!all().includes(key)&&pending().length)focus(pending()[0])
 if(tab==='race'){tab='review';traces=null}
 await persist();render()
}
async function load(doc){
 d=doc;key='A1';page=0;tab='review';traces=null
 await refresh()
 if(!all().length){tab='sheet';render();await persist()}
}
async function resume(id){
 const saved=await storage('get',id)
 if(!saved)return load(await api('open',{id}))
 ;({d,r,key,tab}=saved)
 seen=saved.stamp;focus(key);if(tab==='race')tab='review'
 offline=!navigator.onLine;render()
 try{await refresh()}catch(e){offline=true;await persist();render();toast(e.message)}
}
async function start(){
 await ready
 const [action,value]=location.hash.slice(1).split('=')
 if(value&&['book','claim'].includes(action)){
  if(action==='book')await resume(value)
  else{
   const doc=await api('claim',{token:value})
   seen=null
   await load(doc)
  }
  history.replaceState(null,'','/')
 }else if(localStorage.last)await resume(localStorage.last)
 else await load(await api('demo'))
}
const fmt=v=>typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:4}):String(v??'')
const show=v=>esc(fmt(v))||'∅'
function impact(){
 const rows=preview(),a=calculator(rows)
 const other=structuredClone(rows)
 put(rows,key,get(d.rows,key));put(other,key,get(r.head,key))
 const b=calculator(other),out=[]
 rows.forEach((row,y)=>row.forEach((v,x)=>{
  const k=cell(y,x)
  if(v.startsWith('=')&&k!==key&&a(k)!==b(k))out.push({k,local:a(k),head:b(k)})
 }))
 return out
}
function flow(){
 const curve=(flip=false)=>`<svg viewBox="0 0 150 68" preserveAspectRatio="none"><g fill="none" stroke-width="2" transform="${flip?'translate(150 0) scale(-1 1)':''}"><path d="M0 34 C74 34 65 15 118 15 H150" stroke="#9e80ee"/><path d="M0 34 C74 34 65 53 118 53 H150" stroke="#43b69c"/></g></svg>`
 return `<div class="flow"><div class="node"><span class="bubble">${icon('box')}</span><div>Base v${d.base}<small>Shared copy</small></div></div>${curve()}<div class="branch"><div><i></i>Your draft</div><div><i></i>Incoming v${r.target}</div></div>${curve(true)}<div class="node"><span class="bubble">${icon('merge')}</span><div>Merge<small>${pending().length?'Review needed':'Ready'}</small></div></div></div>`
}
function table(){
 const edit=tab==='sheet',rows=edit?d.rows:preview(),calc=calculator(rows)
 const flags=['','flag1','flag2','flag3','flag4']
 const body=rows.slice(page*80,page*80+80).map((row,y)=>{
  const i=page*80+y
  return `<tr class="${row.some(v=>/^=SUM\(/i.test(v))?'total':''}"><th>${i+1}</th>${row.map((raw,j)=>{
   const k=cell(i,j),v=calc(k),f=r.changes[k]||0
   const css=[flags[edit?raw!==get(r.original,k)?1:0:f===4&&Object.hasOwn(d.choices,k)?2:f],k===key?'chosen':'',v!==''&&Number.isFinite(Number(v))?'num':'',raw.startsWith('=')?'formula':''].join(' ')
   const badge=({Ready:'mint',Review:'orange',Booked:'purple'})[v]
   return `<td data-act="cell" data-k="${k}" class="${css}" title="${esc(k+' · '+raw)}">${typeof badge==='string'?'<span class="status '+badge+'">'+esc(v)+'</span>':esc(fmt(v))}</td>`
  }).join('')}</tr>`
 }).join('')
 return `<section class="card">${edit?`<form id="edit" class="editbar"><b>${key}</b><i>ƒx</i><input maxlength="500" aria-label="Cell value" id="value" value="${esc(get(d.rows,key))}"><button class="primary">Done</button></form>`:flow()}
 <div class="tools"><h3>${edit?'Local draft':'Merge preview'}</h3>${edit?'<small>Choose a cell to edit</small>':'<div class="legend"><span><i></i>Yours</span><span><i></i>Incoming / resolved</span><span><i></i>Conflict</span></div>'}</div>
 <div class="scroll"><table><thead><tr><th></th>${rows[0].map((_,i)=>'<th>'+cell(0,i)[0]+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table></div>
 <div class="foot">${rows.length} rows · ${rows[0].length} columns<div class="grow"></div>${rows.length>80?btn('prev','‹')+(page+1)+' / '+Math.ceil(rows.length/80)+btn('next','›'):''}${btn('export','CSV','','down')}</div></section>`
}
function inspector(){
 if(tab==='sheet')return `<aside><h2>Draft history</h2><p>Edits stay on this browser until you publish or send a handoff link.</p>${btn('review','Review changes','primary','merge')}${btn('handoff','Move draft to another device','outline','share')}<div class="sep"></div><div class="label">Published revisions</div>${r.log.slice(0,10).map(([v,name,time])=>`<div class="line"><b>v${v} · ${esc(name)}</b><small>${esc(time.slice(0,10))}</small>${btn('fork','Fork','outline','','data-v="'+v+'"')}</div>`).join('')}</aside>`
 const list=all(),left=pending(),idx=list.indexOf(key),v=vals(),count=list.length-left.length
 if(idx<0)return `<aside><h2>${left.length?'Merge review':'Review complete'}</h2><p>${Object.keys(r.changes).length} changed cells · ${left.length} unresolved</p>${list.length?btn('jump','Inspect conflicts','outline'):''}<div class="sep"></div><h3>Cell ${key}</h3>${Object.entries(v).map(([k,x])=>`<div class="base">${esc(k)}<br><b>${show(x)}</b></div>`).join('')}${btn('sheet','Edit local draft','outline','sheet')}</aside>`
 const effects=impact()
 const choice=(source,name,cl)=>btn(source,`<div>${name}<small>${source==='local'?'Local draft':esc(r.log[0][1])+' · v'+r.target}</small></div><strong>${show(v[source])}</strong>`,`option ${cl} ${d.choices[key]===v[source]?'selected':''}`)
 return `<aside><div class="line"><h2>Conflict review</h2><span class="pill ${left.length?'orange':'mint'}">${left.length} left</span></div>
 <div><div class="line"><small>${count} of ${list.length} resolved</small><div>${btn('back','‹','outline')} ${btn('forward','›','outline')}</div></div><div class="track"><div style="width:${count/list.length*100}%"></div></div></div>
 <div class="sep"></div><div class="row"><span class="chip orange">${key}</span><h3>${esc(get(d.rows,'A'+key.slice(1)).slice(0,30))} · ${esc(get(d.rows,key[0]+'1').slice(0,22))}</h3></div>
 <div><div class="base line"><span class="muted">Original value</span><b>${show(v.base)}</b></div>${choice('local','Keep yours','purple')}${choice('head','Use incoming','mint')}</div>
 <form id="custom" class="row"><input aria-label="Custom value" placeholder="Custom value" maxlength="500" value="${esc(d.choices[key])}"><button class="outline">Apply</button></form>
 <div class="sep"></div><div class="impact"><h3>Formula impact</h3>${effects.length?'<div class="line muted"><span>Cell</span><span>Yours / Incoming</span></div>'+effects.slice(0,4).map(e=>`<div class="line"><span>${e.k}</span><b><span class="delta">${show(e.local)}</span> &nbsp;/&nbsp; ${show(e.head)}</b></div>`).join(''):'<p>No calculated values differ.</p>'}</div>
 ${btn('ai','Explain with AI','ai','ai')}${btn('race','Replay this conflict','outline','replay')}</aside>`
}
function race(){
 if(!traces)return '<section class="card pad">Computing schedules…</section>'
 const events=traces[order],state=events[step]
 return `<section class="card pad stack"><div class="line"><h2>Lost update · ${key}</h2><span class="pill purple">Model replay</span></div>
 <p>Two editors read a value, then save different changes. Explore every legal ordering of those four steps. This reconstruction uses the conflicting values, not recorded timestamps.</p>
 <select id="order">${traces.map((t,i)=>`<option value="${i}" ${i===order?'selected':''}>Order ${i+1} · ${t.map(e=>e.actor+':'+e.op).join(' → ')} · ${t[3].blocked?'overlap':'serial'}</option>`).join('')}</select>
 <div class="race">${events.map((e,i)=>btn('step',`<small>0${i+1} · ${e.actor==='A'?'You':'Peer'}</small>${e.op==='r'?'Read':'Write'} ${show(e.naive)}`,(e.actor==='A'?'purple':'mint')+(step===i?' active':''), '',`data-step="${i}"`)).join('')}</div>
 <div class="tracks"><div class="orange">Last write wins<b>${show(state.naive)}</b>${state.blocked?'Previous edit lost':'No collision yet'}</div><div class="mint">Three-way merge<b>${show(state.safe)}</b>${state.blocked?'Second write held for review':'No collision yet'}</div></div>
 <div class="line">${btn('less','← Back','outline')}<span>Step ${step+1} of 4</span>${btn('more','Next →','primary')}</div><div class="sep"></div>
 <h3>${traces.filter(t=>t[3].blocked).length} of 6 orderings require review</h3><p>The other two are serial. The second editor reads the updated value. Counts describe schedules, not real-world probabilities.</p>
 ${btn('test','Download Python regression test','outline','down')}</section>`
}
function render(){
 const scroll=$('.scroll'),old=scroll?[scroll.scrollTop,scroll.scrollLeft]:[0,0]
 $('#avatar').textContent=author.slice(0,2).toUpperCase()
 const n=pending().length
 main.innerHTML=`<div class="head"><div><h1>${esc(d.name)}</h1><p>Version ${d.base} → v${r.target} &nbsp;·&nbsp; ${Object.keys(r.changes).length} changed cells &nbsp;·&nbsp; ${esc(r.log[0][1])} published v${r.target}</p></div>
 <div class="actions">${btn('refresh','','outline','sync','aria-label="Refresh" title="Refresh"')}${btn('share','Share','outline','share')}${btn('publish','Publish merge','primary','tick',n?'disabled title="Resolve conflicts first"':'')}</div></div>
 <div class="tabs">${[['sheet','Workbook','sheet'],['review','Merge review '+(n?'<span class="pill orange">'+n+'</span>':''),'merge'],['race','Race replay','replay']].map(([k,t,i])=>btn(k,t,tab===k?'on':'',i)).join('')}</div>
 ${offline?'<div class="note">Offline · local editing remains available. Reconnect to sync.</div>':''}
 <div class="layout">${tab==='race'?race():table()}${inspector()}</div>`
 if($('.scroll')){$('.scroll').scrollTop=old[0];$('.scroll').scrollLeft=old[1]}
}
function download(name,content){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}))
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function exportTest(){
 const payload=btoa(unescape(encodeURIComponent(JSON.stringify(vals()))))
 download('test_branchroom_'+key+'.py',`"""Run from the Branchroom repository after make. Contains captured cell data."""
import base64, json, unittest
from core import replay

class Regression(unittest.TestCase):
    def test_${key}(self):
        case=json.loads(base64.b64decode("${payload}"))
        runs=replay(**case)
        self.assertEqual(len(runs), 6)
        for run in runs:
            overlap=run[1]['op']=='r'
            self.assertEqual(run[-1]['blocked'], overlap)
            first=run[2]['naive']
            self.assertEqual(run[-1]['safe'], first if overlap else run[-1]['naive'])

if __name__=='__main__':
    unittest.main()
`)
}
async function enterRace(){
 if(!all().length){toast('Replay needs two competing edits. Open a sample from Workbooks.');return}
 if(!all().includes(key))focus(all()[0])
 const data=await api('replay',vals())
 traces=data.traces;step=3;order=1;tab='race'
}
async function choose(v){
 d.choices[key]=v
 if(pending().length)focus(pending()[0])
 else toast('All conflicts resolved. Review before publishing.')
 if(tab==='race')tab='review'
 await persist();render();reveal()
}
function reveal(){$('.chosen')?.scrollIntoView({block:'nearest',inline:'nearest'})}
async function books(){
 const keys=await storage('getAllKeys')
 let html=''
 for(const id of keys){
  const s=await storage('get',id)
  html+=btn('open',esc(s.d.name)+(id.startsWith('backup')?' (backup)':'')+'<small>v'+s.d.base+'</small>','option','sheet','data-id="'+esc(id)+'"')
 }
 modal('Workbooks',`<p>On this browser</p>${html}<div class="sep"></div>${btn('import','Import CSV','primary')}${btn('new','New workbook','outline')}${btn('demo','Create festival sample','outline')}`)
}
function link(action,token){
 const url=location.origin+'/#'+action+'='+token
 modal(action==='book'?'Share workbook':'Move a draft',`<p>${action==='book'?'Anyone with this link can read and publish revisions. Open it in another browser profile for a second editor. Unpublished changes stay here.':'One use within 15 minutes. Includes unpublished changes. Use only on a trusted device.'}</p><input readonly id="url" value="${esc(url)}">${btn('copy','Copy link','primary')}`)
}
async function action(a,b){
 if(a==='close'){dialog.close();return}
 if(a==='books')return books()
 if(a==='profile')return modal('Your display name',`<form id="profile"><input required maxlength="50" value="${esc(author)}"><button class="primary">Save name</button></form><p>This identifies revisions and is not a verified identity.</p>`)
 if(a==='help')return modal('How to use Branchroom','<p>Start with the festival sample or import a rectangular CSV. Use Workbook to edit. Your local draft is saved in this browser as you type.</p><p>Share the published copy with another browser. Once both edit, publish one and refresh the other. Merge review highlights overlaps. Unresolved cells preview the incoming value. Choose either edit or enter a custom value.</p><p>Race replay tests two editors on one cell. Export a test before publishing. Only arithmetic, A1 references and SUM(A1:B2) ranges are calculated. Keep the same row order.</p>')
 if(a==='copy'){$('#url').select();await navigator.clipboard.writeText($('#url').value);b.textContent='Copied';return}
 if(a==='new')return modal('New workbook','<form id="new"><input required maxlength="90" placeholder="Workbook name"><label>Rows<input type="number" min="1" max="5000" value="20"></label><label>Columns<input type="number" min="1" max="26" value="6"></label><button class="primary">Create</button></form>')
 if(a==='import'){dialog.close();$('#file').click();return}
 if(a==='demo'){dialog.close();return load(await api('demo'))}
 if(a==='open'){dialog.close();return resume(b.dataset.id)}
 if(a==='fork'){
  const rows=(await api('version',{id:d.id,v:+b.dataset.v})).rows
  return load(await api('create',{rows,author,name:d.name.slice(0,70)+' · copy of v'+b.dataset.v}))
 }
 if(a==='share')return link('book',d.id)
 if(a==='handoff')return link('claim',(await api('handoff',d)).token)
 if(a==='refresh')return refresh()
 if(a==='publish'){
  if(JSON.stringify(preview())===JSON.stringify(r.head))return toast('Nothing new to publish.')
  return modal('Publish changes?',`<p>Save the merged sheet as version ${r.target+1}. People with the workbook link can see the result.</p>${btn('confirm','Publish version','primary')}`)
 }
 if(a==='confirm'){
  dialog.close()
  try{await load(await api('publish',{...d,author}));toast('Published v'+d.base)}
  catch(e){if(e.message.includes('Refresh')){tab='review';await refresh()}throw e}
  return
 }
 if(a==='ai')return modal('AI conflict review',`<p>${r.ai?'Send this cell’s three values and up to eight affected formula results to OpenAI? The suggestion will not change your sheet.':'AI is off. Set OPENAI_API_KEY on the server and restart. Formula impact works locally without a key.'}</p>${r.ai?btn('ask','Send for review','primary','ai'):''}`)
 if(a==='ask'){
  b.textContent='Analyzing…'
  const data=await api('explain',{cell:key,...vals(),impact:impact().slice(0,8)})
  return modal('AI suggestion','<p>'+esc(data.text)+'</p>')
 }
 if(a==='test')return exportTest()
 if(a==='export'){
  const rows=tab==='sheet'?d.rows:preview()
  const csv=rows.map(row=>row.map(x=>'"'+(/^[\s]*[=+@-]/.test(x)&&!/^[-+]?[0-9.]+$/.test(x)?"'":'')+x.replaceAll('"','""')+'"').join(',')).join('\r\n')
  download('branchroom.csv',csv);toast('CSV exported with formula-like text escaped.');return
 }
 if(a==='local'||a==='head')return choose(vals()[a])
 if(a==='sheet'||a==='review'){tab=a;if(tab==='review'&&pending().length)focus(pending()[0])}
 if(a==='cell')focus(b.dataset.k)
 if(['jump','forward','back'].includes(a)){
  const list=all()
  focus(a==='jump'?list[0]:list[(list.indexOf(key)+list.length+(a==='forward'?1:-1))%list.length])
  if(tab==='race')await enterRace()
 }
 if(a==='next'||a==='prev'){
  page=Math.max(0,Math.min(Math.ceil(d.rows.length/80)-1,page+(a==='next'?1:-1)))
  focus(cell(page*80,0))
 }
 if(a==='race')await enterRace()
 if(a==='step')step=+b.dataset.step
 if(a==='less'||a==='more')step=(step+(a==='less'?3:1))%4
 render();await persist()
 if(['sheet','review','jump','forward','back','prev','next'].includes(a))reveal()
 if(a==='cell'&&tab==='sheet'){$('#value').focus();$('#value').select()}
 if(a==='cell'&&tab==='review'&&innerWidth<=820)$('aside').scrollIntoView({block:'start'})
}
async function run(fn){
 if(busy)return
 busy=true
 try{await fn()}catch(e){
  if(dialog.open)modal('Could not complete action','<p>'+esc(e.message)+'</p>')
  else toast(e.message)
 }finally{busy=false}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]')
 if(b)run(()=>action(b.dataset.act,b))
})
document.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target,value=form.querySelector('input').value
 run(async()=>{
  if(form.id==='profile'){
   author=value.trim()||'You';localStorage.author=author;dialog.close();render()
  }else if(form.id==='custom')await choose(value)
  else if(form.id==='new'){
   const [,height,width]=form.querySelectorAll('input')
   const rows=Array.from({length:+height.value},()=>Array(+width.value).fill(''))
   dialog.close();await load(await api('create',{name:value,rows,author}))
  }else render()
 })
})
document.addEventListener('input',e=>{
 if(e.target.id!=='value')return
 put(d.rows,key,e.target.value);recalc(key)
 const td=$('.chosen');if(td)td.textContent=e.target.value
 persist().catch(e=>toast(e.message))
})
document.addEventListener('change',e=>{
 if(e.target.id==='order'){order=+e.target.value;step=3;render()}
 if(e.target.id==='file')run(async()=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  if(f.size>4000000)throw Error('CSV exceeds 4 MB')
  const {rows}=await api('csv',{csv:await f.text()})
  await load(await api('create',{name:f.name.slice(0,90),rows,author}))
 })
})
addEventListener('offline',()=>{offline=true;if(r){render();persist()}})
addEventListener('online',()=>{if(r)run(refresh)})
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})
start().catch(e=>{main.innerHTML='<p>'+esc(e.message)+'</p>'+btn('demo','Start a sample','primary')})
