import { PGlite } from '@electric-sql/pglite';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { createOperationsService } from './server.mjs';

const port = 18450, host = '127.0.0.1';
const webOrigin = 'http://' + host + ':' + port;
const publishing=process.argv.includes('--publishing');
const shops=process.argv.includes('--shops')&&!publishing;
const url = webOrigin + (publishing?'/tk/ads':shops?'/tk/shops':'/tk');
const username = publishing?'r29-ads':shops?'r29-shops':'r29-demo', password = randomBytes(10).toString('hex');
const db = new PGlite();
let server, closed = false;
async function stop() {
  if (closed) return;
  closed = true;
  if (server?.listening) {
    const ended = once(server, 'close');
    server.close();
    server.closeIdleConnections();
    await ended;
  }
  await db.close();
  process.stdin.pause();
}
console.log('星轨 R29 正在启动本机演示，请稍候…');
try {
  const plan=shops?(await import('./preview-shops.mjs')).previewShopPlan(webOrigin):null;
  server = await createOperationsService({db, webOrigin, username, password, requireOwner:true,
    fixtureMode:publishing||shops, publishSamples:publishing, adsSamples:publishing, selectionSamples:shops,
    sampleSheetKeys:plan?.keys});
  if(plan)await plan.populate(db);
  server.listen(port, host);
  await once(server, 'listening');
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.once(signal, () => void stop());
  if (process.argv.includes('--no-open')) process.stdin.once('data', () => void stop());
  console.log('本机运营中心  ' + url);
  if(publishing){
    console.log('本机广告和发布模拟 · 请使用本次临时账号登录，重启后数据清空。');
    console.log('自动规则      '+webOrigin+'/tk/ads/rules');
    console.log('视频与账号    '+webOrigin+'/tk/ads/publish?tab=accounts');
    console.log('可试用广告和发布账号分开连接、三种选片来源、规则试跑、排期、试听和带图导出。');
    console.log('请用随包的模拟素材。切勿连接真实账号、店铺或联测插件。不会真实投放或发布。');
  }else if(shops) {
    console.log('模拟店铺操作 · 请在店铺管理中登录，临时资料重启清空。');
    console.log('如需对照插件与网页，请在独立测试插件填 '+webOrigin+'，用下方账号登录，无需同步。');
    console.log('可改店铺备注、打开美国站的 101 条差评翻页、按店查看保证金和回款。');
    console.log('保证金、在途资金、违规记录可按当前筛选导出星轨样表，仅限模拟店。');
    console.log('选品与货源    '+webOrigin+'/tk/selection');
    console.log('可试用九站本机样本、潜力白牌、国内同款及星标收藏。不会消耗原站额度。');
    console.log('访客演示与登录后的测试记录分开。使用下方临时账号查看测试记录。');
  }else console.log('无需登录即可查看大盘、保证金和在途资金。要查看登录后的菜单，可用本次临时账号。');
  console.log('临时账号  ' + username);
  console.log('临时密码  ' + password);
  console.log('请勿输入真实账号或同步真实店铺。关闭本窗口即停止，临时账号和服务端数据随之清空。');
  if (!process.argv.includes('--no-open')) execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],
    {windowsHide:true},err=>{ if (err) console.log('请在浏览器手动打开 ' + url); });
} catch (err) {
  console.error(err.code === 'EADDRINUSE' ? '本机端口 18450 已在使用。R29 一次只开一个入口。切换前先关闭原演示窗口。' : '启动失败。请完整解压到本机短路径后重试。' + err.message);
  await stop().catch(()=>{});
  process.exitCode = 1;
}
