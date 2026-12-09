import { onIdTokenChanged, type Auth } from "firebase/auth";
declare global {
  interface Window {
    ESPowerAndroid?: { postMessage(message: string): void };
  }
}
export function syncAndroidSession(auth: Auth) {
  const sync = () => {
    const user = auth.currentUser;
    window.ESPowerAndroid?.postMessage(
      JSON.stringify(
        user
          ? { type: "session", uid: user.uid, refreshToken: user.refreshToken }
          : { type: "logout" },
      ),
    );
  };
  const unsubscribe = onIdTokenChanged(auth, sync);
  window.addEventListener("espower-native-ready", sync);
  return () => {
    unsubscribe();
    window.removeEventListener("espower-native-ready", sync);
  };
}
export function testAndroidNotification() {
  window.ESPowerAndroid?.postMessage(
    JSON.stringify({ type: "testNotification" }),
  );
}
