// 国家哲学社会科学文献中心（ncpssd.org）源
// 检索接口：POST /searchHandler/search，search 参数吃 Solr 原始语法（不要 base64）
// 实测：search=IKTE=史记 → total=5677
// 注意：公开检索不需要登录；全文与下载要登录，所以这里只给链接，不代下。

const BASE = 'https://www.ncpssd.org';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function clean(s) {
  if (!s) return '';
  return String(s)
    .replace(/<font[^>]*>/gi, '')
    .replace(/<\/font>/gi, '')
    .replace(/<\/?b>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

// 把用户输入变成 Solr 查询。只走题名，稳。
function toQuery(q) {
  const t = String(q || '').trim();
  if (!t) return '';
  // Solr 特殊字符先兜住，避免语法炸掉
  const safe = t.replace(/[+\-&|!(){}\[\]^"~*?:\\\/]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!safe) return '';
  return 'IKTE=' + safe;
}

export const ncpssd = {
  id: 'ncpssd',
  name: '国家哲学社会科学文献中心',
  note: '中文期刊、古籍、外文图书。检索免费；全文和下载要登录。',

  async search(query, { limit = 20, timeoutMs = 15000 } = {}) {
    const search = toQuery(query);
    if (!search) return { items: [], total: 0 };

    const body = new URLSearchParams({
      search,
      pageNum: '1',
      pageSize: String(Math.min(Math.max(limit, 1), 50)),
      sort: '',
    });

    const r = await fetch(BASE + '/searchHandler/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
        'User-Agent': UA,
        Referer: BASE + '/Literature/articlelist',
        Origin: BASE,
      },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) throw new Error('ncpssd 检索返回 ' + r.status);
    const j = await r.json();
    const data = j?.data || {};
    const rows = Array.isArray(data.rows) ? data.rows : [];

    const items = rows.map((row) => ({
      source: 'ncpssd',
      id: String(row.id ?? row.data_id ?? ''),
      title: clean(row.title),
      author: clean(row.creator),
      type: clean(row.type) || '文献',
      year: String(row.years || ''),
      journal: clean(row.cbw_name) || clean(row.tspress),
      url: row.id ? BASE + '/Literature/articleinfo?id=' + encodeURIComponent(row.id) : BASE + '/Literature/articlelist',
    })).filter((x) => x.title);

    return { items, total: Number(data.total) || items.length };
  },

  async open(id, { timeoutMs = 15000 } = {}) {
    // 没有单条公开详情接口，只能给页面地址；正文/摘要在上一步数据里
    const theId = String(id || '').trim();
    if (!theId) throw new Error('缺少文献 id。');
    return {
      source: 'ncpssd',
      id: theId,
      title: '',
      pageUrl: BASE + '/Literature/articleinfo?id=' + encodeURIComponent(theId),
      downloads: [],
      note: '全文与 PDF 需要登录账号后在该页操作；检索本身免费。',
    };
  },
};
