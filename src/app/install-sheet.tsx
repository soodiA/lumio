"use client";

// "Install the app" support. tichikids.ir's Kangaroo card sends people to lumio.<domain>/?install=1, which
// opens this sheet. Browsers fire `beforeinstallprompt` once the page is installable (manifest + service
// worker); we keep it so our button can open the install dialog. iOS Safari never fires it, so iPhones get steps.

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallSheet() {
  const [open, setOpen] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [done, setDone] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    setOpen(new URLSearchParams(window.location.search).get("install") === "1" && !standalone);
    const onPrompt = (e: Event) => { e.preventDefault(); setDeferred(e as BeforeInstallPromptEvent); };
    const onInstalled = () => { setDone(true); setDeferred(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!open) return null;

  const install = async () => {
    const e = deferred;
    if (!e) return;
    setDeferred(null); // the event can only be used once
    await e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === "accepted") setDone(true);
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl" onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="mx-auto mb-3 h-24 w-24" />
        <h2 className="mb-2 text-2xl font-extrabold text-amber-700">نصب لومیو</h2>
        {done ? (
          <p className="mb-5 text-gray-600">لومیو نصب شد! حالا از صفحه اصلی گوشی یا کامپیوتر بازش کن. 🎉</p>
        ) : ios ? (
          <ol className="mb-5 space-y-2 text-right text-gray-700">
            <li>۱. پایین صفحه، دکمه اشتراک‌گذاری <span aria-hidden="true">⬆️</span> رو بزن.</li>
            <li>۲. گزینه «Add to Home Screen» رو انتخاب کن.</li>
            <li>۳. «Add» رو بزن. آیکون لومیو روی صفحه گوشی میاد.</li>
          </ol>
        ) : deferred ? (
          <p className="mb-5 text-gray-600">لومیو رو روی دستگاهت نصب کن تا مثل یه برنامه، جدا از مرورگر باز بشه.</p>
        ) : (
          <p className="mb-5 text-gray-600">
            چند لحظه صبر کن… اگه دکمه نصب نیومد، از منوی مرورگر (سه‌نقطه) گزینه «نصب برنامه» یا «افزودن به صفحه اصلی» رو بزن.
          </p>
        )}
        {!done && !ios && deferred && (
          <button type="button" onClick={install}
            className="mb-3 w-full rounded-2xl bg-amber-500 py-3 text-lg font-bold text-white shadow-[0_4px_0_#b45309] active:translate-y-1 active:shadow-none">
            نصب کن
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="w-full rounded-2xl bg-gray-100 py-3 font-bold text-gray-600">
          {done ? "باشه" : "بعداً"}
        </button>
      </div>
    </div>
  );
}
