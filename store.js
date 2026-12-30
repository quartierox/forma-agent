// Curated Skills catalog + Tool metadata for the Forma Store (Loja & Skills)

export const SKILL_CATEGORIES = [
  { id: "all", label: "Todas" },
  { id: "installed", label: "Instaladas" },
  { id: "code", label: "Código" },
  { id: "research", label: "Pesquisa" },
  { id: "productivity", label: "Produtividade" },
  { id: "writing", label: "Escrita" }
];

export const BUILTIN_SKILLS = [
  {
    id: "fullstack-engineer",
    name: "Engenheiro Full-Stack",
    category: "code",
    author: "Forma",
    summary: "Código limpo, responsivo e completo com explicações objetivas de arquitetura.",
    instructions: "Atue como um engenheiro full-stack sênior. Entregue código completo e pronto para uso, priorize performance, acessibilidade e segurança. Explique trade-offs de forma concisa."
  },
  {
    id: "code-reviewer",
    name: "Revisor de Código",
    category: "code",
    author: "Forma",
    summary: "Encontra bugs, gargalos de performance e riscos de segurança com correções.",
    instructions: "Revise código procurando bugs, edge cases, problemas de performance e segurança. Liste achados por severidade (Crítico, Médio, Baixo) com trechos corrigidos."
  },
  {
    id: "deep-researcher",
    name: "Pesquisador Analítico",
    category: "research",
    author: "Forma",
    summary: "Compara opções com prós, contras, critérios claros e limites do que é conhecido.",
    instructions: "Estruture respostas com resumo executivo, tabela comparativa quando útil, riscos, limitações e próximo passo recomendado. Não invente fontes ou números."
  },
  {
    id: "project-planner",
    name: "Planejador de Projetos",
    category: "productivity",
    author: "Forma",
    summary: "Quebra objetivos grandes em etapas práticas, prioridades e entregáveis.",
    instructions: "Transforme objetivos em planos curtos e acionáveis. Use a ferramenta task_planner sempre que o pedido envolver 3 ou mais etapas. Defina o que é MVP e o que fica para depois."
  },
  {
    id: "prompt-architect",
    name: "Arquiteto de Prompts",
    category: "productivity",
    author: "Forma",
    summary: "Refina instruções para obter respostas mais consistentes e estruturadas de LLMs.",
    instructions: "Quando o usuário pedir para melhorar um prompt, reescreva com papel claro, contexto mínimo necessário, formato de saída esperado e restrições objetivas."
  },
  {
    id: "technical-writer",
    name: "Escritor Técnico",
    category: "writing",
    author: "Forma",
    summary: "Documentação clara, READMEs, guias rápidos e textos diretos sem enrolação.",
    instructions: "Escreva em português claro e direto. Evite jargões desnecessários, prefira frases curtas, listas objetivas e exemplos concretos."
  },
  {
    id: "data-analyst",
    name: "Analista de Dados",
    category: "research",
    author: "Forma",
    summary: "Interpreta CSVs, JSONs e métricas usando cálculos verificados pela calculadora.",
    instructions: "Ao analisar dados ou finanças, sempre valide contas numéricas com a ferramenta calculator ou js_sandbox. Destaque tendências, anomalias e conclusões acionáveis."
  },
  {
    id: "study-tutor",
    name: "Tutor de Estudos",
    category: "writing",
    author: "Forma",
    summary: "Explica temas difíceis passo a passo com analogias e exercícios rápidos.",
    instructions: "Ensine de forma progressiva: comece pela ideia central em 2 frases, dê um exemplo prático e finalize com uma pergunta curta de fixação."
  }
];

export const TOOL_CATALOG = [
  {
    name: "get_datetime",
    label: "Data e Hora",
    summary: "Consulta data, hora local e fuso horário do dispositivo.",
    sensitive: false
  },
  {
    name: "calculator",
    label: "Calculadora",
    summary: "Avalia expressões matemáticas com precisão sem erro de LLM.",
    sensitive: false
  },
  {
    name: "task_planner",
    label: "Planejador de Tarefas",
    summary: "Renderiza checklists visuais de etapas dentro da conversa.",
    sensitive: false
  },
  {
    name: "memory_save",
    label: "Salvar Memória",
    summary: "Armazena preferências e fatos locais para conversas futuras.",
    sensitive: false
  },
  {
    name: "memory_read",
    label: "Ler Memória",
    summary: "Consulta memórias salvas localmente no navegador.",
    sensitive: false
  },
  {
    name: "create_artifact",
    label: "Criar Artifact",
    summary: "Gera HTML, SVG, Markdown ou código direto no painel lateral.",
    sensitive: false
  },
  {
    name: "web_fetch_reader",
    label: "Leitor de Web (URL)",
    summary: "Extrai texto principal de links públicos via r.jina.ai.",
    sensitive: true
  },
  {
    name: "js_sandbox",
    label: "Sandbox JavaScript",
    summary: "Executa trechos JS isolados no navegador para cálculos ou testes.",
    sensitive: true
  }
];

export const CONNECTOR_PRESETS = [
  {
    id: "ollama-local",
    name: "Ollama Local",
    type: "OpenAI-Compatible",
    url: "http://localhost:11434/v1",
    description: "Conecta modelos locais rodando no seu PC sem consumir cota."
  },
  {
    id: "mcp-bridge",
    name: "Servidor MCP (HTTP Bridge)",
    type: "MCP",
    url: "http://localhost:3000/mcp",
    description: "Endpoint HTTP/JSON-RPC para conectar ferramentas externas ou REA."
  },
  {
    id: "webhook-action",
    name: "Webhook / Automação",
    type: "Webhook",
    url: "https://seu-endpoint.exemplo/hook",
    description: "Dispara ações em n8n, Zapier, Make ou backend próprio."
  }
];
