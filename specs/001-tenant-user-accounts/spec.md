# Feature Specification: Gym Tenants and User Accounts

**Feature Branch**: `001-tenant-user-accounts`

**Created**: 2026-11-30

**Status**: Draft

**Input**: User description: "Gym tenants and user accounts. The platform hosts multiple gyms (tenants); each gyms data is isolated from other gyms. the platform has multiple user levels: an orchestration level that is tenant agnostic and is used to manage tenants; admins can manage the challenge set up for a tenant and the tenant users; users are the actual challenge participants. Admins and Users can belong to multiple gyms, they must have a means in the web app to switch which gym they are interacting with. Admins and users need a means to log in, log out, switch gyms, reset forgotten passwords. Each user must have a means to manage their demographic information (demographic information is global). Out of scope for this feature: challenge setup and administration, measurement and nutrition tracking."

## Clarifications

### Session 2026-11-30

- Q: When an admin invites an email that already has an account, is that person added straight
  away or only after accepting? → A: Only after accepting the invitation (by link or in the
  app); until then the gym cannot see their profile.
- Q: When an admin invites someone with no account, who enters their first and last name? →
  A: The invitee, when accepting and setting a password; admins enter only the email.
- Q: How does a join-link requester learn their request was approved or rejected? → A: Email on
  approval; rejection shown only in the app at their next sign-in.
- Q: Can people leave a gym themselves? → A: Participants can; admins must first be demoted or
  removed by another admin.
- Q: Should unconfirmed join-link sign-ups be deleted automatically, and when? → A: Yes, after
  7 days.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in and sign out (Priority: P1)

A person with an account (participant or gym admin) signs in with their email and password,
lands in the gym they belong to, and can sign out when finished — including on a shared device
at the gym.

**Why this priority**: Nothing else in the platform can be used without a secure way in and out.

**Independent Test**: With one gym and one member account set up, sign in with correct
credentials, confirm the member sees their gym, sign out, and confirm protected pages are no
longer reachable.

**Acceptance Scenarios**:

1. **Given** an active account that belongs to one gym, **When** the person signs in with the
   correct email and password, **Then** they are signed in and see that gym's home view.
2. **Given** a sign-in attempt with a wrong password or unknown email, **When** it is
   submitted, **Then** sign-in is refused with one generic message that does not reveal
   whether the email exists.
3. **Given** a signed-in person, **When** they sign out, **Then** their session ends and any
   further protected action requires signing in again.
4. **Given** repeated failed sign-in attempts for the same account or from the same source,
   **When** the limit is reached, **Then** further attempts are temporarily blocked.
5. **Given** an account that belongs to no active gym and is not an orchestrator, **When** the
   person signs in, **Then** they are told they have no active gym membership and see no gym
   data.

---

### User Story 2 - Orchestrator manages gyms (Priority: P1)

A platform orchestrator creates a new gym, names it, assigns its first admin, and can later
rename or deactivate it. The orchestrator works across all gyms and does not belong to any
single one.

**Why this priority**: A gym and its first admin must exist before anyone else can use it.

**Independent Test**: As an orchestrator, create a gym with a first admin; confirm the admin can
sign in to that gym; deactivate the gym; confirm its members can no longer reach it.

**Acceptance Scenarios**:

1. **Given** a signed-in orchestrator, **When** they create a gym with a unique name and a first
   admin's email, **Then** the gym exists and that person is invited as its admin; they become
   its admin once they accept (whether or not they already have an account).
2. **Given** an existing gym, **When** the orchestrator renames it, **Then** members see the new
   name.
3. **Given** an active gym, **When** the orchestrator deactivates it, **Then** its members can no
   longer access it, its data is kept, and reactivating it restores access.
4. **Given** a signed-in orchestrator, **When** they view the list of gyms, **Then** they see
   every gym with its status and admin count, but not participants' personal or demographic
   data.
5. **Given** a signed-in admin or participant, **When** they attempt any orchestrator action,
   **Then** it is refused.
6. **Given** a gym with no admin (its admin invitation was declined or expired), **When** the
   orchestrator invites an admin by email, **Then** an admin invitation is sent; **Given** a gym
   that already has an admin, **When** the orchestrator tries this, **Then** it is refused.

---

### User Story 3 - Admin manages gym members (Priority: P2)

A gym admin brings people into their gym, either by inviting them by email or by approving
requests from people who signed up with the gym's join link. The admin also sees who belongs
to the gym, changes a member's role, and removes members who leave.

**Why this priority**: Participants can only use the platform once an admin has brought them
into a gym.

**Independent Test**: As a gym admin, invite one participant by email and approve a second who
signed up with the join link. Confirm both can sign in to that gym. Promote one to admin, then
remove them and confirm they lose access to that gym only.

**Acceptance Scenarios**:

1. **Given** a signed-in admin, **When** they invite a new email address as a participant
   (entering only the email), **Then** that person receives an invitation; on accepting it
   they enter their first name, last name and a password, and then belong to the gym.
2. **Given** a signed-in admin, **When** they invite an email that already has an account (from
   another gym), **Then** that person receives an invitation they can accept (by link or in the
   app); only once accepted does the existing account gain membership, and no second account is
   created. Until then the gym cannot see their profile.
3. **Given** a signed-in admin, **When** they view the member list, **Then** they see only
   members of their current gym.
4. **Given** a member, **When** the admin changes their role between participant and admin,
   **Then** the new role applies the next time that member acts in this gym.
5. **Given** a member, **When** the admin removes them, **Then** they lose access to this gym,
   and their account and memberships in other gyms are unaffected.
6. **Given** a gym with exactly one admin, **When** that admin tries to remove themselves or
   demote themselves, **Then** the action is refused so the gym is never left without an admin.
7. **Given** a gym's join link, **When** a person without an account opens it and signs up with
   their first name, last name, email and a password, **Then** their account is created after
   they confirm their email, and their request to join the gym is pending.
8. **Given** a person who already has an account, **When** they open another gym's join link
   and sign in, **Then** a pending request to join that gym is created for their existing
   account.
9. **Given** a pending join request, **When** the requester signs in, **Then** they are told
   their request is awaiting approval and see no data from that gym.
10. **Given** pending join requests, **When** an admin approves one, **Then** the person becomes
    a participant of the gym and is emailed that they can now sign in; **When** an admin
    rejects one, **Then** no membership is created, no email is sent, and the person sees that
    the request was not approved the next time they sign in.
11. **Given** a gym's join link, **When** an admin turns it off or replaces it with a new one,
    **Then** the old link stops working and no new requests can be made with it.
12. **Given** a participant, **When** they choose to leave the gym from their profile, **Then**
    their membership in that gym ends, and their account and other memberships are unaffected.
13. **Given** an admin, **When** they try to leave the gym themselves, **Then** it is refused
    and they are told another admin must first demote or remove them.

---

### User Story 4 - Switch between gyms (Priority: P2)

A person who belongs to more than one gym chooses which gym they are working in and can switch
at any time. Everything they see and do applies only to the selected gym.

**Why this priority**: Required for multi-gym members, but most early users belong to one gym.

**Independent Test**: With one account belonging to two gyms (admin in one, participant in the
other), switch between them and confirm the visible data, role and actions change to match the
selected gym.

**Acceptance Scenarios**:

1. **Given** a person belonging to several gyms, **When** they sign in, **Then** they are placed
   in the gym they last used, or asked to choose if there is no previous choice.
2. **Given** a signed-in multi-gym person, **When** they switch to another of their gyms,
   **Then** all views show only that gym's data and their role in that gym.
3. **Given** a person with one gym, **When** they use the app, **Then** no gym switcher gets in
   their way, but the current gym's name is always visible.
4. **Given** a person who is removed from their current gym while signed in, **When** they next
   act, **Then** they are moved to another of their gyms (or told they have none) and see no
   data from the gym they left.

---

### User Story 5 - Reset a forgotten password (Priority: P2)

A person who has forgotten their password requests a reset by email, follows a single-use link,
and sets a new password.

**Why this priority**: Without self-service reset, every forgotten password becomes admin work.

**Independent Test**: Request a reset for an existing account, use the emailed link to set a new
password, sign in with it, and confirm the old password and the same link no longer work.

**Acceptance Scenarios**:

1. **Given** any email address, **When** a reset is requested, **Then** the same confirmation
   message is shown whether or not an account exists.
2. **Given** an existing account, **When** a reset is requested, **Then** a single-use link is
   sent to that email address and expires after 1 hour.
3. **Given** a valid reset link, **When** a new password meeting the password rules is set,
   **Then** the person can sign in with it, the old password stops working, and all their
   existing sessions are ended.
4. **Given** an expired or already-used link, **When** it is opened, **Then** it is refused and
   the person can request a new one.
5. **Given** many reset requests for the same email or from the same source, **When** the limit
   is reached, **Then** further requests are temporarily blocked.

---

### User Story 6 - Manage my profile (Priority: P3)

A person views and edits their own profile (demographic information): first name, last name
and email. The profile belongs to the person, not to a gym, so a change made once shows in every
gym they belong to.

**Why this priority**: Useful for keeping details current, but not needed to sign in or join a
gym.

**Independent Test**: Edit the last name while in gym A, switch to gym B, and confirm the new
value is shown; confirm an admin of gym A can view it and an admin of an unrelated gym cannot.

**Acceptance Scenarios**:

1. **Given** a signed-in person, **When** they update their first or last name with valid
   values, **Then** the change is saved and shown in every gym they belong to.
2. **Given** invalid values (e.g. an empty first name), **When** they save, **Then** the change
   is refused with a clear message per field.
3. **Given** a signed-in person, **When** they change their email, **Then** the change only takes
   effect after the new address is confirmed.
4. **Given** a signed-in person, **When** they change their password, **Then** their current
   password is required, and their other sessions are ended.
5. **Given** an admin, **When** they open a member's profile in their gym, **Then** they can view
   but not edit that member's profile.

---

### User Story 7 - Delete my account (Priority: P3)

A participant deletes their own account and all their personal data.

**Why this priority**: Required by the project constitution before launch, but rarely used.

**Independent Test**: Delete an account that belongs to two gyms; confirm the person can no
longer sign in and no gym's admin can see them or their data.

**Acceptance Scenarios**:

1. **Given** a signed-in person, **When** they request deletion and confirm with their password,
   **Then** their account, profile, all gym memberships and any pending join requests are
   removed and they are signed out.
2. **Given** a person who is the only admin of a gym, **When** they request deletion, **Then** it
   is refused until another admin is assigned to that gym.

---

### Edge Cases

- Someone is invited to a gym with an email that already has an account: they must accept the
  invitation before joining; on acceptance the existing account is linked and no duplicate
  account is created. Declining or letting it expire creates no membership.
- An invitation is never accepted: it expires after 7 days and the admin can resend it.
- A gym is deactivated while members are signed in: on their next action they are moved to
  another gym or told they have no active gym.
- A person is an admin in one gym and a participant in another: their permissions always follow
  the currently selected gym.
- A request names a gym the person does not belong to (e.g. an edited link): it is refused and
  reveals nothing about that gym, not even whether it exists.
- Two admins change the same member at the same time: the last change wins and both admins see
  the current state afterwards.
- Email addresses differ only in letter case: they are treated as the same account.
- Someone signs up with a join link using an email that already has an account: the page shows
  the same "check your email" message as a new sign-up (so it does not reveal which emails are
  registered), that address is emailed a message asking them to sign in and use the link, and no
  duplicate account is created.
- A person who is already a member, or already has a pending request, opens the same gym's join
  link: no duplicate request is created and they are told their current status.
- A person whose request was rejected opens the join link again: they can submit a new request.
- A join link for a deactivated gym is opened: it is refused like any invalid link.
- A self-registered person never confirms their email: their account stays unconfirmed, cannot
  sign in, and their request is not shown to admins. After 7 days the unconfirmed account and
  its request are deleted automatically, and the person can sign up again.
- A self-registered person misses the 24-hour confirmation link: signing up again only sends the
  "sign in to join" email, so they use "Forgot your password?" instead. Completing a reset proves
  they own the address, so it also confirms the account. *(Settled during implementation.)*
- Someone changes their email to an address that already has an account: the request is
  accepted like any other, and the confirmation link sent to that address is refused, so only
  the owner of that inbox learns it is taken. *(Settled during implementation.)*
- Every sign-up confirmation, email change and in-app action reached through an emailed link
  takes an explicit click, so email security scanners that open links do not use them up.
  *(Settled during implementation.)*
- The last orchestrator account cannot be removed.

## Requirements *(mandatory)*

### Functional Requirements

**Tenants (gyms)**

- **FR-001**: System MUST support multiple gyms (tenants), each with a unique name and an active
  or inactive status.
- **FR-002**: Every piece of gym-owned data MUST belong to exactly one gym. People MUST NOT be
  able to read, change or infer data of a gym they are not a member of.
- **FR-003**: Orchestrators MUST be able to create, rename, deactivate and reactivate gyms.
- **FR-004**: When creating a gym, an orchestrator MUST assign at least one admin by email.
- **FR-005**: Deactivating a gym MUST block all member access to it while keeping its data.

**Roles and memberships**

- **FR-006**: System MUST support three roles: orchestrator (platform-wide, not tied to any gym),
  admin (per gym) and participant (per gym).
- **FR-007**: A person MUST be able to belong to any number of gyms, with a role set separately
  in each.
- **FR-008**: Orchestrators MUST NOT see participants' profile or other personal data through
  orchestration features; they see gym-level information and admin contact emails only.
- **FR-009**: Admins MUST be able to invite a person to their gym by email as participant or
  admin, view their gym's members, change a member's role, and remove a member. The invite
  form MUST ask only for the email address and role; a person without an account MUST enter
  their own first name, last name and password when accepting the invitation.
- **FR-010**: Inviting an email that already has an account MUST NOT create a new account or a
  membership straight away. The person MUST accept the invitation (by link or in the app)
  before a membership is added to their existing account; they MAY decline it. Until accepted,
  the gym's admins MUST NOT see the invitee's profile beyond the email address they entered.
- **FR-011**: Invitations MUST be single-use and expire after 7 days; admins MUST be able to
  resend an expired invitation.
- **FR-012**: System MUST prevent any action that would leave an active gym with no admin.
- **FR-013**: System MUST prevent removal of the last orchestrator account.
- **FR-014**: Orchestrator accounts MUST be created only by an existing orchestrator, except for
  the first one, which is created when the platform is set up.

**Sign-in, sessions and gym switching**

- **FR-015**: People MUST be able to sign in with email and password, and sign out.
- **FR-016**: Failed sign-in MUST return one generic message that does not reveal whether the
  email is registered.
- **FR-017**: Sign-in attempts MUST be limited per account and per source; after 5 failures in
  15 minutes, further attempts MUST be blocked for 15 minutes.
- **FR-018**: Signed-in sessions MUST end after 30 days, or after 7 days without activity,
  whichever comes first.
- **FR-019**: People with more than one active gym MUST be able to see their gyms and switch the
  current gym at any time; the current gym's name MUST always be visible.
- **FR-020**: After sign-in, a person MUST be placed in the gym they last used if still
  available; otherwise their only gym, or asked to choose if they have several.
- **FR-021**: Every gym-scoped action MUST be checked against the person's membership and role
  in the current gym at the time of the action, so removals and role changes apply immediately.

**Password reset**

- **FR-022**: People MUST be able to request a password reset by email; the response MUST be the
  same whether or not the email is registered.
- **FR-023**: Reset links MUST be single-use and expire after 1 hour.
- **FR-024**: Completing a reset or changing a password MUST end all of that person's other
  sessions.
- **FR-025**: Reset requests MUST be limited to 3 per email per hour and limited per source.
- **FR-026**: Passwords MUST be at least 12 characters and MUST NOT match a list of commonly used
  passwords.

**Profile (demographic information)**

- **FR-027**: Each person MUST have one profile shared across all their gyms.
- **FR-028**: The profile (demographic information) MUST consist of exactly: first name, last
  name and email. No other personal details are collected by this feature.
- **FR-029**: People MUST be able to view and edit their own profile; first and last name MUST be
  required, at most 100 characters each, and validated with a clear per-field error message.
- **FR-030**: A change of email MUST take effect only after the new address is confirmed via a
  link sent to it.
- **FR-031**: Admins MUST be able to view, but not edit, the profiles of members and pending
  requesters of the gym they are currently in, and of no one else.
- **FR-032**: Profile data MUST NOT appear in logs, error messages or analytics.

**Account deletion**

- **FR-033**: People MUST be able to delete their own account after re-entering their password;
  deletion MUST remove their profile, all memberships and any pending join requests.
- **FR-034**: Deletion MUST be refused while the person is the only admin of any active gym.

**Joining a gym**

- **FR-035**: People MUST be able to join a gym in two ways: by accepting an admin's email
  invitation (FR-009), or by requesting to join through the gym's join link and being approved
  by an admin of that gym.
- **FR-036**: Each gym MUST have at most one active join link. Admins MUST be able to turn it on,
  turn it off, and replace it with a new one; turning it off or replacing it MUST make the old
  link stop working immediately.
- **FR-037**: A person without an account who opens a join link MUST be able to sign up with
  first name, last name, email and password; the account MUST only become usable after the
  email address is confirmed.
- **FR-038**: A person with an account who opens a join link MUST sign in, and a join request
  MUST be created for their existing account.
- **FR-039**: A join request MUST stay pending until an admin of that gym approves or rejects it.
  Approval MUST create a participant membership and email the requester that they can sign in;
  rejection MUST create none and MUST NOT send an email, and the requester MUST see the rejection
  the next time they sign in. Requesters MUST see no gym data while pending.
- **FR-040**: Admins MUST be able to see their gym's pending join requests (with each
  requester's profile) and approve or reject each one.
- **FR-041**: A person MUST NOT have more than one pending request for the same gym, and MUST NOT
  be able to request to join a gym they already belong to.
- **FR-042**: Join links MUST be unguessable, and opening an invalid, turned-off or replaced link
  MUST NOT reveal whether the gym exists.
- **FR-043**: Sign-ups and join requests through join links MUST be rate-limited per source.
- **FR-044**: Participants MUST be able to leave any of their gyms themselves; leaving MUST end
  only that membership. Admins MUST NOT be able to leave a gym themselves; another admin of that
  gym MUST demote or remove them first.
- **FR-045**: Accounts created through a join link whose email is not confirmed within 7 days
  MUST be deleted automatically, together with their pending join request.
- **FR-046**: Orchestrators MUST be able to invite an admin by email to a gym that currently has
  no admin, and MUST NOT be able to do so while the gym has at least one admin.

### Key Entities

- **Gym (tenant)**: A gym running challenges on the platform. Name, status (active/inactive).
  Owns all gym-scoped data.
- **Person (account)**: Someone who can sign in. Email (unique, case-insensitive), password
  credential, platform-level orchestrator flag. Exists independently of any gym.
- **Profile**: A person's demographic information: first name, last name and email. One per
  person, global across gyms.
- **Join link**: A gym's shareable, unguessable link for requesting to join. At most one active
  per gym; can be turned off or replaced.
- **Join request**: A person's request to join a gym through its join link. Status: pending,
  approved or rejected.
- **Membership**: Links a person to a gym with a role (admin or participant). A person has at
  most one membership per gym.
- **Invitation**: A pending, single-use, expiring offer for an email address to join a gym with a
  given role.
- **Session**: A signed-in period for a person. The gym they last worked in is remembered on
  the person, so it carries across sessions and devices.
- **Password reset request**: A single-use, expiring link issued to a person's email.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A returning member can sign in and reach their gym's home view in under 30 seconds
  on a phone.
- **SC-002**: A new participant can go from invitation email to signed in within 3 minutes.
- **SC-003**: A multi-gym member can switch gyms in 2 taps or fewer, from any screen.
- **SC-004**: A person who forgot their password can regain access in under 5 minutes without
  admin help.
- **SC-005**: Automated tests show zero cases where a member of one gym can read, change or
  detect another gym's data, for every gym-owned resource.
- **SC-006**: All sign-in, sign-out, switching, reset and profile flows are fully usable on a
  phone-sized screen.
- **SC-007**: A gym admin can add 10 participants in under 5 minutes, by invitation or by
  approving join requests.
- **SC-008**: A new participant can go from opening a join link to a submitted join request in
  under 3 minutes.
- **SC-009**: The platform supports the January challenge load (one gym, ~100 participants and
  ~10 admins) with all account actions completing in under 2 seconds.

## Assumptions

- Sign-in is by email and password only; no social or single sign-on for this feature.
- The platform can send email (invitations, password resets, email-change confirmation,
  join-request approval).
- Demographic information is limited to first name, last name and email, per the
  constitution's data-minimisation principle. Any further fields need a later spec.
- People who join through a join link always join as participants; admins are added only by
  invitation or by promoting an existing member.
- Admins are not notified of new join requests outside the app in this feature; they see
  pending requests when they open the member list.
- A person can hold only one role per gym; admins have all participant capabilities in that gym.
- Orchestrators do not also act as gym admins through orchestration features; if an orchestrator
  needs to work inside a gym, they are invited to it like anyone else.
- Removing someone from a gym removes their access only. What happens to their gym-specific
  challenge data is decided in the challenge feature specs.
- The data-retention policy after a challenge ends is out of scope here and will be defined in a
  later spec before launch, as the constitution requires.
- Out of scope: challenge setup and administration, measurement and nutrition tracking, audit
  history beyond what security requires, multi-factor authentication.
