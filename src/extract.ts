/**
 * 纯函数：目标字与模型返回的解析、校验。
 * 这里只依赖 pinyin-pro（纯 JS），不依赖浏览器/网络 API，便于单元测试。
 */
import { pinyin } from 'pinyin-pro';

export interface WordAnswer {
  char: string;
  words: string[];
}

/** 近义词/反义词的答案：被询问的词 + 若干相关词 */
export interface RelationAnswer {
  word: string;
  related: string[];
}

/** 词语关系的种类 */
export type RelationKind = 'synonym' | 'antonym';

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

/** 取单字的无声调拼音，失败时返回空串 */
function barePinyin(ch: string): string {
  try {
    return pinyin(ch, { toneType: 'none', type: 'array' })[0] ?? '';
  } catch {
    return '';
  }
}

/**
 * 用语境词纠正语音识别造成的同音字错误。
 * 孩子的问法是「X的Y怎么写」，X 是语境词（如成语『张冠李戴』），
 * 正确目标字往往就包含在 X 里。若 ASR 把 Y 写成同音错字（戴→代），
 * 就在 X 中找与 Y 同音的字替换回来。
 * 仅在 Y 不在 X 中、且 X 里恰有唯一同音候选时才纠正，避免误伤。
 */
export function correctHomophone(utterance: string, candidate: string): string {
  if (!isHanChar(candidate)) return candidate;
  const text = utterance.trim();
  // 取「的」前面的语境词（连续汉字），如「张冠李戴的代怎么写」→「张冠李戴」
  const contextMatch = text.match(/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,})的/);
  if (!contextMatch) return candidate;
  const context = contextMatch[1];
  // 目标字本身已在语境词里，无需纠正（如「马虎的虎」）
  if ([...context].includes(candidate)) return candidate;
  const targetPy = barePinyin(candidate);
  if (!targetPy) return candidate;
  // 收集语境词中与候选字同音的字；恰好一个才替换，多个同音则保持原样避免歧义
  const homophones = [...context].filter(
    (ch) => isHanChar(ch) && ch !== candidate && barePinyin(ch) === targetPy,
  );
  return homophones.length === 1 ? homophones[0] : candidate;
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
      if (ch) return correctHomophone(text, ch);
    }
  }
  // 最后从整句中找最后一个非提示词汉字（口语里目标字常在末尾，如「社会的会」）
  const noise = new Set([...'怎么写字笔顺的是什么教告诉我这那个']);
  const chars = [...text].filter((ch) => isHanChar(ch) && !noise.has(ch));
  const last = chars.length ? chars[chars.length - 1] : '';
  return last ? correctHomophone(text, last) : '';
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

/** 从模型返回的 JSON 文本中截出对象部分并解析 */
function parseJsonObject(content: string): Record<string, unknown> {
  const cleaned = content
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error('模型未返回 JSON 结果');
  }
  let obj: unknown;
  try {
    obj = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error('模型返回的 JSON 无法解析');
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('模型返回结果格式异常');
  }
  return obj as Record<string, unknown>;
}

/** 清洗并解析模型返回的近义词/反义词 JSON */
export function parseRelation(content: string): RelationAnswer {
  const record = parseJsonObject(content);
  const rawWord = record.word ?? record.term ?? record.ci;
  const word = typeof rawWord === 'string' ? rawWord.trim() : '';
  if (!word || ![...word].some(isHanChar)) {
    throw new Error('未能从模型结果中识别出词语');
  }

  const rawRelated = record.related ?? record.synonyms ?? record.antonyms ?? record.words;
  const related: string[] = [];
  if (Array.isArray(rawRelated)) {
    for (const item of rawRelated) {
      if (typeof item === 'string' && item.trim()) {
        related.push(item.trim());
      }
    }
  }
  return { word, related: related.slice(0, 3) };
}

/**
 * 大模型不可用时的本地兜底：从「X的近义词是啥」「X的反义词是什么」里提取词 X。
 * 只做词语提取，相关词需要联网由大模型给出；提取不到时返回空串。
 */
export function extractWordFallback(utterance: string): string {
  const text = utterance.trim();
  if (!text) return '';

  // 优先取「X（这个/那个）词的近义词/反义词」里「的」前面的部分
  let word = '';
  const withDe = text.match(/(.+?)的\s*(?:近义词|反义词)/);
  if (withDe) {
    word = withDe[1];
  } else {
    // 退而求其次：紧挨关键词前面的汉字
    const adjacent = text.match(/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{1,6})\s*(?:近义词|反义词)/);
    word = adjacent ? adjacent[1] : '';
  }

  return word
    .replace(/[\u201c\u201d\u2018\u2019「」『』《》"']/g, '')
    .replace(/^(?:请问|告诉(?:我)?|帮我|那个|这个)/g, '')
    .replace(/(?:这个词|那个词|这个|那个)$/g, '');
}
