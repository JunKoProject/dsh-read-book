// dsh-read-book —— 在同一个窗口里翻四家免费图书馆
//
// 两个工具：
//   readbook_search  跨源搜一本书/一篇文献
//   readbook_open    拿某一条的详情和下载地址
//
// 四家的真实接口（2026-10-29 实测）：
//   gutenberg  https://www.gutenberg.org/ebooks/search.opds/   Atom
//   shuge      https://www.shuge.org/wp-json/wp/v2/search      WP REST
//   ncpssd     POST /searchHandler/search                       Solr 原始语法
//   ctext      不抓，只生成链接（站方禁止程序化抓取）
//
import { searchAll, ALL_SOURCES, AUTO_SOURCES, SOURCE_LABELS } from './lib/registry.js';

const SEARCH_DESC = `在四家免费图书馆里同时搜一本书，一次给全。

能直接给下载地址的两家：
- Project Gutenberg：英文公版书，79,000+ 本，合法免注册
- 书格：中文古籍善本高清扫描，完全开放

能给页面链接的两家：
- 国家哲学社会科学文献中心（ncpssd）：中文期刊、古籍、外文图书。检索免费，全文和 PDF 要登录
- 中国哲学书电子化计划（ctext）：站方明令禁止程序化抓取，本工具只给一个搜索链接，不代抓

用法：给个书名或关键词就行，sources 不传就是四家全搜。
搜到以后用 readbook_open 传 source + id 拿具体下载地址。`;

const OPEN_DESC = `拿某一本书/文献的详情和真实下载地址。

必须带上搜索时返回的 source 和 id（例如 source="shuge", id="song_ben_shi_ji"）。
- gutenberg 会返回 epub / kindle / txt 的直链
- shuge 会返回 s.shuge.org 的下载短链（推荐版 / 原图版）
- ncpssd 只能给页面地址，全文要登录后再下
- ctext 不支持，它禁止程序化抓取`;

function fmtItems(items, source) {
  if (!items.length) return '（这一家没搜到）';
  return items
    .map((it, i) => {
      const bits = [];
      if (it.author) bits.push(it.author);
      if (it.journal) bits.push(it.journal);
      if (it.year) bits.push(it.year);
      if (it.type) bits.push(it.type);
      const head = `${i + 1}. **${it.title}**` + (bits.length ? ` — ${bits.join(' · ')}` : '');
      const url = it.url ? `\n   ${it.url}` : '';
      return head + url;
    })
    .join('\n');
}

export function apply(root, config = {}) {
  const live = {
    enabled: config?.enabled !== false,
    timeoutMs: Math.min(Math.max(Number(config?.timeoutMs) || 15000, 3000), 60000),
    maxResults: Math.min(Math.max(Number(config?.maxResults) || 5, 1), 30),
  };

  root.inject(['tools'], (ctx) => {
    if (!live.enabled) return;

    /* ───────────────────────── 搜索 ───────────────────────── */
    ctx.tools.register({
      name: 'readbook_search',
      description: SEARCH_DESC,
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '书名、篇名或关键词。' },
          sources: {
            type: 'array',
            items: { type: 'string', enum: ['gutenberg', 'shuge', 'ncpssd', 'ctext'] },
            description: '只搜哪几家。不传 = 四家全搜。',
          },
          limit: { type: 'number', description: '每家最多几条，默认 5，最大 30。' },
        },
        required: ['query'],
      },
      output: {
        schema: {
          type: 'object',
          properties: { ok: { type: 'boolean' }, text: { type: 'string' } },
        },
        render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
      },
      execute: async (args) => {
        const q = String(args?.query ?? '').trim();
        if (!q) return { ok: false, text: '没有给 query（书名或关键词）。' };

        const { groups, manual } = await searchAll(q, {
          sources: args?.sources,
          limit: Number(args?.limit) || live.maxResults,
          timeoutMs: live.timeoutMs,
        });

        const lines = [`🔎 「${q}」`, ''];
        let hitCount = 0;

        for (const g of groups) {
          lines.push(`## ${g.name}`);
          if (!g.ok) {
            lines.push(`⚠️ 没连上：${g.error}`);
          } else {
            if (g.total) lines.push(`共 ${g.total} 条，取前 ${g.items.length} 条：`);
            lines.push(fmtItems(g.items, g.source));
            hitCount += g.items.length;
          }
          lines.push('');
        }

        if (manual.length) {
          lines.push('## 只给链接，不代抓');
          for (const m of manual) {
            lines.push(`- **${SOURCE_LABELS.ctext}**：${m.title}`);
            lines.push(`  ${m.url}`);
            lines.push(`  ${m.why}`);
          }
          lines.push('');
        }

        if (!hitCount) {
          lines.push('四家都没搜到正主。换个说法再试，或者用 readbook_open 直接按 id 取。');
        } else {
          lines.push('---');
          lines.push('要拿具体下载地址：readbook_open { source, id }。');
        }

        return { ok: true, text: lines.join('\n') };
      },
    });

    /* ───────────────────────── 详情 ───────────────────────── */
    ctx.tools.register({
      name: 'readbook_open',
      description: OPEN_DESC,
      parameters: {
        type: 'object',
        properties: {
          source: {
            type: 'string',
            enum: ['gutenberg', 'shuge', 'ncpssd'],
            description: '来自 readbook_search 的 source。',
          },
          id: { type: 'string', description: '来自 readbook_search 的 id。' },
        },
        required: ['source', 'id'],
      },
      output: {
        schema: {
          type: 'object',
          properties: { ok: { type: 'boolean' }, text: { type: 'string' } },
        },
        render: (_args, value) => [{ type: 'text', text: String(value?.text ?? '') }],
      },
      execute: async (args) => {
        const key = String(args?.source ?? '').trim();
        const id = String(args?.id ?? '').trim();
        if (!key) return { ok: false, text: '没有给 source。' };
        if (!id) return { ok: false, text: '没有给 id。' };

        const src = ALL_SOURCES[key];
        if (!src) {
          return {
            ok: false,
            text: `不认识的 source：${key}。可用：${Object.keys(ALL_SOURCES).join(' / ')}`,
          };
        }
        if (src.manual) {
          return {
            ok: false,
            text: `${src.name} 禁止程序化抓取，本插件不代取。请直接打开：${src.manualEntry(id).url}`,
          };
        }

        let d;
        try {
          d = await src.open(id, { timeoutMs: Math.max(live.timeoutMs, 20000) });
        } catch (e) {
          return { ok: false, text: `取详情失败（${src.name}）：${e?.message || e}` };
        }

        const lines = [`📖 ${d.title || '（无标题）'}`, ''];
        if (d.author) lines.push(`- 作者：${d.author}`);
        if (d.language) lines.push(`- 语言：${d.language}`);
        if (d.summary) lines.push(`- 摘要：${d.summary}`);
        if (d.formats) lines.push(`- 格式：${d.formats}`);
        if (d.sizes) lines.push(`- 大小：${d.sizes}`);
        if (d.rights) lines.push(`- 版权：${d.rights}`);
        if (d.note) lines.push(`- 说明：${d.note}`);
        lines.push(`- 页面：${d.pageUrl || ''}`);
        lines.push('');

        if (d.downloads && d.downloads.length) {
          lines.push('**下载**');
          d.downloads.forEach((x, i) => {
            const size = x.bytes ? `（${(x.bytes / 1024 / 1024).toFixed(1)} MB）` : '';
            lines.push(`${i + 1}. ${x.label}${size}\n   ${x.href}`);
          });
        } else {
          lines.push('这本书没有直链下载，只能去页面看。');
        }

        return { ok: true, text: lines.join('\n') };
      },
    });
  });
}
