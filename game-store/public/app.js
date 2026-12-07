const brl = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

async function loadProducts() {
  const r = await fetch('/api/products');
  const items = await r.json();
  const grid = document.getElementById('catalog');
  grid.innerHTML = '';
  for (const p of items) {
    const el = document.createElement('article');
    el.className = 'card';
    el.innerHTML = `
      <h3></h3>
      <p></p>
      <div class="price"></div>
      <button>Comprar</button>
    `;
    el.querySelector('h3').textContent = p.name;
    el.querySelector('p').textContent = p.description || '';
    el.querySelector('.price').textContent = brl(p.price_cents);
    el.querySelector('button').addEventListener('click', () => openCheckout(p));
    grid.appendChild(el);
  }
}

let pollTimer = null;
function openCheckout(p) {
  const dlg = document.getElementById('checkout');
  document.getElementById('pname').textContent = p.name;
  document.getElementById('pprice').textContent = brl(p.price_cents);
  document.getElementById('pix').hidden = true;
  document.getElementById('form').reset();
  dlg.dataset.productId = p.id;
  dlg.showModal();
}

document.getElementById('form').addEventListener('submit', async (e) => {
  const dlg = document.getElementById('checkout');
  if (e.submitter?.value !== 'pay') {
    clearInterval(pollTimer);
    return;
  }
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = {
    productId: Number(dlg.dataset.productId),
    customerName: fd.get('customerName'),
    customerEmail: fd.get('customerEmail'),
  };
  const r = await fetch('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    alert('Erro ao gerar Pix');
    return;
  }
  const data = await r.json();
  const img = document.getElementById('pixImg');
  img.src = data.pix_qr_image;
  document.getElementById('pixCode').value = data.pix_copia_cola;
  document.getElementById('status').textContent = 'Aguardando pagamento…';
  document.getElementById('status').classList.remove('paid');
  document.getElementById('pix').hidden = false;
  startPolling(data.txid);
});

document.getElementById('copy').addEventListener('click', async () => {
  const code = document.getElementById('pixCode').value;
  try {
    await navigator.clipboard.writeText(code);
    document.getElementById('copy').textContent = 'Copiado!';
    setTimeout(() => (document.getElementById('copy').textContent = 'Copiar código'), 1500);
  } catch {}
});

function startPolling(txid) {
  clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    const r = await fetch(`/api/order/${txid}`);
    if (!r.ok) return;
    const o = await r.json();
    if (o.status === 'paid') {
      clearInterval(pollTimer);
      const s = document.getElementById('status');
      s.textContent = 'Pagamento aprovado! Obrigado.';
      s.classList.add('paid');
    }
  }, 4000);
}

loadProducts();
