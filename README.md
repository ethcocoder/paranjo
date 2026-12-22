# Diary Path

Diary Path is a React Native Community CLI (bare React Native) app for Android/iOS: each hour has six ten-minute moments, drawn from :00 at the bottom to :50 at the top. The app skeleton includes email/password sign-in, Firestore entry text, day/hour labels, future-slot locking, a small separate admin app, Functions scaffolding, and Firebase Emulator configuration.

## Current limitations

This is not yet the complete specification. Local media recording/upload/export and native file storage are not implemented. Telegram text, link-code, and server-side media-download pieces exist, but phone-side media saving/acknowledgement, end-to-end bot setup, and production verification are missing. Admin login/overview, user listing/actions, and audit listing are scaffolded; Telegram health, announcements, and function-error collection are not. Several referenced screens are visual references only. Do not treat missing items as working.

## Local setup

1. Install Node.js 22 or 24 and npm, Java 21 and Android Studio for Android, and Xcode on macOS for iOS. Java is also required by the Firestore Emulator.
2. Use Node.js 22 or 24 (Node 26 is unsupported by this project), then run `npm install` in the root, `functions/`, and `admin/`.
3. Edit `src/firebaseConfig.ts`; emulator use is enabled by default, and no real Firebase key is needed for emulator testing.
4. Start emulators in one terminal with `npm run emulators`. Accept the Firebase CLI emulator download prompt if shown. The project ID is `demo-diary-path-local` (a demo ID to prevent accidental access to production).
5. Run `npm start` to launch Metro. In another terminal run `npm run android` or, on macOS, `npm run ios`. For a physical phone, set the emulator host in the app's Firebase config to your computer's LAN IP and ensure the phone can reach emulator ports 9099 and 8080. Do not use `127.0.0.1` from a phone.
6. Web is not supported by this bare React Native setup.

`npm test` runs the time logic unit tests. Firestore rules tests require the emulator; run `npm run test:rules` to launch it and execute the rules suite.

Native builds require Android Studio/SDK or macOS/Xcode and a configured device/emulator. No native build has been verified here.

## Firebase project setup (for real use)

1. Create a Firebase project and register a web app. Enable Email/Password in Authentication and create the Firestore database.
2. Add the Firebase project's public configuration values to `src/firebaseConfig.ts` (set emulator use off). These identifiers are public, but never place service-account keys or bot tokens in the app.
3. Review and deploy Firestore rules with `firebase deploy --only firestore:rules`. These rules make all server-owned bot/admin collections inaccessible to clients.
4. Deploy the functions/hosting only after reviewing and finishing the incomplete functions: `firebase deploy --only functions,hosting`. This project must be on a plan supporting deployed Cloud Functions; do not enable billing unless you knowingly choose to.
5. Do not deploy the current incomplete Telegram/admin implementation as a finished service.

## Telegram BotFather and secrets

1. In Telegram, open `@BotFather`, send `/newbot`, follow its prompts, and keep the bot token private.
2. Configure the token only with `firebase functions:secrets:set TELEGRAM_BOT_TOKEN`. Create a random webhook secret yourself and set `TELEGRAM_WEBHOOK_SECRET` the same way. Neither value belongs in `.env`, source control, or the app.
3. Deploy functions only after setting the webhook with Telegram's `setWebhook` API using the deployed `telegramWebhook` URL and `secret_token`. The phone download UI is missing, and the bot has not been tested end to end; do not tell users the bot integration is production-ready.

## Make yourself admin

1. Create your account through the app.
2. Authenticate Firebase CLI with an account authorized to manage the project and set `GOOGLE_APPLICATION_CREDENTIALS` to an appropriately permissioned service-account credential kept outside this repository (or use Application Default Credentials).
3. From the project root run `npx tsx scripts/set-admin.ts you@example.com`.
4. Sign out and back in. The dashboard also calls a server function that checks the custom `admin: true` claim. Do not grant the claim to anyone else casually.

## Phone instructions

Connect an Android device with USB debugging enabled (or launch an Android emulator), run `npm start`, then in another terminal run `npm run android`. For iPhone, use Xcode on a Mac and run `npm run ios`. Local Firebase emulator access requires the LAN host setting above and reachable firewall ports. Device behavior has not been verified in this environment.

## Privacy and data

Diary text and labels are stored in Firestore under the signed-in user's tree. Media is intended to stay on the device; no Firebase Storage is configured. The current app does not yet implement local media, so photo/video/scan/voice features must not be assumed available. Before shipping local media, implement export and clearly warn that uninstalling can lose it.
