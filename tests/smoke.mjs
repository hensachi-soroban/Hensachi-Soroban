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

// 平均点に近い得点：計算を止めず、注意と推定誤差範囲を出す
const setOne = async (d) => { await p.evaluate(x => localStorage.setItem('hensachi-v1', JSON.stringify(x)), { tab: 'kokugo', totalKind: 't4', example: false, data: { kokugo: d } }); await p.reload(); };
// 平均80・得点81・偏差値50.5 → σ=20（範囲 18.2〜22.2）
await setOne(D(80, 81, 50.5, 150));
ok(await p.isVisible('.steps'), '偏差値50.5でも得点アップ表が出る');
ok((await p.textContent('.warn')).includes('平均点に近い'), '平均点に近い注意が出る');
ok((await p.textContent('.steps tbody tr td:nth-child(3) b')).trim() === '53.0', `+5点の偏差値 = 53.0`);
ok((await p.textContent('.steps .rng')).includes('〜'), '表に推定誤差範囲が出る');
ok((await p.textContent('#tres')).includes('推定誤差範囲'), '目標の逆算にも推定誤差範囲が出る');
// 得点 = 平均点：偏差値50。散らばりは満点の12〜25%を仮定
await setOne(D(80, 80, '', 150));
ok((await p.inputValue('#f-dev')) === '50', '得点=平均点で偏差値欄に50が入る');
ok(await p.isVisible('.steps'), '得点=平均点でも得点アップ表が出る');
ok((await p.textContent('.warn')).includes('仮定'), '散らばりを仮定した注意が出る');
ok((await p.textContent('#tres')).includes('点'), '得点=平均点でも目標の逆算が出る');
// 偏差値50.0だが得点は平均より上（σの上限が決まらない）
await setOne(D(80, 81, 50.0, 150));
ok(await p.isVisible('.steps') && (await p.textContent('.warn')).includes('仮定'), '偏差値50.0でも計算し、仮定の注意が出る');
// 順位モードで真ん中あたり：500人中249位
await setOne({ mode: 'rank', n: '500', mean: '65', score: '65.5', rank: '249', max: '150', target: '' });
ok(await p.isVisible('.steps') && (await p.textContent('.est')).includes('推定誤差範囲'), '順位が真ん中あたりでも計算し、範囲が出る');
ok((await p.textContent('#ov')).includes('約'), '比較表に「約」がつく');
// 誤差が小さいときは範囲を出さない
await setOne(D(82.4, 96, 56.1, 150));
ok(!(await p.isVisible('.rng')) && !(await p.isVisible('.warn')), '通常の入力では範囲・注意を出さない');

ok(errs.length === 0, 'ページ内エラーなし ' + (errs.join(' / ') || ''));
await b.close(); srv.close();
