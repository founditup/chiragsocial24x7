import * as AuthSession from "expo-auth-session";
import { getApps, initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from "firebase/auth";
import { Platform } from "react-native";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

const googleClientIds = {
  web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
};

const googleDiscovery: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
  tokenEndpoint: "https://oauth2.googleapis.com/token",
  revocationEndpoint: "https://oauth2.googleapis.com/revoke",
};

function requiredFirebaseConfig() {
  const missing = Object.entries(firebaseConfig)
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0) {
    throw new Error(`Google sign in is missing Firebase configuration: ${missing.join(", ")}.`);
  }
  return firebaseConfig as Record<keyof typeof firebaseConfig, string>;
}

function platformClientId() {
  const clientId = googleClientIds[Platform.OS as keyof typeof googleClientIds] || googleClientIds.web;
  if (!clientId) throw new Error(`Google sign in is missing the ${Platform.OS} OAuth client ID.`);
  return clientId;
}

function firebaseAuth() {
  const app = getApps()[0] || initializeApp(requiredFirebaseConfig());
  return getAuth(app);
}

export function isFirebaseGoogleConfigured() {
  return (
    process.env.EXPO_PUBLIC_GOOGLE_AUTH_ENABLED === "true" &&
    Object.values(firebaseConfig).every(Boolean) &&
    Boolean(googleClientIds[Platform.OS as keyof typeof googleClientIds] || googleClientIds.web)
  );
}

async function nativeGoogleIdToken() {
  const request = new AuthSession.AuthRequest({
    clientId: platformClientId(),
    redirectUri: AuthSession.makeRedirectUri({ scheme: "breaksy", path: "firebase-auth" }),
    responseType: AuthSession.ResponseType.IdToken,
    scopes: ["openid", "profile", "email"],
    prompt: AuthSession.Prompt.SelectAccount,
    usePKCE: false,
  });
  const result = await request.promptAsync(googleDiscovery);
  if (result.type !== "success") {
    if (result.type === "cancel" || result.type === "dismiss") throw new Error("Google sign in was cancelled.");
    throw new Error("Google sign in could not be completed.");
  }
  const idToken = result.params.id_token;
  if (!idToken) throw new Error("Google did not return an ID token.");
  return idToken;
}

export async function signInWithFirebaseGoogle() {
  if (!isFirebaseGoogleConfigured()) throw new Error("Google sign in is not enabled for this build.");
  const auth = firebaseAuth();
  let idToken: string | null | undefined;

  try {
    if (Platform.OS === "web") {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const result = await signInWithPopup(auth, provider);
      idToken = GoogleAuthProvider.credentialFromResult(result)?.idToken;
    } else {
      idToken = await nativeGoogleIdToken();
      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
    }
  } catch (error: any) {
    const code = String(error?.code || "");
    if (code === "auth/popup-blocked") throw new Error("Your browser blocked the Google sign-in window. Allow pop-ups and try again.");
    if (code === "auth/unauthorized-domain") throw new Error("This domain is not authorized in Firebase Authentication.");
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") throw new Error("Google sign in was cancelled.");
    throw error;
  } finally {
    await signOut(auth).catch(() => undefined);
  }

  if (!idToken) throw new Error("Firebase did not return a Google ID token.");
  return idToken;
}
