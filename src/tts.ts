import { TextToSpeech } from '@capacitor-community/text-to-speech';

export interface SpeakOutcome {
  ok: boolean;
  /** 给界面显示的简短诊断，成功时为「朗读成功」 */
  detail: string;
}

/** 原生引擎朗读单段文字 */
async function speakNative(text: string, rate: number): Promise<SpeakOutcome> {
  try {
    await TextToSpeech.speak({
      text,
      lang: 'zh-CN',
      rate,
      pitch: 1,
      volume: 1,
    });
    return { ok: true, detail: '朗读成功' };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, detail: `原生引擎失败：${reason}` };
  }
}

/** 浏览器语音合成兜底，主动挑选中文 voice */
function speakWeb(text: string, rate: number): Promise<SpeakOutcome> {
  if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
    return Promise.resolve({ ok: false, detail: '此环境没有语音合成' });
  }
  return new Promise((resolve) => {
    const voices = speechSynthesis.getVoices();
    const zhVoice =
      voices.find((v) => v.lang.toLowerCase() === 'zh-cn') ??
      voices.find((v) => v.lang.toLowerCase().startsWith('zh'));
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = rate;
    if (zhVoice) utterance.voice = zhVoice;
    let settled = false;
    const finish = (ok: boolean, detail: string): void => {
      if (settled) return;
      settled = true;
      resolve({ ok, detail });
    };
    utterance.onend = () => finish(true, '朗读成功');
    utterance.onerror = (e) => finish(false, `浏览器朗读失败：${e.error}`);
    // 有些 WebView 的 onend 不回调，超时视为失败并给出诊断
    window.setTimeout(() => finish(false, '浏览器朗读超时'), 6000);
    speechSynthesis.speak(utterance);
  });
}

/** 朗读一段：先试原生，失败再试浏览器 */
async function speakOnce(text: string, rate: number): Promise<SpeakOutcome> {
  const native = await speakNative(text, rate);
  if (native.ok) return native;
  const web = await speakWeb(text, rate);
  // 原生失败时把两处原因都带上，便于一次性定位
  return { ok: web.ok, detail: `${native.detail}；${web.detail}` };
}

/** 朗读完整结果：先读单字，再读组词。返回汇总诊断供界面显示。 */
export async function speakAnswer(char: string, words: string[]): Promise<SpeakOutcome> {
  const charResult = await speakOnce(char, 0.8);
  if (!words.length) return charResult;

  const wordsResult = await speakOnce(`组词：${words.join('、')}`, 0.85);
  if (charResult.ok && wordsResult.ok) return { ok: true, detail: '朗读成功' };
  if (!charResult.ok && !wordsResult.ok) {
    return { ok: false, detail: `读字失败(${charResult.detail})；读词失败(${wordsResult.detail})` };
  }
  return {
    ok: false,
    detail: charResult.ok ? `读词失败(${wordsResult.detail})` : `读字失败(${charResult.detail})`,
  };
}

/** 朗读词语关系：先读词，再读「近义词：…」或「反义词：…」 */
export async function speakRelation(
  word: string,
  related: string[],
  kind: 'synonym' | 'antonym',
): Promise<SpeakOutcome> {
  const label = kind === 'synonym' ? '近义词' : '反义词';
  const wordResult = await speakOnce(word, 0.85);
  if (!related.length) return wordResult;

  const relatedResult = await speakOnce(`${label}：${related.join('、')}`, 0.88);
  if (wordResult.ok && relatedResult.ok) return { ok: true, detail: '朗读成功' };
  if (!wordResult.ok && !relatedResult.ok) {
    return { ok: false, detail: `读词失败(${wordResult.detail})；读${label}失败(${relatedResult.detail})` };
  }
  return {
    ok: false,
    detail: wordResult.ok ? `读${label}失败(${relatedResult.detail})` : `读词失败(${wordResult.detail})`,
  };
}
