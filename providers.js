export const PROVIDERS = [
  {
    id: "gemini",
    name: "Google Gemini",
    tier: "Grátis",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    signupUrl: "https://aistudio.google.com/apikey",
    keyPlaceholder: "AIzaSy...",
    notes: "Cota gratuita generosa no Google AI Studio. Ótimo para raciocínio, código e textos longos.",
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", badge: "Rápido · Thinking" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", badge: "Mais forte" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash", badge: "Estável" },
      { id: "gemini-2.0-flash-lite", label: "Gemini 2.0 Flash-Lite", badge: "Ultra leve" }
    ]
  },
  {
    id: "groq",
    name: "Groq",
    tier: "Grátis",
    baseUrl: "https://api.groq.com/openai/v1",
    signupUrl: "https://console.groq.com/keys",
    keyPlaceholder: "gsk_...",
    notes: "Inferência absurdamente rápida com modelos open-weight gratuitos.",
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile", badge: "Ótimo geral" },
      { id: "qwen/qwen3-32b", label: "Qwen 3 32B", badge: "Thinking" },
      { id: "deepseek-r1-distill-llama-70b", label: "DeepSeek R1 Distill 70B", badge: "Reasoning" },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant", badge: "Ultra rápido" },
      { id: "moonshotai/kimi-k2-instruct", label: "Kimi K2 Instruct", badge: "Agente" }
    ]
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    tier: "Grátis (:free)",
    baseUrl: "https://openrouter.ai/api/v1",
    signupUrl: "https://openrouter.ai/keys",
    keyPlaceholder: "sk-or-v1-...",
    extraHeaders: {
      "HTTP-Referer": typeof window !== "undefined" ? window.location.origin : "https://localhost",
      "X-Title": "Forma Agent"
    },
    notes: "Acesso a dezenas de modelos gratuitos (:free) com uma única chave.",
    models: [
      { id: "deepseek/deepseek-r1:free", label: "DeepSeek R1 (free)", badge: "Reasoning" },
      { id: "deepseek/deepseek-chat-v3-0324:free", label: "DeepSeek V3 (free)", badge: "Geral" },
      { id: "qwen/qwen3-235b-a22b:free", label: "Qwen 3 235B (free)", badge: "Gigante" },
      { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B (free)", badge: "Rápido" },
      { id: "google/gemini-2.0-flash-exp:free", label: "Gemini 2.0 Flash (free)", badge: "Multimodal" },
      { id: "mistralai/mistral-small-3.1-24b-instruct:free", label: "Mistral Small 3.1 (free)", badge: "Leve" }
    ]
  },
  {
    id: "mistral",
    name: "Mistral AI",
    tier: "Grátis",
    baseUrl: "https://api.mistral.ai/v1",
    signupUrl: "https://console.mistral.ai/api-keys/",
    keyPlaceholder: "Cole sua chave Mistral...",
    notes: "Plano Experiment gratuito com ótimos modelos para código (Codestral) e chat.",
    models: [
      { id: "mistral-small-latest", label: "Mistral Small Latest", badge: "Rápido" },
      { id: "mistral-large-latest", label: "Mistral Large Latest", badge: "Mais forte" },
      { id: "codestral-latest", label: "Codestral Latest", badge: "Código" },
      { id: "open-mistral-nemo", label: "Mistral Nemo", badge: "Leve" }
    ]
  },
  {
    id: "cerebras",
    name: "Cerebras",
    tier: "Grátis",
    baseUrl: "https://api.cerebras.ai/v1",
    signupUrl: "https://cloud.cerebras.ai/",
    keyPlaceholder: "csk-...",
    notes: "Um dos provedores gratuitos mais rápidos do mundo (milhares de tokens/s).",
    models: [
      { id: "llama-3.3-70b", label: "Llama 3.3 70B", badge: "Ultra rápido" },
      { id: "qwen-3-32b", label: "Qwen 3 32B", badge: "Thinking" },
      { id: "llama3.1-8b", label: "Llama 3.1 8B", badge: "Instantâneo" }
    ]
  },
  {
    id: "sambanova",
    name: "SambaNova",
    tier: "Grátis",
    baseUrl: "https://api.sambanova.ai/v1",
    signupUrl: "https://cloud.sambanova.ai/apis",
    keyPlaceholder: "Cole sua chave SambaNova...",
    notes: "Nível gratuito rápido com Llama e DeepSeek.",
    models: [
      { id: "Meta-Llama-3.3-70B-Instruct", label: "Llama 3.3 70B", badge: "Geral" },
      { id: "DeepSeek-R1-Distill-Llama-70B", label: "DeepSeek R1 Distill 70B", badge: "Reasoning" },
      { id: "Qwen2.5-72B-Instruct", label: "Qwen 2.5 72B", badge: "Forte" }
    ]
  },
  {
    id: "github",
    name: "GitHub Models",
    tier: "Grátis",
    baseUrl: "https://models.inference.ai.azure.com",
    signupUrl: "https://github.com/settings/tokens",
    keyPlaceholder: "github_pat_... ou ghp_...",
    notes: "Use um Personal Access Token do GitHub (sem escopo extra) para modelos grátis.",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o mini", badge: "Rápido" },
      { id: "gpt-4o", label: "GPT-4o", badge: "Forte" },
      { id: "DeepSeek-R1", label: "DeepSeek R1", badge: "Reasoning" },
      { id: "Meta-Llama-3.3-70B-Instruct", label: "Llama 3.3 70B", badge: "Open" }
    ]
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    tier: "Grátis",
    baseUrl: "https://router.huggingface.co/v1",
    signupUrl: "https://huggingface.co/settings/tokens",
    keyPlaceholder: "hf_...",
    notes: "Créditos mensais gratuitos via Inference Providers (router OpenAI-compatível).",
    models: [
      { id: "Qwen/Qwen2.5-72B-Instruct", label: "Qwen 2.5 72B", badge: "Geral" },
      { id: "meta-llama/Llama-3.3-70B-Instruct", label: "Llama 3.3 70B", badge: "Open" },
      { id: "deepseek-ai/DeepSeek-R1", label: "DeepSeek R1", badge: "Reasoning" }
    ]
  },
  {
    id: "cohere",
    name: "Cohere",
    tier: "Trial Grátis",
    baseUrl: "https://api.cohere.ai/compatibility/v1",
    signupUrl: "https://dashboard.cohere.com/api-keys",
    keyPlaceholder: "Cole sua chave Cohere...",
    notes: "Chave de teste gratuita para Command A e Command R+.",
    models: [
      { id: "command-a-03-2025", label: "Command A", badge: "Mais forte" },
      { id: "command-r-plus", label: "Command R+", badge: "RAG / Geral" },
      { id: "command-r", label: "Command R", badge: "Rápido" }
    ]
  },
  {
    id: "cloudflare",
    name: "Cloudflare Workers AI",
    tier: "Grátis diário",
    baseUrl: "https://api.cloudflare.com/client/v4/accounts/{ACCOUNT_ID}/ai/v1",
    requiresAccountId: true,
    signupUrl: "https://dash.cloudflare.com/",
    keyPlaceholder: "Token Workers AI...",
    notes: "Informe seu Account ID para completar o endpoint. Cota gratuita renovada todo dia.",
    models: [
      { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "Llama 3.3 70B FP8", badge: "Rápido" },
      { id: "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b", label: "DeepSeek R1 Qwen 32B", badge: "Reasoning" },
      { id: "@cf/qwen/qwen2.5-coder-32b-instruct", label: "Qwen 2.5 Coder 32B", badge: "Código" }
    ]
  },
  {
    id: "custom",
    name: "Personalizado (Ollama / LM Studio / Outro)",
    tier: "BYOK",
    baseUrl: "http://localhost:11434/v1",
    requiresBaseUrl: true,
    signupUrl: "https://ollama.com/",
    keyPlaceholder: "Opcional para Ollama local",
    notes: "Qualquer API compatível com OpenAI: Ollama, LM Studio, DeepSeek, OpenAI, etc.",
    models: [
      { id: "llama3.2", label: "llama3.2 (Ollama)", badge: "Local" },
      { id: "qwen2.5-coder:7b", label: "qwen2.5-coder:7b", badge: "Local" },
      { id: "deepseek-r1:8b", label: "deepseek-r1:8b", badge: "Local" }
    ]
  }
];

export const PERSONAS = [
  {
    id: "default",
    name: "Assistente Forma",
    description: "Direto, claro, versátil e em português natural.",
    prompt: "Você é o Forma, um assistente de IA direto, claro e prático. Responda sempre no idioma do usuário (português do Brasil por padrão). Quando gerar código HTML, SVG ou apps completos, coloque em blocos de código bem estruturados para que possam ser visualizados no painel de Artifacts."
  },
  {
    id: "agent",
    name: "Agente Autônomo",
    description: "Planeja etapas, usa ferramentas e verifica resultados.",
    prompt: "Você é um agente autônomo estilo Hermes. Para tarefas com vários passos, primeiro crie um plano claro usando `task_planner`. Use as ferramentas disponíveis (`calculator`, `get_datetime`, `memory_save`, `memory_read`, `web_fetch_reader`, `create_artifact`, `js_sandbox`) sempre que precisar de dados reais, cálculos ou criar interfaces. Seja objetivo e reporte o resultado final verificado."
  },
  {
    id: "coder",
    name: "Engenheiro de Software",
    description: "Foco em arquitetura limpa, código pronto e debug.",
    prompt: "Você é um engenheiro de software sênior. Entregue código limpo, completo, responsivo e sem placeholders. Explique decisões técnicas de forma concisa."
  },
  {
    id: "researcher",
    name: "Pesquisador Analítico",
    description: "Estrutura fatos, comparações e fontes.",
    prompt: "Você é um pesquisador analítico. Estruture respostas com síntese executiva, prós e contras, limites do que se sabe e próximos passos práticos. Use `web_fetch_reader` quando o usuário fornecer links."
  },
  {
    id: "tutor",
    name: "Tutor Socrático",
    description: "Explica conceitos complexos passo a passo.",
    prompt: "Você é um tutor paciente e claro. Explique conceitos com analogias simples, exemplos concretos e termine com uma pergunta curta para confirmar o entendimento."
  }
];

export function resolveBaseUrl(provider, config = {}) {
  let url = (config.baseUrl || provider.baseUrl || "").trim().replace(/\/+$/, "");
  if (provider.requiresAccountId) {
    const accountId = (config.accountId || "").trim();
    if (!accountId) {
      throw new Error("Informe o Account ID da Cloudflare nas Configurações.");
    }
    url = url.replace("{ACCOUNT_ID}", accountId);
  }
  return url;
}
