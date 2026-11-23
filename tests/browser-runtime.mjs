import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
let chromium;
try{
  ({chromium}=require(process.env.TK_PLAYWRIGHT_MODULE||'playwright-core'));
}catch(error){
  throw new Error('请安装 Playwright Core 或设置 TK_PLAYWRIGHT_MODULE，详见 CONTRIBUTING.md。',{cause:error});
}
export {chromium};

export function testChromeExecutable(reports){
  const stagedChrome=path.join(reports,'tooling','chrome-win64','chrome.exe');
  const executable=process.env.TK_TEST_CHROME||stagedChrome;
  if(!fs.existsSync(executable))throw new Error('请用 TK_TEST_CHROME 指定 Chrome for Testing 的可执行文件。');
  return executable;
}
