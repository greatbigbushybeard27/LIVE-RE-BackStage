# Dry Hire Module Architecture

Status: Phase 1 architecture, isolated from the live application.

## Guardrails

- Build on `feature/dry-hire-module`, branched from `main`.
- Do not deploy or merge this work into `main` until it has been reviewed and tested.
- Keep the existing Backstage equipment catalogue and stock quantities as the single source of truth.
- Do not create a second equipment catalogue, duplicate stock records, or a separate inventory database.
- Dry Hire is a distinct workflow and user interface, but it must reference the existing equipment records.
- Preserve existing event/job, van, crew, notification, and cloud-sync behaviour.

## Existing application facts

- The app stores its shared local state in the `avtracker_v1` object.
- Equipment is held in `data.items`; the stock normalisation helpers calculate allocated and available quantities.
- Cloud state is stored through the existing `regency_state` row and merged by collection.
- The app currently has a bottom `.pwa-nav` navigation bar and a Notification Centre page.
- Existing notifications are rendered through `showPage('notifications')` and `renderNotifications()`.

## Proposed module boundary

Create a self-contained Dry Hire module (initially a separate JavaScript file) with a small public interface:

- `initDryHire()`: normalise the module's own booking metadata without changing equipment records.
- `renderDryHire()`: render the Dry Hire landing page and booking workflow.
- `openDryHireBooking(id)`: open a booking by ID.
- `saveDryHireBooking(booking)`: save booking metadata and reference existing equipment IDs.
- `getDryHireEquipmentAvailability(itemId, dateRange)`: read existing equipment and allocation data; never maintain a parallel quantity.

The module must not independently redefine the app's global stock allocation functions. It should call the established stock helpers or a shared availability service once the date-overlap rules have been confirmed.

## Shared state and cloud sync

- Booking records may be stored as a new `data.dryHireBookings` collection in the existing shared state object.
- Each booking line should reference an existing equipment item ID and requested quantity. It must not copy the equipment name, category, or stock quantity as authoritative inventory data.
- Before enabling cloud persistence, add the booking collection to the existing cloud collection merge and data-score logic, and test two-device sync.
- Do not create a new Supabase table or alter the existing `regency_state` schema for the first iteration.

## Navigation

- Add Dry Hire as a bottom-navigation destination, replacing the current Notifications destination.
- Keep Notifications accessible from a bell icon in a convenient header location.
- Preserve the existing notification page, badge/count logic, and notification history.
- Do not remove notifications or change their data model.

## Integration sequence

1. Establish the isolated module and its interface.
2. Confirm booking fields, pricing/deposit rules, customer workflow, and date-based availability behaviour.
3. Integrate the module with the existing equipment catalogue and stock availability helpers.
4. Add the booking collection to existing local/cloud state handling.
5. Add the bottom-nav destination and header notification bell.
6. Test stock conflicts, overlapping bookings, edits/cancellations, offline use, and multi-device sync.
7. Review on the feature branch before any merge or deployment.

## Decisions still required before booking logic is finalised

- Whether hire rates are per item, per day, per week, or configurable per item.
- Whether a booking needs a deposit, damage waiver, or other charges.
- Whether customers are entered as free text or selected from an existing customer/contact record.
- Whether equipment is reserved immediately on quote, only on confirmation, or at another status.
- Whether collection/return dates include buffer days for preparation and checking.
- Which statuses and document/contract steps are required.

These are intentionally left open rather than guessed.
