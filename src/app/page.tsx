import { Suspense } from "react";
import HomeClient from "@/components/HomeClient";

function HomeLoadingFallback() {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-6">
      <div className="h-36 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-[#181b1e]" />
      <div className="mt-4 h-28 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-[#181b1e]" />
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-16 animate-pulse rounded-2xl bg-stone-200/70 dark:bg-[#181b1e]"
          />
        ))}
      </div>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeLoadingFallback />}>
      <HomeClient />
    </Suspense>
  );
}
