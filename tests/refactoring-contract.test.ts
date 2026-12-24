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
        "htmlSha256": "2a6a67f3e02cb0a04a17c1d20e89e83c7c9e6d845bfb186667daa2c729bbcb74",
        "metadata": {
          "description": "日本語の説明",
          "lang": "ja-JP",
          "title": "設計メモ",
        },
        "stats": {
          "embeddedImageOccurrences": 0,
          "embeddedPayloadBytes": 0,
          "headingCount": 3,
          "htmlBytes": 12072,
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
        "htmlSha256": "56e24eb24c0f821847f2a1a74f8b27e8ece28aedeb8067537f11875c50f806fc",
        "metadata": {
          "lang": "ja",
          "title": "安全",
        },
        "stats": {
          "embeddedImageOccurrences": 0,
          "embeddedPayloadBytes": 0,
          "headingCount": 2,
          "htmlBytes": 12409,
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
        "htmlSha256": "11cc0f1f2d3d2ce13aa05bf69fa9969a89c6de49849ec248b45aba61b0435fc3",
        "metadata": {
          "lang": "ja",
          "title": "images",
        },
        "stats": {
          "embeddedImageOccurrences": 2,
          "embeddedPayloadBytes": 184,
          "headingCount": 0,
          "htmlBytes": 11842,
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
        "htmlSha256": "a3817d577a45b83e59f542f18869ea67148fcc9dd36d6b01dc933cab3d8d2a40",
        "metadata": {
          "lang": "ja",
          "title": "Code",
        },
        "stats": {
          "embeddedImageOccurrences": 0,
          "embeddedPayloadBytes": 0,
          "headingCount": 0,
          "htmlBytes": 11793,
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
