import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signInAction, signUpAction } from "@/app/actions";
import { Footer, Header } from "@/components/chrome";
import { ActionForm, Submit } from "@/components/ui";
import { currentOrganizer, signupMode } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  if (await currentOrganizer()) redirect("/groups");
  const creating = Boolean((await searchParams).new);
  const mode = signupMode();
  return (
    <>
      <Header />
      <main className="page max-w-md pt-8">
        <h1>{creating ? "Create an account" : "Sign in"}</h1>
        {creating && mode === "closed" ? (
          <p className="mt-4">New accounts are closed on this copy. Ask whoever runs it for a login.</p>
        ) : (
          <ActionForm key={String(creating)} action={creating ? signUpAction : signInAction} className="mt-6 space-y-4">
            {creating && (
              <div>
                <label className="label" htmlFor="name">Your name</label>
                <input className="field" id="name" name="name" autoComplete="name" required maxLength={60} aria-describedby="name-hint" />
                <p className="hint mt-1" id="name-hint">The people you invite will see this.</p>
              </div>
            )}
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input className="field" id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input className="field" id="password" name="password" type="password" required minLength={creating ? 8 : undefined}
                autoComplete={creating ? "new-password" : "current-password"} />
              {creating && <p className="hint mt-1">At least 8 characters.</p>}
            </div>
            {creating && mode === "code" && (
              <div>
                <label className="label" htmlFor="code">Access code</label>
                <input className="field" id="code" name="code" required autoComplete="off" aria-describedby="code-hint" />
                <p className="hint mt-1" id="code-hint">Previews cost credits, so new accounts need a code from whoever runs this copy.</p>
              </div>
            )}
            <Submit busy={creating ? "Creating" : "Signing in"}>{creating ? "Create account" : "Sign in"}</Submit>
          </ActionForm>
        )}
        <p className="mt-6">
          {creating ? <Link className="link" href="/login">I already have an account</Link> : <Link className="link" href="/login?new=1">Create an account</Link>}
        </p>
        <p className="hint mt-6">Were you sent a link for your photo? Open that link instead. You don't need an account.</p>
      </main>
      <Footer />
    </>
  );
}
