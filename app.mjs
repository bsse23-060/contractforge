import {inspect,runSuite,diffContracts,parseInputJSON,contractIssues} from './src/engine.mjs'
import {replay} from './src/replay.mjs'
import {v1,v2,fixtures} from './src/fixtures.mjs'
const $=id=>document.getElementById(id),el=(tag,text='',className='')=>{const n=document.createElement(tag);n.textContent=text;if(className)n.className=className;return n},json=x=>JSON.stringify(x,null,2)
let selected=fixtures[0],report=null,activeContract=v1
const view=(name)=>{
 for(const n of ['inspect','compat','suite','replay']){$(n).hidden=n!==name;const b=$(n+'-tab');if(n===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
 report=null;$('export').disabled=true
 $('case-id').textContent=name==='inspect'?selected.id:name==='compat'?'RELEASE DIFF':name==='replay'?'RELEASE REPLAY':'COLLECTION RUN';$('case-title').textContent=name==='inspect'?selected.title:name==='compat'?'Release compatibility':name==='replay'?'Release replay':'Collection results'
 if(name==='compat')compare()
 if(name==='suite')suite()
 if(name==='replay')invalidateReplay()
}
const pill=(text,good)=>el('span',text,'status-pill '+(good?'good':'bad'))
function selectCase(f,contract=v1){
 selected=f;activeContract=contract;$('inspect-contract').textContent=' / '+contract.name;$('schema').textContent=json(contract);view('inspect');$('case-id').textContent=f.id;$('case-title').textContent=f.title
 $('method').value=f.exchange.method;$('route').value=f.exchange.path;$('status').value=f.exchange.status
 $('request').value=Object.hasOwn(f.exchange,'request')?json(f.exchange.request):'';$('response').value=json(f.exchange.response)
 for(const b of $('cases').children){const active=b.dataset.id===f.id;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))}
 run()
}
for(const f of fixtures){const b=el('button','','case');b.dataset.id=f.id;b.append(el('span',f.exchange.method,'method '+(f.exchange.method==='GET'?'get':'')),el('span',f.title),el('i','','mark '+(f.expected?'pass':'')));b.addEventListener('click',()=>selectCase(f));$('cases').append(b)}
function issueRow(e){const row=el('div','','issue'),info=el('div');row.append(el('strong',e.phase??e.severity,e.severity==='compatible'?'good':''));info.append(el('code',(e.pointer===''?'(root)':e.pointer)+(e.code?' · '+e.code:'')),el('p',e.message));row.append(info);return row}
function save(data){report=data;$('export').disabled=false}
function run(){
 try{
  const exchange={method:$('method').value,path:$('route').value,status:Number($('status').value),response:parseInputJSON($('response').value)}
  if($('request').value.trim())exchange.request=parseInputJSON($('request').value)
  const res=inspect(activeContract,exchange);$('verdict').textContent=res.pass?'Contract satisfied':'Contract violation'
  const b=$('verdict-badge');b.className='status-pill '+(res.pass?'good':'bad');b.textContent=res.pass?'PASS':'REJECT'
  const same=selected.exchange!==null&&['method','path','status','request','response'].every(k=>JSON.stringify(exchange[k])===JSON.stringify(selected.exchange[k]))
  $('verdict-summary').textContent=res.pass?'All supported constraints satisfied.':'Found '+res.issues.length+' issue(s). Review each JSON Pointer.'
  if(same)$('verdict-summary').textContent+=' Fixture expected '+(selected.expected?'pass':'rejection')+'.'
  $('issue-list').replaceChildren(...(res.issues.length?res.issues.map(issueRow):[el('div','✓ Matched operation and response status; supported schemas validated.','empty')]))
  save({kind:'exchange',contract:activeContract.name,contractDocument:activeContract,exchange,result:res})
 }catch(e){$('verdict').textContent='Invalid JSON';$('verdict-badge').className='status-pill bad';$('verdict-badge').textContent='PARSE ERROR';$('verdict-summary').textContent=e.message;$('issue-list').replaceChildren();report=null;$('export').disabled=true}
}
function compare(){
 try{
 const baseline=parseInputJSON($('old-contract').value),candidate=parseInputJSON($('new-contract').value),result=diffContracts(baseline,candidate)
 const card=$('changes'),n=result.changes.filter(e=>e.severity==='breaking').length,top=el('div','','assessment-head');top.append(el('h2',result.valid?n+' breaking change(s)':'Invalid contract'),pill(result.valid?(n?'BREAKING':'NO BREAKING FINDINGS'):'INVALID',result.valid&&!n));card.replaceChildren(top,el('p','Directional, conservative checks; no complete JSON Schema subsumption or behavior inference.'))
 for(const ch of result.valid?result.changes:result.issues)card.append(issueRow({...ch,phase:ch.severity??ch.document??'schema'}))
 if(result.valid&&!result.changes.length)card.append(el('div','No changes reported in the supported subset.','empty'))
 save({kind:'compatibility',baseline,candidate,result})
 }catch(e){$('changes').replaceChildren(el('h2','Invalid JSON'),el('p',e.message));report=null;$('export').disabled=true}
}
function openCustomContract(source){
 try{
  const contract=parseInputJSON($(source==='baseline'?'old-contract':'new-contract').value),issues=contractIssues(contract)
  if(issues.length)throw Error(issues.map(e=>e.pointer+' '+e.message).join('; '))
  // Keep the edited exchange, but detach its fixture label: this is a custom contract.
  selected={id:'CUSTOM',title:'Inspect edited '+source,exchange:null};activeContract=contract
  $('inspect-contract').textContent=' / '+contract.name;$('schema').textContent=json(contract)
  for(const b of $('cases').children){b.classList.toggle('active',false);b.setAttribute('aria-pressed','false')}
  view('inspect');run()
 }catch(e){$('changes').replaceChildren(el('h2','Cannot inspect '+source),el('p',e.message));report=null;$('export').disabled=true}
}
function suite(){
 let contract,res
 try{
  contract=$('suite-contract').value==='candidate'?parseInputJSON($('new-contract').value):v1
  res=runSuite(contract,fixtures)
 }catch(e){
  $('suite-context').textContent='Configuration error: '+e.message;$('suite-summary').replaceChildren();$('suite-table').replaceChildren();report=null;$('export').disabled=true;return
 }
 const match=res.filter(r=>r.consistent).length
 $('suite-context').textContent='Testing '+contract.name+' against the original regression expectations. '+(res.length-match)+' regression(s) detected.'
 $('suite-summary').replaceChildren(...[[res.length,'Fixtures'],[match,'Expectations met'],[res.length-match,'Regressions']].map(([n,s])=>{const c=el('div',s,'metric');c.append(el('strong',String(n)));return c}))
 $('suite-table').replaceChildren(...res.map(r=>{const tr=el('tr');for(const s of [r.id+' · '+r.title,r.expected?'Pass':'Reject',r.pass?'Pass':'Reject'])tr.append(el('td',s));const verdict=el('td');verdict.append(pill(r.consistent?'MET':'REGRESSION',r.consistent));tr.append(verdict);const td=el('td'),b=el('button','Inspect','textbutton');b.addEventListener('click',()=>selectCase(fixtures.find(f=>f.id===r.id),contract));td.append(b);tr.append(td);return tr}))
 save({kind:'suite',contract:contract.name,source:$('suite-contract').value,contractDocument:contract,fixtures,results:res})
}
function invalidateReplay(message='Ready. Run replay to compare these exchanges against both edited contracts.'){
 report=null;$('export').disabled=true;$('replay-filter').disabled=true
 $('replay-status').textContent=message;$('replay-table').replaceChildren()
 $('replay-evidence').replaceChildren();$('replay-evidence').hidden=true
}
function showReplayRows(){
 if(report?.kind!=='release-replay')return
 const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody()
 for(const label of ['Case','Expected','Baseline','Candidate','Outcome','Details']){const th=el('th',label);th.scope='col';head.append(th)}
 const verdict=v=>v?'Pass':'Reject'
 const panel=$('replay-evidence');panel.hidden=true;panel.replaceChildren()
 report.results.forEach((r,i)=>{
  if($('replay-filter').checked&&r.before.pass===r.after.pass)return
  const f=report.fixtures[i],row=body.insertRow()
  for(const s of [f.id+' · '+f.title,verdict(r.expected),verdict(r.before.pass),verdict(r.after.pass),r.outcome])row.insertCell().textContent=s
  const button=el('button','View evidence','textbutton');button.setAttribute('aria-label','View evidence for '+f.id)
  button.addEventListener('click',()=>{
   panel.hidden=false;panel.replaceChildren(el('h3',f.id+' · '+f.title))
   for(const [label,result] of [['Baseline',r.before],['Candidate',r.after]]){
    panel.append(el('h4',label+': '+verdict(result.pass)))
    for(const e of result.issues)panel.append(issueRow(e))
    if(!result.issues.length)panel.append(el('p','No validation issues.'))
   }
   const raw=el('details','', 'contract');raw.append(el('summary','Original exchange'),el('pre',json(f.exchange)));panel.append(raw)
   panel.tabIndex=-1;panel.focus()
  });row.insertCell().append(button)
 })
 $('replay-table').replaceChildren(body.rows.length?table:el('p','No exchanges changed verdict.'))
}
$('replay-input').value=json(fixtures)
$('replay-input').addEventListener('input',()=>invalidateReplay('Collection edited. Run replay to refresh evidence.'))
$('replay-filter').addEventListener('change',showReplayRows)
$('replay-run').addEventListener('click',()=>{
 invalidateReplay()
 try{
  const data=replay($('old-contract').value,$('new-contract').value,$('replay-input').value)
  save(data);$('replay-filter').disabled=false
  const t=data.totals;$('replay-status').textContent=data.baseline.name+' → '+data.candidate.name+': '+data.results.length+' cases, '+t['New regression']+' new regression(s), '+t.Recovered+' recovered, '+t['Still failing']+' still failing, '+t.Stable+' stable. Counts compare pass/reject only, not every possible input.'
  showReplayRows()
 }catch(e){invalidateReplay('Replay could not run: '+e.message)}
})
$('schema').textContent=json(v1);$('old-contract').value=json(v1);$('new-contract').value=json(v2)
$('inspect-baseline').addEventListener('click',()=>openCustomContract('baseline'));$('inspect-candidate').addEventListener('click',()=>openCustomContract('candidate'));
$('run').addEventListener('click',run);$('diff-run').addEventListener('click',compare);$('suite-run').addEventListener('click',()=>view('suite'));$('suite-again').addEventListener('click',suite);$('suite-contract').addEventListener('change',suite)
for(const n of ['inspect','compat','suite','replay'])$(n+'-tab').addEventListener('click',()=>{view(n);if(n==='inspect')run()})
for(const id of ['method','route','status','request','response','old-contract','new-contract'])$(id).addEventListener('input',()=>{
 report=null;$('export').disabled=true
 if(['old-contract','new-contract'].includes(id)){
  $('changes').replaceChildren(el('h2','Unvalidated contract edits'),el('p','Compare contracts to refresh the evidence.'))
 }else{
  $('verdict').textContent='Unvalidated exchange edits';$('verdict-badge').className='status-pill';$('verdict-badge').textContent='NOT RUN'
  $('verdict-summary').textContent='Validate the edited exchange before drawing a conclusion or exporting evidence.';$('issue-list').replaceChildren()
 }
})
$('reset').addEventListener('click',()=>{$('replay-input').value=json(fixtures);$('replay-filter').checked=false;invalidateReplay();$('suite-contract').value='baseline';$('old-contract').value=json(v1);$('new-contract').value=json(v2);selectCase(fixtures[0])})
$('export').addEventListener('click',()=>{if(!report)return;const url=URL.createObjectURL(new Blob([json(report)],{type:'application/json'}));const a=el('a');a.href=url;a.download='contractforge-report.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)})
selectCase(fixtures[0])
