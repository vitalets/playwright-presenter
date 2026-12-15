/**
 * promptfoo assertion on a video in the agent's working dir. Only the format is checked, not the content.
 *
 * Config:
 * - `path`: the video file, relative to the working dir. A `*` stands for one path segment; with several matches, the
 *   newest file is used.
 *
 * Vars `videoWidth` and `videoHeight`: the expected size in pixels. `videoHeight` can also be an inclusive
 * `[min, max]` range. Unset dimensions aren't checked.
 *
 * The video must not be empty. Needs `ffprobe` on the PATH.
 */

import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { type AssertionContext, findFile, result } from './helpers.ts';

type Config = {
  path: string;
};

type Vars = { videoWidth?: number; videoHeight?: number | [min: number, max: number] };

export default function video(_output: string, context: AssertionContext<Config, Vars>) {
  const { path } = context.config;
  const { videoWidth, videoHeight } = context.vars;
  const file = findFile(context.vars.workingDir, path);
  if (!file) return result(false, `${path} does not exist`);

  const size = statSync(file).size;
  const actual = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file],
    { encoding: 'utf8' },
  ).trim();
  const [width, height] = actual.split(',');
  const actualWidth = Number(width);
  const actualHeight = Number(height);
  if (!(actualWidth > 0 && actualHeight > 0)) return result(false, `${path} has no video dimensions`);

  const heightMatches = Array.isArray(videoHeight)
    ? actualHeight >= videoHeight[0] && actualHeight <= videoHeight[1]
    : videoHeight === undefined || actualHeight === videoHeight;
  const pass = size > 0 && (videoWidth === undefined || actualWidth === videoWidth) && heightMatches;
  return result(pass, `${size} bytes, ${actualWidth}x${actualHeight}`);
}
