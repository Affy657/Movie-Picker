import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FPS = 30;

function loadTake(directory) {
  const manifest = JSON.parse(readFileSync(path.join(directory, 'take.json'), 'utf8'));
  return { ...manifest, base: pathToFileURL(directory).href };
}

export function loadTakes(root, names) {
  return Object.fromEntries(names.map((name) => [name, loadTake(path.join(root, name))]));
}

export function totalDuration(timeline) {
  return Math.max(...timeline.map((scene) => scene.start + scene.duration));
}

export async function render({ timeline, takeManifests, output, from = 0, to, stills }) {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (error) => console.error('stage error', error.message));
  await page.goto(pathToFileURL(path.resolve(import.meta.dirname, 'stage.html')).href);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate((data) => window.setupStage(data), { timeline, takeManifests });
  if (stills) {
    for (const [index, time] of stills.entries()) {
      await page.evaluate((t) => window.renderAt(t), time);
      await page.screenshot({
        path: `${output}-${String(index).padStart(2, '0')}.jpg`,
        type: 'jpeg',
        quality: 85,
      });
    }
    await browser.close();
    return;
  }
  const end = to ?? totalDuration(timeline);
  const encoder = spawn(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      String(FPS),
      '-c:v',
      'mjpeg',
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      output,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] }
  );
  const frames = Math.round((end - from) * FPS);
  for (let index = 0; index < frames; index += 1) {
    await page.evaluate((t) => window.renderAt(t), from + index / FPS);
    const shot = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!encoder.stdin.write(shot))
      await new Promise((resolve) => encoder.stdin.once('drain', resolve));
    if (index % 150 === 0) console.log(`frame ${index}/${frames}`);
  }
  encoder.stdin.end();
  await new Promise((resolve) => encoder.on('close', resolve));
  await browser.close();
}
