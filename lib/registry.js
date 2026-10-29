// 源注册表：把四个源并起来搜。
import { gutenberg } from './sources/gutenberg.js';
import { shuge } from './sources/shuge.js';
import { ncpssd } from './sources/ncpssd.js';
import { ctext } from './sources/ctext.js';

export const ALL_SOURCES = { gutenberg, shuge, ncpssd, ctext };

// 这三个能程序化检索
export const AUTO_SOURCES = ['gutenberg', 'shuge', 'ncpssd'];

export const SOURCE_LABELS = {
  gutenberg: 'Project Gutenberg',
  shuge: '书格',
  ncpssd: '国家哲学社会科学文献中心',
  ctext: '中国哲学书电子化计划',
};

export function sourceNames() {
  return Object.keys(ALL_SOURCES);
}

/**
 * 跨源搜索。
 * @param {string} query
 * @param {{sources?: string[], limit?: number, timeoutMs?: number}} opts
 */
export async function searchAll(query, opts = {}) {
  const q = String(query || '').trim();
  const limit = Math.min(Math.max(Number(opts.limit) || 5, 1), 30);
  const timeoutMs = Math.min(Math.max(Number(opts.timeoutMs) || 15000, 3000), 60000);

  const requested =
    Array.isArray(opts.sources) && opts.sources.length ? opts.sources : null;

  let picked = requested ? requested.filter((s) => AUTO_SOURCES.includes(s)) : AUTO_SOURCES;
  if (!picked.length) picked = AUTO_SOURCES;

  // 没点名源 = 全都要，ctext 的人工入口也带上
  const wantsCtext = requested ? requested.includes('ctext') : true;

  const jobs = picked.map(async (key) => {
    const src = ALL_SOURCES[key];
    try {
      const res = await src.search(q, { limit, timeoutMs });
      return {
        source: key,
        name: src.name,
        ok: true,
        items: res.items || [],
        total: res.total ?? (res.items || []).length,
      };
    } catch (e) {
      return {
        source: key,
        name: src.name,
        ok: false,
        items: [],
        total: 0,
        error: e?.message || String(e),
      };
    }
  });

  const groups = await Promise.all(jobs);

  const manual = wantsCtext ? [ctext.manualEntry(q)] : [];

  return { query: q, groups, manual };
}
