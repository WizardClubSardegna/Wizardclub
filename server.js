const express = require('express');
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const mongoUri = process.env.MONGODB_URI;
const botToken = process.env.BOT_TOKEN;
const primaryChatId = process.env.CHAT_ID || '8903263034';
const adminIds = (process.env.ADMIN_IDS || '8903263034,9124205807,8883520184')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);

app.use(express.json({ limit: '1mb' }));

// Serve la cartella "pubblico" se presente
const publicDir = path.join(__dirname, 'pubblico');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
}

// Serve index.html e gli eventuali video .mp4 presenti nella cartella principale
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/index.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const allowedVideos = new Set([
  'VID_20261205_210307_281.mp4',
  'VID_20261205_210307_502.mp4',
  'VID_20261207_131559_085.mp4',
  'VID_20261207_131603_445.mp4'
]);

app.get('/:filename', (req, res, next) => {
  const { filename } = req.params;
  if (!allowedVideos.has(filename)) {
    return next();
  }
  const rootVideoPath = path.join(__dirname, filename);
  if (fs.existsSync(rootVideoPath)) {
    return res.sendFile(rootVideoPath);
  }
  return next();
});

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true });
});

app.get('/api/config', (req, res) => {
  res.json({
    ok: true,
    dbConnected: mongoose.connection.readyState === 1,
    hasMongoUri: Boolean(mongoUri),
    hasBotToken: Boolean(botToken),
    primaryChatId,
    adminCount: adminIds.length
  });
});

const orderSchema = new mongoose.Schema(
  {
    items: [
      {
        categoria: { type: String, required: true },
        listino: { type: String, default: '' },
        titolo: { type: String, required: true },
        quantita: { type: String, required: true },
        prezzo: { type: mongoose.Schema.Types.Mixed, default: null },
        nota: { type: String, default: '' }
      }
    ],
    totalIndicativo: { type: Number, default: 0 },
    message: { type: String, default: '' },
    telegramUser: {
      id: { type: mongoose.Schema.Types.Mixed, default: null },
      username: { type: String, default: '' },
      firstName: { type: String, default: '' },
      lastName: { type: String, default: '' }
    }
  },
  { timestamps: true }
);

const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);

async function notifyTelegramAdmins(text) {
  if (!botToken || typeof fetch !== 'function') return;

  const recipients = Array.from(new Set([primaryChatId, ...adminIds].filter(Boolean)));
  for (const targetId of recipients) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: targetId,
          text: String(text || '').slice(0, 4000)
        })
      });
      if (!response.ok) {
        console.error(`Telegram API ha risposto con stato ${response.status} per chat ${targetId}`);
      }
    } catch (err) {
      console.error('Errore invio notifica Telegram:', err.message);
    }
  }
}

app.post('/api/orders', async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ ok: false, error: 'Database non connesso' });
    }

    const { items = [], totalIndicativo = 0, message = '', telegramUser = null } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Carrello vuoto' });
    }

    const saved = await Order.create({
      items,
      totalIndicativo: Number(totalIndicativo) || 0,
      message: String(message || '').slice(0, 2500),
      telegramUser
    });

    const userLabel = telegramUser
      ? `${telegramUser.firstName || ''} ${telegramUser.lastName || ''} (@${telegramUser.username || 'n/a'}, ID: ${telegramUser.id || 'n/a'})`.trim()
      : 'Utente Web / Mini App';

    const header = `🆕 Nuovo ordine #${saved._id}\nUtente: ${userLabel}\n\n`;
    await notifyTelegramAdmins(header + String(message || ''));

    return res.status(201).json({ ok: true, orderId: saved._id });
  } catch (err) {
    console.error('Errore salvataggio ordine:', err.message);
    return res.status(500).json({ ok: false, error: 'Errore interno del server' });
  }
});

async function connectMongoWithRetry() {
  if (!mongoUri) {
    console.error('Attenzione: variabile MONGODB_URI mancante nelle Environment Variables di Render');
    return;
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('Connesso a MongoDB');
  } catch (err) {
    console.error('Errore connessione MongoDB:', err.message);
    setTimeout(connectMongoWithRetry, 5000);
  }
}

app.listen(PORT, () => {
  console.log(`Server in ascolto sulla porta ${PORT}`);
  connectMongoWithRetry();
});
