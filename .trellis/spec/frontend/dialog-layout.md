# Dialog layout

Extension panels use `dialog > .modal-layout` with `.modal-head`, `.modal-body`, and an optional `.modal-foot` in `src/app.css`. The body owns scrolling. For the matching preview and SKU editor, the table region owns scrolling so its header and the pagination stay in view. Long product names may wrap or clamp with the full value still in the document.

Injected tools use `src/native-dialog-style.js`. Scope the stylesheet to plugin dialogs, including within a shadow root. `nativeDialogLayout` moves existing nodes into the appropriate regions, preserving their handlers and form ownership. Keep the close/cancel path, default action and persistence timing when moving controls.

Keep table overflow local to the table container. Use a browser fixture to check long text, narrow and desktop widths, keyboard dismissal and access to the original buttons. App styles and manifest resources ship in the same build.

App workspaces use a scrollable navigation region, sticky page heading, and contained table overflow. Page-level export sits in the heading. For the virtual product table, pass the desktop and touch row heights from the same values used to calculate the row window. Test measured rows and table controls at desktop, tablet and phone widths.

Use the panel viewport for shell navigation and the workspace's available width for form and column layout. Test narrow tables by reaching an actual trailing action after horizontal scrolling. Test short viewports with the modal open and verify that the header, scrolling content and footer stay usable.

Keep an active field and neighboring action buttons mounted when committing input or applying an asynchronous list update. Preserve focus and the selection range when a control must be replaced. Test a single `page.mouse.click` immediately after editing a field to exercise the real blur and click order, and assert that the action ran exactly once.

For a dropdown or calendar within a merchant drawer, exercise the trigger and the visible option with pointer clicks from the installed extension fixture. Direct value assignment and `selectOption` test value handling only. Assert the selected label separately from the submitted value and resulting rows.

When a response can replace an enabled control or resize a dialog, resolve the fixture request between `mouse.down()` and `mouse.up()`. Keep the target in place or defer the affected paint until the pointer action completes. Assert the first click's effect.

The shell and shared dialogs use [Xinggui UI V1](../../../notes/ui-design-system.md) for light, dark and system preferences. Load [theme variables](../../../src/ui-theme.css) only in extension documents and extension-owned shadow trees. Apply the resolved choice on the existing root without remounting forms or changing the merchant page. Native tools use the public appearance values from the background worker and keep the light fallback until their stylesheet loads.

Keep individual discount and flash form contracts when sharing the layout. Candidate tables use 60px flash and 84px discount rows. The product table uses 80px desktop and 168px touch rows. Keep product IDs and dates in the measured row when adjusting density.

Size product metric columns for the source label and both sort arrows. On small viewports, keep the heading intact and scroll inside the table region. The opportunity table uses an explicit column group matching the current type's header set. Its optional search and online counts appear together. Platform error messages may contain unbroken strings, so keep the alert within the dialog body.
