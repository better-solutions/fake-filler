# storage.managed for team config

Type: research
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

Can `chrome.storage.managed` carry a shared team config to an internal extension? Answer for macOS (and Windows if cheap) **without** a corporate MDM, for an extension that is unpacked or unlisted on the Web Store:

- **Schema.** How `storage.managed_schema` is declared, and its size and shape limits.
- **Setting a policy locally.** On a dev machine: macOS `defaults`/plist under `com.google.Chrome.extensions.<id>`, Windows registry. Does it work with an unpacked extension's ID? What happens when the ID is not stable?
- **Updates.** How a policy change reaches the extension (`storage.onChanged` with area `managed`), and whether it needs a browser restart.
- **Writability.** It is read-only to the extension. What is the usual pattern for layering personal overrides on top?
- **Alternative.** How it compares with export/import of a JSON file, or fetching a config URL (needs host permission).

## Answer

- **Verdict:** not the v1 channel. It works for an unpacked extension (Chrome does not check the install location), but with no MDM every machine needs an admin step, and changes have to be re-pushed to each machine.
- **macOS:** only *forced* values count, which means a user-approved `.mobileconfig` for `com.google.Chrome.extensions.<id>`. A plain `defaults write` comes in as "recommended" and is silently dropped. **Windows:** `HKLM/HKCU\Software\Policies\Google\Chrome\3rdparty\extensions\<id>\policy`. Extension policy is not filtered on unmanaged machines.
- **ID:** an unpacked ID is a hash of the load path, so pin it with manifest `key` (WXT `manifest.key`). A wrong ID gives a silent `{}`.
- **Updates:** `storage.onChanged` with area `managed`, with no restart. Changes are picked up by a file watcher or GP notification, the 15-minute poll, or "Reload policies" on `chrome://policy`.
- **Layering, if adopted later:** `defaults < managed < local deltas`, plus an optional `locked` key list. The store is read-only ("This is a read-only store").
- **v1:** JSON export/import validated by valibot (ticket 18). The config URL is deferred because it needs a host permission. Revisit managed storage together with the Distribution item, for example enterprise force-install.

[findings](../research/storage-managed-for-team-config.md)
