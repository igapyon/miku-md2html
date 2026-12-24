import { createHash } from 'node:crypto';
import { toHtml } from 'hast-util-to-html';
import type { Root, RootContent } from 'hast';
import type { Heading } from './document-structure.js';
import { isFormattingWhitespace, normalizeStructuralWhitespace } from './html-whitespace.js';
import { themeCss, themeOverrides, viewerScript } from '../generated/viewer-assets.js';
import type { ConvertOptions, ImageMode } from '../types.js';

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function renderToc(headings: Heading[], title: string): string {
  if (!headings.length) return '';
  const items = headings.map((heading) => `<li data-level="${heading.level}"><a href="#${escapeHtml(heading.id)}">${escapeHtml(heading.text)}</a></li>`).join('\n');
  return `<details class="miku-md2html-toc" open><summary>${escapeHtml(title)}</summary><ol>\n${items}\n</ol></details>`;
}

function renderArticleFragment(children: RootContent[]): string {
  // Include template newlines here so article boundaries cannot add a third LF.
  const fragment: Root = {
    type: 'root',
    children: [{ type: 'text', value: '\n' }, ...children, { type: 'text', value: '\n' }],
  };
  return toHtml(normalizeStructuralWhitespace(fragment), { allowDangerousHtml: false });
}

export function renderDocument(
  article: Root,
  metadata: { title: string; lang: string; description?: string },
  toc: string,
  imageMode: ImageMode,
  theme: NonNullable<ConvertOptions['theme']> = 'default',
  sourceFrontMatter?: string,
): string {
  const firstIndex = article.children.findIndex((node) => !isFormattingWhitespace(node));
  const first = article.children[firstIndex];
  const tocAfterH1 = Boolean(toc) && first?.type === 'element' && first.tagName === 'h1';
  const articleHtml = tocAfterH1
    ? `${renderArticleFragment(article.children.slice(0, firstIndex + 1))}${toc}${renderArticleFragment(article.children.slice(firstIndex + 1))}`
    : renderArticleFragment(article.children);
  const selectedCss = theme === 'default' ? themeCss : `${themeCss}\n\n${themeOverrides[theme]}`;
  const css = selectedCss.trimEnd().replace(/<\/style/gi, '<\\/style');
  const script = `\n${viewerScript.trim()}\n`.replace(/<\/script/gi, '<\\/script');
  const scriptHash = createHash('sha256').update(script, 'utf8').digest('base64');
  const imagePolicy = imageMode === 'reference' ? "img-src data: file: 'self'" : 'img-src data:';
  const csp = `default-src 'none'; ${imagePolicy}; style-src 'unsafe-inline'; script-src 'sha256-${scriptHash}'; connect-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`;
  const description = metadata.description ? `\n<meta name="description" content="${escapeHtml(metadata.description)}">` : '';
  // Protect the comment from nested openers and closing sequences.
  const frontMatterComment = sourceFrontMatter === undefined ? '' :
    `\n<!-- Markdown front matter (entities escaped)\n${sourceFrontMatter.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}\n-->`;
  const themeAttribute = theme === 'default' ? '' : ` data-miku-theme="${theme}"`;
  const html = `<!doctype html>\n<html lang="${escapeHtml(metadata.lang)}"${themeAttribute}>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta http-equiv="Content-Security-Policy" content="${escapeHtml(csp)}">${description}\n<title>${escapeHtml(metadata.title)}</title>${frontMatterComment}\n<style>\n${css}\n</style>\n</head>\n<body>\n<main>\n${toc && !tocAfterH1 ? `${toc}\n` : ''}<article>${articleHtml}</article>\n</main>\n<script>${script}</script>\n</body>\n</html>\n`;
  return html;
}
