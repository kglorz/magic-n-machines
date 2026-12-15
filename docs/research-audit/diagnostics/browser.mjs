// Fresh disposable profile. Use only localhost and the isolated diagnostic origin.
import {createServer} from 'vite'
import {spawn} from 'node:child_process'
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
const profile=mkdtempSync(join(tmpdir(),'mnm-audit-'))
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null,allowedHosts:['127.0.0.1']},cacheDir:join(profile,'vite'),logLevel:'error'})
await server.listen()
const url='http://127.0.0.1:'+server.httpServer.address().port+'/?mode=research'
const proc=spawn(process.env.MNM_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,'--remote-debugging-port=0',url],{windowsHide:true,stdio:'ignore'})
let sock
async function wait(fn){for(let i=0;i<200;i++){const v=await fn();if(v)return v;await delay(200)}throw Error('timeout')}
try{
 const port=await wait(()=>{try{return readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0].trim()}catch{}})
 const tab=await wait(async()=>(await (await fetch('http://127.0.0.1:'+port+'/json')).json()).find(t=>t.url.startsWith(url)))
 sock=new WebSocket(tab.webSocketDebuggerUrl)
 await new Promise(r=>sock.onopen=r)
 let i=0
 async function evaluate(expression){
  const id=++i
  return new Promise((resolve,reject)=>{
   sock.onmessage=e=>{const m=JSON.parse(e.data);if(m.id===id){if(m.result?.exceptionDetails)reject(Error(m.result.exceptionDetails.exception?.description));else resolve(m.result.result.value)}}
   sock.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}))
  })
 }
 await wait(()=>evaluate("document.body.innerText.includes('Experiment Designer')"))
 const results=await evaluate('('+page.toString()+')()')
 writeFileSync(new URL('browser.json',import.meta.url),JSON.stringify(results,null,2))
 console.log(results)
}finally{
 if(sock?.readyState===1){sock.send(JSON.stringify({id:999,method:'Browser.close'}));await delay(400);sock.close()}
 if(proc.exitCode==null)proc.kill()
 await server.close()
}
async function page(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms))

 const p=await import('/src/research/core/presets.ts'),s=await import('/src/research/core/storage.ts')
 const cfg={...p.createExperimentPreset('A_competitive'),independentRuns:1,epochsPerRun:1,controllers:['rule_based'],loggingLevel:'FULL_TRACE',id:'DIAGNOSTIC_BROWSER'}
 const {ExperimentRunnerController}=await import('/src/research/runner/experimentRunner.ts')
 const {record,...rows}=await new ExperimentRunnerController().run(cfg,[])
 await s.saveExperimentBundle({experiment:record,...rows})
 const stored=await s.loadExperimentBundle(cfg.id)
 const result={browser:navigator.userAgent,db:(await indexedDB.databases()).map(x=>x.name),same:JSON.stringify(rows.battles)===JSON.stringify(stored.battles),source:[record.engineVersion,record.battlefieldVersion,record.tacticalPolicyVersion],matches:stored.matches.length,battles:stored.battles.length}
 const div=document.createElement('div');document.body.append(div)

 const views=await import('/src/research/ui/DesignerAndRunnerViews.tsx')
 const imports=await (await fetch('/src/research/ui/ResearchWorkbench.tsx')).text()
 const reactUrl=imports.match(/['"]([^'"]+\/react\.js\?v=[a-z0-9]+)['"]/i)[1]
 const react=(await import(reactUrl)).default
 const client=(await import(performance.getEntriesByType('resource').find(x=>x.name.includes('/react-dom_client.js?')).name)).default
 const root=client.createRoot(div)
 const dataset={config:cfg,stats:record.stats,...rows}
 const render=async Component=>{root.render(react.createElement(Component,{dataset}));await wait(350)}
 const a=await import('/src/research/ui/AnalyticsAndInspectorViews.tsx')
 await render(a.StatisticsView);result.table=div.innerText.slice(0,600)
 await render(a.InspectorView);result.inspector=div.innerText.slice(0,320)
 await render(views.ExportView)
 const seen=[];URL.createObjectURL=blob=>{seen.push(blob);return 'blob:diagnostic'}
 HTMLAnchorElement.prototype.click=()=>{}
 div.querySelectorAll('button')[1].click();await wait(100)
 const json=JSON.parse(await seen[0].text())
 result.export=[json.experiment.engineVersion,json.experiment.battlefieldVersion,json.experiment.tacticalPolicyVersion,json.experiment.systemInfo.backend]
 result.sameBattles=JSON.stringify(json.battles)===JSON.stringify(stored.battles)
 result.snapshotCount=json.battles[0].fullTraceResult.snapshots.length
 div.querySelector('button').click()
 for(let i=0;i<120&&seen.length<2;i++)await wait(100)
 result.zipBytes=seen[1]?.size
 root.unmount()
 return result
}