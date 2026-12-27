export const AGENT_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_datetime",
      description: "Retorna a data e hora atual do dispositivo do usuário e o fuso horário.",
      parameters: {
        type: "object",
        properties: {},
        required: []
      }
    }
  },
  {
    type: "function",
    function: {
      name: "calculator",
      description: "Calcula uma expressão matemática com precisão (ex.: (1250 * 1.15) / 12, Math.sqrt(144), Math.pow(2, 10)).",
      parameters: {
        type: "object",
        properties: {
          expression: {
            type: "string",
            description: "Expressão matemática JavaScript segura para avaliar."
          }
        },
        required: ["expression"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "task_planner",
      description: "Cria ou atualiza uma lista visual de etapas do agente para tarefas complexas.",
      parameters: {
        type: "object",
        properties: {
          goal: {
            type: "string",
            description: "Objetivo principal."
          },
          steps: {
            type: "array",
            items: { type: "string" },
            description: "Lista ordenada de etapas curtas."
          }
        },
        required: ["goal", "steps"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "memory_save",
      description: "Salva uma preferência, fato ou nota persistente na memória local do usuário.",
      parameters: {
        type: "object",
        properties: {
          key: { type: "string", description: "Chave curta para identificar a memória." },
          value: { type: "string", description: "Conteúdo a lembrar em conversas futuras." }
        },
        required: ["key", "value"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "memory_read",
      description: "Lê todas as memórias salvas localmente pelo usuário.",
      parameters: {
        type: "object",
        properties: {},
        required: []
      }
    }
  },
  {
    type: "function",
    function: {
      name: "create_artifact",
      description: "Cria um Artifact visual (HTML interativo, SVG, Markdown ou código) e exibe no painel lateral.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Título curto do artifact." },
          language: { type: "string", description: "Tipo/linguagem: html, svg, markdown, javascript, python, css, json." },
          content: { type: "string", description: "Conteúdo completo do artifact." }
        },
        required: ["title", "language", "content"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "web_fetch_reader",
      description: "Lê o texto principal de uma URL pública usando leitor compatível com CORS (r.jina.ai).",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "URL completa começando com http:// ou https://" }
        },
        required: ["url"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "js_sandbox",
      description: "Executa um trecho de JavaScript no navegador em escopo isolado (requer aprovação do usuário no modo manual).",
      parameters: {
        type: "object",
        properties: {
          code: { type: "string", description: "Código JavaScript que retorna um valor (use return ...)." }
        },
        required: ["code"]
      }
    }
  }
];

export const SENSITIVE_TOOLS = new Set(["web_fetch_reader", "js_sandbox"]);

export async function executeAgentTool(name, args, context) {
  switch (name) {
    case "get_datetime": {
      const now = new Date();
      return {
        ok: true,
        iso: now.toISOString(),
        local: now.toLocaleString("pt-BR", {
          dateStyle: "full",
          timeStyle: "medium"
        }),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      };
    }

    case "calculator": {
      const expr = String(args?.expression || "").trim();
      if (!expr || !/^[0-9+\-*/().,%\s^MathsqrtpowabsfloorceilroundlogexpminmaxPI E]+$/.test(expr)) {
        return { ok: false, error: "Expressão contém caracteres não permitidos." };
      }
      try {
        const sanitized = expr.replace(/\^/g, "**");
        const fn = new Function("Math", `"use strict"; return (${sanitized});`);
        const value = fn(Math);
        if (typeof value !== "number" || !Number.isFinite(value)) {
          return { ok: false, error: "Resultado inválido ou não numérico." };
        }
        return { ok: true, expression: expr, result: value };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }

    case "task_planner": {
      const goal = String(args?.goal || "Plano de ação");
      const steps = Array.isArray(args?.steps) ? args.steps.map(String) : [];
      return { ok: true, goal, steps, count: steps.length };
    }

    case "memory_save": {
      const key = String(args?.key || "").trim();
      const value = String(args?.value || "").trim();
      if (!key || !value) {
        return { ok: false, error: "Informe key e value." };
      }
      context.saveMemory(key, value);
      return { ok: true, saved: { key, value } };
    }

    case "memory_read": {
      return { ok: true, memories: context.getMemories() };
    }

    case "create_artifact": {
      const title = String(args?.title || "Artifact").trim();
      const language = String(args?.language || "html").toLowerCase().trim();
      const content = String(args?.content || "");
      const artifact = context.addArtifact({ title, language, content });
      return { ok: true, artifactId: artifact.id, title, language };
    }

    case "web_fetch_reader": {
      const rawUrl = String(args?.url || "").trim();
      let parsed;
      try {
        parsed = new URL(rawUrl);
        if (!["http:", "https:"].includes(parsed.protocol)) {
          throw new Error("Apenas URLs http/https são permitidas.");
        }
      } catch (err) {
        return { ok: false, error: err.message };
      }
      const readerUrl = `https://r.jina.ai/${parsed.href}`;
      const res = await fetch(readerUrl, {
        headers: { Accept: "text/plain" }
      });
      if (!res.ok) {
        return { ok: false, error: `Falha ao ler URL (HTTP ${res.status})` };
      }
      const text = await res.text();
      return {
        ok: true,
        url: parsed.href,
        excerpt: text.slice(0, 6000),
        truncated: text.length > 6000
      };
    }

    case "js_sandbox": {
      const code = String(args?.code || "");
      try {
        const logs = [];
        const safeConsole = {
          log: (...items) => logs.push(items.map((x) => String(x)).join(" ")),
          warn: (...items) => logs.push("[warn] " + items.map((x) => String(x)).join(" ")),
          error: (...items) => logs.push("[error] " + items.map((x) => String(x)).join(" "))
        };
        const fn = new Function("console", "Math", `"use strict";\n${code}`);
        const result = await Promise.resolve(fn(safeConsole, Math));
        return {
          ok: true,
          result: result === undefined ? null : JSON.parse(JSON.stringify(result)),
          logs
        };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }

    default:
      return { ok: false, error: `Ferramenta desconhecida: ${name}` };
  }
}
