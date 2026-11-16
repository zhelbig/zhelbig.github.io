/**
 * Shared boot step for the browser suites.
 *
 * The app now opens on the project launcher, so a suite that wants the
 * mapper itself has to start a project first: until one exists the whole
 * workspace is hidden, and every boundingBox() on the canvas returns null.
 *
 * A reload that auto-resumes a saved project lands straight in the
 * workspace, so the launcher step is skipped when it is already gone.
 */
export async function enterProject(page, client = 'Test Co') {
  await page.waitForFunction(() => !!window.mapper);
  const launcherUp = await page.evaluate(() =>
    !document.getElementById('launcherView').hidden);
  if (launcherUp) {
    await page.fill('#launchClient', client);
    await page.evaluate(() => window.mapper.startProject('network'));
  }
  await page.waitForFunction(() =>
    !document.getElementById('pane-network').hidden);
}
