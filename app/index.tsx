import React, { useEffect, useState } from "react";
import { Alert, Linking, Modal, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut, User } from "firebase/auth";
import { collection, deleteDoc, doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { auth, db, functions } from "../src/firebase";
import { dayKey, dayNumber, slotsForHour } from "../src/time";
import { colors } from "../src/theme";
import { telegramBotUsername } from "../src/firebaseConfig";

type Entry = { name?: string; text?: string; links?: string[]; slotStart?: string };
export default function Home() {
  const [user, setUser] = useState<User | null>(null), [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [day, setDay] = useState(new Date()), [now, setNow] = useState(new Date()), [hour, setHour] = useState(new Date().getHours()), [entries, setEntries] = useState<Record<string, Entry>>({});
  const [labels, setLabels] = useState<Record<string, string>>({}), [selected, setSelected] = useState(""), [name, setName] = useState(""), [text, setText] = useState(""), [link, setLink] = useState("");
  const [menu, setMenu] = useState(false), [tab, setTab] = useState("Main"), [startDate, setStartDate] = useState(dayKey(new Date())), [linking, setLinking] = useState(false);
  useEffect(() => onAuthStateChanged(auth, current => {
    setUser(current);
    if (current) {
      const profileRef = doc(db, "users", current.uid);
      void getDoc(profileRef).then(profile => {
        if (profile.exists()) return setDoc(profileRef, { lastActive: new Date().toISOString() }, { merge: true });
      }).catch(error => Alert.alert("Could not update activity", String(error)));
    }
  }), []);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!user) return;
    const ref = collection(db, "users", user.uid, "entries");
    return onSnapshot(ref, snapshot => { const next: Record<string, Entry> = {}; snapshot.forEach(d => { next[d.id] = d.data() as Entry; }); setEntries(next); });
  }, [user]);
  useEffect(() => {
    if (!user) return;
    void getDoc(doc(db, "users", user.uid)).then(profile => { if (profile.exists() && typeof profile.get("startDate") === "string") setStartDate(profile.get("startDate")); });
    return onSnapshot(collection(db, "users", user.uid, "labels"), snapshot => {
      const next: Record<string, string> = {};
      snapshot.forEach(item => { const key = item.get("periodKey"), value = item.get("name"); if (typeof key === "string" && typeof value === "string") next[key] = value; });
      setLabels(next);
    });
  }, [user]);
  async function authenticate(create: boolean) { try { if (create) { const result = await createUserWithEmailAndPassword(auth, email.trim(), password); await setDoc(doc(db, "users", result.user.uid), { email: result.user.email, createdAt: new Date().toISOString(), lastActive: new Date().toISOString(), startDate: dayKey(new Date()), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, disabled: false, telegramLinked: false }); } else await signInWithEmailAndPassword(auth, email.trim(), password); } catch (e) { Alert.alert("Could not sign in", String(e)); } }
  async function save() {
    if (!user || !selected) return;
    try {
      const ref = doc(db, "users", user.uid, "entries", selected.replace(/[: ]/g, "-"));
      const value = { name: name.trim(), text: text.trim(), links: link.trim() ? [link.trim()] : [], slotStart: selected, source: "app", updatedAt: new Date().toISOString() };
      if (!value.name && !value.text && !value.links.length) await deleteDoc(ref);
      else await setDoc(ref, value);
      setSelected("");
    } catch (error) { Alert.alert("Could not save memory", String(error)); }
  }
  const k = dayKey(day), slots = slotsForHour(day, hour, now);
  function label(key: string, value: string) { setLabels(old => ({ ...old, [key]: value })); }
  async function saveLabel(key: string) {
    if (!user) return;
    const value = labels[key]?.trim() || "";
    const ref = doc(db, "users", user.uid, "labels", key.replace(/[: ]/g, "-"));
    if (!value) { await deleteDoc(ref); return; }
    await setDoc(ref, { periodKey: key, name: value, periodType: key.includes(" ") ? "hour" : "day" });
  }
  async function startTelegramLink() {
    if (telegramBotUsername.startsWith("REPLACE_")) { Alert.alert("Bot not configured", "Set telegramBotUsername in src/firebaseConfig.ts after creating your Telegram bot."); return; }
    try {
      setLinking(true);
      const result = await httpsCallable<void, { code: string }>(functions, "createLinkCode")();
      await Linking.openURL(`https://t.me/${telegramBotUsername}?start=${result.data.code}`);
    } catch (error) { Alert.alert("Could not link Telegram", String(error)); }
    finally { setLinking(false); }
  }
  if (!user) return <SafeAreaView style={s.page}><Text style={s.title}>🌞 Diary Path</Text><Text style={s.sub}>A little memory, whenever you like.</Text><TextInput style={s.input} accessibilityLabel="Email" placeholder="Email" autoCapitalize="none" value={email} onChangeText={setEmail}/><TextInput style={s.input} accessibilityLabel="Password" placeholder="Password" secureTextEntry value={password} onChangeText={setPassword}/><Pressable style={s.primary} onPress={() => authenticate(false)}><Text>Sign in</Text></Pressable><Pressable style={s.button} onPress={() => authenticate(true)}><Text>Create private account</Text></Pressable><Text style={s.note}>Use the Firebase Emulator for local testing; configure your own Firebase project before production use.</Text></SafeAreaView>;
  return <SafeAreaView style={s.page}><ScrollView contentContainerStyle={s.content}>
    <View style={s.row}><Pressable accessibilityLabel="Open menu" style={s.button} onPress={() => setMenu(!menu)}><Text>☰ Menu</Text></Pressable><Text style={s.title}>🌞 Diary Path</Text><Pressable style={s.button} onPress={() => signOut(auth)}><Text>Log out</Text></Pressable></View>
     {menu && <View style={s.card}>{["Main", "Hours", "Diary", "Calendar", "Memories", "Me", "Camera", "Scan", "Link", "Voice", "Bot", "Welcome", "Tour", "Notify", "Offline", "Celebrate"].map(x => <Pressable key={x} style={s.button} onPress={() => { setTab(x); setMenu(false); }}><Text>{x}</Text></Pressable>)}</View>}
     <View style={{ display: ["Main", "Hours", "Diary"].includes(tab) ? "flex" : "none" }}>
    <Text style={s.sub}>{`Day ${dayNumber(startDate, day)} · ${day.toLocaleDateString()}`}</Text>
     <View style={s.row}><Pressable accessibilityLabel="Previous day" disabled={k <= startDate} style={s.button} onPress={() => setDay(new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1))}><Text>‹ Day</Text></Pressable><TextInput accessibilityLabel="Name this day" placeholder="Name this day…" style={s.inputSmall} value={labels[k] || ""} onChangeText={v => label(k, v)} onEndEditing={() => void saveLabel(k)}/><Pressable accessibilityLabel="Next day" disabled={k >= dayKey(now)} style={s.button} onPress={() => setDay(new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1))}><Text>Day ›</Text></Pressable></View>
    <View style={s.row}><Pressable accessibilityLabel="Earlier hour" style={s.button} onPress={() => setHour(Math.max(0, hour - 1))}><Text>‹ Hour</Text></Pressable><Text style={s.sub}>{String(hour).padStart(2, "0")}:00</Text><Pressable accessibilityLabel="Later hour" style={s.button} onPress={() => setHour(Math.min(23, hour + 1))}><Text>Hour ›</Text></Pressable></View>
    <TextInput accessibilityLabel="Name this hour" placeholder="Name this hour…" style={s.input} value={labels[`${k} ${hour}`] || ""} onChangeText={v => label(`${k} ${hour}`, v)} onEndEditing={() => void saveLabel(`${k} ${hour}`)}/>
    {slots.map(slot => { const entry = entries[slot.key.replace(/[: ]/g, "-")]; return <Pressable key={slot.key} accessibilityLabel={`${slot.key}${entry ? " filled" : slot.locked ? " locked" : " empty"}`} disabled={slot.locked} onPress={() => { setSelected(slot.key); setName(entry?.name || ""); setText(entry?.text || ""); setLink(entry?.links?.[0] || ""); }} style={[s.dot, entry && s.done, slot.current && s.now, slot.locked && s.locked]}><Text>{entry ? `✓ :${String(slot.minute).padStart(2, "0")}` : `:${String(slot.minute).padStart(2, "0")}`}</Text></Pressable>; })}
    {tab === "Bot" && <View style={s.card}><Text style={s.sub}>Telegram bot</Text><Text style={s.note}>Link your bot to send diary text from Telegram. Media stays waiting in your inbox until the phone download feature is connected.</Text><Pressable accessibilityRole="button" disabled={linking} style={s.primary} onPress={startTelegramLink}><Text>{linking ? "Opening Telegram…" : "Link Telegram"}</Text></Pressable></View>}
    {tab === "Me" && <View style={s.card}><Text style={s.sub}>Your private diary</Text><Text style={s.note}>{user.email || "Signed in"}</Text><Text style={s.note}>Your memories are private. Media export is not available yet; avoid storing important media until it is implemented.</Text></View>}
    <Text style={s.sub}>{tab === "Main" ? "Your notebook" : `${tab} · ${day.toLocaleDateString()}`}</Text><View style={s.notebook}>{Object.entries(entries).filter(([id]) => id.startsWith(k)).sort().map(([id, e]) => <Text key={id}>{id.slice(-5)}  {[e.name, e.text, ...(e.links || [])].filter(Boolean).join(" · ")}</Text>)}{!Object.keys(entries).some(id => id.startsWith(k)) && <Text>Your notebook for this day is empty.</Text>}</View>
     <Text style={s.note}>Photos, video, scans and voice stay on this device only. Export your media before uninstalling.</Text>
     </View>
      {tab === "Calendar" && <View style={s.card}><Text style={s.sub}>{day.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</Text><View style={s.calendar}>{Array.from({length: new Date(day.getFullYear(), day.getMonth(), 1).getDay()}, (_, i) => <View key={`blank-${i}`} style={s.calendarCell}/>)}{Array.from({length: new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate()}, (_, i) => { const date = new Date(day.getFullYear(), day.getMonth(), i + 1), dateId = dayKey(date), hasEntry = Object.keys(entries).some(id => id.startsWith(dateId)); return <Pressable key={dateId} accessibilityLabel={`${date.toLocaleDateString()}${hasEntry ? ", has memories" : ""}`} style={[s.calendarCell, hasEntry && s.done]} onPress={() => { if (date <= new Date()) { setDay(date); setTab("Main"); } }}><Text>{i + 1}</Text></Pressable>; })}</View><View style={s.row}><Pressable style={s.button} accessibilityLabel="Previous month" onPress={() => setDay(new Date(day.getFullYear(), day.getMonth() - 1, 1))}><Text>‹ Month</Text></Pressable><Pressable style={s.button} accessibilityLabel="Next month" disabled={day.getFullYear() === new Date().getFullYear() && day.getMonth() >= new Date().getMonth()} onPress={() => setDay(new Date(day.getFullYear(), day.getMonth() + 1, 1))}><Text>Month ›</Text></Pressable></View></View>}
      {tab === "Memories" && <View style={s.card}><Text style={s.sub}>Your memories</Text>{Object.entries(entries).sort(([a], [b]) => b.localeCompare(a)).map(([id, entry]) => <Pressable key={id} style={s.memory} onPress={() => { const slot = entry.slotStart || id.replace(/-(\d\d)-(\d\d)$/, " $1:$2"); setSelected(slot); setName(entry.name || ""); setText(entry.text || ""); setLink(entry.links?.[0] || ""); }}><Text style={s.memoryTitle}>{entry.name || id}</Text><Text numberOfLines={3}>{entry.text || entry.links?.join(" · ") || "Saved moment"}</Text></Pressable>)}{!Object.keys(entries).length && <Text>Your memories will appear here.</Text>}</View>}
      {tab === "Bot" && <View style={s.card}><Text style={s.sub}>Telegram bot</Text><Text style={s.note}>Link your bot to send diary text from Telegram. Telegram media download is not yet connected to local phone storage.</Text><Pressable accessibilityRole="button" disabled={linking} style={s.primary} onPress={startTelegramLink}><Text>{linking ? "Opening Telegram…" : "Link Telegram"}</Text></Pressable></View>}
      {tab === "Me" && <View style={s.card}><Text style={s.sub}>Your private diary</Text><Text style={s.note}>{user.email || "Signed in"}</Text><Text style={s.note}>Your entries are private. Device media, export, and account controls are not implemented yet.</Text></View>}
      {["Camera", "Scan", "Voice"].includes(tab) && <View style={s.card}><Text style={s.sub}>{tab}</Text><Text style={s.note}>{tab} capture is not implemented. This screen does not access the camera, microphone, or device files.</Text></View>}
      {tab === "Link" && <View style={s.card}><Text style={s.sub}>Add a link</Text><Text style={s.note}>Open a current or past moment from Main, then paste a link in its popup.</Text><Pressable style={s.primary} onPress={() => setTab("Main")}><Text>Open the path</Text></Pressable></View>}
      {["Welcome", "Tour", "Notify", "Offline", "Celebrate"].includes(tab) && <View style={s.card}><Text style={s.sub}>{tab}</Text><Text style={s.note}>{tab === "Welcome" ? "Welcome to your private Diary Path. Save a thought in an open ten-minute slot." : tab === "Tour" ? "Move back through days and hours. Future slots are locked; empty past moments stay empty until you fill them." : tab === "Notify" ? "Notifications are not connected in this build." : tab === "Offline" ? "Firestore offline persistence has not been configured or verified." : "Every small memory can be worth celebrating."}</Text></View>}
  </ScrollView><Modal transparent visible={!!selected} animationType="fade" onRequestClose={() => setSelected("")}><View style={s.overlay}><View style={s.popup}><Text style={s.sub}>{selected}</Text><TextInput accessibilityLabel="Name this moment" style={s.input} placeholder="Name this moment…" value={name} onChangeText={setName}/><TextInput accessibilityLabel="What happened" style={[s.input, { minHeight: 100 }]} multiline placeholder="What happened?" value={text} onChangeText={setText}/><TextInput accessibilityLabel="Link" style={s.input} placeholder="Paste a link (optional)" value={link} onChangeText={setLink}/><Pressable style={s.primary} onPress={save}><Text>Save memory</Text></Pressable><Pressable style={s.button} onPress={() => setSelected("")}><Text>Close</Text></Pressable></View></View></Modal></SafeAreaView>;
}
 const s = StyleSheet.create({ page: { flex: 1, backgroundColor: colors.cream }, content: { alignItems: "center", padding: 16, maxWidth: 480, width: "100%", alignSelf: "center" }, title: { fontSize: 23, color: colors.plum, fontWeight: "800" }, sub: { color: colors.plum, fontSize: 18, fontWeight: "700", margin: 12, textAlign: "center" }, row: { width: "100%", flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "space-between", marginVertical: 6 }, button: { backgroundColor: colors.white, padding: 12, borderRadius: 18, margin: 3 }, primary: { backgroundColor: colors.mint, padding: 14, borderRadius: 18, alignItems: "center", margin: 5 }, input: { backgroundColor: colors.white, color: colors.plum, padding: 12, borderRadius: 16, width: "100%", marginVertical: 5 }, inputSmall: { backgroundColor: colors.white, color: colors.plum, padding: 10, borderRadius: 16, flex: 1 }, dot: { backgroundColor: colors.peach, height: 65, minWidth: 92, borderRadius: 32, margin: 7, alignItems: "center", justifyContent: "center" }, done: { backgroundColor: colors.mint }, now: { backgroundColor: colors.coral, borderWidth: 4, borderColor: colors.butter }, locked: { backgroundColor: colors.locked, opacity: 0.5 }, card: { width: "100%", backgroundColor: colors.white, borderRadius: 20, padding: 12, marginVertical: 6 }, notebook: { width: "100%", padding: 16, borderRadius: 14, backgroundColor: colors.white, minHeight: 100 }, calendar: { flexDirection: "row", flexWrap: "wrap" }, calendarCell: { width: "14.28%", aspectRatio: 1, alignItems: "center", justifyContent: "center", borderRadius: 20 }, memory: { width: "100%", padding: 12, borderRadius: 14, backgroundColor: colors.cream, marginVertical: 4 }, memoryTitle: { fontWeight: "800", color: colors.plum }, note: { color: colors.plum, opacity: 0.75, padding: 10, fontSize: 12 }, overlay: { flex: 1, justifyContent: "center", padding: 18, backgroundColor: "#0008" }, popup: { backgroundColor: colors.cream, padding: 18, borderRadius: 24, alignItems: "center" } });
