import { describe, expect, it } from 'vitest';
import {
  extractCharFallback,
  isHanChar,
  normalizeChar,
  parseAnswer,
} from '../src/extract';

describe('isHanChar', () => {
  it('只接受单个汉字', () => {
    expect(isHanChar('会')).toBe(true);
    expect(isHanChar('龘')).toBe(true);
    expect(isHanChar('a')).toBe(false);
    expect(isHanChar('，')).toBe(false);
    expect(isHanChar('会会')).toBe(false);
  });
});

describe('normalizeChar', () => {
  it('把模型各种说法规整为单字', () => {
    expect(normalizeChar('会')).toBe('会');
    expect(normalizeChar(' 会 ')).toBe('会');
    expect(normalizeChar('目标字是：会')).toBe('会');
    expect(normalizeChar('huì（会）')).toBe('会');
    expect(normalizeChar('')).toBe('');
    expect(normalizeChar(123)).toBe('');
  });
});

describe('extractCharFallback', () => {
  it('从口语问句中提取目标字', () => {
    expect(extractCharFallback('社会的会怎么写')).toBe('会');
    expect(extractCharFallback('会的笔顺')).toBe('会');
    expect(extractCharFallback('告诉我“休”字怎么写')).toBe('休');
    expect(extractCharFallback('社会的会')).toBe('会');
    expect(extractCharFallback('怎么')).toBe('');
  });
});

describe('parseAnswer', () => {
  it('解析标准 JSON', () => {
    expect(parseAnswer('{"char":"会","words":["社会","开会","会议"]}')).toEqual({
      char: '会',
      words: ['社会', '开会', '会议'],
    });
  });

  it('容忍 Markdown 代码块和前后文字', () => {
    const content = '好的：\n```json\n{"char":"休","words":["休息","午休"]}\n```\n希望有帮助';
    expect(parseAnswer(content)).toEqual({ char: '休', words: ['休息', '午休'] });
  });

  it('只取前三个词，过滤非字符串', () => {
    const content = '{"char":"会","words":["社会",12,"开会","会议","不会"]}';
    expect(parseAnswer(content)).toEqual({ char: '会', words: ['社会', '开会', '会议'] });
  });

  it('缺字或非 JSON 时抛出错误', () => {
    expect(() => parseAnswer('这不是 JSON')).toThrow();
    expect(() => parseAnswer('{"words":["社会"]}')).toThrow();
  });
});
