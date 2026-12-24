import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { convertMarkdownToHtml } from '../src/ts/core/converter.js';
import type { AssetResolver } from '../src/ts/types.js';

const tinyPng = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z2q0AAAAASUVORK5CYII=', 'base64'));

async function contract(request: Parameters<typeof convertMarkdownToHtml>[0]) {
  const result = await convertMarkdownToHtml(request);
  expect(result.success).toBe(true);
  if (!result.success) return;
  return {
    htmlSha256: createHash('sha256').update(result.html).digest('hex'),
    metadata: result.metadata,
    diagnostics: result.diagnostics,
    stats: result.stats,
  };
}

describe('refactoring compatibility contract', () => {
  it('keeps metadata, heading IDs, TOC, fragments, and output bytes stable', async () => {
    const result = await contract({
      markdown: `---\ntitle: 設計メモ\ndescription: 日本語の説明\nlang: ja-JP\n---\n# 見出し\n## 重複\n## 重複\n[移動](#見出し)\n`,
      inputName: 'guide.md',
    });
    expect(result).toMatchInlineSnapshot(`
      {
        "diagnostics": [],
        "htmlSha256": "3e03402b21fb4ac36043fd2ac75f9473d2fc63083f6332bf471126795cf25823",
        "metadata": {
          "description": "日本語の説明",
          "lang": "ja-JP",
          "title": "設計メモ",
        },
        "stats": {
          "embeddedImageOccurrences": 0,
          "embeddedPayloadBytes": 0,
          "headingCount": 3,
          "htmlBytes": 15876,
          "imageOccurrences": 0,
          "omittedImageOccurrences": 0,
          "referencedImageOccurrences": 0,
          "uniqueAssets": 0,
          "uniqueSourceAssetBytes": 0,
        },
      }
    `);
  });

  it('keeps GFM, footnote, and raw HTML sanitization output stable', async () => {
    const result = await contract({
      markdown: `# 安全\n\n- [x] 完了\n\n| 左 | 中央 |\n| :--- | :---: |\n| a | b |\n\n脚注[^a]。\n\n[^a]: 説明\n\n<div id="unsafe" onclick="bad()">残す</div>\n<script>bad()</script>\n<a href="javascript:bad()">危険リンク</a>\n`,
      inputName: 'safe.md',
    });
    expect(result).toMatchInlineSnapshot(`
      {
        "diagnostics": [
          {
            "code": "W_HTML_SANITIZED",
            "details": {
              "count": 2,
            },
            "message": "Unsupported HTML attributes were removed: id, onClick.",
            "severity": "warning",
            "source": {
              "end": {
                "column": 42,
                "line": 13,
              },
              "label": "markdown",
              "start": {
                "column": 1,
                "line": 13,
              },
            },
          },
          {
            "code": "W_HTML_SANITIZED",
            "message": "An active HTML element and its contents were removed: script.",
            "severity": "warning",
            "source": {
              "end": {
                "column": 23,
                "line": 14,
              },
              "label": "markdown",
              "start": {
                "column": 1,
                "line": 14,
              },
            },
          },
          {
            "code": "W_LINK_REMOVED",
            "message": "A link with an unsafe or unsupported URL was removed.",
            "severity": "warning",
            "source": {
              "end": {
                "column": 37,
                "line": 15,
              },
              "label": "markdown",
              "start": {
                "column": 1,
                "line": 15,
              },
            },
          },
          {
            "code": "W_HTML_SANITIZED",
            "message": "An unsupported HTML tag was unwrapped: section.",
            "severity": "warning",
            "source": {
              "label": "markdown",
            },
          },
        ],
        "htmlSha256": "1468a765645a8686b9568fb75569c9da9d4b2c49d5b7e3d5ef8c144c698494c7",
        "metadata": {
          "lang": "ja",
          "title": "安全",
        },
        "stats": {
          "embeddedImageOccurrences": 0,
          "embeddedPayloadBytes": 0,
          "headingCount": 2,
          "htmlBytes": 16213,
          "imageOccurrences": 0,
          "omittedImageOccurrences": 0,
          "referencedImageOccurrences": 0,
          "uniqueAssets": 0,
          "uniqueSourceAssetBytes": 0,
        },
      }
    `);
  });

  it('keeps repeated local image resolution and per-occurrence payload accounting stable', async () => {
    const describe = vi.fn(async (decodedRelativePath: string) => ({ id: `shared:${decodedRelativePath}`, label: decodedRelativePath, byteLength: tinyPng.byteLength }));
    const read = vi.fn(async () => tinyPng);
    const assets: AssetResolver = { describe, read };
    const result = await contract({ markdown: '![one](images/tiny.png)\n\n![two](images/tiny.png)', inputName: 'images.md', assets, options: { imageMode: 'embed' } });
    expect(describe).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    expect(result).toMatchInlineSnapshot(`
      {
        "diagnostics": [],
        "htmlSha256": "3a9e7c3014912596753bb38f0e39160a9ce013c7f60fd39b03632585c16e7d93",
        "metadata": {
          "lang": "ja",
          "title": "images",
        },
        "stats": {
          "embeddedImageOccurrences": 2,
          "embeddedPayloadBytes": 184,
          "headingCount": 0,
          "htmlBytes": 15646,
          "imageOccurrences": 2,
          "omittedImageOccurrences": 0,
          "referencedImageOccurrences": 0,
          "uniqueAssets": 1,
          "uniqueSourceAssetBytes": 68,
        },
      }
    `);
  });

  it('keeps highlighted code and source-position diagnostics stable', async () => {
    const result = await contract({
      markdown: `---\ntitle: Code\n---\n> \`\`\`javascript\n> const answer = 42;\n> \`\`\`\n\n\`\`\`unknown-language\nplain\n\`\`\`\n`,
      inputName: 'code.md',
    });
    expect(result).toMatchInlineSnapshot(`
      {
        "diagnostics": [],
        "htmlSha256": "7b799a16295544ac13f541f86c90b12fde9baab0759cfcdebfe289272d657620",
        "metadata": {
          "lang": "ja",
          "title": "Code",
        },
        "stats": {
          "embeddedImageOccurrences": 0,
          "embeddedPayloadBytes": 0,
          "headingCount": 0,
          "htmlBytes": 15597,
          "imageOccurrences": 0,
          "omittedImageOccurrences": 0,
          "referencedImageOccurrences": 0,
          "uniqueAssets": 0,
          "uniqueSourceAssetBytes": 0,
        },
      }
    `);
  });
});
