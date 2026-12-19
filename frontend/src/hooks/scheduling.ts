import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  bookingService, instructorService, learnerSchedulingService, notificationService,
  schedulingService, vehicleService, type QueryParams,
} from "@/services/scheduling";

export const schedulingKeys = {
  dashboard: ["scheduling-dashboard"] as const,
  bookings: ["bookings"] as const,
  instructors: ["instructors"] as const,
  vehicles: ["vehicles"] as const,
  notifications: ["notifications"] as const,
};

/** Invalidate every scheduling-related query (used after mutations and WS events). */
export function useInvalidateScheduling() {
  const queryClient = useQueryClient();
  return () => {
    for (const key of [["scheduling-dashboard"], ["bookings"], ["booking"], ["instructors"], ["instructor"],
      ["vehicles"], ["vehicle"], ["learner-schedule"], ["learner-balance"], ["learner-lessons"], ["notifications"]]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
}

export function useSchedulingDashboard(enabled = true) {
  return useQuery({ queryKey: schedulingKeys.dashboard, queryFn: () => schedulingService.dashboard(), enabled });
}
export function useBookings(params: QueryParams, enabled = true) {
  return useQuery({ queryKey: ["bookings", params], queryFn: () => bookingService.list(params), enabled });
}
export function useInstructors(params: QueryParams = {}, enabled = true) {
  return useQuery({ queryKey: ["instructors", params], queryFn: () => instructorService.list(params), enabled });
}
export function useVehicles(params: QueryParams = {}, enabled = true) {
  return useQuery({ queryKey: ["vehicles", params], queryFn: () => vehicleService.list(params), enabled });
}
export function useLearnerBalance(learnerId: string, enabled = true) {
  return useQuery({
    queryKey: ["learner-balance", learnerId], enabled: enabled && Boolean(learnerId),
    queryFn: () => learnerSchedulingService.balance(learnerId),
  });
}
export function useLearnerSchedule(learnerId: string, enabled = true) {
  return useQuery({
    queryKey: ["learner-schedule", learnerId], enabled: enabled && Boolean(learnerId),
    queryFn: () => learnerSchedulingService.schedule(learnerId, { page: 1, page_size: 100 }),
  });
}
export function useNotifications(params: QueryParams, enabled = true) {
  return useQuery({ queryKey: ["notifications", params], queryFn: () => notificationService.list(params), enabled });
}
export function useSchedulingSettings(enabled = true) {
  return useQuery({ queryKey: ["scheduling-settings"], queryFn: () => schedulingService.settings(), enabled });
}
