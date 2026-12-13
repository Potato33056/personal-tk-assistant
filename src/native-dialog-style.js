// Page tools inherit the shared theme from the extension's shadow host. Isolated
// consumers without ui-theme.css retain the original light fallback palette.
export const nativeDialogCSS=String.raw`
dialog.tk-native-dialog{
  --native-surface:var(--xg-surface,#fff);
  --native-soft:var(--xg-soft,#f7faff);
  --native-ink:var(--xg-ink,#172e52);
  --native-muted:var(--xg-muted,#536d90);
  --native-line:var(--xg-line,#dce5f0);
  --native-control-line:var(--xg-control-line,#d4e0ee);
  --native-accent:var(--xg-accent,#285ed1);
  --native-selected:var(--xg-accent-wash,#edf2f8);
  --native-button:var(--xg-button-bg,#285ed1);
  --native-button-text:var(--xg-button-text,#fff);
  --native-height:var(--xg-control-height,36px);
  --native-pad:var(--xg-pad,20px);
  color-scheme:light;box-sizing:border-box;width:min(var(--native-dialog-width,620px),calc(100vw - 32px));max-width:calc(100vw - 32px);max-height:calc(100dvh - 48px);margin:auto;padding:0;overflow:hidden;border:1px solid var(--native-line);border-radius:var(--xg-dialog-radius,14px);background:var(--native-surface);color:var(--native-ink);box-shadow:0 18px 60px #172e5233;font:14px/22px "Segoe UI","Microsoft YaHei UI","Microsoft YaHei",sans-serif
}
:host([data-xg-theme="dark"]) dialog.tk-native-dialog,:root[data-xg-theme="dark"] dialog.tk-native-dialog{color-scheme:dark;box-shadow:0 18px 60px #0006}
dialog.tk-native-dialog::backdrop{background:#172e5266}
:host([data-xg-theme="dark"]) dialog.tk-native-dialog::backdrop,:root[data-xg-theme="dark"] dialog.tk-native-dialog::backdrop{background:#050c19aa}
dialog.tk-native-dialog[open],.tk-native-dialog>.native-dialog-form{display:flex;flex-direction:column;min-height:0}
.tk-native-dialog>.native-dialog-form{max-height:inherit;width:100%;margin:0}
.tk-native-dialog *{box-sizing:border-box}
.tk-native-dialog .native-dialog-head{display:flex;align-items:center;justify-content:space-between;flex:none;gap:16px;padding:calc(var(--native-pad) - 4px) var(--native-pad);border-bottom:1px solid var(--native-line);background:var(--native-surface)}
.tk-native-dialog .native-dialog-head :is(h2,h3){margin:0;color:var(--native-ink);font-size:18px;line-height:26px;font-weight:600}
.tk-native-dialog .native-dialog-body{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:var(--native-pad);scrollbar-gutter:stable}
.tk-native-dialog .native-dialog-foot{display:flex;align-items:center;justify-content:flex-end;flex:none;flex-wrap:wrap;gap:8px;padding:calc(var(--native-pad) - 6px) var(--native-pad);margin:0;border-top:1px solid var(--native-line);background:var(--native-soft)}
.tk-native-dialog .native-dialog-foot>span:first-child{margin-right:auto;color:var(--native-muted);font-size:12px}
.tk-native-dialog :is(h4,h5){margin:18px 0 9px;color:var(--native-ink);font-size:13px;font-weight:650}
.tk-native-dialog .native-dialog-body>:first-child{margin-top:0}
.tk-native-dialog p{margin:10px 0;color:var(--native-muted);overflow-wrap:anywhere}
.tk-native-dialog label{display:grid;gap:7px;min-width:0;margin:12px 0;color:var(--native-ink);font-size:13px}
.tk-native-dialog label:has(>input[type=checkbox]),.tk-native-dialog label:has(>input[type=radio]){display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tk-native-dialog :is(input:not([type=checkbox],[type=radio]),select,textarea){width:100%;max-width:100%;min-width:0;padding:4px 10px;border:1px solid var(--native-control-line);border-radius:7px;background:var(--native-surface);color:var(--native-ink);font:inherit}
.tk-native-dialog :is(input:not([type=checkbox],[type=radio]),select){min-height:var(--native-height)}
.tk-native-dialog :is(input,select,textarea):focus{outline:2px solid var(--native-accent);outline-offset:1px;border-color:var(--native-accent)}
.tk-native-dialog :is(input,textarea)::placeholder{color:var(--native-muted);opacity:1}
.tk-native-dialog input:is([type=checkbox],[type=radio]){flex:none;width:14px;height:14px;margin:0;accent-color:var(--native-button)}
.tk-native-dialog textarea{resize:vertical;min-height:110px;line-height:1.65}
.tk-native-dialog :is(input,select,textarea):disabled{background:var(--xg-canvas,#f3f6fa);color:var(--native-muted);cursor:not-allowed}
.tk-native-dialog button{min-height:var(--native-height);padding:5px 13px;border:1px solid var(--native-control-line);border-radius:7px;background:var(--native-surface);color:var(--native-ink);cursor:pointer;font:600 13px/20px "Segoe UI","Microsoft YaHei UI",sans-serif;white-space:nowrap}
.tk-native-dialog button:hover:enabled{background:var(--native-selected);border-color:var(--native-accent)}
.tk-native-dialog button:focus-visible{outline:2px solid var(--native-accent);outline-offset:2px}
.tk-native-dialog button:disabled{opacity:.65;cursor:not-allowed}
.tk-native-dialog .native-dialog-primary,.tk-native-dialog button[type=submit]{border-color:var(--native-button);background:var(--native-button);color:var(--native-button-text);box-shadow:0 2px 5px #285ed122}
.tk-native-dialog .native-dialog-primary:hover:enabled,.tk-native-dialog button[type=submit]:hover:enabled{background:var(--xg-button-hover,#214fb4);border-color:var(--xg-button-hover,#214fb4)}
.tk-native-dialog .native-dialog-danger{border-color:var(--xg-danger,#b03149)!important;background:var(--xg-danger-wash,#b03149)!important;color:var(--xg-danger,#fff)!important}
.tk-native-dialog .native-dialog-close{display:grid;place-items:center;flex:none;min-height:30px;width:30px;padding:0;border-color:var(--native-line);background:var(--native-soft);color:var(--native-muted);font-size:20px;font-weight:400}
.tk-native-dialog .native-dialog-notice,.tk-native-dialog .native-dialog-warning{padding:11px 13px;border:1px solid var(--native-line);border-radius:7px;background:var(--native-selected);color:var(--native-ink);font-size:13px}
.tk-native-dialog .native-dialog-warning{border-color:var(--xg-warning,#f0d7c7);background:var(--xg-warning-wash,#fff5eb);color:var(--xg-warning,#9e3e1a)}
.tk-native-dialog .native-dialog-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 16px}
.tk-native-dialog .native-dialog-section+.native-dialog-section{margin-top:18px}
.tk-native-dialog a{color:var(--native-accent)}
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
