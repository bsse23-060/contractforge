import test from 'node:test'
import assert from 'node:assert/strict'
import {replay} from '../src/replay.mjs'
import {v1,v2,fixtures} from '../src/fixtures.mjs'
const J=JSON.stringify
const call=(c=v1,n=v2,fs=fixtures)=>replay(J(c),J(n),J(fs))

test('same local fixtures, both real engines: three newly violated expectations',()=>{
 const r=call()
 assert.deepEqual(r.totals,{'New regression':3,Recovered:0,'Still failing':0,Stable:9})
 assert.deepEqual(r.results.filter(x=>x.outcome==='New regression').map(x=>x.id),['CF-01','CF-02','CF-08'])
 assert.deepEqual(r.fixtures,fixtures)
 assert.deepEqual(r.baseline,v1);assert.deepEqual(r.candidate,v2)
})
test('labels distinguish new regressions from recoveries and existing failures',()=>{
 const [pass,change,fail]=[fixtures[2],fixtures[0],fixtures[3]]
 const cases=[{...change,id:'regression'}, {...change,id:'recovered',expected:false},
              {...pass,id:'stable'}, {...fail,id:'prior',expected:true}]
 const r=call(v1,v2,cases)
 assert.deepEqual(r.results.map(x=>x.outcome),['New regression','Recovered','Stable','Still failing'])
 assert.equal(r.results[0].before.pass,true);assert.equal(r.results[0].after.pass,false)
 assert(r.results[0].after.issues.some(x=>x.pointer==='/warehouse'))
})
test('preserve explicit non-object exchanges and reject malformed configuration',()=>{
 const r=call(v1,v1,[{id:'n',title:'null exchange',expected:false,exchange:null}])
 assert.equal(r.results[0].outcome,'Stable');assert.equal(r.fixtures[0].exchange,null)
 for(const f of [[],{},[fixtures[0],fixtures[0]],Array.from({length:51},(_,i)=>({...fixtures[0],id:String(i)}))])
  assert.throws(()=>call(v1,v2,f),/Collection/)
 assert.throws(()=>call({},v2),/Baseline/);assert.throws(()=>call(v1,{}),/Candidate/)
 const large=[{...fixtures[0],exchange:{response:Array(6000).fill(null)}}]
 assert.throws(()=>call(v1,v2,large),/work limit/)
 assert.throws(()=>replay(J(v1),J(v2),' '.repeat(65537)),/65536/)
 assert.throws(()=>replay(J(v1),J(v2),'[{"id":"a","id":"b"}]'),/duplicate/)
})
