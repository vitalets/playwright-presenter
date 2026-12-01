/**
 * Prepares a recorded presentation video for sharing, in place:
 * - Shortens still stretches: while the agent thinks between its commands, the recording shows a still page for as
 *   long as it takes. Every still stretch longer than MAX_STILL_S is cut to its first MAX_STILL_S, which keeps the
 *   presenter helpers' deliberate pauses (e.g. a caption hold) intact. A still start of the video (the loaded page
 *   while the agent prepares its first command) is cut to START_STILL_S. When that would make the video less than
 *   MIN_SAVED_S shorter, it isn't worth re-encoding for.
 * - With `--max-mb`, fits the video into that size limit (e.g. an attachment limit: GitHub allows 10 MB on free
 *   plans, 100 MB on paid ones) by re-encoding it at a lower bitrate. No limit without it.
 * - Converts it to `--format`: `mp4` by default (H.264, which plays nearly everywhere, e.g. Jira previews it, unlike
 *   Playwright's WebM), or `webm` to keep it WebM. A converted video is written next to the original, with the new
 *   extension, and the original is deleted. The output path is the first thing the script prints.
 * Self-contained (Node built-ins and FFmpeg on the PATH), so it runs with plain Node and no install:
 *
 *   node trim-video.mjs <video.webm> [--max-mb <MB>] [--format mp4|webm]
 *
 * Uses `ffmpeg` from PATH, not Playwright's bundled build, which lacks the filters this needs.
 * Run it once per video: the re-encode smooths small motion, so a second run would find and cut new stills.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const MAX_STILL_S = 3;
// Shorter at the start: the first helper call already pauses to let viewers take in the page.
const START_STILL_S = 1.5;
// Motion before this counts as part of the start still (see parseStills); must stay below START_STILL_S.
const START_SETTLE_S = 1;
const MIN_SAVED_S = 2;
/**
 * How to encode each output format, tuned for speed on CI runners: the codec, constant quality (used unless the
 * size limit needs a bitrate), and the arguments for a target bitrate in kbit/s.
 * @type {Record<string, { codec: string[]; quality: string[]; bitrate: (kbps: number) => string[] }>}
 */
const FORMATS = {
  // H.264 in yuv420p for the widest player support; faststart lets it play while it downloads. The scale filter
  // (see prepare) keeps the size even, which yuv420p needs.
  mp4: {
    codec: ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'],
    quality: ['-crf', '23'],
    bitrate: (kbps) => ['-b:v', `${kbps}k`, '-maxrate', `${kbps}k`, '-bufsize', `${2 * kbps}k`],
  },
  // VP9 like Playwright's recordings.
  webm: {
    codec: ['-c:v', 'libvpx-vp9', '-row-mt', '1', '-deadline', 'realtime', '-cpu-used', '8'],
    quality: ['-crf', '36', '-b:v', '0'],
    bitrate: (kbps) => ['-b:v', `${kbps}k`, '-minrate', `${kbps}k`, '-maxrate', `${kbps}k`],
  },
};
// Share of the size limit to aim for, a margin for the encoder's inaccuracy.
const SIZE_TARGET = 0.85;
// Bitrate encodes to try for the size limit: the encoder can miss the asked bitrate (VP9's realtime mode overshoots
// it by 1.5-2.5x on these recordings), so each retry scales it by how far the last one missed.
const SIZE_ATTEMPTS = 4;

/**
 * A still stretch from start to end (undefined = to the end of the video), and how much of it to keep.
 * @typedef {{ start: number; end?: number; keep: number }} Still
 */

/**
 * Trims the video, fits it into `maxMb`, if given, and converts it to `format`. Returns what it did, starting with
 * the output path.
 * @param {string} file
 * @param {{ maxMb?: number; format?: 'mp4' | 'webm' }} [options]
 */
export function prepare(file, { maxMb, format = 'mp4' } = {}) {
  const { codec, quality, bitrate } = FORMATS[format];
  const out = `${file.replace(/\.[^./\\]+$/, '')}.${format}`;
  const convert = out !== file;
  const maxBytes = maxMb === undefined ? Infinity : maxMb * 1024 * 1024;
  const { stills, duration } = findStills(file);
  const saved = savedSeconds(stills, duration);
  const trim = saved >= MIN_SAVED_S;
  const tooLarge = fs.statSync(file).size > maxBytes;
  if (!trim && !tooLarge && !convert) return `${file}: would save only ${saved.toFixed(1)}s, left as is`;
  const outDuration = duration === undefined ? undefined : duration - (trim ? saved : 0);
  if (!trim && !convert && !outDuration) return `${file}: over ${maxMb} MB, but its duration is unknown: left as is`;
  let filter = trim ? trimFilter(stills) : '[0:v]null[out]';
  if (format === 'mp4') filter = filter.replace(/\[out\]$/, '[even];[even]scale=trunc(iw/2)*2:trunc(ih/2)*2[out]');
  // Written next to the output and renamed, so a failed encode leaves the original in place.
  const tmp = `${out}.prepared.${format}`;
  /** @param {string[]} rate */
  const encode = (rate) => {
    execFileSync(
      'ffmpeg',
      [
        ...['-hide_banner', '-loglevel', 'error', '-y', '-i', file],
        ...['-filter_complex', filter, '-map', '[out]', ...codec, ...rate, tmp],
      ],
      { stdio: 'inherit' },
    );
    return fs.statSync(tmp).size;
  };
  // Constant quality first: usually small enough, and better looking than a forced bitrate.
  let size = trim || convert ? encode(quality) : Infinity;
  let reencoded = false;
  if (size > maxBytes && outDuration) {
    reencoded = true;
    const target = maxBytes * SIZE_TARGET;
    let kbps = (target * 8) / outDuration / 1000;
    for (let i = 0; i < SIZE_ATTEMPTS; i++) {
      size = encode(bitrate(Math.max(1, Math.floor(kbps))));
      if (size <= maxBytes) break;
      kbps *= target / size;
    }
  }
  // Even when it's still too large, the last (smallest) encode gives the upload the best chance.
  fs.renameSync(tmp, out);
  if (convert) fs.rmSync(file);
  const what = [
    convert ? `converted to ${format.toUpperCase()}` : '',
    trim
      ? `shortened still stretches ${describeStills(stills)} (saved ${saved === Infinity ? '?' : saved.toFixed(1)}s)`
      : '',
    reencoded ? `re-encoded to fit ${maxMb} MB` : '',
  ].filter(Boolean);
  const mb = (size / 1024 / 1024).toFixed(1);
  return `${out}: ${what.join('; ')}: ${mb} MB${size <= maxBytes ? '' : ', still over the limit'}`;
}

/**
 * Seconds the trim would save. A still that lasts to the end is measured to the video's end; with an unknown
 * duration it counts as worth it.
 * @param {Still[]} stills
 * @param {number | undefined} duration
 */
export function savedSeconds(stills, duration) {
  return stills.reduce((sum, { start, end, keep }) => sum + (end ?? duration ?? Infinity) - start - keep, 0);
}

/**
 * Cuts each kept part with trim and restarts its timestamps, then joins the parts.
 * @param {Still[]} stills
 */
export function trimFilter(stills) {
  /** @type {[number, number | undefined][]} [start, end) of the parts to keep; end undefined = to the end. */
  const keep = [];
  let from = 0;
  for (const still of stills) {
    const { start, end } = still;
    keep.push([from, start + still.keep]);
    from = end ?? Infinity;
  }
  if (from !== Infinity) keep.push([from, undefined]);
  return [
    `[0:v]split=${keep.length}${keep.map((_, i) => `[s${i}]`).join('')}`,
    ...keep.map(
      ([start, end], i) =>
        `[s${i}]trim=start=${start}${end === undefined ? '' : `:end=${end}`},setpts=PTS-STARTPTS[v${i}]`,
    ),
    `${keep.map((_, i) => `[v${i}]`).join('')}concat=n=${keep.length}:v=1:a=0[out]`,
  ].join(';');
}

/** @param {Still[]} stills */
function describeStills(stills) {
  return stills
    .map(
      ({ start, end, keep }) => `${start.toFixed(1)}-${end === undefined ? 'end' : `${end.toFixed(1)}s`} to ${keep}s`,
    )
    .join(', ');
}

/**
 * The still stretches longer than what's kept of them, and the video's duration, from the stderr of an
 * `mpdecimate,showinfo` run (see findStills).
 * @param {string} stderr
 */
export function parseStills(stderr) {
  // The encoder can still make block-level changes in the first second after the first keyframe, which would split
  // the start still. Ignoring them is safe: the first START_STILL_S are always kept, with any real motion in them.
  const kept = [...stderr.matchAll(/\[Parsed_showinfo.*? pts_time:([\d.]+)/g)]
    .map(([, t]) => Number(t))
    .filter((t, i) => i === 0 || t >= START_SETTLE_S);
  const [, h, m, s] = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr) ?? [];
  const duration = s === undefined ? undefined : Number(h) * 3600 + Number(m) * 60 + Number(s);
  /** @type {Still[]} */
  const stills = [];
  kept.forEach((start, i) => {
    const end = kept[i + 1];
    const keep = i === 0 ? START_STILL_S : MAX_STILL_S;
    if ((end ?? duration ?? Infinity) - start > keep) stills.push({ start, end, keep });
  });
  return { stills, duration };
}

/**
 * mpdecimate drops the frames that barely differ from the last kept one, so the gaps between kept frames are the
 * still stretches. It compares 8x8 blocks, which tells real motion (the pointer, a selection, a caption: strong
 * changes in a few blocks) from the encoder's faint whole-frame changes (e.g. its quality ramp-up after a
 * keyframe), which a whole-frame average like freezedetect's mistakes for motion and splits a still in two.
 * Comparing with the last kept frame, not the previous one, still catches slow fades as motion.
 * @param {string} file
 */
function findStills(file) {
  const { stderr, status } = spawnSync(
    'ffmpeg',
    [
      ...['-hide_banner', '-nostats', '-i', file],
      ...['-vf', 'mpdecimate,showinfo', '-map', '0:v:0', '-f', 'null', '-'],
    ],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
  if (status !== 0) throw new Error(`ffmpeg mpdecimate failed on ${file}:\n${stderr}`);
  return parseStills(stderr);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { 'max-mb': { type: 'string' }, format: { type: 'string', default: 'mp4' } },
  });
  const maxMb = values['max-mb'] === undefined ? undefined : Number(values['max-mb']);
  const { format } = values;
  if (positionals.length !== 1 || (maxMb !== undefined && !(maxMb > 0)) || (format !== 'mp4' && format !== 'webm')) {
    console.error('Usage: node trim-video.mjs <video.webm> [--max-mb <MB>] [--format mp4|webm]');
    process.exit(1);
  }
  console.log(prepare(positionals[0], { maxMb, format }));
}
