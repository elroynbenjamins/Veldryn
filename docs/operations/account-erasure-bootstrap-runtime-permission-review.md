# Bootstrap runtime permission preflight — review only

The restricted NOLOGIN role is not a deployable login. Run this read-only audit
against the exact installed candidate in an approved disposable environment
before assigning any runtime membership. Do not execute it as a migration.
No changes to PUBLIC, shared extension privileges or existing client roles
are authorized by this audit.

Managed rehearsal of the 50-script composition: private schema exposes exactly
one function (the intended SECURITY DEFINER bootstrap gateway), no application
relations. Auth, Storage, extensions, vault and other non-public schemas except
net are inaccessible. Public schema exposes 30 invoker routines, no relations.
The net schema exposes 12 invoker routines and two relations; database TEMP is
available. These are effective catalog permissions, not proof of exploitable
actions. Existing shared grants must be traced and reviewed. Do not revoke
PUBLIC grants globally without evaluating all dependent roles and workers.

Before release:
- Create a dedicated runtime login only after the actual login and memberships
  are audited; use server-side secret storage and a verified TLS connection.
- Ensure no unapproved extension access (including network enqueue and response
  data), application relations, or privileged functions is reachable.
- Restrict session bootstrap to the verified Auth entry point. Do not grant the
  gateway to anon/authenticated/service_role or expose it through REST.
- Review all reachable public invoker functions and temporary-table privileges.
- Recheck actual effective permissions after membership, credential and
  connection configuration. This candidate cannot certify that configuration.

Storage removals require separately enforced all-writer exclusion, including
signed uploads, multipart and privileged writers. Metadata absence is not
physical proof. Never blindly redispatch a reserved path. The current worker
blocks stage four while any removal reservation remains. Independent physical
verification and approved receipt minimization are intentionally outstanding.
