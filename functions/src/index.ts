import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { randomBytes } from "node:crypto";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";

initializeApp();
const db = getFirestore();
const botToken = defineSecret("TELEGRAM_BOT_TOKEN");
const webhookSecret = defineSecret("TELEGRAM_WEBHOOK_SECRET");
async function telegram(method: string, body: Record<string, unknown>): Promise<{ ok: boolean; result?: { file_path?: string; username?: string; id?: number; url?: string } }> {
  const response = await fetch(`https://api.telegram.org/bot${botToken.value()}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Telegram ${method} failed (${response.status})`);
  return response.json() as Promise<{ ok: boolean; result?: { file_path?: string } }>;
}
async function reply(chatId: number, text: string) {
  await telegram("sendMessage", { chat_id: chatId, text });
}
function asDate(value: unknown): Date | null {
  if (typeof value === "string") { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? null : parsed; }
  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") return value.toDate() as Date;
  return null;
}
type TelegramFile = { file_id: string; file_name?: string; file_size?: number };
type TelegramUpdate = {
  update_id?: number;
  message?: {
    chat: { id: number };
    text?: string;
    date: number;
    photo?: TelegramFile[];
    video?: TelegramFile;
    document?: TelegramFile;
    voice?: TelegramFile;
    audio?: TelegramFile;
  };
};
const adminOnly = async (uid?: string) => {
  if (!uid) throw new HttpsError("unauthenticated", "Sign-in required.");
  if (!(await getAuth().getUser(uid)).customClaims?.admin) throw new HttpsError("permission-denied", "Admin access required.");
};
export const telegramWebhook = onRequest({ secrets: [botToken, webhookSecret] }, async (req, res) => {
  if (req.get("X-Telegram-Bot-Api-Secret-Token") !== webhookSecret.value()) { res.status(401).send("Unauthorized"); return; }
  const update = req.body as TelegramUpdate;
  if (update.update_id == null || !update.message) { res.status(200).send("ok"); return; }
  const seen = db.collection("telegramUpdates").doc(String(update.update_id));
  try { await db.runTransaction(async tx => { const old = await tx.get(seen); if (old.exists) throw new Error("duplicate update"); tx.create(seen, { at: FieldValue.serverTimestamp() }); }); }
  catch (error) { if (String(error).includes("duplicate update")) { res.status(200).send("ok"); return; } throw error; }
  const message = update.message, chat = String(message.chat.id), mapping = await db.collection("telegramChats").doc(chat).get();
  if (message.text?.startsWith("/start ")) {
    const code = message.text.slice(7).trim(), link = db.collection("linkCodes").doc(code), linkData = await link.get();
    if (linkData.exists && linkData.get("expiresAt")?.toMillis() > Date.now()) {
      const uid = linkData.get("uid");
      await db.runTransaction(async tx => {
        const current = await tx.get(link);
        if (!current.exists || current.get("expiresAt")?.toMillis() <= Date.now()) return;
        tx.set(db.collection("telegramChats").doc(chat), { uid, linkedAt: FieldValue.serverTimestamp() });
        tx.update(db.collection("users").doc(uid), { telegramLinked: true });
        tx.delete(link);
      });
      await reply(message.chat.id, "Your Diary Path is linked. Send a message to save it in the time slot when you sent it. Use /help for commands.");
    } else {
      await reply(message.chat.id, "That link code is expired or already used. Create a new link from your signed-in Diary Path app.");
    }
  } else if (message.text === "/stop") {
    if (mapping.exists) {
      const uid = mapping.get("uid");
      await mapping.ref.delete();
      await db.collection("users").doc(uid).update({ telegramLinked: false });
    }
    await reply(message.chat.id, "Telegram is unlinked from Diary Path.");
  } else if (message.text === "/help" || message.text === "/start") {
    await reply(message.chat.id, "Diary Path bot\nSend text to save it to the matching 10-minute slot.\n/today — check your link\n/stop — unlink this chat");
  } else if (message.text === "/today") {
    await reply(message.chat.id, mapping.exists ? "Your Diary Path is linked. Text messages are saved at their local send time." : "This chat is not linked. Sign in to Diary Path and create a Telegram link.");
  } else if (mapping.exists && message.text && !message.text.startsWith("/")) {
    const uid = mapping.get("uid");
    const profile = await db.collection("users").doc(uid).get();
    const timezone = profile.get("timezone") || "UTC";
    const d = new Date(message.date * 1000);
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
    const part = (type: string) => parts.find(p => p.type === type)?.value || "00";
    const slot = `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${String(Math.floor(Number(part("minute")) / 10) * 10).padStart(2,"0")}`;
    const entryRef = db.collection("users").doc(uid).collection("entries").doc(slot.replace(/[: ]/g, "-"));
    const old = await entryRef.get();
    const oldText = old.get("text") || "";
    await entryRef.set({ slotStart: slot, text: `${oldText}${oldText ? "\n" : ""}${message.text}`, source: "telegram", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    await reply(message.chat.id, `Saved to ${slot.slice(11)}.`);
  } else if (mapping.exists) {
    const uid = mapping.get("uid"), media = message.photo?.at(-1) ?? message.video ?? message.document ?? message.voice ?? message.audio;
    if (media) {
      if ((media.file_size ?? 0) > 20 * 1024 * 1024) await reply(message.chat.id, "This file is over Telegram's 20 MB download limit. Please add it directly in the app.");
      else {
        const kind = message.photo ? "photo" : message.video ? "video" : message.document ? "document" : message.voice ? "voice" : "audio";
        await db.collection("users").doc(uid).collection("inbox").add({ type: kind, fileId: media.file_id, fileName: "file_name" in media ? media.file_name ?? null : null, messageTime: message.date, createdAt: FieldValue.serverTimestamp() });
        await reply(message.chat.id, "Media is ready to download into Diary Path on your phone. Open the app to save it locally.");
      }
    }
  } else if (message.text || message.photo || message.video || message.document || message.voice || message.audio) {
    await reply(message.chat.id, "First link this chat from your signed-in Diary Path app.");
  }
  res.status(200).send("ok");
});
export const createLinkCode = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign-in required.");
  const code = randomBytes(8).toString("hex");
  await db.collection("linkCodes").doc(code).set({ uid: request.auth.uid, expiresAt: new Date(Date.now() + 10 * 60_000) });
  return { code, expiresAt: Date.now() + 10 * 60_000 };
});
export const telegramBotInfo = onCall({ secrets: [botToken] }, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign-in required.");
  try {
    const response = await telegram("getMe", {});
    if (!response.ok || !response.result?.username) throw new Error("Telegram bot username unavailable");
    return { username: response.result.username };
  } catch {
    throw new HttpsError("failed-precondition", "Configure TELEGRAM_BOT_TOKEN before connecting Telegram.");
  }
});
export const activateTelegramWebhook = onCall({ secrets: [botToken, webhookSecret] }, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign-in required.");
  const project = process.env.GCLOUD_PROJECT;
  if (!project) throw new HttpsError("failed-precondition", "Firebase project is unavailable.");
  try {
    const result = await telegram("setWebhook", {
      url: `https://us-central1-${project}.cloudfunctions.net/telegramWebhook`,
      secret_token: webhookSecret.value(),
      allowed_updates: ["message"],
    });
    if (!result.ok) throw new Error("setWebhook returned false");
    return { ok: true };
  } catch {
    throw new HttpsError("failed-precondition", "Could not activate the Telegram webhook. Check the bot token and webhook secret.");
  }
});
export const telegramWebhookStatus = onCall({ secrets: [botToken] }, async request => {
  await adminOnly(request.auth?.uid);
  try {
    const result = await telegram("getWebhookInfo", {});
    return { configured: Boolean(result.ok && result.result?.url), url: result.result?.url ?? null };
  } catch {
    throw new HttpsError("failed-precondition", "Could not read Telegram webhook status.");
  }
});
export const unlinkTelegram = onCall(async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign-in required.");
  const chats = await db.collection("telegramChats").where("uid", "==", request.auth.uid).get();
  const batch = db.batch();
  chats.docs.forEach(chat => batch.delete(chat.ref));
  batch.update(db.collection("users").doc(request.auth.uid), { telegramLinked: false });
  await batch.commit();
  await db.collection("auditLog").add({ actor: request.auth.uid, action: "telegram-unlink-self", target: request.auth.uid, at: FieldValue.serverTimestamp() });
  return { ok: true };
});
export const downloadTelegramMedia = onRequest({ secrets: [botToken], cors: true }, async (req, res) => {
  if (req.method !== "GET") { res.status(405).send("Use GET"); return; }
  const authorization = req.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) { res.status(401).send("Sign-in required"); return; }
  let uid: string;
  try { uid = (await getAuth().verifyIdToken(authorization.slice(7))).uid; }
  catch { res.status(401).send("Invalid sign-in"); return; }
  const inboxId = String(req.query.inboxId || "");
  if (!inboxId) { res.status(400).send("inboxId is required"); return; }
  const item = await db.collection("users").doc(uid).collection("inbox").doc(inboxId).get();
  const fileId = item.get("fileId");
  if (!item.exists || typeof fileId !== "string") { res.status(404).send("Media item not found"); return; }
  const lookup = await telegram("getFile", { file_id: fileId });
  const filePath = lookup.result?.file_path;
  if (!lookup.ok || !filePath) { res.status(502).send("Telegram file is unavailable"); return; }
  const downloaded = await fetch(`https://api.telegram.org/file/bot${botToken.value()}/${filePath}`);
  if (!downloaded.ok) { res.status(502).send("Telegram media download failed"); return; }
  const bytes = Buffer.from(await downloaded.arrayBuffer());
  if (bytes.length > 20 * 1024 * 1024) { res.status(413).send("Files above 20 MB are not supported."); return; }
  res.status(200).set("Content-Type", downloaded.headers.get("content-type") || "application/octet-stream")
    .set("Content-Disposition", `attachment; filename="${String(item.get("fileName") || inboxId).replace(/["\r\n]/g, "_")}"`)
    .send(bytes);
});
export const adminOverview = onCall(async request => {
  await adminOnly(request.auth?.uid);
  const users = await db.collection("users").get();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const week = new Date(); week.setDate(week.getDate() - 7);
  return {
    totalUsers: users.size,
    newThisWeek: users.docs.filter(u => (asDate(u.get("createdAt"))?.getTime() ?? 0) >= week.getTime()).length,
    activeToday: users.docs.filter(u => (asDate(u.get("lastActive"))?.getTime() ?? 0) >= today.getTime()).length,
    telegramLinked: users.docs.filter(u => u.get("telegramLinked") === true).length,
  };
});
export const adminListUsers = onCall(async request => {
  await adminOnly(request.auth?.uid);
  const pageToken = typeof request.data?.pageToken === "string" ? request.data.pageToken : undefined;
  const authUsers = await getAuth().listUsers(1000, pageToken);
  const records = await Promise.all(authUsers.users.map(async account => {
    const profile = await db.collection("users").doc(account.uid).get();
    return {
      uid: account.uid, email: account.email ?? "", createdAt: account.metadata.creationTime,
      lastActive: account.metadata.lastSignInTime ?? "", disabled: account.disabled,
      telegramLinked: profile.get("telegramLinked") === true, isAdmin: account.customClaims?.admin === true,
    };
  }));
  return { users: records, nextPageToken: authUsers.pageToken ?? null };
});
export const adminDataSummary = onCall(async request => {
  await adminOnly(request.auth?.uid);
  const [accounts, entries, labels, inbox] = await Promise.all([
    db.collection("users").count().get(),
    db.collectionGroup("entries").count().get(),
    db.collectionGroup("labels").count().get(),
    db.collectionGroup("inbox").count().get(),
  ]);
  return {
    accounts: accounts.data().count,
    moments: entries.data().count,
    labels: labels.data().count,
    inboxItems: inbox.data().count,
    generatedAt: new Date().toISOString(),
  };
});
export const adminAuditLog = onCall(async request => {
  await adminOnly(request.auth?.uid);
  const snapshot = await db.collection("auditLog").orderBy("at", "desc").limit(100).get();
  return { records: snapshot.docs.map(item => ({ id: item.id, actor: item.get("actor"), action: item.get("action"), target: item.get("target"), at: item.get("at")?.toDate?.()?.toISOString() ?? null })) };
});
export const adminSetDisabled = onCall(async request => {
  await adminOnly(request.auth?.uid);
  const { uid, disabled } = request.data as { uid?: string; disabled?: boolean };
  if (typeof uid !== "string" || !uid || typeof disabled !== "boolean") throw new HttpsError("invalid-argument", "A user and valid account status are required.");
  if (uid === request.auth!.uid) throw new HttpsError("failed-precondition", "You cannot change your own admin account status.");
  const target = await getAuth().getUser(uid);
  if (target.customClaims?.admin === true) throw new HttpsError("permission-denied", "Admin accounts cannot be changed here.");
  await getAuth().updateUser(uid, { disabled });
  await db.collection("users").doc(uid).set({ disabled }, { merge: true });
  await db.collection("auditLog").add({ actor: request.auth!.uid, action: disabled ? "disable" : "enable", target: uid, at: FieldValue.serverTimestamp() }); return { ok: true };
});
export const adminDeleteUser = onCall(async request => {
  await adminOnly(request.auth?.uid);
  const { uid } = request.data as { uid?: string };
  if (typeof uid !== "string" || !uid) throw new HttpsError("invalid-argument", "A user is required.");
  if (uid === request.auth!.uid) throw new HttpsError("failed-precondition", "You cannot delete your own admin account.");
  if ((await getAuth().getUser(uid)).customClaims?.admin === true) throw new HttpsError("permission-denied", "Admin accounts cannot be deleted here.");
  const chats = await db.collection("telegramChats").where("uid", "==", uid).get();
  if (chats.size) { const batch = db.batch(); chats.docs.forEach(chat => batch.delete(chat.ref)); await batch.commit(); }
  const userRef = db.collection("users").doc(uid);
  await db.recursiveDelete(userRef);
  await getAuth().deleteUser(uid);
  await db.collection("auditLog").add({ actor: request.auth!.uid, action: "delete-account", target: uid, at: FieldValue.serverTimestamp() }); return { ok: true };
});
export const adminListAnnouncements = onCall(async request => {
  await adminOnly(request.auth?.uid);
  const snapshot = await db.collection("announcements").orderBy("updatedAt", "desc").limit(100).get();
  return { announcements: snapshot.docs.map(item => ({ id: item.id, title: item.get("title"), message: item.get("message"), active: item.get("active") === true, updatedAt: asDate(item.get("updatedAt"))?.toISOString() ?? "" })) };
});
export const adminSaveAnnouncement = onCall(async request => {
  await adminOnly(request.auth?.uid);
  const { id, title, message, active } = request.data as { id?: string; title?: string; message?: string; active?: boolean };
  const cleanTitle = typeof title === "string" ? title.trim() : "";
  const cleanMessage = typeof message === "string" ? message.trim() : "";
  if (!cleanTitle || cleanTitle.length > 80 || !cleanMessage || cleanMessage.length > 500 || typeof active !== "boolean") {
    throw new HttpsError("invalid-argument", "Add a title (up to 80 characters), message (up to 500 characters), and status.");
  }
  const ref = id ? db.collection("announcements").doc(id) : db.collection("announcements").doc();
  if (id && !(await ref.get()).exists) throw new HttpsError("not-found", "Announcement not found.");
  await ref.set({ title: cleanTitle, message: cleanMessage, active, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await db.collection("auditLog").add({ actor: request.auth!.uid, action: active ? "publish-announcement" : "save-announcement-draft", target: ref.id, at: FieldValue.serverTimestamp() });
  return { id: ref.id, ok: true };
});
export const adminDeleteAnnouncement = onCall(async request => {
  await adminOnly(request.auth?.uid);
  const { id } = request.data as { id?: string };
  if (typeof id !== "string" || !id) throw new HttpsError("invalid-argument", "An announcement is required.");
  const ref = db.collection("announcements").doc(id);
  if (!(await ref.get()).exists) throw new HttpsError("not-found", "Announcement not found.");
  await ref.delete();
  await db.collection("auditLog").add({ actor: request.auth!.uid, action: "delete-announcement", target: id, at: FieldValue.serverTimestamp() });
  return { ok: true };
});
