"""Permission-filtered WebSocket broadcast for schedule changes.

Clients connect to ``/api/v1/ws/schedule?token=<jwt>`` and receive
``{type: "booking_changed", action, booking_id, learner_id, instructor_id,
vehicle_id}`` events filtered by role: staff see all, learners only their
own bookings, instructors only bookings assigned to them. Clients refetch
authoritative REST data on each event.
"""
import asyncio
import logging
import uuid
from dataclasses import dataclass

from fastapi import WebSocket

logger = logging.getLogger("fastdrive.ws")


@dataclass
class _Connection:
    websocket: WebSocket
    loop: asyncio.AbstractEventLoop
    role: str
    learner_id: uuid.UUID | None
    instructor_id: uuid.UUID | None

    def may_see(self, learner_id: uuid.UUID, instructor_id: uuid.UUID) -> bool:
        """Role filter for one booking_changed event."""
        if self.role in ("owner", "office_staff"):
            return True
        if self.role == "learner":
            return self.learner_id == learner_id
        if self.role == "instructor":
            return self.instructor_id == instructor_id
        return False


class ScheduleConnectionManager:
    """Tracks live schedule WebSocket connections (single process)."""

    def __init__(self) -> None:
        self._connections: list[_Connection] = []

    def connect(
        self, websocket: WebSocket, role: str,
        learner_id: uuid.UUID | None, instructor_id: uuid.UUID | None,
    ) -> _Connection:
        """Register an accepted connection."""
        connection = _Connection(
            websocket=websocket, loop=asyncio.get_running_loop(), role=role,
            learner_id=learner_id, instructor_id=instructor_id)
        self._connections.append(connection)
        return connection

    def disconnect(self, connection: _Connection) -> None:
        """Drop a connection."""
        if connection in self._connections:
            self._connections.remove(connection)

    @property
    def connection_count(self) -> int:
        """Number of live connections (tests/diagnostics)."""
        return len(self._connections)

    def broadcast_booking_changed(
        self, action: str, booking_id: uuid.UUID, learner_id: uuid.UUID,
        instructor_id: uuid.UUID, vehicle_id: uuid.UUID,
    ) -> None:
        """Send a filtered booking_changed event to entitled clients.

        Safe to call from sync route/service code after commit; delivery is
        scheduled on each connection's event loop.
        """
        payload = {
            "type": "booking_changed",
            "action": action,
            "booking_id": str(booking_id),
            "learner_id": str(learner_id),
            "instructor_id": str(instructor_id),
            "vehicle_id": str(vehicle_id),
        }
        for connection in list(self._connections):
            if not connection.may_see(learner_id, instructor_id):
                continue
            try:
                asyncio.run_coroutine_threadsafe(
                    connection.websocket.send_json(payload), connection.loop)
            except RuntimeError:  # loop closed; drop the stale connection
                self.disconnect(connection)


manager = ScheduleConnectionManager()
