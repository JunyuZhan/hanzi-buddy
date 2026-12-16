import { describe, expect, it } from 'vitest';
import {
  correctHomophone,
  extractCharFallback,
  extractWordFallback,
  isHanChar,
  normalizeChar,
  parseAnswer,
  parseRelation,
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

  it('语音识别同音字错误时，用语境词还原正确的字', () => {
    // 孩子说「张冠李戴的戴」，ASR 把「戴」识别成同音的「代」
    expect(extractCharFallback('张冠李戴的代怎么写')).toBe('戴');
    // 目标字本就在语境词里时不应被误改
    expect(extractCharFallback('马虎的虎怎么写')).toBe('虎');
    expect(extractCharFallback('社会的会怎么写')).toBe('会');
  });
});

describe('correctHomophone', () => {
  it('语境词里恰好一个同音字时纠正', () => {
    expect(correctHomophone('张冠李戴的代怎么写', '代')).toBe('戴');
  });

  it('目标字本就在语境词里时保持不变', () => {
    expect(correctHomophone('马虎的虎怎么写', '虎')).toBe('虎');
  });

  it('没有语境词或多个同音候选时不误改', () => {
    expect(correctHomophone('怎么写', '代')).toBe('代');
    // 「依依不舍」里两个「依」都跟「意」同音，候选不唯一，保持原样避免误改
    expect(correctHomophone('依依不舍的意怎么写', '意')).toBe('意');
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

describe('parseRelation', () => {
  it('解析近义词/反义词的标准 JSON', () => {
    expect(parseRelation('{"word":"高兴","related":["开心","快乐","愉快"]}')).toEqual({
      word: '高兴',
      related: ['开心', '快乐', '愉快'],
    });
  });

  it('容忍 Markdown 代码块兼容字段名', () => {
    const content = '```json\n{"word":"大","synonyms":["巨大","庞大"]}\n```';
    expect(parseRelation(content)).toEqual({ word: '大', related: ['巨大', '庞大'] });
  });

  it('只取前三个，过滤非字符串', () => {
    const content = '{"word":"寒冷","related":["冰冷",5,"严寒","凉爽","冰冷"]}';
    expect(parseRelation(content)).toEqual({ word: '寒冷', related: ['冰冷', '严寒', '凉爽'] });
  });

  it('缺词或非 JSON 时抛出错误', () => {
    expect(() => parseRelation('不是 JSON')).toThrow();
    expect(() => parseRelation('{"related":["开心"]}')).toThrow();
  });
});

describe('extractWordFallback', () => {
  it('从「X的近义词/反义词」口语中提取词 X', () => {
    expect(extractWordFallback('高兴的近义词是啥')).toBe('高兴');
    expect(extractWordFallback('大的反义词是什么')).toBe('大');
    expect(extractWordFallback('美丽的近义词')).toBe('美丽');
  });

  it('去掉疑问词和助词，只留实词', () => {
    expect(extractWordFallback('请问高兴的近义词是什么')).toBe('高兴');
    expect(extractWordFallback('“漂亮”这个词的近义词')).toBe('漂亮');
  });

  it('没有明显词时返回空串', () => {
    expect(extractWordFallback('近义词是啥')).toBe('');
    expect(extractWordFallback('')).toBe('');
  });
});
