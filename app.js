import { PROVIDERS, PERSONAS, resolveBaseUrl } from "./providers.js";
import { AGENT_TOOL_DEFINITIONS, SENSITIVE_TOOLS, executeAgentTool } from "./tools.js";
import { ICONS, MOUNTAIN_LOGO_SVG } from "./icons.js";
import { SKILL_CATEGORIES, BUILTIN_SKILLS, TOOL_CATALOG, CONNECTOR_PRESETS } from "./store.js";

const STORAGE_KEY = "forma_agent_state_v1";

const DEFAULT_STATE = {
  theme: "dark",
  activeProvider: "gemini",
  activeModel: "gemini-2.5-flash",
  agentMode: true,
  autoApprove: false,
  autoFallback: true,
  temperature: 0.7,
  maxSteps: 6,
  personaId: "agent",
  customSystemPrompt: "",
  providerConfigs: {},
  memories: [],
  installedSkills: ["project-planner"],
  customSkills: [],
  disabledTools: [],
  connectors: [],
  chats: [],
  activeChatId: null
};

let state = loadState();
let abortController = null;
let isGenerating = false;
let activeArtifact = null;
let artifactTab = "preview";
let currentSettingsTab = "apis";
let activeView = "chat"; // "chat" | "store"
let storeTab = "skills"; // "skills" | "tools" | "connectors"
let storeCategory = "all";
let storeSearch = "";
let showNewSkillForm = false;
let showNewConnectorForm = false;
let pendingAttachments = [];
let toastTimer = null;

// DOM refs
const $ = (id) => document.getElementById(id);
const sidebar = $("sidebar");
const sidebarBackdrop = $("sidebarBackdrop");
const chatList = $("chatList");
const searchChats = $("searchChats");
const chatScroll = $("chatScroll");
const chatContainer = $("chatContainer");
const storeView = $("storeView");
const storeContainer = $("storeContainer");
const composerWrap = $("composerWrap");
const attachmentsBar = $("attachmentsBar");
const fileAttachInput = $("fileAttachInput");
const promptInput = $("promptInput");
const btnSend = $("btnSend");
const sendIcon = $("sendIcon");
const providerStatusDot = $("providerStatusDot");
const activeModelLabel = $("activeModelLabel");
const btnAgentToggle = $("btnAgentToggle");
const btnHeaderAgent = $("btnHeaderAgent");
const btnHeaderStore = $("btnHeaderStore");
const btnNavStore = $("btnNavStore");
const sidebarSkillCount = $("sidebarSkillCount");
const composerSkillsLabel = $("composerSkillsLabel");
const headerAgentLabel = $("headerAgentLabel");
const btnAutoApprove = $("btnAutoApprove");
const artifactPanel = $("artifactPanel");
const artifactTitle = $("artifactTitle");
const artifactBody = $("artifactBody");
const btnToggleArtifacts = $("btnToggleArtifacts");
const settingsModal = $("settingsModal");
const modalBody = $("modalBody");
const modelModal = $("modelModal");
const modelModalBody = $("modelModalBody");
const toastEl = $("toast");

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      providerConfigs: parsed.providerConfigs || {},
      memories: Array.isArray(parsed.memories) ? parsed.memories : [],
      installedSkills: Array.isArray(parsed.installedSkills) ? parsed.installedSkills : ["project-planner"],
      customSkills: Array.isArray(parsed.customSkills) ? parsed.customSkills : [],
      disabledTools: Array.isArray(parsed.disabledTools) ? parsed.disabledTools : [],
      connectors: Array.isArray(parsed.connectors) ? parsed.connectors : [],
      chats: Array.isArray(parsed.chats) ? parsed.chats : []
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    showToast("Aviso: armazenamento local cheio.");
  }
}

function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

function getProvider(id = state.activeProvider) {
  return PROVIDERS.find((p) => p.id === id) || PROVIDERS[0];
}

function getProviderConfig(id = state.activeProvider) {
  if (!state.providerConfigs[id]) {
    state.providerConfigs[id] = { apiKey: "", baseUrl: "", accountId: "", customModel: "" };
  }
  return state.providerConfigs[id];
}

function isProviderReady(id) {
  const provider = getProvider(id);
  const cfg = state.providerConfigs[id] || {};
  if (provider.requiresBaseUrl) return Boolean((cfg.baseUrl || provider.baseUrl).trim());
  if (provider.requiresAccountId) return Boolean(cfg.apiKey?.trim() && cfg.accountId?.trim());
  return Boolean(cfg.apiKey?.trim());
}

function getActiveChat() {
  if (!state.activeChatId) return null;
  return state.chats.find((c) => c.id === state.activeChatId) || null;
}

function ensureActiveChat() {
  let chat = getActiveChat();
  if (!chat) {
    chat = {
      id: uid("chat"),
      title: "Nova conversa",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      artifacts: []
    };
    state.chats.unshift(chat);
    state.activeChatId = chat.id;
    saveState();
  }
  return chat;
}

function getAllSkills() {
  return [...state.customSkills, ...BUILTIN_SKILLS];
}

function getSystemPrompt() {
  const persona = PERSONAS.find((p) => p.id === state.personaId) || PERSONAS[0];
  let base = state.customSystemPrompt?.trim() || persona.prompt;

  const activeSkills = getAllSkills().filter((s) => state.installedSkills.includes(s.id));
  if (activeSkills.length > 0) {
    base += "\n\nSkills ativas instaladas pelo usuário:\n" + activeSkills.map((s) => `### ${s.name}\n${s.instructions}`).join("\n\n");
  }

  if (state.memories.length > 0) {
    const memText = state.memories.map((m) => `- ${m.key}: ${m.value}`).join("\n");
    base += `\n\nMemórias persistentes do usuário:\n${memText}`;
  }
  return base;
}

function applyTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", state.theme === "dark" ? "#0f0f10" : "#ffffff");
  $("themeLabel").textContent = state.theme === "dark" ? "Tema Claro" : "Tema Escuro";
}

function updateTopUI() {
  const provider = getProvider();
  const ready = isProviderReady(provider.id);
  providerStatusDot.className = "status-dot " + (ready ? "ready" : "warn");
  const modelObj = provider.models.find((m) => m.id === state.activeModel);
  const modelText = modelObj ? modelObj.label : state.activeModel;
  activeModelLabel.textContent = ready
    ? `${provider.name.split(" ")[0]} · ${modelText}`
    : `${provider.name.split(" ")[0]} (sem chave)`;

  btnAgentToggle.classList.toggle("active", state.agentMode);
  btnHeaderAgent.classList.toggle("agent-on", state.agentMode);
  headerAgentLabel.textContent = state.agentMode ? "Agente ON" : "Chat";

  btnAutoApprove.classList.toggle("active", state.autoApprove);
  btnAutoApprove.innerHTML = `${state.autoApprove ? ICONS.zap : ICONS.shield}<span>${state.autoApprove ? "Auto" : "Manual"}</span>`;

  const skillCount = state.installedSkills.length;
  if (sidebarSkillCount) sidebarSkillCount.textContent = String(skillCount);
  if (composerSkillsLabel) composerSkillsLabel.textContent = skillCount > 0 ? `Skills (${skillCount})` : "Skills";

  btnNavStore?.classList.toggle("active", activeView === "store");
  btnHeaderStore?.classList.toggle("agent-on", activeView === "store");

  const chat = getActiveChat();
  const hasArtifacts = Boolean(chat && chat.artifacts && chat.artifacts.length > 0);
  btnToggleArtifacts.classList.toggle("hidden", !hasArtifacts);
}

function getDateGroup(ts) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86400000;
  const weekStart = todayStart - 6 * 86400000;
  if (ts >= todayStart) return "Hoje";
  if (ts >= yesterdayStart) return "Ontem";
  if (ts >= weekStart) return "Últimos 7 dias";
  return "Anteriores";
}

function renderSidebar() {
  const q = (searchChats.value || "").trim().toLowerCase();
  const list = state.chats
    .filter((c) => !q || c.title.toLowerCase().includes(q) || c.messages.some((m) => (m.content || "").toLowerCase().includes(q)))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  if (list.length === 0) {
    chatList.innerHTML = `<div class="chat-list-empty">${q ? "Nenhuma conversa encontrada." : "Suas conversas aparecerão aqui."}</div>`;
    return;
  }

  const order = ["Hoje", "Ontem", "Últimos 7 dias", "Anteriores"];
  const groups = new Map();
  for (const c of list) {
    const g = getDateGroup(c.updatedAt || c.createdAt || 0);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(c);
  }

  let html = "";
  for (const label of order) {
    const items = groups.get(label);
    if (!items || items.length === 0) continue;
    html += `<div class="chat-group-label">${label}</div>`;
    html += items
      .map(
        (c) => `
        <div class="chat-item ${c.id === state.activeChatId ? "active" : ""}" data-chat-id="${c.id}">
          <span class="chat-item-title">${escapeHtml(c.title)}</span>
          <div class="chat-item-actions">
            <button class="icon-btn small" data-action="delete" data-id="${c.id}" title="Excluir conversa" aria-label="Excluir">
              ${ICONS.trash}
            </button>
          </div>
        </div>`
      )
      .join("");
  }
  chatList.innerHTML = html;
}

// Lightweight safe Markdown + Code Block renderer
function renderMarkdown(rawText, messageArtifacts = []) {
  if (!rawText) return "";
  const codeBlocks = [];
  let text = String(rawText).replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang: (lang || "text").toLowerCase(), code: code.replace(/\n$/, "") });
    return `@@CODE_BLOCK_${idx}@@`;
  });

  // Escape remaining HTML safely
  text = escapeHtml(text);

  // Blockquotes
  text = text.replace(/^&gt;\s?(.*)$/gm, "<blockquote>$1</blockquote>");

  // Headings
  text = text.replace(/^### (.*)$/gm, "<h3>$1</h3>");
  text = text.replace(/^## (.*)$/gm, "<h2>$1</h2>");
  text = text.replace(/^# (.*)$/gm, "<h1>$1</h1>");

  // Inline code
  text = text.replace(/`([^`\n]+)`/g, "<code>$1</code>");

  // Bold & italic
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  // Links (safe http/https only)
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // Lists
  text = text.replace(/(?:^- .+(?:\n|$))+/gm, (match) => {
    const items = match
      .trim()
      .split("\n")
      .map((line) => `<li>${line.replace(/^- /, "")}</li>`)
      .join("");
    return `<ul>${items}</ul>`;
  });

  text = text.replace(/(?:^\d+\. .+(?:\n|$))+/gm, (match) => {
    const items = match
      .trim()
      .split("\n")
      .map((line) => `<li>${line.replace(/^\d+\. /, "")}</li>`)
      .join("");
    return `<ol>${items}</ol>`;
  });

  // Paragraphs
  text = text
    .split(/\n{2,}/)
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return "";
      if (/^<(h1|h2|h3|ul|ol|blockquote|@@CODE)/.test(trimmed) || /^@@CODE_BLOCK_\d+@@$/.test(trimmed)) {
        return trimmed;
      }
      return `<p>${trimmed.replace(/\n/g, "<br/>")}</p>`;
    })
    .join("");

  // Restore code blocks
  text = text.replace(/@@CODE_BLOCK_(\d+)@@/g, (_, idxStr) => {
    const idx = Number(idxStr);
    const { lang, code } = codeBlocks[idx];
    const encoded = encodeURIComponent(code);
    const canPreview = ["html", "svg", "htm"].includes(lang) || (code.includes("<html") || code.includes("<svg"));
    const previewBtn = canPreview
      ? `<button class="code-btn primary" data-code-action="preview" data-lang="${escapeHtml(lang)}" data-code="${encoded}">${ICONS.play} Preview</button>`
      : "";
    return `
      <div class="code-block">
        <div class="code-header">
          <span>${escapeHtml(lang)}</span>
          <div class="code-actions">
            ${previewBtn}
            <button class="code-btn" data-code-action="copy" data-code="${encoded}">Copiar</button>
          </div>
        </div>
        <pre><code>${escapeHtml(code)}</code></pre>
      </div>`;
  });

  return text;
}

function splitThinking(content = "", explicitReasoning = "") {
  let thinking = explicitReasoning || "";
  let visible = content || "";
  const match = visible.match(/<think>([\s\S]*?)(<\/think>|$)/i);
  if (match) {
    thinking = (thinking ? thinking + "\n" : "") + match[1].trim();
    visible = visible.replace(/<think>[\s\S]*?(<\/think>|$)/i, "").trim();
  }
  return { thinking, visible };
}

function renderToolCard(tc) {
  const statusLabels = {
    pending: "Aguardando aprovação",
    running: "Executando...",
    done: "Concluído",
    denied: "Negado",
    error: "Erro"
  };
  const statusLabel = statusLabels[tc.status] || tc.status;

  let bodyHtml = "";
  if (tc.name === "task_planner" && tc.args?.steps) {
    bodyHtml = `
      <div class="disclosure-body">
        <strong style="font-family:var(--font-sans);color:var(--text-primary);">${escapeHtml(tc.args.goal || "Plano")}</strong>
        <ul class="plan-list">
          ${tc.args.steps.map((s) => `<li><span class="inline-ico">${ICONS.square}</span><span>${escapeHtml(s)}</span></li>`).join("")}
        </ul>
      </div>`;
  } else {
    const argsStr = JSON.stringify(tc.args || {}, null, 2);
    const resStr = tc.result !== undefined ? "\n\nResultado:\n" + JSON.stringify(tc.result, null, 2) : "";
    bodyHtml = `<div class="disclosure-body">Args:\n${escapeHtml(argsStr)}${escapeHtml(resStr)}</div>`;
  }

  const approvalHtml =
    tc.status === "pending"
      ? `
      <div class="tool-approval-bar">
        <button class="btn btn-primary" data-tool-approve="${tc.id}">Aprovar execução</button>
        <button class="btn btn-danger" data-tool-deny="${tc.id}">Negar</button>
      </div>`
      : "";

  const isOpen = tc.open || tc.status === "pending" || tc.status === "error" || tc.name === "task_planner";
  return `
    <div class="disclosure ${tc.status} ${isOpen ? "open" : ""}" data-tool-card="${tc.id}">
      <button class="disclosure-head" type="button" data-toggle-tool="${tc.id}">
        <span class="disclosure-label mono"><span class="inline-ico">${ICONS.wrench}</span><span>${escapeHtml(tc.name)}</span></span>
        <span class="tool-status ${tc.status}">${escapeHtml(statusLabel)}</span>
      </button>
      ${bodyHtml}
      ${approvalHtml}
    </div>`;
}

function renderWelcome() {
  const readyCount = PROVIDERS.filter((p) => isProviderReady(p.id)).length;
  chatContainer.innerHTML = `
    <div class="welcome">
      <div class="welcome-header">
        <div class="welcome-logo" aria-hidden="true">${MOUNTAIN_LOGO_SVG}</div>
        <h1>Como posso ajudar?</h1>
      </div>
      <p class="welcome-sub">Chat e agente de IA local (BYOK) para celular e PC. Suas chaves e conversas ficam apenas neste dispositivo.</p>
      ${
        readyCount === 0
          ? `<button class="api-callout" id="btnWelcomeSetup">${ICONS.key}<span>Configurar API gratuita</span></button>`
          : `<div class="welcome-status-row"><span class="status-dot ready"></span><span>${readyCount} ${readyCount === 1 ? "provedor configurado" : "provedores configurados"}</span></div>`
      }
      <div class="prompt-list">
        <button class="prompt-row" data-prompt="Crie um aplicativo interativo de timer Pomodoro simples em um único HTML e abra no painel de Preview.">
          <div class="prompt-row-left">
            <span class="prompt-row-icon inline-ico">${ICONS.code}</span>
            <div>
              <strong>Criar Artifact HTML interativo</strong>
              <span>Gera código com preview ao vivo no painel lateral</span>
            </div>
          </div>
          <span class="prompt-row-arrow inline-ico">${ICONS.arrowRight}</span>
        </button>
        <button class="prompt-row" data-prompt="Planeje em etapas um guia prático para aprender TypeScript em 7 dias e salve meu objetivo na memória.">
          <div class="prompt-row-left">
            <span class="prompt-row-icon inline-ico">${ICONS.zap}</span>
            <div>
              <strong>Executar tarefa com plano (Agente)</strong>
              <span>Divide em checklist e salva contexto na memória local</span>
            </div>
          </div>
          <span class="prompt-row-arrow inline-ico">${ICONS.arrowRight}</span>
        </button>
        <button class="prompt-row" data-prompt="Calcule quanto rende R$ 500 por mês durante 24 meses a 0,9% ao mês com juros compostos e mostre o passo a passo.">
          <div class="prompt-row-left">
            <span class="prompt-row-icon inline-ico">${ICONS.calculator}</span>
            <div>
              <strong>Fazer cálculo verificado</strong>
              <span>Usa a ferramenta calculator para evitar erros matemáticos</span>
            </div>
          </div>
          <span class="prompt-row-arrow inline-ico">${ICONS.arrowRight}</span>
        </button>
        <button class="prompt-row" data-prompt="Compare Gemini 2.5 Flash, Llama 3.3 70B e DeepSeek R1 e recomende quando usar cada API gratuita.">
          <div class="prompt-row-left">
            <span class="prompt-row-icon inline-ico">${ICONS.book}</span>
            <div>
              <strong>Comparar modelos gratuitos</strong>
              <span>Entenda qual provedor funciona melhor para cada tarefa</span>
            </div>
          </div>
          <span class="prompt-row-arrow inline-ico">${ICONS.arrowRight}</span>
        </button>
      </div>
    </div>`;
}

function renderAssistantMessageInner(chat, m, idx) {
  const { thinking, visible } = splitThinking(m.content, m.reasoning);
  const thinkingHtml = thinking
    ? `
      <div class="disclosure ${m.thinkingOpen ? "open" : ""}" data-thinking="${m.id}">
        <button class="disclosure-head" type="button" data-toggle-thinking="${m.id}">
          <span class="disclosure-label"><span class="inline-ico">${ICONS.brain}</span><span>Raciocínio</span></span>
          <span style="font-size:11.5px;color:var(--text-muted);">${m.thinkingOpen ? "Ocultar" : "Mostrar"}</span>
        </button>
        <div class="disclosure-body" style="font-family:var(--font-sans);font-size:13px;">${escapeHtml(thinking)}</div>
      </div>`
    : "";

  const toolsHtml = (m.toolCalls || []).map((tc) => renderToolCard(tc)).join("");
  const artifactsHtml = (m.artifactIds || [])
    .map((aid) => {
      const art = (chat.artifacts || []).find((a) => a.id === aid);
      if (!art) return "";
      return `
        <button class="artifact-chip" data-open-artifact="${art.id}">
          <div class="artifact-chip-meta">
            <strong><span class="inline-ico">${ICONS.code}</span><span>${escapeHtml(art.title)}</span></strong>
            <span>${escapeHtml(art.language.toUpperCase())} · Abrir no painel</span>
          </div>
          <span class="inline-ico">${ICONS.arrowRight}</span>
        </button>`;
    })
    .join("");

  const errorHtml = m.error ? `<div class="msg-error">Erro: ${escapeHtml(m.error)}</div>` : "";
  const bodyContent = visible
    ? renderMarkdown(visible)
    : m.streaming && !toolsHtml
    ? `<span class="streaming-label">Gerando resposta...</span>`
    : "";

  const metaStr = [
    m.provider ? getProvider(m.provider).name.split(" ")[0] : "",
    m.model || "",
    m.elapsedMs ? `${(m.elapsedMs / 1000).toFixed(1)}s` : ""
  ]
    .filter(Boolean)
    .join(" · ");

  return `
    <div class="msg-assistant-head">
      <div class="assistant-avatar" aria-hidden="true">${MOUNTAIN_LOGO_SVG}</div>
      <span>${escapeHtml(m.model ? m.model.split("/").pop() : "Forma")}</span>
    </div>
    ${thinkingHtml}
    ${toolsHtml}
    ${bodyContent ? `<div class="msg-body">${bodyContent}</div>` : ""}
    ${artifactsHtml}
    ${errorHtml}
    ${
      !m.streaming
        ? `
      <div class="msg-actions">
        <button class="msg-action-btn" data-msg-action="copy" data-idx="${idx}">Copiar</button>
        <button class="msg-action-btn" data-msg-action="regen" data-idx="${idx}">Regenerar</button>
        <button class="msg-action-btn" data-msg-action="fork" data-idx="${idx}">Fork</button>
        <span class="msg-meta">${escapeHtml(metaStr)}</span>
      </div>`
        : ""
    }`;
}

function renderChat() {
  const chat = getActiveChat();
  if (!chat || chat.messages.length === 0) {
    renderWelcome();
    updateScrollButton();
    return;
  }

  chatContainer.innerHTML = chat.messages
    .map((m, idx) => {
      if (m.role === "user") {
        return `
          <div class="msg user" data-msg-id="${m.id}">
            <div class="msg-user-bubble">${escapeHtml(m.content)}</div>
            <div class="msg-actions">
              <button class="msg-action-btn" data-msg-action="copy" data-idx="${idx}">Copiar</button>
              <button class="msg-action-btn" data-msg-action="edit" data-idx="${idx}">Editar</button>
              <button class="msg-action-btn" data-msg-action="fork" data-idx="${idx}">Fork</button>
            </div>
          </div>`;
      }
      return `<div class="msg assistant" data-msg-id="${m.id}">${renderAssistantMessageInner(chat, m, idx)}</div>`;
    })
    .join("");
  updateScrollButton();
}

// Fast rAF-throttled partial update: patches only the active streaming message node
let streamRafId = null;
function scheduleStreamRender(chat, assistantMsg) {
  if (streamRafId !== null) return;
  streamRafId = requestAnimationFrame(() => {
    streamRafId = null;
    const node = chatContainer.querySelector(`[data-msg-id="${assistantMsg.id}"]`);
    if (node) {
      const idx = chat.messages.indexOf(assistantMsg);
      node.innerHTML = renderAssistantMessageInner(chat, assistantMsg, idx);
      scrollToBottom(false);
    } else {
      renderChat();
      scrollToBottom(false);
    }
  });
}

function updateScrollButton() {
  const btn = $("btnScrollBottom");
  if (!btn) return;
  const distance = chatScroll.scrollHeight - chatScroll.scrollTop - chatScroll.clientHeight;
  btn.classList.toggle("hidden", distance < 180);
}

function scrollToBottom(force = false) {
  const distance = chatScroll.scrollHeight - chatScroll.scrollTop - chatScroll.clientHeight;
  if (force || distance < 120) {
    chatScroll.scrollTop = chatScroll.scrollHeight;
  }
  updateScrollButton();
}

function setGeneratingUI(active) {
  isGenerating = active;
  btnSend.classList.toggle("stop", active);
  btnSend.title = active ? "Parar geração" : "Enviar";
  sendIcon.innerHTML = active
    ? `<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>`
    : `<path d="M12 19V5M5 12l7-7 7 7"/>`;
}

// Pending manual tool approval map
const pendingApprovals = new Map();

function waitForToolApproval(toolCallId) {
  return new Promise((resolve) => {
    pendingApprovals.set(toolCallId, resolve);
  });
}

function resolveToolApproval(toolCallId, approved) {
  const resolver = pendingApprovals.get(toolCallId);
  if (resolver) {
    pendingApprovals.delete(toolCallId);
    resolver(approved);
  }
}

// Add artifact and optionally open panel
function addArtifactToChat(chat, assistantMsg, { title, language, content }, openNow = true) {
  if (!chat.artifacts) chat.artifacts = [];
  const art = { id: uid("art"), title, language: language || "html", content, createdAt: Date.now() };
  chat.artifacts.push(art);
  if (assistantMsg) {
    if (!assistantMsg.artifactIds) assistantMsg.artifactIds = [];
    assistantMsg.artifactIds.push(art.id);
  }
  saveState();
  updateTopUI();
  if (openNow) openArtifact(art);
  return art;
}

function openArtifact(art) {
  activeArtifact = art;
  artifactTitle.textContent = art.title || "Artifact";
  artifactPanel.classList.remove("hidden");
  renderArtifactBody();
}

function renderArtifactBody() {
  if (!activeArtifact) return;
  $("tabArtifactPreview").classList.toggle("active", artifactTab === "preview");
  $("tabArtifactCode").classList.toggle("active", artifactTab === "code");

  const lang = (activeArtifact.language || "").toLowerCase();
  const canHtml = ["html", "htm", "svg"].includes(lang) || activeArtifact.content.includes("<html") || activeArtifact.content.includes("<svg");

  if (artifactTab === "preview" && canHtml) {
    const srcdoc =
      lang === "svg" && !activeArtifact.content.includes("<html")
        ? `<!doctype html><html><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#fff">${activeArtifact.content}</body></html>`
        : activeArtifact.content;
    const iframe = document.createElement("iframe");
    iframe.className = "artifact-iframe";
    iframe.setAttribute("sandbox", "allow-scripts allow-forms allow-modals");
    iframe.srcdoc = srcdoc;
    artifactBody.innerHTML = "";
    artifactBody.appendChild(iframe);
  } else if (artifactTab === "preview" && lang === "markdown") {
    artifactBody.innerHTML = `<div class="msg-body" style="padding:18px;">${renderMarkdown(activeArtifact.content)}</div>`;
  } else {
    artifactBody.innerHTML = `<pre class="artifact-code-view"><code>${escapeHtml(activeArtifact.content)}</code></pre>`;
  }
}

function buildApiMessages(chat) {
  const apiMessages = [{ role: "system", content: getSystemPrompt() }];
  for (const m of chat.messages) {
    if (m.streaming) continue;
    if (m.role === "user") {
      apiMessages.push({ role: "user", content: m.content });
    } else if (m.role === "assistant") {
      if (m.content) {
        apiMessages.push({ role: "assistant", content: m.content });
      }
    }
  }
  return apiMessages;
}

async function callChatCompletionStream({ providerId, model, messages, tools, signal, onDelta }) {
  const provider = getProvider(providerId);
  const cfg = getProviderConfig(providerId);
  const baseUrl = resolveBaseUrl(provider, cfg);
  const url = `${baseUrl}/chat/completions`;

  const headers = {
    "Content-Type": "application/json",
    ...(provider.extraHeaders || {})
  };
  if (cfg.apiKey?.trim()) {
    headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;
  }

  const body = {
    model,
    messages,
    temperature: Number(state.temperature ?? 0.7),
    stream: true
  };
  if (tools && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const error = new Error(`${provider.name} HTTP ${res.status}: ${errText.slice(0, 260) || res.statusText}`);
    error.status = res.status;
    throw error;
  }

  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream")) {
    const data = await res.json();
    const choice = data.choices?.[0]?.message || {};
    if (choice.reasoning_content) onDelta({ reasoning: choice.reasoning_content });
    if (choice.content) onDelta({ content: choice.content });
    return {
      content: choice.content || "",
      reasoning: choice.reasoning_content || "",
      toolCalls: choice.tool_calls || []
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  let reasoning = "";
  const toolCallsMap = new Map();

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data:")) continue;
      const dataStr = trimmed.slice(5).trim();
      if (dataStr === "[DONE]") continue;
      let parsed;
      try {
        parsed = JSON.parse(dataStr);
      } catch {
        continue;
      }
      const delta = parsed.choices?.[0]?.delta;
      if (!delta) continue;

      if (delta.reasoning_content) {
        reasoning += delta.reasoning_content;
        onDelta({ reasoning: delta.reasoning_content });
      }
      if (delta.content) {
        content += delta.content;
        onDelta({ content: delta.content });
      }
      if (Array.isArray(delta.tool_calls)) {
        for (const tc of delta.tool_calls) {
          const i = tc.index ?? 0;
          if (!toolCallsMap.has(i)) {
            toolCallsMap.set(i, {
              id: tc.id || uid("call"),
              type: "function",
              function: { name: tc.function?.name || "", arguments: "" }
            });
          }
          const entry = toolCallsMap.get(i);
          if (tc.id) entry.id = tc.id;
          if (tc.function?.name) entry.function.name += tc.function.name;
          if (tc.function?.arguments) entry.function.arguments += tc.function.arguments;
        }
      }
    }
  }

  return {
    content,
    reasoning,
    toolCalls: Array.from(toolCallsMap.values())
  };
}

function getFallbackCandidates(primaryProviderId, primaryModel) {
  const candidates = [{ providerId: primaryProviderId, model: primaryModel }];
  if (!state.autoFallback) return candidates;
  for (const p of PROVIDERS) {
    if (p.id === primaryProviderId) continue;
    if (isProviderReady(p.id)) {
      const cfg = state.providerConfigs[p.id] || {};
      const model = cfg.customModel?.trim() || p.models[0].id;
      candidates.push({ providerId: p.id, model });
    }
  }
  return candidates;
}

async function runAssistantTurn(chat) {
  if (!isProviderReady(state.activeProvider)) {
    openSettings("apis");
    showToast("Configure uma chave de API gratuita primeiro.");
    return;
  }

  const assistantMsg = {
    id: uid("msg"),
    role: "assistant",
    content: "",
    reasoning: "",
    toolCalls: [],
    artifactIds: [],
    streaming: true,
    provider: state.activeProvider,
    model: state.activeModel,
    createdAt: Date.now(),
    elapsedMs: 0
  };
  chat.messages.push(assistantMsg);
  chat.updatedAt = Date.now();
  renderChat();
  scrollToBottom(true);

  abortController = new AbortController();
  setGeneratingUI(true);
  const startTime = performance.now();

  const apiMessages = buildApiMessages(chat);
  const enabledTools = AGENT_TOOL_DEFINITIONS.filter((t) => !state.disabledTools.includes(t.function.name));
  const tools = state.agentMode && enabledTools.length > 0 ? enabledTools : undefined;
  const maxSteps = state.agentMode ? Math.max(1, Number(state.maxSteps || 6)) : 1;

  try {
    let step = 0;
    while (step < maxSteps) {
      step++;
      const candidates = getFallbackCandidates(state.activeProvider, state.activeModel);
      let result = null;
      let lastErr = null;

      for (let ci = 0; ci < candidates.length; ci++) {
        const cand = candidates[ci];
        assistantMsg.provider = cand.providerId;
        assistantMsg.model = cand.model;
        if (ci > 0) {
          showToast(`Rate limit — tentando fallback: ${getProvider(cand.providerId).name}`);
        }
        try {
          const baseContent = assistantMsg.content ? assistantMsg.content + "\n\n" : "";
          result = await callChatCompletionStream({
            providerId: cand.providerId,
            model: cand.model,
            messages: apiMessages,
            tools,
            signal: abortController.signal,
            onDelta: ({ content, reasoning }) => {
              if (reasoning) assistantMsg.reasoning += reasoning;
              if (content) assistantMsg.content += content;
              scheduleStreamRender(chat, assistantMsg);
            }
          });
          // Keep clean content if fallback re-ran
          if (baseContent && !assistantMsg.content.startsWith(baseContent)) {
            assistantMsg.content = baseContent + result.content;
          }
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          if (err.name === "AbortError") throw err;
          // Retry next provider on 429 rate limit or 503 overload
          if (err.status !== 429 && err.status !== 503) break;
        }
      }

      if (lastErr) throw lastErr;
      if (!result || !result.toolCalls || result.toolCalls.length === 0) {
        break;
      }

      // Push assistant tool_calls message to API history
      apiMessages.push({
        role: "assistant",
        content: result.content || null,
        tool_calls: result.toolCalls
      });

      // Execute each tool call (Hermes loop with manual approval for sensitive tools)
      for (const tc of result.toolCalls) {
        let parsedArgs = {};
        try {
          parsedArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          parsedArgs = {};
        }
        const uiCall = {
          id: tc.id || uid("tc"),
          name: tc.function.name,
          args: parsedArgs,
          status: SENSITIVE_TOOLS.has(tc.function.name) && !state.autoApprove ? "pending" : "running",
          result: undefined
        };
        assistantMsg.toolCalls.push(uiCall);
        renderChat();
        scrollToBottom();

        if (uiCall.status === "pending") {
          const approved = await waitForToolApproval(uiCall.id);
          if (!approved) {
            uiCall.status = "denied";
            uiCall.result = { ok: false, error: "Ação negada pelo usuário." };
            apiMessages.push({
              role: "tool",
              tool_call_id: tc.id,
              content: JSON.stringify(uiCall.result)
            });
            renderChat();
            continue;
          }
          uiCall.status = "running";
          renderChat();
        }

        try {
          const toolRes = await executeAgentTool(uiCall.name, uiCall.args, {
            saveMemory: (key, value) => {
              const existing = state.memories.find((m) => m.key.toLowerCase() === key.toLowerCase());
              if (existing) existing.value = value;
              else state.memories.push({ id: uid("mem"), key, value });
              saveState();
            },
            getMemories: () => state.memories,
            addArtifact: (artData) => addArtifactToChat(chat, assistantMsg, artData, true)
          });
          uiCall.status = toolRes.ok === false ? "error" : "done";
          uiCall.result = toolRes;
        } catch (toolErr) {
          uiCall.status = "error";
          uiCall.result = { ok: false, error: toolErr.message };
        }

        apiMessages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(uiCall.result)
        });
        renderChat();
        scrollToBottom();
      }
    }
  } catch (err) {
    if (err.name !== "AbortError") {
      assistantMsg.error = err.message;
    } else if (!assistantMsg.content) {
      assistantMsg.content = "_Geração interrompida._";
    }
  } finally {
    assistantMsg.streaming = false;
    assistantMsg.elapsedMs = Math.round(performance.now() - startTime);
    chat.updatedAt = Date.now();
    setGeneratingUI(false);
    abortController = null;
    saveState();
    renderChat();
    renderSidebar();
    updateTopUI();
    scrollToBottom();
  }
}

function renderAttachments() {
  if (!attachmentsBar) return;
  if (pendingAttachments.length === 0) {
    attachmentsBar.classList.add("hidden");
    attachmentsBar.innerHTML = "";
    return;
  }
  attachmentsBar.classList.remove("hidden");
  attachmentsBar.innerHTML = pendingAttachments
    .map(
      (f, i) => `
      <div class="attachment-chip" title="${escapeHtml(f.name)}">
        <span>${escapeHtml(f.name)}</span>
        <button type="button" data-remove-attachment="${i}" aria-label="Remover anexo">${ICONS.x}</button>
      </div>`
    )
    .join("");
}

function setActiveView(view) {
  activeView = view;
  const isStore = view === "store";
  chatScroll.classList.toggle("hidden", isStore);
  composerWrap.classList.toggle("hidden", isStore);
  storeView.classList.toggle("hidden", !isStore);
  if (isStore) {
    $("btnScrollBottom")?.classList.add("hidden");
    renderStoreView();
  } else {
    updateScrollButton();
  }
  updateTopUI();
  if (window.innerWidth <= 860) toggleSidebar(false);
}

function renderStoreView() {
  const allSkills = getAllSkills();
  const q = storeSearch.trim().toLowerCase();
  const filteredSkills = allSkills.filter((s) => {
    const installed = state.installedSkills.includes(s.id);
    if (storeCategory === "installed" && !installed) return false;
    if (storeCategory !== "all" && storeCategory !== "installed" && s.category !== storeCategory) return false;
    if (q && !`${s.name} ${s.summary} ${s.instructions}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const enabledToolCount = TOOL_CATALOG.filter((t) => !state.disabledTools.includes(t.name)).length;

  let contentHtml = "";

  if (storeTab === "skills") {
    const newSkillFormHtml = showNewSkillForm
      ? `
      <div class="store-form-card">
        <div class="provider-card-head">
          <strong style="font-size:14px;">Criar Skill personalizada</strong>
          <button class="icon-btn small" type="button" id="btnCancelNewSkill" aria-label="Cancelar">${ICONS.x}</button>
        </div>
        <div class="row-inline" style="flex-wrap:wrap;">
          <div class="field" style="flex:1;min-width:180px;">
            <label>Nome</label>
            <input id="inpSkillName" type="text" placeholder="Ex.: Especialista SQL" />
          </div>
          <div class="field" style="width:170px;">
            <label>Categoria</label>
            <select id="selSkillCat">
              <option value="code">Código</option>
              <option value="research">Pesquisa</option>
              <option value="productivity">Produtividade</option>
              <option value="writing">Escrita</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>Descrição curta</label>
          <input id="inpSkillSummary" type="text" placeholder="O que essa skill ajuda a fazer" />
        </div>
        <div class="field">
          <label>Instruções para o agente</label>
          <textarea id="txtSkillInstructions" rows="3" placeholder="Ex.: Sempre responda com queries otimizadas para PostgreSQL e explique índices..."></textarea>
        </div>
        <div class="row-inline" style="justify-content:flex-end;">
          <button class="btn btn-primary" type="button" id="btnSaveNewSkill">Salvar e instalar</button>
        </div>
      </div>`
      : "";

    contentHtml = `
      <div class="store-controls">
        <input id="inpStoreSearch" class="store-search" type="search" value="${escapeHtml(storeSearch)}" placeholder="Buscar skills..." aria-label="Buscar skills" />
        <button class="btn btn-primary" type="button" id="btnToggleNewSkill">+ Nova Skill</button>
      </div>
      <div class="store-filters">
        ${SKILL_CATEGORIES.map((c) => `<button class="filter-pill ${storeCategory === c.id ? "active" : ""}" data-store-cat="${c.id}" type="button">${escapeHtml(c.label)}</button>`).join("")}
      </div>
      ${newSkillFormHtml}
      <div class="store-grid">
        ${
          filteredSkills.length === 0
            ? `<div class="chat-list-empty" style="grid-column:1/-1;">Nenhuma skill encontrada para este filtro.</div>`
            : filteredSkills
                .map((s) => {
                  const installed = state.installedSkills.includes(s.id);
                  const isCustom = state.customSkills.some((c) => c.id === s.id);
                  return `
                  <article class="store-card">
                    <div class="store-card-head">
                      <div>
                        <h3 class="store-card-title">${escapeHtml(s.name)}</h3>
                        <div class="store-card-meta">${escapeHtml(s.author || "Personalizada")} · ${escapeHtml(s.category)}</div>
                      </div>
                      <span class="badge">${installed ? "Ativa" : "Disponível"}</span>
                    </div>
                    <p class="store-card-desc">${escapeHtml(s.summary)}</p>
                    <div class="store-card-foot">
                      ${
                        isCustom
                          ? `<button class="btn btn-danger" type="button" data-delete-skill="${s.id}" style="padding:5px 9px;font-size:11.5px;">Excluir</button>`
                          : `<span style="font-size:11.5px;color:var(--text-muted);">Prompt local</span>`
                      }
                      <button class="btn ${installed ? "btn-secondary" : "btn-primary"}" type="button" data-toggle-skill="${s.id}">
                        ${installed ? "Desativar" : "Instalar"}
                      </button>
                    </div>
                  </article>`;
                })
                .join("")
        }
      </div>`;
  } else if (storeTab === "tools") {
    contentHtml = `
      <p class="provider-note">Controle quais ferramentas locais o agente pode chamar no modo <strong>Agente</strong>. Ferramentas marcadas como sensíveis pedem aprovação manual por padrão.</p>
      <div class="store-grid">
        ${TOOL_CATALOG.map((t) => {
          const enabled = !state.disabledTools.includes(t.name);
          return `
            <article class="store-card">
              <div class="store-card-head">
                <div>
                  <h3 class="store-card-title">${escapeHtml(t.label)}</h3>
                  <div class="store-card-meta" style="font-family:var(--font-mono);">${escapeHtml(t.name)}</div>
                </div>
                <span class="badge">${t.sensitive ? "Sensível" : "Segura"}</span>
              </div>
              <p class="store-card-desc">${escapeHtml(t.summary)}</p>
              <div class="store-card-foot">
                <span style="font-size:11.5px;color:var(--text-muted);">${t.sensitive ? "Pede aprovação" : "Execução local"}</span>
                <label class="switch-toggle">
                  <input type="checkbox" data-toggle-tool-enable="${t.name}" ${enabled ? "checked" : ""} />
                  <span>${enabled ? "Ativa" : "Inativa"}</span>
                </label>
              </div>
            </article>`;
        }).join("")}
      </div>`;
  } else if (storeTab === "connectors") {
    const newConnForm = showNewConnectorForm
      ? `
      <div class="store-form-card">
        <div class="provider-card-head">
          <strong style="font-size:14px;">Nova conexão externa</strong>
          <button class="icon-btn small" type="button" id="btnCancelNewConn" aria-label="Cancelar">${ICONS.x}</button>
        </div>
        <div class="row-inline" style="flex-wrap:wrap;">
          <div class="field" style="flex:1;min-width:180px;">
            <label>Nome</label>
            <input id="inpConnName" type="text" placeholder="Ex.: Meu servidor MCP" />
          </div>
          <div class="field" style="width:170px;">
            <label>Tipo</label>
            <select id="selConnType">
              <option value="MCP">MCP (HTTP)</option>
              <option value="OpenAI-Compatible">OpenAI-Compatible</option>
              <option value="Webhook">Webhook / REST</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>URL do Endpoint</label>
          <input id="inpConnUrl" type="url" placeholder="https://..." />
        </div>
        <div class="field">
          <label>Token Bearer opcional</label>
          <input id="inpConnToken" type="password" placeholder="Opcional" autocomplete="off" />
        </div>
        <div class="row-inline" style="justify-content:flex-end;">
          <button class="btn btn-primary" type="button" id="btnSaveNewConn">Adicionar conexão</button>
        </div>
      </div>`
      : "";

    const configuredApisCount = PROVIDERS.filter((p) => isProviderReady(p.id)).length;
    contentHtml = `
      <div class="store-controls">
        <span style="font-size:13px;color:var(--text-secondary);"><strong>${configuredApisCount}/${PROVIDERS.length}</strong> APIs gratuitas conectadas</span>
        <div class="row-inline">
          <button class="btn btn-secondary" type="button" id="btnStoreOpenApis">Gerenciar APIs</button>
          <button class="btn btn-primary" type="button" id="btnToggleNewConn">+ Conectar endpoint</button>
        </div>
      </div>
      ${newConnForm}
      ${
        state.connectors.length > 0
          ? `<div class="store-grid">
              ${state.connectors
                .map(
                  (c) => `
                  <article class="store-card">
                    <div class="store-card-head">
                      <div>
                        <h3 class="store-card-title">${escapeHtml(c.name)}</h3>
                        <div class="store-card-meta">${escapeHtml(c.type)}</div>
                      </div>
                      <span class="badge">${c.enabled !== false ? "Conectado" : "Pausado"}</span>
                    </div>
                    <p class="store-card-desc" style="font-family:var(--font-mono);font-size:12px;word-break:break-all;">${escapeHtml(c.url)}</p>
                    <div class="store-card-foot">
                      <button class="btn btn-danger" type="button" data-delete-conn="${c.id}" style="padding:5px 9px;font-size:11.5px;">Remover</button>
                      <button class="btn btn-secondary" type="button" data-test-conn="${c.id}">Testar</button>
                    </div>
                  </article>`
                )
                .join("")}
            </div>`
          : ""
      }
      <div class="chat-group-label" style="padding:4px 0 0;">Modelos de conexão rápida</div>
      <div class="store-grid">
        ${CONNECTOR_PRESETS.map(
          (p) => `
          <article class="store-card">
            <div class="store-card-head">
              <div>
                <h3 class="store-card-title">${escapeHtml(p.name)}</h3>
                <div class="store-card-meta">${escapeHtml(p.type)}</div>
              </div>
              <span class="badge">Preset</span>
            </div>
            <p class="store-card-desc">${escapeHtml(p.description)}</p>
            <div class="store-card-foot">
              <span style="font-size:11.5px;color:var(--text-muted);font-family:var(--font-mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(p.url)}</span>
              <button class="btn btn-secondary" type="button" data-preset-conn="${p.id}">Adicionar</button>
            </div>
          </article>`
        ).join("")}
      </div>`;
  }

  storeContainer.innerHTML = `
    <div class="store-top">
      <div>
        <h1>Loja & Skills</h1>
        <p>Adicione skills, controle ferramentas locais e conecte servidores MCP ou webhooks.</p>
      </div>
      <button class="btn btn-secondary" type="button" id="btnBackToChat">Voltar ao chat</button>
    </div>
    <div class="store-tabs" role="tablist">
      <button class="store-tab ${storeTab === "skills" ? "active" : ""}" data-store-tab="skills" type="button">Skills (${state.installedSkills.length})</button>
      <button class="store-tab ${storeTab === "tools" ? "active" : ""}" data-store-tab="tools" type="button">Ferramentas (${enabledToolCount}/${TOOL_CATALOG.length})</button>
      <button class="store-tab ${storeTab === "connectors" ? "active" : ""}" data-store-tab="connectors" type="button">Conexões (${state.connectors.length})</button>
    </div>
    ${contentHtml}`;
}

async function sendMessage(textOverride) {
  if (isGenerating) {
    abortController?.abort();
    return;
  }
  const rawText = (textOverride ?? promptInput.value).trim();
  if (!rawText && pendingAttachments.length === 0) return;

  if (!isProviderReady(state.activeProvider)) {
    openSettings("apis");
    showToast("Adicione uma chave gratuita para começar.");
    return;
  }

  if (activeView !== "chat") setActiveView("chat");

  let text = rawText;
  if (pendingAttachments.length > 0 && !textOverride) {
    const filesBlock = pendingAttachments
      .map((f) => `\n\n--- Arquivo: ${f.name} ---\n\`\`\`\n${f.content}\n\`\`\``)
      .join("");
    text = (rawText || "Analise os arquivos anexados:") + filesBlock;
    pendingAttachments = [];
    renderAttachments();
  }

  const chat = ensureActiveChat();
  if (chat.messages.length === 0) {
    const titleSrc = rawText || "Arquivos anexados";
    chat.title = titleSrc.slice(0, 46) + (titleSrc.length > 46 ? "..." : "");
  }

  chat.messages.push({
    id: uid("msg"),
    role: "user",
    content: text,
    createdAt: Date.now()
  });
  promptInput.value = "";
  autoResizeTextarea();
  saveState();
  renderSidebar();
  renderChat();
  scrollToBottom(true);

  await runAssistantTurn(chat);
}

function autoResizeTextarea() {
  promptInput.style.height = "auto";
  const nextHeight = Math.min(promptInput.scrollHeight, 180);
  promptInput.style.height = nextHeight + "px";
  promptInput.style.overflowY = promptInput.scrollHeight > 180 ? "auto" : "hidden";
}

function toggleSidebar(forceOpen) {
  const isMobile = window.innerWidth <= 860;
  if (typeof forceOpen === "boolean") {
    sidebar.classList.toggle("collapsed", !forceOpen);
  } else {
    sidebar.classList.toggle("collapsed");
  }
  if (isMobile) {
    sidebarBackdrop.classList.toggle("hidden", sidebar.classList.contains("collapsed"));
  } else {
    sidebarBackdrop.classList.add("hidden");
  }
}

// Settings Modal Rendering
function openSettings(tab = "apis") {
  currentSettingsTab = tab;
  settingsModal.classList.remove("hidden");
  renderSettingsModal();
}

function renderSettingsModal() {
  document.querySelectorAll(".modal-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.tab === currentSettingsTab);
  });

  if (currentSettingsTab === "apis") {
    modalBody.innerHTML = `
      <p class="provider-note">Todas as chaves ficam salvas <strong>apenas no seu navegador</strong> (localStorage). Configure quantas quiser — com o <strong>Auto-Fallback</strong> ligado, se uma API gratuita atingir o limite (429), o app troca automaticamente para a próxima.</p>
      ${PROVIDERS.map((p) => {
        const cfg = getProviderConfig(p.id);
        const ready = isProviderReady(p.id);
        return `
          <div class="provider-card">
            <div class="provider-card-head">
              <div class="provider-card-title">
                <span class="status-dot ${ready ? "ready" : ""}"></span>
                <span>${escapeHtml(p.name)}</span>
                <span class="badge">${escapeHtml(p.tier)}</span>
              </div>
              <a href="${p.signupUrl}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:600;">Obter chave ↗</a>
            </div>
            <p class="provider-note">${escapeHtml(p.notes)}</p>
            <div class="field">
              <label>API Key</label>
              <input type="password" data-cfg-provider="${p.id}" data-cfg-field="apiKey" value="${escapeHtml(cfg.apiKey || "")}" placeholder="${escapeHtml(p.keyPlaceholder)}" autocomplete="off" />
            </div>
            ${
              p.requiresAccountId
                ? `<div class="field">
                    <label>Cloudflare Account ID</label>
                    <input type="text" data-cfg-provider="${p.id}" data-cfg-field="accountId" value="${escapeHtml(cfg.accountId || "")}" placeholder="Ex.: a1b2c3d4e5f6..." />
                  </div>`
                : ""
            }
            ${
              p.requiresBaseUrl
                ? `<div class="field">
                    <label>Base URL (OpenAI-compatível)</label>
                    <input type="text" data-cfg-provider="${p.id}" data-cfg-field="baseUrl" value="${escapeHtml(cfg.baseUrl || p.baseUrl)}" placeholder="http://localhost:11434/v1" />
                  </div>`
                : ""
            }
            <div class="row-inline" style="justify-content:space-between;">
              <input type="text" data-cfg-provider="${p.id}" data-cfg-field="customModel" value="${escapeHtml(cfg.customModel || "")}" placeholder="Modelo customizado opcional" style="flex:1;padding:7px 10px;border-radius:8px;border:1px solid var(--border-subtle);background:var(--bg-surface);font-size:12.5px;" />
              <button class="btn btn-secondary" data-use-provider="${p.id}" style="padding:7px 12px;font-size:12.5px;">Usar este</button>
            </div>
          </div>`;
      }).join("")}
    `;
    return;
  }

  if (currentSettingsTab === "model") {
    const provider = getProvider();
    modalBody.innerHTML = `
      <div class="field">
        <label>Provedor ativo</label>
        <select id="selProvider">
          ${PROVIDERS.map((p) => `<option value="${p.id}" ${p.id === state.activeProvider ? "selected" : ""}>${escapeHtml(p.name)} ${isProviderReady(p.id) ? "✓" : "(sem chave)"}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label>Modelo</label>
        <select id="selModel">
          ${provider.models.map((m) => `<option value="${m.id}" ${m.id === state.activeModel ? "selected" : ""}>${escapeHtml(m.label)} — ${escapeHtml(m.badge)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label>Ou digite qualquer ID de modelo manualmente</label>
        <input id="inpCustomActiveModel" type="text" value="${escapeHtml(state.activeModel)}" placeholder="Ex.: deepseek/deepseek-r1:free" />
      </div>
      <div class="field">
        <label>Temperatura (${state.temperature})</label>
        <input id="rngTemp" type="range" min="0" max="1.5" step="0.1" value="${state.temperature}" />
      </div>
      <div class="field">
        <label>Persona do sistema</label>
        <select id="selPersona">
          ${PERSONAS.map((p) => `<option value="${p.id}" ${p.id === state.personaId ? "selected" : ""}>${escapeHtml(p.name)} — ${escapeHtml(p.description)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label>Prompt do sistema personalizado (opcional, sobrescreve a persona)</label>
        <textarea id="txtCustomPrompt" rows="4" placeholder="Ex.: Responda sempre de forma ultra direta...">${escapeHtml(state.customSystemPrompt || "")}</textarea>
      </div>
    `;
    return;
  }

  if (currentSettingsTab === "agent") {
    modalBody.innerHTML = `
      <div class="toggle-row">
        <div>
          <strong>Modo Agente (Hermes Loop)</strong>
          <span>Habilita ferramentas locais: calculadora, data/hora, plano de tarefas, memória, Artifacts, leitura web e JS sandbox.</span>
        </div>
        <input id="chkAgentMode" type="checkbox" ${state.agentMode ? "checked" : ""} />
      </div>
      <div class="toggle-row">
        <div>
          <strong>Aprovação automática de ferramentas sensíveis</strong>
          <span>Permite executar leitura web e JavaScript sem pedir clique manual.</span>
        </div>
        <input id="chkAutoApprove" type="checkbox" ${state.autoApprove ? "checked" : ""} />
      </div>
      <div class="toggle-row">
        <div>
          <strong>Auto-Fallback em Rate Limit (HTTP 429)</strong>
          <span>Se a API gratuita bater no limite, tenta automaticamente o próximo provedor configurado.</span>
        </div>
        <input id="chkAutoFallback" type="checkbox" ${state.autoFallback ? "checked" : ""} />
      </div>
      <div class="field">
        <label>Máximo de passos por tarefa do agente</label>
        <input id="inpMaxSteps" type="number" min="1" max="15" value="${state.maxSteps}" />
      </div>
      <div class="provider-card">
        <div class="provider-card-title">Sincronizar Celular ↔ PC (Backup JSON)</div>
        <p class="provider-note">Exporte suas conversas, memórias e opcionalmente suas chaves para abrir no outro dispositivo.</p>
        <div class="row-inline" style="flex-wrap:wrap;">
          <button class="btn btn-primary" id="btnExportWithKeys">Exportar com chaves</button>
          <button class="btn btn-secondary" id="btnExportNoKeys">Exportar sem chaves</button>
          <label class="btn btn-secondary" style="cursor:pointer;">
            Importar JSON
            <input id="inpImportJson" type="file" accept="application/json" class="hidden" />
          </label>
        </div>
      </div>
    `;
    return;
  }

  if (currentSettingsTab === "memory") {
    modalBody.innerHTML = `
      <p class="provider-note">Memórias são injetadas automaticamente no contexto do agente em todas as conversas.</p>
      <div class="row-inline">
        <input id="inpMemKey" type="text" placeholder="Chave (ex.: nome)" style="flex:0.4;padding:9px 10px;border-radius:8px;border:1px solid var(--border-strong);background:var(--bg-app);font-size:13px;" />
        <input id="inpMemVal" type="text" placeholder="Valor (ex.: Prefiro respostas curtas)" style="flex:1;padding:9px 10px;border-radius:8px;border:1px solid var(--border-strong);background:var(--bg-app);font-size:13px;" />
        <button class="btn btn-primary" id="btnAddMem">Salvar</button>
      </div>
      ${
        state.memories.length === 0
          ? `<div class="chat-list-empty">Nenhuma memória salva ainda.</div>`
          : state.memories
              .map(
                (m) => `
                <div class="provider-card" style="padding:10px 12px;flex-direction:row;align-items:center;justify-content:space-between;">
                  <div>
                    <strong style="font-size:13px;">${escapeHtml(m.key)}</strong>
                    <div style="font-size:12.5px;color:var(--text-secondary);">${escapeHtml(m.value)}</div>
                  </div>
                  <button class="btn btn-danger" data-del-mem="${m.id}" style="padding:5px 10px;font-size:12px;">Remover</button>
                </div>`
              )
              .join("")
      }
    `;
  }
}

function openModelPicker() {
  modelModal.classList.remove("hidden");
  modelModalBody.innerHTML = PROVIDERS.map((p) => {
    const ready = isProviderReady(p.id);
    return `
      <div class="provider-card" style="padding:10px 12px;gap:6px;">
        <div class="provider-card-head">
          <div class="provider-card-title" style="font-size:13px;">
            <span class="status-dot ${ready ? "ready" : ""}"></span>
            <span>${escapeHtml(p.name)}</span>
          </div>
          <span class="badge ${ready ? "" : "neutral"}">${ready ? "Pronto" : "Sem chave"}</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${p.models
            .map((m) => {
              const isActive = state.activeProvider === p.id && state.activeModel === m.id;
              return `<button class="chip-toggle ${isActive ? "active" : ""}" data-pick-provider="${p.id}" data-pick-model="${escapeHtml(m.id)}">${escapeHtml(m.label)}</button>`;
            })
            .join("")}
        </div>
      </div>`;
  }).join("");
}

function exportBackup(includeKeys) {
  const payload = structuredClone(state);
  if (!includeKeys) {
    for (const key of Object.keys(payload.providerConfigs || {})) {
      payload.providerConfigs[key].apiKey = "";
    }
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `forma-backup-${includeKeys ? "com-chaves" : "sem-chaves"}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast("Backup exportado!");
}

// Event Wiring
function bindEvents() {
  $("btnToggleSidebar").addEventListener("click", () => toggleSidebar());
  $("btnCloseSidebar").addEventListener("click", () => toggleSidebar(false));
  sidebarBackdrop.addEventListener("click", () => toggleSidebar(false));

  $("btnNewChat").addEventListener("click", () => {
    state.activeChatId = null;
    saveState();
    renderSidebar();
    renderChat();
    setActiveView("chat");
    promptInput.focus();
  });

  searchChats.addEventListener("input", renderSidebar);

  chatList.addEventListener("click", (e) => {
    const delBtn = e.target.closest('[data-action="delete"]');
    if (delBtn) {
      e.stopPropagation();
      const id = delBtn.dataset.id;
      state.chats = state.chats.filter((c) => c.id !== id);
      if (state.activeChatId === id) state.activeChatId = state.chats[0]?.id || null;
      saveState();
      renderSidebar();
      renderChat();
      updateTopUI();
      return;
    }
    const item = e.target.closest(".chat-item");
    if (item) {
      state.activeChatId = item.dataset.chatId;
      saveState();
      renderSidebar();
      renderChat();
      setActiveView("chat");
    }
  });

  $("btnToggleTheme").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyTheme();
    saveState();
  });

  $("btnOpenSettings").addEventListener("click", () => openSettings("apis"));
  $("btnHeaderSettings").addEventListener("click", () => openSettings("apis"));
  $("btnOpenMemory").addEventListener("click", () => openSettings("memory"));
  $("btnCloseSettings").addEventListener("click", () => settingsModal.classList.add("hidden"));
  settingsModal.addEventListener("click", (e) => {
    if (e.target === settingsModal) settingsModal.classList.add("hidden");
  });

  document.querySelectorAll(".modal-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      currentSettingsTab = tab.dataset.tab;
      renderSettingsModal();
    });
  });

  modalBody.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.cfgProvider && el.dataset.cfgField) {
      const cfg = getProviderConfig(el.dataset.cfgProvider);
      cfg[el.dataset.cfgField] = el.value;
      saveState();
      updateTopUI();
    } else if (el.id === "inpCustomActiveModel") {
      state.activeModel = el.value.trim();
      saveState();
      updateTopUI();
    } else if (el.id === "rngTemp") {
      state.temperature = Number(el.value);
      saveState();
      renderSettingsModal();
    } else if (el.id === "txtCustomPrompt") {
      state.customSystemPrompt = el.value;
      saveState();
    } else if (el.id === "inpMaxSteps") {
      state.maxSteps = Math.max(1, Math.min(15, Number(el.value) || 6));
      saveState();
    }
  });

  modalBody.addEventListener("change", (e) => {
    const el = e.target;
    if (el.id === "selProvider") {
      state.activeProvider = el.value;
      const p = getProvider(el.value);
      state.activeModel = getProviderConfig(el.value).customModel?.trim() || p.models[0].id;
      saveState();
      updateTopUI();
      renderSettingsModal();
    } else if (el.id === "selModel") {
      state.activeModel = el.value;
      saveState();
      updateTopUI();
      renderSettingsModal();
    } else if (el.id === "selPersona") {
      state.personaId = el.value;
      saveState();
      updateTopUI();
    } else if (el.id === "chkAgentMode") {
      state.agentMode = el.checked;
      saveState();
      updateTopUI();
    } else if (el.id === "chkAutoApprove") {
      state.autoApprove = el.checked;
      saveState();
      updateTopUI();
    } else if (el.id === "chkAutoFallback") {
      state.autoFallback = el.checked;
      saveState();
    } else if (el.id === "inpImportJson" && el.files?.[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const imported = JSON.parse(String(reader.result));
          state = { ...structuredClone(DEFAULT_STATE), ...imported };
          saveState();
          applyTheme();
          renderSidebar();
          renderChat();
          updateTopUI();
          renderSettingsModal();
          showToast("Backup importado com sucesso!");
        } catch {
          showToast("Arquivo JSON inválido.");
        }
      };
      reader.readAsText(el.files[0]);
    }
  });

  modalBody.addEventListener("click", (e) => {
    const useBtn = e.target.closest("[data-use-provider]");
    if (useBtn) {
      const pid = useBtn.dataset.useProvider;
      const p = getProvider(pid);
      state.activeProvider = pid;
      state.activeModel = getProviderConfig(pid).customModel?.trim() || p.models[0].id;
      saveState();
      updateTopUI();
      settingsModal.classList.add("hidden");
      showToast(`Ativo: ${p.name}`);
      return;
    }
    if (e.target.id === "btnExportWithKeys") exportBackup(true);
    if (e.target.id === "btnExportNoKeys") exportBackup(false);
    if (e.target.id === "btnAddMem") {
      const key = $("inpMemKey").value.trim();
      const val = $("inpMemVal").value.trim();
      if (!key || !val) return showToast("Preencha chave e valor.");
      state.memories.push({ id: uid("mem"), key, value: val });
      saveState();
      renderSettingsModal();
      showToast("Memória salva!");
    }
    const delMem = e.target.closest("[data-del-mem]");
    if (delMem) {
      state.memories = state.memories.filter((m) => m.id !== delMem.dataset.delMem);
      saveState();
      renderSettingsModal();
    }
  });

  // Model Quick Picker
  $("btnModelPicker").addEventListener("click", openModelPicker);
  $("btnCloseModelModal").addEventListener("click", () => modelModal.classList.add("hidden"));
  modelModal.addEventListener("click", (e) => {
    if (e.target === modelModal) modelModal.classList.add("hidden");
  });
  modelModalBody.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pick-provider]");
    if (!btn) return;
    state.activeProvider = btn.dataset.pickProvider;
    state.activeModel = btn.dataset.pickModel;
    saveState();
    updateTopUI();
    modelModal.classList.add("hidden");
    if (!isProviderReady(state.activeProvider)) {
      openSettings("apis");
      showToast(`Cole a chave de ${getProvider().name}`);
    }
  });

  // Mode toggles
  const toggleAgent = () => {
    state.agentMode = !state.agentMode;
    saveState();
    updateTopUI();
    showToast(state.agentMode ? "Modo Agente ativado (com ferramentas)" : "Modo Chat simples");
  };
  btnAgentToggle.addEventListener("click", toggleAgent);
  btnHeaderAgent.addEventListener("click", toggleAgent);

  btnAutoApprove.addEventListener("click", () => {
    state.autoApprove = !state.autoApprove;
    saveState();
    updateTopUI();
    showToast(state.autoApprove ? "Ferramentas serão aprovadas automaticamente" : "Aprovação manual ativada");
  });

  // Store & Skills navigation
  const toggleStore = () => setActiveView(activeView === "store" ? "chat" : "store");
  btnNavStore?.addEventListener("click", toggleStore);
  btnHeaderStore?.addEventListener("click", toggleStore);
  $("btnComposerStore")?.addEventListener("click", () => {
    storeTab = "skills";
    setActiveView("store");
  });

  // File attachments
  fileAttachInput?.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      if (file.size > 400_000) {
        showToast(`${file.name} excede 400 KB.`);
        continue;
      }
      const content = await file.text();
      pendingAttachments.push({ name: file.name, content: content.slice(0, 40_000) });
    }
    fileAttachInput.value = "";
    renderAttachments();
  });
  attachmentsBar?.addEventListener("click", (e) => {
    const rem = e.target.closest("[data-remove-attachment]");
    if (!rem) return;
    pendingAttachments.splice(Number(rem.dataset.removeAttachment), 1);
    renderAttachments();
  });

  // Store delegated events
  storeContainer?.addEventListener("input", (e) => {
    if (e.target.id === "inpStoreSearch") {
      storeSearch = e.target.value;
      const pos = e.target.selectionStart;
      renderStoreView();
      const next = $("inpStoreSearch");
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    }
  });

  storeContainer?.addEventListener("change", (e) => {
    const toolToggle = e.target.closest("[data-toggle-tool-enable]");
    if (toolToggle) {
      const name = toolToggle.dataset.toggleToolEnable;
      if (toolToggle.checked) {
        state.disabledTools = state.disabledTools.filter((t) => t !== name);
      } else if (!state.disabledTools.includes(name)) {
        state.disabledTools.push(name);
      }
      saveState();
      renderStoreView();
      showToast(`Ferramenta ${name} ${toolToggle.checked ? "ativada" : "desativada"}.`);
    }
  });

  storeContainer?.addEventListener("click", async (e) => {
    if (e.target.id === "btnBackToChat") return setActiveView("chat");
    if (e.target.id === "btnStoreOpenApis") return openSettings("apis");

    const tab = e.target.closest("[data-store-tab]");
    if (tab) {
      storeTab = tab.dataset.storeTab;
      renderStoreView();
      return;
    }
    const cat = e.target.closest("[data-store-cat]");
    if (cat) {
      storeCategory = cat.dataset.storeCat;
      renderStoreView();
      return;
    }
    const toggleSkill = e.target.closest("[data-toggle-skill]");
    if (toggleSkill) {
      const sid = toggleSkill.dataset.toggleSkill;
      if (state.installedSkills.includes(sid)) {
        state.installedSkills = state.installedSkills.filter((id) => id !== sid);
        showToast("Skill desativada.");
      } else {
        state.installedSkills.push(sid);
        showToast("Skill instalada e ativa!");
      }
      saveState();
      updateTopUI();
      renderStoreView();
      return;
    }
    const delSkill = e.target.closest("[data-delete-skill]");
    if (delSkill) {
      const sid = delSkill.dataset.deleteSkill;
      state.customSkills = state.customSkills.filter((s) => s.id !== sid);
      state.installedSkills = state.installedSkills.filter((id) => id !== sid);
      saveState();
      updateTopUI();
      renderStoreView();
      showToast("Skill excluída.");
      return;
    }
    if (e.target.id === "btnToggleNewSkill") {
      showNewSkillForm = !showNewSkillForm;
      renderStoreView();
      return;
    }
    if (e.target.id === "btnCancelNewSkill") {
      showNewSkillForm = false;
      renderStoreView();
      return;
    }
    if (e.target.id === "btnSaveNewSkill") {
      const name = $("inpSkillName").value.trim();
      const category = $("selSkillCat").value;
      const summary = $("inpSkillSummary").value.trim() || "Skill personalizada do usuário.";
      const instructions = $("txtSkillInstructions").value.trim();
      if (!name || !instructions) return showToast("Informe nome e instruções.");
      const id = uid("skill");
      state.customSkills.unshift({ id, name, category, author: "Você", summary, instructions });
      state.installedSkills.push(id);
      showNewSkillForm = false;
      saveState();
      updateTopUI();
      renderStoreView();
      showToast("Skill criada e instalada!");
      return;
    }
    if (e.target.id === "btnToggleNewConn") {
      showNewConnectorForm = !showNewConnectorForm;
      renderStoreView();
      return;
    }
    if (e.target.id === "btnCancelNewConn") {
      showNewConnectorForm = false;
      renderStoreView();
      return;
    }
    if (e.target.id === "btnSaveNewConn") {
      const name = $("inpConnName").value.trim();
      const type = $("selConnType").value;
      const url = $("inpConnUrl").value.trim();
      const token = $("inpConnToken").value.trim();
      if (!name || !url) return showToast("Informe nome e URL.");
      state.connectors.push({ id: uid("conn"), name, type, url, token, enabled: true });
      showNewConnectorForm = false;
      saveState();
      renderStoreView();
      showToast("Conexão adicionada!");
      return;
    }
    const presetBtn = e.target.closest("[data-preset-conn]");
    if (presetBtn) {
      const preset = CONNECTOR_PRESETS.find((p) => p.id === presetBtn.dataset.presetConn);
      if (preset) {
        state.connectors.push({ id: uid("conn"), name: preset.name, type: preset.type, url: preset.url, token: "", enabled: true });
        saveState();
        renderStoreView();
        showToast(`${preset.name} adicionado!`);
      }
      return;
    }
    const delConn = e.target.closest("[data-delete-conn]");
    if (delConn) {
      state.connectors = state.connectors.filter((c) => c.id !== delConn.dataset.deleteConn);
      saveState();
      renderStoreView();
      return;
    }
    const testConn = e.target.closest("[data-test-conn]");
    if (testConn) {
      const conn = state.connectors.find((c) => c.id === testConn.dataset.testConn);
      if (!conn) return;
      showToast(`Testando ${conn.name}...`);
      try {
        const headers = conn.token ? { Authorization: `Bearer ${conn.token}` } : {};
        const res = await fetch(conn.url, { method: "GET", headers });
        showToast(`${conn.name}: HTTP ${res.status}`);
      } catch {
        showToast(`Sem resposta de ${conn.name} (verifique CORS ou se está online).`);
      }
    }
  });

  // Composer
  btnSend.addEventListener("click", () => sendMessage());
  promptInput.addEventListener("input", autoResizeTextarea);
  promptInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Scroll-to-bottom listener (passive for smooth 60fps mobile scroll)
  chatScroll.addEventListener("scroll", updateScrollButton, { passive: true });
  $("btnScrollBottom").addEventListener("click", () => scrollToBottom(true));

  // Chat Delegated Clicks
  chatContainer.addEventListener("click", async (e) => {
    if (e.target.id === "btnWelcomeSetup") {
      openSettings("apis");
      return;
    }
    const promptRow = e.target.closest(".prompt-row");
    if (promptRow) {
      sendMessage(promptRow.dataset.prompt);
      return;
    }
    const approveBtn = e.target.closest("[data-tool-approve]");
    if (approveBtn) {
      resolveToolApproval(approveBtn.dataset.toolApprove, true);
      return;
    }
    const denyBtn = e.target.closest("[data-tool-deny]");
    if (denyBtn) {
      resolveToolApproval(denyBtn.dataset.toolDeny, false);
      return;
    }
    const toolToggle = e.target.closest("[data-toggle-tool]");
    if (toolToggle) {
      const id = toolToggle.dataset.toggleTool;
      const chat = getActiveChat();
      for (const m of chat?.messages || []) {
        const tc = (m.toolCalls || []).find((t) => t.id === id);
        if (tc) {
          tc.open = !tc.open;
          toolToggle.closest(".disclosure")?.classList.toggle("open", tc.open);
          break;
        }
      }
      return;
    }
    const thinkToggle = e.target.closest("[data-toggle-thinking]");
    if (thinkToggle) {
      const chat = getActiveChat();
      const msg = chat?.messages.find((m) => m.id === thinkToggle.dataset.toggleThinking);
      if (msg) {
        msg.thinkingOpen = !msg.thinkingOpen;
        const box = thinkToggle.closest(".disclosure");
        if (box) {
          box.classList.toggle("open", msg.thinkingOpen);
          const lbl = thinkToggle.querySelector("span:last-child");
          if (lbl) lbl.textContent = msg.thinkingOpen ? "Ocultar" : "Mostrar";
        }
      }
      return;
    }
    const artBtn = e.target.closest("[data-open-artifact]");
    if (artBtn) {
      const chat = getActiveChat();
      const art = chat?.artifacts?.find((a) => a.id === artBtn.dataset.openArtifact);
      if (art) openArtifact(art);
      return;
    }
    const codeBtn = e.target.closest("[data-code-action]");
    if (codeBtn) {
      const code = decodeURIComponent(codeBtn.dataset.code || "");
      if (codeBtn.dataset.codeAction === "copy") {
        await navigator.clipboard.writeText(code);
        showToast("Código copiado!");
      } else if (codeBtn.dataset.codeAction === "preview") {
        const chat = ensureActiveChat();
        addArtifactToChat(chat, null, {
          title: `Preview (${codeBtn.dataset.lang || "html"})`,
          language: codeBtn.dataset.lang || "html",
          content: code
        });
      }
      return;
    }
    const msgAction = e.target.closest("[data-msg-action]");
    if (msgAction) {
      const chat = getActiveChat();
      const idx = Number(msgAction.dataset.idx);
      const msg = chat?.messages[idx];
      if (!msg) return;
      const action = msgAction.dataset.msgAction;
      if (action === "copy") {
        await navigator.clipboard.writeText(msg.content || "");
        showToast("Mensagem copiada!");
      } else if (action === "edit") {
        promptInput.value = msg.content || "";
        autoResizeTextarea();
        chat.messages = chat.messages.slice(0, idx);
        saveState();
        renderChat();
        promptInput.focus();
      } else if (action === "regen") {
        chat.messages = chat.messages.slice(0, idx);
        saveState();
        renderChat();
        await runAssistantTurn(chat);
      } else if (action === "fork") {
        const forked = {
          id: uid("chat"),
          title: `${chat.title} (fork)`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: structuredClone(chat.messages.slice(0, idx + 1)),
          artifacts: structuredClone(chat.artifacts || [])
        };
        state.chats.unshift(forked);
        state.activeChatId = forked.id;
        saveState();
        renderSidebar();
        renderChat();
        showToast("Conversa duplicada (fork)!");
      }
    }
  });

  // Artifact Panel
  btnToggleArtifacts.addEventListener("click", () => {
    const chat = getActiveChat();
    if (!chat?.artifacts?.length) return;
    if (artifactPanel.classList.contains("hidden")) {
      openArtifact(activeArtifact || chat.artifacts[chat.artifacts.length - 1]);
    } else {
      artifactPanel.classList.add("hidden");
    }
  });
  $("btnCloseArtifact").addEventListener("click", () => artifactPanel.classList.add("hidden"));
  $("tabArtifactPreview").addEventListener("click", () => {
    artifactTab = "preview";
    renderArtifactBody();
  });
  $("tabArtifactCode").addEventListener("click", () => {
    artifactTab = "code";
    renderArtifactBody();
  });
  $("btnCopyArtifact").addEventListener("click", async () => {
    if (!activeArtifact) return;
    await navigator.clipboard.writeText(activeArtifact.content);
    showToast("Artifact copiado!");
  });
  $("btnDownloadArtifact").addEventListener("click", () => {
    if (!activeArtifact) return;
    const ext = activeArtifact.language === "markdown" ? "md" : activeArtifact.language || "txt";
    const blob = new Blob([activeArtifact.content], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(activeArtifact.title || "artifact").replace(/\s+/g, "-").toLowerCase()}.${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

// Init
function init() {
  applyTheme();
  if (window.innerWidth <= 860) {
    sidebar.classList.add("collapsed");
  }
  let wasMobile = window.innerWidth <= 860;
  window.addEventListener("resize", () => {
    const isMobile = window.innerWidth <= 860;
    if (isMobile && !wasMobile) {
      sidebar.classList.add("collapsed");
      sidebarBackdrop.classList.add("hidden");
    } else if (!isMobile && wasMobile) {
      sidebarBackdrop.classList.add("hidden");
    }
    wasMobile = isMobile;
  });
  bindEvents();
  renderSidebar();
  renderChat();
  updateTopUI();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

init();
