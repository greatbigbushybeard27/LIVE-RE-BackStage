# Dry Hire Module Architecture

Status: Operational-only implementation on `feature/dry-hire-operations-only`.

## Purpose

Dry Hire has two distinct workflows:

1. **Customer Dry Hire (outgoing):** A customer hires Regency-owned equipment, collects it from Regency, and returns it. Regency does not deliver, install, or set up this equipment.
2. **Supplier Hire (incoming):** Regency hires another company's equipment for a Regency job or event. Supplier equipment is tracked separately and is never treated as Regency-owned stock.

This is an operational booking and crew-visibility module. It must not contain prices, rates, costs, deposits, charges, revenue, or profit calculations.

## Data boundaries

- Regency-owned equipment remains in `data.items`, the existing source of truth.
- Supplier-hired equipment remains in `data.dryHireExternalItems`.
- Customer Dry Hire bookings remain in `data.dryHireBookings` and may reserve only Regency-owned equipment.
- Supplier hire orders remain in `data.dryHireSupplierOrders` and may create records only in the separate hired-in inventory.
- Supplier records remain in `data.dryHireSuppliers`.
- Existing legacy rate/cost fields are ignored and removed during Dry Hire normalisation. No financial values are rendered or collected.

## Customer Dry Hire workflow

- Record customer/organisation contact details and booking reference.
- Record hire start and end dates.
- Select equipment only from Regency-owned stock.
- Check availability across overlapping dates and reserve the requested quantities.
- Allow edits and cancellation; cancellation releases the reservation.
- Clearly identify customer collection and return. No Regency delivery or setup is part of this workflow.

## Supplier Hire workflow

- Maintain supplier contact records.
- Create a supplier hire order with supplier reference, hire dates, equipment descriptions, categories, quantities, and notes.
- Link the order to an existing event, AV job, or Portaloo job where applicable.
- Confirming an order creates matching hired-in inventory records in `data.dryHireExternalItems`, never in `data.items`.
- Track quantities returned and outstanding.
- Show the linked job and equipment quantities in the Dry Hire view so crew can see what is expected for each job.

## Shared state and cloud sync

- Use the existing `avtracker_v1` shared data object.
- Keep the existing `regency_state` cloud row and collection merge architecture. Do not add a new Supabase table for this module.
- Preserve Dry Hire supplier, supplier-order, hired-in inventory, and customer-booking collections in the existing local/cloud merge pipeline.
- Test offline persistence and multi-device sync before production promotion.

## Navigation

- Dry Hire replaces the bottom navigation Notifications destination.
- Notifications remain available from the header bell.
- The Notification Centre and its existing data model remain intact.

## Release guardrails

- Work on a feature branch.
- Do not merge to `main` or deploy until customer reservations, supplier job links, hired-in inventory separation, returns, offline use, and cloud sync have been tested.
