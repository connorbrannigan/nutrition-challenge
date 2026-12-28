# Feature Specification: Super-Admins Manage Gyms

**Feature Branch**: `002-super-admin`

**Created**: 2026-12-20

**Status**: Draft

**Input**: User description: "We are going to build the super-admin feature. These admins have the ability to add/remove gyms - in the next feature, they will also have the ability to add/remove users from a gym. a Super-admin, like all users, will have basic demographic information (firstname, lastname, email, password) - email and password will be used for login. A super-admin cannot be a gym admin or user - track super-admin credentials in a separate table to avoid conflicts on email address."

## Clarifications

### Session 2026-12-20

- Q: Is a removed gym deleted permanently, or deactivated so it can be restored? → A: Deactivated:
  hidden and locked, restorable later with its data kept.
- Q: Can super-admins add and remove other super-admins on a page? → A: No, only with server
  commands run by the operator.
- Q: How does a super-admin reset a forgotten password? → A: Only with a server command, for now.
  An emailed reset link may come with gym accounts.
- Q: Should gym state changes be recorded? → A: Yes. Every change records who made it (the
  super-admin's ID), the old and new state, and when.
- Q: What must a password contain? → A: At least 12 characters, with an uppercase letter, a
  lowercase letter and a number. Allowed: letters A–Z and a–z, numbers, hyphens and the common
  symbols `! @ # $ % ^ & * _ + = . ? , : ; ~`. Everything else is refused.
- Q: Can super-admins manage their own account? → A: Yes: show a typed password, edit their own
  details, and change their password by giving the current one.

## User Scenarios & Testing *(mandatory)*

A **super-admin** runs the platform rather than a gym. Super-admins sit above all gyms, belong to
none, and are the constitution's tenant-agnostic "orchestrator" role. In this feature they sign in
and add and remove gyms. Adding people to gyms comes in the next feature.

### User Story 1 - Super-admin signs in, out and manages their own account (Priority: P1)

The person running the server creates the first super-admin account from the server's command
line, because no one is signed in yet who could create it on a page. That super-admin then signs
in with their email and password on the super-admin sign-in page, and signs out when finished.
While signed in, they can correct their own name and email, and change their password.

**Why this priority**: Every other super-admin action needs a secure way in and out, and the
first account must exist before anything else can happen.

**Independent Test**: On a fresh database, create a super-admin with the server command, sign in
on a phone with the right details, see the (empty) super-admin home, sign out, and confirm the
home can no longer be reached without signing in again.

**Acceptance Scenarios**:

1. **Given** no super-admin exists, **When** the operator runs the create command with a first
   name, last name, email and password, **Then** the account exists and can sign in.
2. **Given** a super-admin account, **When** they sign in with the correct email and password,
   **Then** they are signed in and see the super-admin home.
3. **Given** a sign-in attempt with a wrong password or an unknown email, **When** it is
   submitted, **Then** it is refused with one message that does not reveal whether the email has
   an account.
4. **Given** repeated failed sign-in attempts, **When** the limit is reached, **Then** further
   attempts are blocked for a while, even with the correct password.
5. **Given** a signed-in super-admin, **When** they sign out, **Then** their session ends and any
   further super-admin page or action needs a new sign-in.
6. **Given** someone who is not signed in as a super-admin, **When** they try any super-admin page
   or action, **Then** it is refused and no data is shown or changed.
7. **Given** the operator runs the create command with an email that a super-admin already uses
   (in any letter case), **When** it runs, **Then** it is refused and the existing account is
   unchanged.
8. **Given** a super-admin who has forgotten their password, **When** the operator runs the
   reset command with their email and a new password, **Then** the old password stops working,
   the new one works, and any session they had is ended.
9. **Given** two super-admins, **When** the operator runs the remove command for one of them,
   **Then** that account can no longer sign in and any session it had is ended; **Given** only
   one super-admin, **When** the operator tries to remove it, **Then** it is refused.
10. **Given** any password field, **When** the super-admin chooses to show the password, **Then**
    what they typed is visible, and choosing to hide it masks it again.
11. **Given** a signed-in super-admin, **When** they change their first name, last name or email,
    **Then** the change is saved and shown at once, and from then on they sign in with the new
    email.
12. **Given** a signed-in super-admin, **When** they change their email to one another
    super-admin uses (in any letter case), **Then** it is refused and nothing changes.
13. **Given** a signed-in super-admin, **When** they give their current password and a new one
    that meets the rules, **Then** only the new password works from then on, their other
    sessions end, and they stay signed in here.
14. **Given** a signed-in super-admin, **When** they give a wrong current password, or a new one
    that breaks the rules, **Then** the password is not changed and they are told why; wrong
    current passwords count toward the sign-in block (FR-010).
15. **Given** a device set to dark mode, **When** anyone opens any page, **Then** it shows in the
    dark theme; on a device set to light, the light theme.
16. **Given** a signed-in super-admin on **Your account**, **When** they choose Light, Dark or
    Match device, **Then** every page switches at once, and the choice is kept in this browser
    after a reload or signing out.

---

### User Story 2 - Super-admin adds gyms (Priority: P1)

A signed-in super-admin sees the list of gyms and adds a new one by entering its name.

**Why this priority**: A gym must exist before anyone can be added to it in the next feature.

**Independent Test**: Signed in as a super-admin, add two gyms, confirm both appear in the list
in name order, and confirm a third with an existing name (different letter case) is refused.

**Acceptance Scenarios**:

1. **Given** a signed-in super-admin, **When** they choose **Add gym** above the table and save a
   new name in the window that opens, **Then** the window closes, the table shows the active gyms
   on the page that holds the new gym, and "<name> added." shows for 5 seconds.
2. **Given** a gym named "Iron Works", **When** a super-admin adds " iron works ", **Then** it is
   refused with a message that the name is already used.
3. **Given** a signed-in super-admin, **When** they submit an empty name or one over 100
   characters, **Then** it is refused with a message saying what to fix, and nothing is added.
4. **Given** more than 25 active gyms, **When** a super-admin views the gyms, **Then** the table
   shows active gyms 25 to a page, sorted by name, each row with the name, the date added beneath
   it and the row's buttons at the right, and the header counts the active and removed gyms.
5. **Given** a super-admin adds a gym, **When** the gym's state changes are looked at, **Then**
   there is one record of that super-admin changing it from no state to active, with the time.

---

### User Story 3 - Super-admin removes and restores gyms (Priority: P2)

A signed-in super-admin removes a gym that was added by mistake or no longer uses the platform,
after confirming they mean it. Removing a gym deactivates it: it leaves the main list and is
locked, but nothing in it is deleted, and a super-admin can restore it later.

**Why this priority**: Needed to correct mistakes and retire gyms, but adding gyms comes first.

**Independent Test**: Signed in as a super-admin, add a gym, start removing it and cancel, then
remove it with confirmation and confirm it has left the main list and appears among removed gyms.
Restore it and confirm it is back in the main list.

**Acceptance Scenarios**:

1. **Given** an active gym, **When** the super-admin chooses to remove it, **Then** they are asked
   to confirm, naming the gym, before anything changes.
2. **Given** the confirmation, **When** they cancel, **Then** the gym is unchanged.
3. **Given** the confirmation, **When** they confirm, **Then** the gym leaves the active gyms,
   the Removed count goes up by one, and choosing **Removed** shows it with the date it was
   removed.
4. **Given** a removed gym, **When** a super-admin restores it, **Then** it is back in the main
   gym list, unchanged.
5. **Given** a gym that another super-admin has just removed, **When** a super-admin tries to
   remove it again, **Then** they are told it is already removed, and the list refreshes.
6. **Given** a removed gym named "Iron Works", **When** a super-admin adds a gym called
   "Iron Works", **Then** it is refused, and they are told a removed gym has that name and can be
   restored instead.
7. **Given** a super-admin removes a gym and another restores it, **When** the gym's state changes
   are looked at, **Then** there is a record for each, in order: who made it, active to removed,
   then removed to active, each with its time. A refused or cancelled change leaves no record.

---

### Edge Cases

- **Same email as a gym account**: a super-admin's email may also be used for a gym account in a
  later feature. The two are separate accounts with separate passwords. Signing in on the
  super-admin page only ever checks super-admin accounts, and vice versa.
- **Email letter case and spaces**: `Jo@Example.com ` and `jo@example.com` are the same email for
  sign-in and for the duplicate check.
- **Names**: first and last names accept any language's letters, accents, apostrophes, hyphens and
  spaces; surrounding spaces are removed.
- **Session ends mid-action**: if a session has expired, the action is refused, nothing changes,
  and the super-admin is sent to sign in again.
- **Database unavailable**: sign-in and gym actions show a "try again shortly" message, change
  nothing, and do not reveal any details.
- **Unknown emails are rate-limited too**, so the block cannot be used to discover which emails
  have accounts.
- **Two super-admins add the same gym name at once**: exactly one succeeds; the other is told the
  name is used.
- **The last super-admin**: the platform must never be left with no super-admin; see FR-013.
- **A super-admin is removed after changing gyms**: their records of gym state changes stay,
  with their ID.
- **A state change fails part-way**: the gym and its record change together or not at all.

## Requirements *(mandatory)*

### Functional Requirements

**Super-admin accounts**

- **FR-001**: A super-admin account MUST hold a first name, last name, email address and password.
  First and last name are required, 1 to 100 characters after removing surrounding spaces.
- **FR-002**: Emails MUST be a valid address format, and MUST be unique among super-admin
  accounts, ignoring letter case and surrounding spaces.
- **FR-003**: Super-admin accounts MUST be kept apart from gym accounts (gym admins and
  participants, from the next feature). The same email MAY be used for both without conflict.
  A super-admin account MUST NOT give any access as a gym admin or participant, and a gym account
  MUST NOT give any super-admin access.
- **FR-004**: The person running the server MUST be able to create a super-admin account with a
  server command, giving first name, last name, email and password. There MUST be no public
  sign-up for super-admins.
- **FR-005**: A password MUST be 12 to 128 characters and contain at least one uppercase letter,
  one lowercase letter and one number. It MAY contain hyphens and the symbols
  `! @ # $ % ^ & * _ + = . ? , : ; ~`. Any other character (spaces, quotes, backslashes, `<`,
  `>`, accented or non-English letters) MUST be refused. These rules apply whenever a password
  is set; a password set before them still signs in. Passwords MUST NOT be stored or shown in
  readable form anywhere, including the command's output, except on the screen of the person
  typing it when they choose to show it (FR-022).
- **FR-006**: Super-admin accounts MUST be added and removed only with server commands run by
  the operator; there MUST be no page or published-interface action for it. Removing an account
  MUST end any session it has.
- **FR-007**: The operator MUST be able to set a new password for a super-admin with a server
  command, given their email. The old password MUST stop working and any session they have MUST
  end. There is no self-service reset of a forgotten password in this feature.
- **FR-022**: Every password field MUST let the person typing show and hide what they typed. It
  MUST start hidden.
- **FR-023**: A signed-in super-admin MUST be able to change their own first name, last name and
  email, under the rules of FR-001 and FR-002. No password is needed for this.
- **FR-024**: A signed-in super-admin MUST be able to change their own password by giving their
  current password and a new one that meets FR-005. On success the old password MUST stop
  working and every other session of theirs MUST end; the current one continues. A wrong
  current password MUST change nothing and MUST count as a failed sign-in for FR-010.

**Signing in and out**

- **FR-008**: Super-admins MUST sign in with email and password on a super-admin sign-in page
  that is separate from the gym sign-in, and that checks only super-admin accounts.
- **FR-009**: A failed sign-in MUST show one message for both a wrong password and an unknown
  email, and MUST NOT take noticeably longer or shorter for either.
- **FR-010**: After 5 failed sign-in attempts for one email within 15 minutes, sign-in for that
  email MUST be blocked for 15 minutes. After 20 failed attempts from one source within
  15 minutes, sign-in from that source MUST be blocked for 15 minutes. Both apply whether or not
  the email has an account.
- **FR-011**: Signing out MUST end the session at once. A session MUST also end 12 hours after
  sign-in.
- **FR-012**: Every super-admin page and action MUST require a signed-in super-admin. Anyone else
  MUST be refused without being shown or able to change any data.
- **FR-013**: The platform MUST always keep at least one super-admin account; any action that
  would remove the last one MUST be refused.

**Gyms**

- **FR-014**: Removing a gym MUST deactivate it, not delete it: nothing in it is deleted, it
  leaves the main gym list, and (from the next feature) its members can no longer reach it. A
  signed-in super-admin MUST be able to see removed gyms, with the date each was removed, and
  restore any of them to active, unchanged.
- **FR-015**: A signed-in super-admin MUST be able to add a gym by name. The name is required, 1
  to 100 characters after removing surrounding spaces, and unique among all gyms, active or
  removed, ignoring letter case and surrounding spaces.
- **FR-016**: A signed-in super-admin MUST be able to see every active gym with its name and the
  date it was added, sorted by name, in one table of 25 gyms a page. The table's header counts
  active and removed gyms; it shows active gyms first, and choosing **Removed** switches it to
  removed gyms, each with the date removed. Gyms are added from an **Add gym** window opened from
  above the table.
- **FR-017**: Removing a gym MUST ask for confirmation naming the gym, shown over that gym's row,
  and MUST change nothing if cancelled.
- **FR-025**: Messages that something worked ("<name> added.", "removed.", "restored.") MUST
  disappear after 5 seconds. Messages that something was refused stay until the next action.
- **FR-026**: Every page MUST be fully readable in a light and a dark theme. Pages MUST follow the
  device's light or dark setting until a choice is made. A signed-in super-admin MUST be able to
  choose Light, Dark or Match device on **Your account**; the choice MUST apply to every page at
  once and be kept in this browser. (Saving it to the profile comes in a later feature.)
- **FR-021**: Every gym state change (added, removed, restored) MUST be recorded with the ID of the
  super-admin who made it, the old state (none when added), the new state and the time. The
  record MUST be saved together with the change, so neither exists without the other. Records
  MUST never be changed or deleted, and MUST be kept when the super-admin's account is removed.

**Cross-cutting**

- **FR-018**: Names, emails and passwords MUST NOT appear in logs or error messages.
- **FR-019**: Every super-admin page MUST be fully usable on a phone-sized screen (360 px wide).
- **FR-020**: Everything a super-admin does on a page MUST also be possible through the service's
  published interface, so that a future app can do the same.

### Key Entities

- **Super-admin**: a person who runs the platform. First name, last name, email (unique among
  super-admins), password (kept only in unreadable form), date added. Belongs to no gym.
- **Gym**: an organization that runs challenges on the platform. Name (unique), date added, and
  status: active, or removed with the date it was removed. In the next feature, gym admins and
  participants will belong to a gym.
- **Gym state change**: a permanent record of one change to a gym's state. The gym, the
  super-admin's ID, the old state (none, active or removed), the new state and the time.
- **Super-admin session**: proof that a super-admin is signed in. Starts at sign-in; ends at
  sign-out or 12 hours after sign-in.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On a freshly deployed server, the operator can create the first super-admin and
  sign in within 5 minutes, following the guide.
- **SC-002**: A signed-in super-admin can add a gym from a phone in under 1 minute.
- **SC-003**: 100% of super-admin pages and actions are refused to anyone not signed in as a
  super-admin, shown by automated tests covering each one.
- **SC-004**: During the full automated test run, no name, email or password appears in the
  service's logs.
- **SC-005**: Wrong-password and unknown-email sign-ins cannot be told apart by their message, and
  their response times differ by less than 100 ms on average.

## Assumptions

- **"Remove a user from a gym" is the next feature.** This feature adds no gym admins or
  participants, and no gym sign-in.
- **Gyms have only a name for now.** Address, contact details, logo and renaming a gym are left
  out until a spec needs them.
- **Super-admins are few** (1 to 3 people), so no search or paging is needed in any list.
- **The user asked for super-admin credentials to be stored separately from gym accounts**, so an
  email can belong to both without conflict. How that is stored is decided in `/speckit-plan`.
- **No email is sent in this feature.** Password resets are done by the operator (FR-007), so
  this feature works on the server before real email is approved.
- **Removed gyms are never deleted in this feature.** Permanent deletion, and how long a removed
  gym's data is kept, are decided before real participant data is stored (constitution IV).
- **Gym state changes are recorded but not shown** on any page in this feature; they can be read
  in the database. A page for them can come with a later spec.
- **No other changes are recorded**: sign-ins and the server commands are not logged.
- **A forgotten password is reset by the operator** with the server command (FR-007); there is
  no emailed reset link in this feature.
