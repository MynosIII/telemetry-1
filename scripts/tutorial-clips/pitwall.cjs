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
    const slider = p.locator('.pw-pace input[type=range]').first();
    await s.wheelTo(slider, 30);
    const box = await slider.boundingBox();
    const at = (i) => box.x + 8 + (box.width - 16) * i / 3;
    const y = box.y + box.height / 2;
    await p.mouse.move(at(2), y, { steps: 18 });
    await p.waitForTimeout(400);
    const slide = async (from, to, wait) => {
      await p.mouse.move(at(from), y, { steps: 6 });
      await p.mouse.down();
      await p.mouse.move(at(to), y, { steps: 24 });
      await p.mouse.up();
      await p.waitForTimeout(wait);
    };
    await slide(2, 3, 3800);
    await slide(3, 0, 3800);
    await s.click(p.locator('.pw-pace-stops button').nth(2), { after: 1500 });
  }, top);
  await clip('radio', async () => {
    if (mobile) await s.click(p.locator('.pw-m-tabs button').nth(1), { after: 800 });
    const q = p.locator('.pw-questions');
    await s.click(q.getByRole('button', { name: 'Gomas', exact: true }), { after: 3500 });
    await s.click(q.getByRole('button', { name: /Dónde salimos/ }), { after: 4000 });
  }, mobile ? null : async () => { await p.evaluate(() => { const q = document.querySelector('.pw-questions'); window.scrollBy(0, q.getBoundingClientRect().top * parseFloat(getComputedStyle(document.body).zoom || '1') - 12); }); await p.waitForTimeout(300); });
  await clip('box', async () => {
    if (mobile) await s.click(p.locator('.pw-m-tabs button').nth(0), { after: 600 });
    await s.click(p.locator('.pw-box-tyres button').nth(1), { after: 500 });
    await s.click(p.locator('button.pw-boxcall'), { after: 600 });
    if (!mobile) await speed(4);
    await p.waitForFunction(() => document.querySelector('.pw-car')?.textContent.includes('boxes'), null, { timeout: 40000 }).catch(() => console.log('no pit'));
    if (!mobile) await speed(1);
    if (!mobile) {
      for (let i = 0; i < 30; i++) {
        const box = await p.locator('.pw-questions').boundingBox();
        if (!box || box.y < 30) break;
        await p.evaluate(() => window.scrollBy(0, 40));
        await p.waitForTimeout(30);
      }
    }
    if (mobile) {
      await p.waitForTimeout(2500);
      await s.click(p.locator('.pw-m-tabs button').nth(1), { after: 300 });
      await p.waitForTimeout(700);
      await p.evaluate(() => (document.querySelector('.pw-wear') ?? document.querySelector('.pw-radio'))?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      await p.waitForTimeout(600);
    }
    await p.locator('.pw-wear').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => console.log('no wear report'));
    await p.waitForTimeout(3500);
  }, top);
  await s.close();
})();
