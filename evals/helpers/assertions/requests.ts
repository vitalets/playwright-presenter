/**
 * Checks the server request log for every substring in `contains` and none in `not-contains`.
 * Both options accept a string or a list of strings.
 * A missing log passes when no requests are required.
 */

import files from './files.ts';
import type { AssertionContext } from './helpers.ts';

type RequestChecks = {
  contains?: string | string[];
  'not-contains'?: string | string[];
};

export default function requests(
  output: string,
  { config, vars }: AssertionContext<RequestChecks, { storageDir: string }>,
) {
  return files(output, {
    vars,
    config: {
      files: [
        {
          path: '<storage>/requests.log',
          contains: config.contains,
          notContains: config['not-contains'],
          optional: config.contains === undefined || (Array.isArray(config.contains) && config.contains.length === 0),
        },
      ],
    },
  });
}
