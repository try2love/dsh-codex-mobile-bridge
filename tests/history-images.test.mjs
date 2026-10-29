import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readHistoryImage} from '../host.mjs';

test('native image preview only reads the reference owned by the selected cold history',async()=>{
 const ref={attachmentId:'stored',bytes:3,mediaType:'image/png'},calls=[];let disposed=0;
 const events=[{seq:4,type:'user/message',data:{content:[{type:'image',attachment:ref}]}}];
 const ctx={get:name=>name==='sessionQuery'?{observeSession:async(sid,options)=>{calls.push({sid,options});return {events,[Symbol.dispose](){disposed++;}};}}:name==='attachments'?{readImage:async value=>{assert.equal(value,ref);return {ref,data:Buffer.from('png')};}}:null};
 assert.deepEqual(await readHistoryImage(ctx,'selected',{seq:4,part:0}),{mediaType:'image/png',data:'cG5n'});
 assert.equal(calls[0].sid,'selected');assert.equal(calls[0].options.projectionMode,'none');assert.equal(disposed,1);
 await assert.rejects(()=>readHistoryImage(ctx,'selected',{seq:5,part:0}),/未找到/);assert.equal(disposed,2);
 await assert.rejects(()=>readHistoryImage(ctx,'selected',{seq:4,part:-1}),/无效/);assert.equal(disposed,2);
 ref.bytes=21*1024*1024;await assert.rejects(()=>readHistoryImage(ctx,'selected',{seq:4,part:0}),/大小/);assert.equal(disposed,3);
});
