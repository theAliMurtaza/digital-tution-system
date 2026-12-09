"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarDays,
  Wallet,
  ShieldCheck,
  Sparkles,
  ClipboardList,
  Plus,
  MapPin,
  CheckCircle2,
} from "lucide-react";
import { api, Listing, staffRoles, opsRoles } from "@/lib/api";
import { pkr, date } from "@/lib/utils";
import { usePortal } from "./portal-shell";
import { Button } from "./ui/button";
import {
  Stat,
  SectionTitle,
  TuitionCard,
  Badge,
  Status,
  Loading,
  ErrorBox,
  Empty,
  Avatar,
} from "./shared";
export function Dashboard() {
  const { user } = usePortal();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [city, setCity] = useState("");
  const [q, setQ] = useState("");
  const staff = staffRoles.includes(user.role);
  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        if (user.role === "tutor") {
          const [listings, applications, assignments, commissions, demos] =
            await Promise.all([
              api("/recommendations?limit=3"),
              api("/applications"),
              api("/assignments"),
              api("/commissions"),
              api("/demos"),
            ]);
          if (active)
            setData({
              listings: listings.items,
              recommendationsTotal: listings.total,
              applications: applications.items,
              assignments: assignments.items,
              commissions: commissions.items,
              demos: demos.items,
              matches: Object.fromEntries(
                listings.items.map((l: any) => [l.id, l.match.score]),
              ),
            });
        } else if (user.role === "parent") {
          const [requests, applications, assignments, demos] =
            await Promise.all([
              api("/requests"),
              api("/applications"),
              api("/assignments"),
              api("/demos"),
            ]);
          if (active)
            setData({
              requests: requests.items,
              applications: applications.items,
              assignments: assignments.items,
              demos: demos.items,
            });
        } else if (user.role === "verification") {
          const [documents, users] = await Promise.all([
            api("/documents"),
            api("/admin/users?role=tutor"),
          ]);
          if (active)
            setData({ documents: documents.items, users: users.items });
        } else {
          const [reports, requests] = await Promise.all([
            api("/admin/reports" + (city ? "?city=" + city : "")),
            opsRoles.includes(user.role)
              ? api("/requests")
              : Promise.resolve({ items: [] }),
          ]);
          if (active) setData({ reports, requests: requests.items });
        }
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    };
    fetchData();
    return () => {
      active = false;
    };
  }, [user.role, city]);
  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;
  const activeAssignments =
    data.assignments?.filter((a: any) => a.status === "active") || [];
  const upcomingDemos = (data.demos || [])
    .filter(
      (d: any) =>
        d.status === "scheduled" &&
        new Date(d.starts_at).getTime() >= Date.now(),
    )
    .sort(
      (a: any, b: any) =>
        new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
    );
  const dues =
    data.commissions?.reduce((s: number, c: any) => s + Number(c.balance), 0) ||
    0;
  if (staff) {
    const r = data.reports || {};
    return (
      <>
        <div className="page-heading">
          <div>
            <h1>
              {user.role === "verification"
                ? "Verification overview"
                : "Operations overview"}
            </h1>
            <p>
              {city || "Lahore & Islamabad"} ·{" "}
              {new Intl.DateTimeFormat("en-PK", {
                weekday: "long",
                day: "numeric",
                month: "short",
                year: "numeric",
                timeZone: "Asia/Karachi",
              }).format(new Date())}
            </p>
          </div>
          {opsRoles.includes(user.role) && (
            <Button asChild>
              <Link href="/portal/requests/new">
                <Plus size={18} />
                Publish tuition
              </Link>
            </Button>
          )}
        </div>
        <div className="toolbar">
          <label className="search-box">
            <span className="sr-only">Search priority requests</span>
            <input
              className="input"
              placeholder="Search subjects, DHA, or F-7…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ paddingLeft: 14 }}
            />
          </label>
          <div className="tabs" style={{ width: "auto" }}>
            {["", "Lahore", "Islamabad"].map((c) => (
              <button
                className={`tab ${city === c ? "active" : ""}`}
                key={c}
                onClick={() => setCity(c)}
              >
                {c || "All cities"}
              </button>
            ))}
          </div>
        </div>
        <div className="stats-grid">
          {user.role === "verification" ? (
            <>
              <Stat
                label="Tutor profiles"
                value={data.users.length}
                icon={BookOpen}
              />
              <Stat
                label="Awaiting review"
                value={
                  data.documents.filter((d: any) => d.status === "pending")
                    .length
                }
                icon={ShieldCheck}
              />
              <Stat
                label="Approved tutors"
                value={
                  data.users.filter((u: any) => u.approval === "approved")
                    .length
                }
                icon={CheckCircle2}
              />
              <Stat
                label="Documents reviewed"
                value={
                  data.documents.filter((d: any) => d.status !== "pending")
                    .length
                }
                icon={ClipboardList}
              />
            </>
          ) : (
            <>
              <Stat
                label="Active tuitions"
                value={r.active_assignments}
                icon={BookOpen}
              />
              <Stat
                label="Open opportunities"
                value={r.open_listings}
                icon={CalendarDays}
              />
              <Stat
                label="Commission collected"
                value={pkr(r.collected)}
                icon={Wallet}
              />
              <Stat
                label="Requests to review"
                value={r.review_requests}
                icon={ShieldCheck}
              />
            </>
          )}
        </div>
        <SectionTitle
          title={
            user.role === "verification"
              ? "Ready for your review"
              : "Priority action queue"
          }
          text="The next steps that keep your placements moving."
          action={
            <Link
              className="text-link"
              href={
                user.role === "verification"
                  ? "/portal/verification"
                  : "/portal/requests"
              }
            >
              View all
            </Link>
          }
        />
        {user.role === "verification" ? (
          <div className="card">
            {data.documents.slice(0, 5).map((d: any) => (
              <div className="list-row" key={d.id}>
                <div>
                  <h3>{d.owner_name}</h3>
                  <p>
                    {d.kind} · {d.filename}
                  </p>
                </div>
                <Status value={d.status} />
              </div>
            ))}
          </div>
        ) : data.requests.length ? (
          <div className="grid-3">
            {data.requests
              .filter(
                (r: Listing) =>
                  (!city || r.city === city) &&
                  `${r.title} ${r.area}`
                    .toLowerCase()
                    .includes(q.toLowerCase()),
              )
              .slice(0, 6)
              .map((l: Listing) => (
                <article className="card tuition-card" key={l.id}>
                  <div className="row between">
                    <h3>{l.title}</h3>
                    <Status value={l.status} />
                  </div>
                  <p className="meta">
                    {l.area}, {l.city} · {l.days.length} days/week
                  </p>
                  <div className="info-box">
                    <span className="tiny">
                      {l.status === "review"
                        ? "Awaiting agency review"
                        : "Ready for the next step"}
                    </span>
                    <p className="muted" style={{ marginTop: 7 }}>
                      {l.status === "review"
                        ? "Check requirements and consent before publishing."
                        : "Review compatible tutors and coordinate a demo."}
                    </p>
                  </div>
                  <div className="row between">
                    <span className="price">{pkr(l.fee)}/mo</span>
                    <span className="tiny">{l.curriculum}</span>
                  </div>
                  <div className="card-footer">
                    <Button className="full" asChild>
                      <Link
                        href={
                          l.status === "review"
                            ? "/portal/requests"
                            : "/portal/matching"
                        }
                      >
                        {l.status === "review"
                          ? "Review request"
                          : "Find a tutor"}
                      </Link>
                    </Button>
                  </div>
                </article>
              ))}
          </div>
        ) : (
          <div className="card">
            <h3>Finance workspace</h3>
            <p className="muted" style={{ margin: "10px 0 20px" }}>
              Review payment proofs and reconcile the outstanding balance of{" "}
              {pkr(r.outstanding)}.
            </p>
            <Button asChild>
              <Link href="/portal/commissions">Review commissions</Link>
            </Button>
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <div className="welcome-row">
        <div className="card welcome-card">
          <span className="eyebrow">YOUR LEARNING CONNECTION</span>
          <h1 style={{ marginTop: 10 }}>
            Welcome back, {user.name.split(" ")[0]}!
          </h1>
          <p>
            {user.role === "tutor"
              ? "A little preparation today. A meaningful connection tomorrow."
              : "A little guidance today. A brighter future for your child."}
          </p>
          <div className="row">
            <Badge tone={user.approval === "approved" ? "green" : "amber"}>
              <ShieldCheck size={13} />
              {user.role === "parent"
                ? "Your family’s learning, in one place"
                : user.approval === "approved"
                  ? "Identity & credentials reviewed"
                  : "Complete your profile for verification"}
            </Badge>
            {user.role === "tutor" && (
              <Link
                className="text-link"
                style={{ fontSize: 12 }}
                href="/portal/profile"
              >
                Update availability
              </Link>
            )}
          </div>
        </div>
        <div className="card profile-progress">
          <div className="row between">
            <strong>
              {user.role === "tutor"
                ? "Your profile, your first impression"
                : "Ready for your next connection?"}
            </strong>
            {user.role === "tutor" && (
              <span className="tiny">
                {Math.round((Object.keys(user.profile).length / 14) * 100) > 100
                  ? 100
                  : Math.round((Object.keys(user.profile).length / 14) * 100)}
                %
              </span>
            )}
          </div>
          <div className="progress-track">
            <span
              style={{
                width:
                  user.role === "tutor"
                    ? `${Math.min(100, (Object.keys(user.profile).length / 14) * 100)}%`
                    : "100%",
              }}
            />
          </div>
          <p>
            {user.role === "tutor"
              ? "Keep your availability and qualifications up to date to help us find your next match."
              : "Tell us what your child needs. We’ll help you find the right support."}
          </p>
          <Link
            href={
              user.role === "tutor" ? "/portal/profile" : "/portal/requests/new"
            }
            className="text-link"
            style={{ display: "inline-block", marginTop: 15 }}
          >
            {user.role === "tutor"
              ? "Complete your profile"
              : "Request a tutor"}
          </Link>
        </div>
      </div>
      <div className="stats-grid">
        <Stat
          label={
            user.role === "tutor" ? "Eligible opportunities" : "My requests"
          }
          value={
            user.role === "tutor"
              ? data.recommendationsTotal
              : data.requests?.length || 0
          }
          icon={Sparkles}
        />
        <Stat
          label={
            user.role === "tutor"
              ? "Active applications"
              : "Shortlisted candidates"
          }
          value={
            data.applications.filter(
              (a: any) => !["rejected", "withdrawn"].includes(a.status),
            ).length
          }
          icon={ClipboardList}
        />
        <Stat
          label="Active tuitions"
          value={activeAssignments.length}
          icon={BookOpen}
        />
        <Stat
          label={user.role === "tutor" ? "Commission due" : "Upcoming demos"}
          value={user.role === "tutor" ? pkr(dues) : upcomingDemos.length}
          icon={user.role === "tutor" ? Wallet : CalendarDays}
        />
      </div>
      {user.role === "tutor" ? (
        <>
          <SectionTitle
            title="Recommended for you"
            text="Opportunities ranked by subjects, area and your declared availability."
            action={
              <Link className="text-link" href="/portal/recommended">
                Explore all
              </Link>
            }
          />
          <div className="grid-3">
            {data.listings.map((l: Listing) => (
              <TuitionCard listing={l} match={data.matches[l.id]} key={l.id} />
            ))}
          </div>
          {!data.listings.length && (
            <div className="card">
              <Empty
                title="No eligible matches right now"
                text="Keep your subjects and availability up to date. You can still explore open opportunities and discuss your preferences with the agency."
              />
            </div>
          )}
        </>
      ) : (
        <>
          <SectionTitle
            title="Your tuition requests"
            text="Every step, from the first request to the first lesson."
            action={
              <Button asChild size="sm">
                <Link href="/portal/requests/new">
                  <Plus size={16} />
                  New request
                </Link>
              </Button>
            }
          />
          {data.requests.length ? (
            <div className="grid-3">
              {data.requests.slice(0, 3).map((l: Listing) => (
                <article className="card stack" key={l.id}>
                  <div className="row between">
                    <Badge tone="gray">{l.reference}</Badge>
                    <Status value={l.status} />
                  </div>
                  <h3>{l.title}</h3>
                  <p className="meta">
                    <MapPin size={15} />
                    {l.area}, {l.city}
                  </p>
                  <div className="card-footer">
                    <span className="price">{pkr(l.fee)}/mo</span>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/portal/requests">View progress</Link>
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="card">
              <Empty
                title="Let’s find your child’s next tutor"
                text="Share a few details about their learning needs to get started."
                action={
                  <Button asChild>
                    <Link href="/portal/requests/new">Request a tutor</Link>
                  </Button>
                }
              />
            </div>
          )}
        </>
      )}
      <div className="dashboard-bottom">
        <section className="card">
          <SectionTitle
            title={
              user.role === "tutor"
                ? "Application overview"
                : "Your tutor shortlist"
            }
            action={
              <Link
                href={
                  user.role === "tutor"
                    ? "/portal/applications"
                    : "/portal/shortlist"
                }
                className="text-link"
              >
                View all
              </Link>
            }
          />
          {data.applications.length ? (
            data.applications.slice(0, 5).map((a: any) => (
              <div className="list-row" key={a.id}>
                <div>
                  <h3>
                    {a.listing.title} · {a.listing.area}
                  </h3>
                  <p>
                    {user.role === "parent"
                      ? a.tutor.name
                      : pkr(a.listing.fee) + "/mo"}{" "}
                    · {date(a.created_at)}
                  </p>
                </div>
                <Status value={a.status} />
              </div>
            ))
          ) : (
            <Empty
              title="Your next chapter is waiting"
              text="Applications and shortlisted tutors will appear here."
            />
          )}
        </section>
        <div className="stack">
          <section className="card">
            <SectionTitle title="Coming up next" />
            {upcomingDemos.slice(0, 2).map((d: any) => (
              <div className="info-box" key={d.id} style={{ marginBottom: 12 }}>
                <span className="tiny" style={{ color: "#5145ed" }}>
                  {date(d.starts_at, true)}
                </span>
                <h3 style={{ fontSize: 14, margin: "8px 0" }}>
                  {d.listing.title}
                </h3>
                <p className="tiny">
                  {d.listing.area} · {d.tutor.name}
                </p>
              </div>
            ))}
            {!upcomingDemos.length && (
              <p className="muted">
                No demos scheduled. We’ll notify you when there’s an update.
              </p>
            )}
            {user.role === "tutor" && dues > 0 && (
              <div className="info-box amber row between">
                <div>
                  <span className="tiny">Commission due</span>
                  <div className="price">{pkr(dues)}</div>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href="/portal/commissions">View dues</Link>
                </Button>
              </div>
            )}
          </section>
          <section className="card">
            <span className="feature-icon">
              <ShieldCheck size={20} />
            </span>
            <h3>Here to help you move forward.</h3>
            <p className="muted" style={{ marginTop: 10 }}>
              A question about your demo, placement or payment? Your agency team
              is one request away.
            </p>
            <Link
              href="/portal/support"
              className="text-link"
              style={{ display: "inline-block", marginTop: 15 }}
            >
              Contact support
            </Link>
          </section>
        </div>
      </div>
    </>
  );
}
