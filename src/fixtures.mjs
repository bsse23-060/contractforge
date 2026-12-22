const sku={type:'string',minLength:3,maxLength:12};
const item={type:'object',required:['id','sku','quantity','state'],additionalProperties:false,properties:{id:{type:'integer',minimum:1},sku,quantity:{type:'integer',minimum:1,maximum:100},state:{type:'string',enum:['reserved','shipped']}}}
const error={type:'object',required:['code','message'],additionalProperties:false,properties:{code:{type:'string',enum:['INVALID_QUANTITY','NOT_FOUND']},message:{type:'string',minLength:1}}}
export const v1={name:'Warehouse reservations · v1',operations:[{method:'POST',path:'/reservations',request:{type:'object',required:['sku','quantity'],additionalProperties:false,properties:{sku,quantity:{type:'integer',minimum:1,maximum:100}}},responses:{201:item,400:error}},{method:'GET',path:'/reservations',responses:{200:{type:'array',items:item,maxItems:100}}}]}
export const v2=structuredClone(v1);v2.name='Warehouse reservations · candidate v2';v2.operations[0].request.properties.quantity.maximum=50;v2.operations[0].request.required.push('warehouse');v2.operations[0].request.properties.warehouse={type:'string',enum:['north','south']};v2.operations[0].responses[201].properties.state.enum.push('pending');v2.operations[0].responses[201].required=v2.operations[0].responses[201].required.filter(x=>x!=='sku');v2.operations[0].responses[409]={type:'object',properties:{message:{type:'string'}},required:['message'],additionalProperties:false};v2.operations.push({method:'GET',path:'/health',responses:{200:{type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false}}})
const ok={id:42,sku:'AX-91',quantity:4,state:'reserved'}
const base={method:'POST',path:'/reservations',status:201,request:{sku:'AX-91',quantity:4},response:ok}
const put=(id,title,expected,changes)=>({id,title,expected,exchange:{...structuredClone(base),...changes}})
export const fixtures=[
 put('CF-01','Create reservation',true,{}),
 put('CF-02','Upper boundary (100)',true,{request:{sku:'AX-91',quantity:100},response:{...ok,quantity:100}}),
 put('CF-03','Reject quantity 0',false,{request:{sku:'AX-91',quantity:0}}),
 put('CF-04','Wrong response type',false,{response:{...ok,id:'42'}}),
 put('CF-05','Required SKU missing',false,{response:{id:42,quantity:4,state:'reserved'}}),
 put('CF-06','Unknown state',false,{response:{...ok,state:'pending'}}),
 put('CF-07','Undeclared status',false,{status:409}),
 put('CF-08','Valid documented error',true,{status:400,response:{code:'INVALID_QUANTITY',message:'Quantity rejected'}}),
 put('CF-09','Unexpected request field',false,{request:{sku:'AX-91',quantity:4,debug:true}}),
 {id:'CF-10',title:'List reservations',expected:true,exchange:{method:'GET',path:'/reservations',status:200,response:[ok]}},
 {id:'CF-11',title:'Nested array type error',expected:false,exchange:{method:'GET',path:'/reservations',status:200,response:[{...ok,quantity:4.5}]}},
 {id:'CF-12',title:'Route mismatch',expected:false,exchange:{method:'GET',path:'/unknown',status:200,response:{}}}
]
