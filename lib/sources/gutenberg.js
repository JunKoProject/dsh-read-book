// Project Gutenberg 源：搜索走 OPDS(Atom)，详情走单书本 OPDS
// 只读公开接口，不碰登录、不碰镜像。

const BASE = 'https://www.gutenberg.org';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function unescapeXml(s) {
  return s
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripTags(s) {
  return unescapeXml(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

// 抓 <entry>…</entry> 块
function entries(xml) {
  const out = [];
  const re = /<entry>([\s\S]*?)<\/entry>/g;
  let m;
  while ((m = re.exec(xml))) out.push(m[1]);
  return out;
}

function tag(block, name) {
  const m = block.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>'));
  return m ? stripTags(m[1]) : '';
}

function links(block) {
  const out = [];
  const re = /<link\b([^>]*)\/?>/g;
  let m;
  while ((m = re.exec(block))) {
    const attrs = m[1];
    const get = (k) => {
      const a = attrs.match(new RegExp(k + '\\s*=\\s*"([^"]*)"'));
      return a ? unescapeXml(a[1]) : '';
    };
    out.push({
      rel: get('rel'),
      type: get('type'),
      title: get('title'),
      href: get('href'),
      length: Number(get('length')) || 0,
    });
  }
  return out;
}

export const gutenberg = {
  id: 'gutenberg',
  name: 'Project Gutenberg',
  note: '英文公版书，合法、免费、免注册。',

  async search(query, { limit = 20, timeoutMs = 15000 } = {}) {
    const url = BASE + '/ebooks/search.opds/?query=' + encodeURIComponent(query);
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/atom+xml' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) throw new Error('Gutenberg 搜索返回 ' + r.status);
    const xml = await r.text();

    const items = [];
    for (const e of entries(xml)) {
      const idm = e.match(/<id>[^<]*\/(\d+)\.opds<\/id>/) || e.match(/urn:gutenberg:(\d+)/);
      // 搜索页里 entry 的 id 形如 https://www.gutenberg.org/ebooks/100.opds
      const idFromId = (e.match(/<id>([^<]*)<\/id>/) || [])[1] || '';
      const numMatch = idFromId.match(/\/(\d+)\.opds/) || idFromId.match(/gutenberg:(\d+)/);
      const bookId = numMatch ? numMatch[1] : '';
      if (!bookId) continue;
      const title = tag(e, 'title');
      if (!title) continue;
      // 搜索页的每个 entry 没有 <author>，作者放在 <content type="text"> 里
      const author = tag(e, 'content');
      items.push({
        source: 'gutenberg',
        id: bookId,
        title,
        author,
        url: BASE + '/ebooks/' + bookId,
      });
      if (items.length >= limit) break;
    }
    return { items, total: items.length };
  },

  async open(id, { timeoutMs = 15000 } = {}) {
    const url = BASE + '/ebooks/' + encodeURIComponent(id) + '.opds';
    const r = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'application/atom+xml' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) throw new Error('Gutenberg 详情返回 ' + r.status);
    const xml = await r.text();
    const list = entries(xml);
    if (!list.length) throw new Error('Gutenberg 没有返回这本书（编号可能不存在）。');

    const first = list[0];
    const title = (tag(first, 'title') || '').trim();
    const author = (tag(first, 'name') || '').trim();
    const lang = (first.match(/<dcterms:language>([^<]+)</) || [])[1] || '';
    const downloads = [];
    const covers = [];
    for (const e of list) {
      for (const l of links(e)) {
        if (l.rel === 'http://opds-spec.org/acquisition' && l.href) {
          if (!downloads.some((d) => d.href === l.href)) {
            downloads.push({ format: l.type, label: l.title || l.type, href: l.href, bytes: l.length });
          }
        }
        if (l.rel === 'http://opds-spec.org/image' && l.href) {
          if (!covers.includes(l.href)) covers.push(l.href);
        }
      }
    }
    // 纯文本一直有，但 OPDS 不带；按惯例拼
    const txt = BASE + '/ebooks/' + id + '.txt.utf-8';
    if (!downloads.some((d) => d.href === txt)) {
      downloads.push({ format: 'text/plain', label: 'Plain Text (UTF-8)', href: txt, bytes: 0 });
    }

    // 从 content 里捞摘要
    const contentRaw = (first.match(/<content\b[^>]*>([\s\S]*?)<\/content>/) || [])[1] || '';
    const summaryM = contentRaw.match(/Summary:\s*([\s\S]*?)(?:<\/p>|Reading Level:)/);
    const summary = summaryM ? stripTags(summaryM[1]) : '';

    return {
      source: 'gutenberg',
      id: String(id),
      title,
      author,
      language: lang,
      summary,
      pageUrl: BASE + '/ebooks/' + id,
      cover: covers[0] || '',
      downloads,
      rights: 'Public domain in the USA.',
    };
  },
};
