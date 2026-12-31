# NAMO ORG Security Specification

## 1. Data Invariants
1. **Strict Admin Gate**: Only a verified account with `email == 'lendeayush01@gmail.com'` and `email_verified == true` (or explicitly seeded in `/admins/{uid}`) may mutate tournaments, scrims, leaderboard scores, CMS content, bans, notifications, activity logs, or approve/reject registrations and premium memberships.
2. **PII Isolation**: Emails and WhatsApp numbers are never stored in public `/users/{userId}` or `/teams/{teamId}` documents. They live strictly in `/usersPrivate/{userId}` and `/teamPrivate/{teamId}`, readable only by the owner/captain or the authorized Founder Admin.
3. **Immutable Ownership & Timestamps**: `uid`, `captainUid`, `userId`, and `createdAt` cannot be modified after creation.
4. **No Self-Promotion or Self-Approval**: Users cannot set `isPremium: true`, `isBanned: false`, `paymentVerified: true`, or approve their own event registration (`status: 'approved'`).
5. **No Score Tampering**: Only the Founder Admin can create/update `/leaderboard/{entryId}` and `/scoreAuditLogs/{logId}`. Official competitive points remain separate from `premiumBonus`.
6. **Stream Secret Protection**: OBS/RTMP ingest URLs and stream keys live in `/streamSecrets/{streamId}`, readable strictly by admin or assigned `streamerUid`.
7. **Support Ticket Isolation**: Players can only read/list/reply to their own support tickets; only admin can read all tickets, resolve/close/reopen them, or reply as `'admin'`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: `{ email: "lendeayush01@gmail.com", email_verified: false }` reading `/activityLogs`.
2. **Self-Granted Premium**: User updates `/users/{uid}` with `{ isPremium: true }`.
3. **Self-Verified Payment**: User updates `/usersPrivate/{uid}` with `{ paymentVerified: true, membershipStatus: "active" }`.
4. **Self-Approved Registration**: Captain creates `/registrations/{id}` with `{ status: "approved" }`.
5. **Shadow Ghost Field**: User updates `/users/{uid}` with `{ displayName: "Pro", role: "admin" }`.
6. **Cross-User PII Read**: Authenticated user A reads `/usersPrivate/{userB}`.
7. **Leaderboard Tampering**: Regular user creates or updates `/leaderboard/{entryId}` with `{ officialTotal: 999 }`.
8. **Score Audit Deletion**: Any user (even admin) deletes `/scoreAuditLogs/{logId}`.
9. **Support Ticket Spoofing**: User sends a message inside `/supportTickets/{id}/messages/{mid}` with `{ senderRole: "admin" }`.
10. **Cross-User Ticket Read**: User A reads or lists `/supportTickets/{ticketOfUserB}`.
11. **ID Poisoning**: Creating `/teams/{1.5KB_invalid_id}` containing spaces or slashes.
12. **Unauthorized Stream Secret Read**: Regular player reads `/streamSecrets/{streamId}` to steal OBS stream keys.
