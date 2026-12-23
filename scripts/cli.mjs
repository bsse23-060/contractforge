import fs from 'node:fs'
import {inspect,runSuite,diffContracts,contractIssues,parseInputJSON} from '../src/engine.mjs'
import {v1,v2,fixtures} from '../src/fixtures.mjs'
const [cmd,...args]=process.argv.slice(2),read=(file)=>{const st=fs.statSync(file);if(!st.isFile()||st.size>2*1024*1024)throw Error('Input must be a regular file at most 2 MiB');return parseInputJSON(fs.readFileSync(file,'utf8'))}
try{
 let result,exit=0
 if(cmd==='demo'){result=runSuite(v1,fixtures);exit=result.some(x=>!x.consistent)?1:0}
 else if(cmd==='run'&&args.length===2){result=runSuite(read(args[0]),read(args[1]));exit=result.some(x=>!x.consistent)?1:0}
 else if(cmd==='inspect'&&args.length===2){const contract=read(args[0]);if(contractIssues(contract).length)throw new Error('Invalid contract configuration');result=inspect(contract,read(args[1]));exit=result.pass?0:1}
 else if(cmd==='diff'&&[0,2].includes(args.length)){result=diffContracts(...(args.length?args.map(read):[v1,v2]));exit=!result.valid?2:result.changes.some(x=>x.severity==='breaking')?1:0}
 else {console.error('Usage: node scripts/cli.mjs demo | inspect contract.json exchange.json | run contract.json fixtures.json | diff [old.json new.json]');process.exit(2)}
 console.log(JSON.stringify(result,null,2));process.exitCode=exit
}catch(err){console.error(err.message);process.exitCode=2}
