# Diary Path: admin dashboard

Separate web app in `admin/` (Vite, React, TypeScript), deployed on Firebase Hosting.

## Access
- Firebase Auth. Only accounts with the custom claim `admin: true`.
- A local script `scripts/set-admin.ts` grants the claim. No public admin sign-up.
- Every admin action goes through a Cloud Function that checks the claim and writes to `auditLog`.

## Privacy (strict)
Admins never see diary text, names, links or media. Show only account data and counts.

## Pages
1. Login.
2. Overview: total users, new this week, active today, entries per day (counts), Telegram-linked users.
3. Users: search by email; joined, last active, status; disable, enable, delete account
   (with confirmation; delete removes the user's whole tree and Telegram link).
4. Telegram bot: webhook status, messages today, failures, unlink a user.
5. Announcements: write and send a short bot message to users who opted in, with a preview and confirm step.
6. Errors and audit log: function errors without diary content; who did what and when.

## Design
Same colors and font as the app, calmer: sidebar, cards, simple tables, loading, empty and error states.

## Done means
A non-admin is refused by both the pages and the functions, and tests prove it.
