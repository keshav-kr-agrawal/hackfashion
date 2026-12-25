"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { shrinkPhoto } from "@/lib/shrink";
import { ErrorNote } from "./ui";

/** Uses XMLHttpRequest because fetch can't report how much of an upload has gone. */
function send(url: string, body: FormData, onProgress: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", url);
    x.responseType = "json";
    x.timeout = 120_000;
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error(x.response?.error ?? "Your photo didn't go through. Try again.")));
    x.onerror = x.ontimeout = () => reject(new Error("The connection dropped. Your photo is still here, so try again."));
    x.send(body);
  });
}

export function MemberForm({ token, version, wording }: { token: string; version: string; wording: string[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  async function choose(file?: File) {
    if (!file) return;
    setError(undefined);
    try {
      const blob = await shrinkPhoto(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function submit() {
    if (!photo) return setError("Choose a photo first.");
    if (!agreed) return setError("Tick the box to agree before sending your photo.");
    setError(undefined);
    setProgress(0);
    const body = new FormData();
    body.set("version", version);
    body.set("agreed", "yes");
    body.set("photo", photo.blob, "photo.jpg");
    try {
      await send(`/api/m/${token}/photo`, body, setProgress);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
      setProgress(null);
    }
  }

  const sending = progress !== null;
  return (
    <div className="mt-6">
      <input ref={input} id="photo" type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
      {photo ? (
        <div className="flex items-end gap-4">
          <img src={photo.url} alt="The photo you chose" className="stage max-h-72 max-w-[60%] object-contain" />
          <button className="btn btn-small" disabled={sending} onClick={() => input.current?.click()}>Change photo</button>
        </div>
      ) : (
        <button className="flex min-h-36 w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-rani/50 bg-cloth px-4 text-center" onClick={() => input.current?.click()}>
          <span className="text-lg font-semibold text-rani">Choose a photo</span>
          <span className="text-soft">Just you, head to toe, facing the camera</span>
        </button>
      )}

      <label className="mt-6 flex items-start gap-3 rounded-lg border border-line p-4">
        <input type="checkbox" checked={agreed} disabled={sending} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-rani" />
        <span className="space-y-2">
          <strong className="block font-semibold">I agree</strong>
          {wording.map((line) => <span key={line} className="block text-[0.95rem] leading-normal">{line}</span>)}
        </span>
      </label>

      <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>
      {sending ? (
        <div className="mt-4">
          <progress className="h-3 w-full accent-rani" value={progress} max={1} aria-label="Sending your photo" />
          <p className="text-soft">{progress < 1 ? "Sending your photo" : "Saving"}</p>
        </div>
      ) : (
        <button className="btn btn-main mt-4 min-h-12 w-full text-lg" onClick={submit}>Send my photo</button>
      )}
    </div>
  );
}
