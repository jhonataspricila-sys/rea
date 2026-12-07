const path = require('node:path');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

let client = null;
let ready = false;

function init() {
  if (client) return client;
  client = new Client({
    authStrategy: new LocalAuth({
      dataPath: path.join(__dirname, '..', 'data', 'wa-session'),
    }),
    puppeteer: {
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    },
  });

  client.on('qr', (qr) => {
    console.log('\n[WA] Escaneie o QR code abaixo no WhatsApp do seu celular:');
    qrcode.generate(qr, { small: true });
  });

  client.on('ready', async () => {
    ready = true;
    console.log('[WA] Conectado.');
    if (process.env.WHATSAPP_MODE === 'channel') {
      try {
        const channels = await client.getChannels();
        console.log('[WA] Canais disponíveis para este número:');
        for (const c of channels) {
          console.log(`  - ${c.name}  ->  ${c.id?._serialized || c.id}`);
        }
        console.log('[WA] Copie o ID do seu canal para WHATSAPP_CHANNEL_ID no .env');
      } catch (e) {
        console.log('[WA] Não foi possível listar canais:', e.message);
      }
    }
  });

  client.on('auth_failure', (m) => console.error('[WA] Falha de auth:', m));
  client.on('disconnected', (r) => {
    ready = false;
    console.error('[WA] Desconectado:', r);
  });

  client.initialize();
  return client;
}

async function notifyOrder({ productName, amountCents, customerName, siteUrl }) {
  if (!client || !ready) {
    console.warn('[WA] Cliente ainda não pronto; mensagem descartada.');
    return false;
  }
  const valor = (amountCents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
  const body = [
    '*Compra aprovada*',
    `Produto: ${productName}`,
    `Valor: ${valor}`,
    `Cliente: ${customerName}`,
    siteUrl,
  ].join('\n');

  const mode = process.env.WHATSAPP_MODE || 'dm';
  try {
    if (mode === 'channel') {
      const chId = process.env.WHATSAPP_CHANNEL_ID;
      if (!chId) throw new Error('WHATSAPP_CHANNEL_ID não configurado');
      const channel = await client.getChatById(chId);
      await channel.sendMessage(body);
    } else {
      const number = process.env.WHATSAPP_OWNER_NUMBER;
      if (!number) throw new Error('WHATSAPP_OWNER_NUMBER não configurado');
      await client.sendMessage(`${number}@c.us`, body);
    }
    return true;
  } catch (e) {
    console.error('[WA] Erro ao enviar:', e.message);
    return false;
  }
}

module.exports = { init, notifyOrder };
