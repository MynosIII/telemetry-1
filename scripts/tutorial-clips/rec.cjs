// Records the game tutorial clips (public/juegos/tutorial) from the real games.
// Needs ffmpeg and a dev server on :3100 (npx next dev -p 3100). Then, from the repo root:
//   node scripts/tutorial-clips/pitwall.cjs public/juegos/tutorial d   (d = desktop, m = phone)
//   node scripts/tutorial-clips/escuderia.cjs public/juegos/tutorial m
// Re-record whenever a game's UI changes. Frames are captured at 1.5-2x with a visible pointer.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CURSOR = `
(() => {
  const css = 'nextjs-portal,.skip-link,body>header,.site-header,main.pitwall-page>:not(.pitwall),main.escuderia-page>:not(.escuderia){display:none!important}html{scroll-behavior:auto!important}' +
    '#tut-cursor{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #fff;background:rgba(255,255,255,.18);box-shadow:0 0 0 1px rgba(0,0,0,.6);pointer-events:none;z-index:2147483647;transition:transform .12s, background .12s;transform:translate(-100px,-100px)}' +
    '#tut-cursor.down{background:rgba(225,6,0,.55)}';
  const add = () => {
    if (document.getElementById('tut-cursor')) return;
    const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
    const c = document.createElement('div'); c.id = 'tut-cursor'; document.body.appendChild(c);
    let x = -100, y = -100, sc = 1;
    const paint = () => { c.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + sc + ')'; };
    addEventListener('mousemove', (e) => { x = e.clientX; y = e.clientY; paint(); }, true);
    addEventListener('mousedown', () => { sc = .8; c.classList.add('down'); paint(); }, true);
    addEventListener('mouseup', () => { sc = 1; c.classList.remove('down'); paint(); }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();`;

async function session({ mobile = false, scale = 2 } = {}) {
  const browser = await chromium.launch({ channel: 'chromium' });
  const viewport = mobile ? { width: 390, height: 760 } : { width: 1120, height: 700 };
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('telemetry-one:tutorial:pitwall', '1'); localStorage.setItem('telemetry-one:tutorial:escuderia', '1'); localStorage.setItem('t1-follow-x', String(Date.now() + 9e11)); } catch {}
  });
  await ctx.addInitScript(CURSOR);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  let frames = null; let loop = null;
  if (0) cdp.on('Page.screencastFrame', async (f) => {
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    if (frames) frames.push({ t: f.metadata.timestamp, data: f.data });
  });
  const pointer = { x: viewport.width / 2, y: viewport.height / 2 };
  const api = {
    page, viewport,
    async start(crop) {
      frames = [];
      const clip = { ...(crop || { x: 0, y: 0, width: viewport.width, height: viewport.height }), scale };
      await page.mouse.move(pointer.x, pointer.y);
      const list = frames;
      loop = (async () => {
        while (frames === list) {
          const t = Date.now() / 1000;
          try {
            const m = await cdp.send('Page.getLayoutMetrics');
            const vp = m.cssVisualViewport;
            const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, optimizeForSpeed: true, clip: { ...clip, x: clip.x + vp.pageX, y: clip.y + vp.pageY } });
            if (frames === list) list.push({ t, data: r.data });
          } catch { break; }
        }
      })();
      await page.waitForTimeout(400);
    },
    async stop(name, outDir, width) {
      await page.waitForTimeout(300);
      const list = frames; frames = null; await loop;
      const dir = fs.mkdtempSync('/tmp/tutorial-frames-');
      let concat = '';
      list.forEach((f, i) => {
        const file = path.join(dir, `${String(i).padStart(5, '0')}.jpg`);
        fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
        const next = list[i + 1] ? list[i + 1].t : f.t + 0.5;
        concat += `file '${file}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}\n`;
      });
      concat += `file '${path.join(dir, `${String(list.length - 1).padStart(5, '0')}.jpg`)}'\n`;
      fs.writeFileSync(path.join(dir, 'list.txt'), concat);
      const fw = Number(execFileSync('ffprobe', ['-v','error','-show_entries','stream=width','-of','csv=p=0', path.join(dir, '00000.jpg')]).toString().trim());
      const k = fw / viewport.width;
      const c = '' && crop ? `crop=${Math.round(crop.width * k)}:${Math.round(crop.height * k)}:${Math.round(crop.x * k)}:${Math.round(crop.y * k)},` : '';
      const out = path.join(outDir, `${name}.mp4`);
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
        '-vf', `${c}scale=${width}:-2:flags=lanczos,fps=30,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '27',
        '-tune', 'animation', '-movflags', '+faststart', '-an', out]);
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', out, '-frames:v', '1', '-q:v', '4', path.join(outDir, `${name}.jpg`)]);
      fs.rmSync(dir, { recursive: true });
      const size = fs.statSync(out).size;
      console.log(name, 'k=' + k, list.length, 'frames', (list.at(-1).t - list[0].t).toFixed(1) + 's', Math.round(size / 1024) + 'KB');
    },
    async to(locator, opts = {}) {
      const box = await locator.boundingBox();
      if (!box) throw new Error('no box');
      const x = box.x + box.width * (opts.fx ?? 0.5), y = box.y + box.height * (opts.fy ?? 0.5);
      await page.mouse.move(x, y, { steps: opts.steps ?? 18 });
      pointer.x = x; pointer.y = y;
      await page.waitForTimeout(opts.hover ?? 180);
    },
    async click(locator, opts = {}) {
      await api.wheelTo(locator);
      await api.to(locator, opts);
      await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up();
      await page.waitForTimeout(opts.after ?? 450);
    },
    async drag(locator, dx, dy, opts = {}) {
      await api.wheelTo(locator);
      await api.to(locator, opts);
      await page.mouse.down();
      await page.mouse.move(pointer.x + dx, pointer.y + dy, { steps: opts.steps ?? 30 });
      pointer.x += dx; pointer.y += dy;
      await page.mouse.up();
      await page.waitForTimeout(opts.after ?? 400);
    },
    async wheelTo(locator, margin = 60) {
      for (let i = 0; i < 40; i++) {
        const box = await locator.boundingBox();
        const vh = viewport.height;
        if (!box) return;
        if (box.y >= margin && box.y + Math.min(box.height, vh - 2 * margin) <= vh - margin) return;
        if (i === 0) {
          const x = Math.min(viewport.width - 10, Math.max(10, box.x + Math.min(box.width / 2, 60)));
          const y = Math.min(vh - 30, Math.max(30, box.y));
          await page.mouse.move(x, y, { steps: 10 }); pointer.x = x; pointer.y = y;
        }
        const dy = box.y < margin ? Math.max(-70, box.y - margin) : Math.min(70, box.y + Math.min(box.height, vh - 2 * margin) - (vh - margin));
        await page.mouse.wheel(0, dy);
        await page.waitForTimeout(90);
      }
    },
    async type(locator, text) {
      await api.click(locator);
      await page.keyboard.type(text, { delay: 75 });
    },
    close: () => browser.close()
  };
  return api;
}
module.exports = { session };
