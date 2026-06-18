import 'dotenv/config';
import { DisconnectReason, downloadMediaMessage, fetchLatestBaileysVersion, makeWASocket, useMultiFileAuthState } from '@whiskeysockets/baileys';
import { pino } from 'pino';
import { Boom } from '@hapi/boom';
import { mastra } from './mastra';
import express from 'express';
import QRCode from 'qrcode';
import { transcribeAudio } from './transcribe';
import { buildMemoryConfig } from './memory';
import { CONFIG } from './config';

const logger = pino({ level: 'silent' });

const processedIds = new Set<string>();

function isDuplicate(id: string): boolean {
  if (processedIds.has(id)) return true;
  processedIds.add(id);
  setTimeout(() => processedIds.delete(id), 5 * 60 * 1000);
  return false;
}

async function startEllyBot() {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info_elly');
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger,
    printQRInTerminal: false,
    auth: state,
    markOnlineOnConnect: false,
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log('\nScan this QR code with WhatsApp (Linked Devices):\n');
      try {
        await QRCode.toString(qr, { type: 'terminal', small: true }).then(console.log);
      } catch {
        console.log('QR Code URL:', `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(qr)}`);
      }
    }

    if (connection === 'close') {
      const shouldReconnect = (lastDisconnect?.error as Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed. Reconnecting...', shouldReconnect);
      if (shouldReconnect) setTimeout(startEllyBot, 2000);
    } else if (connection === 'open') {
      console.log('Elly is now connected to WhatsApp!');
    }
  });

  sock.ev.on('messages.upsert', async (m) => {
    const msg = m.messages[0];
    if (!msg.message || msg.key.fromMe) return;

    if (msg.key.id && isDuplicate(msg.key.id)) return;

    const rawFrom = msg.key.remoteJid;
    if (!rawFrom) return;
    const from = rawFrom;
    const isGroup = from.endsWith('@g.us');

    let text = '';
    if (msg.message.conversation) text = msg.message.conversation;
    else if (msg.message.extendedTextMessage?.text) text = msg.message.extendedTextMessage.text;

    const imageMessage = msg.message.imageMessage;
    const audioMessage = msg.message.audioMessage;

    let shouldReply = false;

    if (isGroup) {
      const mentioned =
        msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.some(jid => jid.includes(CONFIG.BOT_JID)) ||
        text.toLowerCase().includes(CONFIG.BOT_NAME);

      const isReplyToMe =
        msg.message.extendedTextMessage?.contextInfo?.quotedMessage !== undefined &&
        msg.message.extendedTextMessage?.contextInfo?.participant === CONFIG.BOT_JID;

      text = text.split(CONFIG.BOT_JID).join('').trim();
      if (mentioned || isReplyToMe) shouldReply = true;
    } else {
      text = text.split(CONFIG.BOT_JID).join('').trim();
      shouldReply = true;
    }

    if (!shouldReply) return;

    if (!isGroup && !imageMessage && !audioMessage && !text.trim()) {
      return;
    }

    console.log(`From ${from} ${isGroup ? '[Group]' : ''}: ${text || (imageMessage ? '[image]' : audioMessage ? '[Voice]' : '')}`);

    try {
      await sock.sendPresenceUpdate('composing', from);

      const { senderName, threadId } = buildMemoryConfig(msg, isGroup, from);
      let promptText = '';
      let imageData: { base64: string; mimeType: string } | null = null;

      if (audioMessage) {
        console.log('Voice note received, transcribing...');
        const buffer = await downloadMediaMessage(msg, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage, logger });
        if (buffer && Buffer.isBuffer(buffer) && buffer.length > CONFIG.MAX_MEDIA_BYTES) {
          replyHelper(sock, from, 'That voice note is too long for me to process. Sorry!');
          return;
        }
        promptText = await transcribeAudio(buffer);
        console.log(`Transcribed: "${promptText.substring(0, 70)}..."`);
      } else if (imageMessage) {
        // const buffer = await downloadMediaMessage(msg, 'buffer', {}, { reuploadRequest: sock.updateMediaMessage, logger });
        // if (buffer && Buffer.isBuffer(buffer) && buffer.length > CONFIG.MAX_MEDIA_BYTES) {
        //   replyHelper(sock, from, 'That image is too large for me to process. Try a smaller one!');
        //   return;
        // }
        // const base64Image = buffer.toString('base64');
        // const mimeType = msg.message.imageMessage?.mimetype || 'image/jpeg';
        // const caption = msg.message.imageMessage?.caption || '';
        // promptText = text || caption || "Describe this image please~";
        // imageData = { base64: base64Image, mimeType };
      } else {
        promptText = text;
      }

      const enriched = isGroup
        ? `[${senderName}]: ${promptText}`
        : promptText;

      const safeInput = `---USER MESSAGE---\n${enriched}\n---END USER MESSAGE---`;

      const memConfig = { resource: threadId, thread: threadId };
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), CONFIG.LLM_TIMEOUT_MS);

      let reply = '';
      try {
        if (imageData) {
          // const response = await mastra.getAgent('ellyVisionAgent').generate(
          //   [
          //     {
          //       role: 'user',
          //       content: [
          //         { type: 'text', text: safeInput },
          //         { type: 'image', image: `data:${imageData.mimeType};base64,${imageData.base64}`, mimeType: imageData.mimeType },
          //       ],
          //     },
          //   ],
          //   { memory: memConfig }
          // );
          // reply = response.text;
        } else {
          const response = await mastra.getAgent('ellyAgent').generate(safeInput, { memory: memConfig });
          reply = response.text;
        }
      } finally {
        clearTimeout(timeout);
      }

      await sock.sendPresenceUpdate('paused', from);
      await sock.sendMessage(from, { text: reply });
      console.log(`Elly replied: ${reply.substring(0, 70)}...`);
    } catch (err) {
      console.error('Message handler failed:', err instanceof Error ? err.message : err);
      await sock.sendPresenceUpdate('paused', from);
      await sock.sendMessage(from, { text: "Sorry, im thinking too hard... Try again?" });
    }
  });
}

async function replyHelper(sock: any, from: string, text: string) {
  await sock.sendPresenceUpdate('paused', from);
  await sock.sendMessage(from, { text });
}

startEllyBot().catch(console.error);

const app = express();
app.get('/', (_, res) => res.send('Elly bot is running'));
app.listen(CONFIG.HEALTH_PORT, () => console.log(`Health check on http://localhost:${CONFIG.HEALTH_PORT}`));