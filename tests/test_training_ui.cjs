const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('templates/experiments.html', 'utf8');
const start = html.indexOf('let training=false,frameCount=0,trainingGeneration=0,trainingRequest=null;');
const end = html.indexOf('let abRunning=false,abFrame=0;', start);
assert(start >= 0 && end > start);
const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, {textContent:'', disabled:false, style:{}, innerHTML:''});
  return elements.get(id);
};
const chart = () => ({data:{labels:[],datasets:[{data:[]},{data:[]}]},update(){}});
let finishTraining;
const requests = [];
const pending = new Promise(resolve => { finishTraining = resolve; });
const ctx = vm.createContext({
  document:{getElementById:element}, console, setTimeout(){ throw new Error('Stale training scheduled'); },
  lossChart:chart(), accChart:chart(),
  fetch(url){requests.push(url); if(url==='/train_step')return pending; if(url==='/dashboard_reset')return Promise.resolve({ok:true}); throw new Error('Unexpected request '+url);},
});
vm.runInContext(html.slice(start,end),ctx);
(async()=>{
  const run = vm.runInContext('startTraining()',ctx);
  const reset = vm.runInContext('resetTraining()',ctx);
  assert.deepEqual(requests,['/train_step']);
  finishTraining({ok:true,json:async()=>({epoch:5120,loss:0.5,accuracy:51,improvement:1,revenue:0,baseline:50})});
  await Promise.all([run,reset]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(requests,['/train_step','/dashboard_reset']);
  assert.equal(element('stat-epoch').textContent,'0');
  assert.equal(element('status-badge').textContent,'● Ready');
  assert.equal(element('train-btn').disabled,false);
  console.log('Training reset waits for an in-flight step and ignores stale results.');
})().catch(error=>{console.error(error);process.exitCode=1});
