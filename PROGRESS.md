# Diary Path build checklist

Work order from `documentation.md`:

- [x] Extract design references to `design/` (ignore packaged documentation).
- [x] Theme and bare React Native entry/navigation scaffold.
- [x] Time/slot logic and unit tests authored.
- [x] Path view and in-place text/link popup scaffold.
- [x] Firebase Auth/Firestore scaffold and owner-only rules authored; rules tests are authored, emulator run pending.
- [ ] On-device media storage (never Firebase Storage).
- [ ] Remaining screens and accessible/reduced-motion behavior.
- [x] Telegram Cloud Functions: link-code/text commands/media metadata and authenticated download endpoint authored.
- [ ] Separate admin dashboard, privileged functions, and authorization tests (partial).
- [x] `.env.example`, README/setup instructions, and emulator configuration.
- [x] App/Functions/admin type checks passed; Functions build, admin web build, and time unit tests passed.
- [ ] Firestore emulator rules tests, native build/device run, and Telegram function end-to-end tests.

## Status

- [x] Read both root source-of-truth documents; extracted the static designs to `design/` and removed the packaged older documentation.
- [x] Replaced Expo with React Native Community CLI: generated and copied Android/iOS project files; switched entry point, app config, package scripts, and Firebase Auth persistence.
- [x] Local-time ten-minute slot helpers and unit tests passed.
- [x] Path and editable text/link popup scaffold.
- [x] Firebase email/password scaffold, Firestore client, and owner-only rules authored (emulator/rules verification pending).
- [ ] Local media on native, export, and cross-device warnings. Bare RN web is out of scope after user changed stack.
- [ ] All remaining screens and exact design matching.
- [ ] Phone-side Telegram inbox download/ack and end-to-end verification.
- [ ] Telegram health, announcements, and function-error reporting in admin.
- [x] Emulator config, environment template, setup README updated for bare React Native.
- [x] Root app dependencies installed under Node 22.
- [x] Public GitHub repo created and pushed at `https://github.com/ethcocoder/paranjo`.
- [ ] Firestore rules test command attempted; blocked because Java is not installed. Native Android build also lacks Java/Android SDK; iOS requires macOS/Xcode.

## Known uncompleted work

The original Expo web requirement was superseded by the user's request for bare React Native; web is not in the target. Local media and phone-side Telegram download/acknowledgement, exact design parity, complete admin workflows, and reduced-motion/offline behavior remain incomplete. App/Functions/admin type checks passed; Functions and admin web builds passed; time unit tests passed. Firestore emulator tests were attempted but could not start because Java is absent. No real credentials or deployments were used.
