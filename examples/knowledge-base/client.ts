import {randomBytes} from 'node:crypto';
import {isServerWorkflow,serverWorkflowPath} from './workflow-products.ts';
import {BASE_NETWORK,SOLANA_NETWORK,SOLANA_MERCHANT,SOLANA_CDP_FEE_PAYER,nativeSolanaRequirement,solanaSignature,type PaymentNetwork} from './payment-networks.ts';
import {readServiceResponse,serviceEndpoint,serviceErrorCode} from './transport.ts';

type Json=Record<string,any>;
export type Operation={tool:string,input:Json,payment:Json,recoveryToken:string,amount:string,state:'authorized'|'pending'|'completed',result?:Json,receipt?:Json};
export type Signer=(challenge:Json)=>Promise<Json>;
/** Adapt an already configured x402 SDK client with a payer-controlled wallet signer. */
export const signerFromX402Client=(client:{createPaymentPayload(challenge:any):Promise<any>}):Signer=>challenge=>client.createPaymentPayload(challenge);
export class PaymentRequired extends Error {challenge:Json;constructor(challenge:Json){super('Payment required; no signer/budget enabled');this.challenge=challenge;}}
export class PendingPayment extends Error {declare operation:Operation;constructor(operation:Operation,cause?:unknown){super('Outcome uncertain. Retry the ORIGINAL stored operation; do not sign again.',{cause});Object.defineProperty(this,'operation',{value:operation,enumerable:false});}}
export class ApiError extends Error {code:string;status:number;constructor(code:string,status:number){super(code);this.code=code;this.status=status;}}
const USDC='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',RECIPIENT='0xfac492a8d7843c9afcca6a1691bccb5425ab14f3';
const atomic=(value:string)=>{if(!/^\d+(\.\d{1,6})?$/.test(value))throw new Error('Unsupported advertised price');const [whole,fraction='']=value.split('.');return BigInt(whole)*1000000n+BigInt(fraction.padEnd(6,'0'));};
const canonical=(value:any):string=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(k=>[k,item[k]])):item);

/** Public-interface client. No imports from Fresh402 backend or payment secrets. */
export class Fresh402Client {
 base:string;transport:'rest'|'mcp';signer?:Signer;budget:bigint;reserved=0n;operations=new Map<string,Json>();timeoutMs:number;sequence=0;persist?:(operation:Operation)=>Promise<void>;expectedRecipient:string;contractScopeHeader?:string;paymentNetwork:PaymentNetwork;expectedSolanaFeePayer:string;
 constructor(base:string,options:{transport?:'rest'|'mcp',signer?:Signer,maxAtomicUSDC?:bigint,timeoutMs?:number,persist?:(operation:Operation)=>Promise<void>,expectedRecipient?:string,paymentNetwork?:PaymentNetwork,expectedSolanaFeePayer?:string,contractScope?:Array<{path:string;method:string}>}={}){
  const url=new URL(base);if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||!(url.protocol==='https:'||url.protocol==='http:'&&['127.0.0.1','localhost'].includes(url.hostname)))throw new Error('Use an HTTPS service origin, or a loopback local demo origin');
  // Only the existing HTTP loopback simulator retains its historical fixture
  // recipient. Every HTTPS client defaults to the current production Safe.
  this.paymentNetwork=options.paymentNetwork??BASE_NETWORK;if(this.paymentNetwork!==BASE_NETWORK&&this.paymentNetwork!==SOLANA_NETWORK)throw Error('Unsupported payment network');this.expectedSolanaFeePayer=options.expectedSolanaFeePayer??SOLANA_CDP_FEE_PAYER;
  this.base=url.origin;this.transport=options.transport??'rest';this.signer=options.signer;this.budget=options.maxAtomicUSDC??0n;this.timeoutMs=options.timeoutMs??15000;this.persist=options.persist;this.expectedRecipient=this.paymentNetwork===SOLANA_NETWORK?(options.expectedRecipient??SOLANA_MERCHANT):(options.expectedRecipient??(url.protocol==='http:'?'0x58b4b483fbe31860335eceb12cccf4338b251085':RECIPIENT)).toLowerCase();
  if(this.paymentNetwork===SOLANA_NETWORK&&this.expectedRecipient!==SOLANA_MERCHANT)throw Error('Unexpected Solana merchant');
  if(options.contractScope!==undefined){const scope=options.contractScope;if(!Array.isArray(scope)||!scope.length||scope.length>64||scope.some(o=>!o||Object.keys(o).length!==2||typeof o.path!=='string'||!o.path.startsWith('/')||o.path.length>512||!['get','put','post','delete','options','head','patch','trace'].includes(o.method)))throw Error('Invalid contractScope');this.contractScopeHeader=JSON.stringify(scope).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));if(this.contractScopeHeader.length>4096)throw Error('contractScope exceeds 4096 header characters');}
 }
 async request(path:string,body?:Json,headers:Record<string,string>={},signal?:AbortSignal){
  if(this.contractScopeHeader&&(path==='/v2/openapi-contract-diff'||path==='/v2/prepaid/openapi-contract-diff'||path==='/mcp'&&body?.method==='tools/call'&&body.params?.name==='fresh402_openapi_contract_diff'))headers={'X-Fresh402-Contract-Scope':this.contractScopeHeader,...headers};
  const timeout=AbortSignal.timeout(this.timeoutMs),requestSignal=signal?AbortSignal.any([timeout,signal]):timeout;
  requestSignal.throwIfAborted();
  const response=await fetch(serviceEndpoint(this.base,path),{method:body===undefined?'GET':'POST',redirect:'error',headers:{accept:'application/json, text/event-stream',...(body===undefined?{}:{'content-type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:requestSignal});
  try{return{response,json:await readServiceResponse(response,path==='/mcp'?body?.id:undefined)};}
  catch{requestSignal.throwIfAborted();if(!response.ok)return{response,json:{}};throw new ApiError('invalid_service_response',502);}
 }
 async rpc(method:string,params:Json={},signal?:AbortSignal){const {response,json}=await this.request('/mcp',{jsonrpc:'2.0',id:++this.sequence,method,params},{},signal);if(!response.ok)throw new ApiError(serviceErrorCode(json?.error,'mcp_http_error'),response.status);if(json?.error)throw new ApiError('mcp_protocol_error',400);return json?.result;}
 async discover(options:{signal?:AbortSignal}={}){
  const {response,json:api}=await this.request('/openapi.json',undefined,{},options.signal);
  if(!response.ok||typeof api.openapi!=='string'||!api.openapi.startsWith('3.')||!api.paths||typeof api.info?.version!=='string')throw new Error('OpenAPI discovery failed');
  const operations=new Map<string,Json>();
  for(const [path,item]of Object.entries(api.paths) as Array<[string,Json]>){const post=item?.post;if(post?.operationId?.startsWith('fresh402_')&&(post.operationId==='fresh402_register'||post['x-payment-info']?.price)){
   if(!path.startsWith('/')||path.startsWith('//')||/[?#\\]/.test(path))throw new Error('Invalid discovered operation path');
   operations.set(post.operationId,{path,schema:post.requestBody?.content?.['application/json']?.schema,price:post['x-payment-info']?.price,summary:post.summary});
  }}
  for(const name of ['fresh402_register','fresh402_check','fresh402_extract','fresh402_smart_diff'])if(!operations.has(name))throw new Error('Required public operation missing: '+name);
  if(this.transport==='mcp'){
   await this.rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'Fresh402KnowledgeBase',version:'1.0.0'}},options.signal);
   await this.request('/mcp',{jsonrpc:'2.0',method:'notifications/initialized'},{},options.signal);
   const result=await this.rpc('tools/list',{},options.signal);
   for(const tool of result.tools){const operation=operations.get(tool.name);if(operation)operation.schema=tool.inputSchema;}
   for(const name of operations.keys())if(!result.tools.some((t:Json)=>t.name===name))throw new Error('MCP tool missing: '+name);
  }
  this.operations=operations;
  return{version:api.info.version,operations:[...operations].map(([tool,op])=>({tool,path:op.path,summary:op.summary,price:op.price,schema:op.schema}))};
 }
 async raw(tool:string,input:Json,operation?:Operation,signal?:AbortSignal){
  const workflowId=tool.startsWith('fresh402_')?tool.slice(9):'';
  // New-work discovery may disappear after a kill switch. Recovery still sends
  // only the persisted original proof to its exact original resource/origin.
  const workflowPath=operation&&isServerWorkflow(workflowId)?serverWorkflowPath(workflowId):undefined;
  const op=workflowPath?{path:workflowPath}:this.operations.get(tool);if(!op)throw new Error('Discover before using operations');
  if(operation){
   const accepted=operation.payment?.accepted,resource=this.transport==='rest'?serviceEndpoint(this.base,op.path):this.base+'/mcp#'+tool;
   const originalPaymentValid=this.paymentNetwork===SOLANA_NETWORK?nativeSolanaRequirement(accepted,operation.amount,this.expectedSolanaFeePayer):accepted?.scheme==='exact'&&accepted.network===BASE_NETWORK&&accepted.asset?.toLowerCase()===USDC&&accepted.payTo?.toLowerCase()===this.expectedRecipient&&accepted.amount===operation.amount;
   if(operation.tool!==tool||canonical(operation.input)!==canonical(input)||operation.payment?.x402Version!==2||operation.payment.resource?.url!==resource||!originalPaymentValid||!/^[1-9][0-9]*$/.test(operation.amount))throw new Error('Original payment recovery policy mismatch; preserve evidence and original origin');
  }
  if(this.transport==='mcp'){
   const params:Json={name:tool,arguments:input,...(operation?{_meta:{'x402/payment':operation.payment,'fresh402/recovery-token':operation.recoveryToken}}:{})};
   // Recovery header is the shared public REST/MCP credential contract.
   const {response,json}=await this.request('/mcp',{jsonrpc:'2.0',id:++this.sequence,method:'tools/call',params},operation?{'X-Fresh402-Recovery-Token':operation.recoveryToken}:{},signal);
   if(!response.ok)throw new ApiError(serviceErrorCode(json?.error,'mcp_http_error'),response.status);if(json?.error)throw new ApiError('mcp_protocol_error',400);const result=json?.result;
   if(!result||typeof result!=='object')throw new ApiError('invalid_service_response',502);
   let data=result.structuredContent;if(!data&&result.content?.[0]?.text){try{data=JSON.parse(result.content[0].text);}catch{}}
   if(result.isError){
    if(data?.x402Version===2)return{challenge:data};
    const invalidArgs=/MCP error -32602|Input validation error/.test(result.content?.[0]?.text??'');
    const status=Number.isInteger(data?.status)&&data.status>=400&&data.status<=599?data.status:invalidArgs?400:503;
    throw new ApiError(serviceErrorCode(data?.error,invalidArgs?'invalid_mcp_arguments':'mcp_tool_error'),status);
   }
   if(!data||typeof data!=='object')throw new ApiError('invalid_service_response',502);
   return{result:data,receipt:result._meta?.['x402/payment-response']};
  }
  const {response,json}=await this.request(op.path,input,operation?{'PAYMENT-SIGNATURE':Buffer.from(JSON.stringify(operation.payment)).toString('base64'),'X-Fresh402-Recovery-Token':operation.recoveryToken}:{},signal);
  if(response.status===402){const header=response.headers.get('payment-required');if(!header)throw new Error('Missing PAYMENT-REQUIRED header');return{challenge:JSON.parse(Buffer.from(header,'base64').toString('utf8'))};}
  if(!response.ok)throw new ApiError(serviceErrorCode(json?.error,'operation_failed'),response.status);
  const receipt=response.headers.get('payment-response');return{result:json,receipt:receipt?JSON.parse(Buffer.from(receipt,'base64').toString('utf8')):undefined};
 }
 validateChallenge(tool:string,challenge:Json){
  const op=this.operations.get(tool)!,offers=challenge.accepts,base=offers?.[0],baseRecipient=this.paymentNetwork===BASE_NETWORK?this.expectedRecipient:RECIPIENT;
  if(challenge.x402Version!==2||!Array.isArray(offers)||![1,2].includes(offers.length)||base?.scheme!=='exact'||base.network!==BASE_NETWORK||base.asset?.toLowerCase()!==USDC||base.payTo?.toLowerCase()!==baseRecipient||typeof base.amount!=='string'||!/^[0-9]+$/.test(base.amount)||!Number.isInteger(base.maxTimeoutSeconds)||base.maxTimeoutSeconds<1||base.maxTimeoutSeconds>300||offers.length===2&&!nativeSolanaRequirement(offers[1],base.amount,this.expectedSolanaFeePayer))throw new Error('Unsafe or unexpected x402 challenge');
  const accepted=offers.find((r:Json)=>r.network===this.paymentNetwork);if(!accepted)throw Error('Selected payment network is unavailable; no fallback payment is authorized');
  const resource=this.transport==='rest'?serviceEndpoint(this.base,op.path):this.base+'/mcp#'+tool;if(challenge.resource?.url!==resource)throw new Error('Payment resource does not match discovered operation');
  const amount=BigInt(accepted.amount);if(!op.price||atomic(op.price.amount)!==amount)throw new Error('Challenge price differs from discovery');if(amount<=0n)throw new Error('Invalid service amount');return amount;
 }
 async register(input:Json){const data=await this.raw('fresh402_register',input);if(data.challenge||typeof data.result?.watch_id!=='string')throw new Error('Registration failed');return data.result;}
 async quote(tool:string,input:Json,options:{signal?:AbortSignal}={}){const data=await this.raw(tool,input,undefined,options.signal);if(!data.challenge)throw new Error('Expected unpaid quote');this.validateChallenge(tool,data.challenge);return data.challenge;}
 async execute(tool:string,input:Json){
  const originalInput=structuredClone(input);
  const challenge=await this.quote(tool,originalInput),amount=this.validateChallenge(tool,challenge);if(!this.signer||this.budget===0n)throw new PaymentRequired(challenge);if(!this.persist)throw new Error('Configure private operation persistence before enabling a signer');if(this.reserved+amount>this.budget)throw new Error('Explicit client payment cap exceeded');
  // Reserve before invoking a signer; uncertain signatures/outcomes never free this budget.
  this.reserved+=amount;const selected=challenge.accepts.find((r:Json)=>r.network===this.paymentNetwork),payment=await this.signer(structuredClone({...challenge,accepts:[selected]}));
  if(payment.x402Version!==2||canonical(payment.accepted)!==canonical(selected)||canonical(payment.resource)!==canonical(challenge.resource)||canonical(payment.extensions??{})!==canonical(challenge.extensions??{}))throw new Error('Signer altered payment resource, requirements or extensions');
  const operation:Operation={tool,input:originalInput,payment:structuredClone(payment),recoveryToken:randomBytes(32).toString('hex'),amount:String(amount),state:'authorized'};
  try{await this.persist(structuredClone(operation));}catch{throw new PendingPayment(operation);}
  return this.recover(operation);
 }
 async recover(operation:Operation){
  try{if((this.paymentNetwork===SOLANA_NETWORK||operation.payment?.accepted?.network===SOLANA_NETWORK)&&(operation.payment?.accepted?.network!==this.paymentNetwork||new URL(operation.payment?.resource?.url??'https://invalid.invalid').origin!==this.base))throw Error('Recover only the original payment network and origin; no fallback is authorized');const data=await this.raw(operation.tool,operation.input,operation);if(data.challenge)throw new ApiError('original_payment_not_accepted',402);if(data.receipt?.success!==true||data.receipt.network!==this.paymentNetwork||(this.paymentNetwork===SOLANA_NETWORK?!solanaSignature(data.receipt.transaction):!/^0x[a-fA-F0-9]{64}$/.test(data.receipt.transaction??'')))throw new Error('Paid result is missing a valid successful settlement receipt');
   // Existing Web observations can reuse a snapshot; Wallet Watch saves a
   // cursor rather than a snapshot. Neither is a failed financial delivery.
   const optionalSnapshot=['fresh402_check','fresh402_smart_diff','fresh402_openapi_contract_diff'].includes(operation.tool)||(operation.tool==='fresh402_wallet_watch'&&data.result?.observation_saved===true&&data.result?.cursor_saved===true);
   if(!data.result||data.result.persistence_error||data.result.snapshot_saved===false&&!optionalSnapshot||data.result.observation_saved===false||data.result.workflow_state_saved===false)throw new Error('Original financial delivery is pending; recover without a replacement payment');
   const completed={...operation,state:'completed' as const,result:data.result,receipt:data.receipt};
   try{await this.persist?.(structuredClone(completed));}catch{throw new PendingPayment(operation);}
   Object.assign(operation,completed);return{result:data.result,operation};}
  catch(error){
   if(error instanceof PendingPayment||error instanceof ApiError&&error.status<500&&error.status!==409&&error.status!==429)throw error;
   if(operation.state!=='completed'){
    operation.state='pending';
    try{await this.persist?.(structuredClone(operation));}catch{/* Keep the original and its reserved budget. */}
   }
   throw new PendingPayment(operation,error instanceof ApiError?error:undefined);
  }
 }
}

/** Demonstration signer only: refuses all non-loopback services. Never uses wallet keys. */
export function localMockSigner(base:string):Signer {if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('Mock signing is restricted to the local lab');return async challenge=>({x402Version:2,resource:challenge.resource,accepted:challenge.accepts[0],extensions:challenge.extensions,payload:{signature:'0x'+'1'.repeat(130),authorization:{from:'0x1111111111111111111111111111111111111111',to:challenge.accepts[0].payTo,value:challenge.accepts[0].amount,validAfter:'0',validBefore:String(Math.floor(Date.now()/1000)+300),nonce:'0x'+randomBytes(32).toString('hex')}}});}

export async function syncDocumentation(client:Fresh402Client,url:string,state:Json={},scope:Json={}){
 if(!state.watch_id){const registration=await client.register({url,...scope});state.watch_id=registration.watch_id;state.baseline_hash=registration.hash;}
 const check=state.document?await client.execute('fresh402_check',{watch_id:state.watch_id,max_age_seconds:0,include_diff:true}):null;
 if(!state.document||check?.result.changed){const extraction=await client.execute('fresh402_extract',{url,...scope,max_chars:20000,include_links:true,include_structured_data:true});state.document={url,title:extraction.result.title,text:extraction.result.text,hash:extraction.result.hash,untrusted_source:true,truncated:extraction.result.truncated};state.refreshes=(state.refreshes??0)+1;}
 state.last_check_hash=check?.result.hash??state.baseline_hash;state.last_changed=check?.result.changed??false;return state;
}
