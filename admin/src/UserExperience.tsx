import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { User, signOut } from "firebase/auth";
import { collection, deleteDoc, doc, getDoc, getFirestore, onSnapshot, query as firestoreQuery, setDoc, where } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { app, auth } from "./userFirebase";
import "./user-experience.css";
import "./user-experience-desktop.css";

type Entry = { name?: string; text?: string; links?: string[]; media?: { id: string; type: string; fileName: string }[]; slotStart?: string; updatedAt?: string; pinned?: boolean };
type InboxItem = { id: string; type: string; fileId: string; fileName?: string | null; messageTime: number };
type Announcement = { id:string; title:string; message:string };
type DiaryProfile = { name:string; age:string; gender:string; pronouns:string; about:string };
const db = getFirestore(app);
const functions = getFunctions(app);
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const tenMinuteKey = (date: Date) => `${dateKey(date)} ${String(date.getHours()).padStart(2,"0")}:${String(Math.floor(date.getMinutes()/10)*10).padStart(2,"0")}`;
const dateFromSlot = (slot: string) => { const [day,time]=slot.split(" "),[hours,minutes]=time.split(":").map(Number),[year,month,number]=day.split("-").map(Number); return new Date(year,month-1,number,hours,minutes,0,0); };
const countdownToSlot = (date:Date) => Math.ceil((600_000-(date.getTime()%600_000))/1000);
const formatCountdown = (seconds:number) => `${String(Math.floor(seconds/60)).padStart(2,"0")}:${String(seconds%60).padStart(2,"0")}`;
const slotId = (slot: string) => slot.replace(/[: ]/g, "-");
const screenRoutes:Record<string,string>={Path:"/app",Diary:"/app/notebook",Hours:"/app/hours",Calendar:"/app/calendar",Memories:"/app/memories",Memory:"/app/memory",Me:"/app/profile",Camera:"/app/capture/photo-video",Scan:"/app/capture/document",Link:"/app/capture/link",Voice:"/app/capture/voice",Day:"/app/day",Week:"/app/week",Month:"/app/month",Year:"/app/year",Welcome:"/app/welcome",Tour:"/app/tour",Empty:"/app/empty",Celebrate:"/app/celebrate",Notify:"/app/reminders",Bot:"/app/telegram",Lock:"/app/lock",Export:"/app/backup",Theme:"/app/theme",Offline:"/app/offline"};
const screenFromRoute=()=>Object.entries(screenRoutes).find(([,path])=>path===window.location.pathname)?.[0]||"Path";
function ToolIcon({name}:{name:"write"|"camera"|"upload"|"video"|"scan"|"link"|"close"|"timer"|"lock"|"unlock"|"person"|"edit"|"folder"|"path"|"calendar"|"memories"}) {
  const common={viewBox:"0 0 24 24",width:24,height:24,fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round" as const,strokeLinejoin:"round" as const,"aria-hidden":true as const};
  const paths={
    write:<><path d="m14.5 5.5 4 4M4 20l4.2-.9L19.6 7.7a2.1 2.1 0 0 0-3-3L5.2 16.1 4 20Z"/><path d="m13 7 4 4"/></>,
    camera:<><path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.4"/></>,
    upload:<><path d="M12 16V4m-4 4 4-4 4 4"/><path d="M5 14v5h14v-5"/></>,
    video:<><rect x="3.5" y="6" width="12" height="12" rx="2"/><path d="m15.5 10 5-3v10l-5-3z"/></>,
    scan:<><path d="M4 9V5h4m8 0h4v4m0 6v4h-4m-8 0H4v-4"/><path d="M7 12h10"/></>,
    link:<><path d="M10 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.7 1.7"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 19.2l1.7-1.7"/></>,
    close:<><path d="m6 6 12 12M18 6 6 18"/></>,
    timer:<><circle cx="12" cy="13" r="8"/><path d="M12 13V8m-3-5h6m2 2 1.5-1.5"/></>,
    lock:<><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/></>
    ,unlock:<><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 7.5-2M12 15v2"/></>,
    person:<><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></>,
    edit:<><path d="m4 16.5-.8 4.3 4.3-.8L19 8.5 15.5 5 4 16.5Z"/><path d="m13.8 6.7 3.5 3.5"/></>,
    folder:<><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M3 10h18"/></>,
    path:<><path d="M5 5.5c5-3 9 3 14 0M5 12c5-3 9 3 14 0M5 18.5c5-3 9 3 14 0"/><circle cx="5" cy="5.5" r="1"/><circle cx="19" cy="12" r="1"/></>,
    calendar:<><rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M7.5 3.5v3M16.5 3.5v3M3.5 9h17m-12 4h.01M12 13h.01M16.5 13h.01M7.5 17h.01M12 17h.01"/></>,
    memories:<><rect x="5" y="4" width="14" height="16" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5M3 7v13a2 2 0 0 0 2 2h11"/></>
  };
  return <svg {...common}>{paths[name]}</svg>;
}
function saveLocalMedia(uid: string, slot: string, file: File) {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.open("diary-path-media", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const tx = request.result.transaction("files", "readwrite");
      tx.objectStore("files").put(file, `${uid}:${slot}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
  });
}
function readLocalMedia(id: string) {
  return new Promise<Blob | null>((resolve) => {
    const request = indexedDB.open("diary-path-media", 1);
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const tx = request.result.transaction("files", "readonly");
      const get = tx.objectStore("files").get(id);
      get.onsuccess = () => resolve(get.result instanceof Blob ? get.result : null);
      get.onerror = () => resolve(null);
    };
  });
}

export default function UserExperience({ user }: { user: User }) {
  const [screen,setScreenState]=useState(()=>localStorage.getItem(`diary-path-lock:${user.uid}`)?"Lock":screenFromRoute()!=="Path"?screenFromRoute():sessionStorage.getItem(`diary-path-onboarding:${user.uid}`)==="welcome"?"Welcome":"Path"), [date, setDate] = useState(new Date()), [hour, setHour] = useState(new Date().getHours()), [now, setNow] = useState(new Date());
  const routePopRef=useRef(false);
  function setScreen(next:string) {
    setScreenState(next);
    const route=screenRoutes[next]||"/app";
    if(window.location.pathname!==route){window.history.pushState({paranjoRoute:true},"",route);}
  }
  const screenHistoryRef=useRef<string[]>([]),previousScreenRef=useRef(screen),skipScreenHistoryRef=useRef(false);
  const [cameraMode, setCameraMode] = useState<"photo" | "video">("photo");
  const [pinChangeMode,setPinChangeMode]=useState(false);
  const [newPinConfirm,setNewPinConfirm]=useState("");
  const [recording, setRecording] = useState(false);
  const cameraPreview = useRef<HTMLVideoElement | null>(null);
  const cameraStream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const recordedChunks = useRef<Blob[]>([]);
  const [entries, setEntries] = useState<Record<string, Entry>>({}), [labels, setLabels] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState(""), [selectedKind, setSelectedKind] = useState<"slot"|"hour"|"line">("slot"), [selectedLine, setSelectedLine] = useState(-1), [detailId, setDetailId] = useState(""), [name, setName] = useState(""), [text, setText] = useState(""), [link, setLink] = useState("");
  const [memoryModalOpen,setMemoryModalOpen]=useState(false);
  const [notebookSlot,setNotebookSlot]=useState(()=>tenMinuteKey(new Date()));
  const notebookSlotRef=useRef(notebookSlot), notebookDraftRef=useRef("");
  const [followNotebook,setFollowNotebook]=useState(true);
  const [arrivingSlot,setArrivingSlot]=useState("");
  const observedSlotRef=useRef(tenMinuteKey(new Date()));
  const [timerOpen,setTimerOpen]=useState(false);
  const [query, setQuery] = useState(""), [filter, setFilter] = useState("All"), [error, setError] = useState(""), [menu, setMenu] = useState(false), [sidebarCollapsed,setSidebarCollapsed]=useState(()=>localStorage.getItem("diary-path-sidebar-collapsed")==="true"), [localFile, setLocalFile] = useState<File | null>(null);
  const [noteFullPage,setNoteFullPage]=useState(false);
  const [openMemoryFolder,setOpenMemoryFolder]=useState("");
  const [localPreview, setLocalPreview] = useState<{ url: string; type: string; name: string } | null>(null);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [announcement,setAnnouncement]=useState<Announcement|null>(null),[dismissedAnnouncement,setDismissedAnnouncement]=useState("");
  const [botUsername, setBotUsername] = useState(() => localStorage.getItem("diary-path-bot-username") || "");
  const [botLink, setBotLink] = useState("");
  const [telegramLinked, setTelegramLinked] = useState(false);
  const [telegramWebhookReady, setTelegramWebhookReady] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("diary-path-theme") || "Warm morning");
  const [moreActions, setMoreActions] = useState(false);
  const [pin, setPin] = useState(""), [pinConfirm, setPinConfirm] = useState("");
  const [lockFeedback,setLockFeedback]=useState<"idle"|"error"|"success">("idle");
  const [lockBusy,setLockBusy]=useState(false);
  const [lockTransition,setLockTransition]=useState(false);
  const [profile,setProfile]=useState<DiaryProfile>(()=>{try{return {...{name:user.displayName||"",age:"",gender:"",pronouns:"",about:""},...JSON.parse(localStorage.getItem(`diary-path-profile:${user.uid}`)||"{}")};}catch{return {name:user.displayName||"",age:"",gender:"",pronouns:"",about:""};}});
  const [profileSaved,setProfileSaved]=useState(false);
  const [profileOpen,setProfileOpen]=useState(false);
  const [reminders, setReminders] = useState<boolean[]>(() => {
    try { return JSON.parse(localStorage.getItem("diary-path-reminders") || "[true,true,false]") as boolean[]; }
    catch { return [true, true, false]; }
  });
  const [startDate, setStartDate] = useState(dateKey(new Date())), [month, setMonth] = useState(new Date());
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(()=>{
    if(previousScreenRef.current===screen)return;
    if(skipScreenHistoryRef.current)skipScreenHistoryRef.current=false;
    else screenHistoryRef.current.push(previousScreenRef.current);
    previousScreenRef.current=screen;
  },[screen]);
  useEffect(()=>{
    const onPopState=()=>{const next=screenFromRoute();skipScreenHistoryRef.current=true;setScreenState(localStorage.getItem(`diary-path-lock:${user.uid}`)?"Lock":next);};
    window.addEventListener("popstate",onPopState);
    return()=>window.removeEventListener("popstate",onPopState);
  },[user.uid]);
  useEffect(()=>{
    const route=screenRoutes[screen]||"/app";
    if(window.location.pathname!==route)window.history.replaceState({paranjoRoute:true},"",route);
  },[]);
  useEffect(()=>{
    if(!memoryModalOpen)return;
    const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==="Escape")setMemoryModalOpen(false);};
    window.addEventListener("keydown",closeOnEscape);
    return ()=>window.removeEventListener("keydown",closeOnEscape);
  },[memoryModalOpen]);
  useEffect(()=>{
    const current=tenMinuteKey(now);
    if(current===observedSlotRef.current)return;
    observedSlotRef.current=current;
    setArrivingSlot(current);
  },[now]);
  useEffect(()=>{
    if(!arrivingSlot)return;
    const timeout=window.setTimeout(()=>setArrivingSlot(""),1400);
    return ()=>window.clearTimeout(timeout);
  },[arrivingSlot]);
  useEffect(()=>{notebookDraftRef.current=text;},[text]);
  useEffect(()=>{
    const current=tenMinuteKey(now);
    if(!followNotebook||current===notebookSlotRef.current)return;
    const previous=notebookSlotRef.current,draft=notebookDraftRef.current.trim();
    notebookSlotRef.current=current;setNotebookSlot(current);setText("");notebookDraftRef.current="";
    if(draft)void saveNotebookTextTo(previous,draft).catch(()=>{setText(draft);notebookDraftRef.current=draft;setError("The page moved, but this draft could not be saved. It has been restored for retry.");});
  },[now,followNotebook]);
  useEffect(() => {
    if (!["Camera","Scan"].includes(screen) || !navigator.mediaDevices?.getUserMedia) return;
    let active = true;
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then(stream => {
      if (!active) { stream.getTracks().forEach(track => track.stop()); return; }
      cameraStream.current = stream;
      if (cameraPreview.current) cameraPreview.current.srcObject = stream;
    }).catch(() => setError("Camera access was unavailable. You can still upload a photo or video."));
    return () => { active = false; cameraStream.current?.getTracks().forEach(track => track.stop()); cameraStream.current = null; };
  }, [screen]);
  useEffect(() => {
    if (!("Notification" in window) || Notification.permission !== "granted" || !reminders.some(Boolean)) return;
    const hour = now.getHours(), minute = now.getMinutes();
    const due = (reminders[0] && hour === 9 && minute < 1) || (reminders[1] && hour === 20 && minute < 1) || (reminders[2] && minute < 1);
    if (!due) return;
    const key = `diary-path-reminder-last:${user.uid}:${dateKey(now)}:${hour}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "sent");
    const title = reminders[0] && hour === 9 ? "Morning hello" : reminders[1] && hour === 20 ? "Anything to remember?" : "A small moment for your diary";
    new Notification(title, { body: "Your Diary Path is here when you’re ready.", icon: "/favicon.ico" });
  }, [now, reminders, user.uid]);
  useEffect(() => { const offline=()=>setScreen("Offline"); window.addEventListener("offline",offline); return ()=>window.removeEventListener("offline",offline); }, []);
  useEffect(() => {
    const stopProfile=onSnapshot(doc(db,"users",user.uid),p=>{if(p.exists()){if(typeof p.get("startDate")==="string")setStartDate(p.get("startDate"));setTelegramLinked(p.get("telegramLinked")===true);}});
    const stopEntries=onSnapshot(collection(db, "users", user.uid, "entries"), snap => { const next: Record<string, Entry> = {}; snap.forEach(d => next[d.id] = d.data() as Entry); setEntries(next); });
    return ()=>{stopProfile();stopEntries();};
  }, [user]);
  useEffect(() => onSnapshot(collection(db, "users", user.uid, "labels"), snap => { const next: Record<string, string> = {}; snap.forEach(d => { const p = d.get("periodKey"), n = d.get("name"); if (typeof p === "string" && typeof n === "string") next[p] = n; }); setLabels(next); }), [user]);
  useEffect(() => onSnapshot(collection(db, "users", user.uid, "inbox"), snap => setInbox(snap.docs.map(d => ({ id:d.id, ...d.data() } as InboxItem))), () => setError("Could not load Telegram inbox.")), [user]);
  useEffect(()=>onSnapshot(firestoreQuery(collection(db,"announcements"),where("active","==",true)),snapshot=>{
    const item=snapshot.docs.map(d=>({id:d.id,title:String(d.get("title")||""),message:String(d.get("message")||"")}))[0]||null;
    setAnnouncement(item);
  }),[]);
  useEffect(() => { let active = true, objectUrl = ""; const media = entries[detailId]?.media?.[0]; setLocalPreview(null); if (!media) return; void readLocalMedia(media.id).then(blob => { if (blob && active) { objectUrl = URL.createObjectURL(blob); setLocalPreview({ url: objectUrl, type: media.type, name: media.fileName }); } }); return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); }; }, [detailId, entries]);
  const day = dateKey(date), memories = useMemo(() => Object.entries(entries).sort(([a], [b]) => b.localeCompare(a)), [entries]);
  const daysWritten=new Set(memories.map(([id])=>id.slice(0,10))).size;
  const memoryFolders=useMemo(()=>{
    const groups=new Map<string,{date:string;hour:string;items:[string,Entry][]}>();
    for(const [id,item] of memories){
      const slot=item.slotStart||id,match=slot.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}):/);
      const datePart=match?.[1]||"Other moments",hourPart=match?.[2]||"";
      const key=hourPart?`${datePart} ${hourPart}`:"other";
      const accepted=`${id} ${item.name||""} ${item.text||""} ${(item.links||[]).join(" ")}`.toLowerCase().includes(query.toLowerCase())&&(filter==="All"||(filter==="Docs"?item.media?.some(m=>m.type==="application/pdf"):filter==="Photos"?item.media?.some(m=>m.type.startsWith("image/")):filter==="Videos"?item.media?.some(m=>m.type.startsWith("video/")):false));
      if(!accepted)continue;
      const group=groups.get(key)||{date:datePart,hour:hourPart,items:[]};
      group.items.push([id,item]);groups.set(key,group);
    }
    return [...groups.entries()].map(([key,value])=>({key,...value})).sort((a,b)=>b.key.localeCompare(a.key));
  },[memories,filter,query]);
  function goBack() {
    const previous=screenHistoryRef.current.pop()||"Path";
    skipScreenHistoryRef.current=true;setScreen(previous);
  }
  useEffect(()=>{if(screen==="Path"&&day===dateKey(now)&&hour!==now.getHours())setHour(now.getHours());},[day,hour,now,screen]);
  async function label(key: string, value: string, type: string) { setLabels(v => ({ ...v, [key]: value })); try { const ref = doc(db, "users", user.uid, "labels", slotId(key)); if (!value.trim()) await deleteDoc(ref); else await setDoc(ref, { periodKey: key, periodType: type, name: value.trim() }); } catch { setError("Could not save this name. Please try again."); } }
  function open(slot: string) { const item = entries[slotId(slot)]; setSelectedKind("slot"); setSelected(slot); setName(item?.name || ""); setText(item?.text || ""); setLink(item?.links?.[0] || ""); }
  function openMemoryDetail(id:string,item:Entry) {
    setDetailId(id);setName(item.name||"");setText(item.text||"");setLink(item.links?.[0]||"");
    setMemoryModalOpen(false);
    if(window.matchMedia("(min-width: 701px)").matches)setMemoryModalOpen(true);
    else setScreen("Memory");
  }
  async function saveMemoryDetail() {
    const item=entries[detailId];
    if(!item)return;
    try{
      await setDoc(doc(db,"users",user.uid,"entries",detailId),{...item,name:name.trim(),text:text.trim(),links:link.trim()?[link.trim()]:[],updatedAt:new Date().toISOString()},{merge:true});
      setError("");setMemoryModalOpen(false);
    }catch{setError("Could not save this memory. Please try again.");}
  }
  async function deleteMemoryDetail() {
    if(!window.confirm("Delete this memory?"))return;
    try{
      await deleteDoc(doc(db,"users",user.uid,"entries",detailId));
      setError("");setMemoryModalOpen(false);
    }catch{setError("Could not delete this memory. Please try again.");}
  }
  function openNotebookLine(index:number) {
    const lines=(entries[slotId(notebookSlot)]?.text||"").split("\n");
    setSelectedKind("line");setSelected(notebookSlot);setSelectedLine(index);setName("");setLink("");setText(lines[index]||"");
  }
  async function saveNotebookTextTo(slot:string,message:string) {
    const value=message.trim();
    if(!value)return;
    const id=slotId(slot),existing=entries[id];
    await setDoc(doc(db,"users",user.uid,"entries",id),{
      ...existing,slotStart:slot,name:existing?.name||"",text:existing?.text?`${existing.text}\n${value}`:value,
      links:existing?.links||[],media:existing?.media||[],pinned:existing?.pinned||false,source:"web",updatedAt:new Date().toISOString()
    });
  }
  function moveNotebookPage(amount:number) {
    const targetDate=dateFromSlot(notebookSlot);
    targetDate.setMinutes(targetDate.getMinutes()+amount*10);
    const target=tenMinuteKey(targetDate),draft=notebookDraftRef.current.trim();
    if(draft)void saveNotebookTextTo(notebookSlot,draft).catch(()=>setError("Could not save the draft before changing pages."));
    notebookDraftRef.current="";setText("");notebookSlotRef.current=target;setNotebookSlot(target);
    setFollowNotebook(target===tenMinuteKey(now));
  }
  function returnToCurrentNotebookPage() {
    const draft=notebookDraftRef.current.trim();
    if(draft)void saveNotebookTextTo(notebookSlot,draft).catch(()=>setError("Could not save the draft before returning to the current page."));
    const current=tenMinuteKey(now);
    notebookDraftRef.current="";setText("");notebookSlotRef.current=current;setNotebookSlot(current);setFollowNotebook(true);
  }
  async function sendNotebookText() {
    const message=text.trim();
    if(!message)return;
    try {
      await saveNotebookTextTo(notebookSlot,message);
      setText("");
      setError("");
    } catch { setError("Could not send this note. Your text is still here so you can retry."); }
  }
  async function togglePinned(id:string,item:Entry) {
    try {
      await setDoc(doc(db,"users",user.uid,"entries",id),{...item,pinned:!item.pinned,updatedAt:new Date().toISOString()},{merge:true});
      setError("");
    } catch { setError("Could not update the pin. Please try again."); }
  }
  function renderMentions(value:string) {
    return value.split(/(@[A-Za-z0-9_]{1,32})/g).map((part,index)=>part.startsWith("@")?<span className="ux-mention" key={`${part}-${index}`}>{part}</span>:part);
  }
  async function recordMedia(kind: "audio" | "video") {
    if (recorder.current?.state === "recording") { recorder.current.stop(); setRecording(false); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setError("Recording is unavailable here. Choose an existing file instead."); return; }
    try {
      const stream = kind === "audio" ? await navigator.mediaDevices.getUserMedia({ audio: true }) : cameraStream.current ?? await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      const instance = new MediaRecorder(stream);
      recordedChunks.current = [];
      instance.ondataavailable = event => { if (event.data.size) recordedChunks.current.push(event.data); };
      instance.onstop = () => {
        const blob = new Blob(recordedChunks.current, { type: instance.mimeType || (kind === "audio" ? "audio/webm" : "video/webm") });
        const file = new File([blob], `${kind}-${new Date().toISOString().replace(/[:.]/g,"-")}.${kind === "audio" ? "webm" : "webm"}`, { type: blob.type });
        setLocalFile(file); setName(current => current || file.name);
        stream.getTracks().forEach(track => { if (kind === "audio") track.stop(); });
        setScreen("Path");
        setSelected(`${dateKey(now)} ${String(now.getHours()).padStart(2,"0")}:${String(Math.floor(now.getMinutes()/10)*10).padStart(2,"0")}`);
      };
      recorder.current = instance;
      instance.start();
      setRecording(true);
    } catch { setError(kind === "audio" ? "Microphone access was unavailable. You can upload an audio file instead." : "Camera access was unavailable. You can upload a video instead."); }
  }
  async function captureFrame() {
    const video=cameraPreview.current;
    if(!video||video.readyState<2||!video.videoWidth){document.querySelector<HTMLInputElement>(".ux-file input")?.click();return;}
    const canvas=document.createElement("canvas");
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    canvas.getContext("2d")?.drawImage(video,0,0);
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",0.92));
    if(!blob){setError("Could not capture this image. Try uploading a photo.");return;}
    const file=new File([blob],`diary-${new Date().toISOString().replace(/[:.]/g,"-")}.jpg`,{type:"image/jpeg"});
    setLocalFile(file);setName(current=>current||file.name);setScreen("Path");
    setSelected(`${dateKey(now)} ${String(now.getHours()).padStart(2,"0")}:${String(Math.floor(now.getMinutes()/10)*10).padStart(2,"0")}`);
  }
  async function setReminder(index: number, enabled: boolean) {
    if (enabled && !("Notification" in window)) { setError("This browser does not support notifications."); return; }
    if (enabled && Notification.permission !== "granted") {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setError("Notification permission was not granted."); return; }
    }
    const next = reminders.map((value, i) => i === index ? enabled : value);
    setReminders(next);
    localStorage.setItem("diary-path-reminders", JSON.stringify(next));
    setError("");
  }
  async function lockHash(value: string, salt: string) {
    const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(`${user.uid}:${value}`),"PBKDF2",false,["deriveBits"]);
    const digest = await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:250_000,hash:"SHA-256"},material,256);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }
  async function savePin() {
    if(lockBusy)return;
    if (!/^\d{4,8}$/.test(pin)) { setLockFeedback("error");setError("Choose a PIN with 4–8 digits."); return; }
    if (pin !== pinConfirm) { setLockFeedback("error");setError("The PINs don’t match."); return; }
    setLockBusy(true);
    try{
      const salt=crypto.randomUUID();
      localStorage.setItem(`diary-path-lock:${user.uid}`,JSON.stringify({salt,hash:await lockHash(pin,salt)}));
      setPin("");setPinConfirm("");setError("");setLockFeedback("success");
      window.setTimeout(()=>{setScreen("Path");setLockFeedback("idle");setLockBusy(false);},850);
    }catch{setLockFeedback("error");setError("Could not set up the lock on this device.");setLockBusy(false);}
  }
  async function unlockOrDisable(disable=false) {
    if(lockBusy)return;
    setLockBusy(true);
    try {
      const saved=JSON.parse(localStorage.getItem(`diary-path-lock:${user.uid}`)||"null") as {salt:string;hash:string}|null;
      if(!saved||await lockHash(pin,saved.salt)!==saved.hash){setLockFeedback("error");setError("That PIN is not correct. Try again.");setPin("");setLockBusy(false);return;}
      setPin("");setError("");setLockFeedback("success");
      if(disable)localStorage.removeItem(`diary-path-lock:${user.uid}`);
      window.setTimeout(()=>{setScreen("Path");setLockFeedback("idle");setLockBusy(false);},700);
    } catch {setLockFeedback("error");setError("Could not verify the PIN on this device.");setLockBusy(false);}
  }
  async function changePin() {
    if(lockBusy)return;
    const key=`diary-path-lock:${user.uid}`;
    const saved=JSON.parse(localStorage.getItem(key)||"null") as {salt:string;hash:string}|null;
    if(!saved){setError("No app passcode is set on this device.");setLockFeedback("error");return;}
    if(!/^\d{4,8}$/.test(pinConfirm)){setError("Choose a new passcode with 4–8 digits.");setLockFeedback("error");return;}
    if(pinConfirm!==newPinConfirm){setError("The new passcodes don’t match.");setLockFeedback("error");return;}
    setLockBusy(true);
    try{
      if(await lockHash(pin,saved.salt)!==saved.hash){setError("Your current passcode is not correct.");setLockFeedback("error");setPin("");setLockBusy(false);return;}
      const salt=crypto.randomUUID();
      localStorage.setItem(key,JSON.stringify({salt,hash:await lockHash(pinConfirm,salt)}));
      setPin("");setPinConfirm("");setNewPinConfirm("");setError("");setLockFeedback("success");
      window.setTimeout(()=>{setPinChangeMode(false);setScreen("Path");setLockFeedback("idle");setLockBusy(false);},800);
    }catch{setError("Could not update the passcode on this device.");setLockFeedback("error");setLockBusy(false);}
  }
  function lockNow() {
    setPin("");setPinConfirm("");setError("");setLockFeedback("idle");setLockBusy(false);setLockTransition(true);setScreen("Lock");
    window.setTimeout(()=>setLockTransition(false),900);
  }
  function saveProfile(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try{localStorage.setItem(`diary-path-profile:${user.uid}`,JSON.stringify(profile));setProfileSaved(true);setError("");}
    catch{setProfileSaved(false);setError("Could not save your profile on this device.");}
  }
  async function exportDiary() {
    try {
      const exported:{id:string;entry:Entry;localMedia?:{name:string;type:string;base64:string}[]}[]=[];
      for(const [id,entry] of memories){
        const localMedia=[];
        for(const media of entry.media||[]){
          const blob=await readLocalMedia(media.id);
          if(blob){const bytes=new Uint8Array(await blob.arrayBuffer());let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));localMedia.push({name:media.fileName,type:media.type,base64:btoa(binary)});}
        }
        exported.push({id,entry,...(localMedia.length?{localMedia}:{})});
      }
      const payload={format:"Diary Path backup",version:1,exportedAt:new Date().toISOString(),startDate,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,entries:exported,labels};
      const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
      const a=document.createElement("a");a.href=url;a.download=`diary-path-${dateKey(new Date())}.json`;a.click();URL.revokeObjectURL(url);
      setError("");
    } catch { setError("Export failed. Check available storage and try again."); }
  }
  async function createTelegramLink() {
    const username=botUsername.trim().replace(/^@/,"");
    if(!/^[A-Za-z0-9_]{5,32}$/.test(username)){setError("Enter the Telegram bot username (without t.me/).");return;}
    try {
      localStorage.setItem("diary-path-bot-username",username);
      const result=await httpsCallable<Record<string,never>,{code:string}>(functions,"createLinkCode")({});
      setBotLink(`https://t.me/${username}?start=${encodeURIComponent(result.data.code)}`);
      setError("");
    } catch { setError("Could not create a Telegram link. Check that the Functions are deployed."); }
  }
  async function loadBotUsername() {
    try { const result=await httpsCallable<Record<string,never>,{username:string}>(functions,"telegramBotInfo")({});setBotUsername(result.data.username);localStorage.setItem("diary-path-bot-username",result.data.username);setError(""); }
    catch { setError("Telegram bot details are unavailable. Configure the TELEGRAM_BOT_TOKEN Functions secret."); }
  }
  async function activateWebhook() {
    try {
      await httpsCallable<Record<string,never>,{ok:boolean}>(functions,"activateTelegramWebhook")({});
      setTelegramWebhookReady(true);
      setError("");
    } catch { setError("Webhook activation failed. Deploy Functions and configure both Telegram secrets first."); }
  }
  async function unlinkTelegram() {
    try { await httpsCallable<Record<string,never>,{ok:boolean}>(functions,"unlinkTelegram")({}); setBotLink("");setError(""); }
    catch { setError("Could not unlink Telegram. Use /stop in your Telegram chat."); }
  }
  async function downloadTelegramItem(item: InboxItem) {
    try {
      const token=await auth.currentUser?.getIdToken();
      if(!token)throw new Error("Sign in required");
      const response=await fetch(`https://us-central1-paratel-48eed.cloudfunctions.net/downloadTelegramMedia?inboxId=${encodeURIComponent(item.id)}`,{headers:{Authorization:`Bearer ${token}`}});
      if(!response.ok)throw new Error("Download failed");
      const blob=await response.blob();
      const date=new Date(item.messageTime*1000), minute=Math.floor(date.getMinutes()/10)*10;
      const slot=`${dateKey(date)} ${String(date.getHours()).padStart(2,"0")}:${String(minute).padStart(2,"0")}`;
      const file=new File([blob],item.fileName||`telegram-${item.type}-${item.id}`,{type:blob.type||"application/octet-stream"});
      await saveLocalMedia(user.uid,slot,file);
      await setDoc(doc(db,"users",user.uid,"entries",slotId(slot)),{slotStart:slot,name:file.name,text:"",links:[],media:[{id:`${user.uid}:${slot}`,type:file.type,fileName:file.name}],source:"telegram",updatedAt:new Date().toISOString()},{merge:true});
      await deleteDoc(doc(db,"users",user.uid,"inbox",item.id));
    } catch { setError("Could not download this Telegram item. It remains in your inbox to retry."); }
  }
  async function saveLink() {
    try {
      const url=new URL(link.trim());
      if(!["http:","https:"].includes(url.protocol))throw new Error("Only web links can be saved.");
      const slot=`${dateKey(now)} ${String(now.getHours()).padStart(2,"0")}:${String(Math.floor(now.getMinutes()/10)*10).padStart(2,"0")}`;
      await setDoc(doc(db,"users",user.uid,"entries",slotId(slot)),{slotStart:slot,name:name.trim()||url.hostname,text:text.trim(),links:[url.toString()],source:"web",updatedAt:new Date().toISOString()},{merge:true});
      setError("");setName("");setText("");setLink("");setScreen("Path");
    } catch { setError("Enter a valid http or https link before saving."); }
  }
  async function openHour(h: number) { const key=`${day} ${h}`; const labelDoc=await getDoc(doc(db,"users",user.uid,"labels",slotId(key))); setHour(h); setSelectedKind("hour"); setSelected(`${String(h).padStart(2,"0")}:00`); setName(labels[key]||""); setText(labelDoc.get("text")||""); setLink(""); }
  async function save() {
    if(!selected)return;
    try {
      if(selectedKind==="hour") {
        const key=`${day} ${hour}`;
        await setDoc(doc(db,"users",user.uid,"labels",slotId(key)),{periodKey:key,periodType:"hour",name:name.trim(),text:text.trim()});
        setLabels(v=>({...v,[key]:name.trim()}));setSelected("");return;
      }
      const ref=doc(db,"users",user.uid,"entries",slotId(selected)),old=entries[slotId(selected)];
      if(selectedKind==="line") {
        const lines=(old?.text||"").split("\n");
        const replacement=text.trim().replace(/\s*\n\s*/g," ");
        if(replacement)lines[selectedLine]=replacement;else lines.splice(selectedLine,1);
        const nextText=lines.filter((_,index)=>index!==selectedLine||Boolean(replacement)).join("\n").trim();
        if(!nextText&&!old?.name&&!old?.links?.length&&!old?.media?.length)await deleteDoc(ref);
        else await setDoc(ref,{...old,text:nextText,slotStart:selected,updatedAt:new Date().toISOString()},{merge:true});
        setSelected("");setSelectedLine(-1);return;
      }
      if(localFile)await saveLocalMedia(user.uid,selected,localFile);
      const item={name:name.trim(),text:text.trim(),links:link.trim()?[link.trim()]:[],media:localFile?[{id:`${user.uid}:${selected}`,type:localFile.type,fileName:localFile.name}]:old?.media||[],pinned:old?.pinned||false,slotStart:selected,source:"web",updatedAt:new Date().toISOString()};
      if(!item.name&&!item.text&&!item.links.length&&!item.media.length)await deleteDoc(ref);else await setDoc(ref,item);
      const complete=slots.every(s=>s.key===selected||Boolean(entries[slotId(s.key)]));
      setLocalFile(null);setSelected("");if(complete)setScreen("Celebrate");
    } catch { if(!navigator.onLine)setScreen("Offline");else setError("Could not save this memory. Check your connection and try again."); }
  }
  const slots = [50, 40, 30, 20, 10, 0].map(minute => { const at = new Date(date); at.setHours(hour, minute, 0, 0); return { minute, at, key: `${day} ${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`, locked: at > now, current: now.getTime() >= at.getTime() && now.getTime() < at.getTime() + 600000 }; });
  const entryBody = (item: Entry) => item.text || item.links?.[0] || "Saved moment";
  const heading = (title: string) => <header className="ux-heading"><h1>{title}</h1><button className="ux-pill butter" onClick={goBack}>Back</button></header>;
  function saveFile(file?: File) { if (!file || !selected) return; setName(name || file.name); setText(text ? `${text}\n[Local file: ${file.name}]` : `[Local file: ${file.name}]`); }
  function renderCalendar() { const first = new Date(month.getFullYear(), month.getMonth(), 1).getDay(), count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), monthKey=`month:${month.getFullYear()}-${month.getMonth()+1}`; return <><h1 className="ux-title">Calendar</h1><div className="ux-periods">{["Day","Week","Month","Year"].map(x=><button key={x} className={`ux-pill ${x==="Month"?"butter":""}`} onClick={()=>setScreen(x)}>{x}</button>)}</div><input className="ux-calendar-name" aria-label="Name this month" placeholder="Name this month…" value={labels[monthKey]||""} onChange={e=>setLabels(v=>({...v,[monthKey]:e.target.value}))} onBlur={e=>void label(monthKey,e.target.value,"month")} /><div className="ux-month"><button aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button><strong>{month.toLocaleDateString(undefined,{month:"long",year:"numeric"})}</strong><button aria-label="Next month" disabled={month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth()} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button></div><div className="ux-calendar" role="grid" aria-label={month.toLocaleDateString(undefined,{month:"long",year:"numeric"})}>{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((d,i)=><strong className="ux-calendar-weekday" role="columnheader" key={`${d}-${i}`}>{d}</strong>)}{Array.from({length:first},(_,i)=><span className="ux-calendar-blank" aria-hidden="true" key={`blank-${i}`} />)}{Array.from({length:count},(_,i)=>{const d=new Date(month.getFullYear(),month.getMonth(),i+1), k=dateKey(d), has=memories.some(([id])=>id.startsWith(k)); return <button role="gridcell" aria-label={`${d.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}${has?", memories saved":""}`} key={k} className={`${has?"has":d.toDateString()===now.toDateString()?"today":d>now?"future":"past"}`} disabled={d>now} onClick={()=>{setDate(d);setScreen("Path");}}>{i+1}{has&&<i />}</button>;})}</div><button className="ux-calendar-week" onClick={()=>setScreen("Week")}><strong>Week {Math.ceil((date.getDate()+first)/7)} · name it</strong><span>Tap a week, month or year to title it</span></button></>; }
  const isLocked=Boolean(localStorage.getItem(`diary-path-lock:${user.uid}`))&&screen==="Lock";
  const navSelection=screen==="Memory"?"Memories":["Notify","Lock","Export","Theme","Bot"].includes(screen)?"Me":screen;
  const hasOwnBack=["Diary","Hours","Camera","Scan","Link","Voice","Day","Week","Month","Year"].includes(screen);
  const notebookEntry=entries[slotId(notebookSlot)];
  const notebookLines=(notebookEntry?.text||"").split("\n").filter(Boolean);
  const timerRemaining=countdownToSlot(now),timerProgress=1-timerRemaining/600;
  const nextSlotDate=new Date(now);nextSlotDate.setSeconds(0,0);nextSlotDate.setMinutes(Math.floor(now.getMinutes()/10)*10+10);
  const periodStart=new Date(date),periodEnd=new Date(date);
  if(screen==="Week"){const offset=(periodStart.getDay()+6)%7;periodStart.setDate(periodStart.getDate()-offset);periodEnd.setTime(periodStart.getTime());periodEnd.setDate(periodEnd.getDate()+6);}
  else if(screen==="Month"){periodStart.setDate(1);periodEnd.setFullYear(periodStart.getFullYear(),periodStart.getMonth()+1,0);}
  else if(screen==="Year"){periodStart.setMonth(0,1);periodEnd.setMonth(11,31);}
  const periodKey=`${screen.toLowerCase()}:${day}`;
  const periodMemories=memories.filter(([id,item])=>{const entryDay=(item.slotStart||id).slice(0,10);return entryDay>=dateKey(periodStart)&&entryDay<=dateKey(periodEnd);});
  const periodDateLabel=screen==="Day"?date.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"}):screen==="Week"?`${periodStart.toLocaleDateString(undefined,{month:"short",day:"numeric"})} – ${periodEnd.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}`:screen==="Month"?date.toLocaleDateString(undefined,{month:"long",year:"numeric"}):String(date.getFullYear());
  return <main className={`ux-app ${arrivingSlot?"ux-time-transition":""} ${lockTransition?"ux-locking-transition":""} ${isLocked?"ux-locked":""} ${noteFullPage?"ux-note-fullscreen":""} ux-theme-${theme.toLowerCase().replaceAll(" ","-")} ux-screen-${screen.toLowerCase()}`}>
    {!isLocked&&screen!=="Lock"&&<header className="ux-top"><button className="ux-brand" onClick={()=>setScreen("Path")}><span>☀</span> Diary Path</button><span>{user.email}</span><button className="ux-pill" onClick={()=>void signOut(auth)}>Log out</button></header>}
    {!isLocked&&screen!=="Path"&&!hasOwnBack&&<button className="ux-page-back" aria-label="Back" title="Back" onClick={goBack}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M15 18 9 12l6-6M9 12h11" /></svg></button>}
     <div className="ux-layout"><nav className={`ux-nav ${menu?"show":""} ${sidebarCollapsed?"collapsed":""}`} aria-label="Diary Path navigation"><div className="ux-nav-head"><strong>Your space</strong><button className="ux-nav-collapse" aria-label={sidebarCollapsed?"Expand sidebar":"Collapse sidebar"} title={sidebarCollapsed?"Expand sidebar":"Collapse sidebar"} onClick={()=>{const next=!sidebarCollapsed;setSidebarCollapsed(next);localStorage.setItem("diary-path-sidebar-collapsed",String(next));}}>{sidebarCollapsed?"›":"‹"}</button></div><div className="ux-nav-group"><span className="ux-nav-group-label">Your diary</span>{(["Path","Diary","Calendar","Memories","Me"] as const).map((x,i)=><button key={x} data-nav-item={x} title={x==="Path"?"Climb":x} aria-current={navSelection===x?"page":undefined} className={navSelection===x?"active":""} onClick={()=>{setScreen(x);setMenu(false);}}><span className="ux-nav-item-icon"><ToolIcon name={(["path","write","calendar","memories","person"] as const)[i]} /></span><span className="ux-nav-item-label">{x==="Path"?"Climb":x}</span></button>)}</div><div className="ux-nav-group ux-nav-capture-group"><span className="ux-nav-group-label">Keep a moment</span>{(["Photo / video","Scan a document","Save a link","Voice note"] as const).map((x,i)=><button key={x} title={x} className={screen===(["Camera","Scan","Link","Voice"][i])?"active":""} onClick={()=>{setScreen(["Camera","Scan","Link","Voice"][i]);setMenu(false);}}><span className="ux-nav-item-icon"><ToolIcon name={(["camera","scan","link","video"] as const)[i]} /></span><span className="ux-nav-item-label">{x}</span></button>)}</div><div className="ux-nav-group"><span className="ux-nav-group-label">Your settings</span>{(["Tour","Notify","Bot"] as const).map((x,i)=><button key={x} title={x==="Notify"?"Reminders":x==="Bot"?"Telegram":x} className={screen===x?"active":""} onClick={()=>{setScreen(x);setMenu(false);}}><span className="ux-nav-item-icon"><ToolIcon name={(["path","timer","link"] as const)[i]} /></span><span className="ux-nav-item-label">{x==="Notify"?"Reminders":x==="Bot"?"Telegram":x}</span></button>)}</div><div className="ux-nav-footer"><span className="ux-nav-private-dot" />Private to you</div></nav>
    {!isLocked&&screen!=="Lock"&&<button className="ux-menu" onClick={()=>setMenu(!menu)}>☰ Menu</button>}<section className="ux-content">{error&&screen!=="Lock"&&<p className="ux-error" role="alert">{error}<button onClick={()=>setError("")}>×</button></p>}{announcement&&announcement.id!==dismissedAnnouncement&&screen!=="Lock"&&<aside className="ux-announcement"><span className="ux-announcement-tag">UPDATE</span><div><strong>{announcement.title}</strong><p>{announcement.message}</p></div><button aria-label="Dismiss announcement" onClick={()=>setDismissedAnnouncement(announcement.id)}><ToolIcon name="close" /></button></aside>}
      {screen==="Path"&&<><div className="ux-hero"><h1>Day {Math.max(1,Math.floor((new Date(`${day}T00:00:00`).getTime()-new Date(`${startDate}T00:00:00`).getTime())/86400000)+1)}</h1><button className="ux-all-hours" onClick={()=>setScreen("Hours")}>All hours ↑</button><button className="ux-timer-launch running" aria-label={`Ten-minute countdown: ${formatCountdown(timerRemaining)} remaining`} onClick={()=>setTimerOpen(true)}><ToolIcon name="timer" /><span>{formatCountdown(timerRemaining)}</span></button><p>Hour {String(hour).padStart(2,"0")} · “{labels[`${day} ${hour}`]||"Name this hour"}”</p><span className="ux-current-slot-indicator" aria-label={`Current ten-minute page :${String(Math.floor(now.getMinutes()/10)*10).padStart(2,"0")}`}>NOW · :{String(Math.floor(now.getMinutes()/10)*10).padStart(2,"0")}</span><button className="ux-day-prev" disabled={day<=startDate} onClick={()=>setDate(new Date(date.getFullYear(),date.getMonth(),date.getDate()-1))}>‹</button><button className="ux-day-next" disabled={day>=dateKey(now)} onClick={()=>setDate(new Date(date.getFullYear(),date.getMonth(),date.getDate()+1))}>›</button><svg className="ux-smile" aria-hidden="true" viewBox="0 0 70 70"><circle cx="35" cy="35" r="32" fill="#ffd66b"/><path d="M21 30q4-5 8 0M41 30q4-5 8 0M23 43q12 12 24 0" fill="none" stroke="#43264a" strokeWidth="3.5" strokeLinecap="round"/></svg></div><svg className="ux-trail" aria-hidden="true" viewBox="0 0 390 844"><path d="M195 190 C330 220 320 260 270 285 S90 340 120 385 S300 430 270 490 S90 540 120 590 S240 650 195 700" fill="none" stroke="#f3c9a8" strokeWidth="14" strokeLinecap="round" strokeDasharray="2 24"/></svg><div className="ux-climb">{slots.map(s=>{const item=entries[slotId(s.key)];return <button key={s.key} aria-label={`${s.key}${item?", filled":s.current?", now":s.locked?", locked":", skipped, tap to fill"}`} disabled={s.locked} className={`ux-slot ${item?"done":""} ${s.current?"current":""} ${s.locked?"locked":""} ${s.key===arrivingSlot?"arriving":""}`} onClick={()=>open(s.key)}><b>:{String(s.minute).padStart(2,"0")}</b>{s.current&&<i>NOW</i>}{!item&&!s.current&&!s.locked&&s.minute===20&&<em>Tap to fill</em>}</button>;})}</div><button className="ux-notebook-link" onClick={()=>setScreen("Diary")}>Notebook</button><button className="ux-memories-link" onClick={()=>setScreen("Memories")}>Browse memories</button><button className="ux-quick-lock" aria-label="Lock diary now" title="Lock diary now" onClick={lockNow}><ToolIcon name="unlock" /></button></>}
      {screen==="Hours"&&<><div className="ux-hours-head"><h1>Day {Math.max(1,Math.floor((new Date(`${day}T00:00:00`).getTime()-new Date(`${startDate}T00:00:00`).getTime())/86400000)+1)} · climb</h1><button onClick={goBack}>Back</button></div><div className="ux-hour-path">{Array.from(new Set(Array.from({length:7},(_,i)=>hour+3-i).filter(h=>h>=0&&h<24))).map(h=>{const start=new Date(date);start.setHours(h,0,0,0);const locked=start>now, item=entries[slotId(`${day} ${String(h).padStart(2,"0")}:00`)];return <button disabled={locked} key={h} className={`ux-hour-node ${h===hour?"now":item?"done":""}`} onClick={()=>{if(!locked)void openHour(h);}}>{String(h).padStart(2,"0")}:00 <span>{labels[`${day} ${h}`]||item?.name||(!locked?"Tap to fill":"")}</span></button>;})}</div></>}
      {screen==="Calendar"&&renderCalendar()}
      {["Day","Week","Month","Year"].includes(screen)&&<div className="ux-period-page"><header className="ux-period-hero"><button className="ux-period-back" onClick={goBack} aria-label="Back to previous page">←</button><span className="ux-period-eyebrow">YOUR STORY, IN PERSPECTIVE</span><h1>{screen}</h1><p>{periodDateLabel}</p></header><nav className="ux-period-switcher" aria-label="Choose a time period">{["Day","Week","Month","Year"].map(value=><button key={value} className={screen===value?"active":""} aria-current={screen===value?"page":undefined} onClick={()=>setScreen(value)}>{value}</button>)}</nav><section className="ux-period-name-card"><div className="ux-period-name-heading"><span>MAKE THIS {screen.toUpperCase()} YOURS</span><h2>{labels[periodKey]?.trim()||"A chapter of your story"}</h2><p>Add a name to make this time easy to find again.</p></div><label className="ux-period-name-field"><span>Period name</span><input aria-label={`Name this ${screen.toLowerCase()}`} placeholder={`Name this ${screen.toLowerCase()}…`} value={labels[periodKey]||""} onChange={e=>setLabels(v=>({...v,[periodKey]:e.target.value}))} onBlur={e=>void label(periodKey,e.target.value,screen.toLowerCase())} /></label></section><section className="ux-period-stats" aria-label={`${screen} summary`}><article><strong>{periodMemories.length}</strong><span>{periodMemories.length===1?"moment saved":"moments saved"}</span></article><article><strong>{new Set(periodMemories.map(([id,item])=>(item.slotStart||id).slice(0,10))).size}</strong><span>{periodMemories.length===1?"day remembered":"days remembered"}</span></article></section><section className="ux-period-moments"><header><div><span>LOOKING BACK</span><h2>Moments from this {screen.toLowerCase()}</h2></div><b>{periodMemories.length}</b></header>{periodMemories.length?periodMemories.slice(0,5).map(([id,item],index)=><button className="ux-period-moment" key={id} onClick={()=>openMemoryDetail(id,item)}><i className={`tone-${index%4}`} /><span><strong>{item.name||"Untitled moment"}</strong><small>{item.slotStart||id} · {item.text||item.links?.[0]||"A moment you saved"}</small></span><b aria-hidden="true">›</b></button>):<div className="ux-period-empty"><span aria-hidden="true">✦</span><strong>A little room for your story</strong><p>No moments saved in this {screen.toLowerCase()} yet. Your next one can start on the Path.</p><button onClick={()=>{setDate(new Date());setScreen("Path");}}>Go to today’s Path</button></div>}</section></div>}
        {screen==="Diary"&&<><div className={`ux-notebook ${arrivingSlot===notebookSlot?"arriving":""}`}><div className="ux-paper"><header className="ux-notebook-pagebar"><button className="ux-notebook-path" onClick={goBack}>Back</button><button aria-label="Previous ten-minute page" onClick={()=>moveNotebookPage(-1)}>&#8249;</button><strong>{notebookSlot.slice(-5)}</strong><button aria-label="Next ten-minute page" disabled={dateFromSlot(notebookSlot).getTime()+600000>now.getTime()} onClick={()=>moveNotebookPage(1)}>&#8250;</button>{!followNotebook&&<button className="ux-follow-now" onClick={returnToCurrentNotebookPage}>Now</button>}<button type="button" className="ux-notebook-fullscreen" aria-label={noteFullPage?"Exit full-page notebook":"Open full-page notebook"} title={noteFullPage?"Exit full page":"Open full page"} aria-pressed={noteFullPage} onClick={()=>setNoteFullPage(value=>!value)}>{noteFullPage?"↙":"⛶"}</button></header><div className="ux-diary-date">{dateFromSlot(notebookSlot).toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"long"})}</div><div className="ux-diary-day">Day {Math.max(1,Math.floor((new Date(`${dateKey(dateFromSlot(notebookSlot))}T00:00:00`).getTime()-new Date(`${startDate}T00:00:00`).getTime())/86400000)+1)} of my story</div><div className="ux-notebook-lines">{notebookEntry&&<div className="ux-notebook-note-tools"><span>{notebookSlot.slice(-5)}</span><button aria-label={notebookEntry.pinned?"Unpin this page":"Pin this page"} aria-pressed={Boolean(notebookEntry.pinned)} onClick={()=>void togglePinned(slotId(notebookSlot),notebookEntry)}>{notebookEntry.pinned?"Pinned":"Pin page"}</button></div>}{notebookLines.map((line,index)=><button className="ux-notebook-line" aria-label={`Edit note line ${index+1}`} key={`${notebookSlot}-${index}`} onClick={()=>openNotebookLine(index)}>{renderMentions(line)}</button>)}{!notebookLines.length&&<div className="ux-notebook-prompt">Start writing below.</div>}</div></div></div><div className="ux-diary-compose"><button aria-label="Open notebook menu" onClick={()=>setMenu(!menu)}>Menu</button><button aria-label="Insert mention" onClick={()=>setText(value=>value?`${value} @`:"@")}>@</button><input aria-label="Write a notebook note" placeholder="Write on this page..." value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();void sendNotebookText();}}} /><button aria-label="Save note on this page" disabled={!text.trim()} onClick={()=>void sendNotebookText()}>&#10148;</button></div>{menu&&<div className="ux-diary-menu">{["New moment","Take photo or video","Upload a file","Scan a document","Save a link","Name today"].map((x,i)=><button key={x} onClick={()=>{setMenu(false);if(i===0)open(notebookSlot);else if(i<5)setScreen(["","Camera","Camera","Scan","Link"][i]);else setScreen("Path");}}>{x}</button>)}</div>}</>}{screen==="Memories"&&<><h1 className="ux-title">Memories</h1><p className="ux-memories-intro">Open an hour to explore its ten-minute moments.</p><input className="ux-search" aria-label="Search names, notes, links" placeholder="Search names, notes, links&#8230;" value={query} onChange={e=>setQuery(e.target.value)} /><div className="ux-filters">{["All","Photos","Videos","Docs"].map(x=><button className={`ux-pill ${filter===x?"butter":""}`} key={x} onClick={()=>setFilter(x)}>{x}</button>)}</div><div className="ux-memory-folders">{memoryFolders.map(folder=>{const folderDate=folder.date==="Other moments"?folder.date:new Date(`${folder.date}T00:00:00`).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});const hourLabel=folder.hour?new Date(`${folder.date}T${folder.hour}:00:00`).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"}):"Unsorted";const expanded=openMemoryFolder===folder.key;return <section className={`ux-memory-folder ${expanded?"expanded":""}`} key={folder.key}><button className="ux-memory-folder-head" aria-expanded={expanded} onClick={()=>setOpenMemoryFolder(expanded?"":folder.key)}><span className="ux-folder-icon"><ToolIcon name="folder" /></span><span className="ux-folder-title"><strong>{hourLabel}</strong><small>{folderDate} &middot; ten-minute pages</small></span><span className="ux-folder-count">{folder.items.length}</span><span className="ux-folder-chevron" aria-hidden="true" /></button>{expanded&&<div className="ux-memory-folder-items">{folder.items.map(([id,item])=>{const slot=item.slotStart||id;const time=slot.match(/\s(\d{2}:\d{2})/)?.[1]||"Moment";const kind=item.media?.[0]?.type.startsWith("image/")?"Photo":item.media?.[0]?.type.startsWith("video/")?"Video":item.media?.length?"File":item.links?.length?"Link":"Note";return <button className="ux-memory-folder-item" key={id} onClick={()=>openMemoryDetail(id,item)}><span className="ux-memory-time">{time}</span><span className="ux-memory-item-copy"><strong>{item.name||"Untitled moment"}</strong><small>{kind}{item.text?` \u00b7 ${item.text}`:""}</small></span><span className="ux-memory-item-arrow" aria-hidden="true">&#8250;</span></button>;})}</div>}</section>;})}{!memoryFolders.length&&<div className="ux-memory-folder-empty"><span className="ux-empty-search-icon" aria-hidden="true" /><strong>{memories.length?"No matching moments":"Your story starts here"}</strong><p>{memories.length?"Try another search or filter to find a saved page.":"Save a moment from any ten-minute page and it will appear here."}</p>{!memories.length&&<button onClick={()=>setScreen("Path")}>Go to Path</button>}</div>}</div></>}{screen==="Memory"&&(()=>{const item=entries[detailId];return item?<><h1 className="ux-title">Edit memory</h1><div className="ux-memory-detail-meta"><span>{item.slotStart||"Saved moment"}</span><button aria-label={item.pinned?"Unpin memory":"Pin memory"} aria-pressed={Boolean(item.pinned)} onClick={()=>void togglePinned(detailId,item)}>{item.pinned?"Pinned":"Pin"}</button></div>{item.media?.length?<div className="ux-media-preview">{localPreview?.type.startsWith("image/")?<img src={localPreview.url} alt={item.name||localPreview.name} />:localPreview?.type.startsWith("video/")?<video src={localPreview.url} controls />:localPreview?.type.startsWith("audio/")?<audio src={localPreview.url} controls />:localPreview?.url?<a href={localPreview.url} download={localPreview.name}>{localPreview.name}</a>:<span>This media is stored on another device.</span>}</div>:<div className="ux-memory-text-only">Text-only memory</div>}<label className="ux-memory-field">Title<input aria-label="Rename this memory" placeholder="Give this memory a title..." value={name} onChange={e=>setName(e.target.value)} /></label><label className="ux-memory-field">Note<textarea aria-label="Edit memory text" placeholder="Write your note..." value={text} onChange={e=>setText(e.target.value)} /></label><label className="ux-memory-field">Link<input aria-label="Edit memory link" placeholder="Paste a link (optional)" value={link} onChange={e=>setLink(e.target.value)} /></label><button className="ux-memory-action ux-memory-save" onClick={async()=>{try{await setDoc(doc(db,"users",user.uid,"entries",detailId),{...item,name:name.trim(),text:text.trim(),links:link.trim()?[link.trim()]:[],updatedAt:new Date().toISOString()},{merge:true});setError("");setScreen("Memories");}catch{setError("Could not save this memory. Please try again.");}}}>Save changes</button><button className="ux-memory-action ux-memory-delete" onClick={async()=>{if(window.confirm("Delete this memory?")){try{await deleteDoc(doc(db,"users",user.uid,"entries",detailId));setScreen("Memories");}catch{setError("Could not delete this memory. Please try again.");}}}}>Delete memory</button></>:<button className="ux-memory-action" onClick={()=>setScreen("Memories")}>Memory not found &middot; Back to memories</button>;})()}{screen==="Me"&&<><h1 className="ux-title">My diary</h1><div className="ux-profile-card"><button className="ux-profile-avatar" aria-label="Edit profile" title="Edit profile" onClick={()=>{setProfileSaved(false);setProfileOpen(true);}}><ToolIcon name="person" /><span className="ux-profile-edit-mark"><ToolIcon name="edit" /></span></button><div className="ux-profile-copy"><strong>{profile.name||user.displayName||"Your private diary"}</strong><span>{user.email}</span></div><span className="ux-profile-private">PRIVATE</span></div><section className="ux-me-group"><header><h2>Your story</h2><span>A little progress, day by day</span></header><div className="ux-me-story"><div className="ux-me-story-number">{memories.length}</div><div><strong>{memories.length===1?"moment saved":"moments saved"}</strong><span>{daysWritten} {daysWritten===1?"day":"days"} written</span></div></div></section><section className="ux-me-group"><header><h2>Privacy &amp; security</h2><span>Keep your diary yours</span></header><button className="ux-me-row" onClick={()=>setScreen("Lock")}><span className="ux-me-row-icon lilac"><ToolIcon name="lock" /></span><span><strong>App lock</strong><small>{localStorage.getItem(`diary-path-lock:${user.uid}`)?"PIN protection is on":"Add a PIN to protect this device"}</small></span><b aria-hidden="true">&#8250;</b></button><div className="ux-me-row static"><span className="ux-me-row-icon mint"><ToolIcon name="person" /></span><span><strong>Private by default</strong><small>Only you can see your diary</small></span><b className="ux-private-check" aria-label="Enabled">&#10003;</b></div></section><section className="ux-me-group"><header><h2>Preferences</h2><span>Make Diary Path feel right for you</span></header><button className="ux-me-row" onClick={()=>setScreen("Notify")}><span className="ux-me-row-icon peach">&#9786;</span><span><strong>Reminders</strong><small>{reminders[2]?"Hourly reminders on":"Choose when to be reminded"}</small></span><b aria-hidden="true">&#8250;</b></button><button className="ux-me-row" onClick={()=>setScreen("Export")}><span className="ux-me-row-icon sky"><ToolIcon name="upload" /></span><span><strong>Backup and export</strong><small>Keep a safe copy of your moments</small></span><b aria-hidden="true">&#8250;</b></button><button className="ux-me-row" onClick={()=>setScreen("Theme")}><span className="ux-me-row-icon butter">&#10022;</span><span><strong>Theme</strong><small>{theme}</small></span><b aria-hidden="true">&#8250;</b></button></section><button className="ux-signout" onClick={()=>void signOut(auth)}>Sign out</button></>}
      {["Camera","Scan","Link","Voice"].includes(screen)&&<>{screen==="Voice"&&<h1 className="ux-title">Voice note</h1>}<div className="ux-card">{screen!=="Voice"&&<h1 className="ux-capture-title">{screen==="Camera"?"Capture the moment":screen==="Scan"?"Scan a document":"Save a link"}</h1>}<p className="ux-capture-description">{screen==="Camera"?"Keep a clear snapshot of a moment.":screen==="Scan"?"Frame a page so it is easy to save and find.":screen==="Link"?"Save a useful page with a title and a note.":"Record a thought while it is fresh."}</p><div className={screen==="Camera"||screen==="Scan"?`ux-camera-preview ${screen==="Scan"?"ux-scan-preview":""}`:"ux-capture-preview"}>{(screen==="Camera"||screen==="Scan")&&<video ref={cameraPreview} autoPlay playsInline muted />}{screen==="Scan"&&<span>Fit the page inside the frame</span>}{screen==="Voice"&&"Tap record and speak"}{screen==="Link"&&"Link preview appears here"}</div>{screen==="Camera"&&<div className="ux-capture-modes"><button className={cameraMode==="photo"?"selected":""} onClick={()=>setCameraMode("photo")}>Photo</button><button className={cameraMode==="video"?"selected":""} onClick={()=>setCameraMode("video")}>Video</button></div>}{screen==="Link"&&<input placeholder="Paste a link…" value={link} onChange={e=>setLink(e.target.value)} />}{screen==="Voice"&&<input aria-label="Name this note" placeholder="Name this note" value={name} onChange={e=>setName(e.target.value)} />}{screen!=="Link"&&<label className="ux-file">{screen==="Camera"?"Upload from gallery":screen==="Scan"?"Upload a file":"Upload audio"}<input type="file" accept={screen==="Voice"?"audio/*":screen==="Scan"?"image/*,.pdf":screen==="Camera"?cameraMode==="photo"?"image/*":"video/*":"*/*"} capture={screen==="Camera"&&cameraMode==="photo"?"environment":undefined} onChange={e=>{if(e.target.files?.[0]){const file=e.target.files[0];setLocalFile(file);setName(name||file.name);setText("");setScreen("Path");setSelected(`${dateKey(now)} ${String(now.getHours()).padStart(2,"0")}:${String(Math.floor(now.getMinutes()/10)*10).padStart(2,"0")}`);}}} /></label>}{screen!=="Voice"&&screen!=="Camera"&&<input placeholder={screen==="Scan"?"Name this document…":"Name it…"} value={name} onChange={e=>setName(e.target.value)} />}{screen!=="Camera"&&screen!=="Scan"&&<input placeholder="Why keep it?" value={text} onChange={e=>setText(e.target.value)} />}{screen==="Camera"&&<button className={`ux-pill coral ${recording?"is-recording":""}`} aria-pressed={recording} onClick={()=>cameraMode==="video"?void recordMedia("video"):void captureFrame()}>{cameraMode==="photo"?"Take photo":recording?"Stop recording":"Record video"}</button>}{screen==="Scan"&&<button className="ux-pill mint" onClick={()=>void captureFrame()}>Scan page</button>}{screen==="Link"&&<button className="ux-pill mint" onClick={()=>void saveLink()}>Save memory</button>}{screen==="Voice"&&<><button className={`ux-pill coral ${recording?"is-recording":""}`} aria-pressed={recording} onClick={()=>void recordMedia("audio")}>{recording?"Stop recording":"Record"}</button><button className="ux-pill mint" onClick={()=>{setSelectedKind("slot");setSelected(`${dateKey(now)} ${String(now.getHours()).padStart(2,"0")}:${String(Math.floor(now.getMinutes()/10)*10).padStart(2,"0")}`);setScreen("Path");}}>Save memory</button><button className="ux-pill" onClick={goBack}>Cancel</button></>}</div>{screen!=="Voice"&&<button className="ux-capture-close" aria-label="Close" onClick={goBack}>×</button>}</>}
      {screen==="Welcome"&&<><h1 className="ux-title">Hello, you</h1><div className="ux-sun">☀</div>{["1. Climb your day, hour by hour","2. Tap a circle to save a memory","3. Skipped one? Fill it later"].map((x,i)=><div className={`ux-card ${["butter","mint","lilac"][i]}`} key={x}>{x}</div>)}<input aria-label="Your email" value={user.email||""} readOnly /><button className="ux-pill mint" onClick={()=>{sessionStorage.setItem(`diary-path-onboarding:${user.uid}`,"tour");setScreen("Tour");}}>Start Day 1</button><button className="ux-pill" onClick={()=>{sessionStorage.removeItem(`diary-path-onboarding:${user.uid}`);setScreen("Path");}}>I already have a diary</button></>}
      {screen==="Tour"||screen==="Empty"||screen==="Celebrate"?<><h1 className="ux-title">{screen==="Tour"?"Meet your path":screen==="Empty"?"Day 1":"Hour complete!"}</h1><div className="ux-sun">☀</div>{(screen==="Empty"?["Your story starts here. Nothing is filled yet, and that is okay."]:screen==="Celebrate"?["You reached the top of this hour.","Name this hour"]:["1 · This orange circle is now","2 · Tap it to save a memory","3 · Missed one? Fill it later"]).map((x,i)=><div className={`ux-card ${["butter","mint","lilac"][i%3]}`} key={x}>{x}</div>)}{screen==="Celebrate"&&<input placeholder="Name this hour" value={labels[`${day} ${hour}`]||""} onChange={e=>setLabels(v=>({...v,[`${day} ${hour}`]:e.target.value}))} onBlur={e=>void label(`${day} ${hour}`,e.target.value,"hour")} />}<button className="ux-pill mint" onClick={()=>{if(screen==="Empty"){sessionStorage.removeItem(`diary-path-onboarding:${user.uid}`);setScreen("Path");open(`${day} ${String(hour).padStart(2,"0")}:${String(Math.floor(now.getMinutes()/10)*10).padStart(2,"0")}`);return;}if(screen==="Tour"){sessionStorage.setItem(`diary-path-onboarding:${user.uid}`,"empty");setScreen(Object.keys(entries).length===0?"Empty":"Path");return;}setScreen("Hours");}}>{screen==="Empty"?"Add my first memory":screen==="Celebrate"?"Keep climbing":"Got it"}</button>{screen==="Tour"&&<button className="ux-pill" onClick={()=>{sessionStorage.removeItem(`diary-path-onboarding:${user.uid}`);setScreen("Path");}}>Skip</button>}</>:null}
      {screen==="Offline"&&<><h1 className="ux-title">No internet</h1><div className="ux-card peach">Your upload did not finish.</div><div className="ux-card">In the finished app, your memory will wait on this phone until you are online.</div><button className="ux-pill mint" onClick={()=>{if(navigator.onLine){setError("");setScreen("Path");}else setError("Still offline. Your unsent memory has not been uploaded.");}}>Try again</button><button className="ux-pill" onClick={goBack}>Keep for later</button></>}
      {screen==="Notify"&&<div className="ux-settings-page"><header className="ux-settings-hero reminders"><span className="ux-settings-kicker">A GENTLE NUDGE, WHEN YOU NEED IT</span><h1>Reminders</h1><p>Little prompts to help you pause and keep a moment.</p></header><div className="ux-reminder-summary"><span className="ux-reminder-summary-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 13V8m-3-5h6"/></svg></span><span><strong>{reminders.filter(Boolean).length} of 3 reminders on</strong><small>Times follow your device's local clock.</small></span></div><section className="ux-reminder-list">{[["Morning hello","A kind start to your day","9:00 AM"],["Evening check-in","A quiet moment to look back","8:00 PM"],["Hourly nudge","A small reminder at the top of each hour","Every hour"]].map(([title,description,time],i)=><label className={`ux-reminder-card ${reminders[i]?"enabled":""}`} key={title}><span className={`ux-reminder-symbol tone-${i}`} aria-hidden="true">{i===0?<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>:i===1?<svg viewBox="0 0 24 24"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"/></svg>:<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>}</span><span className="ux-reminder-copy"><strong>{title}</strong><small>{description}</small><em>{time}</em></span><input type="checkbox" aria-label={`${title} reminder`} checked={reminders[i]} onChange={e=>void setReminder(i,e.target.checked)} /></label>)}</section><div className="ux-reminder-note"><span aria-hidden="true">i</span><p>{typeof Notification!=="undefined"&&Notification.permission==="granted"?"Notifications are allowed on this device.":"Notifications appear while Diary Path is open and this browser allows them."}</p></div><button className="ux-settings-done" onClick={goBack}>Done</button></div>}
      {screen==="Lock"&&<div className={`ux-lock-panel ${lockFeedback==="error"?"has-error":""} ${lockFeedback==="success"?"has-success":""}`}><div className="ux-lock-emblem" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M18 28v-8a14 14 0 0 1 28 0v8"/><rect x="12" y="27" width="40" height="30" rx="9"/><circle cx="32" cy="40" r="3"/><path d="M32 43v6"/></svg></div><p className="ux-lock-eyebrow">{pinChangeMode?"UPDATE YOUR PASSCODE":isLocked?"WELCOME BACK":"YOUR PRIVACY, YOUR WAY"}</p><h1 className="ux-lock-title">{pinChangeMode?"Change passcode":isLocked?"Unlock your diary":localStorage.getItem(`diary-path-lock:${user.uid}`)?"App lock":"Create your private lock"}</h1><p className="ux-lock-description">{pinChangeMode?"Verify your current passcode, then choose a new one.":isLocked?"Enter your PIN to open your personal path.":"Your PIN is protected on this device and is never sent to Firebase."}</p><form className="ux-lock-form" onSubmit={e=>{e.preventDefault();if(pinChangeMode)void changePin();else if(isLocked||localStorage.getItem(`diary-path-lock:${user.uid}`))void unlockOrDisable();else void savePin();}}><label className="ux-lock-field"><span>{pinChangeMode?"Current passcode":isLocked?"Your PIN":"Choose a 4–8 digit PIN"}</span><input autoComplete="off" aria-label={pinChangeMode?"Current passcode":isLocked?"Your PIN":"Choose a 4–8 digit PIN"} aria-invalid={lockFeedback==="error"} type="password" inputMode="numeric" pattern="[0-9]*" maxLength={8} placeholder="••••" value={pin} onChange={e=>{setPin(e.target.value.replace(/\D/g,""));setLockFeedback("idle");setError("");}} /></label>{pinChangeMode&&<><label className="ux-lock-field"><span>New passcode (4–8 digits)</span><input autoComplete="new-password" aria-label="New passcode" type="password" inputMode="numeric" pattern="[0-9]*" maxLength={8} placeholder="••••" value={pinConfirm} onChange={e=>{setPinConfirm(e.target.value.replace(/\D/g,""));setLockFeedback("idle");setError("");}} /></label><label className="ux-lock-field"><span>Confirm new passcode</span><input autoComplete="new-password" aria-label="Confirm new passcode" type="password" inputMode="numeric" pattern="[0-9]*" maxLength={8} placeholder="••••" value={newPinConfirm} onChange={e=>{setNewPinConfirm(e.target.value.replace(/\D/g,""));setLockFeedback("idle");setError("");}} /></label></>}{!pinChangeMode&&!isLocked&&!localStorage.getItem(`diary-path-lock:${user.uid}`)&&<label className="ux-lock-field"><span>Confirm your PIN</span><input autoComplete="off" aria-label="Confirm your PIN" aria-invalid={lockFeedback==="error"} type="password" inputMode="numeric" pattern="[0-9]*" maxLength={8} placeholder="••••" value={pinConfirm} onChange={e=>{setPinConfirm(e.target.value.replace(/\D/g,""));setLockFeedback("idle");setError("");}} /></label>}<div className={`ux-lock-feedback ${lockFeedback}`} role={lockFeedback==="error"?"alert":"status"} aria-live="polite">{lockFeedback==="error"?<><span aria-hidden="true">!</span>{error}</>:lockFeedback==="success"?<><span aria-hidden="true">✓</span>{isLocked?"Unlocked — welcome back!":"Your diary lock is ready!"}</>:error?<><span aria-hidden="true">!</span>{error}</>:<span className="ux-lock-hint">{isLocked?"Your diary is waiting for you.":"Only you can unlock this diary on this device."}</span>}</div><button className="ux-lock-submit" disabled={lockBusy}>{lockBusy?"Checking…":pinChangeMode?"Update passcode":isLocked?"Unlock my diary":localStorage.getItem(`diary-path-lock:${user.uid}`)?"Unlock my diary":"Turn on app lock"}<span aria-hidden="true">{lockFeedback==="success"?"✓":"→"}</span></button></form>{!pinChangeMode&&!isLocked&&localStorage.getItem(`diary-path-lock:${user.uid}`)&&<button type="button" className="ux-lock-change" onClick={()=>{setPin("");setPinConfirm("");setNewPinConfirm("");setError("");setLockFeedback("idle");setPinChangeMode(true);}}>Change passcode</button>}{pinChangeMode&&<button type="button" className="ux-lock-cancel" onClick={()=>{setPinChangeMode(false);setPin("");setPinConfirm("");setNewPinConfirm("");setError("");setLockFeedback("idle");}}>Cancel passcode change</button>}{!pinChangeMode&&!isLocked&&localStorage.getItem(`diary-path-lock:${user.uid}`)&&<button className="ux-lock-disable" onClick={()=>void unlockOrDisable(true)}>Turn off app lock</button>}{!isLocked&&<button className="ux-lock-cancel" onClick={goBack}>Cancel</button>}</div>}
      {screen==="Export"&&<><h1 className="ux-title">Backup and export</h1><div className="ux-card sky"><strong>Keep a safe copy</strong><p>Your backup includes diary text, labels, and local media encoded in the downloaded file. Keep it somewhere private.</p></div><button className="ux-pill mint" onClick={()=>void exportDiary()}>Download diary backup</button><button className="ux-pill" onClick={goBack}>Back to My diary</button></>}
       {screen==="Bot"&&<div className="ux-telegram-page">
         <header className="ux-telegram-hero"><span className="ux-telegram-kicker">KEEP YOUR MOMENTS CLOSE</span><h1>Telegram</h1><p>Send a note, photo, or voice message to your private diary.</p><div className={`ux-telegram-status ${telegramLinked?"is-linked":""}`}><span aria-hidden="true">{telegramLinked?"✓":"·"}</span><div><strong>{telegramLinked?"Your diary is connected":"Not connected yet"}</strong><small>{telegramLinked?"Messages from your bot can arrive in your inbox.":"Connect once, then send moments whenever they happen."}</small></div></div></header>
         <section className="ux-telegram-steps" aria-label="How Telegram works"><div className="ux-telegram-section-heading"><span>THREE SMALL STEPS</span><h2>From chat to keepsake</h2></div><article><b>01</b><span><strong>Open your diary bot</strong><small>Use the bot username below to open the right chat.</small></span><i aria-hidden="true">↗</i></article><article><b>02</b><span><strong>Tap Start to connect</strong><small>Your one-time link safely pairs this diary.</small></span><i aria-hidden="true">→</i></article><article><b>03</b><span><strong>Send a moment</strong><small>Text and supported media appear in your inbox.</small></span><i aria-hidden="true">✦</i></article></section>
         <section className="ux-telegram-connect"><div className="ux-telegram-section-heading"><span>YOUR PRIVATE BOT</span><h2>{telegramLinked?"Manage connection":"Connect your diary"}</h2></div><label className="ux-telegram-field"><span>Bot username</span><div><b>@</b><input aria-label="Telegram bot username" placeholder="your_diary_bot" value={botUsername.replace(/^@/,"")} onChange={e=>setBotUsername(e.target.value.replace(/^@/,""))} autoCapitalize="none" autoCorrect="off" /></div></label><div className="ux-telegram-tools"><button type="button" onClick={()=>void loadBotUsername()}>Find configured bot</button><button type="button" onClick={()=>void activateWebhook()}>{telegramWebhookReady?"Webhook is active":"Activate webhook"}</button></div>{botLink?<a className="ux-telegram-primary" href={botLink} target="_blank" rel="noreferrer">Open Telegram <span aria-hidden="true">↗</span></a>:<button type="button" className="ux-telegram-primary" onClick={()=>void createTelegramLink()}>{telegramLinked?"Create another link":"Create one-time link"} <span aria-hidden="true">→</span></button>}{telegramLinked&&<button type="button" className="ux-telegram-unlink" onClick={()=>void unlinkTelegram()}>Unlink this diary</button>}<p className="ux-telegram-privacy"><span aria-hidden="true">◈</span> Your Telegram messages are private to your account.</p></section>
         <section className="ux-telegram-inbox"><div className="ux-telegram-section-heading"><span>YOUR INBOX</span><h2>Telegram moments <b>{inbox.length}</b></h2></div>{inbox.length?inbox.map(item=><article className="ux-telegram-inbox-item" key={item.id}><span className="ux-telegram-inbox-icon">{item.type==="photo"?"▧":item.type==="voice"?"♫":"✉"}</span><div><strong>{item.fileName||`${item.type} message`}</strong><small>{new Date(item.messageTime*1000).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</small></div><button type="button" onClick={()=>void downloadTelegramItem(item)}>Save to diary <span aria-hidden="true">→</span></button></article>):<div className="ux-telegram-empty"><span aria-hidden="true">✉</span><strong>Your inbox is ready</strong><p>When you send a message to your connected bot, it will show up here for you to save.</p></div>}</section>
         <button className="ux-settings-done" onClick={goBack}>Back to your diary</button>
       </div>}
      {screen==="Theme"&&<div className="ux-settings-page"><header className="ux-settings-hero themes"><span className="ux-settings-kicker">SET THE MOOD FOR YOUR PATH</span><h1>Choose a theme</h1><p>A softer palette for the moments you keep.</p></header><section className="ux-theme-options" aria-label="Choose a color theme">{[["Warm morning","A little sunshine and warmth","warm"],["Soft lavender","Quiet, gentle, and calm","lavender"],["Forest walk","Fresh greens and open air","forest"]].map(([choice,description,tone])=><button key={choice} className={`ux-theme-option ${tone} ${theme===choice?"selected":""}`} aria-pressed={theme===choice} onClick={()=>{setTheme(choice);localStorage.setItem("diary-path-theme",choice);}}><span className="ux-theme-swatch" aria-hidden="true"><i/><i/><i/><b/></span><span className="ux-theme-copy"><strong>{choice}</strong><small>{description}</small></span><span className="ux-theme-check" aria-hidden="true">{theme===choice?"?":""}</span></button>)}</section><p className="ux-theme-applied">Your selection is applied immediately and saved on this device.</p><button className="ux-settings-done" onClick={goBack}>Done</button></div>}
    </section></div>{!isLocked&&screen!=="Lock"&&["Path","Calendar","Memories","Memory","Me","Notify","Export","Theme","Bot"].includes(screen)&&<footer className="ux-bottom-nav">{["Path","Calendar","Memories","Me"].map(x=><button className={navSelection===x?"active":""} aria-current={navSelection===x?"page":undefined} key={x} onClick={()=>setScreen(x)}><ToolIcon name={x==="Path"?"path":x==="Calendar"?"calendar":x==="Memories"?"memories":"person"} /><span>{x}</span></button>)}</footer>}
    {memoryModalOpen&&entries[detailId]&&<div className="ux-memory-modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)setMemoryModalOpen(false);}}><section className="ux-memory-modal" role="dialog" aria-modal="true" aria-labelledby="ux-memory-modal-title"><header className="ux-memory-modal-head"><div><span className="ux-memory-modal-kicker">A MOMENT FROM YOUR PATH</span><h2 id="ux-memory-modal-title">{name||"Untitled memory"}</h2><p>{entries[detailId].slotStart||detailId}</p></div><button type="button" className="ux-memory-modal-close" aria-label="Close memory" onClick={()=>setMemoryModalOpen(false)}><ToolIcon name="close" /></button></header><div className="ux-memory-modal-content"><div className="ux-memory-modal-preview">{entries[detailId].media?.length?localPreview?.type.startsWith("image/")?<img src={localPreview.url} alt={name||localPreview.name}/>:localPreview?.type.startsWith("video/")?<video src={localPreview.url} controls/>:localPreview?.type.startsWith("audio/")?<audio src={localPreview.url} controls/>:localPreview?.url?<a href={localPreview.url} download={localPreview.name}>{localPreview.name}</a>:<span>Media is stored on another device.</span>:<span className="ux-memory-modal-note-mark">✦</span>}</div><div className="ux-memory-modal-fields"><label>Title<input aria-label="Rename this memory" value={name} onChange={event=>setName(event.target.value)} placeholder="Give this moment a title" /></label><label>Note<textarea aria-label="Edit memory note" value={text} onChange={event=>setText(event.target.value)} placeholder="What would you like to remember?" /></label><label>Link<input aria-label="Edit memory link" value={link} onChange={event=>setLink(event.target.value)} placeholder="Paste a link (optional)" /></label></div></div><footer className="ux-memory-modal-footer"><button type="button" className="ux-memory-modal-delete" onClick={()=>void deleteMemoryDetail()}>Delete memory</button><div><button type="button" className="ux-memory-modal-cancel" onClick={()=>setMemoryModalOpen(false)}>Close</button><button type="button" className="ux-memory-modal-save" onClick={()=>void saveMemoryDetail()}>Save changes</button></div></footer></section></div>}    {profileOpen&&<div className="ux-profile-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setProfileOpen(false);}}><section className="ux-profile-dialog" role="dialog" aria-modal="true" aria-labelledby="ux-profile-dialog-title"><button className="ux-profile-dialog-close" aria-label="Close profile editor" onClick={()=>setProfileOpen(false)}><ToolIcon name="close" /></button><div className="ux-profile-dialog-hero"><div className="ux-profile-dialog-icon"><ToolIcon name="person" /></div><span>YOUR PRIVATE PROFILE</span><h2 id="ux-profile-dialog-title">A little about you</h2><p>Personalize your diary, at your own pace.</p></div><form className="ux-profile-form" onSubmit={saveProfile}><label className="ux-profile-field">Name<input autoComplete="name" maxLength={60} placeholder="What should we call you?" value={profile.name} onChange={e=>{setProfile(v=>({...v,name:e.target.value}));setProfileSaved(false);}} /></label><div className="ux-profile-grid"><label className="ux-profile-field">Age <span className="ux-profile-optional">optional</span><input type="number" min="1" max="120" inputMode="numeric" placeholder="Age" value={profile.age} onChange={e=>{setProfile(v=>({...v,age:e.target.value}));setProfileSaved(false);}} /></label><label className="ux-profile-field">Gender <span className="ux-profile-optional">optional</span><select value={profile.gender} onChange={e=>{setProfile(v=>({...v,gender:e.target.value}));setProfileSaved(false);}}><option value="">Choose?</option><option value="male">Male</option><option value="female">Female</option></select></label></div><label className="ux-profile-field">Pronouns <span className="ux-profile-optional">optional</span><input maxLength={40} placeholder="e.g. she/her" value={profile.pronouns} onChange={e=>{setProfile(v=>({...v,pronouns:e.target.value}));setProfileSaved(false);}} /></label><label className="ux-profile-field">About you <span className="ux-profile-optional">optional</span><textarea maxLength={180} placeholder="A few words about yourself?" value={profile.about} onChange={e=>{setProfile(v=>({...v,about:e.target.value}));setProfileSaved(false);}} /></label><div className="ux-profile-form-footer"><span className={profileSaved?"saved":""} role="status" aria-live="polite">{profileSaved?"Profile saved ?":"Private to this browser"}</span><button type="submit">Save profile</button></div></form></section></div>}
    {timerOpen&&<div className="ux-timer-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setTimerOpen(false);}}><section className={`ux-timer-card ux-slot-timer-card ${arrivingSlot===tenMinuteKey(now)?"new-slot":""}`} role="dialog" aria-modal="true" aria-label="Ten-minute page timer"><button className="ux-timer-close" aria-label="Close timer" onClick={()=>setTimerOpen(false)}><ToolIcon name="close" /></button><div className="ux-timer-kicker"><ToolIcon name="timer" /><span>YOUR TEN-MINUTE PAGE</span></div><h2>{arrivingSlot===tenMinuteKey(now)?"A new page begins":"Next moment begins in"}</h2><div className="ux-timer-dial is-running"><svg viewBox="0 0 220 220" aria-hidden="true"><circle className="ux-timer-track" cx="110" cy="110" r="94" /><circle className="ux-timer-progress" cx="110" cy="110" r="94" style={{strokeDasharray:590.62,strokeDashoffset:590.62*(1-timerProgress)}} /></svg><div className="ux-timer-readout" aria-live="polite"><strong>{formatCountdown(timerRemaining)}</strong><span>REMAINING IN THIS PAGE</span></div></div><div className="ux-slot-timer-meta"><span>Current time<strong>{now.toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit",second:"2-digit"})}</strong></span><span>Next page<strong>{nextSlotDate.toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit"})}</strong></span></div><p className="ux-timer-note">At zero, this page is saved and the next ten-minute page starts automatically.</p></section></div>}
    {selected&&<div className="ux-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected("");}}><form className={`ux-modal ${selectedKind==="hour"?"ux-hour-modal":""} ${selectedKind==="line"?"ux-line-modal":""}`} onSubmit={e=>{e.preventDefault();void save();}}><button type="button" className="ux-close" aria-label="Close" onClick={()=>setSelected("")}><ToolIcon name="close" /></button><h2>{selectedKind==="line"?"Edit this line":selectedKind==="hour"?selected:`Moment - ${selected.slice(-5)}`}</h2>{selectedKind!=="line"&&<input aria-label={selectedKind==="hour"?"Name this hour":"Name this moment"} placeholder={selectedKind==="hour"?"Name this hour...":"Name this moment..."} value={name} onChange={e=>setName(e.target.value)} />}<textarea aria-label={selectedKind==="line"?"Edit this notebook line":selectedKind==="hour"?"Memory":"What is happening"} placeholder={selectedKind==="line"?"Write this line...":selectedKind==="hour"?"What do you remember?":"What is happening now?"} value={text} onChange={e=>setText(e.target.value)} />{selectedKind==="slot"&&<><button className="ux-more" type="button" onClick={()=>setMoreActions(!moreActions)}>&#43; More</button><input aria-label="Paste a link" placeholder="Paste a link (optional)" value={link} onChange={e=>setLink(e.target.value)} /><div className="ux-actions"><button className="ux-action-text" type="button" onClick={e=>{e.currentTarget.classList.toggle("active");document.querySelector<HTMLTextAreaElement>(".ux-modal textarea")?.focus();}}><ToolIcon name="write" /><span>Text</span></button><button type="button" onClick={()=>{setSelected("");setScreen("Camera");}}><ToolIcon name="camera" /><span>Camera</span></button><button type="button" onClick={()=>{setSelected("");setScreen("Camera");}}><ToolIcon name="upload" /><span>Upload</span></button><button type="button" onClick={()=>{setSelected("");setScreen("Camera");}}><ToolIcon name="video" /><span>Video</span></button><button type="button" onClick={()=>{setSelected("");setScreen("Scan");}}><ToolIcon name="scan" /><span>Scan</span></button><button type="button" onClick={()=>{setSelected("");setScreen("Link");}}><ToolIcon name="link" /><span>Link</span></button></div>{moreActions&&<div className="ux-extra-actions"><button type="button" onClick={()=>{setSelected("");setScreen("Voice");}}>Voice note</button><button type="button" onClick={()=>{setSelected("");setScreen("Bot");}}>Connect Telegram</button><button type="button" onClick={()=>{setSelected("");setScreen("Notify");}}>Reminders</button></div>}</>}<button className="ux-pill mint" type="submit">{selectedKind==="line"?"Save line":selectedKind==="hour"?"Done":"Save memory"}</button></form></div>}
  </main>;
}
