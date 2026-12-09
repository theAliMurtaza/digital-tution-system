"use client";
import Link from "next/link";
import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  type ReactNode,
  type ReactElement,
} from "react";
import {
  GraduationCap,
  ShieldCheck,
  BookOpen,
  MapPin,
  Clock3,
  Inbox,
  LoaderCircle,
  AlertCircle,
  Bookmark,
} from "lucide-react";
import { Button } from "./ui/button";
import { Listing } from "@/lib/api";
import { cn, pkr, initials, label } from "@/lib/utils";
export function Logo({
  dark = false,
  subtitle,
}: {
  dark?: boolean;
  subtitle?: string;
}) {
  return (
    <Link href="/" className={cn("brand", dark && "brand-light")}>
      <span className="brand-mark">
        <GraduationCap size={25} strokeWidth={2} />
      </span>
      <span>
        TutorConnect<span className="brand-pk"> PK</span>
        {subtitle && <small>{subtitle}</small>}
      </span>
    </Link>
  );
}
export function Badge({
  children,
  tone = "purple",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
export function Status({ value }: { value: string }) {
  const green = [
    "approved",
    "active",
    "paid",
    "verified",
    "accepted",
    "confirmed",
    "completed",
    "resolved",
    "clean",
    "open",
  ];
  const amber = [
    "pending",
    "review",
    "submitted",
    "due",
    "partial",
    "overdue",
    "quarantined",
    "replacement_requested",
  ];
  return (
    <Badge
      tone={
        green.includes(value)
          ? "green"
          : amber.includes(value)
            ? "amber"
            : ["cancelled", "rejected", "suspended", "infected"].includes(value)
              ? "red"
              : "purple"
      }
    >
      {label(value)}
    </Badge>
  );
}
export function Avatar({
  name,
  large = false,
}: {
  name: string;
  large?: boolean;
}) {
  return (
    <span className={cn("avatar", large && "avatar-lg")}>{initials(name)}</span>
  );
}
export function Field({
  label: caption,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  const id = useId();
  function bind(nodes: ReactNode): ReactNode {
    return Children.map(nodes, (node) => {
      if (!isValidElement(node)) return node;
      const child = node as ReactElement<any>;
      if (["input", "select", "textarea"].includes(String(child.type)))
        return cloneElement(child, {
          id,
          "aria-labelledby": id + "-label",
          ...(hint ? { "aria-describedby": id + "-hint" } : {}),
        });
      if (child.props.children && typeof child.type === "string")
        return cloneElement(child, {}, bind(child.props.children));
      return node;
    });
  }
  return (
    <div className="field">
      <label id={id + "-label"} htmlFor={id}>
        {caption}
      </label>
      {bind(children)}
      {hint && <small id={id + "-hint"}>{hint}</small>}
    </div>
  );
}
export function Empty({
  title = "Nothing here yet",
  text = "Updates will appear here as your journey continues.",
  action,
}: {
  title?: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Inbox />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" /> Loading your workspace…
    </div>
  );
}
export function ErrorBox({ message }: { message: string }) {
  return message ? (
    <div className="error-box" role="alert">
      <AlertCircle size={18} />
      <span>{message}</span>
    </div>
  ) : null;
}
export function SectionTitle({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        {text && <p>{text}</p>}
      </div>
      {action}
    </div>
  );
}
export function Stat({
  label: caption,
  value,
  icon: Icon = BookOpen,
  detail,
}: {
  label: string;
  value: string | number;
  icon?: any;
  detail?: string;
}) {
  return (
    <div className="card stat">
      <div>
        <span>{caption}</span>
        <Icon size={19} />
      </div>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
export function TuitionCard({
  listing,
  match,
  action,
  onSave,
}: {
  listing: Listing;
  match?: number;
  action?: React.ReactNode;
  onSave?: () => void;
}) {
  return (
    <article className="card tuition-card">
      <div className="row between">
        <Badge tone={match && match >= 90 ? "green" : "purple"}>
          {match ? `${match}% compatibility` : listing.curriculum}
        </Badge>
        {onSave ? (
          <button
            className="icon-button"
            onClick={onSave}
            aria-label={`Save ${listing.title}`}
          >
            <Bookmark size={18} />
          </button>
        ) : (
          <span className="tiny mono">{listing.reference}</span>
        )}
      </div>
      <Link href={`/opportunities/${listing.id}`} className="card-title">
        {listing.title}
      </Link>
      <p className="meta">
        <MapPin size={15} />
        {listing.area}, {listing.city}
      </p>
      <p className="meta">
        <Clock3 size={15} />
        {listing.days.length} days/week · {listing.schedule}
      </p>
      <div className="fit-note">
        <ShieldCheck size={16} />
        {match
          ? "Fits your subjects, curriculum and available teaching times."
          : "Reviewed request. Clear terms before you commit."}
      </div>
      <div className="card-footer">
        <span className="price">
          {pkr(listing.fee)}
          <small>/mo</small>
        </span>
        {action || (
          <Button size="sm" asChild>
            <Link href={`/opportunities/${listing.id}`}>View tuition</Link>
          </Button>
        )}
      </div>
    </article>
  );
}
export function EducationArt() {
  return (
    <div className="education-art" aria-hidden="true">
      <div className="art-orbit orbit-one" />
      <div className="art-orbit orbit-two" />
      <span className="art-star star-one">✦</span>
      <span className="art-star star-two">✧</span>
      <div className="art-book">
        <BookOpen size={142} strokeWidth={1.25} />
      </div>
      <div className="art-float art-cap">
        <GraduationCap size={38} />
      </div>
      <div className="art-float art-shield">
        <ShieldCheck size={30} />
      </div>
      <div className="art-label">
        <span /> Knowledge opens every door.
      </div>
    </div>
  );
}
