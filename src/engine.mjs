/** ContractForge's intentionally small, explicit API contract subset. */
const own=(o,k)=>Object.hasOwn(o,k)
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const path=(p,k)=>p+'/'+String(k).replaceAll('~','~0').replaceAll('/','~1')
const types=['object','array','string','number','integer','boolean','null']
const matches=(v,t)=>t==='null'?v===null:t==='array'?Array.isArray(v):t==='object'?plain(v):t==='integer'?Number.isInteger(v):t==='number'?typeof v==='number'&&Number.isFinite(v):typeof v===t
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const problem=(pointer,code,message)=>({pointer,code,message})
export const MAX_JSON_LENGTH=512*1024
/** Parse bounded JSON for browser and CLI evidence; numbers must round-trip as safe JS values. */
export function parseInputJSON(text){
 if(typeof text!=='string'||text.length>MAX_JSON_LENGTH)throw Error('JSON input must be at most 524,288 UTF-16 code units.')
 const value=JSON.parse(text)
 // JSON.parse uses the final occurrence of a duplicate member. Refuse ambiguous
 // evidence (including escaped spellings of the same key) before validating it.
 const containers=[];let previous=''
 for(const match of text.matchAll(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\],:]|[^ \t\r\n{}\[\],:"]+/g)){
  const token=match[0],parent=containers.at(-1)
  if(token[0]==='"'&&parent instanceof Set&&(previous==='{'||previous===',')){
   const key=JSON.parse(token)
   if(parent.has(key))throw Error('JSON contains a duplicate object member: '+JSON.stringify(key))
   parent.add(key)
  }else if(token==='{')containers.push(new Set())
  else if(token==='[')containers.push(null)
  else if(token==='}'||token===']')containers.pop()
  if(containers.length>65)throw Error('JSON input exceeds nesting limits.')
  // Preserve integer-boundary evidence: IEEE-754 can turn a nonzero fraction
  // into an integer (including zero through underflow). Do not validate that
  // rounded value as if it were the supplied payload.
  if(/^-?\d/.test(token)){
   const n=Number(token)
   if(Number.isFinite(n)&&Number.isInteger(n)){
    const [mantissa,exponent='0']=token.replace(/^-/,'').toLowerCase().split('e')
    const [whole,fraction='']=mantissa.split('.'),digits=whole+fraction
    const needed=fraction.length-Number(exponent),trailing=digits.length-digits.replace(/0+$/,'').length
    if(/[1-9]/.test(digits)&&needed>trailing)throw Error('JSON contains a fractional number rounded to an integer by IEEE-754.')
   }
  }
  previous=token
 }
 const stack=[[value,0]];let count=0
 while(stack.length){
  const [v,d]=stack.pop()
  if(++count>100000||d>64)throw Error('JSON input exceeds nesting or value-count limits.')
  if(typeof v==='number'&&(!Number.isFinite(v)||(Number.isInteger(v)&&!Number.isSafeInteger(v))))throw Error('JSON contains a non-finite or unsafe integer-valued number.')
  if(v!==null&&typeof v==='object')for(const x of Object.values(v))stack.push([x,d+1])
 }
 return value
}
const numeric=['minimum','maximum'],lengths=['minLength','maxLength','minItems','maxItems']
const supported=new Set(['type','properties','required','additionalProperties','items','enum',...numeric,...lengths])
export function schemaIssues(schema,p='/schema',depth=0){
 const errors=[]
 if(depth>32)return [problem(p,'depth','Schema exceeds the 32-level limit')]
 if(!plain(schema))return [problem(p,'schema','Expected a schema object')]
 for(const k of Object.keys(schema))if(!supported.has(k))errors.push(problem(path(p,k),'unsupported','Unsupported keyword '+k))
 const t=schema.type
 if(!types.includes(t)){errors.push(problem(path(p,'type'),'type','Expected one supported scalar type'));return errors}
 const allowed={object:['properties','required','additionalProperties'],array:['items','minItems','maxItems'],string:['minLength','maxLength'],number:numeric,integer:numeric,boolean:[],null:[]}[t]??[]
 for(const k of Object.keys(schema))if(supported.has(k)&&!['type','enum',...allowed].includes(k))errors.push(problem(path(p,k),'keyword-type','Keyword does not apply to '+t))
 if(own(schema,'enum')&&(!Array.isArray(schema.enum)||!schema.enum.length||schema.enum.some(v=>!['string','number','integer','boolean','null'].includes(t)||!matches(v,t))||new Set(schema.enum.map(JSON.stringify)).size!==schema.enum.length))errors.push(problem(path(p,'enum'),'enum','Enum must have unique scalar values matching type'))
 for(const k of [...numeric,...lengths])if(own(schema,k)&&(!Number.isFinite(schema[k])||(lengths.includes(k)&&(!Number.isInteger(schema[k])||schema[k]<0))))errors.push(problem(path(p,k),'bound','Invalid bound'))
 for(const [lo,hi] of [['minimum','maximum'],['minLength','maxLength'],['minItems','maxItems']])if(own(schema,lo)&&own(schema,hi)&&schema[lo]>schema[hi])errors.push(problem(p,'bound-order',lo+' exceeds '+hi))
 if(t==='object'){
  if(own(schema,'properties')&&!plain(schema.properties))errors.push(problem(path(p,'properties'),'properties','Expected object'))
  else for(const [k,v] of Object.entries(schema.properties??{}))errors.push(...schemaIssues(v,path(path(p,'properties'),k),depth+1))
  if(own(schema,'required')&&(!Array.isArray(schema.required)||schema.required.some(k=>typeof k!=='string'||!own(schema.properties??{},k))||new Set(schema.required).size!==schema.required.length))errors.push(problem(path(p,'required'),'required','Required must be unique declared property names'))
  if(own(schema,'additionalProperties')&&typeof schema.additionalProperties!=='boolean')errors.push(problem(path(p,'additionalProperties'),'additional','Expected boolean'))
 }
 if(t==='array')errors.push(...schemaIssues(schema.items,path(p,'items'),depth+1))
 return errors
}
export function contractIssues(contract){
 if(!plain(contract)||!Array.isArray(contract.operations)||typeof contract.name!=='string')return [problem('/','contract','Expected name and operations array')]
 const errors=[],seen=new Set()
 for(const k of Object.keys(contract))if(!['name','operations'].includes(k))errors.push(problem(path('',k),'unsupported','Unsupported contract keyword '+k))
 if(!contract.name.trim())errors.push(problem('/name','name','Contract name must not be blank'))
 if(!contract.operations.length)errors.push(problem('/operations','operations','Expected at least one operation'))
 for(const [i,op] of contract.operations.entries()){
  const p='/operations/'+i
  if(!plain(op)||!['GET','POST','PUT','PATCH','DELETE'].includes(op.method)||typeof op.path!=='string'||!op.path.startsWith('/')){errors.push(problem(p,'operation','Expected supported uppercase method and slash-prefixed literal path'));continue}
  for(const k of Object.keys(op))if(!['method','path','request','responses'].includes(k))errors.push(problem(path(p,k),'unsupported','Unsupported operation keyword '+k))
  if(/[{}?#]/.test(op.path))errors.push(problem(path(p,'path'),'path','Literal paths only; query, templates and fragments unsupported'))
  const key=op.method+' '+op.path
  if(seen.has(key))errors.push(problem(p,'duplicate','Duplicate operation '+key))
  seen.add(key)
  if(own(op,'request'))errors.push(...schemaIssues(op.request,p+'/request'))
  if(!plain(op.responses)||!Object.keys(op.responses).length)errors.push(problem(p+'/responses','responses','Expected at least one response'))
  else for(const [status,schema] of Object.entries(op.responses)){
   if(!/^[1-5][0-9]{2}$/.test(status))errors.push(problem(p+'/responses/'+status,'status','Exact HTTP status code only'))
   errors.push(...schemaIssues(schema,p+'/responses/'+status))
  }
 }
 return errors
}
function check(value,s,p,errors,depth=0){
 if(depth>32){errors.push(problem(p,'depth','Value exceeds the depth limit'));return}
 if(!matches(value,s.type)){errors.push(problem(p,'type','Expected '+s.type+', got '+(value===null?'null':Array.isArray(value)?'array':typeof value)));return}
 if(s.enum&&!s.enum.some(v=>equal(v,value)))errors.push(problem(p,'enum','Value not in enum'))
 const bound=(k,v,cmp)=>{if(own(s,k)&&cmp(v,s[k]))errors.push(problem(p,k,k+' constraint violated (expected '+s[k]+')'))}
 if(typeof value==='number'){bound('minimum',value,(a,b)=>a<b);bound('maximum',value,(a,b)=>a>b)}
 if(typeof value==='string'){const n=[...value].length;bound('minLength',n,(a,b)=>a<b);bound('maxLength',n,(a,b)=>a>b)}
 if(Array.isArray(value)){bound('minItems',value.length,(a,b)=>a<b);bound('maxItems',value.length,(a,b)=>a>b);value.forEach((v,i)=>check(v,s.items,path(p,i),errors,depth+1))}
 if(plain(value)){
  for(const k of s.required??[])if(!own(value,k))errors.push(problem(path(p,k),'required','Required property is absent'))
  for(const [k,v] of Object.entries(value)){
   if(own(s.properties??{},k))check(v,s.properties[k],path(p,k),errors,depth+1)
   else if(s.additionalProperties===false)errors.push(problem(path(p,k),'additional','Unexpected property in closed object'))
  }
 }
}
export function validate(value,schema){
 const e=schemaIssues(schema);if(!e.length)check(value,schema,'',e);return e
}
/** Matches explicit literal operation, status and body. No HTTP calls are made. */
export function inspect(contract,exchange){
 const issues=contractIssues(contract)
 if(issues.length)return {pass:false,operation:null,issues:issues.map(e=>({...e,phase:'contract'}))}
 if(!plain(exchange))return {pass:false,operation:null,issues:[{...problem('/','exchange','Expected an exchange object'),phase:'routing'}]}
 const op=contract.operations.find(o=>o.method===exchange.method&&o.path===exchange.path)
 if(!op)return {pass:false,operation:null,issues:[{...problem('/operation','operation','No matching method and path'),phase:'routing'}]}
 const errors=[]
 if(own(op,'request'))errors.push(...validate(exchange.request,op.request).map(e=>({...e,phase:'request'})))
 else if(own(exchange,'request')&&exchange.request!==null)errors.push({...problem('/','unexpected-body','Operation has no request body schema'),phase:'request'})
 if(typeof exchange.status!=='number'||!Number.isInteger(exchange.status)||!own(op.responses,String(exchange.status)))errors.push({...problem('/status','status','Undeclared or invalid response status'),phase:'response'})
 else errors.push(...validate(exchange.response,op.responses[exchange.status]).map(e=>({...e,phase:'response'})))
 return {pass:errors.length===0,operation:op.method+' '+op.path,issues:errors}
}
export function fixtureIssues(fixtures){
 if(!Array.isArray(fixtures)||!fixtures.length)return [problem('/','fixtures','Expected a nonempty fixture array')]
 const errors=[],seen=new Set()
 for(const [i,f] of fixtures.entries()){
  const p='/'+i
  if(!plain(f)){errors.push(problem(p,'fixture','Expected fixture object'));continue}
  if(typeof f.id!=='string'||!f.id.trim()||seen.has(f.id))errors.push(problem(p+'/id','fixture-id','Expected unique nonblank fixture ID'))
  seen.add(f.id)
  if(typeof f.title!=='string'||!f.title.trim())errors.push(problem(p+'/title','fixture-title','Expected nonblank title'))
  if(typeof f.expected!=='boolean')errors.push(problem(p+'/expected','fixture-expectation','Expected explicit boolean verdict'))
  if(!own(f,'exchange'))errors.push(problem(p+'/exchange','fixture-exchange','Expected explicit exchange (may intentionally be malformed)'))
 }
 return errors
}
export function runSuite(contract,fixtures){
 const errors=[...contractIssues(contract),...fixtureIssues(fixtures)]
 if(errors.length)throw new Error('Invalid suite configuration: '+errors.map(e=>e.pointer+' '+e.message).join('; '))
 return fixtures.map(f=>{const result=inspect(contract,f.exchange);return {id:f.id,title:f.title,expected:f.expected,consistent:result.pass===f.expected,...result}})
}
/** A directional conservative compatibility check. A consumer relying on v1 should
 * still send accepted requests and receive only responses consistent with v1. */
export function diffContracts(oldC,newC){
 const errors=[...contractIssues(oldC).map(e=>({...e,document:'baseline'})),...contractIssues(newC).map(e=>({...e,document:'candidate'}))]
 if(errors.length)return {valid:false,changes:[],issues:errors}
 const changes=[]
 const emit=(severity,p,message)=>changes.push({severity,pointer:p,message})
 const compare=(a,b,p,direction)=>{
  // a is the subset target: requests old must be accepted by new; responses new by old.
  // Rather than full schema subsumption, compare the explicitly supported constraints.
  const breaking= (p,m)=>emit('breaking',p,direction+': '+m)
  if(a.type!==b.type&&!(a.type==='integer'&&b.type==='number')){breaking(p,'type '+a.type+' is not covered by '+b.type);return}
  if(a.type!==b.type)emit('compatible',p,direction+': integer is a subset of number')
  if(b.enum&&(!a.enum||a.enum.some(v=>!b.enum.some(w=>equal(v,w)))))breaking(p+'/enum',direction==='request'?'candidate rejects some values allowed by v1':'candidate may emit values rejected by v1 clients')
  for(const k of ['minimum','minLength','minItems'])if(own(b,k)&&(!own(a,k)||a[k]<b[k]))breaking(p+'/'+k,'lower bound excludes a previously possible value')
  for(const k of ['maximum','maxLength','maxItems'])if(own(b,k)&&(!own(a,k)||a[k]>b[k]))breaking(p+'/'+k,'upper bound excludes a previously possible value')
  if(a.type==='array')compare(a.items,b.items,p+'/items',direction)
  if(a.type==='object'){
   const ap=a.properties??{},bp=b.properties??{},ar=new Set(a.required??[])
   for(const k of b.required??[])if(!ar.has(k))breaking(path(p+'/required',k),direction==='request'?'candidate requires a property not guaranteed by v1 requests':'candidate no longer guarantees a property required by v1 clients')
   for(const [k,av] of Object.entries(ap)){
    if(!own(bp,k)){if(b.additionalProperties===false)breaking(path(p+'/properties',k),'property is not allowed');continue}
    compare(av,bp[k],path(p+'/properties',k),direction)
   }
   for(const k of Object.keys(bp))if(!own(ap,k)&&a.additionalProperties!==false)breaking(path(p+'/properties',k),'formerly unrestricted property now has constraints')
   if(a.additionalProperties!==false&&b.additionalProperties===false)breaking(p+'/additionalProperties','open object is constrained to declared fields')
  }
 }
 for(const oldOp of oldC.operations){
  const key=oldOp.method+' '+oldOp.path,p='/'+key
  const newOp=newC.operations.find(o=>o.method===oldOp.method&&o.path===oldOp.path)
  if(!newOp){emit('breaking',p,'Operation removed');continue}
  if(oldOp.request&&!newOp.request)emit('breaking',p+'/request','Operation no longer accepts its former request body')
  else if(!oldOp.request&&newOp.request)emit('breaking',p+'/request','New mandatory request body')
  else if(oldOp.request&&newOp.request)compare(oldOp.request,newOp.request,p+'/request','request')
  // New possible statuses must have been declared; removal is narrowing, may still merit review.
  for(const [status,schema] of Object.entries(newOp.responses)){
   if(!own(oldOp.responses,status))emit('breaking',p+'/responses/'+status,'New response status may surprise v1 clients')
   else compare(schema,oldOp.responses[status],p+'/responses/'+status,'response')
  }
  for(const status of Object.keys(oldOp.responses))if(!own(newOp.responses,status))emit('compatible',p+'/responses/'+status,'Response status removed (narrowing; review semantics)')
 }
 for(const op of newC.operations)if(!oldC.operations.some(o=>o.method===op.method&&o.path===op.path))emit('compatible','/'+op.method+' '+op.path,'New operation')
 return {valid:true,changes,issues:[]}
}
