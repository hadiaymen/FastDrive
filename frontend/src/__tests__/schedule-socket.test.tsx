import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useScheduleSocket } from "@/hooks/useScheduleSocket";
import { useAuthStore } from "@/stores/auth";
import { makeUser } from "./scheduling-fixtures";

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  url: string;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  constructor(url: string) { this.url = url; FakeWebSocket.instances.push(this); }
  close() { this.closed = true; this.onclose?.(); }
}

describe("useScheduleSocket", () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeWebSocket);
    useAuthStore.setState({ token: "jwt-123", hydrated: true, user: makeUser("owner") });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("connects with the JWT and invalidates schedule queries on booking_changed", () => {
    const client = new QueryClient();
    const spy = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { unmount } = renderHook(() => useScheduleSocket(true), { wrapper });
    expect(FakeWebSocket.instances).toHaveLength(1);
    expect(FakeWebSocket.instances[0].url).toContain("/ws/schedule?token=jwt-123");
    act(() => FakeWebSocket.instances[0].onmessage?.({ data: JSON.stringify({ type: "connected" }) }));
    expect(spy).not.toHaveBeenCalled();
    act(() => FakeWebSocket.instances[0].onmessage?.({
      data: JSON.stringify({ type: "booking_changed", action: "created", booking_id: "b1" }),
    }));
    const keys = spy.mock.calls.map((c) => JSON.stringify((c[0] as { queryKey: unknown }).queryKey));
    expect(keys).toContain(JSON.stringify(["bookings"]));
    expect(keys).toContain(JSON.stringify(["scheduling-dashboard"]));
    unmount();
    expect(FakeWebSocket.instances[0].closed).toBe(true);
  });

  it("reconnects with backoff after disconnect and stops after unmount", () => {
    vi.useFakeTimers();
    const client = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { unmount } = renderHook(() => useScheduleSocket(true), { wrapper });
    act(() => FakeWebSocket.instances[0].onclose?.());
    act(() => { vi.advanceTimersByTime(1000); });
    expect(FakeWebSocket.instances).toHaveLength(2);
    unmount();
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(FakeWebSocket.instances).toHaveLength(2);
  });
});
