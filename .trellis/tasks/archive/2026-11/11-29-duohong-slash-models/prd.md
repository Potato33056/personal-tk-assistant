# Resolve slash-separated Duohong model groups

## Goal

Use the user-confirmed slash semantics and choose the first exact enabled native factory model without bypassing save confirmation.

## Requirements

- Interpret slash-separated purchased model names as compatible per the user's rule. Try recognizable candidates in attribute order against the same factory catalogue.
- Preserve standalone model validation and keep unsupported attributes without a usable candidate in review.
- Leave native submission behind the existing explicit approval and stick to its chosen model.

## Acceptance Criteria

- The 17 Pro Max/18 Pro Max sample reaches confirmation via an enabled exact option, with zero real submits.
- Recognized shorthand and a group with three or more model options work. Comma-separated conflicting models do not receive an approval.
