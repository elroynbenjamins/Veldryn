# Pass 31E — integrated performance acceptance

Stacked on #2283. No merge, production deployment, flag activation or database changes.

## Verified CI findings and fixes
At #2275 exact head 50273458b015e4dc1fc73250bc298ad95dbc8411, UI source contracts passed 27/28 (run 47106452552); the failing assertion expected a retired font-scale breakpoint. Mobile UX (47106452536) and Guild Shop mobile TS (47106452589) exposed React Native 0.88 incompatibilities: StyleSheet.absoluteFillObject and ScrollView ref type. Fixed explicit absolute spinner geometry and ComponentRef<typeof ScrollView>; updated source contracts without weakening the font-scale behavior.
The backend bundle-artifact job in 47106452552 succeeded, but strict committed gameplay/coop parity failed (47106452623, 47106452839). Canonical generated files must be brought in from the final reconciled source, not hand-edited. Existing strict parity check remains enabled. At review time #2283's nine exact-head jobs were queued; prior successful artifact generation does not establish parity or compile success at this head.

## QA measurement
Capture initiations and completions, preserve aggregate totals even when old operation groups evict, isolate by capture epoch, mark abandoned requests and pause/resume discontinuities, retain origin route. Admin QA can share the sanitized stopped capture explicitly. No added telemetry request. The offline checker rejects unfinished/interrupted captures, insufficient duration, failures, missing group coverage for operation ceilings, and unknown content lengths for byte ceilings. The export only covers instrumented SDK and versioned Edge HTTP, not all direct fetches, WebSocket frames, native purchase or HTTP overhead. Header sizes are not complete wire bytes; do not infer CPU, battery, database savings or actual FPS from this capture. Measure missing transports separately.

## Proposed acceptance scenarios (not measured results)
Use staging with identical seed/account/device/settings and exact candidate and baseline revisions, one clean capture per scenario. Enable capture, reset counts, settle startup; execute scenario, settle outstanding requests and stop, then share sanitized capture. Store revision, build, flags, device, scenario, duration and profiler record separately; no user IDs. Compare same scenarios before/after. Record external network instrumentation for uncovered transports.
- Quantity drag / recipe filtering / equipment inspection: 30s after warm screen, no gameplay commands or gameplay full reads attributable to gestures. Controlled test with no due passive requests: maxStarted=0, minDurationMs=30000. If passive traffic is due, measure it separately; don't silently subtract unknown work.
- Background: 60s after settling, no scheduled passive HTTP; OS/auth traffic measured separately, reconnect is a separate scenario. Verify actual network/WS externally.
- Home / gathering: 15min each, use observed baseline and approved ceilings; verify no animation-driven traffic, preserve rewards and Home docks.
- Repeated route entry: 20 revisits, no extra full gameplay fetch from warm navigation. Verify account/screen scoping.
- Live dungeon: verify existing 2–3.5s decision watchdog, realtime invalidation, vote timing, receipt recovery; no reduction at expense of correctness.
- Compact protocol: compare full vs compact decoded receipts, compressed bytes, server CPU, DB work and latency, normal and malformed recovery, flags off by default.
- Android/iOS release build: frame pacing and JS/UI profiler, small phone 320/360/390/430dp, text scaling, quantity/keyboard/back gestures, reduced motion, stable combat HUD.

Run `node tools/check-network-capture.mjs capture.json policy.json`. Example controlled policy: {"maxStarted":0,"minDurationMs":30000,"operationLimits":{"function:gameplay":0}}. For broader scenarios select explicit approved ceiling after baseline profiling; optional maxKnownResponseBytes requires all recorded lengths known. This is a gate for covered HTTP, not proof of total traffic.

## Local validation
Exact metrics blob 25aa1c2eac95c896a345d45bc5fd708e142e83ff and test blob abd44282c92bcaed500665cef63cae0cdc7e6e75 copied and git hash verified, TypeScript 5.8.3 strict compilation and 17 assertions passed under Node 22.16. Offline evaluator 17 synthetic cases passed using retrieved JS function/test bodies; Node CLI regression registered in UI review workflow. No device capture or benchmark executed. Latest full compile, CI, branch consolidation, canonical Edge parity, staging and native performance profiling remain hard release gates.
