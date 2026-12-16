// 确保安卓清单里有录音所需权限（Web 端 getUserMedia 需要）。
// CI 每次 cap add/sync 后执行，重复执行是幂等的。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REQUIRED_PERMISSIONS = [
  'android.permission.RECORD_AUDIO',
  // Capacitor 8 的 WebView 为 AUDIO_CAPTURE 会同时申请这两项，
  // 缺 MODIFY_AUDIO_SETTINGS 会导致整组 getUserMedia 被拒（Permission denied）。
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.INTERNET',
];

/** 把所需权限写入清单，返回新内容与是否改动。纯函数，便于测试。 */
export function injectPermissions(xml) {
  let changed = false;
  for (const permission of REQUIRED_PERMISSIONS) {
    if (xml.includes(permission)) continue;
    const tag = `    <uses-permission android:name="${permission}" />\n`;
    const marker = '<application';
    const index = xml.indexOf(marker);
    if (index < 0) {
      throw new Error('清单中找不到 <application> 节点');
    }
    xml = xml.slice(0, index) + tag + xml.slice(index);
    changed = true;
  }
  return { xml, changed };
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const manifest = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

  if (!fs.existsSync(manifest)) {
    console.error('[permissions] 未找到 AndroidManifest.xml，请先执行 npx cap add android');
    process.exit(1);
  }

  const original = fs.readFileSync(manifest, 'utf8');
  const result = injectPermissions(original);
  if (result.changed) {
    fs.writeFileSync(manifest, result.xml);
    console.log('[permissions] 已添加录音与网络权限');
  } else {
    console.log('[permissions] 权限已存在，无需修改');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
