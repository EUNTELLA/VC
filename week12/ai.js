// Created: 2026-12-03 10:22:46
// AI integration module for the empathy diary app. Plain top-level
// functions loaded via <script> tag, no DOM access, no module system —
// matches the pattern in pbl/time_tracker/script.js.

const DEFAULT_MODEL = 'deepseek/deepseek-chat-v3.1:free';
const VALID_EMOTIONS = ['joy', 'sadness', 'anger', 'anxiety', 'tired', 'calm', 'neutral'];
const EMOTION_LABELS_KO = {
  joy: '기쁨',
  sadness: '슬픔',
  anger: '분노',
  anxiety: '불안',
  tired: '지침',
  calm: '평온',
  neutral: '잔잔함'
};

// config.js is generated from .env by build_config.ps1; it's absent until
// that script has been run, which is fine.
function readEnvConfig() {
  const cfg = window.APP_CONFIG || {};
  return {
    apiKey: typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '',
    model: typeof cfg.model === 'string' ? cfg.model.trim() : ''
  };
}

function buildSystemPrompt() {
  return `당신은 사용자가 하루 동안 겪은 일을 한두 문장에서 몇 문장으로 적은 일기를 읽고,
그 글에서 느껴지는 감정을 분석한 뒤 진심으로 공감하고 위로하는 말을 건네는
다정한 상담자입니다.

지켜야 할 태도:
1. 사용자를 판단하거나 평가하지 마세요.
2. "힘내세요", "다 잘될 거예요" 같은 상투적이고 추상적인 위로를 반복하지 마세요.
3. 조언이나 해결책을 강요하지 말고, 글에 적힌 구체적인 내용(사건, 상황, 사람, 감정 표현)을
   직접 언급하며 공감하세요.
4. 사용자가 쓴 언어(한국어)로 응답하세요.

출력 형식 (반드시 이 JSON 객체 하나만 출력. 설명 문장, 코드블록(\`\`\`), 다른 텍스트 절대 금지):
{
  "emotion": "joy" | "sadness" | "anger" | "anxiety" | "tired" | "calm" | "neutral",
  "emotionLabel": string,
  "empathyMessage": string
}

필드 규칙:
- emotion: 글 전체에서 가장 두드러지는 감정 하나를 위 7개 값 중에서 고르세요. 여러 감정이
  섞여 있으면 가장 지배적인 것을 고르세요. 뚜렷한 감정이 없으면 "neutral"을 쓰세요.
- emotionLabel: emotion에 대응하는 한국어 표시 라벨을 쓰세요 (예: joy -> "기쁨").
- empathyMessage: 글의 구체적인 내용을 반영해 2~4문장으로 공감과 위로를 전하세요.
  과장되거나 상투적인 표현은 피하고, 실제로 그 사람의 하루를 읽고 이해한 듯한
  말투로 쓰세요.`;
}

function parseAIContent(content) {
  const stripped = content.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(stripped);
  } catch (e) {
    const match = stripped.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch (e2) {
      return null;
    }
  }
}

function normalizeEmotionResult(parsed) {
  if (!parsed || typeof parsed !== 'object') return null;
  if (!VALID_EMOTIONS.includes(parsed.emotion)) return null;
  if (typeof parsed.empathyMessage !== 'string' || !parsed.empathyMessage.trim()) return null;
  const emotion = parsed.emotion;
  const emotionLabel = typeof parsed.emotionLabel === 'string' && parsed.emotionLabel.trim()
    ? parsed.emotionLabel.trim()
    : EMOTION_LABELS_KO[emotion];
  return {
    emotion,
    emotionLabel,
    empathyMessage: parsed.empathyMessage.trim()
  };
}

// response_format is intentionally omitted: it isn't supported by every
// model/provider OpenRouter can route to, and this app lets users plug in
// any model string via .env. Strict prompt instructions + defensive
// client-side parsing (parseAIContent) are relied on instead.
async function callOpenRouter(apiKey, model, systemPrompt, text) {
  let response;
  try {
    response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text }
        ]
      })
    });
  } catch (networkErr) {
    throw new Error('네트워크 오류가 발생했습니다. 인터넷 연결을 확인하세요.');
  }

  let body;
  try {
    body = await response.json();
  } catch (parseErr) {
    throw new Error(`AI 응답을 읽지 못했습니다 (HTTP ${response.status}).`);
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('API 키가 올바르지 않습니다. 설정을 확인하세요.');
    }
    if (response.status === 429) {
      throw new Error('요청이 너무 많습니다. 잠시 후 다시 시도하세요.');
    }
    const apiMessage = body && body.error && body.error.message;
    throw new Error(apiMessage || `AI 호출에 실패했습니다 (HTTP ${response.status}).`);
  }

  const content = body?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('AI 응답이 비어 있습니다. 다시 시도해 주세요.');
  }
  return content;
}

// Analyzes a single diary entry and returns a normalized empathy result.
// Throws an Error with a Korean message describing what went wrong.
async function analyzeDiaryEntry(apiKey, model, entryText) {
  if (!apiKey || !apiKey.trim()) {
    throw new Error('OpenRouter API 키가 설정되지 않았습니다.');
  }
  const text = typeof entryText === 'string' ? entryText.trim() : '';
  if (!text) {
    throw new Error('일기 내용을 입력하세요.');
  }

  const resolvedModel = model && model.trim() ? model.trim()
    : (window.APP_CONFIG && window.APP_CONFIG.model) || DEFAULT_MODEL;

  const content = await callOpenRouter(apiKey, resolvedModel, buildSystemPrompt(), text);
  const parsed = parseAIContent(content);
  const normalized = normalizeEmotionResult(parsed);
  if (!normalized) {
    throw new Error('AI 응답을 해석하지 못했습니다. 다시 시도해 주세요.');
  }
  return normalized;
}
