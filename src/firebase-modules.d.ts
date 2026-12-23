declare module "firebase/auth" {
  import type { FirebaseApp } from "firebase/app";
  export interface User {
    uid: string;
    email: string | null;
    displayName: string | null;
    getIdToken(forceRefresh?: boolean): Promise<string>;
    getIdTokenResult(forceRefresh?: boolean): Promise<{ claims: Record<string, unknown> }>;
  }
  export interface Auth { currentUser: User | null; }
  export interface UserCredential { user: User; }
  export function initializeAuth(app: FirebaseApp, options: { persistence: unknown }): Auth;
  export function getAuth(app?: FirebaseApp): Auth;
  export function getReactNativePersistence(storage: unknown): unknown;
  export function connectAuthEmulator(auth: Auth, url: string, options?: { disableWarnings?: boolean }): void;
  export function onAuthStateChanged(auth: Auth, callback: (user: User | null) => void): () => void;
  export function createUserWithEmailAndPassword(auth: Auth, email: string, password: string): Promise<UserCredential>;
  export function signInWithEmailAndPassword(auth: Auth, email: string, password: string): Promise<UserCredential>;
  export function signOut(auth: Auth): Promise<void>;
}

declare module "@react-native-async-storage/async-storage" {
  const AsyncStorage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  };
  export default AsyncStorage;
}
