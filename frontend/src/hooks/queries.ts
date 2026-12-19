
import { useQuery } from "@tanstack/react-query";
import { courseService, learnerService, enquiryService } from "@/services";

export function useCourses() {
  return useQuery({ queryKey: ["courses"], queryFn: () => courseService.list(), staleTime: 60_000 });
}
export function useLearnerOptions(search = "") {
  return useQuery({ queryKey: ["learner-options", search], queryFn: () => learnerService.list({ search, page: 1, page_size: 50 }) });
}
export function useEnquiryOptions() {
  return useQuery({ queryKey: ["enquiry-options"], queryFn: () => enquiryService.list({ page: 1, page_size: 50 }) });
}
