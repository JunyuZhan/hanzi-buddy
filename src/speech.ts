import { endpoint, type AppConfig } from './config';

export interface Recording {
  blob: Blob;
  ext: string;
}

function pickMime(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

/** 录音器：点击开始、再点结束 */
export class VoiceRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];

  get isRecording(): boolean {
    return this.recorder?.state === 'recording';
  }

  async start(): Promise<void> {
    if (typeof navigator.mediaDevices?.getUserMedia !== 'function') {
      throw new Error('当前设备不支持录音，请使用安卓平板上的 APP');
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = pickMime();
    this.recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    this.chunks = [];
    this.recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.chunks.push(event.data);
    };
    this.recorder.start();
  }

  stop(): Promise<Recording> {
    return new Promise((resolve, reject) => {
      const recorder = this.recorder;
      if (!recorder) {
        reject(new Error('还没有开始录音'));
        return;
      }
      recorder.onerror = () => reject(new Error('录音过程出错'));
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((track) => track.stop());
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(this.chunks, { type: mime });
        const ext = mime.includes('mp4') ? 'm4a' : 'webm';
        resolve({ blob, ext });
      };
      recorder.stop();
    });
  }
}

/** 把录音发给 SenseVoice 转写成文字 */
export async function transcribe(config: AppConfig, recording: Recording): Promise<string> {
  const form = new FormData();
  form.append('file', recording.blob, `voice.${recording.ext}`);
  form.append('model', config.asrModel);

  const response = await fetch(endpoint(config, 'audio/transcriptions'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.apiKey}` },
    body: form,
  });

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 200);
    throw new Error(`语音识别失败（HTTP ${response.status}）：${detail}`);
  }
  const data = (await response.json()) as { text?: string };
  const text = typeof data.text === 'string' ? data.text.trim() : '';
  if (!text) throw new Error('没有听清，请再说一遍');
  return text;
}
