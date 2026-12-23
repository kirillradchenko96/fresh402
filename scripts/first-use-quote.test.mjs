import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCrossInput,quoteFirstUse} from './first-use-quote.mjs';

test('explains which initial and continuation fields to correct before sending a request',()=>{
 const url='https://example.com/release.json',label='r1',address='0x'+'ab'.repeat(20);
 const initial={url,release_label:label,onchain:{chain_id:8453,contract_address:address,wallet_address:address}};
 assert.throws(()=>validateCrossInput({url,release_label:label}),/onchain\.chain_id/);
 assert.throws(()=>validateCrossInput({...initial,max_release_skew_seconds:30}),/at least one release condition/);
 assert.throws(()=>validateCrossInput({...initial,url:'https://user:secret@www.example.com/'}),/without credentials/);
 assert.throws(()=>validateCrossInput({...initial,observation_id:'wf_'+'ab'.repeat(32)}),/exactly one/);
 assert.doesNotThrow(()=>validateCrossInput(initial));
 assert.doesNotThrow(()=>validateCrossInput({observation_id:'wf_'+'ab'.repeat(32),release_label:label}));
});

test('requests only a credential-free quote and refuses offer drift without retry',async()=>{
 let requests=0;
 await assert.rejects(quoteFirstUse('wallet',async(url,init)=>{
   requests++;
   assert.equal(url,'https://api.fresh402.com/v3/wallet-watch');
   assert.equal(init.redirect,'error');
   assert.deepEqual(init.headers,{'accept':'application/json','content-type':'application/json','x-fresh402-purpose':'probe'});
   assert.equal(JSON.parse(init.body).include_activity_summary,true);
   return new Response('',{status:402,headers:{'payment-required':Buffer.from('{}').toString('base64')}});
 }),/resource mismatch/);
 assert.equal(requests,1);
});
