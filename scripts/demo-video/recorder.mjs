import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const CURSOR_SCRIPT = (touch) => {
  const tip = touch ? { x: 0, y: 0 } : { x: 4, y: 3 };
  const install = () => {
    if (document.getElementById('demo-pointer-layer')) return;
    const style = document.createElement('style');
    style.textContent = `
      #demo-pointer-layer { position: fixed; inset: 0; width: 100vw; height: 100vh; margin: 0; padding: 0;
        border: 0; background: transparent; overflow: visible; pointer-events: none; }
      #demo-pointer-layer::backdrop { display: none; }
      #demo-cursor { position: absolute; left: 0; top: 0; width: 26px; height: 26px;
        transform: translate(-100px, -100px); }
      #demo-cursor.touch { width: 40px; height: 40px; margin: -20px 0 0 -20px; border-radius: 50%;
        background: rgba(255,255,255,.4); border: 2px solid rgba(255,255,255,.85);
        box-shadow: 0 2px 10px rgba(0,0,0,.35); opacity: 0; transition: opacity .12s; }
      #demo-cursor.touch.pressed { opacity: 1; }
      #demo-cursor svg { width: 26px; height: 26px; filter: drop-shadow(0 2px 4px rgba(0,0,0,.45));
        transition: transform .08s; transform-origin: 4px 3px; }
      #demo-cursor.pressed svg { transform: scale(.8); }
      .demo-ripple { position: absolute; width: 46px; height: 46px; margin: -23px 0 0 -23px;
        border-radius: 50%; border: 3px solid rgba(96,165,250,.95); background: rgba(96,165,250,.25);
        animation: demo-ripple .55s ease-out forwards; }
      @keyframes demo-ripple { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.6); opacity: 0 } }
    `;
    document.head.appendChild(style);
    const layer = document.createElement('div');
    layer.id = 'demo-pointer-layer';
    layer.setAttribute('popover', 'manual');
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    if (touch) cursor.className = 'touch';
    else
      cursor.innerHTML =
        '<svg viewBox="0 0 24 24"><path d="M4 2.5l15 10.2-6.6 1.2 3.9 7.4-3 1.6-3.9-7.5L4.5 20z" fill="#fff" stroke="#0b1020" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    layer.appendChild(cursor);
    document.body.appendChild(layer);
    const raise = () => {
      try {
        layer.hidePopover();
      } catch {}
      layer.showPopover();
    };
    raise();
    new MutationObserver(raise).observe(document.body, {
      attributes: true,
      attributeFilter: ['open'],
      subtree: true,
    });
    const at = (event) => {
      cursor.style.transform = `translate(${event.clientX - tip.x}px, ${event.clientY - tip.y}px)`;
    };
    window.addEventListener('mousemove', at, true);
    window.addEventListener(
      'mousedown',
      (event) => {
        at(event);
        cursor.classList.add('pressed');
        const ripple = document.createElement('div');
        ripple.className = 'demo-ripple';
        ripple.style.left = `${event.clientX}px`;
        ripple.style.top = `${event.clientY}px`;
        layer.appendChild(ripple);
        setTimeout(() => ripple.remove(), 600);
      },
      true
    );
    window.addEventListener('mouseup', () => cursor.classList.remove('pressed'), true);
  };
  if (document.body) install();
  else document.addEventListener('DOMContentLoaded', install);
};

export async function installCursor(context, { touch = false } = {}) {
  await context.addInitScript(CURSOR_SCRIPT, touch);
}

export function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createDirector(page) {
  const position = { x: 640, y: 400 };

  async function moveTo(x, y, duration = 450) {
    const steps = Math.max(8, Math.round(duration / 16));
    const from = { ...position };
    for (let step = 1; step <= steps; step += 1) {
      const progress = step / steps;
      const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
      await page.mouse.move(from.x + (x - from.x) * eased, from.y + (y - from.y) * eased);
      await pause(duration / steps);
    }
    position.x = x;
    position.y = y;
  }

  async function centerOf(locator) {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error('target without a box');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  async function hover(locator, duration) {
    const target = await centerOf(locator);
    await moveTo(target.x, target.y, duration);
  }

  async function click(locator, duration) {
    await hover(locator, duration);
    await pause(90);
    await page.mouse.down();
    await pause(70);
    await page.mouse.up();
    await pause(120);
  }

  async function type(locator, text, delay = 55) {
    await click(locator);
    await page.keyboard.type(text, { delay });
  }

  async function scrollBy(distance, duration = 700) {
    const steps = Math.max(10, Math.round(duration / 16));
    for (let step = 0; step < steps; step += 1) {
      await page.mouse.wheel(0, distance / steps);
      await pause(duration / steps);
    }
  }

  return { moveTo, hover, click, type, scrollBy, position };
}

export async function startTake(page, directory, { maxWidth, maxHeight, quality = 88 }) {
  mkdirSync(directory, { recursive: true });
  const client = await page.context().newCDPSession(page);
  const frames = [];
  let first;
  client.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    first ??= metadata.timestamp;
    const file = `${String(frames.length).padStart(5, '0')}.jpg`;
    writeFileSync(path.join(directory, file), Buffer.from(data, 'base64'));
    frames.push({ file, t: Number((metadata.timestamp - first).toFixed(3)) });
    await client.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await client.send('Page.startScreencast', {
    format: 'jpeg',
    quality,
    maxWidth,
    maxHeight,
    everyNthFrame: 1,
  });
  const moments = [];
  return {
    async mark(name, locator) {
      const at = Date.now();
      const box = locator ? await locator.boundingBox({ timeout: 3000 }).catch(() => null) : null;
      moments.push({ name, at, box });
    },
    async stop() {
      await pause(250);
      await client.send('Page.stopScreencast').catch(() => {});
      await client.detach().catch(() => {});
      const duration = frames.length
        ? Math.max(frames.at(-1).t + 0.04, Date.now() / 1000 - first)
        : 0;
      const origin = (first ?? Date.now() / 1000) * 1000;
      const marks = Object.fromEntries(
        moments.map(({ name, at, box }) => [
          name,
          { t: Number(((at - origin) / 1000).toFixed(3)), ...(box && { box }) },
        ])
      );
      writeFileSync(
        path.join(directory, 'take.json'),
        JSON.stringify({ duration, marks, frames }, null, 1)
      );
      return { duration, count: frames.length };
    },
  };
}
