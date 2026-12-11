import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('PN-3072 offers Sales Desk contact when the storefront has no substitutes', async (t) => {
  const product = { sku: 'PN-3072', name: 'Chickpea flour', family: 'Specialty flours', stock: 0 };
  const modal = {
    open: false,
    showModal() { this.open = true; },
  };
  const elements = { '#main': {}, '#modal': modal, '#breadcrumb': {}, '#toast': {} };
  const listeners = new Map();
  t.mock.method(globalThis, 'fetch', async (path) => {
    if (path === '/api/desk') {
      return Response.json({ accounts: [{ id: 'AC-201' }], catalog: [product] });
    }
    assert.equal(path, '/api/substitutions?sku=PN-3072');
    return Response.json({ product, alternatives: [] });
  });
  Object.assign(globalThis, {
    document: {
      querySelector: (selector) => elements[selector],
      querySelectorAll: () => [],
      addEventListener: (event, listener) => listeners.set(event, listener),
    },
    location: { hash: '#storefront' },
    window: { addEventListener() {} },
  });
  t.after(() => {
    delete globalThis.document;
    delete globalThis.location;
    delete globalThis.window;
  });

  const script = await readFile(new URL('../app/static/desk.js', import.meta.url), 'utf8');
  await import(`data:text/javascript,${encodeURIComponent(script)}`);
  assert.match(elements['#main'].innerHTML, /data-substitutes="PN-3072"/);

  const button = { dataset: { substitutes: product.sku } };
  await listeners.get('click')({ target: { closest: () => button } });

  assert.equal(modal.open, true);
  assert.match(modal.innerHTML, /There are no eligible substitutions for this item\./);
  const contact = modal.innerHTML.match(/<a\b[^>]*href="([^"]+)"[^>]*>Contact Sales Desk<\/a>/);
  assert.ok(contact, 'The empty dialog should contain a Contact Sales Desk link');
  const destination = new URL(contact[1]);
  assert.equal(destination.protocol, 'mailto:');
  assert.equal(destination.pathname, 'sales@marketline.example');
  assert.equal(destination.searchParams.get('subject'), 'Availability inquiry for PN-3072');
});
