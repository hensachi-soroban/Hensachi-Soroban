// 動作確認用のスモークテスト（任意）
// 使い方: npm i -D playwright && npx playwright install chromium && node tests/smoke.mjs
import pw from 'playwright';
const { chromium } = pw;
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve('index.html');
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(fs.readFileSync(file)); }).listen(8770);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 400, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'NG  ') + m); if (!c) process.exitCode = 1; };

await p.goto('http://localhost:8770/');
ok((await p.textContent('#tres')).includes('点'), '国語（例の数字）で目標偏差値の逆算が出る');

// 合成データ：真の算理偏差値 58.09。推定は約58.3になるはず
const D = (m, sc, dv, mx) => ({ mean: String(m), score: String(sc), dev: String(dv), max: String(mx), sd: '', target: '' });
await p.evaluate(x => localStorage.setItem('hensachi-v1', JSON.stringify(x)), { tab: 'total', totalKind: 't2s', example: false, data: {
  kokugo: D(60, 70, 55, 150), sansu: D(70, 90, 58, 150), rika: D(50, 60, 56.67, 100), shakai: D('', '', '', 100),
  t2: D(130, 160, 57.44, 300), t2s: { mode: 'est', max: '250', target: '' }, t3: D(180, 220, 57.73, 400), t4: D('', '', '', 500) } });
await p.reload();
const est = parseFloat(await p.textContent('.est .v'));
ok(Math.abs(est - 58.3) < 0.15, `国算理からの算理推定 = ${est}（期待値 約58.3）`);

// 順位モード：500人中50位、平均65、得点80 → 偏差値62.9
await p.evaluate(() => localStorage.removeItem('hensachi-v1')); await p.reload();
await p.click('#m-rank');
for (const [id, v] of [['#f-n', '500'], ['#f-mean', '65'], ['#f-score', '80'], ['#f-rank', '50']]) await p.fill(id, v);
ok((await p.textContent('.est .v')).trim() === '62.9', '順位モードの推定偏差値 = 62.9');

ok(errs.length === 0, 'ページ内エラーなし ' + (errs.join(' / ') || ''));
await b.close(); srv.close();
