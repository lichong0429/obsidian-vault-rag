// ============================================================
//  VaultRAG — Main Plugin Entry
// ============================================================

import { Plugin, TFile, TFolder, Notice } from 'obsidian';
import { VaultRAGSettings, DEFAULT_SETTINGS, Chunk, IndexMeta, Conversation, ChatMessage, SourceReference } from './types';
import { chunkMarkdown } from './core/chunker';
import { createEmbeddingProvider, EmbeddingProvider } from './core/embedding';
import { VectorStore } from './core/vector-store';
import { createLLMProvider, LLMProvider, buildQAPrompt } from './core/llm';
import { ChatView, VIEW_TYPE_CHAT } from './ui/chat-view';
import { VaultRAGSettingTab } from './ui/settings-tab';

export default class VaultRAGPlugin extends Plugin {
  settings: VaultRAGSettings = DEFAULT_SETTINGS;
  vectorStore = new VectorStore();
  private embedder: EmbeddingProvider | null = null;
  private llm: LLMProvider | null = null;

  async onload() {
    await this.loadSettings();
    await this.loadIndex();

    // Register the chat sidebar view
    this.registerView(VIEW_TYPE_CHAT, (leaf) => new ChatView(leaf, this));

    // Add sidebar icon
    this.addRibbonIcon('message-circle', 'VaultRAG 知识库问答', () => {
      this.activateChatView();
    });

    // Add settings tab
    this.addSettingTab(new VaultRAGSettingTab(this.app, this));

    // Watch for file changes (incremental indexing)
    this.registerEvent(
      this.app.vault.on('modify', (file) => {
        if (file instanceof TFile && file.extension === 'md') {
          this.onFileModified(file);
        }
      })
    );

    this.registerEvent(
      this.app.vault.on('delete', (file) => {
        if (file instanceof TFile && file.extension === 'md') {
          this.vectorStore.removeFile(file.path);
          this.saveIndex();
        }
      })
    );

    this.registerEvent(
      this.app.vault.on('rename', (file, oldPath) => {
        if (file instanceof TFile && file.extension === 'md') {
          this.vectorStore.renameFile(oldPath, file.path);
          this.saveIndex();
        }
      })
    );

    // Command: index folder
    this.addCommand({
      id: 'index-folder',
      name: '索引当前文件夹',
      callback: () => this.indexCurrentFolder(),
    });

    // Command: ask question
    this.addCommand({
      id: 'ask-question',
      name: '对知识库提问',
      callback: () => this.activateChatView(),
    });
  }

  onunload() {
    this.saveIndex();
  }

  // ═══════════════════════════════════════════
  //  Settings
  // ═══════════════════════════════════════════

  async loadSettings() {
    const data = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  // ═══════════════════════════════════════════
  //  Index Persistence
  // ═══════════════════════════════════════════

  private getIndexDir(): string {
    return `${this.manifest.dir}/data/index`;
  }

  async loadIndex(): Promise<void> {
    const dir = this.getIndexDir();
    try {
      const metaStr = await this.app.vault.adapter.read(`${dir}/meta.json`);
      const chunksStr = await this.app.vault.adapter.read(`${dir}/chunks.json`);

      const meta: IndexMeta = JSON.parse(metaStr);
      const chunks: Chunk[] = JSON.parse(chunksStr);

      // Load vectors (binary Float32Array)
      let vectors: number[][] = [];
      try {
        const vecBuffer = await this.app.vault.adapter.readBinary(`${dir}/vectors.bin`);
        const float32 = new Float32Array(vecBuffer);
        const dim = meta.dimension;
        for (let i = 0; i < float32.length; i += dim) {
          vectors.push(Array.from(float32.slice(i, i + dim)));
        }
      } catch {
        // Vectors file might not exist yet
        console.warn('[VaultRAG] No vectors.bin found, index may be empty');
      }

      if (vectors.length === chunks.length) {
        this.vectorStore.load(chunks, vectors, meta);
        console.log(`[VaultRAG] Loaded index: ${chunks.length} chunks from ${Object.keys(meta.folders).length} folders`);
      } else {
        console.warn(`[VaultRAG] Vector/chunk count mismatch, re-indexing needed`);
      }
    } catch {
      console.log('[VaultRAG] No existing index found, starting fresh');
    }
  }

  async saveIndex(): Promise<void> {
    const dir = this.getIndexDir();
    await this.app.vault.adapter.mkdir(dir);

    // Save meta
    const meta = this.vectorStore.metadata;
    if (meta) {
      await this.app.vault.adapter.write(`${dir}/meta.json`, JSON.stringify(meta, null, 2));
    }

    // Save chunks
    const chunks = this.vectorStore.getAllChunks();
    await this.app.vault.adapter.write(`${dir}/chunks.json`, JSON.stringify(chunks));

    // Save vectors as binary Float32Array
    const vectors = this.vectorStore.getAllVectors();
    if (vectors.length > 0) {
      const dim = vectors[0].length;
      const flat = new Float32Array(vectors.length * dim);
      for (let i = 0; i < vectors.length; i++) {
        flat.set(vectors[i], i * dim);
      }
      await this.app.vault.adapter.writeBinary(`${dir}/vectors.bin`, flat.buffer as ArrayBuffer);
    }

    // Update settings
    this.settings.totalChunks = chunks.length;
    this.settings.lastIndexedAt = new Date().toISOString();
    await this.saveSettings();
  }

  // ═══════════════════════════════════════════
  //  Indexing Pipeline
  // ═══════════════════════════════════════════

  getEmbedder(): EmbeddingProvider {
    if (!this.embedder) {
      this.embedder = createEmbeddingProvider(this.settings.embedding);
    }
    return this.embedder;
  }

  resetEmbedder(): void {
    this.embedder = null;
  }

  getLLM(): LLMProvider {
    if (!this.llm) {
      this.llm = createLLMProvider(this.settings.llm);
    }
    return this.llm;
  }

  resetLLM(): void {
    this.llm = null;
  }

  /**
   * Index all markdown files in specified folders
   */
  async indexFolders(
    folders: string[],
    onProgress?: (current: number, total: number, file: string) => void
  ): Promise<void> {
    const embedder = this.getEmbedder();
    const files: TFile[] = [];

    // Collect all markdown files from specified folders
    for (const folder of folders) {
      const abstractFile = this.app.vault.getAbstractFileByPath(folder);
      if (abstractFile instanceof TFolder) {
        const mdFiles = abstractFile.children.filter(
          (f): f is TFile => f instanceof TFile && f.extension === 'md'
        );
        files.push(...mdFiles);

        // Also collect from subfolders recursively
        this.collectMDFiles(abstractFile, files);
      }
    }

    // Deduplicate
    const uniqueFiles = [...new Map(files.map(f => [f.path, f])).values()];
    let indexed = 0;

    for (const file of uniqueFiles) {
      try {
        await this.indexFile(file, embedder);
        indexed++;
        onProgress?.(indexed, uniqueFiles.length, file.path);
      } catch (e) {
        console.error(`[VaultRAG] Failed to index ${file.path}:`, e);
      }
    }

    // Update metadata
    this.vectorStore.updateMeta({
      embeddingModel: this.settings.embedding.model,
      embeddingProvider: this.settings.embedding.providerId,
      dimension: embedder.dimension,
    });

    await this.saveIndex();
    new Notice(`VaultRAG: 索引完成，共 ${indexed} 篇笔记，${this.vectorStore.totalChunks} 个知识片段`);
  }

  /**
   * Index a single file
   */
  async indexFile(file: TFile, embedder?: EmbeddingProvider): Promise<void> {
    const emb = embedder || this.getEmbedder();
    const content = await this.app.vault.read(file);

    // Chunk the markdown
    const startId = this.vectorStore.totalChunks;
    const chunks = chunkMarkdown(content, file.path, this.settings.maxChunkLength, startId);

    if (chunks.length === 0) return;

    // Generate embeddings
    const texts = chunks.map(c => c.text);
    const vectors = await emb.embed(texts);

    // Store
    this.vectorStore.upsertFile(file.path, chunks, vectors);
  }

  /**
   * Handle file modification (incremental re-index)
   */
  private async onFileModified(file: TFile): Promise<void> {
    // Check if file is in an indexed folder
    const inIndexedFolder = this.settings.indexedFolders.some(folder =>
      file.path.startsWith(folder + '/') || file.path.startsWith(folder)
    );

    if (!inIndexedFolder) return;

    try {
      await this.indexFile(file);
      await this.saveIndex();
    } catch (e) {
      console.error(`[VaultRAG] Incremental index failed for ${file.path}:`, e);
    }
  }

  /**
   * Index the folder of the currently active file
   */
  private async indexCurrentFolder(): Promise<void> {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) {
      new Notice('请先打开一个文件');
      return;
    }

    const folder = activeFile.parent;
    if (!folder) {
      new Notice('当前文件不在文件夹中');
      return;
    }

    new Notice(`VaultRAG: 正在索引 ${folder.path} ...`);
    await this.indexFolders([folder.path]);
  }

  // ═══════════════════════════════════════════
  //  Query Pipeline
  // ═══════════════════════════════════════════

  /**
   * Ask a question against the knowledge base
   */
  async ask(
    question: string,
    folderFilter: string,
    history: ChatMessage[] = [],
    onToken?: (token: string) => void
  ): Promise<{ answer: string; sources: SourceReference[] }> {
    const embedder = this.getEmbedder();
    const llm = this.getLLM();

    // 1. Embed the question
    const [queryVec] = await embedder.embed([question]);

    // 2. Search for relevant chunks
    const results = this.vectorStore.search(queryVec, this.settings.topK, folderFilter);

    if (results.length === 0) {
      return {
        answer: '在指定文件夹中没有找到相关内容。请尝试换个问法，或扩大搜索范围。',
        sources: [],
      };
    }

    // 3. Build source references
    const sources: SourceReference[] = results.map(r => ({
      filePath: r.chunk.filePath,
      heading: r.chunk.heading,
      text: r.chunk.text,
      score: r.score,
    }));

    // 4. Build prompt
    const folderName = folderFilter === '/' ? '整个知识库' : folderFilter;
    const systemPrompt = buildQAPrompt(question, sources, folderName);

    // 5. Compose messages
    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt, timestamp: Date.now() },
      ...history.slice(-this.settings.maxHistoryTurns * 2),
      { role: 'user', content: question, timestamp: Date.now() },
    ];

    // 6. Call LLM with streaming
    const noop = () => {};
    const answer = await llm.chat(messages, onToken || noop);

    return { answer, sources };
  }

  // ═══════════════════════════════════════════
  //  UI Helpers
  // ═══════════════════════════════════════════

  async activateChatView(): Promise<void> {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_CHAT)[0];

    if (!leaf) {
      const rightLeaf = workspace.getRightLeaf(false);
      if (rightLeaf) {
        await rightLeaf.setViewState({ type: VIEW_TYPE_CHAT, active: true });
        leaf = rightLeaf;
      }
    }

    if (leaf) {
      workspace.revealLeaf(leaf);
    }
  }

  /**
   * Get all top-level folders in the vault
   */
  getAllFolders(): string[] {
    const folders: string[] = [];
    this.app.vault.getAllLoadedFiles().forEach(f => {
      if (f instanceof TFolder && f.path !== '/') {
        folders.push(f.path);
      }
    });
    return folders.sort();
  }

  /**
   * Recursively collect markdown files from a folder
   */
  private collectMDFiles(folder: TFolder, result: TFile[]): void {
    for (const child of folder.children) {
      if (child instanceof TFolder) {
        this.collectMDFiles(child, result);
      } else if (child instanceof TFile && child.extension === 'md') {
        if (!result.find(f => f.path === child.path)) {
          result.push(child);
        }
      }
    }
  }
}
