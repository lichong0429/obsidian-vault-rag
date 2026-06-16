# VaultRAG

> RAG-based knowledge base Q&A plugin for Obsidian — select folders, ask questions, get AI answers with source tracing.

**English** | [中文](README_CN.md)

一个为 Obsidian 打造的 **RAG（检索增强生成）** 知识库问答插件。核心理念：**选一个文件夹提问，AI 基于笔记内容精准回答，每句话都能追溯到原文的具体章节。**

## Features

- **Folder-scoped Q&A** — select a specific folder to query, not the entire vault
- **Markdown-aware chunking** — splits notes by heading hierarchy (H1/H2/H3), preserving semantic structure
- **Section-level source tracing** — every answer links back to the exact note and heading section
- **Streaming output** — real-time token-by-token response with typewriter effect
- **Incremental indexing** — automatically re-indexes when notes are modified, created, or deleted
- **Portable index** — all index data stored inside the vault for easy migration and backup
- **Multi-provider support** — 8 LLM providers and 5 embedding providers, all configurable

## Supported Model Providers

### LLM (Generation)

| Priority | Provider | Default Model | API Format |
|---|---|---|---|
| 1 | Kimi (Moonshot AI) | kimi-k2.7-code | OpenAI-compatible |
| 2 | MiniMax | MiniMax-M3 | OpenAI-compatible |
| 3 | Xiaomi MiMo | mimo-v2.5-pro | OpenAI-compatible |
| 4 | DeepSeek | deepseek-v4-pro | OpenAI-compatible |
| 5 | Qwen (Alibaba) | qwen3.7-max | OpenAI-compatible |
| 6 | Ollama (Local) | qwen2.5:14b | Ollama API |
| 7 | OpenAI | gpt-4o | OpenAI API |
| 8 | Custom | User-defined | OpenAI-compatible |

### Embedding (Vectorization)

| Priority | Provider | Default Model | Dimensions |
|---|---|---|---|
| 1 | Qwen (Alibaba) | text-embedding-v3 | 1024 |
| 2 | Ollama (Local) | bge-m3 | 1024 |
| 3 | Silicon Flow | BAAI/bge-m3 | 1024 |
| 4 | OpenAI | text-embedding-3-small | 1536 |
| 5 | Custom | User-defined | Auto-detect |

## Architecture

```
Document Upload → Markdown Parser → Semantic Chunker → Embedding → Vector Store
                                                                              ↓
User Question → Embedding → Vector Search (Cosine Similarity) → Top-K Chunks
                                                                              ↓
                                              Prompt Assembly → LLM → Streaming Answer + Source Links
```

### How it works

1. **Indexing**: When you click "Index", the plugin reads all `.md` files in the selected folder, parses them by heading hierarchy, splits into semantic chunks, generates embeddings via your configured provider, and stores vectors + metadata locally inside the vault.

2. **Querying**: When you ask a question, the plugin embeds your question, performs cosine similarity search against the vector index (filtered by folder), retrieves the top-K most relevant chunks, assembles them into a prompt with source attribution instructions, and sends it to your configured LLM for a streaming response.

3. **Source tracing**: Each answer includes clickable references like `[Source: NoteName.md > ## Chapter > ### Section]` that open the original note at the exact heading.

### Chunking strategy

Unlike fixed-size chunking, VaultRAG uses **Markdown heading-aware chunking**:
- Each leaf section (a section with no sub-headings) becomes one chunk
- Long sections (>1500 chars) are further split at paragraph boundaries
- Short sections (<50 chars) are merged with siblings
- Every chunk retains: file path, heading breadcrumb, heading level, character range

## Installation

### Manual install

1. Download `main.js` and `manifest.json` from [Releases](../../releases)
2. Create a folder `vault-rag` inside your vault's `.obsidian/plugins/` directory
3. Copy `main.js` and `manifest.json` into it
4. Restart Obsidian → Settings → Community Plugins → Enable **VaultRAG**

### From source

```bash
git clone https://github.com/lichong0429/obsidian-vault-rag.git
cd obsidian-vault-rag
npm install
npm run build
```

Then copy `main.js` and `manifest.json` to your vault's `.obsidian/plugins/vault-rag/` directory.

## Usage

1. **Configure models**: Go to Settings → VaultRAG → set up your Embedding and LLM providers with API keys
2. **Open chat panel**: Click the message bubble icon in the left sidebar, or `Ctrl+P` → "VaultRAG: 对知识库提问"
3. **Select a folder**: Choose which folder to query from the dropdown
4. **Build index**: Click the "索引" (Index) button and wait for processing
5. **Ask questions**: Type your question in the input box and press Enter
6. **Trace sources**: Click the source links below each answer to jump to the original note

## Configuration

| Setting | Default | Description |
|---|---|---|
| Top-K | 5 | Number of knowledge chunks to reference per answer |
| Max chunk length | 1500 | Maximum characters per chunk |
| History turns | 10 | Number of conversation turns to retain as context |
| Temperature | 0.3 | LLM temperature (lower = more deterministic) |
| Max tokens | 4096 | Maximum output length |

## Data storage

All index data is stored **inside the vault** for portability:

```
.obsidian/plugins/vault-rag/
├── data/
│   └── index/
│       ├── meta.json        # Index metadata
│       ├── chunks.json      # Text chunks + metadata
│       └── vectors.bin      # Embedding vectors (Float32 binary)
├── main.js
└── manifest.json
```

Move or backup your vault → your index moves with it. No external database needed.

## Development

```bash
# Watch mode (auto-rebuild on changes)
npm run dev

# Production build
npm run build
```

## Tech stack

- TypeScript + Obsidian Plugin API
- esbuild for bundling
- Cosine similarity vector search (brute-force, optimized for <50K chunks)
- Native `fetch` + `ReadableStream` for SSE streaming
- Obsidian `requestUrl` for embedding API calls

## License

MIT
