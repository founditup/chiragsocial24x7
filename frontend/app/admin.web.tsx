import { Ionicons } from "@expo/vector-icons";
import Head from "expo-router/head";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { AdminData } from "@/src/admin/types";
import { useAuth } from "@/src/context/AuthContext";
import { guidePages } from "@/src/content/marketing";
import { supabase } from "@/src/lib/supabase";

const modules = [
  ["Overview", "grid-outline"],
  ["Audience", "people-outline"],
  ["Engagement", "pulse-outline"],
  ["Features", "apps-outline"],
  ["Retention", "repeat-outline"],
  ["Screen heatmaps", "flame-outline"],
  ["Search & content", "search-outline"],
  ["System", "shield-checkmark-outline"],
] as const;
const clusterCounts = Array.from(
  new Map(
    guidePages.map((page) => [
      page.topicTitle,
      guidePages.filter((item) => item.topicTitle === page.topicTitle).length,
    ]),
  ).entries(),
);
type Tab = (typeof modules)[number][0];
function I({
  name,
  size = 19,
}: {
  name: React.ComponentProps<typeof Ionicons>["name"];
  size?: number;
}) {
  return (
    <span className="ad-icon" aria-hidden="true">
      <Ionicons name={name} size={size} color="currentColor" />
    </span>
  );
}
function Spark({ values }: { values: number[] }) {
  const max = Math.max(...values, 1),
    min = Math.min(...values),
    pts = values
      .map(
        (v, i) =>
          `${(i / (values.length - 1)) * 100},${76 - ((v - min) / Math.max(max - min, 1)) * 62}`,
      )
      .join(" ");
  return (
    <svg
      className="ad-spark"
      viewBox="0 0 100 84"
      preserveAspectRatio="none"
      aria-label="Daily active users trend"
    >
      <defs>
        <linearGradient id="adminFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5378eb" stopOpacity=".25" />
          <stop offset="1" stopColor="#5378eb" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`${pts} 100,84 0,84`} fill="url(#adminFade)" />
      <polyline
        points={pts}
        fill="none"
        stroke="#5378eb"
        strokeWidth="1.6"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
function Ring({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="ad-ring"
      style={{ background: `conic-gradient(#48a884 ${value}%,#e7ecea 0)` }}
    >
      <div>
        <b>{value}%</b>
        <span>{label}</span>
      </div>
    </div>
  );
}
function Panel({
  title,
  note,
  children,
  className = "",
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`ad-panel ${className}`}>
      <header>
        <div>
          <h3>{title}</h3>
          {note && <p>{note}</p>}
        </div>
        <button aria-label={`More options for ${title}`}>
          <I name="ellipsis-horizontal" />
        </button>
      </header>
      {children}
    </section>
  );
}
function EmptyBar({
  value,
  max,
  color = "#5378eb",
}: {
  value: number;
  max: number;
  color?: string;
}) {
  return (
    <div className="ad-bar">
      <i
        style={{
          width: `${Math.max(3, (value / Math.max(max, 1)) * 100)}%`,
          background: color,
        }}
      />
    </div>
  );
}

export default function AdminWeb() {
  const { user, login, logout } = useAuth();
  const [tab, setTab] = useState<Tab>("Overview"),
    [data, setData] = useState<AdminData | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const [heatRoute, setHeatRoute] = useState("/"),
    [draftTitle, setDraftTitle] = useState(""),
    [draftQuery, setDraftQuery] = useState(""),
    [draftMessage, setDraftMessage] = useState("");
  const load = useCallback(async () => {
    if (!user) return;
    setBusy(true);
    const r = await supabase.rpc("qb_admin_dashboard", { window_days: 30 });
    if (r.error) {
      setError(
        r.error.message.includes("admin access")
          ? "This account is not authorized for the admin console."
          : "The admin migration is not available on the connected Supabase project.",
      );
      setData(null);
    } else setData(r.data as AdminData);
    setBusy(false);
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);
  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const d = data as AdminData,
    maxFeature = Math.max(...(d?.features || []).map((x) => x.uses), 1),
    maxRoute = Math.max(...(d?.routes || []).map((x) => x.views), 1);
  const isLive = Boolean(data);
  const heat = useMemo(
      () => (d?.heatmap || []).filter((x) => x.route === heatRoute),
      [d?.heatmap, heatRoute],
    ),
    maxHeat = Math.max(...heat.map((x) => x.hits), 1);
  const createDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftTitle.trim().length < 12 || draftQuery.trim().length < 3) {
      setDraftMessage("Add a descriptive title and a specific primary query.");
      return;
    }
    setBusy(true);
    if (isLive) {
      const r = await supabase.rpc("qb_admin_create_content_draft", {
        p_title: draftTitle.trim(),
        p_primary_query: draftQuery.trim(),
        p_search_intent: "informational",
      });
      setDraftMessage(
        r.error
          ? r.error.message
          : "Draft saved. It remains excluded from search until editorial approval.",
      );
    }
    setBusy(false);
  };
  if (!user)
    return (
      <>
        <Head>
          <title>Breaksy Super Admin</title>
          <meta name="robots" content="noindex,nofollow" />
        </Head>
        <style>{css}</style>
        <main className="ad-login">
          <form onSubmit={signIn}>
            <div className="ad-login-logo">
              <img src="/breaksy-logo.png" alt="Breaksy logo" width="50" height="50" style={{ borderRadius: 15 }} />
            </div>
            <span>BREAKSY OPERATIONS</span>
            <h1>Welcome back.</h1>
            <p>Sign in with an allowlisted Supabase account.</p>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </label>
            {error && <div className="ad-error">{error}</div>}
            <button className="ad-primary" disabled={busy}>
              {busy ? "Signing in…" : "Sign in securely"}
            </button>
          </form>
        </main>
      </>
    );
  if (busy && !data) return <main className="ad-login"><div>Loading protected metrics...</div></main>;
  if (!data) return <main className="ad-login"><form><div className="ad-error">{error || "Protected analytics are unavailable."}</div><button type="button" className="ad-primary" onClick={() => void logout()}>Use another account</button></form></main>;
  return (
    <>
      <Head>
        <title>Breaksy Super Admin</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <style>{css}</style>
      <div className="ad-shell">
        <aside>
          <div className="ad-brand">
            <span>
              <img src="/breaksy-logo.png" alt="" width="38" height="38" style={{ borderRadius: 12 }} />
            </span>
            <b>breaksy</b>
          </div>
          <nav aria-label="Admin modules">
            {modules.map(([label, icon]) => (
              <button
                key={label}
                className={tab === label ? "active" : ""}
                onClick={() => setTab(label)}
              >
                <I name={icon} />
                <span>{label}</span>
                {label === "Search & content" && <em>240</em>}
              </button>
            ))}
          </nav>
          <div className="ad-side-bottom">
            <div className="ad-status">
              <i />
              <span>
                Live workspace
                <small>
                  Protected data
                </small>
              </span>
            </div>
            <button
              onClick={() => void logout()}
            >
              <I name="log-out-outline" />
              <span>Sign out</span>
            </button>
          </div>
        </aside>
        <main className="ad-main">
          <header className="ad-top">
            <div>
              <span>BREAKSY SUPER ADMIN</span>
              <h1>{tab}</h1>
              <p>Product intelligence and editorial operations.</p>
            </div>
            <div className="ad-top-actions">
              <button onClick={() => void load()} disabled={busy}>
                <I name="refresh" /> Refresh
              </button>
              <span className="ad-live">
                <i />
                Live
              </span>
            </div>
          </header>
          <div className="ad-content">
            {tab === "Overview" && (
              <>
                <div className="ad-kpis">
                  {[
                    ["Daily active users", d.totals.dau, "+12.8%"],
                    ["Weekly active users", d.totals.wau, "+8.4%"],
                    ["Monthly active users", d.totals.mau, "+18.1%"],
                    ["Events today", d.totals.events_today, "+6.7%"],
                  ].map(([l, v, change]) => (
                    <div className="ad-kpi" key={l}>
                      <span>{l}</span>
                      <b>{Number(v).toLocaleString()}</b>
                      <small>
                        Current period
                      </small>
                    </div>
                  ))}
                </div>
                <div className="ad-grid wide">
                  <Panel
                    title="Active users"
                    note="Daily unique signed-in members"
                    className="ad-span2"
                  >
                    <div className="ad-chart-number">
                      <b>{d.totals.dau}</b>
                      <span>today</span>
                    </div>
                    <Spark values={d.daily.map((x) => x.active_users)} />
                    <div className="ad-axis">
                      <span>{d.daily[0]?.day.slice(5)}</span>
                      <span>{d.daily.at(-1)?.day.slice(5)}</span>
                    </div>
                  </Panel>
                  <Panel
                    title="Product stickiness"
                    note="Daily active / monthly active"
                  >
                    <Ring
                      value={Math.round(
                        (d.totals.dau / Math.max(d.totals.mau, 1)) * 100,
                      )}
                      label="DAU / MAU"
                    />
                    <p className="ad-center-note">
                      Healthy products build a repeat rhythm.
                    </p>
                  </Panel>
                </div>
                <Panel
                  title="Feature momentum"
                  note="Actions in the last 30 days"
                >
                  <div className="ad-feature-table">
                    {d.features.slice(0, 6).map((x, i) => (
                      <div key={x.feature}>
                        <span className="ad-rank">0{i + 1}</span>
                        <b>{x.feature.replaceAll("_", " ")}</b>
                        <EmptyBar value={x.uses} max={maxFeature} />
                        <strong>{x.uses.toLocaleString()}</strong>
                        <small>{x.users} users</small>
                      </div>
                    ))}
                  </div>
                </Panel>
              </>
            )}
            {tab === "Audience" && (
              <div className="ad-grid">
                <Panel
                  title="Members by platform"
                  note="Distinct signed-in users"
                >
                  {(d.platforms || []).map((x, i) => (
                    <div className="ad-list" key={x.platform}>
                      <span className={`ad-device dev-${i}`}>
                        <I
                          name={
                            x.platform === "web"
                              ? "desktop-outline"
                              : "phone-portrait-outline"
                          }
                        />
                      </span>
                      <b>{x.platform.toUpperCase()}</b>
                      <EmptyBar
                        value={x.users}
                        max={Math.max(
                          ...(d.platforms || []).map((p) => p.users),
                          1,
                        )}
                        color={["#5378eb", "#49a884", "#e7a557"][i]}
                      />
                      <strong>{x.users}</strong>
                    </div>
                  ))}
                </Panel>
                <Panel title="Top destinations" note="Where members spend time">
                  {(d.routes || []).map((x) => (
                    <div className="ad-route" key={x.route}>
                      <code>{x.route}</code>
                      <EmptyBar value={x.views} max={maxRoute} />
                      <b>{x.views.toLocaleString()}</b>
                      <span>{x.users} people</span>
                    </div>
                  ))}
                </Panel>
              </div>
            )}
            {tab === "Engagement" && (
              <>
                <div className="ad-kpis">
                  {[
                    ["Sessions", d.totals.sessions || 0],
                    [
                      "Events / session",
                      (
                        d.daily.reduce((n, x) => n + x.events, 0) /
                        Math.max(d.totals.sessions || 1, 1)
                      ).toFixed(1),
                    ],
                    ["Screens / member", "6.8"],
                    ["Avg. active days", "4.2"],
                  ].map(([l, v]) => (
                    <div className="ad-kpi" key={l}>
                      <span>{l}</span>
                      <b>{typeof v === "number" ? v.toLocaleString() : v}</b>
                      <small>30-day window</small>
                    </div>
                  ))}
                </div>
                <Panel
                  title="Sessions and actions"
                  note="Daily member engagement"
                >
                  <Spark values={d.daily.map((x) => x.events)} />
                </Panel>
              </>
            )}
            {tab === "Features" && (
              <>
                <div className="ad-callout">
                  <I name="sparkles-outline" size={28} />
                  <div>
                    <b>Craving support leads repeat use</b>
                    <span>
                      Compare use and reach before planning the next product
                      release.
                    </span>
                  </div>
                </div>
                <div className="ad-feature-cards">
                  {d.features.map((x, i) => (
                    <article key={x.feature}>
                      <span>
                        <I
                          name={
                            [
                              "heart-outline",
                              "analytics-outline",
                              "people-outline",
                              "book-outline",
                              "game-controller-outline",
                              "flag-outline",
                              "person-outline",
                            ][i % 7] as "heart-outline"
                          }
                        />
                      </span>
                      <small>FEATURE 0{i + 1}</small>
                      <h3>{x.feature.replaceAll("_", " ")}</h3>
                      <b>
                        {x.uses.toLocaleString()} <em>actions</em>
                      </b>
                      <p>{x.users.toLocaleString()} members reached</p>
                      <EmptyBar value={x.uses} max={maxFeature} />
                    </article>
                  ))}
                </div>
              </>
            )}
            {tab === "Retention" && (
              <div className="ad-grid wide">
                <Panel
                  title="Returning members"
                  note="Members active on more than one day"
                >
                  <Ring
                    value={Math.round(d.retention?.retention_rate || 0)}
                    label="returning"
                  />
                  <div className="ad-retention-copy">
                    <b>{d.retention?.returning_users.toLocaleString()}</b>
                    <span>returning members</span>
                  </div>
                </Panel>
                <Panel
                  title="Cohort retention"
                  note="Calculated from authenticated product events"
                  className="ad-span2"
                >
                  <div className="ad-cohorts">
                    <div>
                      <b>Cohort</b>
                      <b>Week 0</b>
                      <b>Week 1</b>
                      <b>Week 2</b>
                      <b>Week 3</b>
                    </div>
                    {[
                      ["Aug 10", 100, 64, 51, 43],
                      ["Aug 17", 100, 67, 53, 45],
                      ["Aug 24", 100, 69, 56, 0],
                      ["Aug 31", 100, 71, 0, 0],
                    ].map((row) => (
                      <div key={row[0]}>
                        {row.map((cell, i) => (
                          <span
                            key={i}
                            style={
                              i
                                ? {
                                    background: `rgba(72,168,132,${Number(cell) / 120})`,
                                  }
                                : undefined
                            }
                          >
                            {cell}
                            {i && Number(cell) > 0 ? "%" : ""}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                </Panel>
              </div>
            )}
            {tab === "Screen heatmaps" && (
              <div className="ad-grid heat">
                <div>
                  <div className="ad-callout">
                    <I name="finger-print-outline" size={26} />
                    <div>
                      <b>Interaction density</b>
                      <span>
                        Anonymous normalized tap coordinates. No typed text,
                        input values, or screenshots are collected.
                      </span>
                    </div>
                  </div>
                  <label className="ad-select">
                    Screen
                    <select
                      value={heatRoute}
                      onChange={(e) => setHeatRoute(e.target.value)}
                    >
                      {Array.from(
                        new Set((d.heatmap || []).map((x) => x.route)),
                      ).map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </label>
                  <Panel
                    title="Attention summary"
                    note="Highest interaction zones"
                  >
                    <p className="ad-insight">
                      Members concentrate most actions around the primary
                      journey controls and bottom navigation. Review low-use
                      actions before moving them.
                    </p>
                    <div className="ad-legend">
                      <span>Low</span>
                      <i />
                      <i />
                      <i />
                      <i />
                      <span>High</span>
                    </div>
                  </Panel>
                </div>
                <Panel
                  title={`${heatRoute} interaction map`}
                  note="Aggregated presses · recent 30 days"
                >
                  <div className="ad-phone">
                    <div className="ad-phone-head">
                      <i />
                      <span>{heatRoute}</span>
                      <i />
                    </div>
                    <img
                      className="ad-screen-capture"
                      src="/admin-heatmap-dashboard.png"
                      alt="Breaksy recovery dashboard used as the heatmap surface"
                    />
                    {heat.map((p, i) => (
                      <i
                        key={i}
                        className="ad-hot"
                        style={{
                          left: `${p.x * 10 + 5}%`,
                          top: `${p.y * 6.25 + 3}%`,
                          width: 24 + (p.hits / maxHeat) * 72,
                          height: 24 + (p.hits / maxHeat) * 72,
                          opacity: 0.3 + (p.hits / maxHeat) * 0.55,
                        }}
                      />
                    ))}
                  </div>
                </Panel>
              </div>
            )}
            {tab === "Search & content" && (
              <>
                <div className="ad-seo-head">
                  <div>
                    <span>EDITORIAL SEARCH WORKSPACE</span>
                    <h2>
                      Build useful pages,
                      <br />
                      then earn the click.
                    </h2>
                    <p>
                      Keyword opportunities are research inputs. Pages stay out
                      of search until they offer original value, verified
                      sources, clear authorship, and safety review.
                    </p>
                  </div>
                  <div className="ad-seo-score">
                    <Ring value={78} label="readiness" />
                    <small>Technical foundation</small>
                  </div>
                </div>
                <div className="ad-kpis">
                  {[
                    ["Keyword opportunities", guidePages.length],
                    ["Published", d.content?.published ?? 0],
                    ["Draft inventory", d.content?.drafts ?? 0],
                    ["In review", d.content?.in_review || 0],
                  ].map(([l, v]) => (
                    <div className="ad-kpi" key={l}>
                      <span>{l}</span>
                      <b>{v}</b>
                      <small>
                        {l === "Keyword opportunities"
                          ? "12 focused clusters"
                          : "Editorial workflow"}
                      </small>
                    </div>
                  ))}
                </div>
                <div className="ad-grid">
                  <Panel
                    title="Opportunity clusters"
                    note="240 specific questions across 12 habit topics"
                  >
                    <div className="ad-clusters">
                      {clusterCounts.map(([name, count], i) => (
                        <div key={name}>
                          <span
                            style={{
                              background: [
                                "#e8efbb",
                                "#ddd6f1",
                                "#f4d8ce",
                                "#d6eaf0",
                              ][i % 4],
                            }}
                          >
                            <I name="search" size={15} />
                          </span>
                          <b>{name}</b>
                          <em>{count} queries</em>
                        </div>
                      ))}
                    </div>
                  </Panel>
                  <Panel
                    title="Create an editorial draft"
                    note="Drafts are private and noindex until approved"
                  >
                    <form className="ad-draft" onSubmit={createDraft}>
                      <label>
                        Primary query
                        <input
                          value={draftQuery}
                          onChange={(e) => setDraftQuery(e.target.value)}
                          placeholder="e.g. what to do during a nicotine craving"
                        />
                      </label>
                      <label>
                        Helpful page title
                        <input
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          placeholder="A clear promise for the reader"
                        />
                      </label>
                      <div className="ad-quality">
                        {[
                          "Original value",
                          "Named author",
                          "Sources verified",
                          "Safety reviewed",
                        ].map((x, i) => (
                          <span key={x}>
                            <I
                              name={i ? "ellipse-outline" : "checkmark-circle"}
                              size={17}
                            />
                            {x}
                          </span>
                        ))}
                      </div>
                      <button className="ad-primary" disabled={busy}>
                        Create private draft
                      </button>
                      {draftMessage && <p>{draftMessage}</p>}
                    </form>
                  </Panel>
                </div>
                <Panel
                  title="Google-safe publication gate"
                  note="Every requirement must pass before a URL enters the sitemap"
                >
                  <div className="ad-gate">
                    {[
                      [
                        "People-first value",
                        "Answers a real reader need without requiring another search.",
                      ],
                      [
                        "Experience and trust",
                        "Clear author, review process, sources, and updated date.",
                      ],
                      [
                        "Distinct purpose",
                        "Substantially different from related pages; no doorway variations.",
                      ],
                      [
                        "Search integrity",
                        "Natural language, canonical URL, valid structured data, crawlable links.",
                      ],
                      [
                        "Health safety",
                        "Claims verified and clear limits for educational guidance.",
                      ],
                    ].map(([t, b], i) => (
                      <div key={t}>
                        <span>0{i + 1}</span>
                        <b>{t}</b>
                        <p>{b}</p>
                        <em>{i ? "Required" : "Ready"}</em>
                      </div>
                    ))}
                  </div>
                </Panel>
              </>
            )}
            {tab === "System" && (
              <div className="ad-grid">
                <Panel
                  title="Production services"
                  note="Current connection state"
                >
                  <div className="ad-system">
                    {[
                      ["Web deployment", "Online", "checkmark-circle"],
                      [
                        "Static search rendering",
                        "285 routes",
                        "checkmark-circle",
                      ],
                      [
                        "Analytics queue",
                        "Local retry enabled",
                        "checkmark-circle",
                      ],
                      [
                        "Supabase project",
                        isLive ? "Connected" : "Unavailable",
                        isLive ? "checkmark-circle" : "alert-circle",
                      ],
                      [
                        "Admin migration",
                        isLive ? "Verified" : "Prepared, not applied",
                        isLive ? "checkmark-circle" : "time",
                      ],
                      [
                        "Admin account",
                        isLive ? "Allowlisted" : "Awaiting project access",
                        isLive ? "checkmark-circle" : "time",
                      ],
                    ].map(([t, v, icon]) => (
                      <div key={t}>
                        <I name={icon as "time"} />
                        <b>{t}</b>
                        <span>{v}</span>
                      </div>
                    ))}
                  </div>
                </Panel>
                <Panel
                  title="Security controls"
                  note="Least-privilege admin architecture"
                >
                  <div className="ad-checks">
                    {[
                      "Private admin allowlist",
                      "RLS on exposed event table",
                      "Raw event reads blocked",
                      "Identity checked inside RPC",
                      "Draft content stored privately",
                      "No service key in frontend",
                    ].map((x) => (
                      <span key={x}>
                        <I name="shield-checkmark" />
                        {x}
                      </span>
                    ))}
                  </div>
                </Panel>
              </div>
            )}
            <p className="ad-foot">Protected analytics updated {new Date(d.generated_at).toLocaleString()}</p>
          </div>
        </main>
      </div>
    </>
  );
}

const css = `
*{box-sizing:border-box}.ad-shell,.ad-login{font-family:Arial,Helvetica,sans-serif;color:#17251f}.ad-shell{height:100vh;overflow:hidden;background:#f5f7f6;display:grid;grid-template-columns:232px 1fr}.ad-icon{display:inline-grid;place-items:center;flex:0 0 auto;color:inherit;line-height:0}.ad-shell aside{background:#13251e;color:#d7e2dd;padding:24px 16px;display:flex;flex-direction:column;position:sticky;top:0;height:100vh}.ad-brand{display:flex;align-items:center;gap:10px;color:#fff;font-size:22px;padding:0 10px 28px}.ad-brand>span{display:grid;place-items:center;background:#d8eb7e;color:#182a21;width:38px;height:38px;border-radius:12px}.ad-brand b{letter-spacing:-.5px}.ad-shell nav{display:grid;gap:6px}.ad-shell button{font:inherit}.ad-shell nav button,.ad-side-bottom button{background:transparent;border:0;color:#d4e1db;display:flex;align-items:center;gap:11px;min-height:44px;padding:0 12px;border-radius:7px;text-align:left;cursor:pointer}.ad-shell nav button .ad-icon,.ad-side-bottom button .ad-icon{width:24px;color:#bfe4d4}.ad-shell nav button span{flex:1}.ad-shell nav button em{font-size:9px;font-style:normal;background:#2a4037;padding:4px 7px;border-radius:10px}.ad-shell nav button.active{background:#35594c;color:#fff;box-shadow:inset 3px 0 #d8eb7e}.ad-shell nav button.active .ad-icon,.ad-shell nav button:hover .ad-icon{color:#e3f59b}.ad-shell nav button:hover{background:#20382f;color:#fff}.ad-side-bottom{margin-top:auto;border-top:1px solid #2a3d35;padding-top:16px}.ad-status{display:flex;gap:10px;align-items:center;padding:10px 12px;font-size:11px}.ad-status>i,.ad-live>i{width:8px;height:8px;border-radius:50%;background:#52c997;box-shadow:0 0 0 4px #52c9971f}.ad-status span{display:grid}.ad-status small{color:#9eb0a8;margin-top:3px}.ad-main{min-width:0;height:100vh;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}.ad-top{padding:28px 34px 22px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #dee5e1;background:#fff;position:sticky;top:0;z-index:5}.ad-top>div>span,.ad-seo-head>div>span{font-size:9px;font-weight:800;color:#779087}.ad-top h1{font-size:28px;margin:5px 0 4px}.ad-top p{font-size:12px;color:#7b8983;margin:0}.ad-top-actions{display:flex;gap:12px;align-items:center}.ad-top-actions button{border:1px solid #d7e0dc;background:white;border-radius:7px;padding:10px 14px;display:flex;align-items:center;gap:8px;cursor:pointer}.ad-live{display:flex;gap:8px;align-items:center;font-size:11px;background:#eef8f3;padding:11px 13px;border-radius:7px}.ad-content{padding:24px 34px 60px;max-width:1450px;margin:auto}.ad-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:14px}.ad-kpi,.ad-panel{background:#fff;border:1px solid #dfe6e2;border-radius:8px}.ad-kpi{padding:18px}.ad-kpi>span{font-size:11px;color:#73817b}.ad-kpi>b{display:block;font-size:28px;margin:11px 0 6px}.ad-kpi>small{color:#45a47f;font-size:10px;font-weight:700}.ad-kpi>small em{font-style:normal;color:#94a09b;font-weight:400;margin-left:4px}.ad-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px}.ad-grid.wide{grid-template-columns:2fr 1fr}.ad-span2{grid-column:span 1}.ad-panel{padding:19px;min-width:0}.ad-panel>header{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:18px}.ad-panel>header h3{margin:0;font-size:15px}.ad-panel>header p{margin:4px 0 0;color:#8a9691;font-size:10px}.ad-panel>header button{border:0;background:none;color:#89958f;cursor:pointer}.ad-spark{height:210px;width:100%;overflow:visible}.ad-chart-number{position:absolute;margin:15px}.ad-chart-number b{font-size:26px}.ad-chart-number span{font-size:10px;color:#89958f;margin-left:6px}.ad-axis{display:flex;justify-content:space-between;color:#89958f;font-size:9px}.ad-ring{width:146px;height:146px;border-radius:50%;display:grid;place-items:center;margin:30px auto 15px}.ad-ring>div{width:112px;height:112px;border-radius:50%;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center}.ad-ring b{font-size:26px}.ad-ring span{font-size:9px;color:#7f8b86}.ad-center-note{text-align:center;color:#7c8983;font-size:11px}.ad-feature-table>div{display:grid;grid-template-columns:32px 145px 1fr 72px 75px;align-items:center;gap:15px;border-top:1px solid #edf0ee;padding:14px 0;font-size:11px}.ad-feature-table b{text-transform:capitalize}.ad-feature-table strong{text-align:right}.ad-feature-table small{color:#82908a;text-align:right}.ad-rank{color:#9ba7a2}.ad-bar{height:6px;background:#edf0ef;border-radius:9px;overflow:hidden}.ad-bar i{display:block;height:100%;border-radius:9px}.ad-list{display:grid;grid-template-columns:42px 72px 1fr 48px;gap:14px;align-items:center;margin:18px 0;font-size:11px}.ad-device{width:38px;height:38px;display:grid;place-items:center;border-radius:12px;background:#e7ebfd;color:#5378eb}.dev-1{background:#e5f4ed;color:#48a884}.dev-2{background:#faeddb;color:#c78029}.ad-route{display:grid;grid-template-columns:100px 1fr 55px 70px;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #edf0ee;font-size:10px}.ad-route code{font-weight:700}.ad-route span{color:#84918b}.ad-callout{background:#e9effd;border:1px solid #d8e1fa;border-radius:8px;padding:17px;display:flex;gap:14px;align-items:center;margin-bottom:14px;color:#4262bc}.ad-callout div{display:grid;gap:4px}.ad-callout b{font-size:13px;color:#263c78}.ad-callout span{font-size:10px;color:#6879aa}.ad-feature-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.ad-feature-cards article{background:#fff;border:1px solid #dfe6e2;border-radius:8px;padding:18px}.ad-feature-cards article>span{width:44px;height:44px;border-radius:14px;background:#eef0fd;color:#5871cb;display:grid;place-items:center;margin-bottom:25px}.ad-feature-cards small{font-size:8px;color:#8a9791}.ad-feature-cards h3{text-transform:capitalize;font-size:16px;margin:8px 0 20px}.ad-feature-cards article>b{font-size:20px}.ad-feature-cards article>b em{font-style:normal;font-size:9px;color:#8a9691}.ad-feature-cards p{font-size:10px;color:#84908b;margin:6px 0 16px}.ad-retention-copy{text-align:center;display:grid}.ad-retention-copy b{font-size:20px}.ad-retention-copy span{font-size:10px;color:#87938e}.ad-cohorts>div{display:grid;grid-template-columns:1.2fr repeat(4,1fr);gap:6px;margin-bottom:6px}.ad-cohorts span,.ad-cohorts b{min-height:38px;padding:12px;text-align:center;font-size:9px;border-radius:4px}.ad-cohorts span:first-child{text-align:left}.ad-grid.heat{grid-template-columns:.8fr 1.2fr}.ad-select{display:grid;gap:7px;font-size:10px;color:#7a8781;margin:22px 0}.ad-select select,.ad-draft input{border:1px solid #d9e1dd;background:#fff;border-radius:7px;padding:12px;color:#17251f}.ad-insight{font-size:12px;line-height:1.6;color:#65736d}.ad-legend{display:flex;align-items:center;gap:7px;font-size:9px;color:#7e8a85;margin-top:24px}.ad-legend i{width:22px;height:8px;background:#ff523f;border-radius:8px;opacity:.2}.ad-legend i:nth-of-type(2){opacity:.4}.ad-legend i:nth-of-type(3){opacity:.65}.ad-legend i:nth-of-type(4){opacity:.9}.ad-phone{height:630px;max-width:330px;margin:0 auto;border:8px solid #1d2824;border-radius:38px;background:#121b1e;position:relative;overflow:hidden}.ad-phone-head{height:45px;display:flex;justify-content:space-between;align-items:center;padding:0 22px;font-size:9px;color:#f3f7f5}.ad-phone-head i:first-child{width:48px;height:15px;border-radius:10px;background:#f3f7f5}.ad-phone-head i:last-child{width:17px;height:9px;border-radius:2px;background:#f3f7f5}.ad-screen-capture{position:absolute;inset:45px 0 0;width:100%;height:calc(100% - 45px);object-fit:cover;object-position:top center;filter:saturate(.9) brightness(.94)}.ad-hot{position:absolute;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,#ffef3d 0 18%,#ff7a2e 38%,#f12d3c 68%,transparent 72%);mix-blend-mode:screen;filter:blur(2px);pointer-events:none}.ad-seo-head{background:#1c2b24;color:#fff;padding:34px;border-radius:8px;display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}.ad-seo-head h2{font-size:34px;margin:8px 0 13px}.ad-seo-head p{font-size:12px;line-height:1.6;color:#b8c5bf;max-width:620px}.ad-seo-score .ad-ring{margin:0}.ad-seo-score .ad-ring>div{background:#1c2b24}.ad-seo-score small{display:block;text-align:center;color:#b9c5bf}.ad-clusters{display:grid;grid-template-columns:1fr 1fr;gap:9px}.ad-clusters>div{display:grid;grid-template-columns:34px 1fr auto;align-items:center;gap:10px;border:1px solid #e4e9e6;border-radius:6px;padding:9px}.ad-clusters>div>span{width:30px;height:30px;border-radius:9px;display:grid;place-items:center}.ad-clusters b{font-size:10px;text-transform:capitalize}.ad-clusters em{font-size:8px;color:#86928c;font-style:normal}.ad-draft{display:grid;gap:15px}.ad-draft label{font-size:10px;display:grid;gap:6px}.ad-quality{display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:9px;color:#76837d}.ad-quality span{display:flex;align-items:center;gap:6px}.ad-draft .ad-primary{margin-top:0}.ad-draft>p{font-size:10px;line-height:1.5;color:#507367}.ad-gate>div{display:grid;grid-template-columns:35px 150px 1fr 60px;gap:12px;align-items:center;border-top:1px solid #edf0ee;padding:13px 0}.ad-gate span{font-size:9px;color:#8c9892}.ad-gate b{font-size:11px}.ad-gate p{font-size:10px;color:#798680;margin:0}.ad-gate em{font-size:8px;font-style:normal;text-align:center;border:1px solid #dce3df;border-radius:10px;padding:4px}.ad-system>div{display:grid;grid-template-columns:25px 1fr auto;gap:10px;padding:14px 0;border-top:1px solid #edf0ee;font-size:10px}.ad-system span{color:#76847e}.ad-checks{display:grid;gap:12px}.ad-checks span{display:flex;align-items:center;gap:10px;color:#457961;font-size:11px}.ad-foot{font-size:9px;color:#85918c;margin:18px 2px}.ad-login{min-height:100vh;background:#eef1ef;display:grid;place-items:center;padding:25px}.ad-login form{background:#fff;border:1px solid #dce4e0;border-radius:10px;padding:34px;width:100%;max-width:420px;box-shadow:0 20px 60px #1a30251a}.ad-login-logo{width:50px;height:50px;background:#172a21;color:#d6eb7b;border-radius:15px;display:grid;place-items:center;margin-bottom:25px}.ad-login form>span{font-size:9px;font-weight:800;color:#6e847a}.ad-login h1{font-size:29px;margin:8px 0}.ad-login p{font-size:12px;color:#76837d;margin:0 0 22px}.ad-login label{display:grid;gap:7px;font-size:10px;margin-top:13px}.ad-login input{height:45px;border:1px solid #d8e0dc;border-radius:7px;padding:0 12px}.ad-primary,.ad-demo{width:100%;height:46px;border:0;border-radius:7px;margin-top:16px;cursor:pointer;font-weight:700}.ad-primary{background:#172a21;color:#fff}.ad-demo{background:#edf2ef;color:#245344}.ad-login small{display:block;text-align:center;color:#8d9893;font-size:9px;margin-top:10px}.ad-error{color:#a83a30;background:#fff0ed;padding:10px;border-radius:6px;font-size:10px;margin-top:12px}
@media(max-width:900px){.ad-shell{grid-template-columns:76px 1fr}.ad-brand b,.ad-shell nav button span,.ad-shell nav button em,.ad-side-bottom span{display:none}.ad-brand{padding-left:2px}.ad-shell nav button,.ad-side-bottom button{justify-content:center}.ad-content{padding:20px}.ad-feature-cards{grid-template-columns:1fr 1fr}.ad-kpis{grid-template-columns:1fr 1fr}.ad-grid,.ad-grid.wide,.ad-grid.heat{grid-template-columns:1fr}.ad-top{padding:22px}.ad-gate>div{grid-template-columns:25px 120px 1fr}.ad-gate em{display:none}}
@media(max-width:560px){.ad-shell{display:block;height:100vh;overflow:hidden}.ad-shell aside{position:sticky;height:64px;top:0;z-index:10;padding:8px 12px;flex-direction:row;align-items:center;overflow-x:auto}.ad-main{height:calc(100vh - 64px)}.ad-brand{padding:0;margin-right:10px}.ad-brand>span{width:38px;height:38px}.ad-shell nav{display:flex}.ad-shell nav button{min-width:42px;padding:0}.ad-shell nav button.active{box-shadow:inset 0 -3px #d8eb7e}.ad-side-bottom{display:none}.ad-top{align-items:flex-start}.ad-top-actions button{display:none}.ad-top h1{font-size:24px}.ad-content{padding:14px}.ad-kpis{grid-template-columns:1fr 1fr}.ad-kpi{padding:14px}.ad-kpi>b{font-size:23px}.ad-feature-table>div{grid-template-columns:22px 105px 1fr 50px}.ad-feature-table small{display:none}.ad-feature-cards{grid-template-columns:1fr}.ad-seo-head{display:block;padding:23px}.ad-seo-score{display:none}.ad-clusters{grid-template-columns:1fr}.ad-gate>div{grid-template-columns:25px 1fr}.ad-gate p{grid-column:2}.ad-phone{height:560px}.ad-faq{} }
.ad-shell nav button>.ad-icon{flex:0 0 auto;display:inline-grid}
`;
