require('dotenv').config();
const path = require('node:path');
const express = require('express');
const db = require('./db');
const efi = require('./efi');
const wa = require('./whatsapp');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`;

app.get('/api/products', (_req, res) => {
  const rows = db.prepare('SELECT id, name, price_cents, description FROM products WHERE active = 1').all();
  res.json(rows);
});

app.post('/api/checkout', async (req, res) => {
  try {
    const { productId, customerName, customerEmail } = req.body || {};
    if (!productId || !customerName) {
      return res.status(400).json({ error: 'productId e customerName são obrigatórios' });
    }
    const product = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(productId);
    if (!product) return res.status(404).json({ error: 'produto não encontrado' });

    const txid = efi.newTxid();
    const { charge, qr } = await efi.createPixCharge({
      txid,
      amountCents: product.price_cents,
      customerName,
      productName: product.name,
    });

    db.prepare(
      `INSERT INTO orders (txid, product_id, customer_name, customer_email, amount_cents)
       VALUES (?, ?, ?, ?, ?)`
    ).run(txid, product.id, customerName, customerEmail || null, product.price_cents);

    res.json({
      txid,
      amount_cents: product.price_cents,
      pix_copia_cola: qr.qrcode,
      pix_qr_image: qr.imagemQrcode,
      expiracao_segundos: charge.calendario?.expiracao || 1800,
    });
  } catch (err) {
    console.error('[checkout] erro:', err);
    res.status(500).json({ error: err.message || 'erro interno' });
  }
});

app.get('/api/order/:txid', (req, res) => {
  const order = db.prepare('SELECT txid, status, amount_cents FROM orders WHERE txid = ?').get(req.params.txid);
  if (!order) return res.status(404).json({ error: 'não encontrado' });
  res.json(order);
});

// Webhook do Efí. A Efí envia POST em /pix (ou /pix/) com { pix: [{ txid, ... }] }.
// Também envia GET em /webhook (ou configurado) como verificação.
app.post('/webhook/efi/pix', async (req, res) => {
  res.sendStatus(200); // confirma recebimento primeiro
  try {
    const events = Array.isArray(req.body?.pix) ? req.body.pix : [];
    for (const ev of events) {
      await handlePaid(ev.txid);
    }
  } catch (err) {
    console.error('[webhook] erro:', err);
  }
});

async function handlePaid(txid) {
  const order = db.prepare('SELECT * FROM orders WHERE txid = ?').get(txid);
  if (!order) return;
  if (order.status === 'paid' && order.notified === 1) return;

  // Confirma com a Efí (fonte da verdade) antes de marcar como pago.
  let confirmed = false;
  try {
    const detail = await efi.getCharge(txid);
    confirmed = detail?.status === 'CONCLUIDA';
  } catch (e) {
    console.error('[webhook] falha ao consultar Efí:', e.message);
    return;
  }
  if (!confirmed) return;

  const product = db.prepare('SELECT name FROM products WHERE id = ?').get(order.product_id);
  db.prepare("UPDATE orders SET status='paid', paid_at=datetime('now') WHERE txid=?").run(txid);

  const sent = await wa.notifyOrder({
    productName: product?.name || 'Produto',
    amountCents: order.amount_cents,
    customerName: order.customer_name,
    siteUrl: PUBLIC_URL,
  });
  if (sent) {
    db.prepare('UPDATE orders SET notified=1 WHERE txid=?').run(txid);
  }
}

// Permite registrar o webhook na Efí sob demanda.
app.post('/admin/ensure-webhook', async (_req, res) => {
  const url = `${PUBLIC_URL}/webhook/efi/pix`;
  const r = await efi.ensureWebhook(url);
  res.json({ url, ...r });
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => {
  console.log(`[server] ouvindo em http://localhost:${PORT}`);
  console.log(`[server] PUBLIC_URL = ${PUBLIC_URL}`);
  wa.init();
});
