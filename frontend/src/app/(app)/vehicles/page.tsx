"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { vehicleService } from "@/services/scheduling";
import { useVehicles } from "@/hooks/scheduling";
import { useDebounced } from "@/hooks/useDebounced";
import { toast } from "@/stores/toast";
import type { Booking, Vehicle } from "@/types/scheduling";
import { getApiError, labelize } from "@/utils/format";
import { Button, Card, DetailRow, EmptyState, ErrorState, PageHeader, Select, Skeleton, StatusPill, TableSkeleton } from "@/components/ui/primitives";
import { DataTable, FilterBar, FilterSelect, Pagination, SearchInput } from "@/components/tables/data-table";
import { Dialog } from "@/components/dialogs/dialog";
import { FormField } from "@/components/forms/fields";
import { MANUAL_VEHICLE_STATUSES, PlaceholderBadge, VehicleForm } from "@/features/scheduling/vehicle-form";
import { BookingTable } from "@/features/scheduling/booking-table";
import { BookingDetail } from "@/features/scheduling/booking-detail";

function VehicleDetail({ vehicle, onChanged, onSelectBooking }: {
  vehicle: Vehicle; onChanged: () => void; onSelectBooking: (b: Booking) => void;
}) {
  const [status, setStatus] = useState<string>(
    (MANUAL_VEHICLE_STATUSES as readonly string[]).includes(vehicle.operational_status) ? vehicle.operational_status : "available");
  const schedule = useQuery({
    queryKey: ["vehicle-schedule", vehicle.id],
    queryFn: () => vehicleService.schedule(vehicle.id, { page: 1, page_size: 50 }),
  });
  const upcoming = (schedule.data ?? [])
    .filter((b) => new Date(b.end_datetime) >= new Date() && ["scheduled", "confirmed", "rescheduled"].includes(b.status))
    .sort((a, b) => a.start_datetime.localeCompare(b.start_datetime));
  const setStatusMutation = useMutation({
    mutationFn: () => vehicleService.setStatus(vehicle.id, status),
    onSuccess: () => { toast.success(`Vehicle status set to ${labelize(status)}.`); onChanged(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });
  return (
    <div className="space-y-5">
      <dl className="divide-y divide-slate-100">
        <DetailRow label="Registration" value={<span>{vehicle.registration_number}<PlaceholderBadge vehicle={vehicle} /></span>} />
        <DetailRow label="Code" value={vehicle.vehicle_code} />
        <DetailRow label="Type" value={labelize(vehicle.vehicle_type)} />
        <DetailRow label="Model" value={vehicle.model} />
        <DetailRow label="Transmission" value={vehicle.transmission_type ? labelize(vehicle.transmission_type) : null} />
        <DetailRow label="Assigned instructor" value={vehicle.assigned_instructor_name} />
        <DetailRow label="Display status" value={<StatusPill status={vehicle.status} />} />
        <DetailRow label="Operational status" value={<StatusPill status={vehicle.operational_status} />} />
        <DetailRow label="Upcoming bookings" value={String(vehicle.upcoming_bookings_count)} />
        <DetailRow label="Notes" value={vehicle.notes} />
      </dl>
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Change operational status" htmlFor="vehicle_detail_status"
          hint="Maintenance / out of service / inactive vehicles are not offered for booking.">
          <Select id="vehicle_detail_status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-56">
            {MANUAL_VEHICLE_STATUSES.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
          </Select>
        </FormField>
        <Button loading={setStatusMutation.isPending} onClick={() => setStatusMutation.mutate()}>Update status</Button>
      </div>
      <section aria-label="Vehicle schedule">
        <h3 className="mb-2 font-semibold text-slate-900">Upcoming bookings</h3>
        {schedule.isLoading ? <Skeleton className="h-24 w-full" />
          : schedule.isError ? <ErrorState message={getApiError(schedule.error).detail} onRetry={() => schedule.refetch()} />
          : <BookingTable bookings={upcoming} emptyTitle="No upcoming bookings for this vehicle" onSelect={onSelectBooking} />}
      </section>
    </div>
  );
}

export default function VehiclesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search);
  const [vehicleType, setVehicleType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [selected, setSelected] = useState<Vehicle | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  const query = useVehicles({
    search: debouncedSearch || undefined, vehicle_type: vehicleType || undefined,
    status: status || undefined, page, page_size: 20,
  });
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["vehicles"] });
    queryClient.invalidateQueries({ queryKey: ["vehicle-schedule"] });
    queryClient.invalidateQueries({ queryKey: ["scheduling-dashboard"] });
  };
  const refreshSelected = async () => {
    invalidate();
    if (selected) { try { setSelected(await vehicleService.get(selected.id)); } catch { /* ignore */ } }
  };

  return (
    <div>
      <PageHeader title="Vehicles" subtitle="Training vehicles, operational status and upcoming bookings"
        action={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add vehicle</Button>} />
      <Card>
        <FilterBar>
          <SearchInput label="Search vehicles" placeholder="Search registration or model…" value={search}
            onChange={(v) => { setSearch(v); setPage(1); }} />
          <FilterSelect label="Filter by vehicle type" value={vehicleType} onChange={(v) => { setVehicleType(v); setPage(1); }}
            options={[{ value: "", label: "All types" }, { value: "car", label: "Car" }, { value: "two_wheeler", label: "Two-Wheeler" }]} />
          <FilterSelect label="Filter by status" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: "All statuses" },
              ...["available", "booked", "under_maintenance", "out_of_service", "inactive"].map((s) => ({ value: s, label: labelize(s) }))]} />
        </FilterBar>
        {query.isLoading ? <TableSkeleton />
          : query.isError ? <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />
          : !query.data || query.data.items.length === 0 ? (
            <EmptyState title="No vehicles found" message="Add a vehicle so lessons can be scheduled."
              action={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add vehicle</Button>} />
          ) : (
            <>
              <DataTable<Vehicle> rows={query.data.items} onRowClick={setSelected} columns={[
                { key: "reg", header: "Vehicle", render: (v) => <span className="font-medium text-slate-900">{v.registration_number}<PlaceholderBadge vehicle={v} /><span className="block text-xs font-normal text-slate-400">{v.vehicle_code}{v.model ? ` · ${v.model}` : ""}</span></span> },
                { key: "type", header: "Type", render: (v) => labelize(v.vehicle_type) },
                { key: "instructor", header: "Assigned instructor", render: (v) => v.assigned_instructor_name ?? "—" },
                { key: "upcoming", header: "Upcoming", render: (v) => String(v.upcoming_bookings_count) },
                { key: "status", header: "Status", render: (v) => <StatusPill status={v.status} /> },
                { key: "actions", header: "Actions", render: (v) => (
                  <span onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" className="px-2 py-1" aria-label={`Edit ${v.registration_number}`} onClick={() => setEditing(v)}>
                      <Pencil className="h-4 w-4" /> Edit
                    </Button>
                  </span>
                ) },
              ]} />
              <Pagination page={page} pageSize={20} total={query.data.total} onPageChange={setPage} />
            </>
          )}
      </Card>
      <Dialog open={addOpen} title="Add vehicle" onClose={() => setAddOpen(false)} wide>
        <VehicleForm onCancel={() => setAddOpen(false)}
          onSuccess={(v) => { setAddOpen(false); toast.success(`Vehicle ${v.registration_number} added.`); invalidate(); }} />
      </Dialog>
      <Dialog open={Boolean(editing)} title={editing ? `Edit ${editing.registration_number}` : "Edit vehicle"} onClose={() => setEditing(null)} wide>
        {editing ? <VehicleForm initial={editing} onCancel={() => setEditing(null)}
          onSuccess={() => { setEditing(null); toast.success("Vehicle updated."); refreshSelected(); }} /> : null}
      </Dialog>
      <Dialog open={Boolean(selected)} title={selected ? selected.registration_number : "Vehicle"} onClose={() => setSelected(null)} wide>
        {selected ? <VehicleDetail vehicle={selected} onChanged={refreshSelected} onSelectBooking={setSelectedBooking} /> : null}
      </Dialog>
      <Dialog open={Boolean(selectedBooking)} title={selectedBooking ? `Booking ${selectedBooking.booking_code}` : "Booking"} onClose={() => setSelectedBooking(null)} wide>
        {selectedBooking ? <BookingDetail bookingId={selectedBooking.id} onClose={() => setSelectedBooking(null)} onChanged={invalidate} /> : null}
      </Dialog>
    </div>
  );
}
