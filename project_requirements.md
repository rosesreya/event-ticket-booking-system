# Project Requirements & Domain Specification: Event Ticket Booking System

## 1. System Overview & Feature Rationale
A full-stack Event Ticket Booking System built with **React**, **Tailwind CSS**, **Node.js**, **Express**, and **PostgreSQL**. The system enables unauthenticated visitors to browse and search upcoming events, authenticated users to book and cancel tickets, and administrators to manage event inventory and seating capacity.

* **Locale & Currency:** All monetary values use **Indian Rupees (`INR`, `₹`)**. All timestamps are stored as `TIMESTAMPTZ` and formatted/displayed consistently in **Indian Standard Time (`IST`, `Asia/Kolkata`, `UTC+05:30`)**.
* **Purpose-Driven Scope Discipline:** Every feature in this system exists to solve a concrete domain or operational need—preventing overbooking, preserving historical records, enforcing clear permissions, and keeping code and UI predictable without unnecessary bloat.

---

## 2. User Roles & Permissions

| Role | Description | Capabilities |
| :--- | :--- | :--- |
| **Unauthenticated Visitor** | User without a valid JWT | Browse upcoming events, search/filter upcoming events, register a new `USER` account, log in to obtain a JWT; prompted to log in or register when attempting to book. |
| **Authenticated User (`USER`)** | Standard registered user | View upcoming events, search/filter events, book tickets for eligible upcoming events, view own bookings, cancel own eligible bookings. |
| **Administrator (`ADMIN`)** | Privileged system operator | All `USER` capabilities, plus: create events, update event details, reactivate soft-deleted events, delete events, add/adjust seats, and view bookings for an event. |

* **Initial Admin Creation:** Created manually in PostgreSQL (e.g., via SQL/seed script with a hashed password and `role = 'ADMIN'`), optionally supported by an idempotent environment-variable seed script (`ADMIN_EMAIL`, `ADMIN_PASSWORD`). Public registration (`POST /api/auth/register`) always assigns `role = 'USER'`.
* **Booking Cancellation Authority:** Only the customer who owns a booking can cancel it (`403 Forbidden` even for an `ADMIN` trying to cancel another user's booking). Administrators can view bookings for a given event to inspect attendance/capacity usage, without overriding customer cancellation ownership.

---

## 3. Functional Requirements

### 3.1 Authentication & Authorization
* **FR-1.1 User Registration:** System must allow new users to register via `POST /api/auth/register` with name, unique email, and password (stored securely hashed; always assigned `USER` role).
* **FR-1.2 User Login:** System must authenticate registered users via `POST /api/auth/login` and return a signed JWT token along with user profile/role metadata.
* **FR-1.3 Route Protection:** All booking, user-booking, and admin endpoints must validate the `Authorization: Bearer <token>` header and reject missing, malformed, or expired tokens (`401 Unauthorized`). Event browsing (`GET /api/events`) and search (`GET /api/events/search`) remain accessible for viewing upcoming events.
* **FR-1.4 Role Enforcement:** Admin-only endpoints must reject non-admin users (`403 Forbidden`).

### 3.2 Event Management
* **FR-2.1 List Upcoming Events:** `GET /api/events` returns all non-deleted upcoming events (where `deleted_at IS NULL` and `event_date > current_time`). Past events are not automatically deleted from the database and are kept out of the upcoming bookable list (with an optional read-only past-events view).
* **FR-2.2 Search & Filter Events:** `GET /api/events/search` supports filtering non-deleted upcoming events by:
  * `name` (partial, case-insensitive match)
  * `venue` (partial, case-insensitive match)
  * `category` (exact/case-insensitive match, e.g., concert, conference, sports, theatre)
  * `date range` (`fromDate` / `toDate`)
  * `price range` (`minPrice` / `maxPrice`)
* **FR-2.3 Create Event (Admin):** `POST /api/events` creates a new event with a unique primary identifier (`id`, e.g., DB-generated `UUID`), unique `event_code`, `name`, `venue`, `category`, `event_date`, `ticket_price`, and initial seats. Both `total_seats` and `available_seats` are mandatory fields and start equal to the initial seat count.
* **FR-2.4 Update Event (Admin):** `PUT /api/events/:id` updates an event's editable details (including `ticket_price` even when bookings exist, and `event_date` when set to a future timestamp) while preserving `event_code` uniqueness and seat capacity invariants.
* **FR-2.5 Delete Event (Admin):** `DELETE /api/events/:id` soft-deletes an eligible event (`deleted_at` set) subject to booking integrity rules in Section 4, while preserving booking history and event reference snapshots.
* **FR-2.6 Reactivate Soft-Deleted Event (Admin):** `POST /api/events/:id/reactivate` (or equivalent admin action) restores a soft-deleted event (`deleted_at = NULL`) only if it is currently soft-deleted, `event_date > now`, and no `event_code` conflict exists.
* **FR-2.7 Add / Adjust Seats (Admin):** `POST /api/events/:id/add-seats` accepts `{ "seats": <integer> }` (or seat capacity adjustment) and updates `total_seats` and `available_seats` cleanly while respecting booked seat counts and non-negative invariants.
* **FR-2.8 View Event Bookings (Admin):** `GET /api/events/:id/bookings` allows an `ADMIN` to view bookings associated with a specific event.

### 3.3 Ticket Booking & Cancellation
* **FR-3.1 Book Tickets:** `POST /api/events/:id/book` requires a valid JWT, accepts `{ "tickets": <integer> }`, validates availability and event timing, deducts tickets from `available_seats` (while keeping `total_seats` unchanged), and creates a `confirmed` booking record using the event's `ticket_price` at booking time.
* **FR-3.2 View User Bookings:** `GET /api/bookings/me` returns all bookings belonging strictly to the currently authenticated user, including both `confirmed` and `cancelled` bookings.
* **FR-3.3 Cancel Booking:** `POST /api/bookings/:id/cancel` cancels a `confirmed` booking owned by the logged-in user prior to event start and restores `tickets` back to `available_seats` (without exceeding `total_seats`).

### 3.4 Frontend Single-Page Application (React + Tailwind CSS)
* **FR-4.1 Auth Views:** Clean, validated Registration and Login forms with persistent session state and role-aware navigation.
* **FR-4.2 Events Dashboard:** Accessible to both unauthenticated visitors and logged-in users; displays upcoming non-deleted events with key details (code, name, venue, category, date/time in IST, price in INR, `total_seats`, and `available_seats`), showing a `"Fully Booked"` indicator when `available_seats === 0` (and optional read-only past events visibility without auto-deletion).
* **FR-4.3 Search & Filter UI:** Accessible to visitors and logged-in users; interactive controls to filter upcoming events by name, venue, category, date range, and price range.
* **FR-4.4 Ticket Booking Flow:** For authenticated users, provides a `"Book"` button on each event allowing selection of ticket count (disabled when `available_seats === 0` or the event has already started). For unauthenticated visitors, either displays a clear notice/prompt (e.g., `"Log in or create an account to book"`) or prompts them to log in / register when attempting to book.
* **FR-4.5 My Bookings Page:** Lists both `confirmed` and `cancelled` bookings for the logged-in user, displaying ticket count, booked `unit_price` and `total_price` in INR, original booking timestamp (`booked_at` in IST), cancellation timestamp (`cancelled_at` in IST) when applicable, current/updated event schedule in IST, and a "Cancel" button enabled only for the booking owner on `confirmed` bookings before event start. If an event was deleted by an admin, displays `"Event deleted by administrator"` or `"This event no longer exists"` while preserving booking history.
* **FR-4.6 Admin Management UI:** Admin-only forms/modals to create events, edit existing events (including price and schedule updates), reactivate soft-deleted events, delete events, add/adjust seats, and view event bookings.

---

## 4. Business Rules & Domain Invariants

* **BR-1 Identifiers & Unique Event Code:**
  * Every event has a unique primary identifier `id` (e.g., DB-generated `UUID`) and a unique business `event_code` (normalized e.g. trimmed/case-insensitive comparison).
  * Creating an event with an existing `event_code` or updating an event to collide with another event's `event_code` must be rejected (`409 Conflict`) without altering stored data.
* **BR-2 Ticket Count & Seat Capacity Invariants:**
  * Both `total_seats` and `available_seats` are mandatory on events and represent distinct values (`total_seats` = total configured capacity; `available_seats` = remaining bookable seats).
  * Requested `tickets` must be a positive integer (`Number.isInteger(tickets) && tickets >= 1`).
  * Requested `tickets` must not exceed `available_seats`.
  * Invalid inputs (zero, negative, decimal, non-numeric, or exceeding `available_seats`) must be rejected (`400 Bad Request`), and `available_seats` must remain unchanged.
* **BR-3 Event Timing & Schedule Updates:**
  * An event whose `event_date <= now` cannot be booked (`400 Bad Request`).
  * Creating an event with a past `event_date` is rejected (`400 Bad Request`).
  * Admins may update `event_date` to a new future timestamp even when bookings exist; existing bookings retain their original price/ticket snapshots, cancellation eligibility uses the updated `event_date`, and schedule updates are surfaced clearly in the UI.
* **BR-4 Price Updates & Immutable Booking Snapshot:**
  * Administrators may update an event's `ticket_price` even when bookings already exist.
  * Every booking persists `user_id`, `event_id`, `tickets_count`, `unit_price` (event `ticket_price` at booking time), `total_price` (`unit_price * tickets_count`), `booked_at` timestamp, and `status` (`'confirmed'`).
  * Subsequent bookings use the updated `ticket_price`, while existing bookings keep their original `unit_price`, `total_price`, and `booked_at`—even after cancellation.
* **BR-5 Cancellation Ownership, Timing, History & Idempotency Guard:**
  * Only the user who created the booking can cancel it (`403 Forbidden` if attempted by another user, including an `ADMIN`).
  * Cancellation is permitted only before the event starts (`event.event_date > now`); once started, cancellation is rejected (`400 Bad Request`).
  * Cancelling transitions `status` from `'confirmed'` to `'cancelled'`, sets `cancelled_at`, and increments `event.available_seats` by `booking.tickets_count` (up to `total_seats`), while preserving `unit_price`, `total_price`, and `booked_at`.
  * A booking with `status === 'cancelled'` cannot be cancelled a second time (`400 Bad Request` / `409 Conflict`).
* **BR-6 Seat Capacity Changes (Increase & Decrease):**
  * Seat additions (`POST /api/events/:id/add-seats`) require a positive integer (`>= 1`) and increase `total_seats` and `available_seats` by that count.
  * Any capacity reduction must keep `new_total_seats >= 0` and `new_total_seats >= booked_seats` (already-booked seats), updating `available_seats` to `new_total_seats - booked_seats` and rejecting (`400 Bad Request`) any reduction below booked seats.
* **BR-7 Event Deletion Integrity, Soft-Delete & Reactivation:**
  * Event deletion is blocked (`409 Conflict`) if any `confirmed` bookings exist for that event, avoiding arbitrary seat-count or percentage thresholds.
  * When an event is deleted (and no `confirmed` bookings block it), `deleted_at` is set and event summary fields are snapshotted on bookings so cancelled/historical bookings retain their financial and timestamp history and the UI displays `"Event deleted by administrator"` / `"This event no longer exists"`.
  * Reactivating a soft-deleted event is permitted only when currently soft-deleted, `event_date > now`, and no `event_code` conflict exists.

---

## 5. Non-Functional Requirements

* **NFR-1 Data Persistence & Atomicity:** All state lives in PostgreSQL. Booking creation, seat deduction, seat restoration on cancellation, seat/capacity updates, soft-deletion, and reactivation execute inside atomic database transactions with row-level locking (`SELECT ... FOR UPDATE`) to prevent race conditions and overbooking.
* **NFR-2 Timezone & Currency Consistency:** Timestamps use `TIMESTAMPTZ` and format/display in `IST` (`Asia/Kolkata`, `UTC+05:30`); currency displays in `INR` (`₹`).
* **NFR-3 Security:**
  * Passwords hashed using `bcrypt` (cost factor >= 10).
  * JWT secrets and database credentials loaded strictly via environment variables (`.env`, excluded from Git).
  * Parameterized SQL queries throughout to prevent SQL injection.
  * Standardized error payloads without leaking stack traces in production.
* **NFR-4 Code Quality & SOLID:**
  * Strict separation of concerns: Routes -> Controllers -> Services (Domain Logic) -> Repositories (Data Access).
  * Single Responsibility per module/function; Dependency Inversion via repository abstractions for fast unit testing.
* **NFR-5 Testing & TDD Discipline:**
  * Unit tests for domain/business rules and integration tests (Supertest + PostgreSQL) for all API endpoints and edge cases.
  * Strict **Red -> Green -> Refactor** Git commit progression.
* **NFR-6 AI Transparency & Documentation:**
  * `Co-authored-by:` trailers included on commits where AI tools assisted.
  * Unedited, raw AI chat logs stored in `/prompts/`.
  * Comprehensive `README.md` with setup steps, screenshots, test report, and `"My AI Usage"` reflection.

---

## 6. Future Scope (Deferred Ideas)
* **Price-Change Comparison Indicators in UI:** Displaying explicit price increase/decrease indicators (`vs. booking unit price`, `vs. previous price`, or `vs. initial price`) once comparison semantics are finalized for a future iteration.

---

## 7. Acceptance Criteria (Verification Matrix)

* **AC-01 (Auth):** Registering with a unique email succeeds (`201`) and returns a valid JWT with `role: "USER"`; duplicate emails fail (`409`). Logging in with valid credentials returns a JWT (`200`); invalid password returns `401`.
* **AC-02 (RBAC):** Calling `POST /api/events` without a token returns `401`; calling with a `USER` token returns `403`; calling with an `ADMIN` token creates the event (`201`) with `total_seats` and `available_seats` set to the initial seat count.
* **AC-03 (Unique Code):** Creating or updating an event with an already-used `event_code` returns `409` and leaves existing events untouched.
* **AC-04 (Search & Visitor Browsing):** Unauthenticated visitors and authenticated users can view upcoming events (`GET /api/events`) and search/filter (`GET /api/events/search`) by single and combined criteria (name, venue, category, date range, price range).
* **AC-05 (Booking Validation):** Booking `0`, `-1`, `1.5`, or `available_seats + 1` tickets returns `400` and does not change `available_seats`.
* **AC-06 (Past Event):** Attempting to book an event where `event_date <= now` returns `400`.
* **AC-07 (Successful Booking & Price Snapshot):** Booking `2` tickets for a `₹1,500.00` upcoming event with `10` seats creates a `confirmed` booking with `unit_price = 1500.00`, `total_price = 3000.00`, `booked_at`, and reduces `available_seats` to `8` (`total_seats` remains `10`). Updating event price to `₹2,000.00` afterward affects only new bookings.
* **AC-08 (Concurrency):** Two simultaneous requests booking the last remaining seat result in one `201` success and one `400` failure; `available_seats` never drops below `0`.
* **AC-09 (Cancellation, Ownership & History):** Owner cancelling a `confirmed` future booking updates status to `cancelled`, records `cancelled_at`, restores `available_seats`, and preserves `unit_price`, `total_price`, and `booked_at`; cancelling a second time, cancelling after event start, or cancelling another user's booking (even as `ADMIN`) is rejected.
* **AC-10 (Event Deletion, Reactivation & UI):** Deleting an event with `confirmed` bookings returns `409`; deleting an event without `confirmed` bookings preserves cancelled booking history and shows `"Event deleted by administrator"` / `"This event no longer exists"` in the UI; reactivating a soft-deleted future event with no code collision restores it; UI formats timestamps in IST and prices in INR, shows `"Fully Booked"` when sold out, disables booking on sold-out or started events, and prompts/guides unauthenticated visitors to log in or register when attempting to book.