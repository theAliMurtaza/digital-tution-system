"use client";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="error-page">
      <h1>We couldn’t load this page.</h1>
      <p>Please try again. Your saved work is still in your account.</p>
      <button className="btn btn-primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
