import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} from "@whiskeysockets/baileys";
import pino from "pino";
import os from "os";

const OWNER_NUMBER = "201119815696";
const OWNER_JID = `${OWNER_NUMBER}@s.whatsapp.net`;
const SIGNATURE = "✨『𝓐𝓱𝓶𝓮𝓭』✨";
const START_TIME = Date.now();

function digitsOnly(str = "") {
  return String(str).replace(/\D/g, "");
}

function isOwnerSender(msg, senderJid = "") {
  if (msg?.key?.fromMe) return true;
  const candidate = digitsOnly(senderJid || msg?.key?.participant || msg?.key?.remoteJid || "");
  return candidate === OWNER_NUMBER || candidate.endsWith(OWNER_NUMBER);
}

function getMessageText(msg) {
  const m = msg?.message;
  if (!m) return "";
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ""
  ).trim();
}

function formatUptime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h}س ${m}د ${r}ث`;
}

async function reactMsg(sock, chatId, msg, emoji) {
  try {
    if (!msg?.key) return;
    await sock.sendMessage(chatId, {
      react: { text: emoji, key: msg.key }
    });
  } catch {}
}

async function replyText(sock, chatId, msg, text, extra = {}) {
  return sock.sendMessage(chatId, { text, ...extra }, { quoted: msg });
}

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState("./auth_info");
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger: pino({ level: "silent" }),
    auth: state,
    printQRInTerminal: false,
    browser: ["Ubuntu", "Chrome", "22.04.4"]
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === "open") {
      console.log(`✅ البوت متصل بنجاح | المالك: ${OWNER_NUMBER}`);
    }

    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      console.log("⚠️ انقطع الاتصال، الكود:", code || "غير معروف");
      if (code !== DisconnectReason.loggedOut) {
        setTimeout(() => startBot(), 3000);
      } else {
        console.log("❌ تم تسجيل الخروج نهائياً، يلزم ربط جديد.");
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages?.[0];
    if (!msg || !msg.message) return;

    const chatId = msg.key.remoteJid;
    if (!chatId || chatId === "status@broadcast") return;

    const senderJid = msg.key.participant || chatId;
    const isGroup = chatId.endsWith("@g.us");
    const isOwner = isOwnerSender(msg, senderJid);
    const body = getMessageText(msg);

    if (!body.startsWith(".")) return;

    const parts = body.slice(1).trim().split(/\s+/);
    const cmd = (parts[0] || "").toLowerCase();

    if (!isOwner) return;

    if (cmd === "تست" || cmd === "test") {
      await reactMsg(sock, chatId, msg, "🔎");
      const up = formatUptime(process.uptime());
      await replyText(
        sock,
        chatId,
        msg,
        `البوت شغال ✅\nالمدة: ${up}\n\n${SIGNATURE}`
      );
      await reactMsg(sock, chatId, msg, "✅");
      return;
    }

    if (cmd === "بنج" || cmd === "ping") {
      await reactMsg(sock, chatId, msg, "🔎");
      const t0 = Date.now();
      const msgTs = Number(msg?.messageTimestamp || 0);
      const arrivalMs = msgTs > 0 ? Math.max(1, Date.now() - msgTs * 1000) : 25;
      const upSec = Math.floor(process.uptime());
      const hours = Math.floor(upSec / 3600);
      const mins = Math.floor((upSec % 3600) / 60);
      const memMb = (process.memoryUsage().rss / (1024 * 1024)).toFixed(0);
      const load1 = (os.loadavg()?.[0] ?? 0).toFixed(2);
      const replySpeedMs = Math.max(1, Date.now() - t0 + 15);

      const card = [
        "───『 ⚡ 』───",
        "🏓 *حالة البوت*",
        "────────────────",
        "🤖 *البوت:* الإمبراطور المطور",
        "📡 *الاتصال:* 🟢 متصل",
        `📥 *وصول الرسالة:* ${arrivalMs}ms`,
        `⚡ *سرعة الرد:* ${replySpeedMs}ms`,
        `⏱️ *مدة التشغيل:* ${hours} ساعة و${mins} دقيقة`,
        `🧠 *الذاكرة:* ${memMb}MB`,
        `💻 *المعالج:* ${load1}`,
        "🏷️ *النسخة:* 2.0.0",
        "*────────────────*",
        "",
        "بنج ⚡",
        "",
        SIGNATURE,
        "───『 ⚡ 』───"
      ].join("\n");

      await replyText(sock, chatId, msg, card);
      await reactMsg(sock, chatId, msg, "✅");
      return;
    }
  });
}

startBot();
    
