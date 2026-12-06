import { marked, type Token, type Tokens } from 'marked';

export interface WhiteboardImage {
  src: string;
  alt: string;
}

export type WhiteboardLineKind = 'heading' | 'body' | 'bullet' | 'code' | 'quote';

export interface WhiteboardBlock {
  text: string;
  kind: WhiteboardLineKind;
  indent: number;
  imageIndex?: number;
}

export interface WhiteboardLine {
  text: string;
  kind: WhiteboardLineKind;
  indent: number;
  imageIndex?: number;
}

export interface WhiteboardSlide {
  lines: WhiteboardLine[];
  imageIndex?: number;
}

export interface WhiteboardContent {
  title: string;
  noteTitle: string;
  diagram: 'curve' | 'none';
  blocks: WhiteboardBlock[];
  images: WhiteboardImage[];
}

export const LINES_PER_SLIDE = 15;

interface FrontmatterResult {
  title?: string;
  noteTitle?: string;
  diagram?: 'curve' | 'none';
  body: string;
}

function parseFrontmatter(md: string): FrontmatterResult {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return { body: md };
  }

  const rawMeta = match[1];
  const body = md.slice(match[0].length);
  const result: FrontmatterResult = { body };

  for (const line of rawMeta.split(/\r?\n/)) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    const value = line.slice(colonIdx + 1).trim();
    if (key === 'title' && value) result.title = value;
    if (key === 'noteTitle' && value) result.noteTitle = value;
    if (key === 'diagram') result.diagram = value === 'none' ? 'none' : 'curve';
  }

  return result;
}

function extractInlineTextAndImages(
  tokens: Token[] | undefined,
  images: WhiteboardImage[]
): { text: string; lastImageIndex?: number } {
  if (!tokens || tokens.length === 0) return { text: '' };

  let out = '';
  let lastImageIndex: number | undefined;

  for (const token of tokens) {
    switch (token.type) {
      case 'image': {
        const img = token as Tokens.Image;
        const idx = images.length;
        images.push({ src: img.href, alt: img.text || 'Diagram' });
        lastImageIndex = idx;
        break;
      }
      case 'text': {
        const t = token as Tokens.Text;
        if (t.tokens) {
          const nested = extractInlineTextAndImages(t.tokens, images);
          out += nested.text;
          if (nested.lastImageIndex !== undefined) lastImageIndex = nested.lastImageIndex;
        } else {
          out += t.text;
        }
        break;
      }
      case 'strong':
      case 'em':
      case 'del':
      case 'link': {
        const container = token as Tokens.Strong | Tokens.Em | Tokens.Del | Tokens.Link;
        const nested = extractInlineTextAndImages(container.tokens, images);
        out += nested.text;
        if (nested.lastImageIndex !== undefined) lastImageIndex = nested.lastImageIndex;
        break;
      }
      case 'codespan': {
        out += (token as Tokens.Codespan).text;
        break;
      }
      case 'br': {
        out += '\n';
        break;
      }
      case 'escape': {
        out += (token as Tokens.Escape).text;
        break;
      }
      default: {
        if ('text' in token && typeof token.text === 'string') {
          out += token.text;
        }
        break;
      }
    }
  }

  return { text: out, lastImageIndex };
}

function processBlockTokens(
  tokens: Token[],
  blocks: WhiteboardBlock[],
  images: WhiteboardImage[],
  indent = 0,
  overrideKind?: WhiteboardLineKind
): void {
  for (const token of tokens) {
    switch (token.type) {
      case 'space': {
        if (blocks.length > 0 && blocks[blocks.length - 1].text !== '') {
          blocks.push({ text: '', kind: 'body', indent });
        }
        break;
      }
      case 'hr':
        break;

      case 'heading': {
        const heading = token as Tokens.Heading;
        const { text, lastImageIndex } = extractInlineTextAndImages(heading.tokens, images);
        const clean = text.trim();
        if (clean) {
          blocks.push({
            text: clean,
            kind: overrideKind ?? 'heading',
            indent,
            imageIndex: lastImageIndex,
          });
        }
        break;
      }

      case 'paragraph': {
        const para = token as Tokens.Paragraph;
        const { text, lastImageIndex } = extractInlineTextAndImages(para.tokens, images);
        const clean = text.trim();
        if (clean) {
          blocks.push({
            text: clean,
            kind: overrideKind ?? 'body',
            indent,
            imageIndex: lastImageIndex,
          });
        } else if (lastImageIndex !== undefined && blocks.length > 0) {
          blocks[blocks.length - 1].imageIndex = lastImageIndex;
        } else if (lastImageIndex !== undefined) {
          blocks.push({
            text: images[lastImageIndex].alt,
            kind: 'quote',
            indent,
            imageIndex: lastImageIndex,
          });
        }
        break;
      }

      case 'list': {
        const list = token as Tokens.List;
        const startNum = typeof list.start === 'number' ? list.start : 1;
        list.items.forEach((item, idx) => {
          const prefix = list.ordered ? `${startNum + idx}. ` : '• ';
          const itemBlocks: WhiteboardBlock[] = [];
          processBlockTokens(item.tokens, itemBlocks, images, indent, 'bullet');

          if (itemBlocks.length > 0) {
            itemBlocks[0] = {
              ...itemBlocks[0],
              text: `${prefix}${itemBlocks[0].text}`,
              kind: 'bullet',
              indent,
            };
            for (let j = 1; j < itemBlocks.length; j++) {
              itemBlocks[j] = {
                ...itemBlocks[j],
                indent: itemBlocks[j].indent + 1,
              };
            }
            blocks.push(...itemBlocks);
          }
        });
        break;
      }

      case 'code': {
        const code = token as Tokens.Code;
        const codeLines = code.text.split(/\r?\n/);
        for (const codeLine of codeLines) {
          blocks.push({
            text: codeLine,
            kind: 'code',
            indent,
          });
        }
        break;
      }

      case 'blockquote': {
        const quote = token as Tokens.Blockquote;
        processBlockTokens(quote.tokens, blocks, images, indent, 'quote');
        break;
      }

      case 'table': {
        const table = token as Tokens.Table;
        const headerCells = table.header.map(
          (cell) => extractInlineTextAndImages(cell.tokens, images).text.trim()
        );
        if (headerCells.some(Boolean)) {
          blocks.push({
            text: headerCells.join(' | '),
            kind: 'heading',
            indent,
          });
        }
        for (const row of table.rows) {
          const rowCells = row.map(
            (cell) => extractInlineTextAndImages(cell.tokens, images).text.trim()
          );
          if (rowCells.some(Boolean)) {
            blocks.push({
              text: rowCells.join(' | '),
              kind: 'body',
              indent,
            });
          }
        }
        break;
      }

      default: {
        if ('text' in token && typeof token.text === 'string' && token.text.trim()) {
          blocks.push({
            text: token.text.trim(),
            kind: overrideKind ?? 'body',
            indent,
          });
        }
        break;
      }
    }
  }
}

export function parseLessonMarkdown(md: string): WhiteboardContent {
  const fm = parseFrontmatter(md);
  const tokens = marked.lexer(fm.body, { breaks: true });

  let title = fm.title ?? 'Lesson';
  const noteTitle = fm.noteTitle ?? 'Notes';
  const diagram = fm.diagram ?? 'curve';

  // If no frontmatter title was provided, use the first H1 heading as the title
  let filteredTokens: Token[] = tokens;
  if (!fm.title) {
    const firstH1Index = tokens.findIndex(
      (t) => t.type === 'heading' && (t as Tokens.Heading).depth === 1
    );
    if (firstH1Index !== -1) {
      const h1 = tokens[firstH1Index] as Tokens.Heading;
      title = h1.text.trim() || title;
      filteredTokens = tokens.filter((_, idx) => idx !== firstH1Index);
    }
  }

  const blocks: WhiteboardBlock[] = [];
  const images: WhiteboardImage[] = [];
  processBlockTokens(filteredTokens, blocks, images);

  return { title, noteTitle, diagram, blocks, images };
}

function wrapLineToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text) return [''];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const testLine = current ? `${current} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      current = testLine;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function wrapCodeLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text) return [''];
  if (ctx.measureText(text).width <= maxWidth) return [text];

  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    const next = current + ch;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = ch;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export function buildWhiteboardSlides(
  ctx: CanvasRenderingContext2D,
  content: WhiteboardContent,
  maxTextWidth: number
): WhiteboardSlide[] {
  const allLines: WhiteboardLine[] = [];

  for (const block of content.blocks) {
    const indentPx = block.indent * 32;
    const availableWidth = Math.max(200, maxTextWidth - indentPx);

    if (block.kind === 'code') {
      ctx.font = '26px "Cascadia Code", "Fira Code", Consolas, monospace';
      const wrapped = wrapCodeLine(ctx, block.text, availableWidth - 24);
      wrapped.forEach((line, i) => {
        allLines.push({
          text: line,
          kind: 'code',
          indent: block.indent,
          imageIndex: i === 0 ? block.imageIndex : undefined,
        });
      });
    } else {
      ctx.font =
        block.kind === 'heading'
          ? 'bold 38px "Segoe UI", system-ui, sans-serif'
          : block.kind === 'quote'
            ? 'italic 30px "Segoe UI", system-ui, sans-serif'
            : '30px "Segoe UI", system-ui, sans-serif';

      const segments = block.text.split(/\r?\n/);
      let isFirstLine = true;
      for (const segment of segments) {
        const wrapped = wrapLineToWidth(ctx, segment, availableWidth);
        for (const line of wrapped) {
          allLines.push({
            text: line,
            kind: block.kind,
            indent: block.indent,
            imageIndex: isFirstLine ? block.imageIndex : undefined,
          });
          isFirstLine = false;
        }
      }
    }
  }

  if (allLines.length === 0) {
    return [
      {
        lines: [],
        imageIndex: content.images.length > 0 ? 0 : undefined,
      },
    ];
  }

  const slides: WhiteboardSlide[] = [];
  let lastSeenImageIndex: number | undefined = content.images.length > 0 ? 0 : undefined;

  for (let i = 0; i < allLines.length; i += LINES_PER_SLIDE) {
    const slice = allLines.slice(i, i + LINES_PER_SLIDE);
    const explicitImg = slice.find((l) => l.imageIndex !== undefined)?.imageIndex;
    if (explicitImg !== undefined) {
      lastSeenImageIndex = explicitImg;
    }
    slides.push({
      lines: slice,
      imageIndex: lastSeenImageIndex,
    });
  }

  return slides;
}
