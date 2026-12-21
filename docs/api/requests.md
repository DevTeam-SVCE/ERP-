# Requests engine — `/api/requests`

One engine for every request (leave, bonafide, fee waiver, class request, lab
requirement, parent concern …). Built in Phase 3 step 2.

## Routing

The chain comes from `request_routes` (requester kind × category × level →
approver role + scope rule). A request type can have its own chain in
`request_type_routes` (z_034; used by Branch Change), which replaces the
category chain for that requester kind. The MD is never an approver
(database CHECK on both tables). The old "Transfer" type is inactive
(replaced by Section Change / Branch Change); its open requests still work.

| Requester | Level 1 | Level 2 | Level 3 |
|---|---|---|---|
| student / CR / parent | class teacher of the student's section (parent: the child's section) | HOD of that section's department | dean (academic) or principal (fees, administrative) |
| faculty | HOD of own department (class teacher on behalf of a section: that section's department) | dean / principal | — |
| lab technician | faculty in-charge of the lab | HOD of the lab's department | dean / principal |

- A level with no active approver — or whose only approver is the requester
  (nobody approves their own request) — is recorded as `skipped` and the
  request goes to the next level.
- **Who decides** is data (`request_decision_rules`, z_032): request type +
  requester kind (or any) + length in days (or any) → decision role. The most
  specific rule wins (own kind before any kind, then the smallest `max_days`
  covering the request, then open-ended rules). Approval at that role's level
  decides; approval below it is a recommendation and moves the request up.
  If the role is not in the requester's chain, the top of the chain decides.
  No rule → `request_types.decision_level` (default 1 = first level). The
  point is fixed when the request is raised (`decidesAt` in the detail), so
  rule edits apply to new requests only. If no higher approver exists, a
  recommendation decides.

  | Type | Decided by |
  |---|---|
  | Leave (student) | ≤ 2 days: class teacher; longer: HOD |
  | Attendance Condonation, Re-test, Subject Change | dean |
  | Section Change (same department) | HOD |
  | Branch Change (department / branch) | principal — own chain: class teacher → HOD → dean → principal, so the dean recommends |
  | Transfer Certificate | principal |
  | NOC | HOD |
  | Fee Waiver, Scholarship | principal |
  | everything else (incl. faculty leave, Duty Leave) | first level |

  Length = calendar days from `fromDate` to `toDate`, inclusive.
  `requiresDates` types (Leave, Duty Leave) need `fromDate`. Rules are edited
  by the admin (API in step 13; until then in the database).
- **Reject** closes the request at any level. **Forward** moves it up without
  a recommendation. Both need remarks.

## Escalation (Q6)

- A level is overdue after `request_routes.escalate_after_days` (default 3)
  → the job moves the request one level up, marks the level `escalated`, and
  notifies the old approver(s), the new approver(s) and the requester.
- Only open requests (`submitted`, `under_review`); approved, rejected and
  withdrawn requests are never escalated.
- At the highest available level the timer stops (`dueAt: null`); nothing loops.
- **Escalate now:** the requester only, and only 24 hours after the request
  reached its current level (`actions.canEscalate`).
- The job never double-runs: it holds a database advisory lock while running
  (a second runner returns at once) and re-checks each row under
  `FOR UPDATE SKIP LOCKED` in its own transaction. Interval:
  `REQUEST_ESCALATION_INTERVAL_MINUTES` (default 10, 0 = off).

## Endpoints

| Method | Path | Access | |
|---|---|---|---|
| GET | `/requests/types` | student (incl. CR), parent, faculty, lab technician | types the caller may raise, with `requiresDates` and `decisionRules: [{ maxDays, decidedBy }]` for this requester |
| POST | `/requests` | same | ✎ raise |
| GET | `/requests/mine?status=&page=&pageSize=` | same | own requests; a parent also sees requests by or about linked children |
| GET | `/requests/inbox?status=pending\|decided&category=` | class teacher, HOD, faculty (lab in-charge), dean, principal | `pending`: requests at the caller's level **and** scope; `decided`: ones the caller decided |
| GET | `/requests/:id` | requester, linked parent, a past decider, or an approver of a level the request **reached** | 404 otherwise |
| POST | `/requests/:id/decision` | the current approver | ✎ `approve` / `reject` / `forward` |
| POST | `/requests/:id/cancel` | the requester, while open | ✎ withdraw |
| POST | `/requests/:id/escalate` | the requester, ≥ 24 h at the current level | ✎ |

Requests are raised from the student, parent, faculty / HOD and lab portals.
MD and admin sessions have no access (403).

## POST /requests

```json
{
  "requestTypeId": 3,
  "subject": "Medical leave",
  "description": "…",
  "fromDate": "2026-09-01", "toDate": "2026-09-03",
  "onBehalfOfSectionId": null,
  "aboutStudentId": null,
  "labId": null,
  "attachmentUrl": null
}
```

- `onBehalfOfSectionId`: an active CR (own section) or the class teacher of
  that section → otherwise 403.
- `aboutStudentId`: required for parents; must be a linked child → otherwise 404.
- `labId`: lab technicians; optional when they have exactly one lab.
- **400** wrong type for the requester, bad dates; **409** no approver available.

**201** `data` = the request as in `GET /requests/:id`.

## GET /requests/:id

```json
{
  "success": true,
  "data": {
    "requestId": 41, "type": "Leave", "category": "academic",
    "subject": "Medical leave", "description": "…", "status": "under_review",
    "requester": "Ananya R (1SV22CS004)", "requesterKind": "student", "section": "CSE 5A",
    "aboutStudent": null, "onBehalfOfSectionId": null,
    "fromDate": "2026-09-01", "toDate": "2026-09-03",
    "level": 2, "approverRole": "hod", "dueAt": "2026-09-07T09:00:00Z", "overdue": false,
    "current": { "level": 2, "approverRole": "hod", "approvers": ["Dr. Rajesh Kumar"],
                 "dueAt": "2026-09-07T09:00:00Z", "since": "2026-09-04T09:00:00Z" },
    "timeline": [
      { "level": 1, "role": "class_teacher", "status": "approved", "by": "Prof. Meera Singh",
        "remarks": "Genuine", "reachedAt": "2026-09-01T08:02:11Z", "decidedAt": "2026-09-04T09:00:00Z", "escalated": false },
      { "level": 2, "role": "hod", "status": "pending", "by": null, "remarks": null,
        "reachedAt": "2026-09-04T09:00:00Z", "decidedAt": null, "escalated": false }
    ],
    "decidesAt": { "level": 2, "approverRole": "hod" },
    "actions": { "canDecide": false, "canWithdraw": true, "canEscalate": false },
    "finalDecisionAt": null, "createdAt": "2026-09-01T08:02:11Z"
  }
}
```

Timeline statuses: `pending`, `approved`, `rejected`, `forwarded`, `escalated`,
`skipped`, `withdrawn`. Request statuses: `submitted` → `under_review` →
`approved` / `rejected` / `withdrawn`.

## GET /requests/inbox

```json
{
  "success": true,
  "data": [
    { "requestId": 41, "type": "Leave", "category": "academic", "subject": "Medical leave",
      "status": "submitted", "requester": "Ananya R (1SV22CS004)", "requesterKind": "student",
      "section": "CSE 5A", "aboutStudent": null, "level": 1, "approverRole": "class_teacher",
      "dueAt": "2026-09-04T09:00:00Z", "overdue": false,
      "fromDate": "2026-09-01", "toDate": "2026-09-03", "createdAt": "2026-09-01T08:02:11Z" }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

Pending items are ordered by due time (most urgent first).

## POST /requests/:id/decision

`{ "decision": "approve" | "reject" | "forward", "remarks": "…" }` — remarks
required for `reject` and `forward`. Returns the updated request.
**409** `WORKFLOW_STEP_NOT_ALLOWED` when the caller is not (or no longer) the
current approver, or there is no higher level to forward to.

## Notifications and audit

Each step writes one `audit_logs` row (module `requests`: `REQUEST_CREATED`,
`REQUEST_RECOMMENDED`, `REQUEST_FORWARDED`, `REQUEST_APPROVED`,
`REQUEST_REJECTED`, `REQUEST_WITHDRAWN`, `REQUEST_ESCALATED`,
`REQUEST_ESCALATION_EXHAUSTED`) and notifications with
`category = 'request'`, `entity_type = 'request'`, `entity_id = <requestId>`
for deep links.
