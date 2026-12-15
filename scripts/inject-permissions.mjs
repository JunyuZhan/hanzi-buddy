// 确保安卓清单里有录音权限（Web 端 getUserMedia 需要）。
// CI 每次 cap add/sync 后执行，重复执行是幂等的。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(manifest)) {
  console.error('[permissions] 未找到 AndroidManifest.xml，请先执行 npx cap add android');
  process.exit(1);
}

let xml = fs.readFileSync(manifest, 'utf8');
const needed = ['android.permission.RECORD_AUDIO', 'android.permission.INTERNET'];
let changed = false;

for (const permission of needed) {
  if (xml.includes(permission)) continue;
  const tag = `    <uses-permission android:name="${permission}" />\n`;
  const marker = '<application';
  const index = xml.indexOf(marker);
  if (index < 0) {
    console.error('[permissions] 清单中找不到 <application> 节点');
    process.exit(1);
  }
  xml = xml.slice(0, index) + tag + xml.slice(index);
  changed = true;
}

if (changed) {
  fs.writeFileSync(manifest, xml);
  console.log('[permissions] 已添加录音与网络权限');
} else {
  console.log('[permissions] 权限已存在，无需修改');
}
