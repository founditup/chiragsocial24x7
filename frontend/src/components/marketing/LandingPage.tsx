import { Ionicons } from "@expo/vector-icons";
import Head from "expo-router/head";
import { Link } from "expo-router";
import React, { useEffect, useState } from "react";
import { Image, ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { PublicHeader } from "./PublicHeader";

const art = {
  hero: require("../../../assets/images/illustrations/recovery-buddies.jpg"),
  calm: require("../../../assets/images/illustrations/calm-lake.jpg"),
  path: require("../../../assets/images/illustrations/recovery-path.jpg"),
  friends: require("../../../assets/images/illustrations/friends-community.jpg"),
};
const habits = [
  { icon: "leaf-outline", name: "Smoking", detail: "Make room for a smoke-free routine.", color: "#E7F2DB" },
  { icon: "cloud-outline", name: "Vaping", detail: "Find a new response to familiar triggers.", color: "#E7EEFF" },
  { icon: "wine-outline", name: "Alcohol", detail: "Build a more intentional relationship.", color: "#FCE8EC" },
  { icon: "phone-portrait-outline", name: "Phone habits", detail: "Bring your attention back to your day.", color: "#FFF1CB" },
] as const;
const faqs = [
  ["Do I have to be ready to quit completely?", "You can start by understanding your habits and choosing a direction. Your onboarding plan gives you a place to begin, and you can adjust it as your needs change."],
  ["What happens if I have a difficult day?", "Return to your plan, use a calming exercise, or write down what happened. A setback is information you can use to plan your next step. It does not erase the work you have done."],
  ["Can I use Breaksy privately?", "Your personal tools can work locally on your device. You choose what to share with the community. Cloud features require a connected account and availability of the online service."],
  ["Do I need an account?", "Yes. Your account protects ownership of recovery records and enables secure synchronization across devices."],
  ["Is Breaksy a substitute for professional care?", "No. Breaksy offers habit support and reflection tools, not diagnosis or treatment. If you may be physically dependent on alcohol, seek medical advice before stopping or reducing your intake. For immediate danger, contact local emergency services."],
];

function Action({ label = "Start your journey", light = false }: { label?: string; light?: boolean }) {
  return <Link href="/auth" asChild><Pressable accessibilityRole="link" style={StyleSheet.flatten([s.button, light && s.buttonLight])}><Text style={[s.buttonText, light && { color: "#143D31" }]}>{label}</Text><Ionicons name="arrow-forward" size={19} color={light ? "#143D31" : "white"} /></Pressable></Link>;
}
function Heading({ kicker, title, body }: { kicker: string; title: string; body?: string }) {
  return <View style={s.heading}><Text style={s.kicker}>{kicker}</Text><Text accessibilityRole="header" style={s.h2}>{title}</Text>{body && <Text style={s.body}>{body}</Text>}</View>;
}

export function LandingPage() {
  const [{ width, height }, setViewport] = useState({ width: 390, height: 844 });
  useEffect(() => {
    const update = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const mobile = width < 760;
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  return <>
    <Head>
      <title>Breaksy | Better days begin with one small change</title>
      <meta name="description" content="Find your next small step with Breaksy. Personal habit plans, calming craving support, private journaling, and meaningful progress for smoking, vaping, alcohol, and phone habits." />
      <link rel="canonical" href="https://breaksy-1.vercel.app/" />
      <meta property="og:title" content="Breaksy | Better days begin with one small change" />
      <meta property="og:description" content="Your habits don't have to write your story. Find your next small step with Breaksy." />
    </Head>
    <ScrollView style={s.page} showsVerticalScrollIndicator={false}>
      <ImageBackground source={art.hero} resizeMode="cover" style={[s.hero, { minHeight: Math.max(mobile ? 610 : 650, height * 0.88) }]}>
        <LinearGradient colors={["rgba(9,34,29,0.18)", "rgba(9,34,29,0.30)", "rgba(9,34,29,0.88)"]} style={StyleSheet.absoluteFill} />
        <PublicHeader inverted />
        <View style={[s.heroInner, mobile && { paddingBottom: 32 }]}>
          <Text style={s.heroKicker}>SMALL STEPS. MORE LIFE.</Text>
          <Text accessibilityRole="header" style={s.h1}>Breaksy</Text>
          <Text style={s.heroStatement}>Your habits don&apos;t have to write your story.</Text>
          <Text style={s.heroBody}>A little more calm. A little more support. A personal path to the days you want to live.</Text>
          <View style={s.actions}><Action light /><Link href="/auth" style={s.heroLink}>Explore the app <Text>↗</Text></Link></View>
          <View style={s.heroNote}><Ionicons name="shield-checkmark-outline" size={17} color="#DDF2DF" /><Text style={s.heroNoteText}>Your pace. Your privacy. Your fresh start.</Text></View>
        </View>
      </ImageBackground>

      <View style={s.white}>
        <View style={s.trustStrip}>{["A plan that fits real life", "Support in the hard moments", "Progress you can feel"].map(t => <View key={t} style={s.trustItem}><Ionicons name="checkmark-circle" size={19} color="#1B765C" /><Text style={s.trustText}>{t}</Text></View>)}</View>
        <View style={s.section}>
          <Heading kicker="01 / A DAY AT A TIME" title="Less all-or-nothing. More one-small-thing." body="Change starts to feel possible when you know what to do next. Breaksy brings your plan, check-ins, and little wins into one place." />
          <View style={[s.twoCol, mobile && s.stack]}>
            <View style={s.steps}>{[
              ["01", "Make it personal", "Choose the habit you want to change. Understand your triggers and set a starting point that feels right."],
              ["02", "Find your daily rhythm", "Check in, pause for a breathing exercise, or write a few words. Small actions make your plan part of real life."],
              ["03", "See your story grow", "Notice your patterns, collect milestones, and keep coming back to what matters to you."],
            ].map(([n, t, b]) => <View key={n} style={s.step}><Text style={s.stepNumber}>{n}</Text><View style={s.flex}><Text style={s.h3}>{t}</Text><Text style={s.smallBody}>{b}</Text></View></View>)}</View>
            <View style={s.dayPreview}>
              <View style={s.between}><Text style={s.previewLabel}>A DAY WITH BREAKSY</Text><Ionicons name="sunny-outline" size={24} color="#97711C" /></View>
              <Text style={s.previewTitle}>A fresh start, today.</Text><Text style={s.smallBody}>There is space for one good thing.</Text>
              {[["happy-outline", "Check in with yourself", "How are you feeling?"], ["leaf-outline", "Take a little breathing room", "A moment to reset"], ["book-outline", "Leave a note for tomorrow", "Your private journal"]].map(([icon,t,b],i) => <View key={t} style={s.previewRow}><View style={[s.iconTile, { backgroundColor: ["#FBEACA", "#E2EFE7", "#E9E8F8"][i] }]}><Ionicons name={icon as "leaf-outline"} size={22} color="#315246" /></View><View style={s.flex}><Text style={s.previewRowTitle}>{t}</Text><Text style={s.caption}>{b}</Text></View><Ionicons name="chevron-forward" size={16} color="#809089" /></View>)}
              <Text style={s.sample}>Illustrative daily plan</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={s.soft}><View style={s.section}>
        <Heading kicker="02 / YOUR NEXT CHAPTER" title="Different habits. The same possibility." body="Start with the part of your life you want to change. Build from there." />
        <View style={s.habitGrid}>{habits.map(h => <Link key={h.name} href="/auth" asChild><Pressable style={StyleSheet.flatten([s.habit, { width: mobile ? "100%" : "23%", backgroundColor: "#FFFFFF" }])}><View style={[s.iconTile, { backgroundColor: h.color }]}><Ionicons name={h.icon} size={25} color="#243C34" /></View><Text style={s.h3}>{h.name}</Text><Text style={s.smallBody}>{h.detail}</Text><Ionicons name="arrow-forward" size={22} color="#275948" /></Pressable></Link>)}</View>
      </View></View>

      <View style={s.section}>
        <View style={[s.twoCol, mobile && s.stack]}>
          <Image source={art.calm} accessibilityLabel="A peaceful illustrated lake surrounded by nature" style={s.featureImage} />
          <View style={s.featureCopy}><Heading kicker="03 / THROUGH THE MOMENT" title="When the urge gets loud, find a little quiet." body="You don't have to figure out your next move in the middle of a craving. Keep a calmer response close." />
            {["Follow a guided breathing pause", "Return to your personal craving plan", "Shift your focus with a short game", "Write down the trigger, without judgment"].map(t => <View key={t} style={s.checkRow}><Ionicons name="checkmark" size={20} color="#1C795D" /><Text style={s.checkText}>{t}</Text></View>)}
            <Action label="Find your calm" />
          </View>
        </View>
      </View>

      <View style={s.progressBand}><View style={s.section}>
        <View style={[s.twoCol, mobile && s.stack]}>
          <View style={s.featureCopy}><Heading kicker="04 / THE LITTLE WINS ADD UP" title="More than a streak. A life taking shape." body="Some wins are visible. Others are a choice nobody else sees. Keep a record of both, with milestones, reflections, and a companion that grows alongside you." /><View style={s.metricLabels}><Text style={s.metricLabel}>Milestone badges</Text><Text style={s.metricLabel}>Personal reflections</Text><Text style={s.metricLabel}>Habit insights</Text></View><Action label="Begin your next chapter" /></View>
          <View style={s.progressVisual}><Image source={art.path} style={s.pathImage} accessibilityLabel="An illustrated path through a green landscape" /><View style={s.milestone}><View style={s.badgeMedal}><Ionicons name="ribbon" size={32} color="#977019" /></View><View style={s.flex}><Text style={s.previewLabel}>EVERY STEP COUNTS</Text><Text style={s.h3}>Your next milestone awaits.</Text><Text style={s.caption}>Keep showing up for yourself.</Text></View></View></View>
        </View>
      </View></View>

      <View style={s.section}>
        <View style={[s.twoCol, mobile && s.stack]}>
          <Image source={art.friends} style={s.featureImage} accessibilityLabel="Friends spending a supportive moment together" />
          <View style={s.featureCopy}><Heading kicker="05 / ROOM FOR YOUR STORY" title="The journey is personal. It can still be shared." body="Share a small win, write about a difficult day, or find encouragement in someone else's story. Choose what you share and who you connect with." /><View style={s.communityNote}><Ionicons name="chatbubbles-outline" size={25} color="#756196" /><Text style={s.checkText}>Pictures, stories, and the everyday moments in between.</Text></View><Link href="/auth" style={s.textLink}>Explore your community →</Link><Text style={s.caption}>Community features need an online account.</Text></View>
        </View>
      </View>

      <View style={s.privacyBand}><View style={s.section}>
        <Heading kicker="06 / YOUR SPACE, YOUR SAY" title="You decide what the world gets to see." body="Honest reflection starts with feeling comfortable. Keep your personal journey personal, and share on your terms." />
        <View style={[s.privacyGrid, mobile && s.stack]}>{[
          ["phone-portrait-outline", "A place of your own", "Use your personal tools locally on your device, including your private journal."],
          ["options-outline", "Your sharing preferences", "Choose visibility for your streak, achievements, and other profile details."],
          ["heart-outline", "Encouragement, not pressure", "Focus on your own progress. You don't need to turn recovery into a competition."],
        ].map(([icon,t,b]) => <View key={t} style={s.privacyItem}><Ionicons name={icon as "heart-outline"} size={28} color="#416B61" /><Text style={s.h3}>{t}</Text><Text style={s.smallBody}>{b}</Text></View>)}</View>
      </View></View>

      <View style={s.section}>
        <View style={[s.twoCol, mobile && s.stack]}><View style={s.featureCopy}><Heading kicker="07 / A LITTLE CLARITY" title="Good questions. Straight answers." body="A few things you might want to know before you begin." /><Link href="/blog" style={s.textLink}>More from the Breaksy journal →</Link></View>
          <View style={s.faqList}>{faqs.map(([q,a],i) => <View key={q} style={s.faq}><Pressable accessibilityRole="button" accessibilityState={{ expanded: openFaq === i }} onPress={() => setOpenFaq(openFaq === i ? null : i)} style={s.faqButton}><Text style={s.faqQuestion}>{q}</Text><Ionicons name={openFaq === i ? "remove" : "add"} size={21} color="#275948" /></Pressable>{openFaq === i && <Text style={s.faqAnswer}>{a}</Text>}</View>)}</View>
        </View>
      </View>

      <View style={s.finalBand}><View style={s.finalInner}><Ionicons name="leaf-outline" size={38} color="#CBE5A1" /><Text style={s.heroKicker}>YOUR NEXT SMALL STEP</Text><Text accessibilityRole="header" style={s.finalTitle}>A different tomorrow starts with a little today.</Text><Text style={s.finalBody}>You don&apos;t need a perfect plan. Just a place to begin.</Text><Action light label="Start with Breaksy" /><Text style={s.heroNoteText}>Take a look around. Your journey can start when you&apos;re ready.</Text></View></View>
      <View style={s.footer}><View><Text style={s.footerBrand}>Breaksy</Text><Text style={s.caption}>Small steps. More life.</Text></View><View style={s.footerLinks}><Link href="/blog" style={s.textLink}>Journal</Link><Link href="/auth" style={s.textLink}>Open app</Link></View><Text style={s.footerLegal}>Breaksy is a habit-support companion, not medical care. For urgent danger, contact local emergency services.</Text></View>
    </ScrollView>
  </>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#FFFFFF" }, white: { backgroundColor: "#FFFFFF" }, soft: { backgroundColor: "#F5F6F8" },
  hero: { width: "100%", justifyContent: "space-between", overflow: "hidden", backgroundColor: "#31594A" },
  heroInner: { width: "100%", maxWidth: 1180, alignSelf: "center", paddingHorizontal: 24, paddingTop: 36, paddingBottom: 48, gap: 16 },
  heroKicker: { color: "#D6EDC2", fontSize: 12, fontWeight: "800", letterSpacing: 0 },
  h1: { color: "#FFFFFF", fontSize: 64, lineHeight: 72, fontWeight: "800", letterSpacing: 0 },
  heroStatement: { color: "#FFFFFF", fontSize: 30, lineHeight: 38, fontWeight: "700", maxWidth: 540 },
  heroBody: { color: "#EDF4EE", fontSize: 17, lineHeight: 27, maxWidth: 480 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 24, alignItems: "center", marginVertical: 8 },
  button: { alignSelf: "flex-start", minHeight: 54, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 28, backgroundColor: "#235D49", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14 },
  buttonLight: { backgroundColor: "#E3F4BC" }, buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
  heroLink: { fontSize: 15, color: "#FFFFFF", fontWeight: "700", paddingVertical: 14 },
  heroNote: { flexDirection: "row", alignItems: "center", gap: 8 }, heroNoteText: { flexShrink: 1, color: "#D9E8DF", fontSize: 12, lineHeight: 19 },
  section: { width: "100%", maxWidth: 1180, alignSelf: "center", paddingHorizontal: 24, paddingVertical: 76, gap: 40 },
  trustStrip: { width: "100%", maxWidth: 1180, alignSelf: "center", paddingHorizontal: 24, paddingVertical: 28, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 18, borderBottomWidth: 1, borderColor: "#E5EAE7" },
  trustItem: { flexDirection: "row", alignItems: "center", gap: 9 }, trustText: { color: "#41564D", fontSize: 13, fontWeight: "600" },
  heading: { gap: 16, maxWidth: 660 }, kicker: { color: "#56786A", fontSize: 11, fontWeight: "800", letterSpacing: 0 },
  h2: { fontSize: 34, lineHeight: 42, color: "#21372D", fontWeight: "700", letterSpacing: 0 },
  body: { color: "#66746D", fontSize: 17, lineHeight: 28, maxWidth: 580 },
  twoCol: { flexDirection: "row", flexWrap: "wrap", gap: 56, alignItems: "center" }, stack: { flexDirection: "row", flexWrap: "wrap", alignItems: "stretch", gap: 32 }, flex: { flex: 1, minWidth: 0 },
  steps: { flexGrow: 1, flexBasis: 300, gap: 30 }, step: { flexDirection: "row", gap: 20 }, stepNumber: { color: "#7F9A8A", fontSize: 14, fontWeight: "700", paddingTop: 4 },
  h3: { fontSize: 20, lineHeight: 28, color: "#273D32", fontWeight: "700" }, smallBody: { fontSize: 15, lineHeight: 25, color: "#68766F", marginTop: 7 },
  dayPreview: { flexGrow: 1, flexBasis: 300, backgroundColor: "#FAFCF9", padding: 24, borderRadius: 8, borderWidth: 1, borderColor: "#E0E7DF", shadowColor: "#234231", shadowOpacity: 0.07, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 }, previewLabel: { color: "#6F8576", fontSize: 10, fontWeight: "800" },
  previewTitle: { color: "#243F30", fontSize: 26, fontWeight: "700", marginTop: 20 },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 20, borderBottomWidth: 1, borderColor: "#E5EAE4" },
  iconTile: { width: 50, height: 50, borderRadius: 16, alignItems: "center", justifyContent: "center" }, previewRowTitle: { fontSize: 14, fontWeight: "700", color: "#324F3D", lineHeight: 21 }, caption: { color: "#738178", fontSize: 12, lineHeight: 20 }, sample: { color: "#8A958D", fontSize: 10, marginTop: 17 },
  habitGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 20 }, habit: { padding: 24, borderRadius: 8, gap: 16, borderWidth: 1, borderColor: "#E7E9E7" },
  featureImage: { flexGrow: 1, flexBasis: 300, height: 400, borderRadius: 8 }, featureCopy: { flexGrow: 1, flexBasis: 300, gap: 22 }, checkRow: { flexDirection: "row", gap: 12, alignItems: "center" }, checkText: { flex: 1, fontSize: 15, color: "#4C665A", lineHeight: 24 },
  progressBand: { backgroundColor: "#F0F3FA" }, metricLabels: { gap: 12 }, metricLabel: { fontSize: 14, color: "#4D617C", paddingLeft: 14, borderLeftWidth: 2, borderColor: "#A4B1D2" },
  progressVisual: { flexGrow: 1, flexBasis: 300, gap: 0 }, pathImage: { width: "100%", height: 320, borderTopLeftRadius: 8, borderTopRightRadius: 8 }, milestone: { flexDirection: "row", gap: 16, alignItems: "center", padding: 22, backgroundColor: "#FFFFFF", borderBottomLeftRadius: 8, borderBottomRightRadius: 8 }, badgeMedal: { width: 62, height: 62, borderRadius: 31, backgroundColor: "#FFF3CB", alignItems: "center", justifyContent: "center" },
  communityNote: { flexDirection: "row", alignItems: "center", gap: 16, borderLeftWidth: 2, borderColor: "#DACCEA", paddingLeft: 18 }, textLink: { color: "#285D49", fontSize: 14, fontWeight: "700", lineHeight: 24, paddingVertical: 6 },
  privacyBand: { backgroundColor: "#F0F6F3" }, privacyGrid: { flexDirection: "row", flexWrap: "wrap", gap: 40 }, privacyItem: { flexGrow: 1, flexBasis: 240, gap: 16, borderTopWidth: 1, borderColor: "#D3E0D9", paddingTop: 26 },
  faqList: { flexGrow: 1, flexBasis: 300 }, faq: { borderBottomWidth: 1, borderColor: "#E0E6E2" }, faqButton: { minHeight: 74, paddingVertical: 21, flexDirection: "row", alignItems: "center", gap: 18 }, faqQuestion: { flex: 1, color: "#2C4236", fontSize: 16, lineHeight: 24, fontWeight: "600" }, faqAnswer: { color: "#68766E", fontSize: 14, lineHeight: 25, paddingBottom: 24 },
  finalBand: { backgroundColor: "#183F32" }, finalInner: { maxWidth: 760, width: "100%", alignSelf: "center", paddingHorizontal: 24, paddingVertical: 76, gap: 22, alignItems: "center" }, finalTitle: { color: "#FFFFFF", fontSize: 38, lineHeight: 48, textAlign: "center", fontWeight: "700" }, finalBody: { color: "#C8DBCF", fontSize: 17, lineHeight: 27, textAlign: "center" },
  footer: { maxWidth: 1180, width: "100%", alignSelf: "center", padding: 24, paddingVertical: 40, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 24 }, footerBrand: { fontSize: 24, fontWeight: "800", color: "#254132" }, footerLinks: { flexDirection: "row", gap: 24, alignItems: "center" }, footerLegal: { width: "100%", borderTopWidth: 1, borderColor: "#E4E9E5", paddingTop: 22, color: "#819087", fontSize: 11, lineHeight: 19 },
});
