import {operationsEscape as e} from '../src/operations-ui.js';
import {priceText,yuanText} from './web-selection-model.js';
import {fenText} from './web-selection-source-model.js';

// Only the website loads its own appearance script. A credentialless embed
// renders a static snapshot of a sample that has already been read.
export function sampleDetail(p,source,embedded=false){
  const title=source?.name||p.title;
  const price=source?'拿货 '+fenText(source.buy)+' · 成本 '+fenText(source.cost)+' · 利润 '+fenText(source.profit):
    priceText(p)+' · '+yuanText(p.yuan);
  const base=embedded?e(location.origin):'';
  const ui=embedded?document.documentElement.dataset:null;
  const appearance=ui?` data-xg-theme="${ui.xgTheme==='dark'?'dark':'light'}" data-xg-density="${ui.xgDensity==='compact'?'compact':'standard'}"`:'';
  return `<!doctype html><html lang="zh-CN"${appearance}><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="referrer" content="no-referrer"><title>${e(title)} · 星轨模拟商品</title>
    <link rel="stylesheet" href="${base}/ui-theme.css"><link rel="stylesheet" href="${base}/app.css">
    <link rel="stylesheet" href="${base}/operations-workspace.css"><link rel="stylesheet" href="${base}/web-selection.css">
    ${embedded?'':'<script type="module" src="/web-selection-preview.js"></script>'}</head>
    <body><main class="operations"><article class="ops-panel selection-sample-preview">
      <small>星轨 · ${source?'本机模拟货源':'本机模拟商品'} · ${e(p.site)}</small><h1>${e(title)}</h1>
      <p>${e(p.shop)} · ${e(p.id)}</p>
      <strong>${e(price)}</strong>
      <p>本机选品演示，未连接 1688 或打开实际商品。金额仅为样例。</p>
    </article></main></body></html>`;
}
