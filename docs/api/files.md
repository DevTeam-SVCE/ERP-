# Files — `/api/files` (A10)

Uploaded files are not public. Only **staff photos** are served statically
(`/uploads/photos/<random name>`, images only, `nosniff`) so `<img>` tags keep
working. Every other upload is downloaded through an authenticated route that
checks the caller against the record owning the file. Any other
`/uploads/...` path returns **404**.

| Method | Path | Who may download | |
|---|---|---|---|
| GET | `/api/files/faculty-documents/:documentId` | the owner, the HOD of the owner's department, admin | ID proofs, certificates |
| GET | `/api/files/meeting-documents/:documentId` | meeting creator, invited participants, admin, staff of the meeting's department (same rule as the document list) | deleted meetings: none |
| GET | `/api/files/transfers/:transferId` | admin | transfer supporting document |

- Auth: `Authorization: Bearer <token>` or the httpOnly `token` cookie.
- Not allowed, missing file, or a stored path outside the upload folder →
  **404** (a file's existence is not revealed). Wrong role → 403. No session → 401.
- Response: the file bytes. `Content-Disposition: inline` for PDF and images,
  `attachment` for everything else, with the original file name;
  `Cache-Control: private, no-store`; `X-Content-Type-Options: nosniff`.

## Where the links appear

| API | New field |
|---|---|
| `GET /api/faculty/me/documents`, `GET /api/faculty/:id/documents`, upload response | `downloadUrl` |
| `GET /api/meetings/:id/documents` | `download_url` |
| `GET /api/transfer/*` (lists / detail) | `documentDownloadUrl` |

`filePath` / `file_path` / `documentUrl` are still returned (unchanged) but
no longer open anything.

## Storage

| Folder | Names | Public |
|---|---|---|
| `uploads/photos` | `photo_<uuid>.<ext>` | yes |
| `uploads/documents` (faculty documents) | `doc_<uuid>.<ext>` | no |
| `uploads/meeting-documents` | `mtg_<uuid>.<ext>` (was `<timestamp>-<name>`) | no |
| `uploads/transfers` | `trf_<uuid>.<ext>` (was `uploads/<timestamp>-<n>.<ext>`) | no |
| `uploads/exports` | — | no |

Existing files keep their names and stored paths; they are now reachable only
through the routes above.

## Not on disk today

Assignments (`attachment_url`), submissions (`file_url`), fee receipts
(`receipt_url`), achievements (`certificate_url`), placements and request
attachments (`supporting_document_url`) store links only — there is no upload
endpoint for them yet. When later steps add uploads for these, they use this
store: a private folder, random names, and a `/api/files/<kind>/:id` route
with the same access rules as the record.
