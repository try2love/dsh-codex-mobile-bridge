import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {apply} from '../host.mjs';

test('account provenance follows the active native custom credential reference without resolving a key',async()=>{
  await mkdir(resolve('.tmp'),{recursive:true});
  const root=await mkdtemp(resolve('.tmp/account-source-')),disposers=[],described=[];
  try{
    const endpoint=join(root,'endpoint.json'),configPath=join(root,'connection.json');
    await writeFile(configPath,JSON.stringify({token:'test-token',endpoint}));
    let source='file',configured=true,ref='CUSTOM_PRIVATE_KEY',official='credential-stored';
    const services={
      deepseekAccount:{getState:async()=>({status:official})},
      settings:{describe:options=>{assert.deepEqual(options,{redactSecrets:true});return [{ns:'custom-models',value:{nested:{apiKeyEnv:ref}}}];}},
      credentials:{describe:async value=>{described.push(value);return {configured,source};},resolve:()=>{throw Error('must not resolve a credential');}},
      llm:{listConfigurableProviders:()=>[{provider:'custom-provider',settingsNs:'custom-models',settingsPath:['nested']}]},
    };
    const ctx={
      sessionController:{list:async()=>({items:[]}),modelCatalog:async()=>({groups:[
        {id:'deepseek-account',name:'DeepSeek',models:[{id:'official-model',name:'Official'}]},
        {id:'custom-provider',name:'Custom',models:[{id:'private-model',name:'Private'}]},
      ],default:{provider:'custom-provider',model:'private-model'}})},
      sessionSkillCatalog:{},permissionPresets:{},agents:{list:()=>[]},workspaceRegistry:{},
      on:()=>{},get:name=>services[name],effect:setup=>disposers.push(setup()),
    };
    await apply(ctx,{configPath});
    const {port}=JSON.parse(await readFile(endpoint,'utf8'));
    const call=async action=>{
      const response=await fetch(`http://127.0.0.1:${port}/mobile`,{method:'POST',headers:{Authorization:'Bearer test-token'},body:JSON.stringify({action})});
      const value=await response.json();assert.equal(response.status,200,JSON.stringify(value));return value;
    };
    let account=await call('account');
    assert.equal(account.credentialSourcesVersion,1);
    assert.deepEqual(account.sources,[
      {id:'deepseek-account',kind:'account',label:'DeepSeek',credentialSource:'file'},
      {id:'custom-provider',kind:'api',label:'Custom',credentialRef:'CUSTOM_PRIVATE_KEY',credentialSource:'file'},
    ]);
    assert.deepEqual(account.current,account.sources[1]);
    assert.deepEqual(described,['CUSTOM_PRIVATE_KEY']);
    assert.equal(account.currentModel,'custom-provider/private-model');
    assert.equal((await call('status')).bridgeRevision,13);
    for(const value of ['env','project-env','user-env',undefined,'unrecognized']){
      source=value;account=await call('account');
      assert.equal(account.current.credentialSource,value===undefined||value==='unrecognized'?'unknown':value);
      assert.equal(account.current.credentialRef,'CUSTOM_PRIVATE_KEY');
      assert.equal(account.status,'configured');
    }
    ref='NEW_PRIVATE_KEY';source='file';account=await call('account');
    assert.equal(account.current.credentialRef,'NEW_PRIVATE_KEY');
    assert.equal(described.at(-1),'NEW_PRIVATE_KEY');
    configured=false;official='logged-out';account=await call('account');
    assert.deepEqual(account.sources,[]);assert.equal(account.current,null);assert.equal(account.status,'unconfigured');assert.equal(account.credentialSourcesVersion,1);
  }finally{for(const dispose of disposers.reverse())await dispose();await rm(root,{recursive:true,force:true});}
});
