// Keep interactive replay bounded: each imported exchange is inspected twice.
import {parseInputJSON, fixtureIssues, contractIssues, inspect} from './engine.mjs'

function input(label, text, limit){
 if(typeof text!=='string'||text.length>limit)throw Error(label+' exceeds '+limit+' UTF-16 code units')
 try{return parseInputJSON(text)}catch(e){throw Error(label+': '+e.message)}
}
function valid(label, issues){
 if(issues.length)throw Error(label+': '+issues.slice(0,3).map(i=>(i.pointer||'(root)')+' '+i.message).join('; '))
}
// Use a conservative combined size budget, not just independent length caps.
function nodes(value){
 return value!==null&&typeof value==='object'
  ? Object.values(value).reduce((sum,child)=>sum+nodes(child),1) : 1
}
export function replay(oldText, newText, fixtureText){
 const collection=input('Collection',fixtureText,65536)
 if(!Array.isArray(collection)||collection.length<1||collection.length>50)throw Error('Collection must contain 1–50 labeled fixtures')
 valid('Collection',fixtureIssues(collection))
 const baseline=input('Baseline',oldText,65536),candidate=input('Candidate',newText,65536)
 if(nodes(collection)*(nodes(baseline)+nodes(candidate))>400000)
  throw Error('Combined replay exceeds the browser work limit; split the cases or reduce the contracts')
 valid('Baseline',contractIssues(baseline));valid('Candidate',contractIssues(candidate))
 const totals={'New regression':0,Recovered:0,'Still failing':0,Stable:0}
 const results=collection.map(f=>{
  const before=inspect(baseline,f.exchange),after=inspect(candidate,f.exchange)
  const oldMet=before.pass===f.expected,newMet=after.pass===f.expected
  const outcome=oldMet?(newMet?'Stable':'New regression'):(newMet?'Recovered':'Still failing')
  totals[outcome]++
  return {id:f.id,expected:f.expected,before,after,outcome}
 })
 return {kind:'release-replay',baseline,candidate,fixtures:collection,totals,results}
}
