# Allow slow Duohong editors to load before model review

## Goal

Wait for the current native editor to become ready and distinguish loading from production field mismatch; preserve approval and save guards.

## Requirements

- Give preview preparation an explicit wait for the same native editor to become ready.
- Report unresolved loading, login, missing or duplicate controls, invalid factory and quantity conflicts separately.
- Keep the exact order, SKU, factory, catalogue, preservation and independent submission checks.

## Acceptance Criteria

- A native editor with a 5.8-second loading mask can reach the existing confirmation in isolated Chrome without a write.
- An unverified method, field conflict or stale approval still stops before any native save click.
