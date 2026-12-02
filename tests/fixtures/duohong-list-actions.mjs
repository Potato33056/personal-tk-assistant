// Secondary list actions may be inside the row's overflow menu.
export async function clickOrderAction(page, action, {index = 0, child} = {}) {
  const line = child === undefined ? ':not([data-child])' : `[data-child="${child}"]`;
  const control = page.locator(`[data-duohong-action="${action}"][data-index="${index}"]${line}`);
  await control.waitFor({state: 'attached'});
  const menu = control.locator('xpath=ancestor::details[1]');
  if (await menu.count() && !await menu.evaluate(element => element.open)) {
    await menu.locator('summary').click();
  }
  await control.click();
}
