import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const stages=[
  ['01-telegram-ingestion','intake',1],['02-media-processing','media',1],
  ['03-r2-storage','reconcile',5],['04-ai-classification','batches',2],
  ['05-ai-content-strategy','generation',3],['06-ai-content-generator','generation',3],
  ['07-content-approval','approval',2],['08-content-scheduler','scheduler',1],
  ['09-social-publisher','publishing',1],['10-storage-cleanup','cleanup',10],
  ['11-analytics-feedback','analytics',60]
];
const out=join(process.cwd(),'workflows','production');
mkdirSync(out,{recursive:true});
function httpNode(id,stage){return {
  parameters:{method:'POST',url:`http://social-service:8080/internal/v1/${stage.startsWith('events/')?stage:`ticks/${stage}`}`,
    authentication:'genericCredentialType',genericAuthType:'httpHeaderAuth',
    sendBody:true,specifyBody:'json',jsonBody:'{}',options:{timeout:30000}},
  id,name:'Internal API tick',type:'n8n-nodes-base.httpRequest',typeVersion:4.2,
  position:[420,260],credentials:{httpHeaderAuth:{id:'SET_AFTER_IMPORT',name:'Social Internal Bearer'}}
};}
for(const [name,stage,minutes] of stages){
  const nodes=[{
    parameters:{rule:{interval:[{field:'minutes',minutesInterval:minutes}]}},
    id:`${name}-schedule`,name:'Schedule',type:'n8n-nodes-base.scheduleTrigger',typeVersion:1.2,position:[180,260]
  },httpNode(`${name}-http`,stage)];
  if(name==='05-ai-content-strategy') nodes[1].parameters.jsonBody='{"stage":"strategy"}';
  if(name==='06-ai-content-generator') nodes[1].parameters.jsonBody='{"stage":"draft"}';
  const data={name:`Social Hub ${name}`,nodes,connections:{Schedule:{main:[[{node:'Internal API tick',type:'main',index:0}]]}},
    active:false,settings:{timezone:'Asia/Ho_Chi_Minh',executionOrder:'v1'},tags:[],pinData:{}};
  writeFileSync(join(out,`${name}.json`),JSON.stringify(data,null,2)+'\n');
}
const error={name:'Social Hub 12-error-handler',active:false,settings:{executionOrder:'v1'},tags:[],pinData:{},
  nodes:[{parameters:{},id:'error-trigger',name:'Error Trigger',type:'n8n-nodes-base.errorTrigger',typeVersion:1,position:[180,260]},
    {parameters:{assignments:{assignments:[
      {id:'workflow_id',name:'workflow_id',value:'={{ $json.workflow.id }}',type:'string'},
      {id:'execution_id',name:'execution_id',value:'={{ $json.execution.id }}',type:'string'},
      {id:'error_code',name:'error_code',value:'WORKFLOW_RUNTIME_ERROR',type:'string'}
    ]},includeOtherFields:false,options:{}},id:'redact',name:'Sanitized fields',type:'n8n-nodes-base.set',typeVersion:3.4,position:[400,260]},
    {...httpNode('error-http','events/n8n-error'),position:[620,260],parameters:{
      ...httpNode('x','events/n8n-error').parameters,jsonBody:'={{ JSON.stringify($json) }}'
    }}],
  connections:{'Error Trigger':{main:[[{node:'Sanitized fields',type:'main',index:0}]]},
    'Sanitized fields':{main:[[{node:'Internal API tick',type:'main',index:0}]]}}};
writeFileSync(join(out,'12-error-handler.json'),JSON.stringify(error,null,2)+'\n');
