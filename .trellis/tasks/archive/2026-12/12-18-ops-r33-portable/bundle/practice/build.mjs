// Run from the root of a local checkout that includes the R33 integration commit.
// Only the exercise template and its own output directory come from disk. Read the
// application and sample data from the pinned Git commit, never from a user profile.
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {Script,runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const rev='870d9a2f4b397499e3cc539cc085db24b55283ef';
const out=resolve(process.argv[2]||'reports/ops-1218-r33/practice');
const src=path=>execFileSync('git',['show',rev+':'+path],{encoding:'utf8'}).replace(/\r\n/g,'\n');
const local=path=>readFileSync(new URL(path,import.meta.url),'utf8').replace(/\r\n/g,'\n');
function slice(text,first,last){
  const i=text.indexOf(first), j=last?text.indexOf(last,i+first.length):text.length;
  assert.ok(i>=0&&j>i,first+' .. '+last);
  return text.slice(i,j);
}
const modules=[];
function add(name,code,scope){
  const body=code.replace(/^import \{([A-Za-z, ]+)\} from '\.\/([\w-]+)\.js';/gm,
    (_,symbols,file)=>'const {'+symbols.replace(/\s+as\s+/g,':')+'}=libs["'+file+'"];')
    .replace(/^export \{skuPairs\};/m,'').replace(/^export (const |function |async function )/gm,'$1');
  assert.doesNotMatch(body,/\b(?:import|export)\s+(?:\{|const|async|function|\*)/);
  modules.push('libs["'+name+'"]=(()=>{\n'+body+'\nreturn {'+scope+'};\n})();\n');
}
const js=name=>src('src/'+name+'.js');
add('duohong-sku-data',js('duohong-sku-data'),'skuPairs');
add('duohong-model-page',slice(js('duohong-model-page'),'export function recognizeDuohongModels','export async function operateDuohongModel'),'recognizeDuohongModels');
add('duohong-sku',js('duohong-sku'),'skuPairs,matchSkuLine,completionIssues,isLegacyReference,lookupFactory,isSplitLegacyReference');
add('duohong-order-flow',js('duohong-order-flow'),'orderKey,orderRevision,orderScope,describeOrder,filterOrders,createArrivalTracker,createOrderFlow,savePlan,orderNotes');
add('duohong-desk-session',js('duohong-desk-session'),'createDeskSession,eligibleSelection');
const look=js('ui-appearance');
add('ui-appearance',look.replace(slice(look,'function appearanceStorage(','export function createUiAppearance'),"function appearanceStorage(){throw new Error('offline')}\n"),'createUiAppearance');
// No thumbnails, gallery, site access, extension APIs or order editor are loaded.
const view=js('duohong-desk-view');
add('view',"const duohongOrderImage=()=>'';\n"+slice(view,'import {skuPairs}','function editFields('),'orderRow,tableHead');
const modal=js('duohong-desk-panels');
add('panel',slice(modal,'const esc =','  function catalogue(')+slice(modal,'  function confirmSave(','  function confirmAuto(')+'return {confirmSave};\n}','deskPanels');
const fixtures=slice(src('tests/fixtures/duohong-live-v6.mjs'),'function order(','function installList(');
const sampleData=runInNewContext(fixtures.replace('export const samples','const samples')+
  '\n[{...samples.fresh,id:"578120261217001500"},samples.oldPair,samples.oldSuffix]',{},{timeout:500});
const orders=sampleData.map(({id,shop,status,lines})=>({id,shop,status,notes:[],deskProof:'practice-'+id,
  lines:lines.map(({sku,product,quantity,attributes,code})=>({skuId:sku,productId:product,quantity,attributes,code}))}));
const repair=src('tests/duohong-entry-repair.test.mjs');
const models=JSON.parse(/const models=(\[.*?\]);/.exec(repair)[1].replaceAll("'",'"'));
const factory=/return \{factory:'(\d+)',model:models\[child\]\}/.exec(repair)[1];
assert.deepEqual(models,['苹果15','苹果14PRO']);
assert.deepEqual([...orders[1].lines.map(x=>x.quantity)],[1,2]);
const model=/const suffixModel = '([^']+)'/.exec(src('tests/duohong-live-desk-smoke.mjs'))[1];
const {code,factory:prior,model:tail,material,color,image}=sampleData[2].lines[0];
const before={code,factory:prior,model:tail,material,color,image};
assert.equal(model,'苹果17PROMAX');
assert.equal(code,prior+'-07');
assert.deepEqual([tail,material,color,image],['07','','','']);
const data=JSON.stringify({orders,models,factory,suffix:{model,before}});
const script="'use strict';\n(()=>{\nconst libs={};\n"+modules.join('')+'\nconst samples='+data+';\n'+local('practice.js')+'\n})();';
new Script(script);
assert.doesNotMatch(script,/<\/script|(?:fetch|XMLHttpRequest|WebSocket|openDatabase|eval|window\.open|sendBeacon)\s*\(|chrome\.runtime|https?:\/\/(?!www\.w3\.org)/i);
const base=src('src/app.css');
const styles=[src('src/ui-theme.css'),slice(base,':root {','.shell {'),src('src/duohong-desk.css'),src('src/duohong-desk-panels.css'),local('practice.css')].join('\n')
  .replaceAll("url('./duohong-demo.png')",'none');
assert.doesNotMatch(styles,/@import|url\(|<\/style/i);
const sha=(s,enc='hex')=>createHash('sha256').update(s).digest(enc);
const policy="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; style-src 'sha256-"+sha(styles,'base64')+"'; script-src 'sha256-"+sha(script,'base64')+"'";
const html=local('page.html').replace('<!--POLICY-->',()=>'<meta http-equiv="Content-Security-Policy" content="'+policy+'">')
 .replace('<!--STYLE-->',()=>'<style>'+styles+'</style>').replace('<!--SCRIPT-->',()=>'<script>'+script+'</script>');
mkdirSync(out,{recursive:true});
const path=resolve(out,'旧订单匹配练习.html');
writeFileSync(path,html,'utf8');
console.log(JSON.stringify({source:rev,bytes:Buffer.byteLength(html),sha256:sha(html)}));
