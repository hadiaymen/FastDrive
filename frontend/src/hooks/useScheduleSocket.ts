"use client";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { API_BASE_URL } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { scheduleWsUrl } from "@/utils/scheduling";

/**
 * Live schedule updates: connects to /api/v1/ws/schedule with the JWT,
 * reconnects with exponential backoff, and on `booking_changed`
 * invalidates schedule/bookings/dashboard queries so REST data is refetched.
 */
export function useScheduleSocket(enabled = true) {
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();
  const attemptRef = useRef(0);

  useEffect(() => {
    if (!enabled || !token || typeof window === "undefined" || typeof WebSocket === "undefined") return;
    let closed = false;
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      try {
        socket = new WebSocket(scheduleWsUrl(API_BASE_URL, token));
      } catch {
        scheduleReconnect();
        return;
      }
      socket.onopen = () => { attemptRef.current = 0; };
      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as { type?: string };
          if (data.type === "booking_changed") {
            for (const key of [["scheduling-dashboard"], ["bookings"], ["booking"], ["learner-schedule"],
              ["learner-lessons"], ["learner-balance"], ["instructor-schedule"], ["vehicle-schedule"], ["notifications"]]) {
              queryClient.invalidateQueries({ queryKey: key });
            }
          }
        } catch { /* ignore non-JSON frames */ }
      };
      socket.onclose = () => { if (!closed) scheduleReconnect(); };
      socket.onerror = () => { try { socket?.close(); } catch { /* noop */ } };
    };
    const scheduleReconnect = () => {
      if (closed) return;
      const delay = Math.min(30_000, 1000 * 2 ** attemptRef.current);
      attemptRef.current += 1;
      timer = setTimeout(connect, delay);
    };
    connect();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      if (socket) {
        socket.onopen = null; socket.onmessage = null; socket.onclose = null; socket.onerror = null;
        try { socket.close(); } catch { /* noop */ }
      }
    };
  }, [enabled, token, queryClient]);
}
