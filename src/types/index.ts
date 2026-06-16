// ============================================================
//  VaultRAG Type Definitions
// ============================================================

/** A text chunk extracted from a markdown note */
export interface Chunk {
  id: number;
  text: string;
  filePath: string;         // e.g. "LLM知识库/Transformer.md"
  heading: string;          // breadcrumb: "# 大标题 > ## 章节 > ### 小节"
  level: number;            // heading level (1-6)
  charStart: number;        // character offset in source file
  charEnd: number;
  folder: string;           // top-level folder path
}

/** Embedding provider configuration */
export interface EmbeddingConfig {
  providerId: string;       // 'qwen' | 'ollama' | 'siliconflow' | 'openai' | 'custom'
  model: string;
  endpoint: string;
  apiKey: string;
  dimension: number;
  // For custom providers
  requestTemplate?: string;
  responsePath?: string;
}

/** LLM provider configuration */
export interface LLMConfig {
  providerId: string;       // 'kimi' | 'minimax' | 'mimo' | 'deepseek' | 'qwen' | 'ollama' | 'openai' | 'custom'
  model: string;
  endpoint: string;
  apiKey: string;
  temperature: number;
  maxTokens: number;
  // For custom providers
  customHeaders?: Record<string, string>;
}

/** Plugin settings (persisted) */
export interface VaultRAGSettings {
  // Model configs
  embedding: EmbeddingConfig;
  llm: LLMConfig;

  // Index settings
  indexedFolders: string[];
  maxChunkLength: number;      // default: 1500 chars
  topK: number;                // default: 5
  maxHistoryTurns: number;     // default: 10

  // Index metadata
  lastIndexedAt: string | null;
  totalChunks: number;
  embeddingDimension: number;
}

/** A message in the chat conversation */
export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: SourceReference[];  // only for assistant messages
  timestamp: number;
}

/** Reference to a source chunk */
export interface SourceReference {
  filePath: string;
  heading: string;
  text: string;         // the chunk text
  score: number;        // relevance score
}

/** Search result from vector store */
export interface SearchResult {
  chunk: Chunk;
  score: number;
}

/** Index metadata (persisted in meta.json) */
export interface IndexMeta {
  version: number;
  embeddingModel: string;
  embeddingProvider: string;
  dimension: number;
  totalChunks: number;
  lastUpdated: string;
  folders: Record<string, { chunkCount: number; lastIndexed: string }>;
}

/** Conversation (persisted as JSON) */
export interface Conversation {
  id: string;
  title: string;
  folder: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

// ============================================================
//  Preset Provider Definitions
// ============================================================

export interface PresetProvider {
  id: string;
  name: string;
  endpoint: string;
  models: { id: string; name: string }[];
  defaultModel: string;
}

export const EMBEDDING_PROVIDERS: PresetProvider[] = [
  {
    id: 'qwen',
    name: '通义千问 (百炼)',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: [
      { id: 'text-embedding-v3', name: 'text-embedding-v3 (1024维)' },
      { id: 'text-embedding-v2', name: 'text-embedding-v2 (1536维)' },
    ],
    defaultModel: 'text-embedding-v3',
  },
  {
    id: 'ollama',
    name: 'Ollama (本地)',
    endpoint: 'http://localhost:11434',
    models: [
      { id: 'bge-m3', name: 'bge-m3 (1024维, 推荐)' },
      { id: 'bge-small-zh', name: 'bge-small-zh (512维, 轻量)' },
      { id: 'nomic-embed-text', name: 'nomic-embed-text (768维)' },
    ],
    defaultModel: 'bge-m3',
  },
  {
    id: 'siliconflow',
    name: '硅基流动',
    endpoint: 'https://api.siliconflow.cn/v1',
    models: [
      { id: 'BAAI/bge-m3', name: 'BAAI/bge-m3 (1024维)' },
      { id: 'BAAI/bge-large-zh-v1.5', name: 'bge-large-zh (1024维)' },
    ],
    defaultModel: 'BAAI/bge-m3',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    endpoint: 'https://api.openai.com/v1',
    models: [
      { id: 'text-embedding-3-small', name: 'text-embedding-3-small (1536维)' },
      { id: 'text-embedding-3-large', name: 'text-embedding-3-large (3072维)' },
    ],
    defaultModel: 'text-embedding-3-small',
  },
];

export const LLM_PROVIDERS: PresetProvider[] = [
  {
    id: 'kimi',
    name: 'Kimi (月之暗面)',
    endpoint: 'https://api.moonshot.cn/v1',
    models: [
      { id: 'kimi-k2.7-code', name: 'Kimi K2.7 Code (最新)' },
      { id: 'kimi-k2.6', name: 'Kimi K2.6' },
      { id: 'moonshot-v1-128k', name: 'Moonshot V1 128K' },
    ],
    defaultModel: 'kimi-k2.7-code',
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    endpoint: 'https://api.minimax.chat/v1',
    models: [
      { id: 'MiniMax-M3', name: 'MiniMax M3 (最新, 1M上下文)' },
      { id: 'MiniMax-M2.5', name: 'MiniMax M2.5' },
    ],
    defaultModel: 'MiniMax-M3',
  },
  {
    id: 'mimo',
    name: '小米 MiMo',
    endpoint: 'https://api.xiaomimimo.com/v1',
    models: [
      { id: 'mimo-v2.5-pro', name: 'MiMo V2.5 Pro (最新)' },
      { id: 'mimo-v2.5', name: 'MiMo V2.5' },
      { id: 'mimo-code', name: 'MiMo Code' },
    ],
    defaultModel: 'mimo-v2.5-pro',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    endpoint: 'https://api.deepseek.com',
    models: [
      { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro (最新)' },
      { id: 'deepseek-r2', name: 'DeepSeek R2 (推理)' },
      { id: 'deepseek-chat', name: 'DeepSeek Chat' },
    ],
    defaultModel: 'deepseek-v4-pro',
  },
  {
    id: 'qwen',
    name: '通义千问 (百炼)',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: [
      { id: 'qwen3.7-max', name: 'Qwen 3.7 Max (最新)' },
      { id: 'qwen-max', name: 'Qwen Max' },
      { id: 'qwen-plus', name: 'Qwen Plus' },
      { id: 'qwen-turbo', name: 'Qwen Turbo (快速)' },
    ],
    defaultModel: 'qwen3.7-max',
  },
  {
    id: 'ollama',
    name: 'Ollama (本地)',
    endpoint: 'http://localhost:11434',
    models: [
      { id: 'qwen2.5:14b', name: 'Qwen 2.5 14B' },
      { id: 'qwen2.5:7b', name: 'Qwen 2.5 7B' },
      { id: 'deepseek-r1:14b', name: 'DeepSeek R1 14B' },
      { id: 'llama3.1:8b', name: 'Llama 3.1 8B' },
    ],
    defaultModel: 'qwen2.5:14b',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    endpoint: 'https://api.openai.com/v1',
    models: [
      { id: 'gpt-4o', name: 'GPT-4o' },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
    ],
    defaultModel: 'gpt-4o',
  },
];

export const DEFAULT_SETTINGS: VaultRAGSettings = {
  embedding: {
    providerId: 'qwen',
    model: 'text-embedding-v3',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: '',
    dimension: 1024,
  },
  llm: {
    providerId: 'kimi',
    model: 'kimi-k2.7-code',
    endpoint: 'https://api.moonshot.cn/v1',
    apiKey: '',
    temperature: 0.3,
    maxTokens: 4096,
  },
  indexedFolders: [],
  maxChunkLength: 1500,
  topK: 5,
  maxHistoryTurns: 10,
  lastIndexedAt: null,
  totalChunks: 0,
  embeddingDimension: 1024,
};
