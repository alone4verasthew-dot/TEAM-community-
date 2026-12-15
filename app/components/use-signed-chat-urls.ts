"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type SignedPath = { key: string; path: string };

/**
 * Creates short-lived URLs for private chat media and refreshes them before
 * Supabase's 10-minute URL expiry. Failed signing attempts retry sooner.
 */
export function useSignedChatUrls(items: SignedPath[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const itemsKey = JSON.stringify(items);

  useEffect(() => {
    const requested = JSON.parse(itemsKey) as SignedPath[];
    const valid = requested.filter((item) =>
      typeof item.key === "string" &&
      typeof item.path === "string" &&
      (item.path.startsWith("community/") || item.path.startsWith("direct/")),
    );

    if (!valid.length) {
      setUrls({});
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const client = createClient();

    const refresh = async () => {
      const next: Record<string, string> = {};
      let failed = false;

      for (let offset = 0; offset < valid.length; offset += 10) {
        if (cancelled) return;
        const batch = valid.slice(offset, offset + 10);
        const results = await Promise.all(batch.map(async (item) => {
          const { data, error } = await client.storage
            .from("tfy-chat-media")
            .createSignedUrl(item.path, 60 * 10);
          return !error && data?.signedUrl ? [item.key, data.signedUrl] as const : null;
        }));

        for (let index = 0; index < results.length; index += 1) {
          const result = results[index];
          if (result) next[result[0]] = result[1];
          else failed = true;
        }
      }

      if (cancelled) return;
      setUrls((current) => {
        const updated = { ...current };
        for (const item of valid) {
          if (next[item.key]) updated[item.key] = next[item.key];
          else delete updated[item.key];
        }
        return updated;
      });

      // Refresh before the 10-minute expiry; retry failed requests after 30s.
      timer = setTimeout(() => void refresh(), failed ? 30_000 : 9 * 60_000);
    };

    void refresh();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [itemsKey]);

  return urls;
}
