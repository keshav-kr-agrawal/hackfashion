"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="page pt-12">
      <h1>This page didn't load</h1>
      <p className="mt-3">Nothing was lost. Try it again.</p>
      <button className="btn btn-main mt-5" onClick={reset}>Try again</button>
    </main>
  );
}
