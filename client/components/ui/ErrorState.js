"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "./Button.js";
import { getErrorMessage } from "../../lib/api.js";

export function ErrorState({ error, onRetry, title = "Unable to load this page", className = "" }) {
  const message = getErrorMessage(error, "Please check your connection and try again.");
  return (
    <section className={`flex min-h-[18rem] w-full items-center justify-center px-4 py-8 sm:min-h-[24rem] ${className}`} role="alert">
      <div className="w-full max-w-md rounded-2xl border border-rose-100 bg-white p-6 text-center shadow-sm sm:p-8">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600"><WifiOff size={23} /></span>
        <h2 className="mt-4 text-lg font-semibold text-slate-950 sm:text-xl">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
        {onRetry && <Button type="button" onClick={onRetry} className="mt-5 w-full sm:w-auto"><RefreshCw size={16} />Try again</Button>}
      </div>
    </section>
  );
}
