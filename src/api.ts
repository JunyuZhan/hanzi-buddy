import { endpoint, type AppConfig } from './config';
import {
  parseAnswer,
  parseRelation,
  type RelationAnswer,
  type RelationKind,
  type WordAnswer,
} from './extract';

const SYSTEM_PROMPT = `你是一个帮助小学四年级学生识字的助手。
用户会用口语问某个汉字怎么写，典型句式是「X的Y怎么写」，其中 X 是包含目标字的词语或成语，Y 是要问的目标字。
例如「马虎的虎怎么写」「社会的会怎么写」「张冠李戴的戴怎么写」。

【关键】语音识别常把目标字写成同音错别字。你必须根据 X 这个词语推断本意，还原正确的汉字：
- 用户说「张冠李戴的代怎么写」，成语是「张冠李戴」，正确的字是「戴」不是「代」
- 用户说「马虎的虎怎么写」，词语是「马虎」，正确的字是「虎」
判断方法：目标字通常就包含在前面的词语 X 中；若 Y 与 X 中某字同音，优先取 X 中那个字。

只返回一个 JSON 对象，不要输出任何其他文字：
{"char":"目标单字","words":["词1","词2","词3"]}
硬性要求：
- char 必须是单个规范汉字，且是正确的那个字（注意同音字）
- words 给 2 到 3 个适合小学四年级学生理解的常用词语，词语中尽量包含该字
- 只输出 JSON，不要解释、不要 Markdown 代码块`;

interface ChatChoice {
  message?: { content?: string | unknown[] };
}

const RELATION_SYSTEM_PROMPT: Record<RelationKind, string> = {
  synonym: `你是一个帮助小学四年级学生学词语的助手。
用户想知道某个词的近义词（意思相近的词），典型句式是「高兴的近义词是啥」「美丽的近义词是什么」。
请找出被询问的那个词，并给出 2 到 3 个意思相近、适合小学四年级学生的常用词。

只返回一个 JSON 对象，不要输出任何其他文字：
{"word":"被问的词","related":["近义词1","近义词2","近义词3"]}
硬性要求：
- word 是用户问的那个词本身（可读作词语或单字），不是它的近义词
- related 给 2 到 3 个常见近义词，避免生僻词，意思要确实相近
- 只输出 JSON，不要解释、不要 Markdown 代码块`,
  antonym: `你是一个帮助小学四年级学生学词语的助手。
用户想知道某个词的反义词（意思相反的词），典型句式是「大的反义词是什么」「寒冷的反义词是啥」。
请找出被询问的那个词，并给出 2 到 3 个意思相反、适合小学四年级学生的常用词。

只返回一个 JSON 对象，不要输出任何其他文字：
{"word":"被问的词","related":["反义词1","反义词2","反义词3"]}
硬性要求：
- word 是用户问的那个词本身（可读作词语或单字），不是它的反义词
- related 给 2 到 3 个常见反义词，避免生僻词，意思要确实相反
- 只输出 JSON，不要解释、不要 Markdown 代码块`,
};

/** 调用大模型一次，取回纯文本回复（含个别模型不支持 response_format 的兜底） */
async function chatJson(config: AppConfig, systemPrompt: string, utterance: string): Promise<string> {
  const body = {
    model: config.chatModel,
    messages: [
      { role: 'system', content: systemPrompt },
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
  return content;
}

/** 调用大模型：从口语句子中提取目标字与适合小学生的组词 */
export async function askChar(config: AppConfig, utterance: string): Promise<WordAnswer> {
  return parseAnswer(await chatJson(config, SYSTEM_PROMPT, utterance));
}

/** 调用大模型：从口语句子中提取被问的词及其近义词/反义词 */
export async function askRelation(
  config: AppConfig,
  utterance: string,
  kind: RelationKind,
): Promise<RelationAnswer> {
  return parseRelation(await chatJson(config, RELATION_SYSTEM_PROMPT[kind], utterance));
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
