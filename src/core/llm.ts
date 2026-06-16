// ============================================================
//  LLM Provider — Unified interface with streaming support
// ============================================================

import { LLMConfig, ChatMessage } from '../types';

export interface LLMProvider {
  chat(messages: ChatMessage[], onToken: (token: string) => void): Promise<string>;
  readonly name: string;
}

export function createLLMProvider(config: LLMConfig): LLMProvider {
  // All providers use OpenAI-compatible chat completion API
  return new OpenAICompatibleLLM(config);
}

class OpenAICompatibleLLM implements LLMProvider {
  readonly name: string;

  constructor(private config: LLMConfig) {
    const providerNames: Record<string, string> = {
      kimi: 'Kimi',
      minimax: 'MiniMax',
      mimo: 'MiMo',
      deepseek: 'DeepSeek',
      qwen: '通义千问',
      ollama: 'Ollama',
      openai: 'OpenAI',
      custom: '自定义',
    };
    this.name = providerNames[config.providerId] || config.providerId;
  }

  /**
   * Send a chat completion request with streaming.
   * Uses native fetch with ReadableStream for SSE parsing.
   */
  async chat(messages: ChatMessage[], onToken: (token: string) => void): Promise<string> {
    const url = `${this.config.endpoint}/chat/completions`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.config.apiKey) {
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    }

    const body = JSON.stringify({
      model: this.config.model,
      messages: messages.map(m => ({ role: m.role, content: m.content })),
      temperature: this.config.temperature,
      max_tokens: this.config.maxTokens,
      stream: true,
    });

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`LLM API error (${response.status}): ${errorText}`);
    }

    if (!response.body) {
      throw new Error('LLM API returned no response body');
    }

    // Parse SSE stream
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullText = '';
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // Keep incomplete line in buffer

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;

        const data = trimmed.slice(6);
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data);
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            fullText += delta;
            onToken(delta);
          }
        } catch {
          // Skip malformed JSON chunks
        }
      }
    }

    return fullText;
  }
}

// ============================================================
//  Prompt Builder — Assemble context into LLM prompt
// ============================================================

import { Chunk, SourceReference } from '../types';

export function buildQAPrompt(
  question: string,
  sources: SourceReference[],
  folderName: string
): string {
  const contextParts = sources.map((s, i) => {
    const heading = s.heading || '(文档开头)';
    return `[资料${i + 1}] 来源: ${s.filePath} > ${heading}\n${s.text}`;
  });

  return `你是一个知识库问答助手。请基于以下来自「${folderName}」文件夹的参考资料回答用户问题。

规则：
1. 只基于提供的参考资料回答，不要编造内容
2. 如果参考资料不足以回答，明确说明"根据现有资料无法回答此问题"
3. 在关键陈述后用 [资料N] 标注来源

参考资料：
${contextParts.join('\n\n')}

用户问题：${question}`;
}
