import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBqfSNBU8PLASKnU1RG9umobVTSGGKPsfo",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "paratel-48eed.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "paratel-48eed",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:1060461453299:web:79411e74d79dcc48debc86",
};
export const app = getApps()[0] ?? initializeApp(config);
export const auth = getAuth(app);
