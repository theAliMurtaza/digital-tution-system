import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main" className="error-page">
      <span className="eyebrow">404 · PAGE NOT FOUND</span>
      <h1>Let’s get you back on track.</h1>
      <p>This page may have moved, or the tuition is no longer available.</p>
      <Link href="/" className="btn btn-primary">
        Back to home
      </Link>
    </main>
  );
}
