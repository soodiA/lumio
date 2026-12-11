"use client";
import { useState } from "react";
import { ApiError, uploadImage } from "@/lib/api";

const MAX_BYTES = 600 * 1024;
const MAX_SIDE = 1200;

// Phone photos are several MB; shrink them in the browser so uploads stay small and pages load fast.
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const accepted = ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type);
    if (accepted && scale === 1 && file.size <= MAX_BYTES) return file;
    for (;;) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      // Browsers that cannot encode WebP return PNG, which also keeps transparency.
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.85));
      if (!blob) throw new Error("encode failed");
      if (blob.size <= MAX_BYTES) return blob;
      scale *= 0.75;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

function message(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 403) return "کلید ادمین درست نیست";
    if (e.code === "STORAGE_FULL") return "فضای ذخیره عکس‌ها پر شده است";
    return "آپلود نشد، دوباره امتحان کنید";
  }
  return "این فایل خوانده نشد؛ عکس PNG یا JPG انتخاب کنید";
}

export default function ImageUpload({ label, onUploaded, onBusy }: { label: string; onUploaded: (url: string) => void; onBusy: (delta: 1 | -1) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // allow picking the same file again
    if (!file) return;
    setBusy(true); setError(""); onBusy(1);
    try {
      onUploaded(await uploadImage(await shrink(file)));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false); onBusy(-1);
    }
  }

  return (
    <div style={{ marginTop: 6 }}>
      <label style={{ display: "inline-block", background: "#334155", color: "#f1f5f9", padding: "6px 14px", borderRadius: 6, fontSize: 13, cursor: busy ? "wait" : "pointer" }}>
        {busy ? "در حال آپلود…" : label}
        <input type="file" accept="image/*" disabled={busy} onChange={(e) => pick(e.currentTarget)} style={{ display: "none" }} />
      </label>
      {error && <div style={{ color: "#fca5a5", fontSize: 12, marginTop: 4 }}>{error}</div>}
    </div>
  );
}

export function ImagePreview({ url, onRemove }: { url: string; onRemove: () => void }) {
  return (
    <div style={{ display: "inline-flex", alignItems: "flex-start", gap: 6, marginTop: 8, marginLeft: 12 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" style={{ maxWidth: 160, maxHeight: 100, background: "#fff", borderRadius: 6 }} />
      <button type="button" onClick={onRemove} style={{ background: "#7f1d1d", color: "#fca5a5", border: "none", borderRadius: 6, padding: "4px 8px", fontSize: 12, cursor: "pointer" }}>حذف</button>
    </div>
  );
}
