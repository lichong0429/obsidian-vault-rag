// ============================================================
//  Chat View — Sidebar Q&A Interface
// ============================================================

import { ItemView, WorkspaceLeaf, setIcon } from 'obsidian';
import VaultRAGPlugin from '../main';
import { ChatMessage, SourceReference } from '../types';

export const VIEW_TYPE_CHAT = 'vault-rag-chat';

export class ChatView extends ItemView {
  private plugin: VaultRAGPlugin;
  private messages: ChatMessage[] = [];
  private currentFolder: string = '/';
  private chatContainer: HTMLElement | null = null;
  private inputEl: HTMLTextAreaElement | null = null;
  private isGenerating = false;

  constructor(leaf: WorkspaceLeaf, plugin: VaultRAGPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string { return VIEW_TYPE_CHAT; }
  getDisplayText(): string { return 'VaultRAG 知识库问答'; }
  getIcon(): string { return 'message-circle'; }

  async onOpen() {
    const container = this.containerEl.children[1];
    container.empty();
    container.addClass('vault-rag-container');

    // ── Styles ──
    const style = container.createEl('style');
    style.textContent = `
      .vault-rag-container { padding: 8px; display: flex; flex-direction: column; height: 100%; }
      .vr-header { display: flex; align-items: center; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--background-modifier-border); margin-bottom: 8px; }
      .vr-header select { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; padding: 4px 8px; border-radius: 4px; background: var(--background-secondary); border: 1px solid var(--background-modifier-border); color: var(--text-normal); font-size: 12px; }
      .vr-index-btn { flex-shrink: 0; padding: 4px 12px; border-radius: 4px; background: var(--interactive-accent); color: var(--text-on-accent); border: none; cursor: pointer; font-size: 12px; white-space: nowrap; }
      .vr-index-btn:hover { opacity: 0.9; }
      .vr-status { font-size: 11px; color: var(--text-muted); padding: 4px 0; }
      .vr-chat { flex: 1; overflow-y: auto; padding: 4px 0; }
      .vr-msg { margin: 8px 0; padding: 10px 12px; border-radius: 8px; font-size: 13px; line-height: 1.6; }
      .vr-msg-user { background: var(--interactive-accent); color: var(--text-on-accent); margin-left: 24px; }
      .vr-msg-assistant { background: var(--background-secondary); margin-right: 24px; }
      .vr-msg-assistant p { margin: 4px 0; }
      .vr-sources { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--background-modifier-border); }
      .vr-source-item { font-size: 11px; color: var(--text-muted); padding: 2px 0; cursor: pointer; }
      .vr-source-item:hover { color: var(--text-accent); }
      .vr-source-score { opacity: 0.6; }
      .vr-input-area { display: flex; gap: 8px; padding-top: 8px; border-top: 1px solid var(--background-modifier-border); }
      .vr-input-area textarea { flex: 1; resize: none; padding: 8px; border-radius: 6px; border: 1px solid var(--background-modifier-border); background: var(--background-primary); color: var(--text-normal); font-size: 13px; min-height: 42px; max-height: 120px; font-family: inherit; }
      .vr-send-btn { padding: 8px 16px; border-radius: 6px; background: var(--interactive-accent); color: var(--text-on-accent); border: none; cursor: pointer; font-size: 13px; font-weight: 500; }
      .vr-send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .vr-send-btn:hover:not(:disabled) { opacity: 0.9; }
      .vr-thinking { display: inline-block; }
      .vr-thinking::after { content: '...'; animation: vr-dots 1.2s infinite; }
      @keyframes vr-dots { 0%,20% { content: '.'; } 40% { content: '..'; } 60%,100% { content: '...'; } }
    `;

    // ── Header: Folder selector + Index button ──
    const header = container.createDiv({ cls: 'vr-header' });

    const folderSelect = header.createEl('select');
    this.populateFolderSelect(folderSelect);
    folderSelect.addEventListener('change', () => {
      this.currentFolder = folderSelect.value;
    });

    const indexBtn = header.createEl('button', { cls: 'vr-index-btn', text: '索引' });
    indexBtn.addEventListener('click', () => this.onIndexClick(indexBtn));

    // ── Status bar ──
    const status = container.createDiv({ cls: 'vr-status' });
    this.updateStatus(status);

    // ── Chat messages area ──
    this.chatContainer = container.createDiv({ cls: 'vr-chat' });

    // ── Input area ──
    const inputArea = container.createDiv({ cls: 'vr-input-area' });

    this.inputEl = inputArea.createEl('textarea', {
      attr: { placeholder: '输入问题... (Shift+Enter 换行)', rows: '1' },
    });

    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.onSend();
      }
    });

    // Auto-resize textarea
    this.inputEl.addEventListener('input', () => {
      if (this.inputEl) {
        this.inputEl.style.height = 'auto';
        this.inputEl.style.height = Math.min(this.inputEl.scrollHeight, 120) + 'px';
      }
    });

    const sendBtn = inputArea.createEl('button', { cls: 'vr-send-btn', text: '发送' });
    sendBtn.addEventListener('click', () => this.onSend());
  }

  async onClose() {
    // Cleanup if needed
  }

  // ═══════════════════════════════════════════
  //  Folder Select
  // ═══════════════════════════════════════════

  private populateFolderSelect(select: HTMLSelectElement) {
    select.empty();

    // "All folders" option
    const allOpt = select.createEl('option', { text: '全部文件夹', value: '/' });

    // Get folders from vault
    const folders = this.plugin.getAllFolders();
    for (const folder of folders) {
      select.createEl('option', { text: folder, value: folder });
    }

    select.value = this.currentFolder;
  }

  // ═══════════════════════════════════════════
  //  Index Button
  // ═══════════════════════════════════════════

  private async onIndexClick(btn: HTMLButtonElement) {
    if (this.isGenerating) return;

    btn.disabled = true;
    btn.textContent = '索引中...';

    try {
      const folders = this.currentFolder === '/'
        ? this.plugin.settings.indexedFolders.length > 0
          ? this.plugin.settings.indexedFolders
          : this.plugin.getAllFolders()
        : [this.currentFolder];

      await this.plugin.indexFolders(folders, (current, total, file) => {
        btn.textContent = `${current}/${total}`;
      });

      btn.textContent = '完成!';
      setTimeout(() => {
        btn.textContent = '索引';
        btn.disabled = false;
      }, 1500);

      // Update status
      const status = this.containerEl.querySelector('.vr-status');
      if (status) this.updateStatus(status as HTMLElement);
    } catch (e) {
      btn.textContent = '失败';
      console.error('[VaultRAG] Indexing failed:', e);
      setTimeout(() => {
        btn.textContent = '索引';
        btn.disabled = false;
      }, 2000);
    }
  }

  // ═══════════════════════════════════════════
  //  Status
  // ═══════════════════════════════════════════

  private updateStatus(el: HTMLElement) {
    const total = this.plugin.vectorStore.totalChunks;
    const meta = this.plugin.vectorStore.metadata;
    if (total > 0 && meta) {
      const folderCount = Object.keys(meta.folders).length;
      const lastTime = meta.lastUpdated
        ? new Date(meta.lastUpdated).toLocaleString('zh-CN')
        : '未知';
      el.textContent = `${total} 个知识片段 | ${folderCount} 个文件夹 | 更新于 ${lastTime}`;
    } else {
      el.textContent = '索引为空 — 点击「索引」按钮开始建立知识库';
    }
  }

  // ═══════════════════════════════════════════
  //  Send Message
  // ═══════════════════════════════════════════

  private async onSend() {
    const question = this.inputEl?.value?.trim();
    if (!question || this.isGenerating) return;

    this.isGenerating = true;
    this.inputEl!.value = '';
    if (this.inputEl) this.inputEl.style.height = 'auto';

    // Add user message
    const userMsg: ChatMessage = {
      role: 'user',
      content: question,
      timestamp: Date.now(),
    };
    this.messages.push(userMsg);
    this.renderMessage(userMsg);

    // Add thinking indicator
    const thinkingEl = this.addThinkingMessage();

    try {
      // Get conversation history (excluding system messages)
      const history = this.messages.filter(m => m.role !== 'system');

      // Ask the plugin
      const result = await this.plugin.ask(
        question,
        this.currentFolder,
        history.slice(0, -1), // Exclude the current question from history
        (token) => {
          // Streaming callback: update the assistant message in real-time
          this.updateStreamingMessage(token);
        }
      );

      // Remove thinking indicator
      thinkingEl.remove();

      // Add assistant message
      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content: result.answer,
        sources: result.sources,
        timestamp: Date.now(),
      };
      this.messages.push(assistantMsg);

      // Re-render the last message (final version with sources)
      this.renderMessage(assistantMsg, true);

    } catch (e: any) {
      thinkingEl.remove();
      const errorMsg: ChatMessage = {
        role: 'assistant',
        content: `出错了: ${e.message || '未知错误'}\n\n请检查模型API配置是否正确。`,
        timestamp: Date.now(),
      };
      this.messages.push(errorMsg);
      this.renderMessage(errorMsg);
    }

    this.isGenerating = false;
  }

  // ═══════════════════════════════════════════
  //  Render Messages
  // ═══════════════════════════════════════════

  private renderMessage(msg: ChatMessage, isFinal: boolean = false) {
    if (!this.chatContainer) return;

    const div = this.chatContainer.createDiv({
      cls: `vr-msg vr-msg-${msg.role}`,
    });

    // Render content (simple markdown-like rendering)
    const contentDiv = div.createDiv();
    this.renderSimpleMarkdown(contentDiv, msg.content);

    // Render sources if present
    if (msg.sources && msg.sources.length > 0 && isFinal) {
      const sourcesDiv = div.createDiv({ cls: 'vr-sources' });
      sourcesDiv.createEl('div', {
        text: `参考来源 (${msg.sources.length})`,
        attr: { style: 'font-size: 12px; font-weight: 500; margin-bottom: 4px;' },
      });

      for (const source of msg.sources) {
        const item = sourcesDiv.createDiv({ cls: 'vr-source-item' });
        const scoreStr = (source.score * 100).toFixed(0);
        item.innerHTML = `<span class="vr-source-score">[${scoreStr}%]</span> ${this.escapeHtml(source.filePath)}<br><small>${this.escapeHtml(source.heading)}</small>`;

        // Click to open note
        item.addEventListener('click', () => {
          this.app.workspace.openLinkText(source.filePath, '', false);
        });
      }
    }

    // Scroll to bottom
    this.chatContainer.scrollTop = this.chatContainer.scrollHeight;
  }

  private streamingDiv: HTMLElement | null = null;
  private streamingContent: string = '';

  private updateStreamingMessage(token: string) {
    if (!this.chatContainer) return;

    if (!this.streamingDiv) {
      // Create the streaming message div
      this.streamingDiv = this.chatContainer.createDiv({ cls: 'vr-msg vr-msg-assistant' });
      this.streamingContent = '';
    }

    this.streamingContent += token;

    // Re-render content
    this.streamingDiv.empty();
    this.renderSimpleMarkdown(this.streamingDiv, this.streamingContent);

    // Scroll to bottom
    this.chatContainer.scrollTop = this.chatContainer.scrollHeight;
  }

  private addThinkingMessage(): HTMLElement {
    if (!this.chatContainer) return document.createElement('div');

    const div = this.chatContainer.createDiv({ cls: 'vr-msg vr-msg-assistant' });
    div.createSpan({ cls: 'vr-thinking', text: '思考中' });

    this.chatContainer.scrollTop = this.chatContainer.scrollHeight;

    // Clean up streaming state
    this.streamingDiv = null;
    this.streamingContent = '';

    return div;
  }

  // ═══════════════════════════════════════════
  //  Simple Markdown Renderer
  // ═══════════════════════════════════════════

  private renderSimpleMarkdown(container: HTMLElement, text: string) {
    const lines = text.split('\n');
    let inCodeBlock = false;
    let codeContent: string[] = [];

    for (const line of lines) {
      if (line.startsWith('```')) {
        if (inCodeBlock) {
          // End code block
          const pre = container.createEl('pre');
          const code = pre.createEl('code');
          code.textContent = codeContent.join('\n');
          pre.style.cssText = 'background: var(--background-primary-alt); padding: 8px; border-radius: 4px; overflow-x: auto; font-size: 12px; margin: 4px 0;';
          codeContent = [];
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
        }
        continue;
      }

      if (inCodeBlock) {
        codeContent.push(line);
        continue;
      }

      if (line.startsWith('### ')) {
        container.createEl('h4', { text: line.slice(4) });
      } else if (line.startsWith('## ')) {
        container.createEl('h3', { text: line.slice(3) });
      } else if (line.startsWith('# ')) {
        container.createEl('h2', { text: line.slice(2) });
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        container.createEl('div', { text: '• ' + line.slice(2) });
      } else if (/^\d+\.\s/.test(line)) {
        container.createEl('div', { text: line });
      } else if (line.trim() === '') {
        container.createEl('br');
      } else {
        // Regular paragraph — handle bold/italic inline
        const p = container.createEl('p', { attr: { style: 'margin: 2px 0;' } });
        this.renderInlineFormatting(p, line);
      }
    }

    // Flush unclosed code block
    if (inCodeBlock && codeContent.length > 0) {
      const pre = container.createEl('pre');
      const code = pre.createEl('code');
      code.textContent = codeContent.join('\n');
    }
  }

  private renderInlineFormatting(container: HTMLElement, text: string) {
    // Simple bold (**text**) and inline code (`code`)
    const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**')) {
        container.createEl('strong', { text: part.slice(2, -2) });
      } else if (part.startsWith('`') && part.endsWith('`')) {
        const code = container.createEl('code', { text: part.slice(1, -1) });
        code.style.cssText = 'background: var(--background-primary-alt); padding: 1px 4px; border-radius: 3px; font-size: 12px;';
      } else {
        container.appendText(part);
      }
    }
  }

  private escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
}
