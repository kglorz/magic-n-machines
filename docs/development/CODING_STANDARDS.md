# Coding standards

- Put gameplay rules and class-specific parameters in the authoritative engine source. Read those definitions in previews, tooltips, telemetry summaries and optimizers whenever the displayed value mirrors a rule.
- Keep simulation functions independent of browser state and drawing. Use explicit inputs, stable IDs and seeded randomness. Preserve state mutation order and the existing output contract when extracting logic.
- Give state one owner. Use derived selections for display and state transitions for durable outcomes. Keep UI focus, pointer state and transient playback out of the save schema.
- Use discriminated types for worker messages and variant-specific data. Use type-only imports when a runtime dependency is unnecessary. Prefer named functions and focused modules with observable responsibilities.
- Introduce a module when it makes a cohesive part of the system easier to change and test. Keep staged assets, provider credentials and development output outside the production runtime.
- For cleanup, check build, test, tool, manifest and dynamic references. Preserve uncertain public paths and pending user work, and record why in the cleanup report.
