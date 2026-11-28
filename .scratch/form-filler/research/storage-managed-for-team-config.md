# storage.managed for team config

Ticket: [17](../issues/17-storage-managed-for-team-config.md) · Sources: developer.chrome.com, chromium.org, Chromium source (chromium.googlesource.com, `main`), support.google.com/chrome/a (fetched 2026-11-28).
Labels: **[doc]** = stated by a primary source (Chromium source counts) · **[inferred]** = my reading of the docs/source · **[verify]** = not stated anywhere I could find; test it in a prototype.

## Recommendation

1. **Do not make `storage.managed` the v1 team-config channel.** It works mechanically for an unpacked extension, but without an MDM each dev/QA machine needs an admin-level, per-machine install step (a user-approved `.mobileconfig` on macOS, a registry write on Windows). A plain `defaults write` on macOS is **silently ignored**. Changing config means re-pushing that artifact to every machine. For an internal team with no MDM, that costs more than it gives.
2. **v1: share team config as a JSON file (export/import), validated by the same valibot settings schema.** This needs no new permissions and no admin rights, and it works the same on every OS. It fits the existing `storage.local` + versioned + valibot design (ticket 12). The sharing UX belongs to ticket 18.
3. **Pin the extension ID now anyway.** Add a `key` to the manifest through WXT's `manifest.key`. An unpacked ID is a hash of the load path, so without a `key` it differs per checkout. Any per-ID mechanism, such as policy, an `externally_connectable` allow-list or a bug report that names the ID, needs a stable ID.
4. **Keep `storage.managed` as a later option, tied to the open "Distribution to the team" item.** If the team ever moves to enterprise force-install (MDM or Chrome Enterprise Core), managed storage becomes cheap: add `storage.managed_schema` and merge it in as a **defaults layer**: `built-in defaults < managed < user's storage.local overrides`, or `managed` last for keys the team wants to lock. Listen to `storage.onChanged` with `areaName === 'managed'`.
5. **Defer the config URL.** A fetched config needs a host permission for that URL or `<all_urls>`, plus a hosting place and an auth story. It only pays off if the team wants push-style updates. If so, it is a small addition later: an optional host permission for one origin, and a fetch on popup/options open.

## Schema (`storage.managed_schema`)

- Declared as `"storage": { "managed_schema": "schema.json" }` in the manifest. The file is a JSON Schema that Chrome validates strictly. [doc] https://developer.chrome.com/docs/extensions/reference/manifest/storage
- Chrome's rules: the top level must be `type: "object"` and cannot have `additionalProperties`. Every schema needs either `$ref` or exactly one `type`. Types are `boolean`, `integer`, `number`, `string`, `array` (with `items`) and `object` (with `properties`/`additionalProperties`). `id` names a sub-schema and `$ref` reuses it, including recursively. `title`/`description` are shown to admins. [doc] manifest/storage
- An invalid schema stops the extension from loading. A policy value that does not conform "won't be published by the `storage.managed` API". [doc] manifest/storage
- **Size limits:** none documented for the managed area. [verify] Nested objects and arrays are allowed, so a structured config (custom rules, profiles) can be expressed. On Windows, an object or array value goes into the registry as a JSON string. [inferred] from the chromium.org example .reg, which is itself marked "hasn't been verified yet".
- Only extensions whose manifest declares `storage.managed_schema` get a managed store. Chrome does **not** check the install location (unpacked, policy-installed or Web Store). [doc] Chromium `chrome/browser/extensions/api/storage/managed_value_store_cache.cc` (`UsesManagedStorage`)
- Extensions with a schema are listed on `chrome://policy` along with their configured values. [doc] https://www.chromium.org/administrators/configuring-policy-for-extensions/

## Setting a policy locally, without an MDM

### macOS

- Chrome reads the extension's policies from the preferences domain `com.google.Chrome.extensions.<id>` (`<app id>.extensions.<component id>`). [doc] chromium.org page; Chromium `components/policy/core/common/policy_loader_mac.mm` (`LoadPolicyForDomain`)
- **Only *forced* values count.** The loader marks a value `MANDATORY` if `CFPreferences` reports it forced and `RECOMMENDED` otherwise. [doc] `policy_loader_mac.mm`. The extension store then keeps only mandatory values ("Only include mandatory policies for now"). [doc] `chrome/browser/extensions/api/storage/policy_value_store.cc`
  - So `defaults write com.google.Chrome.extensions.<id> Key value` writes a non-forced user preference, which comes in as recommended and is **dropped**. It shows up nowhere in `storage.managed`. [inferred] from the two source files. Worth a 5-minute check. [verify]
  - Forced values come from managed preferences, that is a configuration profile. The documented local route is a `.mobileconfig` whose payload type is `com.google.Chrome.extensions.<id>`: double-click it, then approve it under System Settings > Device Management. [doc] chromium.org. Older docs also describe `dscl` MCX import plus `sudo mcxrefresh`. Treat MCX as legacy on current macOS. [inferred]
- **Is an MDM required?** No, for *extension* policy. The Mac "sensitive policy" filter for unmanaged machines applies only to the Chrome policy bundle. The extensions domain is loaded without filtering. [doc] `policy_loader_mac.mm` (`Load`: `FilterSensitivePolicies(&chrome_policy)` only). A manually installed profile does not count as "managed device", since `IsManagedDevice` checks MDM enrollment only [doc] `base/enterprise_util_mac.mm`, but extension policy does not need that. [inferred]
- Unrelated but relevant to "Distribution": *force-installing* a non-Web-Store extension on macOS needs MDM, MCX domain join or Chrome Enterprise Core. [doc] https://support.google.com/chrome/a/answer/9296680

### Windows

- Registry: `HKLM\Software\Policies\Google\Chrome\3rdparty\extensions\<id>\policy` (`HKCU` also works). [doc] chromium.org. The loader reads a `policy` (mandatory) and a `recommended` subkey under both HKLM (machine scope) and HKCU (user scope). [doc] `components/policy/core/common/policy_loader_win.cc`. Only `policy` reaches `storage.managed`. [doc] `policy_value_store.cc`
- The sensitive-policy filter on non-domain-joined machines is applied in `LoadChromePolicy` only, not to 3rdparty policy. [doc] `policy_loader_win.cc`. So it works on an unmanaged PC. [inferred]
- Writing under `Software\Policies` normally needs admin rights, even under HKCU. [verify]

### Linux (for completeness)

- JSON files in `/etc/opt/chrome/policies/managed/`, under `"3rdparty": {"extensions": {"<id>": {...}}}`. [doc] chromium.org

### Unpacked extensions and ID stability

- Managed storage works for unpacked extensions as long as the ID matches. [inferred] from `UsesManagedStorage` having no install-location check.
- With no `key`, an unpacked ID is `GenerateIdForPath(path)`, a hash of the absolute load path. On Windows only the drive letter's case is normalised. [doc] Chromium `components/crx_file/id_util.cc`. Each developer's checkout path, and each WXT output dir (`.output/chrome-mv3` vs `-dev`), gives a **different ID**, so a policy written for one ID does not apply to another. Nothing errors: `storage.managed.get()` just returns `{}`. [inferred]
- Fix: put the public key in the manifest `key` field. The documented route is to upload a zip to the Web Store dashboard without publishing and copy "View public key". [doc] https://developer.chrome.com/docs/extensions/reference/manifest/key. Generating your own RSA key and deriving the ID also works, but that route is not in that doc. [verify]
- An unlisted Web Store item has a fixed ID by construction. [inferred]

## Updates: how a change reaches the extension

- "The `storage.onChanged` event is fired whenever a policy change is detected." [doc] manifest/storage. The store notifies with namespace `kManaged` only when the diff is non-empty. [doc] `policy_value_store.cc`. In JS: `chrome.storage.onChanged` with `areaName === 'managed'`, or `chrome.storage.managed.onChanged`. [inferred] from the per-area `onChanged` in the storage API reference.
- **No browser restart is needed.** Detection differs by platform:
  - macOS: a file watcher on the Managed Preferences plist triggers a reload. [doc] `policy_loader_mac.mm`. The watched path is built from Chrome's own bundle id, so an edit that only touches the extension's plist may wait for the fallback poll. [inferred]
  - Windows: reloads on Group Policy change notifications (`RegisterGPNotification`), not on raw registry writes. [doc] `policy_loader_win.cc`. A hand edit is picked up by the poll, `gpupdate` [inferred], or "Reload policies".
  - Every platform: a fallback poll every **15 minutes**, with reloads deferred until files have been unchanged for 5 s. [doc] `components/policy/core/common/async_policy_loader.cc` (`kReloadInterval`, `kSettleInterval`)
  - Manual: the **Reload policies** button on `chrome://policy`. [doc] chromium.org
- Service-worker wake-up: a registered `storage.onChanged` listener should wake the MV3 SW like any other event. [verify]

## Writability and layering personal overrides

- Read-only. `set`/`remove`/`clear` fail with "This is a read-only store." [doc] `policy_value_store.cc`, https://developer.chrome.com/docs/extensions/reference/api/storage
- "It's up to the extension to enforce the policies." [doc] manifest/storage. So any layering is the extension's own design. A common pattern [inferred]:
  - `effective = merge(builtInDefaults, managed, local)`: managed supplies team defaults, and the user's `storage.local` overrides them per key. Store only the user's *deltas* in `storage.local`, so that a later team change still reaches keys the user never touched.
  - Optionally a `locked: string[]` key in the managed config. For those keys managed wins, and the options page shows them read-only with a "set by team" badge.
  - Recompute on `onChanged` for both `local` and `managed`, and valibot-validate the managed object too, because Chrome validates only against the coarse JSON Schema.

## Alternatives compared

| | `storage.managed` | JSON export/import | Fetch config URL |
|---|---|---|---|
| Per-machine setup | Admin step per machine (profile approval / registry) | None | None beyond granting the permission |
| Permissions | None extra [doc] (`storage` already held) | None | Host permission for the config origin (optional, requested at runtime) [inferred] |
| Update propagation | Automatic: ≤15 min or Reload policies, no restart [doc] | Manual re-import | On fetch: open / interval / alarm |
| Needs stable ID | Yes | No | No |
| Schema | JSON-Schema subset + our valibot | valibot only | valibot only |
| Fails silently when misconfigured | Yes: wrong ID, `defaults write`, non-conforming value [inferred] | No: import errors visible | Network/auth errors visible |
| Fit for v1 (no MDM, ~small team) | Poor | **Best** | Later, if push-updates are wanted |

## Open risks / verify in a prototype

1. `defaults write com.google.Chrome.extensions.<id>` really does not reach `storage.managed` (it should show as recommended or be absent on `chrome://policy`).
2. A user-approved `.mobileconfig` without MDM enrollment yields forced values that reach `storage.managed` on current macOS.
3. Whether an HKCU `Software\Policies` write needs elevation on the team's Windows setup.
4. Whether a `storage.onChanged` (`managed`) event wakes an idle MV3 service worker.
5. Practical size limits for a large managed config, for example a long custom-rules array.
