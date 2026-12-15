// 安装依赖后把离线笔顺字库合并为单个 JSON，避免逐个复制 9500+ 个小文件
// （在网络盘上极慢）。生成物不进 Git，CI 里由 postinstall 自动生成。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'node_modules', 'hanzi-writer-data');
const outFile = path.join(root, 'public-app', 'data', 'hanzi.json');

if (!fs.existsSync(src)) {
  console.warn('[hanzi-data] 未找到 hanzi-writer-data，跳过');
  process.exit(0);
}

// 若目标已存在且比源目录新，跳过重复生成
try {
  const outStat = fs.statSync(outFile);
  const srcStat = fs.statSync(src);
  if (outStat.mtimeMs > srcStat.mtimeMs && outStat.size > 1_000_000) {
    console.log('[hanzi-data] 已存在，跳过');
    process.exit(0);
  }
} catch {
  // 目标不存在，继续生成
}

const merged = {};
let count = 0;
for (const file of fs.readdirSync(src)) {
  if (!file.endsWith('.json')) continue;
  const char = file.slice(0, -5); // 去掉 .json，文件名即汉字
  try {
    merged[char] = JSON.parse(fs.readFileSync(path.join(src, file), 'utf8'));
    count += 1;
  } catch {
    // 跳过损坏或非法命名的数据
  }
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(merged));
console.log(`[hanzi-data] 已合并 ${count} 个字到 public-app/data/hanzi.json (${(fs.statSync(outFile).size / 1024 / 1024).toFixed(1)} MB)`);
