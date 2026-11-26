// Shared light surfaces for plugin-owned dialogs, including dialogs inside a ShadowRoot.
// Merchant-native dialogs are intentionally outside this selector.
export const nativeDialogCSS=String.raw`
dialog.tk-native-dialog{color-scheme:light;box-sizing:border-box;width:min(var(--native-dialog-width,620px),calc(100vw - 32px));max-width:calc(100vw - 32px);max-height:calc(100dvh - 48px);margin:auto;padding:0;overflow:hidden;border:1px solid #dce5f0;border-radius:12px;background:#fff;color:#172e52;box-shadow:0 18px 60px #172e5233;font:14px/1.55 "Segoe UI","Microsoft YaHei UI","Microsoft YaHei",sans-serif}
dialog.tk-native-dialog::backdrop{background:#172e5266}
dialog.tk-native-dialog[open],.tk-native-dialog>.native-dialog-form{display:flex;flex-direction:column;min-height:0}
.tk-native-dialog>.native-dialog-form{max-height:inherit;width:100%;margin:0}
.tk-native-dialog *{box-sizing:border-box}
.tk-native-dialog .native-dialog-head{display:flex;align-items:center;justify-content:space-between;flex:none;gap:16px;padding:18px 24px;border-bottom:1px solid #e7edf5;background:#fff}
.tk-native-dialog .native-dialog-head :is(h2,h3){margin:0;color:#172e52;font-size:20px;line-height:1.4;font-weight:700}
.tk-native-dialog .native-dialog-body{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:20px 24px;scrollbar-gutter:stable}
.tk-native-dialog .native-dialog-foot{display:flex;align-items:center;justify-content:flex-end;flex:none;flex-wrap:wrap;gap:9px;padding:14px 24px;margin:0;border-top:1px solid #dce5f0;background:#f7faff}
.tk-native-dialog .native-dialog-foot>span:first-child{margin-right:auto;color:#536d90;font-size:12px}
.tk-native-dialog :is(h4,h5){margin:18px 0 9px;color:#365276;font-size:13px;font-weight:650}
.tk-native-dialog .native-dialog-body>:first-child{margin-top:0}
.tk-native-dialog p{margin:10px 0;color:#536d90;overflow-wrap:anywhere}
.tk-native-dialog label{display:grid;gap:7px;min-width:0;margin:12px 0;color:#365276;font-size:13px}
.tk-native-dialog label:has(>input[type=checkbox]),.tk-native-dialog label:has(>input[type=radio]){display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tk-native-dialog :is(input:not([type=checkbox],[type=radio]),select,textarea){width:100%;max-width:100%;min-width:0;padding:7px 10px;border:1px solid #dce5f0;border-radius:6px;background:#fff;color:#172e52;font:inherit}
.tk-native-dialog :is(input:not([type=checkbox],[type=radio]),select){min-height:36px}
.tk-native-dialog :is(input,select,textarea):focus{outline:2px solid #285ed144;outline-offset:1px;border-color:#285ed1}
.tk-native-dialog input:is([type=checkbox],[type=radio]){flex:none;width:14px;height:14px;margin:0;accent-color:#285ed1}
.tk-native-dialog textarea{resize:vertical;min-height:110px;line-height:1.65}
.tk-native-dialog :is(input,select,textarea):disabled{background:#f3f6fa;color:#7d8da3;cursor:not-allowed}
.tk-native-dialog button{min-height:36px;padding:7px 13px;border:1px solid #d4e0ee;border-radius:6px;background:#fff;color:#21416f;cursor:pointer;font:600 13px/1.4 "Segoe UI","Microsoft YaHei UI",sans-serif;white-space:nowrap}
.tk-native-dialog button:hover:enabled{background:#edf2f8;border-color:#b6c9e3}
.tk-native-dialog button:focus-visible{outline:2px solid #285ed1;outline-offset:2px}
.tk-native-dialog button:disabled{opacity:.5;cursor:not-allowed}
.tk-native-dialog .native-dialog-primary,.tk-native-dialog button[type=submit]{border-color:#285ed1;background:#285ed1;color:#fff;box-shadow:0 2px 5px #285ed122}
.tk-native-dialog .native-dialog-primary:hover:enabled,.tk-native-dialog button[type=submit]:hover:enabled{background:#214fb4;border-color:#214fb4}
.tk-native-dialog .native-dialog-danger{border-color:#b03149!important;background:#b03149!important;color:#fff!important}
.tk-native-dialog .native-dialog-close{display:grid;place-items:center;flex:none;min-height:30px;width:30px;padding:0;border-color:#e0e9f5;background:#f2f6fc;color:#597da9;font-size:20px;font-weight:400}
.tk-native-dialog .native-dialog-notice,.tk-native-dialog .native-dialog-warning{padding:11px 13px;border:1px solid #dce5f0;border-radius:7px;background:#edf2f8;color:#42628b;font-size:13px}
.tk-native-dialog .native-dialog-warning{border-color:#f0d7c7;background:#fff5eb;color:#9e3e1a}
.tk-native-dialog .native-dialog-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 16px}
.tk-native-dialog .native-dialog-section+.native-dialog-section{margin-top:18px}
.tk-native-dialog a{color:#285ed1}
@media(max-width:540px){dialog.tk-native-dialog{width:calc(100vw - 20px);max-width:calc(100vw - 20px);max-height:calc(100dvh - 24px);border-radius:10px}.tk-native-dialog .native-dialog-head{padding:15px 16px}.tk-native-dialog .native-dialog-head :is(h2,h3){font-size:18px}.tk-native-dialog .native-dialog-body{padding:16px}.tk-native-dialog .native-dialog-foot{padding:12px 16px}.tk-native-dialog .native-dialog-grid{grid-template-columns:minmax(0,1fr)}.tk-native-dialog .native-dialog-foot button{min-height:40px}}
@media(max-width:719px),(pointer:coarse){.tk-native-dialog button,.tk-native-dialog :is(input:not([type=checkbox],[type=radio]),select){min-height:44px}.tk-native-dialog .native-dialog-close{width:44px;min-height:44px}.tk-native-dialog label:has(>input[type=checkbox]),.tk-native-dialog label:has(>input[type=radio]){min-height:36px}.tk-native-dialog .native-dialog-foot button{min-height:44px}}
@media(max-height:480px){dialog.tk-native-dialog{max-height:calc(100dvh - 16px)}.tk-native-dialog .native-dialog-head{padding-block:10px}.tk-native-dialog .native-dialog-foot{padding-block:10px}.tk-native-dialog .native-dialog-body{padding-block:12px}}
`;

// Move existing controls without cloning them: form ownership, listeners and data selectors survive.
export function nativeDialogLayout(dialog,{form=false,closeButton=null}={}){
  dialog.classList.add('tk-native-dialog');
  const container=form?dialog.querySelector(':scope > form'):dialog;
  if(!container)return dialog;
  if(closeButton&&!container.querySelector('[autofocus]'))container.querySelector('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')?.setAttribute('autofocus','');
  if(container.matches('form'))container.classList.add('native-dialog-form');
  if(container.querySelector(':scope > .native-dialog-body'))return dialog;
  const children=[...container.children];
  const head=children.find(node=>node.matches('.tool-head,header,h2,h3'));
  const foot=[...children].reverse().find(node=>node!==head&&node.matches('footer,.tool-controls,.modal-foot'));
  if(head){
    let wrapper=head;
    if(head.matches('h2,h3')){wrapper=dialog.ownerDocument.createElement('header');head.before(wrapper);wrapper.append(head);}
    wrapper.classList.add('native-dialog-head');
    if(closeButton)wrapper.append(closeButton);
  }
  const body=dialog.ownerDocument.createElement('div');body.className='native-dialog-body';
  for(const node of [...container.childNodes])if(node!==head&&node!==foot&&!(node.nodeType===1&&node.classList.contains('native-dialog-head'))&&!(node.nodeType===1&&node.matches('style')))body.append(node);
  if(foot){foot.classList.add('native-dialog-foot');container.insertBefore(body,foot);}else container.append(body);
  return dialog;
}
