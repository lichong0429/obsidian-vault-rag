# VaultRAG

> 基于 RAG 的 Obsidian 知识库问答插件 —— 选择文件夹提问，AI 精准回答并溯源到原文章节。

[English](README.md) | **中文**

一个为 Obsidian 打造的 **RAG（检索增强生成）** 知识库问答插件。核心理念：**选一个文件夹提问，AI 基于笔记内容精准回答，每句话都能追溯到原文的具体章节。**

## 功能特性

- **文件夹范围问答** —— 选择特定文件夹进行提问，而非整个仓库
- **Markdown 语义分块** —— 按标题层级（H1/H2/H3）拆分笔记，保留语义结构
- **章节级溯源** —— 每个回答都能链接回原文的具体笔记和标题章节
- **流式输出** —— 逐 token 实时输出，打字机效果
- **增量索引** —— 笔记修改、创建或删除时自动重新索引
- **可迁移索引** —— 所有索引数据存储于仓库内部，方便迁移和备份
- **多模型提供商** —— 支持 8 个 LLM 提供商和 5 个向量（Embedding）提供商，全部可自定义配置

## 支持的模型提供商

### LLM（文本生成）

| 优先级 | 提供商 | 默认模型 | API 格式 |
|---|---|---|---|
| 1 | Kimi（月之暗面） | kimi-k2.7-code | OpenAI 兼容 |
| 2 | MiniMax | MiniMax-M3 | OpenAI 兼容 |
| 3 | 小米 MiMo | mimo-v2.5-pro | OpenAI 兼容 |
| 4 | DeepSeek | deepseek-v4-pro | OpenAI 兼容 |
| 5 | 通义千问（阿里云） | qwen3.7-max | OpenAI 兼容 |
| 6 | Ollama（本地） | qwen2.5:14b | Ollama API |
| 7 | OpenAI | gpt-4o | OpenAI API |
| 8 | 自定义 | 用户指定 | OpenAI 兼容 |

### Embedding（向量化）

| 优先级 | 提供商 | 默认模型 | 维度 |
|---|---|---|---|
| 1 | 通义千问（阿里云） | text-embedding-v3 | 1024 |
| 2 | Ollama（本地） | bge-m3 | 1024 |
| 3 | 硅基流动 | BAAI/bge-m3 | 1024 |
| 4 | OpenAI | text-embedding-3-small | 1536 |
| 5 | 自定义 | 用户指定 | 自动检测 |

## 架构

```
文档上传 → Markdown 解析 → 语义分块 → 向量化(Embedding) → 向量存储
                                                                        ↓
用户提问 → 向量化(Embedding) → 向量检索（余弦相似度） → Top-K 知识块
                                                                        ↓
                                        提示词组装 → LLM → 流式回答 + 溯源链接
```

### 工作原理

1. **索引**：点击"索引"按钮后，插件会读取所选文件夹中的所有 `.md` 文件，按标题层级解析并拆分为语义块，通过配置的 Embedding 提供商生成向量，将向量和元数据存储在仓库内部。

2. **查询**：提问时，插件将问题向量化，在向量索引中进行余弦相似度检索（按文件夹过滤），获取 Top-K 个最相关的知识块，将其组装为带有溯源指令的提示词，发送给配置的 LLM 生成流式回答。

3. **溯源**：每个回答附带可点击的引用链接，格式如 `[来源: 笔记名.md > ## 章节 > ### 小节]`，点击可直接跳转到原文的对应位置。

### 分块策略

与固定长度分块不同，VaultRAG 采用 **Markdown 标题感知分块**：

- 每个叶子节点章节（不含子标题的最末级章节）作为一个独立知识块
- 长章节（>1500 字符）按段落边界进一步拆分
- 短章节（<50 字符）与相邻章节合并
- 每个知识块保留：文件路径、标题面包屑、标题层级、字符范围

## 安装

### 手动安装

1. 从 [Releases](../../releases) 下载 `main.js` 和 `manifest.json`
2. 在仓库的 `.obsidian/plugins/` 目录下创建 `vault-rag` 文件夹
3. 将 `main.js` 和 `manifest.json` 复制到该文件夹中
4. 重启 Obsidian → 设置 → 第三方插件 → 启用 **VaultRAG**

### 从源码构建

```bash
git clone https://github.com/lichong0429/obsidian-vault-rag.git
cd obsidian-vault-rag
npm install
npm run build
```

然后将 `main.js` 和 `manifest.json` 复制到仓库的 `.obsidian/plugins/vault-rag/` 目录中。

## 使用方法

1. **配置模型**：进入 设置 → VaultRAG → 配置 Embedding 和 LLM 提供商及 API Key
2. **打开聊天面板**：点击左侧栏的消息图标，或使用 `Ctrl+P` → "VaultRAG: 对知识库提问"
3. **选择文件夹**：在下拉菜单中选择要查询的文件夹
4. **构建索引**：点击"索引"按钮，等待处理完成
5. **提问**：在输入框中输入问题，按回车发送
6. **溯源查看**：点击回答下方的来源链接，可直接跳转到原始笔记

## 配置项

| 设置项 | 默认值 | 说明 |
|---|---|---|
| Top-K | 5 | 每次回答引用的知识块数量 |
| 最大分块长度 | 1500 | 每个知识块的最大字符数 |
| 历史对话轮数 | 10 | 保留的对话上下文轮数 |
| Temperature | 0.3 | LLM 温度参数（越低越确定性） |
| Max Tokens | 4096 | 最大输出长度 |

## 数据存储

所有索引数据存储在**仓库内部**，方便迁移：

```
.obsidian/plugins/vault-rag/
├── data/
│   └── index/
│       ├── meta.json        # 索引元数据
│       ├── chunks.json      # 文本块 + 元数据
│       └── vectors.bin      # 向量数据（Float32 二进制）
├── main.js
└── manifest.json
```

移动或备份仓库时，索引数据会随之迁移，无需额外数据库。

## 开发

```bash
# 监听模式（修改后自动重新构建）
npm run dev

# 生产环境构建
npm run build
```

## 技术栈

- TypeScript + Obsidian Plugin API
- esbuild 打包构建
- 余弦相似度向量检索（暴力搜索，适用于 <50K 知识块场景）
- 原生 `fetch` + `ReadableStream` 实现 SSE 流式输出
- Obsidian `requestUrl` 调用 Embedding API

## 许可证

MIT
