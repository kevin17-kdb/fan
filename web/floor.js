// Orthographic projection with depth-sorted machine groups and screen-space labels.
export function floor(canvas,onSelect){
 const ctx=canvas.getContext('2d'),pi=Math.PI
 let yaw=.73,zoom=1,nodes=[],selected='',hit=[],drag,offset=0
 const project=(x,y,h)=>[(x*Math.cos(yaw)-y*Math.sin(yaw)),(x*Math.sin(yaw)+y*Math.cos(yaw))*.52-h]
 const line=(p,color,width=1,fill=null)=>{
  ctx.beginPath();p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y))
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  if(color){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
 }
 const glow=(x,y,r,color)=>{
  const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent')
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)
 }
 function box(x,y,z,w,h,top,side,edge){
  const a=w/2,points=[[-a,-a],[a,-a],[a,a],[-a,a]]
  const plane=v=>points.map(([i,j])=>project(x+i,y+j,v))
  const u=plane(z+h),v=plane(z)
  for(let i=0;i<4;i++){
   let j=(i+1)%4
   if(u[i][0]>u[j][0]){
    line([u[i],u[j],v[j],v[i]],edge,.8,side)
    if(u[i][1]<u[j][1])line([u[i],u[j],v[j],v[i]],null,0,'#0003')
   }
  }
  line(u,edge,.9,top)
 }
 function server(x,y,n,core,time){
  const [a,b]=project(x,y,0),c=core?'#adffce':n.off?'#ff875d':n.busy?'#c6ff72':'#65dad4'
  const size=core?106:68
  glow(a,b,size*1.3,c+'26')
  box(x,y,0,size+18,5,'#122027','#070f13','#31404a')
  box(x,y,6,size+7,3,c+'33',c+'88',c)
  box(x,y,10,size+4,7,'#202e37','#0b111b','#42525e')
  if(core){
   for(let i=0;i<4;i++)box(x,y,18+6*i,96-i*5,4,'#34434e','#121a24','#526270')
   const z=48+Math.sin(time*.002)*3
   glow(a,b-75,100,'#73ffc544')
   box(x,y,z,65,61,'#8cffeaa6','#4ddfbc66','#a1ffdd')
   for(let i=0;i<=4;i++)box(x,y,z+i*12,51,1,'#75ffbb33','#84ffbbaa','#acffdf88')
   box(x,y,z+62,40,2,'#baffd1','#91fbce','#dcfff5')
   glow(a,b-88,55,'#a8ffcf88')
  }else{
   for(let s=0;s<3;s++){
    const z=18+s*15
    box(x,y,z,61,12,'#3a4855','#16212b','#56626c')
    for(let dir of [-1,1]){
     if(Math.sin(yaw)*dir>0){
      for(let i=-24;i<25;i+=4)line([project(x+dir*31,y+i,z+3),project(x+dir*31,y+i,z+9)],'#030a10',1.8)
     }
     if(Math.cos(yaw)*dir>0){
      line([project(x-23,y+dir*31,z+6),project(x+8,y+dir*31,z+6)],'#060b12',5)
      line([project(x-22,y+dir*31,z+6),project(x+(n.busy?6:-5),y+dir*31,z+6)],c,1.7)
      for(let i=15;i<25;i+=5)line([project(x+i,y+dir*31,z+4),project(x+i,y+dir*31,z+8)],c,1.7)
     }
    }
   }
   box(x,y,64,62,4,'#435563','#122334','#798997')
   box(x,y,68,49,1,'#192530','#172132','#0a151d')
   for(let i=-19;i<20;i+=4)line([project(x+i,y-19,70),project(x+i,y+19,70)],'#455764',1.5)
   if(n.busy)glow(a,b-46,52,c+'44')
  }
 }
 function draw(time){
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height
  if(!w||!h)return
  const ratio=Math.min(devicePixelRatio,2)
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=w*ratio;canvas.height=h*ratio}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h)
  const count=nodes.length
  const sc=Math.min(w/(count>6?1040:765),h/(count>6?720:485))*zoom
  const mid=h*.57
  ctx.save();ctx.translate(w/2,mid);ctx.scale(sc,sc)
  for(let i=-32;i<=32;i++){
   const c=i%5?'#20303688':'#29404799'
   line([project(i*36,-1250,0),project(i*36,1250,0)],c,.7)
   line([project(-1250,i*36,0),project(1250,i*36,0)],c,.7)
  }
  for(const r of [109,119,320]){
   ctx.beginPath();ctx.ellipse(0,0,r,r*.52,0,0,2*pi);ctx.strokeStyle='#5ec3c240';ctx.setLineDash([4,5]);ctx.stroke();ctx.setLineDash([])
  }
  const items=nodes.map((n,i)=>{
   const angle=i*2*pi/count
   const radius=count>6?395:count===4?282:240
   return {x:radius*Math.cos(angle),y:radius*Math.sin(angle),n}
  })
  for(const {x,y,n} of items){
   const q=project(x,y,0),c=n.off?'#bb7250':n.busy?'#aaff94':'#59c5bb'
   line([[0,0],q],'#07151c',10);line([[0,0],q],c+'33',6);line([[0,0],q],c,1.4)
   if(!n.off)for(let k=0;k<3;k++){
    const f=((time*.00035+k/3)%1),a=q[0]*f,b=q[1]*f
    glow(a,b,13,c);line([[a,b],[a-q[0]*.045,b-q[1]*.045]],'#dcfff0',2)
   }
  }
  items.push({x:0,y:0,n:{},core:true})
  items.sort((a,b)=>project(a.x,a.y,0)[1]-project(b.x,b.y,0)[1])
  items.forEach(t=>server(t.x,t.y,t.n,t.core,time))
  ctx.restore()
  hit=[]
  for(const {x,y,n,core} of items){
   if(core)continue
   const [a,b]=project(x,y,0),xx=w/2+a*sc,yy=mid+b*sc
   const label=n.label,fs=w<520?10:12
   ctx.font='500 '+fs+'px monospace';ctx.textAlign='center'
   const width=ctx.measureText(label).width+33,l=Math.max(width/2+4,Math.min(w-width/2-4,xx)),t=Math.max(18,Math.min(h-18,yy+(b>0?40:-112)*sc))
   ctx.fillStyle='#0e171ef5';ctx.strokeStyle=n.id===selected?'#c1ff99':'#3b515a'
   ctx.beginPath();ctx.roundRect(l-width/2,t-12,width,24,6);ctx.fill();ctx.stroke()
   ctx.fillStyle=n.off?'#ff875d':n.busy?'#b9ff80':'#54d5c3'
   ctx.beginPath();ctx.arc(l-width/2+11,t,3,0,pi*2);ctx.fill()
   ctx.fillStyle='#deebed';ctx.fillText(label,l+6,t+4)
   hit.push({xx,yy,l,t,id:n.id,width,sc})
  }
 }
 canvas.onpointerdown=e=>{drag=[e.clientX,yaw];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{if(drag)yaw=drag[1]+(e.clientX-drag[0])*.008}
 canvas.onpointerup=e=>{
  if(drag&&Math.abs(drag[0]-e.clientX)<5){
   const a=hit.find(v=>Math.hypot(e.offsetX-v.xx,e.offsetY-v.yy+35*v.sc)<52*v.sc||(Math.abs(e.offsetX-v.l)<v.width/2&&Math.abs(e.offsetY-v.t)<14))
   if(a)onSelect(a.id)
  }drag=null
 }
 canvas.onpointercancel=()=>drag=null
 function animate(t){if(t-offset>40){draw(t);offset=t}requestAnimationFrame(animate)}
 requestAnimationFrame(animate)
 return {update:(ns,id)=>{nodes=ns;selected=id},zoom:k=>{zoom=k?Math.max(.65,Math.min(1.6,zoom+k)):1;if(!k)yaw=.73}}
}
