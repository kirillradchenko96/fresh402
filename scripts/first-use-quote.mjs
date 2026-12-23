import {pathToFileURL} from 'node:url';

const origin = 'https://api.fresh402.com';
const manifest = 'https://cdn.jsdelivr.net/gh/kirillradchenko96/fresh402@49cc82836d33b9fcf1e483148b99be0089a142a9/server.json';
const baseAccount = '0xFAC492A8D7843C9aFCCa6A1691BCCB5425ab14F3';
const baseUsdc = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const solanaUsdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const solanaMerchant = '9apNBNbDHZZ2isBEq9ZCnipvRdxAh6ZCBRJPqWQ5Rwuj';
const solanaMainnet = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';
const onchain = {chain_id:8453, contract_address:baseUsdc, wallet_address:baseAccount};
const contract = {openapi:'3.1.0', info:{title:'Inventory',version:'1.0'}, paths:{
  '/items':{get:{responses:{'200':{description:'OK'}}}},
}};

export function validateCrossInput(input) {
  if (!input || typeof input!=='object' || Array.isArray(input))
    throw new TypeError('input must be a JSON object.');
  const has = key => Object.hasOwn(input,key);
  const fail = (path,remedy) => { throw new TypeError(path+' — '+remedy); };
  if (['url','source_watch_id','observation_id'].filter(has).length!==1)
    fail('url','Supply exactly one of url, source_watch_id or observation_id.');
  if (has('observation_id')) {
    if (!/^wf_[a-f0-9]{64}$/.test(input.observation_id)) fail('observation_id','Use the ID from the original workflow response.');
    for (const key of ['scope','api_url','onchain']) if (has(key)) fail(key,'Omit source overrides when continuing by observation_id.');
  } else {
    if (has('source_watch_id') && !/^w_[a-f0-9]{32}$/.test(input.source_watch_id))
      fail('source_watch_id','Use the ID returned by Register.');
    if (has('source_watch_id') && has('scope')) fail('scope','Omit scope when adopting a registered source.');
    if (!input.onchain || input.onchain.chain_id!==8453) fail('onchain.chain_id','A new observation requires an onchain object with chain_id 8453.');
    for (const key of ['contract_address','wallet_address'])
      if (!/^0x[0-9a-f]{40}$/i.test(input.onchain[key])) fail('onchain.'+key,'Use a 20-byte Base address.');
  }
  for (const key of ['url','api_url']) if (has(key)) {
    let url;
    try { url = new URL(input[key]); } catch { fail(key,'Use an absolute public HTTPS URL.'); }
    if (url.protocol!=='https:' || url.port || url.username || url.password)
      fail(key,'Use public HTTPS on port 443 without credentials.');
  }
  if (typeof input.release_label!=='string'||!input.release_label.trim()||input.release_label.trim().length>128)
    fail('release_label','Provide a label of 1 to 128 characters.');
  if (has('max_release_skew_seconds') && (!Number.isInteger(input.max_release_skew_seconds) ||
    input.max_release_skew_seconds<1 || input.max_release_skew_seconds>3600 ||
    !Array.isArray(input.conditions) || input.conditions.length<1))
    fail('max_release_skew_seconds','Use 1 to 3600 and supply at least one release condition.');
}

const tasks = {
  wallet: {tool:'wallet_watch',path:'/v3/wallet-watch',atomic:'20000',input:{
    chain_id:8453,address:baseAccount,tokens:[baseUsdc],include_activity_summary:true,
  }},
  sku: {tool:'website_change_intelligence',path:'/v4/workflows/website-change-intelligence',atomic:'5000',input:{
    url:'https://dummyjson.com/products?limit=3',record_threshold:{array:'/products',key:'/id',id:1,field:'/price',
      threshold:'10',mode:'crossed_at_or_below'},
  }},
  upgrade: {tool:'api_compatibility_review',path:'/v4/workflows/api-compatibility-review',atomic:'10000',input:{
    contracts:{before:JSON.stringify(contract),after:JSON.stringify({...contract,paths:{}})},consumer_operations:['GET /items'],
  }},
  cross: {tool:'cross_domain_release_evidence',path:'/v4/workflows/cross-domain-release-evidence',atomic:'40000',input:{
    url:manifest,onchain,release_label:'Fresh402 Registry 3.1.4',max_release_skew_seconds:30,
    conditions:[{id:'website_version',fact:'website:/version',type:'text',operator:'equals',expected:'3.1.4'},
      {id:'base_code_present',fact:'base:code_present',type:'boolean',operator:'equals',expected:true}],
  }},
};

export async function quoteFirstUse(task, fetcher=fetch) {
  if (!Object.hasOwn(tasks,task)) throw new TypeError('Choose wallet, sku, upgrade or cross.');
  const item=tasks[task];
  if(task==='cross') validateCrossInput(item.input);
  const url=origin+item.path;
  const start=performance.now();
  const response=await fetcher(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{'content-type':'application/json','accept':'application/json','x-fresh402-purpose':'probe'},body:JSON.stringify(item.input)});
  // A non-402 is a first-use error. Use its bounded status without treating it as an offer.
  if (response.status!==402) {
    await response.body?.cancel();
    throw Error('Expected an unsigned 402 quote, received HTTP '+response.status+'. See the public input guide.');
  }
  const encoded=response.headers.get('payment-required');
  await response.body?.cancel();
  if (!encoded || encoded.length>8192) throw Error('Missing or oversized payment offer.');
  const quote=JSON.parse(Buffer.from(encoded,'base64').toString('utf8'));
  if (quote.x402Version!==2||quote.resource?.url!==url) throw Error('Payment resource mismatch.');
  const allows=new Map([['eip155:8453',[baseUsdc.toLowerCase(),baseAccount.toLowerCase()]],
    [solanaMainnet,[solanaUsdc,solanaMerchant]]]);
  if (!Array.isArray(quote.accepts)||quote.accepts.length!==2) throw Error('Expected the two documented native-USDC offers.');
  const networks=quote.accepts.map(offer=>{
    const policy=allows.get(offer.network),fold=value=>offer.network==='eip155:8453'&&typeof value==='string'?value.toLowerCase():value;
    if (!policy||offer.scheme!=='exact'||offer.amount!==item.atomic||fold(offer.asset)!==policy[0]||fold(offer.payTo)!==policy[1])
      throw Error('Network, merchant, amount or asset differs from the documented offer.');
    allows.delete(offer.network);
    return offer.network;
  });
  return {status:response.status,tool:'fresh402_'+item.tool,resource:url,networks,amount_atomic:item.atomic,
    quote_ms:Math.round(performance.now()-start),payment_submitted:false};
}

if (process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await quoteFirstUse(process.argv[2]))); }
  catch(error) { console.error(error.message); process.exitCode=1; }
}
