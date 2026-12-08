/**
 * promptfoo assertion on a video in the agent's working dir. Only the format is checked, not the content.
 *
 * Config:
 * - `path`: the video file, relative to the working dir. A `*` stands for one path segment; with several matches, the
 *   newest file is used.
 * - `width`, `height`: the expected size in pixels.
 * - `noSiblings`: file extensions that must not be next to the video, e.g. `[".webm"]` for leftovers of a conversion.
 *
 * The video must not be empty. Needs `ffprobe` on the PATH.
 */

import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { dirname, extname } from 'node:path';
import { type AssertionContext, findFile, result } from './helpers.ts';

type Config = {
  path: string;
  width?: number;
  height?: number;
  noSiblings?: string[];
};

export default function video(_output: string, context: AssertionContext<Config>) {
  const { path, width, height, noSiblings = [] } = context.config;
  const file = findFile(context.providerResponse.metadata.workingDir, path);
  if (!file) return result(false, `${path} does not exist`);

  const siblings = readdirSync(dirname(file)).filter((name) => noSiblings.includes(extname(name)));
  if (siblings.length) return result(false, `next to the video: ${siblings.join(', ')}`);

  const size = statSync(file).size;
  const actual = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  ).trim();
  const [actualWidth, actualHeight] = actual.split(',').map(Number);
  const pass =
    size > 0 && (width === undefined || actualWidth === width) && (height === undefined || actualHeight === height);
  return result(pass, `${size} bytes, ${actualWidth}x${actualHeight}`);
}
