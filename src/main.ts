import './style.css';
import { askChar } from './api';
import {
  DEFAULT_CONFIG,
  isConfigured,
  loadConfig,
  saveConfig,
  type AppConfig,
} from './config';
import { extractCharFallback, type WordAnswer } from './extract';
import { getPinyin, renderHanzi, type WriterHandle } from './hanzi';
import { VoiceRecorder, transcribe } from './speech';
import { speakChar } from './tts';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`页面缺少元素 #${id}`);
  return node as T;
}

const hintEl = el<HTMLParagraphElement>('hint');
const speakBtn = el<HTMLButtonElement>('speak-btn');
const speakLabel = el<HTMLSpanElement>('speak-label');
const resultEl = el<HTMLElement>('result');
const gridEl = el<HTMLElement>('grid');
const pinyinEl = el<HTMLElement>('pinyin');
const wordsEl = el<HTMLElement>('words');
const hanziEl = el<HTMLElement>('hanzi-target');
const replayBtn = el<HTMLButtonElement>('replay-btn');
const readBtn = el<HTMLButtonElement>('read-btn');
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
let currentChar = '';
let busy = false;

function setHint(text: string): void {
  hintEl.textContent = text;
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

function gridSize(): number {
  return Math.max(200, Math.floor(gridEl.clientWidth));
}

function showAnswer(answer: WordAnswer): void {
  currentChar = answer.char;
  pinyinEl.textContent = getPinyin(answer.char);

  wordsEl.replaceChildren();
  for (const word of answer.words) {
    const chip = document.createElement('span');
    chip.className = 'word';
    chip.textContent = word;
    wordsEl.appendChild(chip);
  }

  resultEl.hidden = false;
  writer = renderHanzi(hanziEl, answer.char, gridSize());
  void speakChar(answer.char);
}

async function handleSpeak(): Promise<void> {
  if (busy) return;
  if (!isConfigured(config)) {
    openSettings();
    setHint('先填密钥，然后再点按钮');
    return;
  }

  if (!recorder.isRecording) {
    try {
      await recorder.start();
      speakBtn.classList.add('recording');
      speakLabel.textContent = '说完点我';
      setHint('正在听，说完点一下按钮');
    } catch (error) {
      setHint(error instanceof Error ? `录音失败：${error.message}` : '录音失败，请重试');
    }
    return;
  }

  busy = true;
  speakBtn.disabled = true;
  setHint('正在认字，稍等一下');
  try {
    const recording = await recorder.stop();
    const utterance = await transcribe(config, recording);
    setHint(`听到的是：${utterance}`);

    let answer: WordAnswer;
    try {
      answer = await askChar(config, utterance);
    } catch (error) {
      // 大模型不可用时本地兜底提取目标字，笔顺仍可离线显示
      const char = extractCharFallback(utterance);
      if (!char) throw error;
      answer = { char, words: [] };
      setHint('联网认字没成功，先按听到的字显示');
    }
    showAnswer(answer);
  } catch (error) {
    setHint(error instanceof Error ? error.message : '出错了，请再说一次');
  } finally {
    speakBtn.classList.remove('recording');
    speakLabel.textContent = '点我说字';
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
  if (currentChar) void speakChar(currentChar);
});

let resizeTimer = 0;
window.addEventListener('resize', () => {
  if (!currentChar || resultEl.hidden) return;
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    writer = renderHanzi(hanziEl, currentChar, gridSize());
  }, 200);
});

if (!isConfigured(config)) {
  setHint('第一次使用，请先点右上角「设置」填密钥');
}
