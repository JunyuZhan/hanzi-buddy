// 把仓库里预生成的图标资源复制到 cap add android 生成的工程中。
// 图标在 resources/android 下按 mipmap 密度分好，CI 只需复制，无需图像库。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcBase = path.join(root, 'resources', 'android');
const dstBase = path.join(root, 'android', 'app', 'src', 'main', 'res');

if (!fs.existsSync(srcBase) || !fs.existsSync(dstBase)) {
  console.error('[icon] 缺少图标源或安卓工程目录');
  process.exit(1);
}

let count = 0;
for (const folder of fs.readdirSync(srcBase)) {
  const srcDir = path.join(srcBase, folder);
  if (!fs.statSync(srcDir).isDirectory()) continue;
  const dstDir = path.join(dstBase, folder);
  fs.mkdirSync(dstDir, { recursive: true });
  for (const file of fs.readdirSync(srcDir)) {
    fs.copyFileSync(path.join(srcDir, file), path.join(dstDir, file));
    count += 1;
  }
}
console.log(`[icon] 已安装 ${count} 个图标文件`);
