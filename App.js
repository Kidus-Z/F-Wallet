import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View, Pressable, ScrollView, Image } from "react-native";
import { useState, useEffect } from "react";
import { loginWithFayda } from "./faydaSdk";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as LocalAuthentication from "expo-local-authentication"; // BIOMETRIC

// decode a JWT's payload (middle part) without verifying — just to read the claims for display
function decodeClaims(jwtString) {
  try {
    const payload = jwtString.split(".")[1];
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    const data = JSON.parse(json);
    return data.credentialSubject || null;
  } catch (e) {
    return null;
  }
}

export default function App() {
  const [credential, setCredential] = useState(null);
  const [subject, setSubject] = useState(null);
  const [verifyResult, setVerifyResult] = useState(null);
  const [unlocked, setUnlocked] = useState(false); // BIOMETRIC: locked until FaceID passes

  // BIOMETRIC: prompt FaceID/fingerprint on app open
  async function authenticate() {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();

    // if the phone has no biometrics set up, don't lock the user out
    if (!hasHardware || !isEnrolled) {
      setUnlocked(true);
      return;
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: "Unlock Fayda Wallet",
    });

    if (result.success) {
      setUnlocked(true);
    }
  }

  useEffect(() => {
    authenticate();
  }, []);

  // PHASE 3: on startup, load saved credential and decode it for display
  useEffect(() => {
    async function loadStored() {
      const saved = await AsyncStorage.getItem("fayda_vc");
      if (saved) {
        setCredential(saved);
        setSubject(decodeClaims(saved));
      }
    }
    loadStored();
  }, []);

  async function handleLogin() {
    try {
      const user = await loginWithFayda({
        clientId: "client-ID",
        backendUrl: "LOCAL IP ADDRESS",
        redirectUri: "faydademo://callback",
      });
      if (user) {
        const res = await fetch("http://172.20.77.190:8002/issue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(user),
        });
        const data = await res.json();
        setCredential(data.credential);
        setSubject(decodeClaims(data.credential));
        await AsyncStorage.setItem("fayda_vc", data.credential);
      }
    } catch (error) {
      console.log("Login failed:", error.message);
    }
  }

  async function handleVerify() {
    try {
      const res = await fetch("http://172.20.77.190:8002/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: credential }),
      });
      const data = await res.json();
      setVerifyResult(data);
    } catch (error) {
      console.log("Verify failed:", error.message);
    }
  }

  async function handleReset() {
    await AsyncStorage.removeItem("fayda_vc");
    setCredential(null);
    setSubject(null);
    setVerifyResult(null);
  }

  const hiddenKeys = ["picture", "photo", "sub"];
  const photo = subject ? subject.picture || subject.photo : null;

  // BIOMETRIC: lock screen — wallet hidden until unlocked
  if (!unlocked) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Fayda Wallet</Text>
        <Text style={styles.lockText}>Locked</Text>
        <Pressable style={styles.button} onPress={authenticate}>
          <Text style={styles.buttonText}>Unlock</Text>
        </Pressable>
        <StatusBar style="auto" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Fayda Wallet</Text>

      {credential && subject ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardHeaderText}>Verifiable Credential</Text>
            </View>

            {photo && <Image source={{ uri: photo }} style={styles.photo} />}

            {Object.entries(subject).map(([key, value]) =>
              hiddenKeys.includes(key) ? null : (
                <View style={styles.row} key={key}>
                  <Text style={styles.label}>{key}</Text>
                  <Text style={styles.value}>
                    {typeof value === "object" && value !== null
                      ? Object.values(value).filter(Boolean).join(", ")
                      : String(value)}
                  </Text>
                </View>
              )
            )}

            <View style={styles.issuedPill}>
              <Text style={styles.issuedText}>Issued by Fayda</Text>
            </View>
          </View>

          <Pressable style={styles.verifyButton} onPress={handleVerify}>
            <Text style={styles.verifyText}>Verify credential</Text>
          </Pressable>

          {verifyResult && (
            <View style={[styles.resultBox, !verifyResult.valid && styles.resultBoxBad]}>
              <Text style={[styles.resultText, !verifyResult.valid && styles.resultTextBad]}>
                {verifyResult.valid ? "✓ Valid credential" : "✗ Invalid credential"}
              </Text>
            </View>
          )}

          <Pressable style={styles.resetButton} onPress={handleReset}>
            <Text style={styles.resetText}>Reset wallet</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <Pressable style={styles.button} onPress={handleLogin}>
          <Text style={styles.buttonText}>Log in with Fayda</Text>
        </Pressable>
      )}

      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#eef2f6", alignItems: "center", justifyContent: "center", paddingTop: 60, paddingHorizontal: 20, paddingBottom: 20 },
  title: { fontSize: 26, fontWeight: "800", marginBottom: 20, color: "#1a1a2e" },

  lockText: { fontSize: 18, color: "#6b7280", marginBottom: 24 }, // BIOMETRIC

  scroll: { width: "100%" },
  scrollContent: { paddingBottom: 30 },

  card: { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", shadowColor: "#000", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.12, shadowRadius: 16, elevation: 5 },
  cardHeader: { backgroundColor: "#1b5e20", paddingVertical: 14, alignItems: "center" },
  cardHeaderText: { color: "#fff", fontWeight: "700", fontSize: 15, letterSpacing: 0.5 },

  photo: { width: 110, height: 110, borderRadius: 55, alignSelf: "center", marginTop: 18, borderWidth: 3, borderColor: "#2e7d32" },

  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 12, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: "#f0f0f0" },
  label: { color: "#9ca3af", fontSize: 14, textTransform: "capitalize" },
  value: { color: "#1a1a2e", fontSize: 14, fontWeight: "600", flexShrink: 1, textAlign: "right", marginLeft: 12 },

  issuedPill: { alignSelf: "center", backgroundColor: "#e8f5e9", paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, marginVertical: 16 },
  issuedText: { color: "#2e7d32", fontWeight: "600", fontSize: 13 },

  button: { backgroundColor: "#2e7d32", paddingVertical: 16, paddingHorizontal: 36, borderRadius: 14 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "700" },

  verifyButton: { marginTop: 18, paddingVertical: 14, borderRadius: 12, backgroundColor: "#2e7d32", alignItems: "center" },
  verifyText: { color: "#fff", fontWeight: "700", fontSize: 15 },

  resultBox: { marginTop: 14, padding: 14, borderRadius: 12, backgroundColor: "#e8f5e9", alignItems: "center" },
  resultBoxBad: { backgroundColor: "#fdecea" },
  resultText: { fontWeight: "700", fontSize: 16, color: "#1b5e20" },
  resultTextBad: { color: "#c62828" },

  resetButton: { marginTop: 16, paddingVertical: 13, borderRadius: 12, borderWidth: 1, borderColor: "#d1d5db", alignItems: "center" },
  resetText: { color: "#6b7180", fontWeight: "600" },
});