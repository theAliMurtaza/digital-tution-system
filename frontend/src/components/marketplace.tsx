"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  MapPin,
  ShieldCheck,
  Bookmark,
  Sparkles,
  CheckCircle2,
  BookOpen,
  Clock3,
} from "lucide-react";
import { api, post, Listing, User } from "@/lib/api";
import { pkr } from "@/lib/utils";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import {
  Badge,
  ErrorBox,
  Loading,
  Empty,
  TuitionCard,
  Field,
  Avatar,
} from "./shared";
export function Marketplace({
  saved = false,
  recommended = false,
}: {
  saved?: boolean;
  recommended?: boolean;
}) {
  const [items, setItems] = useState<Listing[]>([]);
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [sort, setSort] = useState(recommended ? "match" : "newest");
  const [curriculum, setCurriculum] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [matches, setMatches] = useState<Record<string, number>>({});
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      api(
        saved
          ? "/me/saved"
          : `${recommended ? "/recommendations" : "/listings"}?${new URLSearchParams({ q, city, sort, curriculum, page: String(page) })}`,
        { signal: controller.signal },
      )
        .then((d) => {
          setItems(d.items);
          setTotal(d.total ?? d.items.length);
          if (recommended) {
            setMatches(
              Object.fromEntries(
                d.items.map((l: any) => [l.id, l.match.score]),
              ),
            );
          }
        })
        .catch((e) => {
          if (e.name !== "AbortError") setError(e.message);
        })
        .finally(() => setLoading(false));
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, city, sort, curriculum, page, saved, recommended]);
  return (
    <>
      <div className="toolbar">
        <label className="search-box">
          <span className="sr-only">Search tuitions</span>
          <Search />
          <input
            className="input"
            placeholder="Search subjects, DHA, or F-7…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <div className="row wrap">
          <select
            className="select"
            aria-label="Curriculum"
            style={{ width: 150 }}
            value={curriculum}
            onChange={(e) => {
              setCurriculum(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All curricula</option>
            {["O-Level", "A-Level", "IGCSE", "FSc", "Matric"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            className="select"
            aria-label="Sort opportunities"
            style={{ width: 160 }}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            {recommended && <option value="match">Best match</option>}
            <option value="newest">Newest first</option>
            <option value="fee">Highest fee</option>
          </select>
        </div>
      </div>
      <div className="row between wrap" style={{ marginBottom: 22 }}>
        <div className="tabs" style={{ width: "auto" }}>
          {["", "Lahore", "Islamabad"].map((c) => (
            <button
              key={c}
              className={`tab ${city === c ? "active" : ""}`}
              onClick={() => {
                setCity(c);
                setPage(1);
              }}
            >
              {c || "All cities"}
            </button>
          ))}
        </div>
        <span className="tiny">{total} opportunities</span>
      </div>
      <ErrorBox message={error} />
      {notice && (
        <div className="success-box" style={{ marginBottom: 20 }}>
          {notice}
        </div>
      )}
      {loading ? (
        <Loading />
      ) : items.length ? (
        <div className="grid-3">
          {[...items]
            .sort((a, b) =>
              recommended && sort === "match"
                ? (matches[b.id] || 0) - (matches[a.id] || 0)
                : 0,
            )
            .filter(
              (l) =>
                !saved ||
                ((!city || l.city === city) &&
                  `${l.title} ${l.area}`
                    .toLowerCase()
                    .includes(q.toLowerCase())),
            )
            .map((l) => (
              <TuitionCard
                key={l.id}
                listing={l}
                match={matches[l.id]}
                onSave={async () => {
                  try {
                    const r = await post(`/listings/${l.id}/save`);
                    setNotice(
                      r.saved
                        ? "Tuition saved to your list."
                        : "Tuition removed from saved listings.",
                    );
                    if (saved) setItems(items.filter((i) => i.id !== l.id));
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              />
            ))}
        </div>
      ) : (
        <Empty
          title={saved ? "Your shortlist starts here" : "No matching tuitions"}
          text={
            saved
              ? "Save opportunities to compare them and apply when you’re ready."
              : "Try a different subject or city, or clear your filters."
          }
        />
      )}
      <div className="pagination">
        <span>
          Page {page} of {Math.max(1, Math.ceil(total / 12))}
        </span>
        <div className="row">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page * 12 >= total}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </>
  );
}
export function ListingDetail({ id }: { id: string }) {
  const router = useRouter();
  const [listing, setListing] = useState<Listing | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [match, setMatch] = useState<any>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api(`/listings/${id}`)
      .then(setListing)
      .catch((e) => setError(e.message));
    api<User>("/me")
      .then((u) => {
        setUser(u);
        if (u.role === "tutor") {
          api(`/matches/${id}`)
            .then(setMatch)
            .catch(() => {});
          api("/me/applications").then((d) => {
            const app = d.items.find((a: any) => a.listing.id === id);
            if (app) setStatus("applied");
          });
        }
      })
      .catch(() => {});
  }, [id]);
  if (!listing) return error ? <ErrorBox message={error} /> : <Loading />;
  const l = listing;
  return (
    <>
      <div className="row between wrap" style={{ marginBottom: 22 }}>
        <Link
          className="text-link"
          href={user ? "/portal/explore" : "/opportunities"}
        >
          Back to opportunities
        </Link>
        <Badge tone="green">Open for applications</Badge>
      </div>
      <div className="detail-layout">
        <div className="detail-main">
          <article className="card detail-header">
            <div className="row between">
              <Badge tone="gray">Ref #{l.reference}</Badge>
              <span className="tiny">Reviewed by TutorConnect PK</span>
            </div>
            <h1>{l.title}</h1>
            <div className="row wrap">
              <p className="meta">
                <MapPin size={16} color="#5145ed" />
                {l.area}, {l.city} (approximate area)
              </p>
              <p className="meta">
                <BookOpen size={16} color="#5145ed" />
                {l.mode}
              </p>
            </div>
          </article>
          <article className="card">
            <h2>Tuition specifications</h2>
            <div className="spec-grid">
              {[
                [
                  "Education level & curriculum",
                  `${l.grade} · ${l.curriculum}`,
                ],
                ["Subjects required", l.subjects.join(", ")],
                ["Preferred teaching schedule", l.schedule],
                [
                  "Sessions per week",
                  `${l.days.length} sessions · ${l.days.join(", ")}`,
                ],
              ].map(([k, v]) => (
                <div className="spec-box" key={k}>
                  <small>{k}</small>
                  <p>{v}</p>
                </div>
              ))}
            </div>
            <hr />
            <h3>Tutor requirements</h3>
            <p className="muted" style={{ marginTop: 10 }}>
              {l.requirements ||
                "Reviewed identity and qualifications, relevant subject experience, and reliable availability."}
            </p>
            <hr />
            <h3>A clear start for everyone</h3>
            <p className="muted" style={{ marginTop: 10 }}>
              Your coordinator will arrange a demo and confirm the schedule
              before a placement begins. Applying or attending a demo creates no
              payment obligation.
            </p>
          </article>
          {match && (
            <article className="card">
              <div className="row between wrap">
                <h2 className="row">
                  <Sparkles size={22} color="#5145ed" />
                  Match analysis
                </h2>
                <Badge tone="green">{match.score}% compatibility</Badge>
              </div>
              <div className="spec-grid">
                {Object.entries(match.factors).map(([k, v]: any) => (
                  <div key={k}>
                    <div className="row between tiny">
                      <span>{k}</span>
                      <span>{v === null ? "Not available" : `${v}%`}</span>
                    </div>
                    <div className="progress-track">
                      <span style={{ width: `${v || 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="tiny">{match.explanation}</p>
            </article>
          )}
          <article className="card">
            <div className="row between">
              <h2>Approximate location</h2>
              <Badge tone="gray">Address protected</Badge>
            </div>
            <div className="map-placeholder">
              <span className="map-pin">
                <MapPin size={21} />
              </span>
              <strong>
                {l.area}, {l.city}
              </strong>
              <span className="tiny">
                Exact address shared only after authorized placement.
              </span>
            </div>
          </article>
        </div>
        <aside className="card detail-sidebar">
          <p className="tiny">Monthly tuition fee</p>
          <div className="amount-big">
            {pkr(l.fee)}
            <span className="muted">/mo</span>
          </div>
          <hr />
          <div className="money-breakdown">
            <span>One-time first-month commission</span>
            <strong>{pkr(Number(l.fee) / 2)}</strong>
          </div>
          <div className="money-breakdown green">
            <span>Estimated first month retained</span>
            <strong>{pkr(Number(l.fee) / 2)}</strong>
          </div>
          <p className="tiny" style={{ marginTop: 13 }}>
            Before travel or other expenses. Keep 100% of your tuition fee from
            month two onward.
          </p>
          <ErrorBox message={error} />
          {status === "applied" ? (
            <div className="success-box" style={{ marginTop: 17 }}>
              <CheckCircle2 size={18} /> Your application has been submitted.
            </div>
          ) : (
            <Button
              className="full"
              onClick={() => {
                if (!user) router.push("/auth/sign-in");
                else if (user.role !== "tutor")
                  setError("Sign in with a tutor account to apply.");
                else if (user.approval !== "approved")
                  setError(
                    "Complete verification in My Profile before applying.",
                  );
                else setOpen(true);
              }}
            >
              Apply now
            </Button>
          )}
          <Button
            variant="outline"
            className="full"
            onClick={async () => {
              if (!user) {
                router.push("/auth/sign-in");
                return;
              }
              try {
                const r = await post(`/listings/${id}/save`);
                setStatus(r.saved ? "saved" : "");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <Bookmark size={16} />
            {status === "saved" ? "Saved to your list" : "Save tuition"}
          </Button>
          <hr />
          <p className="tiny">
            <strong>Commission policy:</strong> The amount above illustrates the
            default 50% policy. Final agreed fee and policy are shown in your
            offer. Payment is due only after confirmed start.
          </p>
        </aside>
      </div>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Make a great first impression"
        description={`Apply for ${l.title} in ${l.area}.`}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const f = new FormData(e.currentTarget);
            try {
              await post(`/listings/${id}/applications`, {
                note: f.get("note"),
              });
              setStatus("applied");
              setOpen(false);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Relevant experience (optional)">
            <textarea
              name="note"
              placeholder="Share your experience with these subjects and your availability."
              maxLength={2000}
            />
          </Field>
          <div className="info-box purple">
            No payment is required to apply. The agency will review your
            application and share the next steps.
          </div>
          <ErrorBox message={error} />
          <Button disabled={busy} type="submit">
            {busy ? "Submitting…" : "Submit application"}
          </Button>
        </form>
      </Dialog>
    </>
  );
}
export function TutorDirectory() {
  const [items, setItems] = useState<any[]>([]);
  const [city, setCity] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    api(`/tutors?city=${city}`)
      .then((d) => setItems(d.items))
      .catch((e) => setError(e.message));
  }, [city]);
  return (
    <>
      <div className="toolbar">
        <p className="muted">Reviewed credentials. A personal approach.</p>
        <select
          className="select"
          aria-label="Filter tutors by city"
          style={{ width: 200 }}
          value={city}
          onChange={(e) => setCity(e.target.value)}
        >
          <option value="">All cities</option>
          <option>Lahore</option>
          <option>Islamabad</option>
        </select>
      </div>
      <ErrorBox message={error} />
      <div className="grid-3">
        {items.map((t) => (
          <article className="card stack" key={t.id}>
            <div className="row">
              <Avatar name={t.name} large />
              <div>
                <h3>{t.name}</h3>
                <p className="muted">{t.profile.education}</p>
              </div>
            </div>
            <Badge tone="green">
              <ShieldCheck size={13} />
              Identity & credentials reviewed
            </Badge>
            <p className="muted">{t.profile.bio}</p>
            <div className="row wrap">
              {t.profile.subjects?.map((s: string) => (
                <Badge tone="gray" key={s}>
                  {s}
                </Badge>
              ))}
            </div>
            <p className="meta">
              <MapPin size={16} />
              {t.city} · {t.profile.experience} years of experience
            </p>
            <Button variant="outline" asChild>
              <Link href="/auth/register?role=parent">Request a tutor</Link>
            </Button>
          </article>
        ))}
      </div>
      {!items.length && <Empty title="No tutors in this city yet" />}
    </>
  );
}
