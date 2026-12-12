import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('only the storefront empty alternatives dialog offers a Sales Desk draft', async () => {
  const flour = { sku: 'PN-3072', name: 'Chickpea flour', stock: 0 };
  const tomatoes = { sku: 'PR-1042', name: 'Heirloom tomatoes', stock: 0 };
  const catalog = [flour, tomatoes];
  const substitute = {
    sku: 'PR-1088', name: 'Vine-ripened tomatoes', origin: 'California',
    pack_size: 6, stock: 38, price_cents: 2475,
  };
  const modal = {
    open: false,
    showModal() { this.open = true; },
  };
  const main = {};
  const elements = { '#main': main, '#modal': modal, '#breadcrumb': {} };
  let click;
  globalThis.document = {
    querySelector: selector => elements[selector],
    querySelectorAll: () => [],
    addEventListener(type, listener) {
      if (type === 'click') click = listener;
    },
  };
  globalThis.window = { addEventListener() {} };
  globalThis.location = { hash: '#storefront' };
  globalThis.fetch = async path => {
    if (path === '/api/desk') {
      return { ok: true, json: async () => ({ catalog, accounts: [{ id: 'test-account' }], today: '2026-01-01' }) };
    }
    const product = catalog.find(item => path === `/api/substitutions?sku=${item.sku}`);
    assert.ok(product, `Unexpected request: ${path}`);
    return { ok: true, json: async () => ({ product, alternatives: product === tomatoes ? [substitute] : [] }) };
  };

  const script = await readFile(new URL('../app/static/desk.js', import.meta.url), 'utf8');
  await import(`data:text/javascript,${encodeURIComponent(script)}`);

  const showAlternatives = sku => click({
    target: { closest: () => ({ dataset: { substitutes: sku } }) },
  });

  assert.match(main.innerHTML, /data-substitutes="PN-3072">Show alternatives/);
  await showAlternatives(flour.sku);
  assert.ok(modal.open);
  assert.match(modal.innerHTML, /There are no eligible substitutions/);
  assert.match(modal.innerHTML, /Contact Sales Desk/);
  assert.match(modal.innerHTML, /demo address/i);
  const draft = modal.innerHTML.match(/href="(mailto:[^"]+)"/);
  assert.ok(draft, 'Expected a mailto draft link');
  const link = new URL(draft[1]);
  assert.equal(link.pathname, 'sales@marketline.example');
  assert.match(link.searchParams.get('subject'), /\bPN-3072\b/);

  await showAlternatives(tomatoes.sku);
  assert.match(modal.innerHTML, /Vine-ripened tomatoes/);
  assert.doesNotMatch(modal.innerHTML, /Contact Sales Desk/);

  location.hash = '#quick-order';
  await showAlternatives(flour.sku);
  assert.match(modal.innerHTML, /There are no eligible substitutions/);
  assert.doesNotMatch(modal.innerHTML, /Contact Sales Desk/);
});
