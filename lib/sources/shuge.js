// 书格（shuge.org）源
// 搜索：WordPress REST /wp-json/wp/v2/search?search=…&subtype=portfolio
// 详情：抓 /view/{slug}/ 页面，提取 s.shuge.org 的下载短链
// 书格自己写明：只收公共版权领域的书、完全开放。

const BASE = 'https://www.shuge.org';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function decodeEntities(s) {
  return String(s || '')
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(s) {
  return decodeEntities(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

// 从 /view/xxx/ 里拿 slug
function slugOf(url) {
  const m = String(url || '').match(/\/view\/([^\/?#]+)/);
  return m ? m[1] : '';
}

export const shuge = {
  id: 'shuge',
  name: '书格',
  note: '中文古籍善本高清扫描，完全开放。',

  async search(query, { limit = 20, timeoutMs = 15000 } = {}) {
    const url =
      BASE +
      '/wp-json/wp/v2/search?search=' +
      encodeURIComponent(query) +
      '&subtype=portfolio&per_page=' +
      String(Math.min(Math.max(limit, 1), 50));
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) throw new Error('书格检索返回 ' + r.status);
    const arr = await r.json();
    if (!Array.isArray(arr)) throw new Error('书格检索返回了非数组。');

    const items = arr
      .map((x) => ({
        source: 'shuge',
        id: slugOf(x.url),
        title: stripTags(x.title),
        url: x.url || '',
      }))
      .filter((x) => x.title && x.id);
    return { items, total: items.length };
  },

  async open(slug, { timeoutMs = 20000 } = {}) {
    const s = String(slug || '').trim();
    if (!s) throw new Error('缺少书格条目 slug。');
    const pageUrl = BASE + '/view/' + encodeURIComponent(s) + '/';
    const r = await fetch(pageUrl, {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) throw new Error('书格详情返回 ' + r.status);
    const html = await r.text();

    const titleM =
      html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i) ||
      html.match(/<title>([^<]*)<\/title>/i);
    let title = titleM ? decodeEntities(titleM[1]).trim() : '';
    title = title.replace(/\s*[–\-|]\s*书格\s*$/, '').trim();

    const descM = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
    const summary = descM ? decodeEntities(descM[1]).trim() : '';

    // 下载短链：s.shuge.org/xxxx
    // hanjihebi 是文件存储站，只认带路径的，别把侧栏的「公开存储」根地址当下载
    const isDownloadHref = (href) =>
      /^https:\/\/s\.shuge\.org\/[A-Za-z0-9_\-]+$/.test(href) ||
      /^https:\/\/shuge\.hanjihebi\.com\/.+\/.+/.test(href);

    const dl = new Set();
    for (const m of html.matchAll(/https:\/\/s\.shuge\.org\/[A-Za-z0-9_\-]+/g)) dl.add(m[0]);
    for (const m of html.matchAll(/https:\/\/shuge\.hanjihebi\.com\/[^\s"'<>]+/g)) {
      if (isDownloadHref(m[0])) dl.add(m[0]);
    }

    // 页面里"推荐下载 / 可选下载"的锚文本，和链接配对
    const downloads = [];
    const anchorRe = /<a\b[^>]*href="(https:\/\/(?:s\.shuge\.org|shuge\.hanjihebi\.com)[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
    for (const m of html.matchAll(anchorRe)) {
      const href = decodeEntities(m[1]);
      if (!isDownloadHref(href)) continue;
      const label = stripTags(m[2]) || '下载';
      if (!downloads.some((d) => d.href === href)) {
        downloads.push({ format: 'file', label, href });
      }
    }
    for (const href of dl) {
      if (!downloads.some((d) => d.href === href)) {
        downloads.push({ format: 'file', label: '下载', href });
      }
    }

    // 文件格式 / 大小（页面里有一节）
    const fmtM = html.replace(/<[^>]+>/g, ' ').match(/文件格式\s*([\s\S]{0,120}?)文件/);
    const sizeM = html.replace(/<[^>]+>/g, ' ').match(/文件大小[：:]\s*([0-9.,]+\s*[GMK]B)/gi);

    return {
      source: 'shuge',
      id: s,
      title,
      summary,
      pageUrl,
      cover: '',
      downloads,
      formats: fmtM ? stripTags(fmtM[1]).slice(0, 120) : '',
      sizes: sizeM ? sizeM.join(' / ') : '',
      rights: '公共版权领域（书格自述：参照标准伯尔尼公约）。',
    };
  },
};
