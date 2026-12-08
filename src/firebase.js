import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, isSignInWithEmailLink, sendEmailVerification, sendPasswordResetEmail, sendSignInLinkToEmail, signInWithEmailAndPassword, signInWithEmailLink, signOut, updatePassword } from "firebase/auth";

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "haipac-7e19d.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID || "haipac-7e19d",
  appId: env.VITE_FIREBASE_APP_ID,
};

export const auth = getAuth(initializeApp(config, "haipac-dashboard"));
if (import.meta.env.DEV && env.VITE_USE_FIREBASE_EMULATORS === "true") {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
}
export const isInvitationLink = () => isSignInWithEmailLink(auth, location.href);

const appBasePath = new URL(import.meta.env.BASE_URL, location.href).pathname;
export async function signInWithPassword(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  if (!credential.user.emailVerified) {
    await sendEmailVerification(credential.user);
    await signOut(auth);
    throw new Error("EMAIL_NOT_VERIFIED");
  }
  return credential.user;
}
export async function requestPasswordReset(email) {
  await sendPasswordResetEmail(auth, email, { url: new URL(appBasePath, location.origin).href, handleCodeInApp: false });
}
export async function sendInvitationLink(email) {
  await sendSignInLinkToEmail(auth, email, { url: `${new URL(appBasePath, location.origin).href}?invitation=1`, handleCodeInApp: true });
}
export async function acceptInvitationLink(email) {
  const credential = await signInWithEmailLink(auth, email, location.href);
  history.replaceState({}, "", appBasePath);
  return credential.user;
}
export async function setAccountPassword(password) {
  if (!auth.currentUser) throw new Error("AUTH_REQUIRED");
  await updatePassword(auth.currentUser, password);
}
export { signOut };
