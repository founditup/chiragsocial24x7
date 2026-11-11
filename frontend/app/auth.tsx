import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, ImageBackground, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/context/AuthContext";
import { useTheme } from "@/src/context/ThemeContext";
import { isFirebaseGoogleConfigured } from "@/src/lib/firebase-google";
import { fonts, radius, spacing } from "@/src/theme";

type Mode = "welcome" | "login" | "register";

export default function AuthScreen() {
  const { colors, isDark } = useTheme();
  const { login, register, resendConfirmation, signInWithGoogle } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<any>(null);

  const [mode, setMode] = useState<Mode>("welcome");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [formMessage, setFormMessage] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const googleAuthEnabled = isFirebaseGoogleConfigured();

  useEffect(() => {
    const reset = setTimeout(() => scrollRef.current?.scrollTo?.({ y: 0, animated: false }), 120);
    return () => clearTimeout(reset);
  }, [mode]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const go = () => router.replace("/open");

  const handleLogin = async () => {
    setFormMessage(null);
    if (!email.trim() || !password) return setFormMessage({ kind: "error", text: "Enter your email and password." });
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setFormMessage({ kind: "error", text: "Enter a valid email address." });
    setBusy(true);
    try {
      await login(email.trim(), password);
      go();
    } catch (e: any) {
      const message = e?.message || "Unable to log in. Please try again.";
      if (/email.*not.*confirm/i.test(message)) {
        setConfirmationEmail(email.trim());
        setFormMessage({ kind: "error", text: "Your email still needs confirmation. Resend the link below, then check your inbox and spam folder." });
      } else {
        setFormMessage({ kind: "error", text: message });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async () => {
    setFormMessage(null);
    if (!email.trim() || !password || !username.trim() || !displayName.trim()) return setFormMessage({ kind: "error", text: "Please fill in all fields." });
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setFormMessage({ kind: "error", text: "Enter a valid email address." });
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username.trim())) return setFormMessage({ kind: "error", text: "Username must be 3-20 characters using letters, numbers, or underscores." });
    if (password.length < 8) return setFormMessage({ kind: "error", text: "Password must be at least 8 characters." });
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      return setFormMessage({ kind: "error", text: "Use uppercase, lowercase, a number, and a symbol." });
    }
    setBusy(true);
    try {
      const result = await register(email.trim(), password, username.trim(), displayName.trim());
      if (result.emailConfirmationRequired) {
        setPassword("");
        setConfirmationEmail(email.trim());
        setResendCooldown(60);
        setMode("login");
        setFormMessage({ kind: "success", text: `Account created. We sent a confirmation link to ${email.trim()}. Check your inbox and spam folder.` });
        return;
      }
      go();
    } catch (e: any) {
      setFormMessage({ kind: "error", text: e?.message || "Unable to create your account. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!confirmationEmail || resendCooldown > 0 || busy) return;
    setBusy(true);
    setFormMessage(null);
    try {
      await resendConfirmation(confirmationEmail);
      setResendCooldown(60);
      setFormMessage({ kind: "success", text: `A new confirmation link was sent to ${confirmationEmail}. Check your inbox and spam folder.` });
    } catch (e: any) {
      const message = e?.message || "We could not resend the confirmation email. Please try again.";
      setFormMessage({ kind: "error", text: /rate limit/i.test(message) ? "Please wait a minute before requesting another email." : message });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFormMessage(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      go();
    } catch (e: any) {
      setFormMessage({ kind: "error", text: e?.message || "Google sign in could not be started." });
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = [styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.onSurface, borderColor: colors.border }];
  const isForm = mode !== "welcome";

  return (
    <ImageBackground
      source={require("../assets/images/illustrations/recovery-buddies.jpg")}
      resizeMode="cover"
      imageStyle={styles.backgroundImage}
      style={styles.root}
    >
      <LinearGradient
        colors={isDark
          ? (isForm ? ["rgba(3,14,24,0.30)", "rgba(3,14,24,0.88)"] : ["rgba(3,14,24,0.12)", "rgba(3,14,24,0.76)"])
          : (isForm ? ["rgba(255,255,255,0.52)", "rgba(255,255,255,0.96)"] : ["rgba(255,255,255,0.26)", "rgba(255,255,255,0.92)"])}
        locations={[0.25, 1]}
        style={StyleSheet.absoluteFill}
      />
      <KeyboardAwareScrollView
        ref={scrollRef}
        key={mode}
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl, paddingHorizontal: spacing.xl }}
        bottomOffset={24}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.brandRow, isForm && styles.brandRowCompact]}>
          <Image source={require("../assets/images/icon.png")} style={styles.brandMark} resizeMode="cover" accessibilityLabel="Breaksy broken-chain B logo" />
          <View style={styles.brandCopy}>
            <Text style={[styles.eyebrow, { color: isDark ? "#76E4D0" : colors.brand }]}>{isForm ? (mode === "login" ? "Welcome back" : "Your fresh start") : "Recovery, one day at a time"}</Text>
            <Text style={[styles.title, { color: colors.onSurface }]}>Breaksy</Text>
            {!isForm && <Text style={[styles.tagline, { color: colors.onSurfaceSecondary }]}>A private space to build a life beyond addiction.</Text>}
          </View>
        </View>

        {mode === "welcome" && (
          <View style={[styles.welcomeActions, { backgroundColor: isDark ? "rgba(7,28,43,0.82)" : "rgba(250,253,255,0.88)", borderColor: colors.border }]}> 
            <View style={styles.promiseRow}>
              <View style={styles.promiseItem}><Ionicons name="shield-checkmark" size={16} color={colors.brand} /><Text style={[styles.promiseText, { color: colors.onSurfaceSecondary }]}>Private</Text></View>
              <View style={styles.promiseDivider} />
              <View style={styles.promiseItem}><Ionicons name="sparkles" size={16} color={colors.brandSecondary} /><Text style={[styles.promiseText, { color: colors.onSurfaceSecondary }]}>Personal</Text></View>
              <View style={styles.promiseDivider} />
              <View style={styles.promiseItem}><Ionicons name="people" size={16} color={colors.streak} /><Text style={[styles.promiseText, { color: colors.onSurfaceSecondary }]}>Together</Text></View>
            </View>
            <Pressable
              testID="get-started-btn"
              style={[styles.primaryBtn, { backgroundColor: colors.brand }]}
              onPress={() => setMode("register")}
              accessibilityRole="button"
              accessibilityLabel="Create a new Breaksy account"
            >
              <Text style={styles.primaryBtnText}>Get Started</Text>
            </Pressable>
            {googleAuthEnabled && (
              <Pressable
                testID="google-auth-btn"
                style={[styles.googleBtn, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border, opacity: busy ? 0.7 : 1 }]}
                onPress={() => void handleGoogleSignIn()}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                accessibilityState={{ disabled: busy, busy }}
              >
                <Ionicons name="logo-google" size={20} color={colors.onSurface} />
                <Text style={[styles.googleBtnText, { color: colors.onSurface }]}>Continue with Google</Text>
              </Pressable>
            )}
            {formMessage && (
              <View
                testID="auth-welcome-message"
                accessibilityRole="alert"
                style={[styles.formMessage, { backgroundColor: formMessage.kind === "error" ? `${colors.error}14` : `${colors.brand}14` }]}
              >
                <Ionicons name={formMessage.kind === "error" ? "alert-circle" : "checkmark-circle"} size={18} color={formMessage.kind === "error" ? colors.error : colors.brand} />
                <Text style={[styles.formMessageText, { color: formMessage.kind === "error" ? colors.error : colors.onSurface }]}>{formMessage.text}</Text>
              </View>
            )}
            <Pressable
              testID="have-account-btn"
              style={styles.accountLink}
              onPress={() => setMode("login")}
              accessibilityRole="button"
              accessibilityLabel="Log in to an existing account"
            >
              <Text style={[styles.ghostText, { color: colors.brandSecondary }]}>I already have an account</Text>
            </Pressable>
          </View>
        )}

        {mode !== "welcome" && (
          <View style={[styles.formPanel, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.formTitle, { color: colors.onSurface }]}>{mode === "login" ? "Log in to your journey" : "Create your account"}</Text>
            <Text style={[styles.formSubtitle, { color: colors.muted }]}>{mode === "login" ? "Pick up where you left off." : "Your progress stays personal and private."}</Text>
            {mode === "register" && (
              <>
                <TextInput
                  testID="register-name-input"
                  style={inputStyle}
                  placeholder="Your name"
                  placeholderTextColor={colors.muted}
                  value={displayName}
                  onChangeText={setDisplayName}
                  accessibilityLabel="Your name"
                  autoComplete="name"
                  editable={!busy}
                  returnKeyType="next"
                />
                <TextInput
                  testID="register-username-input"
                  style={inputStyle}
                  placeholder="Username (e.g. ankit123)"
                  placeholderTextColor={colors.muted}
                  autoCapitalize="none"
                  value={username}
                  onChangeText={setUsername}
                  accessibilityLabel="Username"
                  autoComplete="username"
                  autoCorrect={false}
                  editable={!busy}
                  returnKeyType="next"
                />
              </>
            )}
            <TextInput
              testID="auth-email-input"
              style={inputStyle}
              placeholder="Email"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              accessibilityLabel="Email address"
              autoComplete="email"
              textContentType="emailAddress"
              autoCorrect={false}
              editable={!busy}
              returnKeyType="next"
            />
            <View style={styles.passwordField}>
              <TextInput
                testID="auth-password-input"
                style={[inputStyle, styles.passwordInput]}
                placeholder="Password"
                placeholderTextColor={colors.muted}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
                accessibilityLabel="Password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                textContentType={mode === "login" ? "password" : "newPassword"}
                editable={!busy}
                returnKeyType="go"
                onSubmitEditing={mode === "login" ? handleLogin : handleRegister}
              />
              <Pressable
                testID="auth-password-visibility-btn"
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                accessibilityState={{ selected: showPassword }}
                onPress={() => setShowPassword((visible) => !visible)}
                style={styles.passwordToggle}
              >
                <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={22} color={colors.muted} />
              </Pressable>
            </View>
            {formMessage && (
              <View
                testID="auth-form-message"
                accessibilityRole="alert"
                style={[styles.formMessage, { backgroundColor: formMessage.kind === "error" ? `${colors.error}14` : `${colors.brand}14` }]}
              >
                <Ionicons name={formMessage.kind === "error" ? "alert-circle" : "mail"} size={18} color={formMessage.kind === "error" ? colors.error : colors.brand} />
                <Text style={[styles.formMessageText, { color: formMessage.kind === "error" ? colors.error : colors.onSurface }]}>{formMessage.text}</Text>
              </View>
            )}
            {mode === "login" && confirmationEmail && (
              <View style={[styles.confirmationPanel, { backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}>
                <View style={styles.confirmationCopy}>
                  <Ionicons name="mail-unread-outline" size={20} color={colors.brand} />
                  <View style={styles.confirmationTextGroup}>
                    <Text style={[styles.confirmationTitle, { color: colors.onSurface }]}>Still waiting for the email?</Text>
                    <Text style={[styles.confirmationHint, { color: colors.muted }]}>Resend it to {confirmationEmail}</Text>
                  </View>
                </View>
                <Pressable
                  testID="resend-confirmation-btn"
                  style={[styles.resendBtn, { borderColor: colors.brand, opacity: busy || resendCooldown > 0 ? 0.55 : 1 }]}
                  onPress={() => void handleResendConfirmation()}
                  disabled={busy || resendCooldown > 0}
                  accessibilityRole="button"
                  accessibilityLabel="Resend confirmation email"
                  accessibilityState={{ disabled: busy || resendCooldown > 0, busy }}
                >
                  <Text style={[styles.resendBtnText, { color: colors.brand }]}>
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend confirmation email"}
                  </Text>
                </Pressable>
                <Pressable
                  testID="change-confirmation-email-btn"
                  style={styles.changeEmailBtn}
                  onPress={() => {
                    setConfirmationEmail(null);
                    setResendCooldown(0);
                    setFormMessage(null);
                    setMode("register");
                  }}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel="Use a different email address"
                >
                  <Text style={[styles.changeEmailText, { color: colors.brandSecondary }]}>Use a different email</Text>
                </Pressable>
              </View>
            )}
            <Pressable
              testID="auth-submit-btn"
              style={[styles.primaryBtn, { backgroundColor: colors.brand, opacity: busy ? 0.7 : 1 }]}
              onPress={mode === "login" ? handleLogin : handleRegister}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={mode === "login" ? "Log in" : "Create account"}
              accessibilityState={{ disabled: busy, busy }}
            >
              {busy ? <ActivityIndicator color="#fff" /> : (
                <Text style={styles.primaryBtnText}>{mode === "login" ? "Log In" : "Create Account"}</Text>
              )}
            </Pressable>
            <Pressable
              testID="auth-switch-mode-btn"
              style={styles.ghostBtn}
              onPress={() => {
                if (busy) return;
                setFormMessage(null);
                setMode(mode === "login" ? "register" : "login");
              }}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={mode === "login" ? "Switch to account creation" : "Switch to log in"}
            >
              <Text style={[styles.ghostText, { color: colors.brandSecondary }]}>
                {mode === "login" ? "New here? Create an account" : "Already have an account? Log in"}
              </Text>
            </Pressable>
            <Pressable testID="auth-back-btn" style={styles.backRow} onPress={() => { if (!busy) { setFormMessage(null); setMode("welcome"); } }} disabled={busy} accessibilityRole="button" accessibilityLabel="Back to welcome screen">
              <Ionicons name="arrow-back" size={16} color={colors.muted} />
              <Text style={[styles.ghostText, { color: colors.muted }]}>Back</Text>
            </Pressable>
          </View>
        )}
      </KeyboardAwareScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FFFFFF" },
  backgroundImage: { width: "100%", height: "100%" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: spacing.lg, marginBottom: spacing.xl, paddingTop: spacing.md },
  brandRowCompact: { marginBottom: spacing.xl, paddingTop: 0 },
  brandMark: { width: 68, height: 68, borderRadius: 22, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.65)", boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  brandCopy: { flex: 1 },
  eyebrow: { color: "#76E4D0", fontSize: 12, lineHeight: 18, fontWeight: "800", letterSpacing: 0.4, fontFamily: fonts.regular, textTransform: "uppercase" },
  title: { color: "#FFFFFF", fontSize: 32, lineHeight: 39, fontWeight: "800", fontFamily: fonts.regular },
  tagline: { color: "rgba(255,255,255,0.82)", fontSize: 15, lineHeight: 23, fontFamily: fonts.regular, marginTop: spacing.xs },
  welcomeActions: { gap: spacing.md, marginTop: "auto", padding: spacing.lg, borderWidth: 1, borderRadius: radius.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  promiseRow: { minHeight: 34, flexDirection: "row", alignItems: "center", justifyContent: "space-around", marginBottom: spacing.xs },
  promiseItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  promiseText: { fontSize: 11, fontWeight: "700", fontFamily: fonts.regular },
  promiseDivider: { width: StyleSheet.hairlineWidth, height: 20, backgroundColor: "rgba(80,120,115,0.22)" },
  primaryBtn: { height: 58, borderRadius: radius.md, alignItems: "center", justifyContent: "center", borderWidth: 1, borderBottomWidth: 3, borderColor: "rgba(255,255,255,0.28)", boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  primaryBtnText: { color: "#fff", fontSize: 16, fontWeight: "800", fontFamily: fonts.regular },
  googleBtn: { height: 54, borderRadius: radius.md, borderWidth: 1, borderBottomWidth: 3, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
  googleBtnText: { fontSize: 15, fontWeight: "700", fontFamily: fonts.regular },
  secondaryBtn: { height: 56, borderRadius: radius.md, alignItems: "center", justifyContent: "center", borderWidth: 1, borderBottomWidth: 3, boxShadow: "0 5px 10px rgba(19,35,31,0.11)", elevation: 3 },
  secondaryBtnText: { fontSize: 16, fontWeight: "600", fontFamily: fonts.regular },
  accountLink: { height: 42, alignItems: "center", justifyContent: "center" },
  ghostBtn: { height: 44, alignItems: "center", justifyContent: "center" },
  ghostText: { fontSize: 14, fontWeight: "600", fontFamily: fonts.regular },
  backRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 40 },
  formPanel: { gap: spacing.md, padding: spacing.xl, borderWidth: 1, borderRadius: radius.lg, boxShadow: "0 3px 12px rgba(19,35,31,0.06)", elevation: 1 },
  formTitle: { fontSize: 20, lineHeight: 28, fontWeight: "800", fontFamily: fonts.regular },
  formSubtitle: { fontSize: 14, lineHeight: 21, fontFamily: fonts.regular, marginBottom: spacing.sm },
  input: { height: 54, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.lg, fontSize: 15, fontFamily: fonts.regular, boxShadow: "0 8px 24px rgba(15,23,42,0.08)" },
  passwordField: { position: "relative" },
  passwordInput: { paddingRight: 58 },
  passwordToggle: { position: "absolute", right: 2, top: 2, width: 50, height: 50, alignItems: "center", justifyContent: "center" },
  formMessage: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  formMessageText: { flex: 1, fontSize: 12, lineHeight: 18, fontFamily: fonts.regular, fontWeight: "600" },
  confirmationPanel: { gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  confirmationCopy: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  confirmationTextGroup: { flex: 1, gap: 2 },
  confirmationTitle: { fontSize: 13, lineHeight: 18, fontWeight: "700", fontFamily: fonts.regular },
  confirmationHint: { fontSize: 11, lineHeight: 16, fontFamily: fonts.regular },
  resendBtn: { minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: radius.sm },
  resendBtnText: { fontSize: 13, lineHeight: 18, fontWeight: "700", fontFamily: fonts.regular },
  changeEmailBtn: { minHeight: 32, alignItems: "center", justifyContent: "center" },
  changeEmailText: { fontSize: 12, lineHeight: 17, fontWeight: "600", fontFamily: fonts.regular },
});
