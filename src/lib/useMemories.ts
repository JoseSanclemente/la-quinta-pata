import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "@/lib/supabase.client";
import type { Chair } from "@/lib/types";

export function useMemories() {
  const [circles, setCircles] = useState<Chair[]>([]);
  const arrivedAt = useRef(new Map<string, number>());

  useEffect(() => {
    let loaded = false;
    const fetchAll = () => {
      const startedAt = Date.now();
      db.from("memories")
        .select("*")
        .then(({ data, error }) => {
          if (error) return;
          loaded = true;
          const rows = (data ?? []) as Chair[];
          const fetched = new Set(rows.map((c) => c.id));
          setCircles((prev) => [
            ...rows,
            ...prev.filter(
              (c) =>
                !fetched.has(c.id) &&
                (arrivedAt.current.get(c.id) ?? 0) >= startedAt,
            ),
          ]);
        });
    };

    const channel = db
      .channel("chairs-changes")
      .on<Chair>(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "memories" },
        (payload) => {
          arrivedAt.current.set(payload.new.id, Date.now());
          setCircles((prev) =>
            prev.some((c) => c.id === payload.new.id)
              ? prev
              : [...prev, payload.new],
          );
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED" || !loaded) fetchAll();
      });

    const refetchWhenVisible = () => {
      if (document.visibilityState === "visible") fetchAll();
    };
    document.addEventListener("visibilitychange", refetchWhenVisible);

    return () => {
      document.removeEventListener("visibilitychange", refetchWhenVisible);
      db.removeChannel(channel);
    };
  }, []);

  const addCircle = useCallback((chair: Chair) => {
    arrivedAt.current.set(chair.id, Date.now());
    setCircles((prev) =>
      prev.some((c) => c.id === chair.id) ? prev : [...prev, chair],
    );
  }, []);

  const removeCircle = useCallback((id: string) => {
    setCircles((prev) => prev.filter((c) => c.id !== id));
  }, []);

  return { circles, addCircle, removeCircle };
}
