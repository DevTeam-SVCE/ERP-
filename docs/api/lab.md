# Lab portal — `/api/lab`

Access for every endpoint: role `lab_technician` on a **lab-portal** session
(the same account's other sessions → 403); scope = labs with an active,
unexpired `lab_staff_assignments` row for the technician (checked on every
request) — otherwise `404`. With no lab left, the lab portal closes (401).
Built in Phase 3 step 8; every change is audited. Frontend follow-ups:
[FRONTEND_CHANGES.md](../FRONTEND_CHANGES.md).
A technician reports to the lab's **faculty in-charge**; the in-charge acts on
issues and requests in the faculty portal ([faculty.md](faculty.md#lab-in-charge-scope-labs-where-faculty_incharge_id--me))
and can escalate to the HOD.

| Method | Path | Notes |
|---|---|---|
| GET | `/lab/dashboard` | one call |
| GET | `/lab/labs/:labId` | lab details, in-charge, equipment counts by status, today's bookings |
| GET · POST | `/lab/labs/:labId/equipment?status=` | ✎ list / register `{ name, category?, assetTag?, makeModel?, serialNumber?, quantity?, purchaseDate?, cost?, status?, notes? }` (status `working` default, `under_repair`, `out_of_order`, `condemned`) |
| PUT | `/lab/labs/:labId/equipment/:equipmentId` | ✎ any of the fields above; **condemned equipment is final** (409) |
| GET · POST | `/lab/labs/:labId/equipment/:equipmentId/maintenance` | ✎ log `{ maintenanceType: preventive|corrective|calibration|inspection, performedOn? (not future), nextDueOn?, vendor?, cost?, notes?, issueId?, equipmentStatus? }` — `equipmentStatus` updates the equipment in the same step (e.g. back to `working`) |
| GET · POST | `/lab/labs/:labId/issues?open=` | ✎ report `{ title, description, severity: low|medium|high|critical, equipmentId? }` → assigned to the in-charge (or escalated to the HOD when the lab has none; to the principal when the department has no HOD either — z_037; with no principal account it stays open, every admin is notified and it is listed at `GET /admin/lab-issues/unassigned`); whoever receives it is notified |
| GET · PUT | `/lab/labs/:labId/consumables` | stock and the lab's consumable requests · ✎ stock count `{ items: [{ consumableId, quantityInStock, unit?, reorderLevel? } | { name, quantityInStock, unit?, reorderLevel? }] }` (existing by id, new by name); `low` when at or below the reorder level |
| POST | `/lab/labs/:labId/consumable-requests` | ✎ `{ consumableId | itemName, quantity, justification? }` → the in-charge decides (faculty portal) and is notified; **409 `NO_LAB_INCHARGE`** when the lab has none |
| POST | `/lab/labs/:labId/consumable-requests/:requestId/cancel` | ✎ pending only (409 otherwise) |
| POST | `/lab/labs/:labId/consumable-requests/:requestId/fulfil` | ✎ approved only (409 otherwise); a stock item's quantity is added to stock |
| GET | `/lab/labs/:labId/bookings?date=` | read-only (default today) |
| — | requests | `POST /requests` (kind `staff`, with `labId`) — chain: in-charge → HOD → dean / principal |

## GET /lab/dashboard

```json
{
  "success": true,
  "data": {
    "technician": { "name": "Suresh P", "employeeId": "NTS014" },
    "labs": [
      { "labId": 3, "labCode": "CSL2", "name": "DBMS Lab", "department": "CSE",
        "inCharge": "Prof. Amit Patel",
        "equipment": { "working": 38, "underRepair": 2, "outOfOrder": 1 },
        "openIssues": [ { "issueId": 17, "title": "PC 4 not booting", "severity": "medium", "status": "acknowledged",
                          "assignedTo": "Prof. Amit Patel", "createdAt": "2026-10-03T05:00:00Z" } ],
        "lowStock": [ { "item": "Ethernet cable", "inStock": 3, "reorderLevel": 10, "unit": "nos" } ],
        "maintenanceDue": [ { "equipment": "UPS 2", "dueOn": "2026-10-20" } ],
        "todayBookings": [ { "start": "09:00", "end": "11:00", "class": "CSE 5A — 21CSL57", "faculty": "Prof. Amit Patel" } ]
      }
    ],
    "pendingConsumableRequests": 1
  }
}
```
