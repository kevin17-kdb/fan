import {calculator} from '../web/calc.js'
import assert from 'node:assert/strict'
const calc=calculator([['2','3','=A1*B1'],['5','4','=A2*B2'],['=A3','=1/0','=SUM(C1:C2)'],['=(2+3)*-4','=Z99','=alert(1)']])
for(const [k,v] of Object.entries({C1:6,C3:26,A3:'#CYCLE',B3:'#FORMULA',A4:-20,B4:'#REF',C4:'#FORMULA'}))assert.equal(calc(k),v)
console.log('Formula checks passed')
import {intent,explore} from '../web/assistant.js'
for(const [q,i] of Object.entries({'stay under ₹2,40,000':'budget','lowest cost':'budget','biggest impact?':'impact','what changed?':'summary','recover my draft':'recovery','publish version':'publish','weather':'unknown'}))assert.equal(intent(q),i)
const base=[['4','3','=A1*B1']],local=[['2','1','=A1*B1']]
const results=explore(base,local,base,['A1','B1'],'C1',7)
assert.equal(results.fit.value,4)
assert.equal(results.cheapest.value,2)
assert.equal(results.effects[0].key,'B1')
assert.equal(results.valid,4)
assert.equal(explore(base,local,base,['A1','B1'],'C1',1).fit,undefined)
console.log('Local intent and planning checks passed')
