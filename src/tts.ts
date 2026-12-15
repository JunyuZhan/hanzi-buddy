import { TextToSpeech } from '@capacitor-community/text-to-speech';

/** 朗读单个汉字。原生端用系统 TTS，浏览器里退回 Web Speech API。 */
export async function speakChar(char: string): Promise<void> {
  try {
    await TextToSpeech.speak({
      text: char,
      lang: 'zh-CN',
      rate: 0.8,
      pitch: 1,
      volume: 1,
    });
    return;
  } catch {
    // Web 环境或插件不可用时，退回浏览器朗读
  }
  if (typeof speechSynthesis !== 'undefined') {
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(char);
    utterance.lang = 'zh-CN';
    utterance.rate = 0.8;
    speechSynthesis.speak(utterance);
  }
}
