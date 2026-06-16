// ============================================================
//  Embedding Provider — Unified interface for all providers
// ============================================================

import { EmbeddingConfig } from '../types';
import { requestUrl } from 'obsidian';

export interface EmbeddingProvider {
  embed(texts: string[]): Promise<number[][]>;
  readonly dimension: number;
  readonly name: string;
}

export function createEmbeddingProvider(config: EmbeddingConfig): EmbeddingProvider {
  switch (config.providerId) {
    case 'qwen':
      return new QwenEmbeddingProvider(config);
    case 'ollama':
      return new OllamaEmbeddingProvider(config);
    case 'siliconflow':
      return new SiliconFlowEmbeddingProvider(config);
    case 'openai':
      return new OpenAIEmbeddingProvider(config);
    case 'custom':
      return new CustomEmbeddingProvider(config);
    default:
      throw new Error(`Unknown embedding provider: ${config.providerId}`);
  }
}

// ─────────────────────────────────────────────
//  Base: OpenAI-compatible embedding (most providers use this format)
// ─────────────────────────────────────────────

class OpenAICompatibleEmbedding implements EmbeddingProvider {
  readonly dimension: number;
  readonly name: string;

  constructor(
    protected config: EmbeddingConfig,
    name: string,
    dimension: number
  ) {
    this.name = name;
    this.dimension = dimension;
  }

  async embed(texts: string[]): Promise<number[][]> {
    // Batch in groups of 20 (most APIs limit batch size)
    const results: number[][] = [];
    const batchSize = 20;

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const embeddings = await this.embedBatch(batch);
      results.push(...embeddings);
    }

    return results;
  }

  protected async embedBatch(texts: string[]): Promise<number[][]> {
    const url = `${this.config.endpoint}/embeddings`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.config.apiKey) {
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    }

    const body = JSON.stringify({
      model: this.config.model,
      input: texts,
    });

    const response = await requestUrl({
      url,
      method: 'POST',
      headers,
      body,
    });

    if (response.status !== 200) {
      throw new Error(`Embedding API error: ${response.status} ${response.text}`);
    }

    const data = response.json;
    return data.data.map((item: any) => item.embedding);
  }
}

// ─────────────────────────────────────────────
//  通义千问 (百炼) — OpenAI compatible
// ─────────────────────────────────────────────

class QwenEmbeddingProvider extends OpenAICompatibleEmbedding {
  constructor(config: EmbeddingConfig) {
    super(config, '通义千问', config.model === 'text-embedding-v3' ? 1024 : 1536);
  }
}

// ─────────────────────────────────────────────
//  硅基流动 — OpenAI compatible
// ─────────────────────────────────────────────

class SiliconFlowEmbeddingProvider extends OpenAICompatibleEmbedding {
  constructor(config: EmbeddingConfig) {
    super(config, '硅基流动', 1024);
  }
}

// ─────────────────────────────────────────────
//  OpenAI
// ─────────────────────────────────────────────

class OpenAIEmbeddingProvider extends OpenAICompatibleEmbedding {
  constructor(config: EmbeddingConfig) {
    const dim = config.model.includes('large') ? 3072 : 1536;
    super(config, 'OpenAI', dim);
  }
}

// ─────────────────────────────────────────────
//  Ollama — Different API format
// ─────────────────────────────────────────────

class OllamaEmbeddingProvider implements EmbeddingProvider {
  readonly dimension: number;
  readonly name = 'Ollama';

  constructor(private config: EmbeddingConfig) {
    // Detect dimension from model name
    if (config.model.includes('bge-m3')) this.dimension = 1024;
    else if (config.model.includes('bge-small')) this.dimension = 512;
    else if (config.model.includes('bge-large')) this.dimension = 1024;
    else if (config.model.includes('nomic')) this.dimension = 768;
    else this.dimension = config.dimension || 1024;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const url = `${this.config.endpoint}/api/embed`;
    const results: number[][] = [];

    // Ollama supports batch embedding
    const batchSize = 50;
    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);

      const response = await requestUrl({
        url,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.config.model,
          input: batch,
        }),
      });

      if (response.status !== 200) {
        throw new Error(`Ollama embedding error: ${response.status} ${response.text}`);
      }

      const data = response.json;
      if (data.embeddings) {
        results.push(...data.embeddings);
      }
    }

    return results;
  }
}

// ─────────────────────────────────────────────
//  Custom — User-defined endpoint
// ─────────────────────────────────────────────

class CustomEmbeddingProvider implements EmbeddingProvider {
  readonly dimension: number;
  readonly name = '自定义';

  constructor(private config: EmbeddingConfig) {
    this.dimension = config.dimension || 1024;
  }

  async embed(texts: string[]): Promise<number[][]> {
    // Try OpenAI-compatible format first
    const url = `${this.config.endpoint}/embeddings`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.config.apiKey) {
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    }

    const results: number[][] = [];
    const batchSize = 20;

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);

      const response = await requestUrl({
        url,
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: this.config.model,
          input: batch,
        }),
      });

      if (response.status !== 200) {
        throw new Error(`Custom embedding error: ${response.status} ${response.text}`);
      }

      const data = response.json;
      const embeddings = data.data
        ? data.data.map((item: any) => item.embedding)
        : data.embeddings || [];
      results.push(...embeddings);
    }

    return results;
  }
}
