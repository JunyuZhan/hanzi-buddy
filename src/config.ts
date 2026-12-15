/**
 * APP 配置：API key 只保存在设备本机，绝不写入源码或仓库。
 */
export interface AppConfig {
  baseUrl: string;
  apiKey: string;
  chatModel: string;
  asrModel: string;
}

export const DEFAULT_CONFIG: AppConfig = {
  baseUrl: 'https://api.siliconflow.cn/v1',
  apiKey: '',
  chatModel: 'deepseek-ai/DeepSeek-V4.1-Flash',
  asrModel: 'FunAudioLLM/SenseVoiceSmall',
};

const STORAGE_KEY = 'hanzi-buddy-config-v1';

export function loadConfig(): AppConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AppConfig>;
    return {
      baseUrl: parsed.baseUrl?.trim() || DEFAULT_CONFIG.baseUrl,
      apiKey: parsed.apiKey ?? '',
      chatModel: parsed.chatModel?.trim() || DEFAULT_CONFIG.chatModel,
      asrModel: parsed.asrModel?.trim() || DEFAULT_CONFIG.asrModel,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(config: AppConfig): void {
  const safe: AppConfig = {
    baseUrl: config.baseUrl.trim() || DEFAULT_CONFIG.baseUrl,
    apiKey: config.apiKey.trim(),
    chatModel: config.chatModel.trim() || DEFAULT_CONFIG.chatModel,
    asrModel: config.asrModel.trim() || DEFAULT_CONFIG.asrModel,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
}

export function isConfigured(config: AppConfig): boolean {
  return config.apiKey.trim().length > 0;
}

export function endpoint(config: AppConfig, path: string): string {
  const base = config.baseUrl.trim().replace(/\/+$/, '');
  return `${base}/${path.replace(/^\/+/, '')}`;
}
