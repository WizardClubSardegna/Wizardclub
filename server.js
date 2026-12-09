const express = require('express');
const mongoose = require('mongoose');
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

app.use(express.json());

// Serve i file della Mini App e la cartella pubblico
app.use(express.static(path.join(__dirname, 'pubblico')));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Verifica stato del server
app.get('/health', (req, res) => {
  res.status(200).json({ ok: true });
});

// Esempio endpoint per leggere la configurazione base (senza esporre segreti)
app.get('/api/config', (req, res) => {
  res.json({
    hasBotToken: Boolean(botToken),
    primaryChatId,
    adminCount: adminIds.length
  });
});

async function startServer() {
  try {
    if (!mongoUri) {
      throw new Error('Variabile d’ambiente MONGODB_URI non impostata su Render');
    }

    await mongoose.connect(mongoUri);
    console.log('Connesso a MongoDB');

    app.listen(PORT, () => {
      console.log(`Server in ascolto sulla porta ${PORT}`);
    });
  } catch (error) {
    console.error('Errore avvio server:', error.message);
    process.exit(1);
  }
}

startServer();
