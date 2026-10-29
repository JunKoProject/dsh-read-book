// 假 ctx：验证 apply 能注册工具、execute 能真跑通。
import { apply } from '../index.js';

const tools = [];
const root = {
  inject(deps, cb) {
    cb({ tools: { register: (t) => tools.push(t) } });
  },
};
apply(root, { enabled: true, timeoutMs: 20000, maxResults: 3 });

console.log('注册的工具：', tools.map((t) => t.name).join(', '));
if (tools.length !== 2) {
  console.log('❌ 工具数量不对，应该是 2');
  process.exit(1);
}

const search = tools.find((t) => t.name === 'readbook_search');
const open = tools.find((t) => t.name === 'readbook_open');

console.log('\n===== readbook_search { query: "论语" } =====');
const r1 = await search.execute({ query: '论语', limit: 2 });
console.log(r1.text);

console.log('\n===== readbook_open { source: "gutenberg", id: "100" } =====');
const r2 = await open.execute({ source: 'gutenberg', id: '100' });
console.log(r2.text.slice(0, 900));

console.log('\n===== 边界：ctext 走 open 应该被拒 =====');
const r3 = await open.execute({ source: 'ctext', id: 'x' });
console.log(r3.ok, '|', r3.text);

console.log('\n===== 边界：空 query =====');
const r4 = await search.execute({ query: '  ' });
console.log(r4.ok, '|', r4.text);
