// ============================================================
//  Markdown Parser & Semantic Chunker
// ============================================================

import { Chunk } from '../types';

interface MDHeading {
  level: number;
  text: string;
  lineIndex: number;
  charStart: number;
}

interface MDSection {
  headings: MDHeading[];  // heading stack
  content: string;
  charStart: number;
  charEnd: number;
}

/**
 * Parse markdown into hierarchical sections based on headings.
 */
export function parseMarkdown(content: string): MDSection[] {
  const lines = content.split('\n');
  const sections: MDSection[] = [];
  let currentHeadings: MDHeading[] = [];
  let currentContent: string[] = [];
  let sectionCharStart = 0;
  let charOffset = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headingMatch = line.match(/^(#{1,6})\s+(.+)/);

    if (headingMatch) {
      // Save previous section if it has content
      const text = currentContent.join('\n').trim();
      if (text.length > 0) {
        sections.push({
          headings: [...currentHeadings],
          content: text,
          charStart: sectionCharStart,
          charEnd: charOffset,
        });
      }

      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();

      // Pop headings that are same level or deeper
      currentHeadings = currentHeadings.filter(h => h.level < level);
      currentHeadings.push({
        level,
        text: headingText,
        lineIndex: i,
        charStart: charOffset,
      });

      currentContent = [];
      sectionCharStart = charOffset + line.length + 1; // after heading line
    } else {
      currentContent.push(line);
    }

    charOffset += line.length + 1; // +1 for newline
  }

  // Don't forget the last section
  const lastText = currentContent.join('\n').trim();
  if (lastText.length > 0) {
    sections.push({
      headings: [...currentHeadings],
      content: lastText,
      charStart: sectionCharStart,
      charEnd: charOffset,
    });
  }

  return sections;
}

/**
 * Build heading breadcrumb string
 */
function buildBreadcrumb(headings: MDHeading[]): string {
  return headings.map(h => `${'#'.repeat(h.level)} ${h.text}`).join(' > ');
}

/**
 * Get the folder path from a file path
 */
function getFolder(filePath: string): string {
  const parts = filePath.split('/');
  if (parts.length <= 1) return '/';
  return '/' + parts.slice(0, -1).join('/');
}

/**
 * Split markdown content into chunks based on heading hierarchy.
 * Respects maxChunkLength by further splitting long sections at paragraph boundaries.
 */
export function chunkMarkdown(
  content: string,
  filePath: string,
  maxChunkLength: number = 1500,
  startId: number = 0
): Chunk[] {
  const sections = parseMarkdown(content);
  const chunks: Chunk[] = [];
  let id = startId;

  for (const section of sections) {
    const heading = buildBreadcrumb(section.headings);
    const level = section.headings.length > 0
      ? section.headings[section.headings.length - 1].level
      : 0;
    const folder = getFolder(filePath);

    if (section.content.length <= maxChunkLength) {
      // Section fits in one chunk
      chunks.push({
        id: id++,
        text: section.content,
        filePath,
        heading,
        level,
        charStart: section.charStart,
        charEnd: section.charEnd,
        folder,
      });
    } else {
      // Split long section at paragraph boundaries
      const paragraphs = section.content.split(/\n\s*\n/);
      let buffer = '';
      let bufferStart = section.charStart;

      for (const para of paragraphs) {
        if (buffer.length + para.length + 2 > maxChunkLength && buffer.length > 0) {
          // Flush buffer
          chunks.push({
            id: id++,
            text: buffer.trim(),
            filePath,
            heading,
            level,
            charStart: bufferStart,
            charEnd: bufferStart + buffer.length,
            folder,
          });
          bufferStart += buffer.length + 2;
          buffer = para;
        } else {
          buffer += (buffer ? '\n\n' : '') + para;
        }
      }

      // Flush remaining
      if (buffer.trim().length > 0) {
        chunks.push({
          id: id++,
          text: buffer.trim(),
          filePath,
          heading,
          level,
          charStart: bufferStart,
          charEnd: section.charEnd,
          folder,
        });
      }
    }
  }

  return chunks;
}
