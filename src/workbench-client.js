// Trusted extension-page RPC. Local trial never invents account/product/task data.
import * as platform from './platform.js';

export const WORKBENCH_MENU=[
  {id:'workbench',label:'采集改品',group:'商品工作台'},
  {id:'workbench-publish',label:'上架管理',group:'商品工作台'},
  {id:'workbench-orders',label:'订单匹配与推工',group:'商品工作台'},
  {id:'workbench-tasks',label:'任务记录',group:'商品工作台'}
];
export const isWorkbenchView=view=>WORKBENCH_MENU.some(item=>item.id===view);

export async function requestWorkbench(action,payload={}){
  if(!platform.isExtension){
    if(action==='state')return {settings:{},products:[],runs:[],connection:{erp:{connected:false,accountId:'',shops:[]},source:{connected:false},message:'请加载完整扩展，在已登录的希音和妙手会话中使用商品工作台。'}};
    throw Object.assign(new Error('真实工作台任务需加载扩展；本地试用不执行采集、AI 改品或上架。'),{requestNotSent:true});
  }
  let response;
  try{response=await chrome.runtime.sendMessage({type:'WORKBENCH',action,payload});}
  catch{
    const readonly=['state','detail','catalog','records','export','importPreview','previewPublish'].includes(action);
    throw Object.assign(new Error(readonly?'未能读取工作台数据，请刷新后重试。':'工作台未返回结果。请刷新记录并核对任务状态，不要重复提交。'),{outcomeUnknown:!readonly});
  }
  if(!response?.ok)throw Object.assign(new Error(response?.error||'工作台请求未确认，请刷新记录。'),{
    code:response?.code,requestNotSent:response?.requestNotSent===true,outcomeUnknown:response?.outcomeUnknown===true,
    ...(Array.isArray(response?.origins)?{origins:response.origins}:{} ),
    ...(Array.isArray(response?.permissions)?{permissions:response.permissions}:{} )
  });
  return response.data;
}
