"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Power } from "lucide-react";
import { instructorService } from "@/services/scheduling";
import { useInstructors } from "@/hooks/scheduling";
import { useDebounced } from "@/hooks/useDebounced";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { toast } from "@/stores/toast";
import type { Booking, Instructor } from "@/types/scheduling";
import { getApiError, labelize } from "@/utils/format";
import { Button, Card, EmptyState, ErrorState, PageHeader, TableSkeleton } from "@/components/ui/primitives";
import { DataTable, FilterBar, FilterSelect, Pagination, SearchInput } from "@/components/tables/data-table";
import { ConfirmDialog, Dialog } from "@/components/dialogs/dialog";
import { InstructorForm } from "@/features/scheduling/instructor-form";
import { InstructorDetail } from "@/features/scheduling/instructor-detail";
import { BookingDetail } from "@/features/scheduling/booking-detail";

export default function InstructorsPage() {
  const user = useAuthStore((s) => s.user);
  const staff = isAdminRole(user?.role);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search);
  const [vehicleType, setVehicleType] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Instructor | null>(null);
  const [selected, setSelected] = useState<Instructor | null>(null);
  const [deactivating, setDeactivating] = useState<Instructor | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  const query = useInstructors({
    search: debouncedSearch || undefined, vehicle_type: vehicleType || undefined,
    is_active: activeFilter === "" ? undefined : activeFilter === "true",
    page, page_size: 20,
  });
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["instructors"] });
    queryClient.invalidateQueries({ queryKey: ["instructor-schedule"] });
    queryClient.invalidateQueries({ queryKey: ["scheduling-dashboard"] });
  };
  const toggleActive = useMutation({
    mutationFn: (i: Instructor) => instructorService.update(i.id, { is_active: !i.is_active }),
    onSuccess: (_d, i) => { toast.success(i.is_active ? `${i.full_name} deactivated.` : `${i.full_name} reactivated.`); setDeactivating(null); invalidate(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });
  const refreshSelected = async () => {
    invalidate();
    if (selected) {
      try { setSelected(await instructorService.get(selected.id)); } catch { /* list refresh still happens */ }
    }
  };

  return (
    <div>
      <PageHeader title={staff ? "Instructors" : "My Instructor Record"}
        subtitle={staff ? "Instructor profiles, availability, breaks and leave" : "Your availability, leave requests and upcoming lessons"}
        action={staff ? <Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add instructor</Button> : undefined} />
      <Card>
        <FilterBar>
          <SearchInput label="Search instructors" placeholder="Search instructors…" value={search}
            onChange={(v) => { setSearch(v); setPage(1); }} />
          <FilterSelect label="Filter by vehicle type" value={vehicleType} onChange={(v) => { setVehicleType(v); setPage(1); }}
            options={[{ value: "", label: "All vehicle types" }, { value: "car", label: "Car" }, { value: "two_wheeler", label: "Two-Wheeler" }]} />
          <FilterSelect label="Filter by active status" value={activeFilter} onChange={(v) => { setActiveFilter(v); setPage(1); }}
            options={[{ value: "", label: "Active and inactive" }, { value: "true", label: "Active only" }, { value: "false", label: "Inactive only" }]} />
        </FilterBar>
        {query.isLoading ? <TableSkeleton />
          : query.isError ? <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />
          : !query.data || query.data.items.length === 0 ? (
            <EmptyState title="No instructors found" message={staff ? "Add an instructor to start scheduling lessons." : "Your instructor record has not been linked yet — ask the office to link your login."}
              action={staff ? <Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add instructor</Button> : undefined} />
          ) : (
            <>
              <DataTable<Instructor> rows={query.data.items} onRowClick={setSelected} columns={[
                { key: "name", header: "Instructor", render: (i) => <span className="font-medium text-slate-900">{i.full_name}<span className="block text-xs font-normal text-slate-400">{i.instructor_code}{i.email ? ` · ${i.email}` : ""}</span></span> },
                { key: "types", header: "Vehicle types", render: (i) => i.vehicle_types.map(labelize).join(", ") || "—" },
                ...(staff ? [{ key: "gender", header: "Gender (staff)", render: (i: Instructor) => i.gender ? labelize(i.gender) : "—" }] : []),
                { key: "upcoming", header: "Upcoming", render: (i) => String(i.upcoming_lessons_count) },
                { key: "status", header: "Status", render: (i) => i.is_active ? "Active" : "Inactive" },
                { key: "actions", header: "Actions", render: (i) => staff ? (
                  <span className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" className="px-2 py-1" aria-label={`Edit ${i.full_name}`} onClick={() => setEditing(i)}><Pencil className="h-4 w-4" /> Edit</Button>
                    <Button variant="ghost" className="px-2 py-1" aria-label={`${i.is_active ? "Deactivate" : "Reactivate"} ${i.full_name}`}
                      onClick={() => i.is_active ? setDeactivating(i) : toggleActive.mutate(i)}>
                      <Power className="h-4 w-4" /> {i.is_active ? "Deactivate" : "Reactivate"}
                    </Button>
                  </span>
                ) : <Button variant="ghost" className="px-2 py-1" onClick={() => setSelected(i)}>View</Button> },
              ]} />
              <Pagination page={page} pageSize={20} total={query.data.total} onPageChange={setPage} />
            </>
          )}
      </Card>

      <Dialog open={addOpen} title="Add instructor" onClose={() => setAddOpen(false)} wide>
        <InstructorForm showGender={staff} onCancel={() => setAddOpen(false)}
          onSuccess={(i) => { setAddOpen(false); toast.success(`Instructor ${i.full_name} added.`); invalidate(); }} />
      </Dialog>
      <Dialog open={Boolean(editing)} title={editing ? `Edit ${editing.full_name}` : "Edit instructor"} onClose={() => setEditing(null)} wide>
        {editing ? <InstructorForm initial={editing} showGender={staff} onCancel={() => setEditing(null)}
          onSuccess={() => { setEditing(null); toast.success("Instructor updated."); refreshSelected(); }} /> : null}
      </Dialog>
      <Dialog open={Boolean(selected)} title={selected ? selected.full_name : "Instructor"} onClose={() => setSelected(null)} wide>
        {selected ? (
          <InstructorDetail instructor={selected} staff={staff}
            isSelf={Boolean(user && selected.user_id && selected.user_id === user.id)}
            onChanged={refreshSelected} onSelectBooking={setSelectedBooking} />
        ) : null}
      </Dialog>
      <Dialog open={Boolean(selectedBooking)} title={selectedBooking ? `Booking ${selectedBooking.booking_code}` : "Booking"} onClose={() => setSelectedBooking(null)} wide>
        {selectedBooking ? <BookingDetail bookingId={selectedBooking.id} onClose={() => setSelectedBooking(null)} onChanged={invalidate} /> : null}
      </Dialog>
      <ConfirmDialog open={Boolean(deactivating)} title="Deactivate instructor" danger
        message={deactivating ? `${deactivating.full_name} will no longer be offered for new bookings. Existing bookings are not cancelled automatically.` : ""}
        confirmLabel="Deactivate" loading={toggleActive.isPending}
        onClose={() => setDeactivating(null)}
        onConfirm={() => deactivating && toggleActive.mutate(deactivating)} />
    </div>
  );
}
