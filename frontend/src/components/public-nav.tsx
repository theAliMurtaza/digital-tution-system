"use client";
import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Logo } from "./shared";
import { Button } from "./ui/button";
export function PublicNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="public-nav">
      <div className="container nav-inner">
        <Logo />
        <nav
          aria-label="Main navigation"
          className={`nav-links ${open ? "nav-open" : ""}`}
          onClick={() => setOpen(false)}
        >
          <Link href="/">Home</Link>
          <Link href="/tutors">Find a Tutor</Link>
          <Link href="/opportunities">Find Tuitions</Link>
          <Link href="/#how-it-works">How It Works</Link>
          <Link href="/#faq">FAQs</Link>
        </nav>
        <div className="nav-actions">
          <Button variant="outline" asChild>
            <Link href="/auth/sign-in">Sign in</Link>
          </Button>
          <Button asChild>
            <Link href="/auth/register">Get started</Link>
          </Button>
          <button
            className="icon-button mobile-menu"
            aria-label={open ? "Close navigation" : "Open navigation"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
export function PublicFooter() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <Logo />
          <p className="tiny" style={{ marginTop: 10 }}>
            Connecting talent with opportunity.
          </p>
        </div>
        <div className="footer-links">
          <Link href="/legal/privacy">Privacy</Link>
          <Link href="/legal/terms">Terms</Link>
          <Link href="/portal/support">Help & support</Link>
          <span>© {new Date().getFullYear()} TutorConnect PK</span>
        </div>
      </div>
    </footer>
  );
}
