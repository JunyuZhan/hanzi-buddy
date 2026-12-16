import './style.css';
import { askChar, askRelation } from './api';
import {
  DEFAULT_CONFIG,
  isConfigured,
  loadConfig,
  saveConfig,
  type AppConfig,
} from './config';
import {
  extractCharFallback,
  extractWordFallback,
  type RelationAnswer,
  type RelationKind,
  type WordAnswer,
} from './extract';
import { getPinyin, getWordPinyin, renderHanzi, type WriterHandle } from './hanzi';
import { VoiceRecorder, transcribe } from './speech';
import { speakAnswer, speakRelation } from './tts';

type Mode = 'char' | RelationKind;

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`页面缺少元素 #${id}`);
  return node as T;
}

const titleEl = el<HTMLHeadingElement>('title');
const backBtn = el<HTMLButtonElement>('back-btn');
const homeEl = el<HTMLElement>('home');
const workEl = el<HTMLElement>('work');

const hintEl = el<HTMLParagraphElement>('hint');
const speakStatusEl = el<HTMLParagraphElement>('speak-status');
const speakBtn = el<HTMLButtonElement>('speak-btn');
const speakLabel = el<HTMLSpanElement>('speak-label');
const speakSpinner = el<HTMLSpanElement>('speak-spinner');

// 识字结果区
const resultCharEl = el<HTMLElement>('result-char');
const gridEl = el<HTMLElement>('grid');
const pinyinEl = el<HTMLElement>('pinyin');
const wordsEl = el<HTMLElement>('words');
const hanziEl = el<HTMLElement>('hanzi-target');
const replayBtn = el<HTMLButtonElement>('replay-btn');
const readBtn = el<HTMLButtonElement>('read-btn');

// 词语关系结果区
const resultRelationEl = el<HTMLElement>('result-relation');
const relPinyinEl = el<HTMLElement>('rel-pinyin');
const relWordEl = el<HTMLElement>('rel-word');
const relLabelEl = el<HTMLElement>('rel-label');
const relListEl = el<HTMLElement>('rel-list');
const relReadBtn = el<HTMLButtonElement>('rel-read-btn');

const settingsBtn = el<HTMLButtonElement>('settings-btn');
const settingsEl = el<HTMLElement>('settings');
const cfgKey = el<HTMLInputElement>('cfg-key');
const cfgUrl = el<HTMLInputElement>('cfg-url');
const cfgChat = el<HTMLInputElement>('cfg-chat');
const cfgAsr = el<HTMLInputElement>('cfg-asr');
const cfgCancel = el<HTMLButtonElement>('cfg-cancel');
const cfgSave = el<HTMLButtonElement>('cfg-save');

let config: AppConfig = loadConfig();
const recorder = new VoiceRecorder();
let writer: WriterHandle | null = null;
let currentMode: Mode | null = null;
let currentChar = '';
let currentWords: string[] = [];
let currentRelation: RelationAnswer | null = null;
let busy = false;

const MODE_META: Record<Mode, { title: string; hint: string; idle: string; recognizing: string }> = {
  char: {
    title: '识字 · 这个字怎么写',
    hint: '点一下按钮，说出你要写的字<br />比如「社会的会怎么写」',
    idle: '点我说字',
    recognizing: '正在认字…',
  },
  synonym: {
    title: '近义词',
    hint: '点一下按钮，说出你想问的词<br />比如「高兴的近义词是啥」',
    idle: '点我说词',
    recognizing: '正在查词…',
  },
  antonym: {
    title: '反义词',
    hint: '点一下按钮，说出你想问的词<br />比如「大的反义词是什么」',
    idle: '点我说词',
    recognizing: '正在查词…',
  },
};

function setHint(html: string): void {
  hintEl.innerHTML = html;
}

/** 统一管理主按钮的三种状态：待命 / 录音中 / 识别中 */
function setButtonState(state: 'idle' | 'recording' | 'recognizing'): void {
  const meta = currentMode ? MODE_META[currentMode] : MODE_META.char;
  speakBtn.classList.toggle('recording', state === 'recording');
  speakBtn.classList.toggle('recognizing', state === 'recognizing');
  speakSpinner.hidden = state !== 'recognizing';
  speakLabel.textContent =
    state === 'recording' ? '说完点我' : state === 'recognizing' ? meta.recognizing : meta.idle;
}

function openSettings(): void {
  cfgKey.value = config.apiKey;
  cfgUrl.value = config.baseUrl;
  cfgChat.value = config.chatModel;
  cfgAsr.value = config.asrModel;
  settingsEl.hidden = false;
}

function closeSettings(): void {
  settingsEl.hidden = true;
}

settingsBtn.addEventListener('click', openSettings);
cfgCancel.addEventListener('click', closeSettings);
cfgSave.addEventListener('click', () => {
  config = {
    apiKey: cfgKey.value.trim(),
    baseUrl: cfgUrl.value.trim() || DEFAULT_CONFIG.baseUrl,
    chatModel: cfgChat.value.trim() || DEFAULT_CONFIG.chatModel,
    asrModel: cfgAsr.value.trim() || DEFAULT_CONFIG.asrModel,
  };
  saveConfig(config);
  closeSettings();
  setHint(isConfigured(config) ? '设置好了，点按钮说话吧' : '还没填密钥，点右上角「设置」');
});

/** 进入某个功能页 */
function enterMode(mode: Mode): void {
  currentMode = mode;
  currentChar = '';
  currentWords = [];
  currentRelation = null;
  writer = null;
  homeEl.hidden = true;
  workEl.hidden = false;
  backBtn.hidden = false;
  titleEl.textContent = MODE_META[mode].title;
  resultCharEl.hidden = true;
  resultRelationEl.hidden = true;
  speakStatusEl.hidden = true;
  setButtonState('idle');
  setHint(MODE_META[mode].hint);
  if (!isConfigured(config)) setHint('第一次使用，请先点右上角「设置」填密钥');
}

/** 返回首页 */
function goHome(): void {
  currentMode = null;
  currentChar = '';
  currentWords = [];
  currentRelation = null;
  writer = null;
  workEl.hidden = true;
  homeEl.hidden = false;
  backBtn.hidden = true;
  titleEl.textContent = '皓盛识字';
}

for (const card of document.querySelectorAll<HTMLButtonElement>('.func-card')) {
  card.addEventListener('click', () => {
    const mode = card.dataset.mode as Mode | undefined;
    if (mode) enterMode(mode);
  });
}
backBtn.addEventListener('click', goHome);

function gridSize(): number {
  return Math.max(200, Math.floor(gridEl.clientWidth));
}

/** 朗读并把结果显示到状态行：成功则不显示，失败则显示诊断便于排查 */
async function announceOutcome(run: () => Promise<{ ok: boolean; detail: string }>): Promise<void> {
  const result = await run();
  if (result.ok) {
    speakStatusEl.hidden = true;
  } else {
    speakStatusEl.textContent = `朗读诊断：${result.detail}`;
    speakStatusEl.hidden = false;
  }
}

function showAnswer(answer: WordAnswer): void {
  currentChar = answer.char;
  currentWords = answer.words;
  pinyinEl.textContent = getPinyin(answer.char);

  wordsEl.replaceChildren();
  for (const word of answer.words) {
    const chip = document.createElement('span');
    chip.className = 'word';
    chip.textContent = word;
    wordsEl.appendChild(chip);
  }

  resultCharEl.hidden = false;
  writer = renderHanzi(hanziEl, answer.char, gridSize());
  void announceOutcome(() => speakAnswer(answer.char, answer.words));
}

function showRelation(answer: RelationAnswer): void {
  currentRelation = answer;
  relPinyinEl.textContent = getWordPinyin(answer.word);
  relWordEl.textContent = answer.word;
  relLabelEl.textContent = currentMode === 'synonym' ? '近义词' : '反义词';

  relListEl.replaceChildren();
  for (const word of answer.related) {
    const chip = document.createElement('span');
    chip.className = 'rel-item';
    chip.textContent = word;
    relListEl.appendChild(chip);
  }

  resultRelationEl.hidden = false;
  const kind = currentMode === 'antonym' ? 'antonym' : 'synonym';
  void announceOutcome(() => speakRelation(answer.word, answer.related, kind));
}

async function handleSpeak(): Promise<void> {
  if (busy || !currentMode) return;
  if (!isConfigured(config)) {
    openSettings();
    setHint('先填密钥，然后再点按钮');
    return;
  }

  if (!recorder.isRecording) {
    try {
      await recorder.start();
      setButtonState('recording');
      setHint('正在听，说完点一下按钮');
    } catch (error) {
      setHint(error instanceof Error ? `录音失败：${error.message}` : '录音失败，请重试');
    }
    return;
  }

  busy = true;
  speakBtn.disabled = true;
  setButtonState('recognizing');
  setHint('正在处理，稍等一下');
  try {
    const recording = await recorder.stop();
    const utterance = await transcribe(config, recording);
    setHint(`听到的是：${utterance}`);

    if (currentMode === 'char') {
      let answer: WordAnswer;
      try {
        answer = await askChar(config, utterance);
      } catch (error) {
        const char = extractCharFallback(utterance);
        if (!char) throw error;
        answer = { char, words: [] };
        setHint('联网认字没成功，先按听到的字显示');
      }
      showAnswer(answer);
    } else {
      const kind: RelationKind = currentMode;
      let answer: RelationAnswer;
      try {
        answer = await askRelation(config, utterance, kind);
      } catch (error) {
        const word = extractWordFallback(utterance);
        if (!word) throw error;
        answer = { word, related: [] };
        setHint('联网查词没成功，先按听到的词显示');
      }
      showRelation(answer);
    }
  } catch (error) {
    setHint(error instanceof Error ? error.message : '出错了，请再说一次');
  } finally {
    setButtonState('idle');
    speakBtn.disabled = false;
    busy = false;
  }
}

speakBtn.addEventListener('click', () => {
  void handleSpeak();
});
replayBtn.addEventListener('click', () => {
  writer?.replay();
});
readBtn.addEventListener('click', () => {
  if (currentChar) void announceOutcome(() => speakAnswer(currentChar, currentWords));
});
relReadBtn.addEventListener('click', () => {
  if (currentRelation) {
    const kind = currentMode === 'antonym' ? 'antonym' : 'synonym';
    void announceOutcome(() => speakRelation(currentRelation!.word, currentRelation!.related, kind));
  }
});

let resizeTimer = 0;
window.addEventListener('resize', () => {
  if (currentMode !== 'char' || !currentChar || resultCharEl.hidden) return;
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    writer = renderHanzi(hanziEl, currentChar, gridSize());
  }, 200);
});

setHint('第一次使用，请先点右上角「设置」填密钥');
