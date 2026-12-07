const { session } = require('./rec.cjs');
const OUT = process.argv[2] || 'public/juegos/tutorial';
const mobile = process.argv[3] === 'm';
const W = mobile ? 600 : 1400;
const sfx = mobile ? '-m' : '-d';
(async () => {
  const s = await session({ mobile, scale: mobile ? 2 : 1.5 });
  const p = s.page;
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto('http://localhost:3100/juegos/pitwall', { waitUntil: 'networkidle' });
  const top = async () => { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300); };
  const clip = async (name, fn, pre) => {
    if (pre) await pre();
    await s.start();
    await fn();
    await s.stop(`pitwall-${name}${sfx}`, OUT, W);
    await p.screenshot({ path: `/tmp/tutorial-check-pw-${name}${sfx}.png` });
  };
  const speed = async (x) => { const b = p.locator(`.pw-speed button:has-text("×${x}")`).first(); if (await b.count()) await s.click(b, { after: 200 }); };
  await top();
  await clip('setup', async () => {
    await s.click(p.locator('.pw-mode-row').first(), { after: 600 });
    await s.click(p.getByText('Franco Colapinto'), { after: 600 });
    const sel = p.locator('.pw-select select');
    await s.to(sel, { hover: 400 });
    await sel.selectOption('italia');
    await p.waitForTimeout(700);
    await s.click(p.getByRole('button', { name: 'Seguir' }), { after: 600 });
    await s.click(p.locator('.pw-options button').first(), { after: 600 });
    await s.click(p.locator('.pw-options button').nth(1), { after: 500 });
    await s.click(p.getByRole('button', { name: 'Empezar' }), { after: 1500 });
  });
  await clip('estrategia', async () => {
    await s.to(p.locator('.pw-stage').getByText('Plan de carrera'), { hover: 1200 });
    const tyres = p.getByText('Neumáticos en esta pista');
    if (await tyres.count()) { await s.wheelTo(tyres); await s.to(tyres, { hover: 1500 }); }
    await s.click(p.getByText('A la grilla'), { after: 9500 });
  }, top);
  // Race is running now.
  await clip('ritmo', async () => {
    const slider = p.locator('.pw-pace input[type=range]');
    if (await slider.count()) {
      await s.drag(slider.first(), 120, 0, { after: 3500 });
      await s.drag(slider.first(), -240, 0, { after: 3000 });
      await s.drag(slider.first(), 120, 0, { after: 1200 });
    } else {
      await s.click(p.locator('.pw-mode-push'), { after: 3500 });
      await s.click(p.locator('.pw-mode-lift, .pw-mode').filter({ hasText: /Lift/ }).first(), { after: 3000 });
      await s.click(p.locator('.pw-mode').filter({ hasText: /^Ritmo$/ }).first(), { after: 1200 });
    }
  }, top);
  await clip('radio', async () => {
    const q = p.locator('.pw-questions');
    await s.click(q.getByRole('button', { name: 'Gomas', exact: true }), { after: 3500 });
    await s.click(q.getByRole('button', { name: /Dónde salimos/ }), { after: 4000 });
  }, async () => { await p.evaluate(() => { const q = document.querySelector('.pw-questions'); window.scrollBy(0, q.getBoundingClientRect().top * parseFloat(getComputedStyle(document.body).zoom || '1') - 12); }); await p.waitForTimeout(300); });
  await clip('box', async () => {
    await s.click(p.locator('.pw-box-tyres button').nth(1), { after: 500 });
    await s.click(p.locator('button.pw-boxcall'), { after: 600 });
    await speed(4);
    await p.waitForFunction(() => document.querySelector('.pw-car')?.textContent.includes('boxes'), null, { timeout: 40000 }).catch(() => console.log('no pit'));
    await speed(1);
    await s.wheelTo(p.locator('.pw-radio'), 20);
    await p.locator('.pw-wear').first().waitFor({ timeout: 20000 }).catch(() => console.log('no wear report'));
    await p.waitForTimeout(3500);
  }, top);
  await s.close();
})();
