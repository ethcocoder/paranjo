import { initializeApp, getApps } from "firebase/app";
import { initializeAuth, getReactNativePersistence, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { emulatorHost, firebaseConfig, useEmulators } from "./firebaseConfig";

export const firebaseApp = getApps()[0] ?? initializeApp(firebaseConfig);
export const auth = initializeAuth(firebaseApp, { persistence: getReactNativePersistence(AsyncStorage) });
export const db = getFirestore(firebaseApp);
export const functions = getFunctions(firebaseApp);
if (useEmulators) {
  const host = Platform.OS === "ios" && emulatorHost === "10.0.2.2" ? "localhost" : emulatorHost;
  try {
    connectAuthEmulator(auth, `http://${host}:9099`);
    connectFirestoreEmulator(db, host, 8080);
    connectFunctionsEmulator(functions, host, 5001);
  } catch { /* already connected */ }
}
