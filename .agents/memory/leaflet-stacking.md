---
name: Leaflet stacking vs modals
description: Why the map can cover dialogs in VunaCloud
---
Leaflet panes/controls carry z-index 400–1000. Without `isolation: isolate` on the map container they escape into the page stacking context and sit above app modals, making forms (e.g. Add plot) unclickable.
**Why:** this was the real cause of the 'add plot isn't working' report; the API itself was fine.
**How to apply:** keep the isolation rule on the map wrapper and keep modal z-index above 1000.
