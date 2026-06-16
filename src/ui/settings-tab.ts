// ============================================================
//  Settings Tab — Model & Index Configuration
// ============================================================

import { App, PluginSettingTab, Setting, Notice } from 'obsidian';
import VaultRAGPlugin from '../main';
import { EMBEDDING_PROVIDERS, LLM_PROVIDERS, PresetProvider } from '../types';

export class VaultRAGSettingTab extends PluginSettingTab {
  plugin: VaultRAGPlugin;

  constructor(app: App, plugin: VaultRAGPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'VaultRAG 设置' });

    // ═══════════════════════════════════════
    //  Embedding Model Settings
    // ═══════════════════════════════════════
    containerEl.createEl('h3', { text: 'Embedding 模型 (向量化)' });

    // Provider selector
    new Setting(containerEl)
      .setName('提供商')
      .addDropdown(dropdown => {
        for (const p of EMBEDDING_PROVIDERS) {
          dropdown.addOption(p.id, p.name);
        }
        dropdown.addOption('custom', '自定义');
        dropdown.setValue(this.plugin.settings.embedding.providerId);
        dropdown.onChange(async (value) => {
          this.plugin.settings.embedding.providerId = value;
          const preset = EMBEDDING_PROVIDERS.find(p => p.id === value);
          if (preset) {
            this.plugin.settings.embedding.endpoint = preset.endpoint;
            this.plugin.settings.embedding.model = preset.defaultModel;
          }
          await this.plugin.saveSettings();
          this.plugin.resetEmbedder();
          this.display(); // Refresh UI
        });
      });

    // Model selector
    const currentEmbPreset = EMBEDDING_PROVIDERS.find(p => p.id === this.plugin.settings.embedding.providerId);
    if (currentEmbPreset) {
      new Setting(containerEl)
        .setName('模型')
        .addDropdown(dropdown => {
          for (const m of currentEmbPreset.models) {
            dropdown.addOption(m.id, m.name);
          }
          dropdown.setValue(this.plugin.settings.embedding.model);
          dropdown.onChange(async (value) => {
            this.plugin.settings.embedding.model = value;
            await this.plugin.saveSettings();
            this.plugin.resetEmbedder();
          });
        });
    }

    // Endpoint
    new Setting(containerEl)
      .setName('端点 URL')
      .addText(text => {
        text.setValue(this.plugin.settings.embedding.endpoint);
        text.onChange(async (value) => {
          this.plugin.settings.embedding.endpoint = value;
          await this.plugin.saveSettings();
          this.plugin.resetEmbedder();
        });
      });

    // API Key
    new Setting(containerEl)
      .setName('API Key')
      .addText(text => {
        text.inputEl.type = 'password';
        text.setValue(this.plugin.settings.embedding.apiKey);
        text.setPlaceholder('输入 API Key');
        text.onChange(async (value) => {
          this.plugin.settings.embedding.apiKey = value;
          await this.plugin.saveSettings();
          this.plugin.resetEmbedder();
        });
      });

    // Test connection button
    new Setting(containerEl)
      .setName('测试连接')
      .addButton(btn => {
        btn.setButtonText('测试');
        btn.onClick(async () => {
          btn.setButtonText('测试中...');
          try {
            const provider = this.plugin.getEmbedder();
            const result = await provider.embed(['测试文本']);
            if (result && result[0] && result[0].length > 0) {
              btn.setButtonText(`成功 (${result[0].length}维)`);
              new Notice('Embedding 连接测试成功!');
            }
          } catch (e: any) {
            btn.setButtonText('失败');
            new Notice(`Embedding 测试失败: ${e.message}`);
          }
          setTimeout(() => btn.setButtonText('测试'), 3000);
        });
      });

    // ═══════════════════════════════════════
    //  LLM Settings
    // ═══════════════════════════════════════
    containerEl.createEl('h3', { text: 'LLM 模型 (生成回答)' });

    // Provider selector
    new Setting(containerEl)
      .setName('提供商')
      .addDropdown(dropdown => {
        for (const p of LLM_PROVIDERS) {
          dropdown.addOption(p.id, p.name);
        }
        dropdown.addOption('custom', '自定义');
        dropdown.setValue(this.plugin.settings.llm.providerId);
        dropdown.onChange(async (value) => {
          this.plugin.settings.llm.providerId = value;
          const preset = LLM_PROVIDERS.find(p => p.id === value);
          if (preset) {
            this.plugin.settings.llm.endpoint = preset.endpoint;
            this.plugin.settings.llm.model = preset.defaultModel;
          }
          await this.plugin.saveSettings();
          this.plugin.resetLLM();
          this.display(); // Refresh UI
        });
      });

    // Model selector
    const currentLLMPreset = LLM_PROVIDERS.find(p => p.id === this.plugin.settings.llm.providerId);
    if (currentLLMPreset) {
      new Setting(containerEl)
        .setName('模型')
        .addDropdown(dropdown => {
          for (const m of currentLLMPreset.models) {
            dropdown.addOption(m.id, m.name);
          }
          dropdown.setValue(this.plugin.settings.llm.model);
          dropdown.onChange(async (value) => {
            this.plugin.settings.llm.model = value;
            await this.plugin.saveSettings();
            this.plugin.resetLLM();
          });
        });
    }

    // Endpoint
    new Setting(containerEl)
      .setName('端点 URL')
      .addText(text => {
        text.setValue(this.plugin.settings.llm.endpoint);
        text.onChange(async (value) => {
          this.plugin.settings.llm.endpoint = value;
          await this.plugin.saveSettings();
          this.plugin.resetLLM();
        });
      });

    // API Key
    new Setting(containerEl)
      .setName('API Key')
      .addText(text => {
        text.inputEl.type = 'password';
        text.setValue(this.plugin.settings.llm.apiKey);
        text.setPlaceholder('输入 API Key');
        text.onChange(async (value) => {
          this.plugin.settings.llm.apiKey = value;
          await this.plugin.saveSettings();
          this.plugin.resetLLM();
        });
      });

    // Temperature
    new Setting(containerEl)
      .setName('温度')
      .setDesc('越低越确定，越高越有创意 (推荐 0.2-0.5)')
      .addSlider(slider => {
        slider.setLimits(0, 1, 0.1);
        slider.setValue(this.plugin.settings.llm.temperature);
        slider.setDynamicTooltip();
        slider.onChange(async (value) => {
          this.plugin.settings.llm.temperature = value;
          await this.plugin.saveSettings();
          this.plugin.resetLLM();
        });
      });

    // Max tokens
    new Setting(containerEl)
      .setName('最大输出长度')
      .addText(text => {
        text.setValue(String(this.plugin.settings.llm.maxTokens));
        text.onChange(async (value) => {
          const num = parseInt(value);
          if (!isNaN(num) && num > 0) {
            this.plugin.settings.llm.maxTokens = num;
            await this.plugin.saveSettings();
            this.plugin.resetLLM();
          }
        });
      });

    // Test LLM connection
    new Setting(containerEl)
      .setName('测试连接')
      .addButton(btn => {
        btn.setButtonText('测试');
        btn.onClick(async () => {
          btn.setButtonText('测试中...');
          try {
            const llm = this.plugin.getLLM();
            let response = '';
            await llm.chat(
              [{ role: 'user', content: '你好，请用一句话回复', timestamp: Date.now() }],
              (token) => { response += token; }
            );
            btn.setButtonText('成功');
            new Notice(`LLM 测试成功: ${response.slice(0, 50)}...`);
          } catch (e: any) {
            btn.setButtonText('失败');
            new Notice(`LLM 测试失败: ${e.message}`);
          }
          setTimeout(() => btn.setButtonText('测试'), 3000);
        });
      });

    // ═══════════════════════════════════════
    //  Advanced Settings
    // ═══════════════════════════════════════
    containerEl.createEl('h3', { text: '高级设置' });

    new Setting(containerEl)
      .setName('Top-K')
      .setDesc('每次回答参考多少个知识片段')
      .addText(text => {
        text.setValue(String(this.plugin.settings.topK));
        text.onChange(async (value) => {
          const num = parseInt(value);
          if (!isNaN(num) && num > 0) {
            this.plugin.settings.topK = num;
            await this.plugin.saveSettings();
          }
        });
      });

    new Setting(containerEl)
      .setName('Chunk 最大长度')
      .setDesc('每个知识片段的最大字符数')
      .addText(text => {
        text.setValue(String(this.plugin.settings.maxChunkLength));
        text.onChange(async (value) => {
          const num = parseInt(value);
          if (!isNaN(num) && num > 100) {
            this.plugin.settings.maxChunkLength = num;
            await this.plugin.saveSettings();
          }
        });
      });

    new Setting(containerEl)
      .setName('对话历史轮数')
      .setDesc('保留多少轮对话作为上下文')
      .addText(text => {
        text.setValue(String(this.plugin.settings.maxHistoryTurns));
        text.onChange(async (value) => {
          const num = parseInt(value);
          if (!isNaN(num) && num > 0) {
            this.plugin.settings.maxHistoryTurns = num;
            await this.plugin.saveSettings();
          }
        });
      });

    // ═══════════════════════════════════════
    //  Index Info
    // ═══════════════════════════════════════
    containerEl.createEl('h3', { text: '索引信息' });

    const meta = this.plugin.vectorStore.metadata;
    if (meta) {
      new Setting(containerEl)
        .setName('知识片段数')
        .setDesc(String(meta.totalChunks));

      new Setting(containerEl)
        .setName('索引文件夹')
        .setDesc(Object.keys(meta.folders).join(', ') || '无');

      new Setting(containerEl)
        .setName('最后更新')
        .setDesc(meta.lastUpdated ? new Date(meta.lastUpdated).toLocaleString('zh-CN') : '从未');

      new Setting(containerEl)
        .setName('Embedding 模型')
        .setDesc(`${meta.embeddingProvider} / ${meta.embeddingModel} (${meta.dimension}维)`);
    } else {
      new Setting(containerEl)
        .setName('索引状态')
        .setDesc('尚未建立索引');
    }
  }
}
