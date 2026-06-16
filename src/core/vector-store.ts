// ============================================================
//  Vector Store — Local storage & cosine similarity search
// ============================================================

import { Chunk, SearchResult, IndexMeta } from '../types';

export class VectorStore {
  private chunks: Chunk[] = [];
  private vectors: number[][] = [];
  private meta: IndexMeta | null = null;

  get totalChunks(): number {
    return this.chunks.length;
  }

  get metadata(): IndexMeta | null {
    return this.meta;
  }

  /**
   * Load index from persisted data
   */
  load(chunks: Chunk[], vectors: number[][], meta: IndexMeta): void {
    this.chunks = chunks;
    this.vectors = vectors;
    this.meta = meta;
  }

  /**
   * Add or update chunks for a specific file.
   * Removes old chunks from the same file, then adds new ones.
   */
  upsertFile(filePath: string, newChunks: Chunk[], newVectors: number[][]): void {
    // Remove old chunks from this file
    const keepIndices: number[] = [];
    for (let i = 0; i < this.chunks.length; i++) {
      if (this.chunks[i].filePath !== filePath) {
        keepIndices.push(i);
      }
    }

    this.chunks = keepIndices.map(i => this.chunks[i]);
    this.vectors = keepIndices.map(i => this.vectors[i]);

    // Add new chunks
    this.chunks.push(...newChunks);
    this.vectors.push(...newVectors);
  }

  /**
   * Remove all chunks for a specific file
   */
  removeFile(filePath: string): void {
    const keepIndices: number[] = [];
    for (let i = 0; i < this.chunks.length; i++) {
      if (this.chunks[i].filePath !== filePath) {
        keepIndices.push(i);
      }
    }

    this.chunks = keepIndices.map(i => this.chunks[i]);
    this.vectors = keepIndices.map(i => this.vectors[i]);
  }

  /**
   * Update a file path (on rename)
   */
  renameFile(oldPath: string, newPath: string): void {
    const newFolder = newPath.includes('/')
      ? '/' + newPath.split('/').slice(0, -1).join('/')
      : '/';

    for (const chunk of this.chunks) {
      if (chunk.filePath === oldPath) {
        chunk.filePath = newPath;
        chunk.folder = newFolder;
      }
    }
  }

  /**
   * Search for the most similar chunks to the query vector.
   * Uses brute-force cosine similarity (fast enough for <50K chunks).
   *
   * @param queryVec - The query embedding vector
   * @param topK - Number of results to return
   * @param folderFilter - Optional folder path to filter by
   */
  search(queryVec: number[], topK: number, folderFilter?: string): SearchResult[] {
    const scores: { index: number; score: number }[] = [];
    const queryNorm = this.norm(queryVec);

    // Normalize folder filter: ensure consistent path format
    const normalizedFilter = folderFilter && folderFilter !== '/'
      ? this.normalizePath(folderFilter)
      : null;

    for (let i = 0; i < this.vectors.length; i++) {
      // Apply folder filter with flexible matching
      if (normalizedFilter) {
        const chunkFolder = this.normalizePath(this.chunks[i].folder);
        const chunkFilePath = this.normalizePath(this.chunks[i].filePath);
        // Match if chunk's folder or file path starts with the filter
        if (!chunkFolder.startsWith(normalizedFilter) &&
            !chunkFilePath.startsWith(normalizedFilter)) {
          continue;
        }
      }

      const score = this.cosineSimilarity(queryVec, this.vectors[i], queryNorm);
      scores.push({ index: i, score });
    }

    // Sort by score descending
    scores.sort((a, b) => b.score - a.score);

    // Return top K
    return scores.slice(0, topK).map(s => ({
      chunk: this.chunks[s.index],
      score: s.score,
    }));
  }

  /**
   * Get all chunks (for persistence)
   */
  getAllChunks(): Chunk[] {
    return [...this.chunks];
  }

  /**
   * Get all vectors (for persistence)
   */
  getAllVectors(): number[][] {
    return [...this.vectors];
  }

  /**
   * Get folder statistics
   */
  getFolderStats(): Record<string, { chunkCount: number; lastIndexed: string }> {
    const stats: Record<string, { chunkCount: number; lastIndexed: string }> = {};
    for (const chunk of this.chunks) {
      if (!stats[chunk.folder]) {
        stats[chunk.folder] = { chunkCount: 0, lastIndexed: new Date().toISOString() };
      }
      stats[chunk.folder].chunkCount++;
    }
    return stats;
  }

  /**
   * Update metadata
   */
  updateMeta(meta: Partial<IndexMeta>): void {
    if (!this.meta) {
      this.meta = {
        version: 1,
        embeddingModel: '',
        embeddingProvider: '',
        dimension: 0,
        totalChunks: 0,
        lastUpdated: '',
        folders: {},
      };
    }
    Object.assign(this.meta, meta);
    this.meta.totalChunks = this.chunks.length;
    this.meta.lastUpdated = new Date().toISOString();
    this.meta.folders = this.getFolderStats();
  }

  // ─── Private helpers ────────────────────────

  /**
   * Normalize a path for consistent comparison:
   * - Remove leading/trailing slashes
   * - Collapse spaces around '/'
   * - Convert to lowercase for case-insensitive matching
   */
  private normalizePath(path: string): string {
    return path
      .replace(/^\/+|\/+$/g, '')           // Remove leading/trailing slashes
      .replace(/\s*\/\s*/g, '/')            // Collapse spaces around /
      .toLowerCase();
  }

  private cosineSimilarity(a: number[], b: number[], normA: number): number {
    if (a.length !== b.length) return 0;

    let dot = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normB += b[i] * b[i];
    }

    normB = Math.sqrt(normB);
    if (normA === 0 || normB === 0) return 0;

    return dot / (normA * normB);
  }

  private norm(vec: number[]): number {
    let sum = 0;
    for (const v of vec) {
      sum += v * v;
    }
    return Math.sqrt(sum);
  }
}
