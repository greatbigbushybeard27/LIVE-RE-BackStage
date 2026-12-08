# Dry Hire Module Architecture

Status: Phase 2 customer quotation and booking implementation on `feature/dry-hire-module`. The Phase 1 supplier inventory foundation was merged to `main` in PR #4; this Phase 2 work remains on the feature branch pending review and testing.

## Guardrails

- Build on `feature/dry-hire-module`, branched from `main`.
- Do not deploy or merge this work into `main` until it has been reviewed and tested.
- Keep Regency-owned equipment in the existing Backstage equipment catalogue as the single source of truth for owned assets.
- Maintain a separate hired-in equipment inventory for equipment supplied by other companies.
- Hired-in equipment must never be inserted into, counted in, or otherwise alter the owned equipment catalogue or owned stock quantities.
- Dry Hire is a distinct workflow and user interface. Booking lines must identify whether equipment comes from owned stock or the hired-in inventory.
- Preserve existing event/job, van, crew, notification, and cloud-sync behaviour.

## Existing application facts

- The app stores its shared local state in the `avtracker_v1` object.
- Owned equipment is held in `data.items`; the stock normalisation helpers calculate allocated and available quantities.
- Cloud state is stored through the existing `regency_state` row and merged by collection.
- The app currently has a bottom `.pwa-nav` navigation bar and a Notification Centre page.
- Existing notifications are rendered through `showPage('notifications')` and `renderNotifications()`.

## Inventory model

There are two distinct inventory sources:

1. **Owned equipment:** existing `data.items` records. These remain the authoritative records for equipment Regency owns. Dry Hire may reference these records by ID, but must not duplicate them.
2. **Hired-in equipment:** a new, separate `data.dryHireExternalItems` collection. Each record represents equipment supplied by an external hire company and should include its supplier, description/name, category, quantity, hire cost/rate, and any useful supplier reference or notes. Add further fields only where the workflow requires them.

Hired-in records are not owned assets. They must not be added to `data.items`, included in owned stock totals, assigned owned-equipment QR labels, or used by existing owned-stock allocation logic.

A Dry Hire booking line must explicitly identify its source, for example `sourceType: 'owned'` with an `equipmentItemId`, or `sourceType: 'external'` with an `externalItemId`. Quantity and booking dates belong to the booking line. Availability must be checked against the correct source inventory and its own allocations.

## Proposed module boundary

Create a self-contained Dry Hire module (initially a separate JavaScript file) with a small public interface:

- `initDryHire()`: normalise Dry Hire booking metadata and the separate hired-in collection without changing owned equipment records.
- `renderDryHire()`: render the Dry Hire landing page and booking workflow.
- `openDryHireBooking(id)`: open a booking by ID.
- `saveDryHireBooking(booking)`: save booking metadata and source-qualified equipment references.
- `getDryHireEquipmentAvailability(sourceType, itemId, dateRange)`: read availability from the appropriate inventory and its allocations.

The module must not independently redefine the app's global owned-stock allocation functions. Owned equipment availability should use the established stock helpers or a shared availability service. Hired-in availability must use its own quantities and hired-in booking allocations, never owned stock quantities.

## Shared state and cloud sync

- Booking records may be stored as a new `data.dryHireBookings` collection in the existing shared state object.
- Hired-in supplier equipment records may be stored as `data.dryHireExternalItems`.
- Each booking line must store its source type, source record ID, and requested quantity. It must not copy authoritative owned inventory data into booking records.
- Before enabling cloud persistence, add both new collections to the existing cloud collection merge and data-score logic, and test two-device sync.
- Do not create a new Supabase table or alter the existing `regency_state` schema for the first iteration.

## Navigation

- Add Dry Hire as a bottom-navigation destination, replacing the current Notifications destination.
- Keep Notifications accessible from a bell icon in a convenient header location.
- Preserve the existing notification page, badge/count logic, and notification history.
- Do not remove notifications or change their data model.

## Integration sequence

1. Establish the isolated module and its interface.
2. Implement the separate hired-in inventory without changing owned equipment records.
3. Confirm booking fields, pricing/deposit rules, customer workflow, and date-based availability behaviour.
4. Integrate owned equipment references with existing stock availability helpers and hired-in items with their separate availability logic.
5. Add booking and hired-in inventory collections to existing local/cloud state handling.
6. Add the bottom-nav destination and header notification bell.
7. Test stock conflicts, overlapping bookings, edits/cancellations, offline use, and multi-device sync for both inventory sources.
8. Review on the feature branch before any merge or deployment.

## Supplier hire order workflow

- Suppliers are maintained as their own records.
- A supplier hire order is the entry point for hired-in equipment. It records the supplier, reference, hire dates, line descriptions, categories, quantities, unit/day costs, and notes.
- Orders begin as drafts. Confirming an order creates corresponding records in `data.dryHireExternalItems`, linked to the supplier order and order line.
- Confirmed supplier-order quantities populate only the hired-in inventory. They never create or modify records in `data.items`.
- Returns are recorded against hired-in inventory quantities. Order status progresses through confirmed, partially returned, and returned.

## Open product decisions for later iterations

- Whether hire rates are per item, per day, per week, or configurable per item.
- Whether a booking needs a deposit, damage waiver, or other charges.
- Whether customers are entered as free text or selected from an existing customer/contact record.
- Whether equipment is reserved immediately on quote, only on confirmation, or at another status.
- Whether collection/return dates include buffer days for preparation and checking.
- Which statuses and document/contract steps are required.
- Whether hired-in inventory quantities represent a supplier's total available quantity, a quantity agreed for Regency, or quantities per supplier order/confirmation.

These are intentionally left open rather than guessed.


## Phase 2: customer quotations and bookings

The feature branch now includes `dry-hire-bookings.js`, loaded by the service worker after `dry-hire.js`.

Implemented workflow:
- Create customer quotations with customer name, company, email, phone, customer/PO reference, hire dates, and notes.
- Add owned equipment from `data.items`, hired-in equipment from `data.dryHireExternalItems`, or a mixture in one quote.
- Customer hire rates are entered per unit per day. Hired-in supplier costs are taken from the linked supplier order line.
- Show customer total, supplier cost, and gross margin for the requested inclusive hire period.
- Quotes can be marked sent, confirmed, cancelled, or completed.
- Only confirmed customer bookings reserve quantities. Confirmation checks overlapping date ranges and available quantities. Cancelling or completing a booking releases its reservation because availability is derived from active confirmed bookings.
- Editing a confirmed booking rechecks availability while excluding that booking's existing reservation.
- The booking collection is included in the existing Dry Hire cloud merge and cloud data score wrappers. No new Supabase table is introduced.

Implementation defaults to review during functional testing:
- Hire periods are counted inclusively, including both start and end dates.
- Quotes do not reserve equipment until confirmed.
- Customer pricing is entered on each quote line; owned equipment has no supplier cost, while hired-in equipment uses its supplier cost per unit per day.
- The current first iteration uses the existing owned equipment catalogue (`data.items`) for owned AV assets. Other category-specific stock collections are not yet included in customer Dry Hire availability.
- Existing owned equipment marked Out is treated as unavailable unless its linked job dates can be established and do not overlap the requested hire dates.

Testing still required:
- Browser preview and mobile layout.
- Conflicting and overlapping date ranges, including partially returned supplier quantities.
- Quote editing, confirmation, cancellation, and completion.
- Offline use and two-device cloud sync.
- Review supplier-order dates against customer hire dates and any preparation / return buffer requirements.

Do not deploy or merge to `main` until these tests and the branch review are complete.
