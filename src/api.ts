import { endpoint, type AppConfig } from './config';
import { parseAnswer, type WordAnswer } from './extract';

const SYSTEM_PROMPT = `你是一个帮助小学四年级学生识字的助手。
用户会用口语问某个汉字怎么写，例如「社会的会怎么写」「治疗的疗怎么写」。
请判断被询问的目标汉字，只返回一个 JSON 对象，不要输出任何其他文字：
{"char":"目标单字","words":["词1","词2","词3"]}
硬性要求：
- char 必须是单个规范汉字
- words 给 2 到 3 个适合小学四年级学生理解的常用词语，词语中尽量包含该字
- 只输出 JSON，不要解释、不要 Markdown 代码块`;

interface ChatChoice {
  message?: { content?: string | unknown[] };
}

/** 调用大模型：从口语句子中提取目标字与适合小学生的组词 */
export async function askChar(config: AppConfig, utterance: string): Promise<WordAnswer> {
  const body = {
    model: config.chatModel,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: utterance },
    ],
    temperature: 0.1,
    max_tokens: 256,
    response_format: { type: 'json_object' },
  };

  let response = await postChat(config, body);
  if (!response.ok && response.status === 400) {
    // 个别模型不支持 response_format，去掉后重试一次
    const { response_format: _ignored, ...fallback } = body;
    void _ignored;
    response = await postChat(config, fallback);
  }
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 200);
    throw new Error(`大模型请求失败（HTTP ${response.status}）：${detail}`);
  }

  const data = (await response.json()) as { choices?: ChatChoice[] };
  const raw = data?.choices?.[0]?.message?.content;
  const content = typeof raw === 'string'
    ? raw
    : Array.isArray(raw)
      ? raw.map((part) => (typeof part === 'string' ? part : String((part as { text?: string })?.text ?? ''))).join('')
      : '';
  if (!content) throw new Error('大模型没有返回内容');

  return parseAnswer(content);
}

function postChat(config: AppConfig, body: unknown): Promise<Response> {
  return fetch(endpoint(config, 'chat/completions'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
  });
}
