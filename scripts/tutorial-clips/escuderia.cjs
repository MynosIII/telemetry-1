const { session } = require('./rec.cjs');
const OUT = process.argv[2] || 'public/juegos/tutorial';
const mobile = process.argv[3] === 'm';
const only = process.argv[4];
const W = mobile ? 600 : 1400;
const sfx = mobile ? '-m' : '-d';
(async () => {
  const s = await session({ mobile, scale: mobile ? 2 : 1.5 });
  const p = s.page;
  await p.goto('http://localhost:3100/juegos/escuderia', { waitUntil: 'networkidle' });
  const top = async () => { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(250); };
  const clip = async (name, fn, pre) => {
    if (pre) await pre();
    await s.start();
    await fn();
    await s.stop(`escuderia-${name}${sfx}`, OUT, W);
    await p.screenshot({ path: `/tmp/tutorial-check-es-${name}${sfx}.png` });
  };
  const tab = (t) => p.locator(`.es-tabs button:has-text("${t}")`);
  await top();
  await clip('equipo', async () => {
    await s.type(p.locator('.es-field input'), 'Pampa Racing');
    const sw = p.locator('.es-swatches');
    await s.click(sw.nth(0).locator('button').nth(4));
    await s.click(sw.nth(1).locator('button').nth(9));
    await s.click(sw.nth(2).locator('button').nth(2));
    await s.click(p.getByText('Abrir el garage'), { after: 1500 });
  });
  await clip('pilotos', async () => {
    const card = p.locator('.es-body button:has-text("Contratar")').filter({ hasNot: p.locator('[disabled]') });
    const pay = p.locator('.es-body :text("Pone US$")').first();
    await p.waitForTimeout(500);
    await s.to(pay, { hover: 900 });
    // the "Contratar" button closest after the first paying driver
    const btn = p.locator('.es-body li, .es-body article, .es-body .es-person').filter({ hasText: 'Pone US$' }).first().locator('button:has-text("Contratar")');
    await s.click(btn, { after: 700 });
    await s.wheelTo(p.locator('.es-body h2').first());
    await p.waitForTimeout(1400);
  }, async () => { await top(); });
  await clip('fecha', async () => {
    const sliders = p.locator('.es-slider input');
    await s.drag(sliders.nth(0), 40, 0, { fx: 0.5 });
    await s.click(p.getByText(/Tanda de prueba/), { after: 1200 });
    await s.drag(sliders.nth(1), -50, 0, { fx: 0.5 });
    await s.click(p.getByText(/Tanda de prueba/), { after: 1400 });
    await s.click(p.getByText('Correr la fecha'), { after: 2600 });
  }, async () => { await tab('Fecha').click(); await p.waitForTimeout(500); await top(); });
  await clip('taller', async () => {
    const plus = p.locator('.es-body svg :text("+")').first();
    await s.click(plus, { after: 1200 });
    const buy = p.locator('.es-body button.pw-primary').first();
    if (await buy.count()) await s.click(buy, { after: 1800 });
  }, async () => { await tab('Taller').click(); await p.waitForTimeout(500); await top(); });
  await clip('auto', async () => {
    const canvas = p.locator('.es-body canvas').first();
    await s.drag(canvas, 160, 0, { fx: 0.4, steps: 50, after: 300 });
    await s.drag(canvas, -90, 20, { fx: 0.6, steps: 40, after: 600 });
    await s.click(p.locator('.es-body button:has-text("Motor")').first(), { after: 1200 });
  }, async () => { await tab('Auto').click(); await p.waitForTimeout(500); await top(); });
  await clip('sponsors', async () => {
    await s.click(p.locator('.es-body button:has-text("Negociar")').first(), { after: 900 });
    const ranges = p.locator('.es-body input[type=range]');
    if (await ranges.count()) await s.drag(ranges.first(), 60, 0, { after: 500 });
    await s.click(p.getByText('Enviar contraoferta'), { after: 2000 });
  }, async () => { await tab('Sponsors').click(); await p.waitForTimeout(500); await top(); });
  await s.close();
})();
