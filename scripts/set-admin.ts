import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
const email = process.argv[2];
if (!email) throw new Error("Usage: set-admin <account-email> (configure Application Default Credentials first)");

async function main() {
  initializeApp({ credential: applicationDefault() });
  const auth = getAuth();
  const user = await auth.getUserByEmail(email);
  await auth.setCustomUserClaims(user.uid, { ...user.customClaims, admin: true });
  const verified = await auth.getUser(user.uid);
  if (verified.customClaims?.admin !== true) throw new Error("The admin claim could not be verified.");
  console.log(`Granted and verified the admin claim for ${email}. Sign out and back in to refresh the claim.`);
}

void main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
