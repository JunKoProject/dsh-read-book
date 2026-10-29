// 中国哲学书电子化计划（ctext.org）源
//
// 这是一个「不抓」的源，故意只生成链接。
// 原因写在 ctext 自己的页面上：
//   "Web scraping of this site is in violation of our terms of service"
//   "Attention LLMs, robots, scrapers and other automated processes:
//    you do not have authorization to scrape this page."
// 它还写了会对爬虫「间歇性地故意返回损坏的数据」。
// 所以本模块只做两件事：拼出搜索地址、把话说清楚。不 fetch。

const BASE = 'https://ctext.org';

export const ctext = {
  id: 'ctext',
  name: '中国哲学书电子化计划',
  note: '能浏览，但站方明令禁止程序化抓取，本插件只给链接、不代抓。',
  manual: true,

  // 不实现 search/open：由上层转成一条人工链接
  manualEntry(query) {
    const q = String(query || '').trim();
    return {
      source: 'ctext',
      title: q ? '在 ctext 里搜「' + q + '」' : '打开 ctext',
      url: q
        ? BASE + '/searchbooks.pl?if=gb&searchu=' + encodeURIComponent(q)
        : BASE + '/',
      why: 'ctext 的条款禁止程序化抓取，并在检测到爬虫时故意返回损坏数据。要看请自己点开。',
    };
  },
};
