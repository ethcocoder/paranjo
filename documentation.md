# Diary Path: build instructions for the coding agent

## 1. Product
A diary shown as a game-like path (in the spirit of Candy Crush or Duolingo) that follows real time.
Year > month > week > day > hour > six 10-minute slots. Day 1 is the first day of use.

## 2. Rules (never break these)
1. The path moves forward by climbing UPWARD (:00 at the bottom, :50 at the top).
2. Future slots are locked. The current slot is highlighted.
3. Empty past slots are skipped, never auto-filled, and can be filled any time later.
4. Filling happens in a popup over the path, not on a new page.
5. A slot, hour, day, week, month and year can each be named.
6. Content: text, photo (take or upload), video (record or upload), document scan, link, voice note.
7. Very simple and friendly. Private by default.

## 3. Design
The zip holds static HTML copies of the screens. They are the visual reference, not production code.
Popups, menus and typing do not work in them. `*-popup.html` shows the popup or menu open.

Colors: cream #fff6ea, plum text #43264a, peach #ffc6a8, coral (now) #ff8f73,
mint (done, primary) #8fdcb4, butter #ffd66b, lilac #d9c8ff, sky #bde3ff, locked #efe3da.
Font: Nunito. Notebook screen: Caveat, cream paper, blue lines, red margin, binding.
Shapes: soft pebble circles, rounded cards, curved headers, gentle hills, smiling sun.
Notebook menu: a Menu button that pops up a list, like a Telegram bot menu.

Screens: Main, Hours, Diary, Calendar, Memories, Memory, Me, Camera, Scan, Link, Voice,
Welcome, Tour, Notify, Bot, Empty, Offline, Celebrate.

`working-app/diary-path.html` is a small working web version. Use it as the behavior reference for
locking, skipping, naming days and hours, and saving.

## 4. Stack
Expo (React Native), TypeScript, Expo Router. Web and Android/iOS from one codebase.
Firebase: Authentication (email and password), Firestore, Cloud Functions, Hosting, Cloud Messaging optional.
Create with `npx create-expo-app@latest diary-path`; add packages with `npx expo install`.
Check current Expo, Firebase and Telegram docs before using an API.

## 5. Data and storage
Firestore (text and metadata only):

    users/{uid}                  email, createdAt, lastActive, startDate, timezone, disabled, telegramLinked
    users/{uid}/entries/{id}     slotStart, name, text, links[], media[], source (app|telegram), updatedAt
    users/{uid}/labels/{id}      periodType, periodKey, name
    users/{uid}/inbox/{id}       Telegram items waiting to be downloaded to the phone
    telegramChats/{chatId}       uid (server only)
    linkCodes/{code}             uid, expiresAt (server only, single use)

Images, videos, scans and voice notes stay ON THE DEVICE (expo-file-system; IndexedDB on web).
Never upload them to Firebase Storage. A media record holds {id, type, fileName, deviceId}; the app
resolves the path at run time. On another device show "This file is on your other phone".
Tell the user that uninstalling the app loses media, and offer export.
Enable offline use and time out slots by the user's local time.

Security rules: a user reads and writes only their own tree. Nobody else, admins included,
reads entries from a client. Write rules tests.

## 6. Telegram bot
- Cloud Function webhook. Verify Telegram's secret token header. Token lives in Functions secrets.
- Linking: the signed-in app creates a short-lived code and opens t.me/<bot>?start=<code>.
- Text goes into the 10-minute slot of the message time, in the user's timezone.
- Media: the server stores only the Telegram file_id in inbox. When the app opens, an authenticated
  function streams the file to the phone, the app saves it locally, then deletes the inbox item.
- Files above the Bot API download limit (20 MB): reply asking to upload in the app.
- Commands: /start, /today, /help, /stop (unlink). Ignore repeated update IDs.

## 7. How to work
- Build in order: theme and navigation, time logic with tests, path and popup, auth and Firestore,
  local media, other screens, Telegram bot, admin dashboard (see admin-dashboard.md).
- Run type check and tests before saying a step is done. State what was not tested.
- Never claim a feature works if it is only a placeholder.
- Ask before adding paid services or deleting data.
- Never put secrets in the app code or repository.

## 8. Done means
It works on web and one phone, data survives a restart, buttons have accessible labels,
text is readable, and animations respect reduced motion.
