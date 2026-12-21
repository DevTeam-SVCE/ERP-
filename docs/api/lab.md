# Lab portal — `/api/lab`

Access for every endpoint: role `lab_technician`; scope = labs with an active
`lab_staff_assignments` row for the technician (`v_user_labs`) — otherwise `404`.
A technician reports to the lab's **faculty in-charge**; the in-charge acts on
issues and requests in the faculty portal ([faculty.md](faculty.md#lab-in-charge-scope-labs-where-faculty_incharge_id--me))
and can escalate to the HOD.

| Method | Path | Notes |
|---|---|---|
| GET | `/lab/dashboard` | one call |
| GET | `/lab/labs/:labId` | lab details, in-charge, today's bookings |
| GET · POST · PUT | `/lab/labs/:labId/equipment` | ✎ register / update equipment (status `working`, `under_repair`, `out_of_order`, `condemned`) |
| POST | `/lab/labs/:labId/equipment/:equipmentId/maintenance` | ✎ maintenance log |
| GET · POST | `/lab/labs/:labId/issues` | ✎ report an issue → assigned to the in-charge (or the HOD when the lab has none) |
| GET · PUT | `/lab/labs/:labId/consumables` | ✎ stock |
| POST | `/lab/labs/:labId/consumable-requests` | ✎ → in-charge decides |
| GET | `/lab/labs/:labId/bookings?date=` | read-only |
| — | requests | `POST /requests` (kind `staff`) — chain: in-charge → HOD → dean / principal |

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
