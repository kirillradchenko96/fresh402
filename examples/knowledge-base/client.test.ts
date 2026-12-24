import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspect} from 'node:util';
import {Fresh402Client,localMockSigner,syncDocumentation,PendingPayment,PaymentRequired} from './client.ts';
import type {Operation} from './client.ts';
import {startContractDemo} from './demo.ts';

test('completed Web snapshot reuse and Wallet Watch cursor delivery do not become false payment incidents',async()=>{
 const cases:[string,Record<string,unknown>][]=[['fresh402_check',{snapshot_saved:false,cached:true,changed:true}],['fresh402_check',{snapshot_saved:false,cache_status:'revalidated_not_modified',changed:false}],['fresh402_check',{snapshot_saved:false,cache_status:'miss',changed:false}],['fresh402_smart_diff',{snapshot_saved:false,changed:false}],['fresh402_openapi_contract_diff',{snapshot_saved:false,changed:false}],['fresh402_wallet_watch',{snapshot_saved:false,observation_saved:true,cursor_saved:true}]];
 for(const [tool,result]of cases){let signs=0,saves=0,calls=0;const c=new Fresh402Client('https://example.com',{signer:async()=>{signs++;throw Error('No replacement signing');},persist:async()=>{saves++;}});c.raw=async()=>{calls++;return{result,receipt:{success:true,network:'eip155:8453',transaction:'0x'+'1'.repeat(64)}};};const op:Operation={tool,input:{},payment:{},recoveryToken:'private-unit-placeholder',amount:'5000',state:'pending'};
  await c.recover(op);await c.recover(op);assert.equal(op.state,'completed',tool);assert.deepEqual(op.result,result);assert.equal(signs,0);assert.equal(c.reserved,0n);assert.equal(calls,2);assert.equal(saves,2);
 }
});

test('explicit persistence failures and required snapshots/cursors still require original-only recovery',async()=>{
 const cases:[string,Record<string,unknown>][]=[['fresh402_check',{snapshot_saved:false,persistence_error:'pending'}],['fresh402_smart_diff',{snapshot_saved:false,persistence_error:'pending'}],['fresh402_openapi_contract_diff',{snapshot_saved:false,persistence_error:'pending'}],['fresh402_wallet_watch',{snapshot_saved:false,observation_saved:true,cursor_saved:false}],['fresh402_wallet_watch',{snapshot_saved:false,observation_saved:true}],['fresh402_wallet_watch',{snapshot_saved:false,observation_saved:false,cursor_saved:true}],['fresh402_contract_watch',{snapshot_saved:false,observation_saved:true}],['fresh402_token_facts',{snapshot_saved:false,observation_saved:true}],['fresh402_website_change_intelligence',{snapshot_saved:false}],['fresh402_website_change_intelligence',{workflow_state_saved:false}]];
 for(const [tool,result]of cases){const c=new Fresh402Client('https://example.com',{persist:async()=>{}});c.raw=async()=>({result,receipt:{success:true,network:'eip155:8453',transaction:'0x'+'1'.repeat(64)}});const op:Operation={tool,input:{},payment:{},recoveryToken:'private-unit-placeholder',amount:'5000',state:'authorized'};await assert.rejects(c.recover(op),PendingPayment);assert.equal(op.state,'pending',tool);assert.equal(op.result,undefined);assert.equal(c.reserved,0n);}
});

for(const transport of ['rest','mcp'] as const)test('public-contract '+transport+' discovery, noise filtering and private recovery',async()=>{
 const demo=await startContractDemo(),operations=new Map<string,any>();try{const client=new Fresh402Client(demo.base,{transport,maxAtomicUSDC:100000n,signer:localMockSigner(demo.base),persist:async op=>{operations.set(op.recoveryToken,structuredClone(op));}});assert.equal((await client.discover()).version,'2.0.0');let state=await syncDocumentation(client,'https://documentation.fixture.example/');assert.equal(state.refreshes,1);assert.equal(client.reserved,10000n);
 demo.set(1,'11:00');state=await syncDocumentation(client,'https://documentation.fixture.example/',state);assert.equal(state.refreshes,1);demo.set(2,'12:00');state=await syncDocumentation(client,'https://documentation.fixture.example/',state);assert.equal(state.refreshes,2);assert.ok(state.document.text.includes('seven days'));
 const op=[...operations.values()].at(-1),replay=await client.recover(op);assert.deepEqual(replay.result,op.result);const token=op.recoveryToken,error=new PendingPayment(op,new Error('timeout'));assert.ok(!inspect(error).includes(token),'Error logs must not expose recovery tokens');
 }finally{await demo.close();}
});
test('live mock signer cannot be created, no-budget mode cannot sign',async()=>{assert.throws(()=>localMockSigner('https://fresh402.kirilllabs.workers.dev'));const demo=await startContractDemo();try{const client=new Fresh402Client(demo.base);await client.discover();await assert.rejects(client.execute('fresh402_extract',{url:'https://documentation.fixture.example/'}),PaymentRequired);}finally{await demo.close();}});
test('explicit cap and persisted authorization precede signing/delivery',async()=>{const demo=await startContractDemo();let called=0;try{const client=new Fresh402Client(demo.base,{signer:async c=>{called++;return localMockSigner(demo.base)(c);},maxAtomicUSDC:5000n,persist:async()=>{}});await client.discover();await assert.rejects(client.execute('fresh402_extract',{url:'https://documentation.fixture.example/'}),/cap exceeded/);assert.equal(called,0);}finally{await demo.close();}});
test('semantically identical reordered SDK requirements remain compatible',async()=>{const demo=await startContractDemo();try{const sign=localMockSigner(demo.base),client=new Fresh402Client(demo.base,{maxAtomicUSDC:10000n,persist:async()=>{},signer:async c=>{const payload=await sign(c);payload.accepted=Object.fromEntries(Object.entries(payload.accepted).reverse());return payload;}});await client.discover();assert.equal((await client.execute('fresh402_extract',{url:'https://documentation.fixture.example/'})).operation.state,'completed');}finally{await demo.close();}});

test('MCP discovery verifies every advertised Base and workflow identity rather than only the original four',async()=>{
 const names=['register','check','extract','smart_diff','openapi_contract_diff','contract_watch','wallet_watch','token_facts','website_change_intelligence','api_compatibility_review','onchain_evidence_brief','cross_domain_release_evidence'].map(n=>'fresh402_'+n),api={openapi:'3.1.0',info:{version:'3.1.0'},paths:Object.fromEntries(names.map((name,i)=>['/test/'+i,{post:{operationId:name,requestBody:{content:{'application/json':{schema:{type:'object'}}}},...(i?{'x-payment-info':{price:{currency:'USD',amount:'0.01'}}}:{})}}]))};
 for(const missing of [null,...names.slice(5)]){const c=new Fresh402Client('https://example.com',{transport:'mcp'});c.request=async()=>({response:Response.json({}),json:api});c.rpc=async method=>method==='tools/list'?{tools:names.filter(n=>n!==missing).map(name=>({name,inputSchema:{type:'object'}}))}:{serverInfo:{version:'3.1.0'}};if(missing)await assert.rejects(c.discover(),new RegExp('MCP tool missing: '+missing));else assert.equal((await c.discover()).operations.length,12);}
});

test('caller abort stops before HTTP and carries through discovery and quote',async(t)=>{
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('Unexpected network');});
 const client=new Fresh402Client('https://fixture.example'),stopped=AbortSignal.abort(Error('Caller canceled'));
 client.operations.set('fresh402_check',{path:'/v1/check'});
 await assert.rejects(client.request('/openapi.json',undefined,{},stopped),/Caller canceled/);
 await assert.rejects(client.discover({signal:stopped}),/Caller canceled/);
 await assert.rejects(client.quote('fresh402_check',{url:'https://example.com/'},{signal:stopped}),/Caller canceled/);
 assert.equal(calls,0);
});

test('MCP selects the matching SSE response and releases a still-open stream',async(t)=>{
 let canceled=false;
 const fetchMock:typeof fetch=async(_url,init)=>{
  const {id}=JSON.parse(String(init?.body)),encoder=new TextEncoder();
  return new Response(new ReadableStream({
   start(controller){
    controller.enqueue(encoder.encode(': keepalive\r\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\r\n\r\n'));
    controller.enqueue(encoder.encode('data: '+JSON.stringify({jsonrpc:'2.0',id:id+1,result:{other:true}})+'\n\n'));
    controller.enqueue(encoder.encode('event: message\r\ndata: {"jsonrpc":"2.0","id":'+id+',\r'));
    controller.enqueue(encoder.encode('\ndata: "result":{"tools":[]}}\r\n\r\n'));
   },
   cancel(){canceled=true;}
  }),{headers:{'content-type':'text/event-stream'}});
 };
 t.mock.method(globalThis,'fetch',fetchMock);
 assert.deepEqual(await new Fresh402Client('https://fixture.example',{transport:'mcp'}).rpc('tools/list'),{tools:[]});
 assert.equal(canceled,true);
});

test('MCP rejects unmatched response IDs and does not surface raw protocol text',async(t)=>{
 const fetchMock=t.mock.method(globalThis,'fetch',async()=>Response.json({jsonrpc:'2.0',id:41,result:{tools:[]}}));
 const client=new Fresh402Client('https://fixture.example',{transport:'mcp'});
 await assert.rejects(client.rpc('tools/list'),{code:'invalid_service_response',status:502});
 fetchMock.mock.mockImplementation(async(_url,init)=>{
  const {id}=JSON.parse(String(init?.body));
  return Response.json({jsonrpc:'2.0',id,error:{code:-32603,message:'private fixture error text'}});
 });
 await assert.rejects(client.rpc('tools/list'),{message:'mcp_protocol_error',status:400});
});

test('execute signs and durably stores the original input; a changed signer offer cannot submit',async()=>{
 const demo=await startContractDemo();
 const input={url:'https://documentation.fixture.example/'},original=structuredClone(input),saved:Operation[]=[];
 try{
  const signer=localMockSigner(demo.base);
  const good=new Fresh402Client(demo.base,{maxAtomicUSDC:10000n,persist:async op=>{saved.push(op);},signer:async c=>{
   input.url='https://another.fixture.example/';
   return signer(c);
  }});
  await good.discover();const result=await good.execute('fresh402_extract',input);
  assert.deepEqual(result.operation.input,original);assert.deepEqual(saved[0].input,original);
  assert.equal(saved[0].state,'authorized');assert.equal(saved[1].state,'completed');
  const bad=new Fresh402Client(demo.base,{maxAtomicUSDC:10000n,persist:async()=>assert.fail('Modified offer must never persist'),signer:async c=>{
   c.accepts[0].amount='15000';
   return signer(c);
  }});
  await bad.discover();await assert.rejects(bad.execute('fresh402_extract',original),/Signer altered payment/);
  assert.equal(bad.reserved,10000n);
 }finally{await demo.close();}
});

test('Base original recovery rejects a different origin or tool transport before network',async(t)=>{
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;throw Error('Unexpected network');});
 const base='https://fixture.example',tool='fresh402_check',path='/v1/check';
 const client=new Fresh402Client(base);client.operations.set(tool,{path});
 const operation:Operation={tool,input:{url:'https://example.com/'},amount:'5000',state:'authorized',recoveryToken:'fixture-only',payment:{
  x402Version:2,resource:{url:'https://other.fixture.example'+path},
  accepted:{scheme:'exact',network:'eip155:8453',amount:'5000',asset:'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',payTo:client.expectedRecipient}
 }};
 await assert.rejects(client.recover(operation),PendingPayment);
 operation.payment.resource.url=base+'/mcp#'+tool;
 await assert.rejects(client.recover(operation),PendingPayment);
 assert.equal(calls,0);
});
