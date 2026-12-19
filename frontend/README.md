# FastDrive Frontend

Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS 3.4 frontend for
the FastDrive Learner Management System (FirstGear Driving School).

## Run locally

```bash
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
npm install
npm run dev                  # http://localhost:3000
```

The backend API must be running (default `http://localhost:8000/api/v1`).

## Scripts

- `npm run dev` / `npm run build` / `npm start` (port 3000)
- `npm run lint`, `npm run typecheck`, `npm test` (Vitest + React Testing Library)

## Docker

```bash
docker build --build-arg NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1 -t fastdrive-frontend .
docker run -p 3000:3000 fastdrive-frontend
```

`NEXT_PUBLIC_API_URL` is inlined at build time, so it is passed as a build arg.
The image uses Next.js standalone output.

## Structure

`src/app` routes, `src/components/{layout,forms,tables,dialogs,ui}` shared UI,
`src/features/*` feature forms, `src/services` Axios API layer,
`src/stores` Zustand (auth + toasts), `src/schemas` Zod schemas,
`src/types` API types (snake_case, mirroring the backend), `src/utils` formatting.

## V2 Scheduling

`/scheduling` (FullCalendar day/week/month/list, Asia/Kolkata), `/instructors`,
`/vehicles`, `/notifications`, learner scheduling section, scheduling policy in
Settings, and a WebSocket client (`/api/v1/ws/schedule`, derived from
`NEXT_PUBLIC_API_URL`) that refetches on `booking_changed`. External
notification delivery is not active; those messages are labelled mock/not sent.
