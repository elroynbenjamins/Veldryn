# Pass 30 — responsive and smooth UI candidate
Private review branch stacked on gesture isolation #2270. No production 2.0 activation.

- Equal fixed cell widths derived from measured parent, balanced rows, 44dp minimum target height retained. 320/360/390/430dp at 1.0/1.3/1.6 text scales. Five primary tabs in one row at normal scale.
- Native-driver opacity route transitions reuse ScreenTransition; no transform or reward-driven animation, chrome remains outside animation. Reduced motion and immersive runs skip fade.
- Keyboard initialized from current visibility; iOS uses will events, Android did events; remove duplicate bottom inset while open. Modal sizing respects own window geometry; only visible modals subscribe to system reduce-motion changes.
- Quantity editing preserves typed text until end editing; width changes and disabled/capacity changes clear drag origin; MAX wraps only when necessary. Existing integer bounds, authoritative crafting commands, and dock-only history gesture unchanged.
- Shared GameButton retains label footprint while loading, overlays spinner, uses theme-aware focus and opacity without vertical movement.

Validation: 975 pure geometry assertions executed against the read-back layout module with type annotations removed only. New Node 22 regression included; native layout, keyboard animations and frame rates not measured. No assertion of full app compilation or CI success.

Native acceptance matrix (remaining): 320/360/390/430dp; 1.0/1.3/1.6 text scale; Android gesture/three-button and iOS safe area; long translated labels; orientation while dragging; keyboard open/close in quantity, guide search and chat; modal confirm footer accessible; reduced motion; rapid back/forward; no reward/combat relayout; talkback/VoiceOver; Home retains chat and activity when keyboard closed. Profile release builds before judging frame smoothness.
