// 自测：四个源都跑一遍，看真东西能不能出来。
//   node test/selftest.mjs
import { searchAll, ALL_SOURCES } from '../lib/registry.js';

const ok = (s) => '\u001b[32m' + s + '\u001b[0m';
const bad = (s) => '\u001b[31m' + s + '\u001b[0m';

function hr(t) {
  console.log('\n' + '─'.repeat(60));
  console.log(t);
  console.log('─'.repeat(60));
}

// 1) 跨源搜索
hr('searchAll("史记")');
try {
  const r = await searchAll('史记', { limit: 3 });
  for (const g of r.groups) {
    if (!g.ok) { console.log(bad(`[${g.source}] FAIL ${g.error}`)); continue; }
    console.log(ok(`[${g.source}] ${g.name}  total=${g.total}  got=${g.items.length}`));
    g.items.slice(0, 3).forEach((it) => console.log(`   - ${it.title}  ${it.url || ''}`));
  }
  r.manual.forEach((m) => console.log(`[manual] ${m.title}\n   ${m.url}`));
} catch (e) {
  console.log(bad('searchAll 崩了: ' + e.message));
}

// 2) 单源 open
hr('gutenberg.open("100")');
try {
  const d = await ALL_SOURCES.gutenberg.open('100');
  console.log(ok('title=' + d.title));
  console.log('   downloads=' + d.downloads.map((x) => x.label).join(' | '));
} catch (e) {
  console.log(bad('FAIL ' + e.message));
}

hr('shuge.search("史记") + open');
try {
  const s = await ALL_SOURCES.shuge.search('史记', { limit: 2 });
  console.log(ok('hits=' + s.items.length));
  if (s.items[0]) {
    console.log('   first=' + s.items[0].title + ' id=' + s.items[0].id);
    const d = await ALL_SOURCES.shuge.open(s.items[0].id);
    console.log(ok('   open: ' + d.title));
    console.log('   downloads=' + (d.downloads.map((x) => x.label + ' → ' + x.href).join('\n              ') || '(无)'));
  }
} catch (e) {
  console.log(bad('FAIL ' + e.message));
}

hr('ncpssd.search("史记")');
try {
  const s = await ALL_SOURCES.ncpssd.search('史记', { limit: 2 });
  console.log(ok('total=' + s.total + ' got=' + s.items.length));
  s.items.forEach((it) => console.log(`   - ${it.title} / ${it.author} (${it.year} ${it.journal})`));
} catch (e) {
  console.log(bad('FAIL ' + e.message));
}

hr('ctext（不抓，只生成链接）');
console.log(ALL_SOURCES.ctext.manualEntry('论语').url);

console.log('\n完成。');
