// 배포 전 점검: 버전 일치, 오프라인 캐시 목록 누락, 매니페스트 아이콘 존재 여부.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const sw = read('sw.js');
const swVersion = sw.match(/CACHE_VERSION = '([^']+)'/)?.[1];
const precache = [...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);

test('앱 버전 = 서비스워커 캐시 버전 = package.json 버전', () => {
  const appVersion = read('js/app.js').match(/APP_VERSION = '([^']+)'/)?.[1];
  const pkgVersion = JSON.parse(read('package.json')).version;
  assert.ok(swVersion);
  assert.equal(appVersion, swVersion);
  assert.equal(pkgVersion, swVersion);
});

test('프리캐시 목록의 파일이 모두 존재', () => {
  for (const p of precache) assert.ok(existsSync(join(ROOT, p)), `없는 파일: ${p}`);
});

test('모든 JS 모듈이 프리캐시에 포함 (오프라인에서 깨지지 않도록)', () => {
  const walk = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  for (const f of walk('js')) assert.ok(precache.includes(f), `프리캐시 누락: ${f}`);
});

test('매니페스트 아이콘 파일 존재', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512'));
  for (const i of manifest.icons) assert.ok(existsSync(join(ROOT, i.src)), `없는 아이콘: ${i.src}`);
});

test('앱 안에 방송 프로그램 상표 문자열이 없다', () => {
  const files = ['index.html', 'manifest.webmanifest', ...precache.filter((p) => p.endsWith('.js'))];
  for (const f of files) assert.ok(!/데블스\s*플랜|devil'?s\s*plan/i.test(read(f)), `${f}에 상표 문자열 포함`);
});

test('정책 페이지가 있고 오프라인 캐시에 포함', () => {
  for (const f of ['privacy.html', 'terms.html']) {
    assert.ok(existsSync(join(ROOT, f)), f);
    assert.ok(precache.includes(f), `프리캐시 누락: ${f}`);
    assert.match(read(f), /시행일/);
  }
});

test('외부 스크립트를 불러오지 않는다 (통계는 config 설정 시에만 비콘 전송)', () => {
  for (const f of ['index.html', 'privacy.html', 'terms.html']) assert.ok(!/<script[^>]+src=["']https?:/i.test(read(f)), f);
});

test('유료 상품을 팔 때는 개발자 패널이 꺼져 있어야 한다', async () => {
  const cfg = await import('../js/config.js');
  if (cfg.PAID_FEATURES) assert.equal(cfg.DEV_TOOLS, false, 'PAID_FEATURES=true인데 DEV_TOOLS가 켜져 있음');
  assert.equal(typeof cfg.DEV_TOOLS, 'boolean');
});
