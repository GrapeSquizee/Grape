// 숏폼 녹화: CDP 스크린캐스트로 1080x1920 프레임 수집 → 타임스탬프와 함께 저장
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2];
const APP = process.argv[3];

(async () => {
  const B = await import(path.join(APP, 'js/logic/blocks.js'));
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 405, height: 720 }, deviceScaleFactor: 1080 / 405, hasTouch: false });
  const page = await ctx.newPage();
  const base = 'http://localhost:8765/';
  await page.goto(base);
  await page.evaluate(() => {
    localStorage.setItem('brain-arena:profile:v1', JSON.stringify({ chips: 240, inventory: {}, masks: ['volto', 'hahoe', 'visor'], mask: 'hahoe', muted: true }));
  });
  // 자막·터치 효과 주입 (모든 페이지 로드에)
  await ctx.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = `
        body { padding-top: 112px !important; }
        .topbar { top: 112px !important; }
        #capband { position: fixed; left: 0; right: 0; top: 0; height: 112px; z-index: 10001; display: grid; place-items: center; padding: 0 16px;
          background: linear-gradient(180deg, #120d18, #07060a); border-bottom: 2px solid #d4af37; box-shadow: 0 6px 20px rgba(0,0,0,.6); }
        #cap { text-align: center; pointer-events: none;
          font: 900 25px/1.3 system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; color: #fff; letter-spacing: -.02em;
          transition: opacity .2s, transform .25s; }
        #cap b { color: #f5d77a; }
        #cap.hide { opacity: 0; transform: translateY(-8px); }
        .tap-fx { position: fixed; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; z-index: 9998; pointer-events: none;
          border: 3px solid rgba(245,215,122,.95); background: rgba(245,215,122,.25); animation: tapfx .45s ease-out forwards; }
        @keyframes tapfx { from { transform: scale(.4); opacity: 1; } to { transform: scale(1.4); opacity: 0; } }
        #endcard { position: fixed; inset: 0; z-index: 10000; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
          background: radial-gradient(70% 50% at 50% 35%, rgba(212,175,55,.28), transparent 70%), #07060a; color: #f1ede4; text-align: center;
          font-family: system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; animation: fadein .4s ease; }
        @keyframes fadein { from { opacity: 0; } }
        #endcard .k { letter-spacing: .35em; color: #d4af37; font-weight: 800; font-size: 12px; }
        #endcard .logo { font-family: Didot, Georgia, serif; font-size: 52px; line-height: 1; font-weight: 700; }
        #endcard .logo span { display: block; color: #f5d77a; text-shadow: 0 0 24px rgba(245,215,122,.5); }
        #endcard .pts { font-size: 17px; font-weight: 800; margin-top: 10px; }
        #endcard .url { margin-top: 14px; padding: 10px 16px; border-radius: 999px; border: 2px solid #d4af37; color: #f5d77a; font-weight: 800; font-size: 15px; }
        #endcard .sub { color: #a29db3; font-size: 13px; }`;
      document.head.append(st);
      const band = document.createElement('div'); band.id = 'capband'; const cap = document.createElement('div'); cap.id = 'cap'; cap.className = 'hide'; band.append(cap); document.body.append(band);
      window.__cap = (html) => { cap.classList.add('hide'); setTimeout(() => { cap.innerHTML = html; cap.classList.toggle('hide', !html); }, 120); };
      window.addEventListener('pointerdown', (e) => {
        const d = document.createElement('div'); d.className = 'tap-fx'; d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px';
        document.body.append(d); setTimeout(() => d.remove(), 500);
      }, true);
    });
  });

  // 스크린캐스트
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    frames.push({ ts: f.metadata.timestamp, data: f.data });
    try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
  });
  const cap = (t) => page.evaluate((x) => window.__cap(x), t);
  const wait = (ms) => page.waitForTimeout(ms);
  const tap = async (loc) => { await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.up(); };
  const btn = (name) => page.getByRole('button', { name, exact: true });
  const go = async (hash) => { await page.goto(base + hash); await page.waitForLoadState('domcontentloaded'); };

  await go(''); await page.waitForSelector('.stage-tile'); await wait(500);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
  const marks = [];
  const mark = (name) => marks.push({ name, t: Date.now() });

  // 1) 로비
  mark('lobby');
  await cap('폰 하나로 즐기는<br><b>두뇌 서바이벌</b> 🧠'); await wait(1600);
  await page.mouse.wheel(0, 260); await wait(900); await page.mouse.wheel(0, -260); await wait(500);

  // 2) 시즌 컷신
  mark('season');
  await go('#/season'); await page.waitForSelector('.season-intro');
  await tap(btn('시즌 시작')); await page.waitForSelector('.cutscene');
  await cap('<b>가면 쓴 딜러</b>가 진행하는 시즌전'); await wait(1700);
  await tap(page.locator('.cutscene')); await wait(300); await tap(page.locator('.cutscene')); await wait(1300);

  // 3) 블록 헌트 파티
  mark('blocks');
  await go('#/play/blocks');
  await tap(btn('파티 (한 폰 2~4인)')); await tap(btn('3명').nth(1)); await tap(btn('게임 시작')); await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForSelector('.round-intro'); await wait(900); await tap(page.locator('.round-intro'));
  await page.waitForSelector('.bh-grid');
  await page.locator('.bh-grid').evaluate((el) => el.scrollIntoView({ block: 'end' }));
  await cap('다 같이 동시에 찾고 <b>🔔 버저!</b>'); await wait(700);
  const grid = (await page.locator('.bh-cell').allTextContents()).map(Number);
  const target = Number(await page.locator('.bh-target strong').textContent());
  const sol = B.findSolutions({ size: 6, target, grid }).sort((a, b) => b.area - a.area)[0];
  await page.locator('.bh-buzzer').nth(1).dispatchEvent('pointerdown');
  const bb = await page.locator('.bh-buzzer').nth(1).boundingBox();
  await page.evaluate(([x, y]) => window.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y })), [bb.x + bb.width / 2, bb.y + bb.height / 2]);
  await wait(700);
  const a = await page.locator(`.bh-cell[data-r="${sol.r1}"][data-c="${sol.c1}"]`).boundingBox();
  const z = await page.locator(`.bh-cell[data-r="${sol.r2}"][data-c="${sol.c2}"]`).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  await page.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 14 }); await wait(250); await page.mouse.up();
  await wait(1300);

  // 4) 룰렛 챔버
  mark('roulette');
  await go('#/play/roulette');
  await tap(btn('파티 (한 폰 2~4인)')); await tap(btn('2명').nth(1)); await tap(btn('게임 시작')); await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForSelector('.cylinder');
  await cap('당길까? 멈출까? <b>💥</b>');
  for (let i = 0; i < 8; i++) {
    await tap(page.locator('.rl-pull')); await wait(650);
    if (await page.locator('.rl-boom').count()) break;
  }
  await wait(900);

  // 5) 블라인드 경매
  mark('bid');
  await go('#/play/bid');
  await tap(btn('AI 어려움')); await tap(btn('5장 (빠른)')); await tap(btn('게임 시작')); await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForSelector('.hand-card');
  await cap('같은 카드, <b>누가 더 크게</b> 걸까?'); await wait(800);
  await tap(page.locator('.hand-card').last()); await wait(2100);

  // 6) 스톤 타워
  mark('stones');
  await go('#/play/stones');
  await tap(btn('파티 (한 폰 2~4인)')); await tap(btn('2명').nth(1)); await tap(btn('게임 시작')); await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForSelector('.st-myhand');
  await cap('한도를 넘기면 <b>탑을 전부</b> 떠안기');
  for (let i = 0; i < 14; i++) {
    const stones = page.locator('.st-myhand .stone-chip');
    const vals = (await stones.allTextContents()).map(Number);
    const k = vals.indexOf(Math.max(...vals));
    await tap(stones.nth(k)); await wait(450);
    if (await page.locator('.st-fx').count()) break;
  }
  await wait(1100);

  // 7) 엔딩 카드
  mark('end');
  await cap('');
  await page.evaluate(() => {
    document.getElementById('capband').style.display = 'none';
    const e = document.createElement('div'); e.id = 'endcard';
    e.innerHTML = `<p class="k">BRAIN SURVIVAL SHOW</p><p class="logo">BRAIN<span>ARENA</span></p>
      <p class="pts">두뇌게임 10종 · 1인 AI 대전 · 한 폰 파티</p><p class="sub">무료 · 설치 없이 브라우저에서 바로</p>
      <p class="url">grapesquizee.github.io/Grape</p>`;
    document.body.append(e);
  });
  await wait(2600);
  mark('stop');
  await cdp.send('Page.stopScreencast');
  await wait(200);

  // 저장
  frames.sort((x, y) => x.ts - y.ts);
  const list = [];
  frames.forEach((f, i) => {
    const file = `f${String(i).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(OUT, file), Buffer.from(f.data, 'base64'));
    const next = frames[i + 1];
    list.push(`file '${file}'`, `duration ${next ? Math.max(0.001, next.ts - f.ts).toFixed(4) : '0.1'}`);
  });
  list.push(`file 'f${String(frames.length - 1).padStart(5, '0')}.jpg'`);
  fs.writeFileSync(path.join(OUT, 'list.txt'), 'ffconcat version 1.0\n' + list.join('\n') + '\n');
  const t0 = marks[0].t;
  console.log('frames', frames.length, 'span', (frames.at(-1).ts - frames[0].ts).toFixed(1) + 's');
  console.log('scenes', marks.map((m) => `${m.name}@${((m.t - t0) / 1000).toFixed(1)}s`).join(' '));
  await browser.close();
})().catch(async (e) => { console.error('FAILED', e.message.split('\n')[0]); process.exit(1); });
