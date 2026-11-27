# Chrome runtime evidence

Checked 2026-11-27 using official Chrome documentation:

- https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle/ — service workers can terminate after inactivity or long requests; persist state rather than assuming a permanent background process. Chrome 120 supports alarm periods of at least 30 seconds.
- https://developer.chrome.com/docs/extensions/reference/api/scripting — executeScript supports explicit document targeting and injected functions must serialize their arguments and dependencies.

Implementation consequence: independent durable task state, alarm/event recovery, source/document binding, and no automatic replay of an uncertain paid or remote mutation. Browser fixture evidence and real ERP acceptance remain separate.
