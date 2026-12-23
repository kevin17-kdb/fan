// Deterministic ray tracer. Pixel seeds depend only on position and sample index.
const {sin,cos,sqrt,pow,abs,max,min,exp,imul}=Math
const palettes={
 Eclipse:[[17,13,57],[155,102,238],[255,148,116],[255,236,178]],
 Solstice:[[45,15,42],[221,70,54],[255,170,52],[255,247,200]],
 Glacier:[[2,18,43],[16,114,171],[123,238,227],[232,255,240]]
}
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
function noise(i){
 let n=imul(i,1597334677)
 n=imul(n^(n>>>13),2246822507)
 return ((n^(n>>>16))>>>0)/4294967296
}
function smooth(x){
 const i=Math.floor(x),t=x-i
 return noise(i)*(1-t*t*(3-2*t))+noise(i+1)*t*t*(3-2*t)
}
function sky(x,y,z,p){
 const h=abs(y),u=Math.atan2(x,z)
 const dist=sqrt((u-.32)**2+(h-.143)**2)
 let c=mix(p[0],p[1],exp(-h*4.2))
 c=mix(c,p[2],exp(-h*9))
 c=mix(c,p[3],min(1,.55*exp(-dist*6)+(dist<.106?.98:0)))
 for(let n=0;n<4;n++){
  let a=u*7+34*n+87,v=0
  for(let k=1;k<128;k*=2)v+=smooth(a*k)/k
  if(h<(.126-.022*n)*v*(.5+min(1,abs(u-.26)*2)))c=mix(p[0],p[1],.53-.15*n)
 }
 if(h>.2&&noise((u*1300|0)+(h*1200|0)*2048)>.9985)c=mix(c,p[3],.6)
 return c
}
export const defaults=[[-.88,1.13,4.8,1.08],[.79,.53,4.25,.51],[1.75,.27,4.9,.26],[-2.34,.31,4,.29]]
function trace(x,y,z,p,balls){
 let ox=0,oy=1.03,oz=0,weight=1
 for(let bounce=0;bounce<5;bounce++){
  let t=y<0?-oy/y:1e6,obj=null
  for(const b of balls){
   const dx=b[0]-ox,dy=b[1]-oy,dz=b[2]-oz
   const m=dx*x+dy*y+dz*z,k=m*m-dx*dx-dy*dy-dz*dz+b[3]*b[3]
   if(k>0&&m-sqrt(k)>.0001&&m-sqrt(k)<t){t=m-sqrt(k);obj=b}
  }
  if(t>300){
   const rgb=sky(x,y,z,p)
   return rgb.map(v=>v*weight)
  }
  ox+=t*x;oy+=t*y;oz+=t*z
  let nx,ny,nz
  if(obj){
   nx=(ox-obj[0])/obj[3];ny=(oy-obj[1])/obj[3];nz=(oz-obj[2])/obj[3]
   weight*=.96
  }else{
   const u=ox*8,v=oz*30
   nx=.012*sin(u+cos(v))+.012*sin(u*2.2+v)
   nz=.023*sin(v+sin(u*.65))+.02*cos(2*v+u)+.011*sin(5*v+u*.9)+.009*sin(8.3*v+1.6*u)
   ny=1
   let norm=sqrt(nx*nx+ny*ny+nz*nz);nx/=norm;ny/=norm;nz/=norm
   weight*=.83
  }
  const dot=2*(x*nx+y*ny+z*nz)
  x-=dot*nx;y-=dot*ny;z-=dot*nz
 }
 return [14,10,27]
}
export function render({width:w,height:h,scene,samples,tile,spheres}){
 const tw=w/16,th=h/10,count=sqrt(samples),pixels=new Uint8ClampedArray(tw*th*3)
 let i=0
 for(let row=0;row<th;row++)for(let col=0;col<tw;col++){
  const px=tile%16*tw+col,py=Math.floor(tile/16)*th+row
  let r=0,g=0,b=0
  for(let s=0;s<samples;s++){
   const seed=(py*w+px)*samples+s
   const x=(px+(s%count+noise(seed))/count-w/2)*1.47/w
   const y=(h/2-py-(Math.floor(s/count)+noise(seed+987))/count)*1.47/w-.055
   const len=sqrt(1+x*x+y*y)
   const c=trace(x/len,y/len,1/len,palettes[scene],spheres||defaults)
   r+=c[0];g+=c[1];b+=c[2]
  }
  pixels[i++]=r/samples;pixels[i++]=g/samples;pixels[i++]=b/samples
 }
 return pixels
}
