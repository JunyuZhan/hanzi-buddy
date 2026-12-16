import HanziWriter, { type CharacterJson } from 'hanzi-writer';
import { pinyin } from 'pinyin-pro';

/** 生成带声调的拼音，本地字库生成，不依赖网络 */
export function getPinyin(char: string): string {
  try {
    const result = pinyin(char, { type: 'array', toneType: 'symbol' });
    return result[0] ?? '';
  } catch {
    return '';
  }
}

/** 给词语注音，带声调、空格分隔，如「高兴」→「gāo xìng」 */
export function getWordPinyin(word: string): string {
  try {
    const result = pinyin(word, { type: 'array', toneType: 'symbol' });
    return result.join(' ');
  } catch {
    return '';
  }
}

export interface WriterHandle {
  replay: () => void;
}

// 合并字库（public/data/hanzi.json）只加载一次，之后查表。
let charDataPromise: Promise<Record<string, CharacterJson>> | null = null;

function loadCharData(): Promise<Record<string, CharacterJson>> {
  if (!charDataPromise) {
    charDataPromise = fetch('./data/hanzi.json')
      .then((response) => {
        if (!response.ok) throw new Error('字库加载失败');
        return response.json() as Promise<Record<string, CharacterJson>>;
      })
      .catch((error: unknown) => {
        charDataPromise = null; // 允许下次重试
        throw error;
      });
  }
  return charDataPromise;
}

/**
 * 在容器里渲染米字格上的描红笔顺动画。
 * 字库走本地合并文件，离线可用。
 */
export function renderHanzi(container: HTMLElement, char: string, size: number): WriterHandle {
  container.replaceChildren();

  const writer = HanziWriter.create(container, char, {
    width: size,
    height: size,
    padding: 2,
    showOutline: true,
    strokeColor: '#c62828',
    outlineColor: '#d8c3c3',
    drawingColor: '#c62828',
    strokeAnimationSpeed: 1,
    delayBetweenStrokes: 220,
    charDataLoader: (targetChar, onLoad, onError) => {
      loadCharData()
        .then((data) => {
          const found = data[targetChar];
          if (!found) throw new Error('字库中没有这个字');
          onLoad(found);
        })
        .catch((error: unknown) => {
          const tip = document.createElement('div');
          tip.className = 'no-data';
          tip.textContent = '这个字暂时没有笔顺数据';
          container.replaceChildren(tip);
          onError(error);
        });
    },
  });

  void writer.animateCharacter();
  return {
    replay: () => {
      void writer.animateCharacter();
    },
  };
}
