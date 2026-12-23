import {calculator} from '../web/calc.js'
import assert from 'node:assert/strict'
const calc=calculator([['2','3','=A1*B1'],['5','4','=A2*B2'],['=A3','=1/0','=SUM(C1:C2)'],['=(2+3)*-4','=Z99','=alert(1)']])
for(const [k,v] of Object.entries({C1:6,C3:26,A3:'#CYCLE',B3:'#FORMULA',A4:-20,B4:'#REF',C4:'#FORMULA'}))assert.equal(calc(k),v)
console.log('Formula checks passed')
