import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {apply} from '../index.mjs';

test('one manual release serves legacy catalogs, optional model services and scoped events',async()=>{
  await mkdir(resolve('.tmp'),{recursive:true});
  const home=await mkdtemp(resolve('.tmp/compat-')),dir=join(home,'profiles/web');
  const handlers=new Map(),disposers=[],services={};
  let reads=0,legacyReads=0;
  const catalog=()=>({default:{provider:'example',model:'active'},groups:[
    {id:'example',name:'Example',models:[{id:'active',name:'Active',reasoning:{efforts:[{id:'custom'}]}}]},
  ]});
  const ctx={profileContext:{name:'web',dir,home},get:key=>services[key],
    sessionController:{list:async()=>({items:[{sessionId:'s',running:true,projections:{values:{}}}]}),
      modelCatalog(){legacyReads++;return catalog();}},
    agents:{list:()=>[]},sessionSkillCatalog:{},permissionPresets:{catalog:()=>({options:[]})},workspaceRegistry:{list:()=>[]},
    on:(name,fn)=>handlers.set(name,fn),effect:setup=>disposers.push(setup())};
  try{
    await mkdir(dir,{recursive:true});
    await apply(ctx);
    const json=async name=>JSON.parse(await readFile(join(dir,'codex-mobile-bridge',name),'utf8'));
    const {port}=await json('endpoint.json'),{token}=await json('connection.json');
    const request=async(action,body={},sid='s',credential=token)=>{
      const reply=await fetch('http://127.0.0.1:'+port+'/mobile',{method:'POST',headers:{
        Authorization:'Bearer '+credential},body:JSON.stringify({action,body,sid})});
      return {status:reply.status,value:reply.status===403?null:await reply.json()};
    };
    assert.equal((await request('status')).value.bridgeRevision,9);
    assert.equal(legacyReads,1);
    services.modelController={catalog(){assert.equal(this,services.modelController);reads++;return catalog();}};
    const preferred=await request('status',{revision:13});
    assert.equal(preferred.value.bridgeRevision,13);
    assert.equal((await request('lifecycle',{revision:13})).value.bridgeRevision,preferred.value.bridgeRevision);
    assert.equal(preferred.value.sessionEvents,true);
    assert.equal(preferred.value.transcriptEvents,true);
    const controller=ctx.sessionController;
    controller.projections=async()=>({asOfSeq:20});
    controller.events=async function(request,signal){
      assert.equal(this,controller);
      assert.equal(signal.aborted,false);
      assert.deepEqual(request.address,{kind:'session',sessionId:'s'});
      return {records:[{event:{type:'turn/end',seq:request.throughSeq,data:{reason:{kind:'completed'}}}}],hasMore:false,cursor:20};
    };
    controller.fork=async({atSeq})=>({sessionId:'fork-'+atSeq});
    assert.equal((await request('detail')).value.records[0].event.seq,20);
    assert.equal((await request('fork',{messageId:'12'})).value.result.id,'fork-12');
    let fallback=0;
    controller.page=async()=>{fallback++;return {records:[],hasMore:false};};
    controller.events=async()=>{throw Error('read failed');};
    assert.equal((await request('detail')).value.error,'read failed');
    assert.equal(fallback,0);
    delete controller.events;
    assert.equal((await request('detail')).status,200);
    assert.equal(fallback,1);
    delete controller.page;
    assert.equal((await request('detail')).status,400);
    assert.equal((await request('list')).value.sessions[0].capabilities.fork,false);
    assert.equal((await request('account')).value.currentModel,'example/active');
    const models=await request('catalog',{section:'models'});
    assert.deepEqual(models.value.models[0].efforts,['custom']);
    assert.equal(reads,3);assert.equal(legacyReads,1);
    const auth=await request('status',{revision:13,identityOnly:true});
    assert.deepEqual(Object.keys(auth.value).sort(),['bridgeRevision','connected','plugin']);
    assert.equal((await request('watch-session',{},'s','no')).status,403);
    const prior=(await request('watch-session')).value;
    handlers.get('session/event')({id:'other'},{type:'turn/end'});
    assert.deepEqual((await request('watch-session')).value,prior);
    handlers.get('session/event')({id:'s'},{type:'turn/end',data:{text:'private'}});
    const next=(await request('watch-session',prior)).value;
    assert.deepEqual(Object.keys(next),['cursor']);assert.notEqual(next.cursor,prior.cursor);
    assert.equal(reads,3);
    services.modelController.catalog=()=>{reads++;throw new TypeError('sensitive');};
    const failure=await request('account');
    assert.equal(failure.status,500);assert.doesNotMatch(failure.value.error,/sensitive/);
    assert.equal(reads,4);assert.equal(legacyReads,1);
    delete services.modelController;
    delete ctx.sessionController.modelCatalog;
    ctx.modelController={catalog};
    assert.equal((await request('status')).status,200);
    delete ctx.modelController;
    assert.match((await request('status')).value.error,/模型目录/);
  }finally{
    for(const dispose of disposers.reverse())await dispose();
    await rm(home,{recursive:true,force:true});
  }
});
