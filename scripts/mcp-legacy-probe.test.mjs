import test from 'node:test';
import assert from 'node:assert/strict';
import {probeLegacyMcp} from './mcp-legacy-probe.mjs';

const origin='https://example.test';
const rpc=(id,result)=>Response.json({jsonrpc:'2.0',id,result});
const tools={tools:[{name:'fresh402_check'}]};
function fixture(negotiated,{reject=false,sse=false}={}){
 const seen=[];
 return {seen,fetcher:async(url,init)=>{
  assert.equal(url,origin+'/mcp');assert.equal(init.method,'POST');assert.equal(init.redirect,'error');
  const h=new Headers(init.headers);assert.equal(h.get('x-fresh402-purpose'),'probe');
  for(const key of ['authorization','payment-signature','x-fresh402-api-key','x-fresh402-trial-key'])assert.equal(h.has(key),false);
  const b=JSON.parse(init.body);seen.push({method:b.method,version:h.get('mcp-protocol-version'),requested:b.params?.protocolVersion,session:h.get('mcp-session-id')});
  if(b.method==='initialize'){assert.equal(h.has('mcp-protocol-version'),false);return Response.json({jsonrpc:'2.0',id:b.id,result:{protocolVersion:negotiated}},{headers:{'mcp-session-id':'fixture-session'}});}
  assert.equal(h.get('mcp-protocol-version'),negotiated);assert.equal(h.get('mcp-session-id'),'fixture-session');
  if(b.method==='notifications/initialized'){assert.equal('id' in b,false);return new Response(null,{status:reject?400:202});}
  assert.equal(b.method,'tools/list');
  return sse?new Response('event: message\ndata: '+JSON.stringify({jsonrpc:'2.0',id:b.id,result:tools})+'\n\n',{headers:{'content-type':'text/event-stream'}}):rpc(b.id,tools);
 }};
}
test('legacy and newer handshake list tools without product calls',async()=>{
 for(const v of ['2025-06-18','2025-11-25']){const f=fixture(v);const r=await probeLegacyMcp(origin,v,f);assert.equal(r.ok,true);assert.equal(r.negotiated,v);assert.equal(r.toolCount,1);assert.deepEqual(f.seen.map(s=>s.method),['initialize','notifications/initialized','tools/list']);}
});
test('negotiated version, not requested version, is used for subsequent requests',async()=>{
 const f=fixture('2025-11-25',{sse:true});const r=await probeLegacyMcp(origin,'2025-06-18',f);assert.equal(r.ok,true);assert.equal(r.negotiated,'2025-11-25');assert.equal(f.seen[0].requested,'2025-06-18');assert.equal(f.seen[2].version,'2025-11-25');
});
test('optional copied envelope uses the negotiated legacy version and never calls a tool',async()=>{
 const f=fixture('2025-11-25');
 const r=await probeLegacyMcp(origin,'2025-06-18',{legacyEnvelope:true,fetcher:async(url,init)=>{
  const b=JSON.parse(init.body);
  if(b.method!=='initialize'){
   assert.equal(b.params._meta['io.modelcontextprotocol/protocolVersion'],'2025-11-25');
   assert.equal(new Headers(init.headers).get('mcp-protocol-version'),'2025-11-25');
   assert.equal(new Headers(init.headers).get('mcp-method'),b.method);
  }else assert.equal(b.params?._meta,undefined);
  return f.fetcher(url,init);
 }});
 assert.equal(r.ok,true);
 assert.deepEqual(f.seen.map(s=>s.method),['initialize','notifications/initialized','tools/list']);
});
test('a 400 after initialize is not a successful handshake; stop immediately',async()=>{
 const f=fixture('2025-06-18',{reject:true});const r=await probeLegacyMcp(origin,'2025-06-18',f);assert.equal(r.ok,false);assert.equal(r.reason,'http_rejection');assert.equal(r.steps.at(-1).httpStatus,400);assert.equal(f.seen.length,2);
});
test('unknown negotiation stops without sending any follow-up',async()=>{
 const f=fixture('2026-07-28');const r=await probeLegacyMcp(origin,'2025-06-18',f);assert.equal(r.ok,false);assert.equal(r.reason,'negotiated_version_outside_probe_scope');assert.equal(f.seen.length,1);
});
test('no implicit origin or credentials and no requests on invalid inputs',async()=>{
 for(const origin of ['http://example.test','https://user:pass@example.test','https://example.test/mcp'])await assert.rejects(probeLegacyMcp(origin,'2025-06-18',{fetcher:()=>{assert.fail('unexpected network');}}),/explicit_https_origin_required/);
});
test('oversized response fails closed before notification',async()=>{
 let n=0;const r=await probeLegacyMcp(origin,'2025-06-18',{fetcher:async()=>{n++;return new Response('x'.repeat(1024*1024+1));}});assert.equal(r.ok,false);assert.equal(r.reason,'response_too_large');assert.equal(n,1);
});
