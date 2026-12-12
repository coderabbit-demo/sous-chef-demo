import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('the PN-3072 storefront dialog offers Sales Desk email when no substitutes qualify', async () => {
  const product = { sku: 'PN-3072', name: 'Chickpea flour', family: 'Specialty flours', stock: 0 };
  const main = {};
  const modal = {
    open: false,
    showModal() { this.open = true; },
  };
  const elements = new Map([['#main', main], ['#modal', modal], ['#breadcrumb', {}]]);
  const listeners = new Map();
  globalThis.document = {
    querySelector: selector => elements.get(selector),
    querySelectorAll: () => [],
    addEventListener: (type, handler) => listeners.set(type, handler),
  };
  globalThis.window = { addEventListener() {} };
  globalThis.location = { hash: '#storefront' };
  globalThis.fetch = async path => {
    assert.ok(['/api/desk', '/api/substitutions?sku=PN-3072'].includes(path), path);
    const data = path === '/api/desk'
      ? { accounts: [{ id: 'AC-201' }], catalog: [product], today: '2026-12-12' }
      : { product, alternatives: [] };
    return { ok: true, json: async () => data };
  };

  const source = await readFile(new URL('../app/static/desk.js', import.meta.url), 'utf8');
  await import(`data:text/javascript,${encodeURIComponent(source)}`);
  assert.match(main.innerHTML, /data-substitutes="PN-3072">Show alternatives/);

  const trigger = { dataset: { substitutes: product.sku } };
  await listeners.get('click')({ target: { closest: selector => selector === 'button' ? trigger : null } });

  assert.equal(modal.open, true);
  assert.match(modal.innerHTML, /There are no eligible substitutions/);
  assert.match(modal.innerHTML, /<a [^>]*href="mailto:sales@marketline\.example\?subject=Availability%20for%20PN-3072"[^>]*>Contact the Sales Desk<\/a>/);
});
