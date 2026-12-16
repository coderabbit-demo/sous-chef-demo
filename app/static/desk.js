const root = document.querySelector('#main');
const modal = document.querySelector('#modal');
const toast = document.querySelector('#toast');
const views = new Map([
  ['overview', 'Overview'], ['quick-order', 'Quick Order'],
  ['orders', 'Order History'], ['accounts', 'Accounts'], ['storefront', 'Storefront'],
]);
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const formatDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const dispatchBatchSize = 25;
const cart = new Map();
const state = { data: null, accountId: '', deliveryDate: '', dispatchDate: '', filter: '', orderRequest: '', toastTimer: null };

function escapeHTML(value) {
  const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, character => escapes[character]);
}

function money(cents) {
  return currency.format(cents / 100);
}

function day(value) {
  return formatDate.format(new Date(`${value}T12:00:00`));
}

function account(id = state.accountId) {
  return state.data.accounts.find(entry => entry.id === id);
}

function product(sku) {
  return state.data.catalog.find(entry => entry.sku === sku);
}

function priceFor(item) {
  return Math.round(item.price_cents * (10000 - account().discount_bps) / 10000);
}

async function api(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
  return data;
}

function notify(message) {
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  state.toastTimer = setTimeout(() => { toast.textContent = ''; }, 5200);
}

function heading(title, help, action = '') {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${help}</p></div>${action}</div>`;
}

function orderRows(orders) {
  if (!orders.length) return '<p class="panel-body muted">There are no orders yet.</p>';
  return `<div class="table-wrap"><table>
    <thead><tr><th>Order</th><th>Account</th><th>Delivery</th><th>ERP status</th><th class="numeric">Total</th></tr></thead>
    <tbody>${orders.map(order => `<tr>
      <td><button class="button small" data-order="${escapeHTML(order.order_id)}">${escapeHTML(order.order_id)}</button></td>
      <td>${escapeHTML(account(order.account_id)?.name ?? order.account_id)}</td>
      <td>${day(order.delivery_date)}</td><td><span class="pill">${escapeHTML(order.status)}</span></td>
      <td class="numeric">${money(order.total_cents)}</td></tr>`).join('')}</tbody></table></div>`;
}

function renderOverview() {
  const { accounts, catalog, orders } = state.data;
  const outOfStock = catalog.filter(item => item.stock === 0);
  const synced = orders.filter(order => order.status === 'Synced').length;
  root.innerHTML = `<section class="hero"><div><h1>Sales overview</h1>
    <p>Build orders, find approved substitutes and follow deliveries across your accounts.</p></div>
    <a class="button light" href="#quick-order">+ Create order</a></section>
    <section class="metrics" aria-label="Sales metrics">
      <div class="metric"><span>Order value</span><strong>${money(orders.reduce((sum, order) => sum + order.total_cents, 0))}</strong><small>${orders.length} orders in the workspace</small></div>
      <div class="metric"><span>ERP handoffs</span><strong>${synced}</strong><small>Synced orders</small></div>
      <div class="metric"><span>Assigned accounts</span><strong>${accounts.length}</strong><small>New York territory</small></div>
    </section>
    <div class="dashboard">
      <section class="panel"><div class="panel-heading"><div><h2>Recent orders</h2><p>Order and delivery status</p></div><a class="button small" href="#orders">View orders</a></div>${orderRows(orders.slice(0, 6))}</section>
      <section class="panel"><div class="panel-heading"><div><h2>Out of stock</h2><p>Check alternate products before you order</p></div></div>
      <div class="panel-body">${outOfStock.map(item => `<div class="list-item"><div><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.sku)} · ${item.pack_size} per case</small></div><button class="button small" data-substitutes="${escapeHTML(item.sku)}">Alternatives</button></div>`).join('') || '<p class="message">All products are in stock.</p>'}</div></section>
    </div>`;
}

function stockPill(quantity) {
  if (quantity === 0) return '<span class="pill stock-out">Out of stock</span>';
  return `<span class="pill${quantity < 10 ? ' low' : ''}">${quantity} cases</span>`;
}

function showCatalog() {
  const query = state.filter.trim().toLowerCase();
  const products = state.data.catalog.filter(item => [item.sku, item.name, item.family]
    .some(field => field.toLowerCase().includes(query)));
  document.querySelector('#catalog-rows').innerHTML = products.map(item => `<tr>
    <td><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.sku)} · ${item.pack_size} per case</small></td>
    <td>${stockPill(item.stock)}</td><td class="numeric">${money(priceFor(item))}</td>
    <td class="numeric">${item.stock > 0
      ? `<button class="button small" aria-label="Add ${escapeHTML(item.name)}" data-add="${escapeHTML(item.sku)}">+ Add</button>`
      : `<button class="button small" data-substitutes="${escapeHTML(item.sku)}">Alternatives</button>`}</td></tr>`).join('')
    || '<tr><td colspan="4">No products match your search.</td></tr>';
}

function showCart() {
  const cartLines = [...cart].map(([sku, cases]) => ({ item: product(sku), cases }));
  const total = cartLines.reduce((sum, line) => sum + priceFor(line.item) * line.cases, 0);
  document.querySelector('#cart-lines').innerHTML = cartLines.length ? cartLines.map(({ item, cases }) => `
    <div class="list-item"><div><strong>${escapeHTML(item.name)}</strong><small>${money(priceFor(item))} / case</small></div>
      <input type="number" min="1" max="${item.stock}" step="1" value="${cases}" data-quantity="${escapeHTML(item.sku)}" aria-label="Cases of ${escapeHTML(item.name)}">
      <button class="button small" data-remove="${escapeHTML(item.sku)}" aria-label="Remove ${escapeHTML(item.name)}">×</button></div>`).join('')
    : '<p class="cart-note">Add products from the catalog to start an order.</p>';
  document.querySelector('#total-price').textContent = money(total);
  document.querySelector('#submit-order').disabled = cartLines.length === 0;
}

function renderQuickOrder() {
  root.innerHTML = `${heading('Quick Order', 'Build a case order for one of your assigned accounts.')}
    <div class="order-layout">
      <section class="panel"><div class="panel-heading"><h2>Product catalog</h2></div>
        <div class="catalog-filter"><input type="search" id="catalog-filter" value="${escapeHTML(state.filter)}" aria-label="Search products" placeholder="Search products, SKUs, or categories"></div>
        <div class="table-wrap"><table><thead><tr><th>Product</th><th>Availability</th><th class="numeric">Case price</th><th><span aria-label="Action"></span></th></tr></thead><tbody id="catalog-rows"></tbody></table></div>
      </section>
      <section class="panel"><div class="panel-heading"><h2>Order details</h2></div>
        <form class="panel-body" id="order-form"><div class="form-row"><label>Account
          <select name="account">${state.data.accounts.map(entry => `<option value="${escapeHTML(entry.id)}" ${entry.id === state.accountId ? 'selected' : ''}>${escapeHTML(entry.name)}</option>`).join('')}</select></label>
          <label>Delivery date<input name="delivery" type="date" min="${state.data.today}" value="${escapeHTML(state.deliveryDate)}" required></label></div>
          <div id="cart-lines"></div><div class="total"><span>Order total</span><span id="total-price"></span></div>
          <p id="order-error" role="alert" class="error"></p><button class="button primary full" type="submit" id="submit-order">Submit to ERP</button>
        </form></section>
    </div>`;
  showCatalog();
  showCart();
}

function dispatchOrders(deliveryDate) {
  return state.data.orders.filter(order => order.delivery_date === deliveryDate && order.status === 'Synced');
}

async function copyDispatchBatch(button) {
  const deliveryDate = state.dispatchDate;
  const eligibleOrders = dispatchOrders(deliveryDate);
  const batch = eligibleOrders.slice(0, dispatchBatchSize);
  if (!batch.length) return;

  button.disabled = true;
  try {
    const rows = batch.map(order => {
      const date = new Date(order.delivery_date).toLocaleDateString();
      return [date, order.order_id].join('\t');
    });
    await navigator.clipboard.writeText(rows.join('\n'));
    notify(`Copied ${batch.length} of ${eligibleOrders.length} dispatch orders for ${deliveryDate}.`);
  } catch {
    notify('Could not copy the dispatch batch. Try again.');
  } finally {
    button.disabled = false;
  }
}

function renderOrders() {
  const dates = [...new Set(state.data.orders.filter(order => order.status === 'Synced')
    .map(order => order.delivery_date))].sort();
  if (!dates.includes(state.dispatchDate)) {
    state.dispatchDate = dates.find(date => date >= state.data.today) ?? dates.at(-1) ?? '';
  }
  const dispatchBatch = dates.length ? `
    <section class="panel"><div class="panel-heading"><div>
      <h2>Dispatch batch</h2><p>Copy the delivery date and synced order IDs for the receiving console.</p></div>
      <label>Delivery date <select id="dispatch-date">
        ${dates.map(date => `<option value="${escapeHTML(date)}"${date === state.dispatchDate ? ' selected' : ''}>${escapeHTML(date)}</option>`).join('')}
      </select></label>
      <button class="button small" type="button" data-copy-dispatch>Copy dispatch batch</button></div></section>` : '';
  root.innerHTML = `${heading('Order History', 'Follow orders and view their ERP references.', '<a class="button primary" href="#quick-order">+ Create order</a>')}
    ${dispatchBatch}
    <section class="panel"><div class="panel-heading"><h2>All orders</h2><span class="muted">${state.data.orders.length} total</span></div>${orderRows(state.data.orders)}</section>`;
}

function renderAccounts() {
  root.innerHTML = `${heading('Accounts', 'Your assigned kitchens and delivery schedules.')}
    <div class="account-grid">${state.data.accounts.map(entry => `<section class="account-card">
      <span class="pill">${escapeHTML(entry.tier)}</span><h2>${escapeHTML(entry.name)}</h2><p>${escapeHTML(entry.territory)}</p>
      <dl><div><dt>Primary contact</dt><dd>${escapeHTML(entry.contact)}</dd></div><div><dt>Delivery days</dt><dd>${escapeHTML(entry.delivery)}</dd></div><div><dt>Market</dt><dd>${escapeHTML(entry.market)}</dd></div></dl>
      <button class="button" data-account="${escapeHTML(entry.id)}">Start order</button>
    </section>`).join('')}</div>`;
}

function renderStorefront() {
  const products = state.data.catalog.filter(item => item.stock === 0);
  root.innerHTML = `${heading('Storefront preview', 'Review what a shopper sees when an item is unavailable.')}
    <section class="panel"><div class="panel-heading"><h2>Unavailable products</h2></div>
      <div class="panel-body">${products.map(item => `<div class="list-item"><div><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.sku)} · ${escapeHTML(item.family)}</small></div>
      <button class="button small" data-substitutes="${escapeHTML(item.sku)}">Show alternatives</button></div>`).join('') || '<p class="message">Everything is available.</p>'}</div></section>`;
}

const screens = new Map([['overview', renderOverview], ['quick-order', renderQuickOrder],
  ['orders', renderOrders], ['accounts', renderAccounts], ['storefront', renderStorefront]]);

function render() {
  if (!state.data) return;
  const requested = location.hash.slice(1);
  const view = views.has(requested) ? requested : 'overview';
  document.querySelector('#breadcrumb').textContent = `Sales Desk / ${views.get(view)}`;
  document.querySelectorAll('[data-view]').forEach(link => {
    if (link.dataset.view === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  screens.get(view)();
}

function openModal(title, content) {
  modal.innerHTML = `<div class="panel-heading"><h2 id="modal-title">${escapeHTML(title)}</h2>
    <form method="dialog"><button class="button small" aria-label="Close dialog">Close</button></form></div><div class="panel-body">${content}</div>`;
  if (!modal.open) modal.showModal();
}

async function openSubstitutions(sku) {
  const data = await api(`/api/substitutions?sku=${encodeURIComponent(sku)}`);
  const allowAdd = location.hash === '#quick-order';
  const content = data.alternatives.map(item => `<div class="list-item"><div><strong>${escapeHTML(item.name)}</strong>
    <small>${escapeHTML(item.origin)} · ${item.pack_size} per case · ${item.stock} cases</small></div>
    ${allowAdd ? `<button class="button small" data-add="${escapeHTML(item.sku)}">+ Add case</button>` : `<strong>${money(item.price_cents)}</strong>`}</div>`).join('');
  openModal(`Alternatives for ${data.product.name}`, content || '<p class="message">There are no eligible substitutions for this item.</p>');
}

function openOrder(orderId) {
  const order = state.data.orders.find(entry => entry.order_id === orderId);
  if (!order) return;
  openModal(order.order_id, `<p class="message">${escapeHTML(account(order.account_id)?.name)} · Delivery ${day(order.delivery_date)} · ERP ${escapeHTML(order.erp_reference)}</p>
    ${order.lines.map(line => `<div class="list-item"><div><strong>${escapeHTML(line.name)}</strong><small>${line.cases} cases</small></div><strong>${money(line.line_total_cents)}</strong></div>`).join('')}
    <div class="total"><span>Order total</span><span>${money(order.total_cents)}</span></div>`);
}

document.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button || !state.data) return;
  const { add, remove, substitutes, order, account: accountId } = button.dataset;
  if (add) {
    const item = product(add);
    const next = (cart.get(add) || 0) + 1;
    if (next > item.stock) return notify('No more cases are available.');
    cart.set(add, next);
    state.orderRequest = '';
    if (modal.open) modal.close();
    showCart();
    notify(`Added ${item.name}.`);
  } else if (remove) {
    cart.delete(remove);
    state.orderRequest = '';
    showCart();
  } else if (substitutes) {
    button.disabled = true;
    try { await openSubstitutions(substitutes); }
    catch (error) { notify(error.message); }
    finally { button.disabled = false; }
  } else if (button.hasAttribute('data-copy-dispatch')) {
    await copyDispatchBatch(button);
  } else if (order) {
    openOrder(order);
  } else if (accountId) {
    state.accountId = accountId;
    state.orderRequest = '';
    location.hash = 'quick-order';
  }
});

document.addEventListener('input', event => {
  if (event.target.id !== 'catalog-filter') return;
  state.filter = event.target.value;
  showCatalog();
});

document.addEventListener('change', event => {
  const field = event.target;
  if (field.id === 'dispatch-date') {
    state.dispatchDate = field.value;
    return;
  }
  if (!field.closest('#order-form')) return;
  if (field.name === 'account') {
    state.accountId = field.value;
    showCatalog();
    showCart();
  } else if (field.name === 'delivery') {
    state.deliveryDate = field.value;
  } else if (field.dataset.quantity) {
    if (!field.checkValidity() || !field.value) {
      field.value = cart.get(field.dataset.quantity);
      notify('Enter a whole case count within available stock.');
      return;
    }
    cart.set(field.dataset.quantity, Number(field.value));
    showCart();
  } else {
    return;
  }
  state.orderRequest = '';
});

document.addEventListener('submit', async event => {
  if (event.target.id !== 'order-form') return;
  event.preventDefault();
  const button = document.querySelector('#submit-order');
  const errorElement = document.querySelector('#order-error');
  if (button.disabled) return;
  button.disabled = true;
  errorElement.textContent = '';
  state.orderRequest ||= crypto.randomUUID();
  try {
    const result = await api('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': state.orderRequest },
      body: JSON.stringify({ account_id: state.accountId, delivery_date: state.deliveryDate,
        items: [...cart].map(([sku, cases]) => ({ sku, cases })) }),
    });
    state.data = await api('/api/desk');
    cart.clear();
    state.orderRequest = '';
    location.hash = 'orders';
    notify(`${result.order_id} synced to ERP.`);
  } catch (error) {
    errorElement.textContent = error.message;
    button.disabled = false;
  }
});

window.addEventListener('hashchange', render);

try {
  state.data = await api('/api/desk');
  state.accountId = state.data.accounts[0].id;
  state.deliveryDate = state.data.today;
  render();
} catch (error) {
  root.innerHTML = `<p class="error" role="alert">${escapeHTML(error.message)}</p>`;
}
