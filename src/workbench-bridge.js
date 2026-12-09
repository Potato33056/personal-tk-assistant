import {createWorkbenchStore} from './workbench-store.js';
import {collectionReadbackWindow,createWorkbenchEngine} from './workbench-engine.js';
import {createWorkbenchAi,loadWorkbenchResources} from './workbench-ai.js';
import {createPhoneModelCatalog} from './workbench-phone-models.js';
import {createWorkbenchShortcutReader} from './workbench-shortcuts.js';
import {readAiHistoryTask} from './ai-history.js';
import {nextCollectionAlarm} from './workbench-query.js';
const ALARM='personal-workbench-recovery';
export function trustedWorkbenchSender(chromeApi,sender){
 if(sender?.id!==chromeApi.runtime.id||typeof sender.url!=='string')return false;
 try{const actual=new URL(sender.url),expected=new URL(chromeApi.runtime.getURL('app.html'));return actual.origin===expected.origin&&actual.host===expected.host&&!actual.username&&!actual.password&&actual.pathname===expected.pathname&&actual.protocol===expected.protocol}catch{return false}
}
export function installWorkbenchBridge({chromeApi=globalThis.chrome,createExecutor,store=createWorkbenchStore(),createModel,resourcesLoader,modelsLoader,validatePanel}={}){
 const modelCatalog=resourcesLoader?null:createPhoneModelCatalog({storage:chromeApi.storage.local,seedLoader:async()=>{const response=await fetch(chromeApi.runtime.getURL('workbench-assets/phone-models.json'));if(!response.ok)throw new Error('机型资料未完整打包。');return response.json();}});
 const loadModels=options=>modelsLoader?modelsLoader(options):modelCatalog?modelCatalog.get(options):null;
 let resourcesPromise;const resources=()=>resourcesPromise??=Promise.resolve().then(()=>resourcesLoader?resourcesLoader():loadWorkbenchResources({chromeApi})).catch(error=>{resourcesPromise=null;throw error});
 const schedule=async()=>{
  if(!chromeApi.alarms)return;
  const collectionSince=Date.now()-collectionReadbackWindow;
  let next;
  if(store.readActivity){const activity=await store.readActivity({collectionSince});next=activity.active?0:activity.nextCollectionAt??(activity.pending?0:null);}
  else{
    const state=await store.read();
    next=state.runs.some(run=>['queued','running','pausing','stopping'].includes(run.status))?0:nextCollectionAlarm(state.products,collectionSince);
  }
  if(next===null){await chromeApi.alarms.clear(ALARM);return;}
  const delayInMinutes=Math.max(.5,(next-Date.now())/60000);
  const scheduled=await chromeApi.alarms.get?.(ALARM);
  if(!scheduled||scheduled.scheduledTime>Date.now()+delayInMinutes*60000)await chromeApi.alarms.create(ALARM,{delayInMinutes});
 };
 const notify=event=>{try{chromeApi.runtime.sendMessage({type:event?.type==='SUSPENDED_CAPTCHA'?'SUSPENDED_CAPTCHA':'WORKBENCH_CHANGED'}).catch(()=>{})}catch{}};
 const loadShortcuts=createWorkbenchShortcutReader({storage:chromeApi.storage?.local,readTask:readAiHistoryTask});
 const engine=createWorkbenchEngine({store,loadModels,loadShortcuts,loadResources:resources,createExecutor:options=>createExecutor({...options,chromeApi}),createModel:options=>createModel?createModel({...options,chromeApi}):createWorkbenchAi({...options,chromeApi}),onChange:notify,schedule});
 const listener=(message,sender,sendResponse)=>{if(message?.type!=='WORKBENCH')return false;if(!trustedWorkbenchSender(chromeApi,sender)){sendResponse({ok:false,error:'请从星轨工作台使用此功能。',code:'WORKBENCH_SENDER',requestNotSent:true});return false}if(typeof message.action!=='string'||message.payload!==undefined&&(!message.payload||typeof message.payload!=='object'||Array.isArray(message.payload))){sendResponse({ok:false,error:'工作台请求结构无效。',code:'WORKBENCH_INVALID',requestNotSent:true});return false}Promise.resolve(validatePanel?.(sender)).then(()=>engine.dispatch(message.action,message.payload||{},sender.tab?.windowId)).then(data=>sendResponse({ok:true,data}),error=>sendResponse({ok:false,error:String(error?.message||'工作台操作失败。').slice(0,1200),code:error.code||'WORKBENCH_ERROR',requestNotSent:error.requestNotSent===true,outcomeUnknown:error.outcomeUnknown===true,...(Array.isArray(error.origins)?{origins:error.origins}:{} )}));return true};
 chromeApi.runtime.onMessage.addListener(listener);
 const wake=alarm=>{if(!alarm||alarm.name===ALARM)void engine.ready().then(()=>engine.active?undefined:engine.pollCollection()).finally(schedule).catch(()=>{})};
 chromeApi.alarms?.onAlarm?.addListener(wake);
 chromeApi.runtime.onStartup?.addListener(wake);
 // Startup marks interrupted requests locally. The alarm only queries their results.
 void engine.ready().then(schedule).catch(()=>{});
 return {engine,store,dispose(){chromeApi.runtime.onMessage.removeListener(listener);chromeApi.alarms?.onAlarm?.removeListener(wake);chromeApi.runtime.onStartup?.removeListener(wake)}};
}
