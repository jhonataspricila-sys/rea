# Game Store — Pix (Efí) + WhatsApp

Loja simples de produtos digitais. Checkout por Pix na Efí e, quando a Efí
confirma o pagamento, um aviso é enviado por WhatsApp no formato:

```
*Compra aprovada*
Produto: <nome>
Valor: R$ 00,00
Cliente: <nome do cliente>
<link do site>
```

## O que você precisa

1. **Conta na Efí Bank** com aplicação Pix criada.
   - `Client ID`, `Client Secret` e certificado `.p12` (produção).
   - Uma chave Pix cadastrada no app Efí (vai receber o dinheiro).
2. **Número de WhatsApp** que vai mandar o aviso.
   - Modo `dm`: o número manda para você mesmo (recomendado, mais seguro).
   - Modo `channel`: o número precisa ser **admin do canal** que vai receber o aviso.
   Aviso: a biblioteca `whatsapp-web.js` não é oficial; o WhatsApp pode banir o número.
3. **Domínio + HTTPS** apontando para a VPS (a Efí só aceita webhook HTTPS válido).

## Deploy na VPS Hostinger (Ubuntu)

```bash
# 1. Node 20 + build tools (better-sqlite3 e puppeteer precisam)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs build-essential python3 \
  chromium-browser libnss3 libatk-bridge2.0-0 libxkbcommon0 libgbm1 libasound2

# 2. Copie o projeto para /opt/game-store e o .p12 para /opt/game-store/certs/
sudo mkdir -p /opt/game-store/certs
# scp game-store/ ...  e scp producao.p12 /opt/game-store/certs/

cd /opt/game-store
cp .env.example .env
# edite .env com seus dados
npm ci --omit=dev

# 3. Rode uma vez no terminal para escanear o QR do WhatsApp
node src/server.js
# escaneie o QR com seu celular, confira "WA Conectado" e CTRL+C

# 4. Rode permanente com PM2
sudo npm i -g pm2
pm2 start src/server.js --name game-store
pm2 save && pm2 startup
```

Coloque Nginx na frente com Let's Encrypt para `PUBLIC_URL` (HTTPS).

## Registrar o webhook na Efí

Depois do deploy, com `PUBLIC_URL` apontando para o domínio:

```bash
curl -X POST https://seudominio.com/admin/ensure-webhook
```

Isto chama a Efí registrando `https://seudominio.com/webhook/efi/pix` como
destino dos avisos de Pix recebido.

## Cadastrando produtos

O banco é SQLite em `data/store.db`. Para adicionar um produto:

```bash
sqlite3 data/store.db \
  "INSERT INTO products (name, price_cents, description, delivery_url)
   VALUES ('Nome do produto', 4990, 'Descrição curta', 'https://link-do-arquivo');"
```

## Fluxo

1. Cliente abre o site, escolhe o produto, digita o nome e gera o Pix.
2. Efí devolve o QR + copia-e-cola; a página mostra e fica em polling.
3. Cliente paga. A Efí chama `POST /webhook/efi/pix` com o `txid`.
4. O servidor confirma com a Efí (`GET /v2/cob/:txid`) e, se `CONCLUIDA`,
   marca o pedido como pago e dispara a mensagem no WhatsApp.
5. A página do cliente vê o pedido como pago no próximo poll.

## Modo canal do WhatsApp

Se escolher `WHATSAPP_MODE=channel`:

1. Rode o servidor uma vez; ele lista todos os canais do número no console,
   com o ID (`...@newsletter`).
2. Copie o ID do seu canal para `WHATSAPP_CHANNEL_ID` no `.env` e reinicie.

Se o WhatsApp bloquear a biblioteca para postar em canal (pode acontecer),
troque para `WHATSAPP_MODE=dm` e encaminhe manualmente.
