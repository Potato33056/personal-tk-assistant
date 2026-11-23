import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const configuredRoot=process.env.TK_AURORA_SOURCE_DIR;
const sourceRoot=configuredRoot?path.resolve(configuredRoot):fileURLToPath(new URL('../../tk-aurora-analysis/',import.meta.url));
export const hasSourceReference=fs.existsSync(sourceRoot);
export const sourceOnly={skip:hasSourceReference?false:'本地未配置 v3.2.2 参考源码'};

if(configuredRoot&&!hasSourceReference)throw new Error('TK_AURORA_SOURCE_DIR 指向的参考源码目录不存在。');

export function readSourceReference(file){
  return fs.readFileSync(path.join(sourceRoot,file),'utf8');
}
