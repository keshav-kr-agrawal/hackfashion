import Link from "next/link";
import { Header } from "@/components/chrome";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="page pt-8">
        <h1>That page isn't here</h1>
        <p className="mt-3"><Link className="link" href="/groups">Go to your groups</Link></p>
      </main>
    </>
  );
}
