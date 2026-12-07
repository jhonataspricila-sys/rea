const crypto = require('node:crypto');
const EfiPay = require('sdk-node-apis-efi');

function client() {
  return new EfiPay({
    client_id: process.env.EFI_CLIENT_ID,
    client_secret: process.env.EFI_CLIENT_SECRET,
    certificate: process.env.EFI_CERT_PATH,
    sandbox: String(process.env.EFI_SANDBOX).toLowerCase() === 'true',
  });
}

function newTxid() {
  return crypto.randomBytes(16).toString('hex');
}

async function createPixCharge({ txid, amountCents, customerName, productName }) {
  const efi = client();
  const body = {
    calendario: { expiracao: 1800 },
    devedor: { nome: customerName.slice(0, 200) },
    valor: { original: (amountCents / 100).toFixed(2) },
    chave: process.env.EFI_PIX_KEY,
    solicitacaoPagador: productName.slice(0, 140),
  };
  const charge = await efi.pixCreateCharge({ txid }, body);
  const qr = await efi.pixGenerateQRCode({ id: charge.loc.id });
  return { charge, qr };
}

async function getCharge(txid) {
  const efi = client();
  return efi.pixDetailCharge({ txid });
}

async function ensureWebhook(url) {
  const efi = client();
  try {
    await efi.pixConfigWebhook(
      { chave: process.env.EFI_PIX_KEY },
      { webhookUrl: url }
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

module.exports = { createPixCharge, getCharge, ensureWebhook, newTxid };
