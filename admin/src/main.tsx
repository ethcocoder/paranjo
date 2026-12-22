import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, User } from "firebase/auth";
import { connectFunctionsEmulator, getFunctions, httpsCallable } from "firebase/functions";
import "./style.css";

const app = getApps()[0] ?? initializeApp({ apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "REPLACE_WITH_FIREBASE_API_KEY", authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "REPLACE_WITH_PROJECT.firebaseapp.com", projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "demo-diary-path-local", appId: import.meta.env.VITE_FIREBASE_APP_ID || "REPLACE_WITH_FIREBASE_APP_ID" });
const auth = getAuth(app), functions = getFunctions(app);
if (import.meta.env.VITE_USE_EMULATORS === "true") {
  const host = import.meta.env.VITE_EMULATOR_HOST || "127.0.0.1";
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFunctionsEmulator(functions, host, 5001);
}
type Account = { uid: string; email: string; createdAt: string; lastActive: string; disabled: boolean; telegramLinked: boolean };
type Overview = { totalUsers: number; newThisWeek: number; activeToday: number; telegramLinked: number };
type AuditRecord = { id: string; actor: string; action: string; target: string; at: string | null };
const call = <T,>(name: string, data: Record<string, unknown> = {}) => httpsCallable<Record<string, unknown>, T>(functions, name)(data).then(result => result.data);
function Admin() {
  const [user, setUser] = useState<User | null>(null), [email, setEmail] = useState(""), [password, setPassword] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null), [users, setUsers] = useState<Account[]>([]), [audit, setAudit] = useState<AuditRecord[]>([]);
  const [page, setPage] = useState("Overview"), [query, setQuery] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => onAuthStateChanged(auth, current => setUser(current)), []);
  async function loadOverview() { setOverview(await call<Overview>("adminOverview")); }
  async function loadUsers() { setUsers((await call<{ users: Account[] }>("adminListUsers")).users); }
  async function loadAudit() { setAudit((await call<{ records: AuditRecord[] }>("adminAuditLog")).records); }
  useEffect(() => {
    if (!user) return;
    setError(""); setBusy(true);
    const load = page === "Users" ? loadUsers : page === "Errors & audit" ? loadAudit : loadOverview;
    void load().catch(e => setError(e instanceof Error ? e.message : "Admin request failed.")).finally(() => setBusy(false));
  }, [user, page]);
  const filtered = useMemo(() => users.filter(account => account.email.toLowerCase().includes(query.toLowerCase())), [users, query]);
  async function setDisabled(account: Account) {
    if (!window.confirm(`${account.disabled ? "Enable" : "Disable"} ${account.email}?`)) return;
    try { await call("adminSetDisabled", { uid: account.uid, disabled: !account.disabled }); await loadUsers(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update account."); }
  }
  async function deleteAccount(account: Account) {
    if (!window.confirm(`Permanently delete ${account.email} and all their diary data? This cannot be undone.`)) return;
    try { await call("adminDeleteUser", { uid: account.uid }); await loadUsers(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not delete account."); }
  }
  if (!user) return <main className="login"><h1>🌞 Diary Path</h1><h2>Admin sign in</h2><form onSubmit={e => { e.preventDefault(); setError(""); void signInWithEmailAndPassword(auth,email,password).catch(() => setError("Sign-in failed.")); }}><input aria-label="Email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)}/><input aria-label="Password" type="password" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)}/><button>Sign in</button></form><p role="alert">{error}</p></main>;
  return <main><aside><h2>Diary Path</h2>{["Overview","Users","Telegram bot","Announcements","Errors & audit"].map(x=><button aria-current={page===x?"page":undefined} key={x} onClick={()=>setPage(x)}>{x}</button>)}<button onClick={()=>signOut(auth)}>Log out</button></aside><section><h1>{page}</h1>{error&&<p role="alert">{error}</p>}{busy&&<p>Loading…</p>}
    {page==="Overview"&&<><div className="cards">{[["Total users",overview?.totalUsers],["New this week",overview?.newThisWeek],["Active today",overview?.activeToday],["Telegram-linked users",overview?.telegramLinked]].map(([label,value])=><article key={String(label)}><h2>{value??"—"}</h2>{label}</article>)}</div><p>Diary text, names, links, and media are never displayed to administrators.</p></>}
    {page==="Users"&&<><input aria-label="Search users by email" placeholder="Search by email" value={query} onChange={e=>setQuery(e.target.value)}/><div className="table-wrap"><table><thead><tr><th>Email</th><th>Joined</th><th>Last active</th><th>Status</th><th>Telegram</th><th>Actions</th></tr></thead><tbody>{filtered.map(account=><tr key={account.uid}><td>{account.email}</td><td>{account.createdAt}</td><td>{account.lastActive||"—"}</td><td>{account.disabled?"Disabled":"Active"}</td><td>{account.telegramLinked?"Linked":"—"}</td><td><button onClick={()=>void setDisabled(account)}>{account.disabled?"Enable":"Disable"}</button><button className="danger" onClick={()=>void deleteAccount(account)}>Delete</button></td></tr>)}</tbody></table>{!busy&&!filtered.length&&<p>No matching accounts.</p>}</div></>}
    {page==="Errors & audit"&&<div className="table-wrap"><table><thead><tr><th>When</th><th>Admin UID</th><th>Action</th><th>Target UID</th></tr></thead><tbody>{audit.map(row=><tr key={row.id}><td>{row.at||"—"}</td><td>{row.actor}</td><td>{row.action}</td><td>{row.target}</td></tr>)}</tbody></table>{!busy&&!audit.length&&<p>No audit records.</p>}<p>Function error records are not currently collected.</p></div>}
    {page==="Telegram bot"&&<p>Telegram linking status is shown per user. Webhook health and failure metrics are not currently collected.</p>}
    {page==="Announcements"&&<p>Announcements are not enabled. Bot opt-in, preview, and confirmed broadcast sending must be configured before this can send messages.</p>}
  </section></main>;
}
createRoot(document.getElementById("root")!).render(<Admin/>);
