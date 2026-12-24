import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {spawn} from 'node:child_process';
import {BudgetGuard,type BudgetPolicy,EvidenceCache,recommendRefresh,Fresh402Client,PaymentRequired} from './index.ts';
const recipient='0xFAC492A8D7843C9aFCCa6A1691BCCB5425ab14F3',asset='0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',origin='https://service.example';
const policy:BudgetPolicy={origin,network:'eip155:8453',asset,recipient,perCallAtomic:10000,dailyAtomic:20000,monthlyAtomic:30000,lifetimeAtomic:40000,allowedServices:['fresh402_check','fresh402_extract'],allowedPackages:[],maximumPurchaseAtomic:0};
const resource=origin+'/v1/check',quote=()=>({x402Version:2,resource:{url:resource},accepts:[{scheme:'exact',network:'eip155:8453',asset,payTo:recipient,amount:'5000',maxTimeoutSeconds:300}],extensions:{bazaar:{info:'fixture'}}});
const proof=(c:any)=>({x402Version:2,resource:c.resource,accepted:c.accepts[0],extensions:c.extensions,payload:{signature:'fixture-only'}});
const temporary=()=>{const dir=mkdtempSync(join(tmpdir(),'fresh402-efficiency-'));return{dir,file:join(dir,'budget.sqlite'),close(){assert.ok(resolve(dir).startsWith(resolve(tmpdir(),'fresh402-efficiency-')));rmSync(dir,{recursive:true,force:true});}};};
const spend=(id:string,amountAtomic=10000)=>({id:'sdk-operation-'+id.padStart(5,'0'),service:'fresh402_check',amountAtomic});

test('bounded wallet session pins exact quote, service path, expiry and durable cumulative budget',async()=>{
 const t=temporary(),start=Date.UTC(2026,10,24),expiresAtMs=start+600_000;
 let now=start,signatures=0;
 const sessionPolicy={...policy,session:{maximumAtomic:5000,expiresAtMs,services:{
  fresh402_check:{path:'/v1/check',amountAtomic:5000},
  fresh402_extract:{path:'/v2/extract',amountAtomic:10000},
 }}};
 const sessionQuote=()=>{const q=quote();return {...q,accepts:[{...q.accepts[0],extra:{name:'USD Coin',version:'2'}}]};};
 const signer=async(q:any)=>{
  signatures++;
  return {...proof(q),payload:{authorization:{to:recipient,value:q.accepts[0].amount,validAfter:String(Math.floor(now/1000)-1),validBefore:String(Math.floor(now/1000)+120)}}};
 };
 let guard=new BudgetGuard(t.file,sessionPolicy,()=>now);
 const attempt=(id:string,q=sessionQuote(),path=resource)=>guard.signOnce({id:spend(id).id,service:'fresh402_check'},q,path,signer,async()=>{});
 try {
  const cheaper=sessionQuote();
  cheaper.accepts[0].amount='4999';
  await assert.rejects(attempt('cheap',cheaper),/exact owner resource and price/);
  const wrongPath=sessionQuote();
  wrongPath.resource.url=origin+'/v2/extract';
  await assert.rejects(attempt('path',wrongPath,wrongPath.resource.url),/exact owner resource and price/);
  assert.equal(signatures,0);
  await attempt('first');
  guard.close();
  guard=new BudgetGuard(t.file,sessionPolicy,()=>now);
  await assert.rejects(attempt('first'),/Original operation/);
  await assert.rejects(attempt('second'),/session budget exhausted/);
  now=expiresAtMs-1000;
  await assert.rejects(attempt('near-expiry'),/validity exceeds/);
  now=expiresAtMs;
  assert.throws(()=>guard.reserve(spend('expired',5000)),/session expired/);
  assert.deepEqual({...guard.totals()},{reservations:1,reserved_atomic:5000});
  assert.equal(signatures,1);
 }finally{guard.close();t.close();}
});

test('local reservation delay cannot allow signing after the approved quote window closes',async()=>{
 const t=temporary(),start=Date.UTC(2026,10,24),times=[start,start,start+301_000];
 const g=new BudgetGuard(t.file,{...policy,session:{maximumAtomic:5000,expiresAtMs:start+600_000,services:{
  fresh402_check:{path:'/v1/check',amountAtomic:5000},
  fresh402_extract:{path:'/v2/extract',amountAtomic:10000},
 }}},()=>times.shift()??start+301_000);
 const q=quote(),challenge={...q,accepts:[{...q.accepts[0],extra:{name:'USD Coin',version:'2'}}]};
 let signs=0;
 try{
  await assert.rejects(g.signOnce({id:spend('delayed').id,service:'fresh402_check'},challenge,resource,async()=>{signs++;return proof(challenge);},async()=>{}),/expiry after reservation/);
  assert.equal(signs,0);
  assert.equal(g.totals().reserved_atomic,5000);
 }finally{g.close();t.close();}
});

test('cumulative reservations survive restart and unknown signing outcomes',async()=>{
 const t=temporary();try{let g=new BudgetGuard(t.file,policy);let signs=0;await assert.rejects(g.signOnce({id:spend('1').id,service:'fresh402_check'},quote(),resource,async()=>{signs++;throw Error('wallet connection lost');},async()=>{}),/wallet/);g.close();g=new BudgetGuard(t.file,policy);await assert.rejects(g.signOnce({id:spend('1').id,service:'fresh402_check'},quote(),resource,async c=>{signs++;return proof(c);},async()=>{}),/Original operation/);assert.equal(signs,1);assert.equal(g.totals().reserved_atomic,5000);g.close();}finally{t.close();}
});
test('per-call, service, package, daily, monthly and lifetime ceilings are independently enforced',()=>{
 const t=temporary();let now=Date.UTC(2026,0,1);const g=new BudgetGuard(t.file,policy,()=>now);try{assert.throws(()=>g.reserve({...spend('large'),amountAtomic:10001}),/per-call/);assert.throws(()=>g.reserve({...spend('bad'),service:'fresh402_unknown'}),/service/);assert.throws(()=>g.reserve({id:spend('package').id,packageId:'unapproved',amountAtomic:2500000}),/package/);g.reserve(spend('1'));g.reserve(spend('2'));assert.throws(()=>g.reserve(spend('3')),/cumulative/);now+=86400000;g.reserve(spend('3'));assert.throws(()=>g.reserve(spend('4')),/cumulative/);now=Date.UTC(2026,1,1);g.reserve(spend('4'));now=Date.UTC(2026,2,1);assert.throws(()=>g.reserve(spend('5')),/cumulative/);assert.equal(g.totals().reserved_atomic,40000);}finally{g.close();t.close();}
});
test('emergency stop, immutable policy and clock rollback survive process state',()=>{const t=temporary();let now=2000;let g=new BudgetGuard(t.file,policy,()=>now);try{g.reserve(spend('1'));now=1999;assert.throws(()=>g.reserve(spend('2')),/Clock/);g.disable();g.close();assert.throws(()=>new BudgetGuard(t.file,{...policy,recipient:'0x'+'2'.repeat(40)}),/policy differs/);g=new BudgetGuard(t.file,policy);assert.throws(()=>g.reserve(spend('3')),/emergency/);}finally{g.close();t.close();}});
test('private state cannot be created inside a Git worktree',()=>{const t=temporary();try{mkdirSync(join(t.dir,'.git'));assert.throws(()=>new BudgetGuard(t.file,policy),/outside Git/);}finally{t.close();}});
test('unexpected recipient/network/asset/resource/multiple offers never reach a signer',async()=>{
 const t=temporary(),g=new BudgetGuard(t.file,policy);let signs=0;try{for(const mutate of [(q:any)=>q.accepts[0].payTo='0x'+'2'.repeat(40),(q:any)=>q.accepts[0].network='eip155:1',(q:any)=>q.accepts[0].asset='0x'+'3'.repeat(40),(q:any)=>q.resource.url=origin+'/different',(q:any)=>q.accepts.push(q.accepts[0])]){const q=quote();mutate(q);await assert.rejects(g.signOnce({id:spend(String(signs)).id,service:'fresh402_check'},q,resource,async c=>{signs++;return proof(c);},async()=>{}),/policy/);}assert.equal(signs,0);assert.equal(g.totals().reserved_atomic,0);}finally{g.close();t.close();}
});
test('signed proof persists before return; storage failure or altered terms never release budget',async()=>{
 const t=temporary(),g=new BudgetGuard(t.file,policy);const events:string[]=[];try{const q=quote(),out=await g.signOnce({id:spend('1').id,service:'fresh402_check'},q,resource,async c=>{events.push('sign');return proof(c);},async saved=>{events.push('save');assert.deepEqual(saved.accepted,q.accepts[0]);});events.push('return');assert.deepEqual(events,['sign','save','return']);assert.deepEqual(out.accepted,q.accepts[0]);await assert.rejects(g.signOnce({id:spend('2').id,service:'fresh402_check'},q,resource,async c=>proof(c),async()=>{throw Error('private store unavailable');}),/store/);await assert.rejects(g.signOnce({id:spend('3').id,service:'fresh402_check'},q,resource,async c=>({...proof(c),accepted:{...c.accepts[0],amount:'1'}}),async()=>{}),/Signer changed/);assert.equal(g.totals().reserved_atomic,15000);}finally{g.close();t.close();}
});
test('concurrent independent processes cannot exceed the shared lifetime cap',async()=>{
 const t=temporary(),p={...policy,dailyAtomic:10000,monthlyAtomic:10000,lifetimeAtomic:10000};const g=new BudgetGuard(t.file,p);g.close();
 try{const module=new URL('./budget.ts',import.meta.url).href,run=(id:string)=>new Promise<string>((resolve,reject)=>{const code=`import {BudgetGuard} from ${JSON.stringify(module)}; const g=new BudgetGuard(${JSON.stringify(t.file)},${JSON.stringify(p)}); try {g.reserve(${JSON.stringify(spend(id))});process.stdout.write('reserved');}catch{process.stdout.write('denied');}finally{g.close();}`;const child=spawn(process.execPath,['--input-type=module','-e',code],{stdio:['ignore','pipe','pipe']});let out='';child.stdout.on('data',x=>out+=x);child.on('error',reject);child.on('close',code=>code===0?resolve(out):reject(Error('budget child failed')));});assert.deepEqual((await Promise.all([run('child1'),run('child2')])).sort(),['denied','reserved']);}finally{t.close();}
});
const input={url:'https://public.example/docs',normalizerVersion:'3',representation:'normalized-text',scope:{selector:'main'}};
test('cache keys preserve normalizer, scope, exact URL and output representation; restored state respects explicit TTL',()=>{
 const c=new EvidenceCache(),e={watchId:'w_fixture',hash:'fixture',observedAt:1000,value:{text:'untrusted source data'}};c.put(input,e);const a=c.get(input,{maxAgeMs:50,now:1050})!;a.value.text='caller mutation';assert.equal(c.get(input,{maxAgeMs:50,now:1050})!.value.text,'untrusted source data');for(const different of [{...input,url:input.url+'?different=1'},{...input,normalizerVersion:'4'},{...input,representation:'links'},{...input,scope:{selector:'article'}}])assert.equal(c.get(different,{maxAgeMs:50,now:1000}),undefined);const restored=new EvidenceCache();restored.restore(c.snapshot());assert.deepEqual(restored.get(input,{maxAgeMs:50,now:1050}),e);assert.equal(restored.get(input,{maxAgeMs:49,now:1050}),undefined);assert.equal(restored.get(input,{maxAgeMs:50,now:999}),undefined);
});
test('cache size is finite and invalid restores cannot replace useful evidence',()=>{const c=new EvidenceCache({maxEntries:1,maxBytes:256});c.put(input,{observedAt:0,value:{text:'one'}});const before=c.snapshot();assert.throws(()=>c.restore(JSON.stringify({version:1,entries:[['bad',{}]]})),/Invalid/);assert.equal(c.snapshot(),before);assert.throws(()=>c.put(input,{observedAt:1,value:{text:'x'.repeat(1000)}}),/budget/);c.put({...input,url:input.url+'/two'},{observedAt:2,value:{text:'two'}});assert.equal(c.get(input,{maxAgeMs:2,now:2}),undefined);});
test('economic planning prefers a valid cache or existing direct conditional request and avoids universal Check savings claims',()=>{const p={cacheAgeMs:null,maximumAgeMs:1000,checkCost:5000,extractCost:10000,estimatedChangeRate:0.49};assert.equal(recommendRefresh(p).action,'check_then_extract_on_change');assert.equal(recommendRefresh({...p,estimatedChangeRate:0.5}).action,'extract');assert.equal(recommendRefresh({...p,checkCost:2,extractCost:3,estimatedChangeRate:0.34}).action,'extract');assert.equal(recommendRefresh({...p,cacheAgeMs:1000}).action,'reuse_cache');assert.equal(recommendRefresh({...p,directConditionalAvailable:true}).action,'caller_conditional_http');assert.throws(()=>recommendRefresh({...p,estimatedChangeRate:NaN}),/finite/);});
test('SDK import/construction performs no network, registration or payment and retains the existing zero-budget default',async()=>{const old=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error('no live work permitted');};try{const sdk=await import('./index.ts');const c=new sdk.Fresh402Client('https://fresh402.kirilllabs.workers.dev');new sdk.EvidenceCache();assert.equal(c.budget,0n);assert.equal(c.signer,undefined);assert.equal(calls,0);assert.ok(PaymentRequired);}finally{globalThis.fetch=old;}});

test('explicit package allowlist and per-purchase ceiling do not inherit the service per-call limit',()=>{const t=temporary(),g=new BudgetGuard(t.file,{...policy,dailyAtomic:3000000,monthlyAtomic:3000000,lifetimeAtomic:3000000,allowedPackages:['starter-all-services-v4'],maximumPurchaseAtomic:2500000});try{g.reserve({id:spend('pkg1').id,packageId:'starter-all-services-v4',amountAtomic:2500000});assert.throws(()=>g.reserve({id:spend('pkg2').id,packageId:'starter-all-services-v4',amountAtomic:2500001}),/policy/);assert.throws(()=>g.reserve({id:spend('pkg3').id,packageId:'candidate-starter-v3',amountAtomic:2500000}),/policy/);}finally{g.close();t.close();}});

test('external mutation of the input quote cannot change the validated signing/persistence contract',async()=>{const t=temporary(),g=new BudgetGuard(t.file,policy);try{const q=quote();const out=await g.signOnce({id:spend('isolated').id,service:'fresh402_check'},q,resource,async c=>{q.accepts[0].amount='999999';return proof(c);},async p=>assert.equal(p.accepted.amount,'5000'));assert.equal(out.accepted.amount,'5000');}finally{g.close();t.close();}});

test('existing REST client composes the guard with original-proof recovery after a lost response; fixture settlement is not mainnet',async()=>{
 const t=temporary(),g=new BudgetGuard(t.file,policy),old=globalThis.fetch;let signs=0,submissions=0,savedProof:any,savedOperation:any;const bodies:string[]=[],tokens:string[]=[];
 globalThis.fetch=async(url,init)=>{
  const path=new URL(String(url)).pathname;if(path==='/openapi.json')return Response.json({openapi:'3.1.0',info:{version:'fixture'},paths:Object.fromEntries(['register','check','extract','smart_diff'].map(name=>['/v1/'+name,{post:{operationId:'fresh402_'+name,requestBody:{content:{'application/json':{schema:{type:'object'}}}},...(name==='register'?{}:{'x-payment-info':{price:{amount:'0.005'}}})}}]))});
  const h=new Headers(init?.headers);if(!h.has('payment-signature'))return Response.json(quote(),{status:402,headers:{'payment-required':Buffer.from(JSON.stringify(quote())).toString('base64')}});
  assert.ok(savedProof);assert.ok(savedOperation);bodies.push(String(init?.body));tokens.push(h.get('x-fresh402-recovery-token')!);if(++submissions===1)throw Error('Fixture lost response after delivery');
  return Response.json({hash:'fixture-result'},{headers:{'payment-response':Buffer.from(JSON.stringify({success:true,network:'eip155:8453',transaction:'0x'+'1'.repeat(64)})).toString('base64')}});
 };
 try{const client=new Fresh402Client(origin,{expectedRecipient:recipient,maxAtomicUSDC:10000n,persist:async op=>{savedOperation=structuredClone(op);},signer:q=>g.signOnce({id:spend('recover').id,service:'fresh402_check'},q,resource,async c=>{signs++;return proof(c);},async p=>{savedProof=p;})});await client.discover();await assert.rejects(client.execute('fresh402_check',{watch_id:'w_fixture'}),/Outcome uncertain/);const recovered=await client.recover(savedOperation);assert.equal(recovered.result.hash,'fixture-result');assert.equal(signs,1);assert.equal(submissions,2);assert.equal(bodies[0],bodies[1]);assert.equal(tokens[0],tokens[1]);assert.equal(g.totals().reserved_atomic,5000);}finally{globalThis.fetch=old;g.close();t.close();}
});
