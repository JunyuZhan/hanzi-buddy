/**
 * 纯函数：目标字与模型返回的解析、校验。
 * 这里不依赖任何浏览器/网络 API，便于单元测试。
 */

export interface WordAnswer {
  char: string;
  words: string[];
}

const CJK = /^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]$/;

/** 判定单个字符是否为汉字 */
export function isHanChar(ch: string): boolean {
  return CJK.test(ch);
}

/**
 * 从模型输出的任意文本中规整出目标汉字。
 * 模型偶尔会返回「会」「写的字是：会」「huì（会）」等，这里做兜底提取。
 */
export function normalizeChar(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const text = raw.trim();
  if (!text) return '';
  if (isHanChar(text)) return text;
  // 括号里的字优先，如「huì（会）」
  const bracket = text.match(/[（(]([\u3400-\u4DBF\u4E00-\u9FFF])[）)]/);
  if (bracket) return bracket[1];
  // 否则取最后一个汉字：说明性文字里目标字通常在末尾，如「目标字是：会」
  const chars = [...text].filter(isHanChar);
  return chars.length ? chars[chars.length - 1] : '';
}

/** 当大模型调用失败时的本地兜底：从「社会的会怎么写」里提取「会」 */
export function extractCharFallback(utterance: string): string {
  const text = utterance.trim();
  // 优先匹配「X怎么写」「X字怎么写」「写X字」
  const patterns = [
    /(.)\s*字?\s*怎么(?:写|书|笔顺)/,
    /(.)\s*字?\s*的\s*笔顺/,
    /(?:写|教我写|告诉我)\s*(.)\s*字?/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const ch = normalizeChar(m[1]);
      if (ch) return ch;
    }
  }
  // 最后从整句中找最后一个非提示词汉字（口语里目标字常在末尾，如「社会的会」）
  const noise = new Set([...'怎么写字笔顺的是什么教告诉我这那个']);
  const chars = [...text].filter((ch) => isHanChar(ch) && !noise.has(ch));
  return chars.length ? chars[chars.length - 1] : '';
}

/** 清洗并解析模型返回的 JSON 文本 */
export function parseAnswer(content: string): WordAnswer {
  let cleaned = content
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error('模型未返回 JSON 结果');
  }
  cleaned = cleaned.slice(start, end + 1);

  let obj: unknown;
  try {
    obj = JSON.parse(cleaned);
  } catch {
    throw new Error('模型返回的 JSON 无法解析');
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('模型返回结果格式异常');
  }

  const record = obj as Record<string, unknown>;
  const char = normalizeChar(record.char ?? record.character ?? record.hanzi);
  if (!char) throw new Error('未能从模型结果中识别出汉字');

  const rawWords = record.words ?? record.examples ?? record.ci;
  const words: string[] = [];
  if (Array.isArray(rawWords)) {
    for (const item of rawWords) {
      if (typeof item === 'string' && item.trim()) {
        words.push(item.trim());
      }
    }
  }
  return { char, words: words.slice(0, 3) };
}
