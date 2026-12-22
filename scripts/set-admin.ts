import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
const email = process.argv[2];
if (!email) throw new Error("Usage: set-admin <account-email> (configure Application Default Credentials first)");
initializeApp({ credential: applicationDefault() });
const user = await getAuth().getUserByEmail(email);
await getAuth().setCustomUserClaims(user.uid, { ...user.customClaims, admin: true });
console.log(`Granted admin claim to ${email}. Sign out and back in to refresh the claim.`);
