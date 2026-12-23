const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const tracks=['Software engineering','HFT engineering','Backend systems']
const questions=[
 ['How did you identify a user problem, and how did you verify the feature solved it?','What data structure did you choose, and what is the worst-case cost?','Which edge case broke your first approach? How would you test it?','Walk through a request from UI to storage. Where could latency accumulate?','What design decision would you reverse if usage grew 100 times?'],
 ['Walk me through the latency-critical path of a project you built.','How would you measure p99 latency without hiding queueing delays?','What allocation or cache behavior could cause a latency spike?','How would you preserve ordering across concurrent producers?','Which correctness check would you keep even if it added latency?'],
 ['Walk me through a backend service you built and its main consistency requirement.','What happens if a client retries a request after the write succeeds?','How would you diagnose a slow query under load?','What should happen when a dependency goes offline?','How would you test a schema migration and roll it back?']
]
const getStore=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
const button=(act,label,cls='')=>`<button type="button" data-career="${act}" class="${cls}">${label}</button>`
const options=vals=>vals.map(v=>`<option>${esc(v)}</option>`).join('')
const terms=s=>s.toLowerCase().split(',').map(x=>x.trim()).filter(Boolean)
export function matches(j,f){
 const role=j.title.toLowerCase(),loc=j.location.toLowerCase()
 const words=terms(f.keyword),places=terms(f.where)
 return (!words.length||words.some(w=>role.includes(w)))&&(!places.length||places.some(w=>loc.includes(w)))&&
  (!f.company||f.company===j.company)&&(!f.junior||/\bintern(ship)?s?\b|new grad|graduate|university|early career|entry.level|campus|apprentice/i.test(role))
}
// A recovered feed gets a baseline of its own. A temporary outage never empties it.
export function observe(alert,feed){
 const found=[]
 for(const company of feed.sources){
  if(feed.failed.includes(company))continue
  const items=feed.jobs.filter(j=>j.company===company&&matches(j,alert.filter))
  const prev=alert.seen[company]
  if(prev){
   const known=new Set(prev)
   for(const j of items)if(!known.has(j.key))found.push(j)
  }
  alert.seen[company]=[...new Set([...(prev||[]),...items.map(j=>j.key)])]
 }
 return found
}
// Rank title overlap with an extra point for sharing a location.
export function related(current,items){
 const words=text=>new Set((text.toLowerCase().match(/[a-z0-9+#]+/g)||[]).filter(w=>w.length>1&&!['and','of','the','for','in','at','or','ii','iii'].includes(w)))
 const title=words(current.title),place=words(current.location)
 return items.filter(j=>j.key!==current.key).map(j=>{
  const shared=[...words(j.title)].filter(w=>title.has(w))
  const score=shared.reduce((sum,w)=>sum+(['engineer','senior','intern','manager'].includes(w)?1:3),0)
  return {j,score:score>1?score+Number([...words(j.location)].some(w=>place.has(w))):0}
 }).filter(row=>row.score).sort((a,b)=>b.score-a.score).slice(0,4).map(row=>row.j)
}
export function initInterview(root,api,ai){
 const $=id=>root.querySelector('#'+id)
 let feed=null,loading=false,view='search',limit=12,job=null,description='',request=0
 let alerts=getStore('nexusAlerts',[]),saved=getStore('nexusSaved',[]),inbox=getStore('nexusInbox',[])
 let ranked=null,searchId=0
 let session=null,timer,busy=false,profile=''
 const banner=(head,text)=>`<div class="careerHero"><div><span class="label">NEXUS &nbsp; / &nbsp; CAREERS</span><h2>${head}</h2><p>${text}</p></div><svg viewBox="0 0 320 130" aria-hidden="true">${Array.from({length:25},(_,i)=>`<ellipse cx="160" cy="65" rx="125" ry="${15+i*.92}" fill="none" transform="rotate(${i*3-35} 160 65)" stroke="hsl(${168+i*4} 84% 76%)" opacity=".55"/>`).join('')}<circle cx="160" cy="65" r="10" fill="#c0f897"/></svg></div>`
 root.innerHTML=`<div class="careerNav"><div class="actions">${button('search','Job radar')}${button('saved','Saved')}${button('alerts','Alerts')}${button('practice','Interview Studio')}</div><span class="badge">${ai?'OpenAI · key configured':'Local practice · AI setup needed'}</span></div>
 <div id="radar">${banner('Find your next engineering role.','Open a job title to visit the employer, or choose Prepare to practice for the role.')}
 <div class="ragPanel">
 <div class="ragRow"><input id="askJobs" type="search" maxlength="500" placeholder="Search descriptions, e.g. C++ low latency trading" aria-label="Search job descriptions">
 ${button('findJobs','Search postings','accent')}</div>
 <div class="ragRow"><label class="check"><input type="checkbox" id="useModel" ${ai?'':'disabled'}> Compare with OpenAI</label>
 <small>${ai?'Sends your question and up to five excerpts to OpenAI.':'Configure OPENAI_API_KEY for AI comparisons.'} Uses location, employer and career stage below. Title keywords apply only to browsing and alerts.</small></div>
 <span id="findStatus" role="status"></span></div>
 <div class="searchbar">
 <label>Title keywords · comma means OR<input id="kw" value="software, backend, C++, quant" placeholder="Engineer, developer"></label>
 <label>Location<input id="where" value="India" placeholder="India, London, Remote"></label>
 <label>Employer<select id="company"><option value="">All employers</option></select></label>
 <label class="check"><input id="junior" type="checkbox"> Interns & graduates</label>
 ${button('watch','＋ Save alert','primary')}</div>
 <div class="line"><span id="source"></span>${button('refresh','↻ Check feeds')}</div></div>
 <div id="careerNotice" role="status"></div><div id="results"></div>
 <section id="detail" hidden class="pad stack"></section>
 <div id="practice" hidden><div id="setup">${banner('Practice the follow-up.','Bring a project or job description. Explain your decisions, defend a trade-off and leave with a focused exercise.')}
 <div class="practiceGrid"><section class="pad stack"><div class="actions"><h2>Your interview brief</h2>${button('sample','Use sample')}</div>
 <label>Project and target posting<textarea id="brief" maxlength="4000" rows="8" placeholder="What did you build? Include your contribution, technical trade-offs and the role you want."></textarea></label>
 <div class="fields"><label>Track<select id="role">${options(tracks)}</select></label><label>Length<select id="rounds"><option value="3">3 rounds</option><option value="5">5 rounds</option></select></label></div>
 <label>Interviewer<select id="mode">${ai?'<option value="ai">OpenAI · personalized follow-ups</option>':''}<option value="local">Local · fixed question bank</option></select></label>
 <small id="privacy"></small>${button('begin','Start interview →','primary')}</section>
 <section class="pad stack"><h2>What to expect</h2><p>01 &nbsp; Answer one question at a time. The timer measures your pace without cutting you off.</p><p>02 &nbsp; In AI mode, the interviewer challenges a point in your last answer and explains what needs more evidence.</p><p>03 &nbsp; Download your answers, feedback and a practice exercise. The interview stays in this tab until reset or reload.</p>
 ${ai?'':'<p>For AI feedback, set OPENAI_API_KEY in the server environment, restart Nexus and reload. Keep the key out of this form.</p>'}</section></div></div>
 <section id="round" hidden class="pad stack"></section></div>`
 function note(t){$('careerNotice').textContent=t}
 function filter(){return {keyword:$('kw').value,where:$('where').value,company:$('company').value,junior:$('junior').checked}}
 function tabs(){
  for(const b of root.querySelectorAll('.careerNav button')){
   b.classList.toggle('active',b.dataset.career===view)
   if(b.dataset.career==='alerts')b.textContent='Alerts'+(inbox.length?' · '+inbox.length:'')
  }
  const nav=document.querySelector('[data-page=interview]')
  if(nav)nav.classList.toggle('unread',inbox.length>0)
 }
 function switchView(name){
  view=name;limit=12;request++;note('');tabs()
  $('radar').hidden=name!=='search';$('practice').hidden=name!=='practice'
  $('results').hidden=name==='practice';$('detail').hidden=true
  if(name!=='practice')list()
 }
 function persist(){
  if(alerts.length)localStorage.nexusAlerts=JSON.stringify(alerts)
  else localStorage.removeItem('nexusAlerts')
  localStorage.nexusInbox=JSON.stringify(inbox)
  localStorage.nexusSaved=JSON.stringify(saved)
  tabs()
 }
 function posting(j,text,cls=''){
  let url
  try{url=new URL(j.url)}catch{return esc(text)}
  if(url.protocol!=='https:')return esc(text)
  return `<a class="${cls}" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`
 }
 function card(j){
  return `<section class="listing"><div class="jobMeta"><b>${esc(j.company)}</b><small>${esc(j.posted)}</small></div>
  <h2>${posting(j,j.title,'jobLink')}</h2><p>${esc(j.location)||'Location unspecified'}</p>
  ${j.excerpt?`<details><summary>From the job description</summary><p>${esc(j.excerpt)}</p></details>`:''}
  <div class="actions">${posting(j,'Apply ↗','applyJob')}${button('open-'+esc(j.key),'Prepare')}${button('save-'+esc(j.key),saved.some(s=>s.key===j.key)?'★ Saved':'☆ Save')}</div></section>`
 }
 function sources(){
  if(!ranked)return ''
  return `<section class="answers"><div class="jobMeta"><h2>${ranked.insights.length?'AI comparison':'Description search'}</h2>${button('resetSearch','Clear results ×')}</div>
   <p>${esc(ranked.notice||'Ranked by relevance. Check eligibility on the employer site.')}</p>
   ${ranked.insights.map(m=>{
     const i=ranked.jobs.findIndex(j=>j.key===m.key),j=ranked.jobs[i]
     return j?`<article>${posting(j,'['+(i+1)+'] '+j.company+' · '+j.title+' ↗','citation')}<p>${esc(m.reason)}</p><blockquote>“${esc(m.quote)}”</blockquote></article>`:''
   }).join('')}</section>`
 }
 async function findJobs(){
  const query=$('askJobs').value.trim()
  if(!query)return note('Enter a job title or skills to search for.')
  const id=++searchId
  const {company,where,junior}=filter()
  const generate=$('useModel').checked
  $('findStatus').textContent=generate?'Retrieving listings and checking evidence…':'Searching job descriptions…'
  try{
   const result=await api('job-search',{query,company,where,junior,generate})
   if(searchId!==id)return
   ranked=result;limit=12;list()
   $('results').scrollIntoView({block:'start'})
  }finally{if(searchId===id)$('findStatus').textContent=''}
 }
 function list(){
  if(!$('detail').hidden||view==='practice')return
  const items=view==='search'?(ranked?.jobs??(feed?.jobs||[]).filter(j=>matches(j,filter()))):view==='saved'?saved:inbox
  const top=view==='alerts'?`<section class="pad stack"><h2>Saved searches</h2><p>Checks about every 10 minutes while Nexus is open. Background tabs may be delayed. On return, the next check catches still-listed matches. New results stay here until cleared.</p>
  ${alerts.map((a,i)=>`<div class="line"><span>${esc([a.filter.keyword||'All roles',a.filter.where||'Anywhere',a.filter.company,a.filter.junior?'Early career':''].filter(Boolean).join(' · '))}</span>${button('remove-'+i,'Remove')}</div>`).join('')||'<small>Use Save alert on Job radar to add a search.</small>'}
  <div class="actions">${button('notify',localStorage.nexusNotify==='yes'?'Disable desktop alerts':'Enable desktop alerts','accent')}${button('clear','Clear inbox')}</div></section>`:''
  $('results').innerHTML=top+(view==='search'?sources():'')+`<div class="line"><h2>${items.length} ${view==='search'?'matching roles':view==='saved'?'bookmarks':'new matches'}</h2><small>${view==='search'?(ranked?'Up to 12 closest matches':'First published · newest first'):'Confirm availability on the employer site'}</small></div>
   <div class="jobsGrid">${items.slice(0,limit).map(card).join('')}</div>
   ${items.length>limit?button('more','Show more'):''}${!items.length&&view==='search'?'<p>'+(loading?'Checking public employer feeds…':'Try clearing the location or using fewer filters.')+'</p>':''}`
 }
 async function refresh(){
  if(loading)return
  loading=true;$('source').textContent='Checking employer feeds…';root.querySelector('[data-career=watch]').disabled=true
  try{
   const data=await api('jobs')
   feed=data
   const previous=$('company').value
   $('company').innerHTML='<option value="">All employers</option>'+options(data.sources);$('company').value=previous
   $('source').textContent=(data.sources.length-data.failed.length)+' of '+data.sources.length+' boards · '+new Date(data.checked*1000).toLocaleTimeString()+' · cached up to 10 min'+(data.failed.length?' · Unavailable: '+data.failed.join(', '):'')
   const hits=new Map()
   for(const alert of alerts)for(const j of observe(alert,feed))hits.set(j.key,j)
   inbox=[...hits.values(),...inbox.filter(j=>!hits.has(j.key))].slice(0,100)
   persist()
   if(hits.size&&localStorage.nexusNotify==='yes'&&window.Notification?.permission==='granted'){
    try{
     const first=hits.values().next().value
     const notice=new Notification('Nexus · '+hits.size+' new matches',{body:first.company+' · '+first.title,tag:'nexus-jobs'})
     notice.onclick=()=>{window.focus();document.querySelector('[data-page=interview]').click();switchView('alerts');notice.close()}
    }catch{note('Desktop notifications unavailable. Check your Alerts inbox.')}
   }
  }catch{$('source').textContent='Refresh failed. Check the server and network. Any results shown are from the previous check.'}
  finally{loading=false;root.querySelector('[data-career=watch]').disabled=!feed?.jobs.length;list()}
 }
 function lookup(id){return [...(feed?.jobs||[]),...(ranked?.jobs||[]),...saved,...inbox].find(j=>j.key===id)}
 async function openJob(j){
  const stamp=++request
  note('')
  job=j;description=''
  $('results').hidden=$('radar').hidden=true;$('detail').hidden=false
  $('detail').innerHTML=`<div class="actions">${button('back','← Back')}${posting(j,'Apply on employer site ↗','applyJob')}</div>
  <h2>${esc(j.title)}</h2><p>${esc(j.company+' · '+j.location)}</p><div class="practiceGrid"><div id="posting">Loading description…</div>
  <div class="stack"><label>Your skills and projects<textarea id="profile" rows="6" maxlength="3000" placeholder="Paste relevant experience without personal contact details.">${esc(profile)}</textarea></label>
  ${button('mock','Practice this job →','primary')}${button('fit','✧ Analyze fit with OpenAI','accent')}
  <small>${ai?'Analysis sends your profile and up to 9,000 characters of the posting through this server to OpenAI. API fees may apply.':'AI fit review requires OPENAI_API_KEY on the server. Local practice is available.'}</small><p id="fitResult" role="status"></p></div></div>`
  const similar=related(j,feed?.jobs||[])
  if(similar.length)$('detail').insertAdjacentHTML('beforeend','<h2>Related openings</h2><small>Based on shared title words and location across all boards</small><div class="stack">'+similar.map(item=>button('open-'+esc(item.key),esc(item.title+' · '+item.company+' · '+item.location),'similar')).join('')+'</div>')
  $('detail').scrollIntoView({block:'start'})
  $('profile').oninput=e=>{profile=e.target.value;$('fitResult').textContent=''}
  try{
   const res=await api('job',{key:j.key})
   if(request===stamp){description=res.description;$('posting').textContent=description}
  }catch(e){if(request===stamp)$('posting').textContent=e.message}
 }
 function privacy(){
  $('privacy').textContent=$('mode').value==='ai'?'Each turn sends your brief and interview transcript through this server to OpenAI. Remove sensitive data. API charges may apply.':'Fixed questions and self-review prompts stay in this tab. No AI evaluation.'
 }
 function setup(){session=null;clearInterval(timer);$('round').hidden=true;$('setup').hidden=false;privacy()}
 function renderRound(){
  const s=session,n=s.history.length,done=n===s.rounds,last=s.history.at(-1)
  $('setup').hidden=true;$('round').hidden=false
  const feedback=t=>`<div class="reviewBox"><b>${s.ai?'Strength':'Self-check'}</b><p>${esc(t.strength)}</p><b>${s.ai?'Gap to address':'Practice prompt'}</b><p>${esc(t.gap)}</p></div>`
  $('round').innerHTML=`<div class="jobMeta"><span class="badge">${esc(s.role)} · ${s.ai?'OpenAI':'Local'}</span>${button('reset','End & reset')}</div>
  <div class="track"><div style="width:${n/s.rounds*100}%"></div></div>`+(done?
  `<h2>Session review</h2><p>${esc(s.drill)}</p>${button('report','↓ Download practice report','primary')}${s.history.map((t,i)=>`<details><summary>Round ${i+1} · ${t.seconds}s · ${esc(t.question)}</summary><p>${esc(t.answer)}</p>${feedback(t)}</details>`).join('')}`:
  `${last?feedback(last):''}<div class="jobMeta"><span class="label">ROUND ${n+1} OF ${s.rounds}</span><span id="clock">0s</span></div><h2>${esc(s.question)}</h2>
   <textarea id="response" maxlength="2000" rows="7" placeholder="Explain your reasoning and include an example…"></textarea>
   ${button('submit',n+1===s.rounds?'Finish & review':'Submit answer →','primary')}`)
  clearInterval(timer);s.started=Date.now()
  if(!done)timer=setInterval(()=>{$('clock').textContent=Math.floor((Date.now()-s.started)/1000)+'s'},1000)
 }
 async function turn(begin){
  const s=begin?{context:$('brief').value.trim(),role:$('role').value,rounds:+$('rounds').value,ai:$('mode').value==='ai',history:[]}:session
  if(!s.context)throw Error('Add your project or use the sample.')
  const history=s.history.map(({question,answer})=>({question,answer}))
  let seconds=0
  if(!begin){
   const answer=$('response').value.trim()
   if(!answer)throw Error('Write an answer first.')
   seconds=Math.round((Date.now()-s.started)/1000)
   history.push({question:s.question,answer})
  }
  const reply=s.ai?await api('interview',{role:s.role,rounds:s.rounds,context:s.context,history}):{
   question:questions[tracks.indexOf(s.role)][history.length],
   strength:'Did you distinguish your own work from the team’s work?',
   gap:'Give a concrete example, an alternative you considered and how you tested the result.',
   drill:'Pick the least specific answer and repeat it in 90 seconds with one measured result or a measurement plan.'}
  if(!begin)s.history.push({...history.at(-1),seconds,strength:reply.strength,gap:reply.gap})
  s.question=reply.question;s.drill=reply.drill;session=s;renderRound()
 }
 function report(){
  const text=[session.role,session.ai?'OpenAI feedback':'Self-review',...session.history.map(t=>[t.question,t.seconds+' seconds',t.answer,t.strength,t.gap].join('\n')),session.drill].join('\n\n')
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));a.download='nexus-interview.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 }
 async function action(a){
  if(['search','saved','alerts','practice'].includes(a))return switchView(a)
  if(a==='back')return switchView(view)
  if(a==='findJobs')return findJobs()
  if(a==='resetSearch'){ranked=null;$('askJobs').value='';list()}
  if(a==='refresh'){ranked=null;return refresh()}
  if(a==='more'){limit+=12;list()}
  if(a.startsWith('open-'))return openJob(lookup(a.slice(5)))
  if(a.startsWith('save-')){
   const id=a.slice(5)
   saved=saved.some(j=>j.key===id)?saved.filter(j=>j.key!==id):[lookup(id),...saved]
   persist();list()
  }
  if(a==='watch'){
   if(!feed?.jobs.length)return note('Wait for a successful feed check.')
   const f=filter()
   if(alerts.some(a=>JSON.stringify(a.filter)===JSON.stringify(f)))return note('This search is already saved.')
   if(alerts.length>=10)return note('Remove a search first. Up to ten can be active.')
   const alert={filter:f,seen:{}}
   observe(alert,feed);alerts.push(alert);persist();switchView('alerts');note('Saved. Only future matches will trigger an alert.')
  }
  if(a.startsWith('remove-')){alerts.splice(+a.slice(7),1);persist();list()}
  if(a==='clear'){inbox=[];persist();list()}
  if(a==='notify'){
   if(localStorage.nexusNotify==='yes')localStorage.removeItem('nexusNotify')
   else if(window.Notification&&await Notification.requestPermission()==='granted')localStorage.nexusNotify='yes'
   else note('Desktop alerts need browser permission on localhost or HTTPS. In-app alerts remain on.')
   list()
  }
  if(a==='sample')$('brief').value='I built a study planner for small groups. It assigns quizzes, tracks progress and retries failed submissions. I want to explain how I prevent duplicate attempts.'
  if(a==='mock'){
   if(session&&!confirm('Replace the current interview?'))return
   setup()
   const heading=job.company+' · '+job.title+' · '+job.location
   $('brief').value=(heading+'\n'+profile.slice(0,1500)+'\n'+description).slice(0,4000)
   $('role').selectedIndex=['IMC','Jane Street','Jump Trading','DRW','Tower Research'].includes(job.company)?1:/backend/i.test(job.title)?2:0
   switchView('practice');root.scrollIntoView({block:'start'})
  }
  if(a==='fit'){
   if(!ai)return note('Set OPENAI_API_KEY on the server and reload to enable fit analysis.')
   if(!profile.trim()||!description)return note('Enter your experience and wait for the description.')
   const output=$('fitResult'),snapshot=profile
   output.textContent='Comparing the requirements…'
   try{
    const res=await api('fit',{profile,posting:(job.company+' '+job.title+' '+job.location+'\n'+description).slice(0,9000)})
    if(snapshot===profile)output.textContent=res.text
   }catch(e){output.textContent=e.message}
  }
  if(a==='begin'||a==='submit')await turn(a==='begin')
  if(a==='reset'&&confirm('Clear the current interview and feedback?'))setup()
  if(a==='report')report()
 }
 root.addEventListener('click',async e=>{
  const b=e.target.closest('[data-career]')
  if(!b||busy)return
  note('');busy=true;b.disabled=true
  const old=b.textContent
  if(['begin','submit'].includes(b.dataset.career))b.textContent='Preparing…'
  try{await action(b.dataset.career)}catch(err){note(err.message)}
  finally{busy=false;b.disabled=false;if(b.textContent==='Preparing…')b.textContent=old}
 })
 for(const id of ['kw','where','company','junior'])$(id).oninput=()=>{ranked=null;searchId++;$('findStatus').textContent='';limit=12;list()}
 $('askJobs').onkeydown=e=>{if(e.key==='Enter')root.querySelector('[data-career=findJobs]').click()}
 $('mode').onchange=privacy
 window.addEventListener('storage',e=>{
  if(['nexusSaved','nexusAlerts','nexusInbox'].includes(e.key)){
   saved=getStore('nexusSaved',[]);alerts=getStore('nexusAlerts',[]);inbox=getStore('nexusInbox',[])
   tabs();list()
  }
 })
 privacy();tabs();refresh()
 setInterval(()=>{if(alerts.length)refresh()},600000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&alerts.length&&Date.now()-(feed?.checked||0)*1000>=600000)refresh()})
}
