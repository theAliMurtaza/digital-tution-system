"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  Check,
  MapPin,
  ShieldCheck,
  Sparkles,
  Wallet,
  BookOpen,
} from "lucide-react";
import { PublicNav, PublicFooter } from "@/components/public-nav";
import { Button } from "@/components/ui/button";
import {
  Avatar,
  Badge,
  EducationArt,
  SectionTitle,
  TuitionCard,
  Empty,
} from "@/components/shared";
import { api, Listing } from "@/lib/api";
export default function Home() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [tutors, setTutors] = useState<any[]>([]);
  const [role, setRole] = useState("parents");
  useEffect(() => {
    api("/listings?limit=3")
      .then((d) => setListings(d.items))
      .catch(() => {});
    api("/tutors")
      .then((d) => setTutors(d.items.slice(0, 4)))
      .catch(() => {});
  }, []);
  const steps =
    role === "parents"
      ? [
          [
            "Post your requirement",
            "Tell us the subjects, area and schedule that work for your family.",
          ],
          [
            "Review your shortlist",
            "Meet approved tutors selected for your child’s learning needs.",
          ],
          [
            "Take a 2-day demo",
            "Get to know your tutor before confirming the placement.",
          ],
          [
            "Begin learning",
            "Confirm your schedule with clear fees and agency support.",
          ],
        ]
      : [
          [
            "Create your profile",
            "Share your qualifications, subjects and weekly availability.",
          ],
          [
            "Get verified",
            "Our team reviews your identity and qualification evidence.",
          ],
          [
            "Find your next tuition",
            "Explore suitable opportunities and apply with confidence.",
          ],
          [
            "Teach & grow",
            "Accept clear terms. Keep 100% of your fee from month two.",
          ],
        ];
  return (
    <>
      <PublicNav />
      <main id="main">
        <section className="hero">
          <div className="container">
            <div className="hero-grid">
              <div className="hero-copy">
                <span className="eyebrow">
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 20,
                      background: "#5145ed",
                    }}
                  />{" "}
                  LAHORE & ISLAMABAD
                </span>
                <h1>
                  The right tutor.
                  <br />A brighter <em>future.</em>
                </h1>
                <p>
                  Personal learning starts with the right connection. Find
                  qualified home tutors, thoughtfully matched to your family’s
                  needs.
                </p>
                <div className="hero-actions">
                  <Button asChild>
                    <Link href="/auth/register?role=parent">
                      Find a home tutor
                    </Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href="/auth/register?role=tutor">Become a tutor</Link>
                  </Button>
                </div>
                <div className="trust-line">
                  <ShieldCheck size={17} /> Reviewed credentials <span>·</span>{" "}
                  Clear fees <span>·</span> Human support
                </div>
              </div>
              <div className="hero-visual">
                <EducationArt />
                <div className="floating-check">
                  <BadgeCheck size={18} /> A little guidance. A lasting impact.
                </div>
                <div className="floating-match">
                  <span
                    className="feature-icon"
                    style={{
                      margin: 0,
                      background: "#dcfaeb",
                      color: "#098467",
                    }}
                  >
                    <BookOpen size={22} />
                  </span>
                  <div>
                    <strong>Great learning begins here</strong>
                    <p>Your goals. Your pace. Your tutor.</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="trust-strip">
              {[
                ["2 cities", "Lahore & Islamabad"],
                ["2-day demo", "Find the right fit"],
                ["50% once", "Transparent first-month commission"],
                ["0 recurring", "Agency commission from month two"],
              ].map(([v, l]) => (
                <div className="trust-stat" key={v}>
                  <strong>{v}</strong>
                  <span>{l}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="public-section white-section" id="how-it-works">
          <div className="container">
            <SectionTitle
              title="A better connection, in four simple steps"
              text="From your first request to a confident learning journey."
              action={
                <div className="tabs">
                  <button
                    className={`tab ${role === "parents" ? "active" : ""}`}
                    onClick={() => setRole("parents")}
                  >
                    For parents
                  </button>
                  <button
                    className={`tab ${role === "tutors" ? "active" : ""}`}
                    onClick={() => setRole("tutors")}
                  >
                    For tutors
                  </button>
                </div>
              }
            />
            <div className="grid-4">
              {steps.map(([title, text], i) => (
                <article className="step-card" key={title}>
                  <span>STEP {String(i + 1).padStart(2, "0")}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section className="public-section">
          <div className="container">
            <SectionTitle
              title="Your next teaching opportunity"
              text="Reviewed tuition requests from families in Lahore and Islamabad."
              action={
                <Link className="text-link" href="/opportunities">
                  Browse all tuitions
                </Link>
              }
            />
            {listings.length ? (
              <div className="grid-3">
                {listings.map((l) => (
                  <TuitionCard key={l.id} listing={l} />
                ))}
              </div>
            ) : (
              <Empty
                title="New opportunities are on their way"
                text="Create your tutor profile to be ready for the next match."
              />
            )}
          </div>
        </section>
        <section className="public-section white-section">
          <div className="container">
            <SectionTitle
              title="Meet our verified tutors"
              text="Knowledge, experience and a personal approach to learning."
              action={
                <Link className="text-link" href="/tutors">
                  View all tutors
                </Link>
              }
            />
            <div className="grid-4">
              {tutors.map((t) => (
                <article className="card tutor-card" key={t.id}>
                  <div className="row">
                    <Avatar name={t.name} />
                    <div>
                      <h3>{t.name}</h3>
                      <p>{t.profile.education}</p>
                    </div>
                  </div>
                  <p style={{ marginTop: 16 }}>
                    {t.profile.subjects?.join(" & ")} · {t.profile.experience}{" "}
                    years
                  </p>
                  <p className="row gap-sm">
                    <MapPin size={13} />
                    {t.city} <BadgeCheck size={13} color="#0a9672" />
                  </p>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/auth/register?role=parent">
                      Request a tutor
                    </Link>
                  </Button>
                </article>
              ))}
            </div>
            <p className="tiny" style={{ marginTop: 18 }}>
              Verification covers submitted identity and credentials; it is not
              a background check or a safety guarantee.
            </p>
          </div>
        </section>
        <section className="public-section">
          <div className="container grid-3">
            {[
              [
                Sparkles,
                "Thoughtful matching",
                "We consider subjects, area, availability and experience to help you find a suitable fit.",
              ],
              [
                ShieldCheck,
                "People behind the platform",
                "A dedicated agency team reviews applications, coordinates demos and supports your journey.",
              ],
              [
                Wallet,
                "No surprises. Just clear terms.",
                "Parents pay tutors directly. Tutors pay a one-time 50% first-month agency commission after confirmed start.",
              ],
            ].map(([Icon, title, text]: any) => (
              <article className="card feature-card" key={title}>
                <span className="feature-icon">
                  <Icon size={20} />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="public-section white-section" id="faq">
          <div className="container grid-2">
            <div>
              <span className="eyebrow">BUILT AROUND PEOPLE</span>
              <h2 style={{ marginTop: 13 }}>Confidence at every step.</h2>
              <div className="quote">
                <p>
                  From the first shortlist to your child’s first lesson, an
                  agency coordinator is here to make the process clear and
                  manageable.
                </p>
                <small className="row">
                  <Check size={15} /> Guardian-controlled requests and private
                  addresses
                </small>
              </div>
              <div className="quote">
                <p>
                  For tutors, every opportunity comes with the details that
                  matter: subjects, schedule, approximate area and transparent
                  commission terms.
                </p>
                <small className="row">
                  <Check size={15} /> No fees for applying or attending a demo
                </small>
              </div>
            </div>
            <div>
              <h2 style={{ marginBottom: 20 }}>
                A few things you might be wondering
              </h2>
              {[
                [
                  "How do you verify home tutors?",
                  "Our verification team reviews submitted identity and qualification evidence. Verified credentials do not guarantee suitability or safety; use the demo and agency support to assess fit.",
                ],
                [
                  "Are demo classes free before confirming?",
                  "The agency coordinates a two-day demo before you commit. Confirm the proposed timing and any special conditions with your coordinator.",
                ],
                [
                  "Is my home address visible on a listing?",
                  "No. Public listings show only an approximate area. Contact disclosure requires a confirmed placement, recorded consent and staff authorization.",
                ],
                [
                  "How does the tutor commission work?",
                  "The default is 50% of the agreed first-month fee, charged once after the tuition start is confirmed. There is no recurring agency commission.",
                ],
              ].map(([q, a]) => (
                <details className="faq" key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <section className="public-section">
          <div className="container">
            <div className="cta">
              <div>
                <h2>A brighter learning journey starts with one connection.</h2>
                <p>Find your home tutor or your next teaching opportunity.</p>
              </div>
              <div className="row wrap">
                <Button asChild>
                  <Link href="/auth/register?role=parent">Find a tutor</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/auth/register?role=tutor">Become a tutor</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
