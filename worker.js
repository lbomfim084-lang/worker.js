// worker.js — Backend da Luana IA usando Groq
//
// Recebe:  POST { "system": "...", "messages": [{role, content}, ...] }
// Devolve: { "answer": "..." }
//
// A chave da Groq NUNCA aparece no app — fica só aqui, como variável de
// ambiente (Secret) configurada no painel do Cloudflare Workers.

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'llama-3.3-70b-versatile'; // pode trocar por outro modelo Groq

// Coloque aqui a origem do seu app (GitHub Pages, Netlify, etc.) para
// travar quem pode chamar esse Worker. Deixe '*' enquanto estiver testando.
const ALLOWED_ORIGIN = '*';

export default {
  async fetch(request, env) {
    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders() });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Método não permitido' }, 405);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: 'JSON inválido' }, 400);
    }

    const { system, messages } = body || {};

    if (!Array.isArray(messages)) {
      return jsonResponse({ error: 'Campo "messages" ausente ou inválido' }, 400);
    }

    if (!env.GROQ_API_KEY) {
      return jsonResponse(
        { error: 'GROQ_API_KEY não configurada no Worker' },
        500
      );
    }

    // Monta o formato que a API da Groq (compatível com OpenAI) espera
    const groqMessages = [
      { role: 'system', content: system || 'Você é uma assistente pessoal em português do Brasil.' },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ];

    try {
      const groqResponse = await fetch(GROQ_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: MODEL,
          messages: groqMessages,
          temperature: 0.7,
          max_tokens: 1024,
        }),
      });

      if (!groqResponse.ok) {
        const errText = await groqResponse.text();
        return jsonResponse(
          { error: `Groq respondeu ${groqResponse.status}: ${errText}` },
          502
        );
      }

      const data = await groqResponse.json();
      const answer = data?.choices?.[0]?.message?.content?.trim();

      if (!answer) {
        return jsonResponse({ error: 'Groq não retornou resposta' }, 502);
      }

      return jsonResponse({ answer });
    } catch (err) {
      return jsonResponse({ error: `Erro ao chamar Groq: ${String(err)}` }, 500);
    }
  },
};

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(),
    },
  });
}
