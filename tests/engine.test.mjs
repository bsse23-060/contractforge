import test from 'node:test'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {schemaIssues,validate,contractIssues,inspect,diffContracts,runSuite,fixtureIssues,parseInputJSON} from '../src/engine.mjs'
import {v1,v2,fixtures} from '../src/fixtures.mjs'
test('every deterministic expectation is met',()=>{const results=runSuite(v1,fixtures);assert.equal(results.length,12);assert.equal(results.filter(r=>r.consistent).length,12);assert.equal(results.filter(r=>r.pass).length,4)})
test('strict integer and numeric inclusivity',()=>{const s={type:'integer',minimum:1,maximum:100};assert.deepEqual(validate(1,s),[]);assert.deepEqual(validate(100,s),[]);assert.equal(validate(0,s)[0].code,'minimum');assert.equal(validate(101,s)[0].code,'maximum');assert.equal(validate(2.5,s)[0].code,'type');assert.equal(validate('2',s)[0].code,'type')})
test('required property and closed object',()=>{const s={type:'object',required:['sku'],properties:{sku:{type:'string'}},additionalProperties:false};assert.equal(validate({},s)[0].code,'required');assert.equal(validate({sku:'ABC',x:2},s)[0].pointer,'/x')})
test('escaped pointer and nested arrays',()=>{const s={type:'object',properties:{'a/b~c':{type:'array',items:{type:'number'}}}};assert.equal(validate({'a/b~c':[1,'two']},s)[0].pointer,'/a~1b~0c/1')})
test('code point string length counts emoji as one',()=>{assert.deepEqual(validate('😀',{type:'string',maxLength:1}),[])})
test('invalid schema keywords blocked rather than silently ignored',()=>{assert.equal(schemaIssues({type:'string',format:'email'})[0].code,'unsupported');assert.ok(schemaIssues({type:'integer',minimum:3,maximum:2}).some(e=>e.code==='bound-order'));assert.ok(schemaIssues({type:'array'}).length)})
test('invalid required/enum and keyword type flagged',()=>{assert.ok(schemaIssues({type:'object',required:['x']}).length);assert.ok(schemaIssues({type:'integer',enum:[1,1]}).length);assert.ok(schemaIssues({type:'boolean',maxLength:1}).length)})
test('invalid status keys and routes and duplicate operations blocked',()=>{const c=structuredClone(v1);c.operations.push(c.operations[0]);assert.ok(contractIssues(c).some(e=>e.code==='duplicate'));assert.ok(contractIssues({name:'X',operations:[{method:'GET',path:'/a?q=x',responses:{default:{type:'string'}}}]}).every(e=>['path','status'].includes(e.code)))})
test('distinguishes request versus response issues',()=>{const ex=structuredClone(fixtures[0].exchange);ex.request.quantity=101;ex.response.id='bad';const r=inspect(v1,ex);assert.equal(r.issues.length,2);assert.deepEqual(r.issues.map(x=>x.phase),['request','response'])})
test('status string not silently coerced',()=>{const e={...fixtures[0].exchange,status:'201'};assert.equal(inspect(v1,e).issues[0].code,'status')})
test('no body and unknown route',()=>{assert.equal(inspect(v1,{method:'GET',path:'/reservations',request:{},status:200,response:[]}).issues[0].code,'unexpected-body');assert.equal(inspect(v1,{method:'GET',path:'/missing'}).issues[0].code,'operation');assert.equal(inspect(v1,null).issues[0].code,'exchange')})
test('unchanged schemas do not report breaking changes',()=>assert.deepEqual(diffContracts(v1,v1).changes,[]))
test('directional diff spots narrowed requests and broadened responses',()=>{const r=diffContracts(v1,v2);assert.ok(r.valid);assert.ok(r.changes.some(x=>x.pointer.endsWith('/maximum')&&x.severity==='breaking'));assert.ok(r.changes.some(x=>x.pointer.endsWith('/required/sku')&&x.severity==='breaking'));assert.ok(r.changes.some(x=>x.pointer.endsWith('/enum')&&x.severity==='breaking'));assert.ok(r.changes.some(x=>x.pointer.endsWith('/409')&&x.severity==='breaking'));assert.ok(r.changes.some(x=>x.message==='New operation'))})
test('request loosening and response narrowing compatible',()=>{const c=structuredClone(v1);c.operations[0].request.properties.quantity.maximum=200;c.operations[0].responses[201].properties.quantity.maximum=50;assert.equal(diffContracts(v1,c).changes.filter(x=>x.severity==='breaking').length,0)})
test('open object additional fields may violate old client contract',()=>{const c=structuredClone(v1);c.operations[0].responses[201].additionalProperties=true;assert.ok(diffContracts(v1,c).changes.some(x=>x.pointer.endsWith('/additionalProperties')&&x.severity==='breaking'))})
test('schema-invalid contract diff refuses comparator',()=>{const c=structuredClone(v2);c.operations[0].request.minimum=2;assert.equal(diffContracts(v1,c).valid,false)})

test('prototype-shaped type names are rejected without throwing',()=>{
 for(const type of ['constructor','__proto__','toString',null,{},[]])assert.ok(schemaIssues({type}).some(e=>e.code==='type'))
})
test('unknown contract and operation metadata do not silently pass',()=>{
 const c=structuredClone(v1);c.openapi='3.1.0';c.operations[0].headers={}
 assert.equal(contractIssues(c).filter(e=>e.code==='unsupported').length,2)
})
test('invalid suite metadata fails closed even for all-negative fixtures',()=>{
 const c=structuredClone(v1);c.operations=[]
 assert.throws(()=>runSuite(c,[fixtures[2]]),/Invalid suite configuration/)
 for(const f of [[],null,[null],[{...fixtures[0],expected:'true'}],[fixtures[0],fixtures[0]]]){
  assert.ok(fixtureIssues(f).length);assert.throws(()=>runSuite(v1,f),/Invalid suite configuration/)
 }
})
test('explicit malformed exchanges remain useful negative fixtures',()=>{
 assert.equal(runSuite(v1,[{id:'bad',title:'Malformed exchange',expected:false,exchange:null}])[0].consistent,true)
})
test('candidate run identifies exact regressions in original collection',()=>{
 assert.deepEqual(runSuite(v2,fixtures).filter(r=>!r.consistent).map(r=>r.id),['CF-01','CF-02','CF-08'])
})
test('invalid comparison indicates which document failed',()=>{
 const c=structuredClone(v2);c.operations=[]
 assert.equal(diffContracts(v1,c).issues[0].document,'candidate')
 assert.equal(diffContracts(c,v2).issues[0].document,'baseline')
})
test('CLI separates invalid input from regression exit codes',()=>{
 const dir=mkdtempSync(join(tmpdir(),'contractforge-cli-'))
 try{
  const good=join(dir,'good.json'),bad=join(dir,'bad.json'),suite=join(dir,'suite.json'),invalid=join(dir,'invalid.json'),exchange=join(dir,'exchange.json'),candidate=join(dir,'candidate.json')
  for(const [p,o] of [[good,v1],[candidate,v2],[bad,{name:'broken',operations:[]}],[suite,fixtures],[invalid,[]],[exchange,fixtures[0].exchange]])writeFileSync(p,JSON.stringify(o))
  const cli=(...args)=>spawnSync(process.execPath,['scripts/cli.mjs',...args],{encoding:'utf8'}).status
  assert.equal(cli('run',good,suite),0)
  assert.equal(cli('run',candidate,suite),1)
  assert.equal(cli('run',bad,suite),2)
  assert.equal(cli('run',good,invalid),2)
  assert.equal(cli('inspect',bad,exchange),2)
  assert.equal(cli('diff',good,bad),2)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('an RFC 6901 root pointer is distinct from an empty property name',()=>{
 assert.equal(validate(false,{type:'integer'})[0].pointer,'')
 assert.equal(validate({'':false},{type:'object',properties:{'':{type:'integer'}}})[0].pointer,'/')
})

test('bounded input rejects overflow numbers and excessive nesting before evidence is lost',()=>{
 for(const raw of ['1e400','-1e400','9007199254740993','{"extra":1e400}','['.repeat(66)+'0'+']'.repeat(66),'"'+'a'.repeat(524288)+'"','['+'0,'.repeat(100000)+'0]'])assert.throws(()=>parseInputJSON(raw))
 assert.deepEqual(parseInputJSON('{"x":1.25,"y":9007199254740991}'),{x:1.25,y:Number.MAX_SAFE_INTEGER})
})

test('duplicate object members are rejected at every depth, including escaped equivalent keys',()=>{
 for(const raw of ['{"id":1,"id":2}','{"outer":[{"a":1,"\u0061":2}]}','{"__proto__":1,"__proto__":2}'])assert.throws(()=>parseInputJSON(raw),/duplicate object member/)
 assert.deepEqual(parseInputJSON('{"a":{"id":1},"b":{"id":2},"id":3,"text":"{\\"id\\":9}"}'),{a:{id:1},b:{id:2},id:3,text:'{"id":9}'})
})
test('JSON evidence rejects a noninteger token that becomes an integer through rounding or underflow',()=>{
 for(const input of ['1.0000000000000001','0.99999999999999999','1e-400','-1e-400','9007199254740990.9','{"count":2.00000000000000001}'])assert.throws(()=>parseInputJSON(input),/rounded to an integer/);
 assert.deepEqual(parseInputJSON('[1.0,100e-2,0e-400,1.01,1e-320]'),[1,1,0,1.01,1e-320]);
});
