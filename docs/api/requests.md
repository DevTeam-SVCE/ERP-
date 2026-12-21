# Requests engine — `/api/requests`

One engine for every request (leave, bonafide, fee waiver, class request, lab
requirement, parent concern …). Routing comes from `request_routes`
(requester kind × category × level → approver role + scope rule); the MD is never
an approver.

Default chains (z_024):

| Requester | Level 1 | Level 2 | Level 3 |
|---|---|---|---|
| student / CR / parent | class teacher of the student's section | HOD of that section's department | Dean (academic) or Principal (fees, administrative) |
| faculty | HOD of own department | Dean / Principal | — |
| lab technician | faculty in-charge of the lab | HOD of the lab's department | Dean / Principal |

A level that is overdue (`escalate_after`, default 3 days) moves to the next
level automatically (Q6) and the requester and both approvers are notified.

| Method | Path | Access | |
|---|---|---|---|
| GET | `/requests/types` | any session | types the caller may raise |
| POST | `/requests` | student, cr, parent, faculty, lab_technician | ✎ |
| GET | `/requests/mine` | any session — own requests (parent: also requests about linked children) | list |
| GET | `/requests/:id` | requester, or a current / past approver of it | 404 otherwise |
| POST | `/requests/:id/cancel` | requester, while not decided | ✎ |
| GET | `/requests/inbox` | approver roles — requests whose current level is the caller's role **and** scope | list |
| POST | `/requests/:id/decision` | current approver | ✎ `approve` / `reject` / `forward` |
| POST | `/requests/:id/escalate` | requester after the deadline | ✎ |

## POST /requests

```json
{
  "requestTypeId": 3,
  "subject": "Medical leave",
  "description": "…",
  "fromDate": "2026-09-01", "toDate": "2026-09-03",
  "onBehalfOfSectionId": null,
  "aboutStudentId": null,
  "attachmentUrl": null
}
```

- `onBehalfOfSectionId`: CR (own section, active CR) or class teacher only.
- `aboutStudentId`: required for parents; must be a linked child.

**201** `data` = the request as in `GET /requests/:id`.

## GET /requests/:id

```json
{
  "success": true,
  "data": {
    "requestId": 41, "type": "Leave", "category": "academic",
    "subject": "Medical leave", "description": "…",
    "fromDate": "2026-09-01", "toDate": "2026-09-03",
    "status": "under_review",
    "requester": { "kind": "student", "name": "Ananya R", "usn": "1SV22CS004", "section": "CSE 5A" },
    "onBehalfOf": null,
    "current": { "level": 1, "approverRole": "class_teacher", "approverName": "Prof. Meera Singh", "dueAt": "2026-09-04T09:00:00Z" },
    "timeline": [
      { "level": 1, "role": "class_teacher", "by": null, "status": "pending", "remarks": null, "at": "2026-09-01T08:02:11Z" }
    ],
    "createdAt": "2026-09-01T08:02:11Z"
  }
}
```

## GET /requests/inbox

Query: `status` (`pending` default | `decided`), `category`, `page`, `pageSize`.

```json
{
  "success": true,
  "data": [
    { "requestId": 41, "type": "Leave", "subject": "Medical leave", "requester": "Ananya R (1SV22CS004)",
      "section": "CSE 5A", "level": 1, "dueAt": "2026-09-04T09:00:00Z", "overdue": false, "createdAt": "2026-09-01T08:02:11Z" }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

## POST /requests/:id/decision

`{ "decision": "approve" | "reject" | "forward", "remarks": "…" }` — remarks
required for `reject` and `forward`. `approve` at the last level (or a level
marked final for the type) closes the request; otherwise it moves to the next
level. **409** `WORKFLOW_STEP_NOT_ALLOWED` when the caller is no longer the
current approver.
