import {render} from './render.js'
onmessage=({data})=>{
 const bytes=render(data)
 let raw=''
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
 postMessage({rgb:btoa(raw),ticket:data.ticket})
}
