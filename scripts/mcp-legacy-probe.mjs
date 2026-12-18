import {pathToFileURL} from 'node:url';

const versions=['2025-06-18','2025-11-25'];
const MAX_BYTES=1024*1024;

async function readEnvelope(response){
 const reader=response.body?.getReader();if(!reader)throw Error('missing_body');
 let bytes=0;const parts=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES){await reader.cancel();throw Error('response_too_large');}parts.push(value);}}finally{reader.releaseLock();}
 const raw=Buffer.concat(parts).toString('utf8');
 if((response.headers.get('content-type')??'').includes('text/event-stream')){
  for(const block of raw.split(/\r?\n\r?\n/)){const data=block.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n');if(!data)continue;const envelope=JSON.parse(data);if(envelope?.id!==undefined)return envelope;}
  throw Error('missing_rpc_response');
 }
 return JSON.parse(raw);
}

/** Manual, nonpaying legacy handshake probe. No product calls or credentials. */
export async function probeLegacyMcp(origin,requested,{fetcher=fetch,legacyEnvelope=false}={}){
 if(!versions.includes(requested))throw Error('unsupported_probe_version');
 const u=new URL(origin);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('explicit_https_origin_required');
 const result={requested,negotiated:null,steps:[],ok:false};
 let session;
 async function send(method,id,params,version){
  const headers={'content-type':'application/json',accept:'application/json, text/event-stream','x-fresh402-purpose':'probe'};
  if(version){
   headers['mcp-protocol-version']=version;
   if(legacyEnvelope)headers['mcp-method']=method;
  }
  if(session)headers['mcp-session-id']=session;
  const body={jsonrpc:'2.0',method,...(id===undefined?{}:{id}),...(params?{params}:{})};
  const r=await fetcher(u.origin+'/mcp',{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(10000)});
  const step={method,httpStatus:r.status};result.steps.push(step);
  if(!r.ok){await r.body?.cancel();throw Error('http_rejection');}
  if(method==='initialize'){session=r.headers.get('mcp-session-id')??undefined;}
  if(id===undefined){await r.body?.cancel();if(r.status!==202)throw Error('notification_not_accepted');return;}
  const j=await readEnvelope(r);if(j?.jsonrpc!=='2.0'||j.id!==id||!j.result||j.error)throw Error('rpc_rejection');return j.result;
 }
 try{
  const init=await send('initialize',1,{protocolVersion:requested,capabilities:{},clientInfo:{name:'fresh402-legacy-probe',version:'1.0.0'}});
  result.negotiated=typeof init.protocolVersion==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(init.protocolVersion)?init.protocolVersion:null;
  if(!versions.includes(result.negotiated)){result.reason='negotiated_version_outside_probe_scope';return result;}
  const params=legacyEnvelope?{_meta:{
   'io.modelcontextprotocol/protocolVersion':result.negotiated,
   'io.modelcontextprotocol/clientInfo':{name:'fresh402-legacy-probe',version:'1.0.0'},
   'io.modelcontextprotocol/clientCapabilities':{},
  }}:undefined;
  await send('notifications/initialized',undefined,params,result.negotiated);
  const list=await send('tools/list',2,params,result.negotiated);
  if(!Array.isArray(list.tools)||!list.tools.some(t=>t?.name==='fresh402_check'))throw Error('expected_tool_missing');
  result.toolCount=list.tools.length;result.ok=true;return result;
 }catch(e){result.reason=['http_rejection','rpc_rejection','notification_not_accepted','expected_tool_missing','response_too_large','missing_rpc_response','missing_body'].includes(e?.message)?e.message:'transport_or_invalid_response';return result;}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const origin=process.argv[2],profile=process.argv[3];
 if(!origin||profile&&profile!=='--legacy-envelope'||process.argv[4])throw Error('Usage: node scripts/mcp-legacy-probe.mjs https://your-approved-origin [--legacy-envelope]');
 const results=[];for(const version of versions)results.push(await probeLegacyMcp(origin,version,{legacyEnvelope:profile==='--legacy-envelope'}));
 console.log(JSON.stringify(results,null,2));if(results.some(r=>!r.ok))process.exitCode=1;
}
