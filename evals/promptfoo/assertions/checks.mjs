/**
 * promptfoo assertion: the shared deterministic checks (`../checks.mjs`) on the run's working dir, reported as one
 * component result per check. The case name comes from the test's `case` var.
 */

import { runChecks } from '../../checks.mjs';

export default function checks(output, context) {
  const metadata = context.providerResponse?.metadata;
  const workDir = metadata?.workDir ?? metadata?.workingDir;
  if (!workDir) return { pass: false, score: 0, reason: 'the provider returned no workDir or workingDir' };

  const results = runChecks({ workDir, report: String(output ?? ''), evalName: context.vars.case });
  const passed = results.filter((r) => r.passed).length;
  return {
    pass: passed === results.length,
    score: passed / results.length,
    reason: results.map((r) => `${r.passed ? 'PASS' : 'FAIL'} ${r.text}: ${r.evidence}`).join('\n'),
    componentResults: results.map((r) => ({
      pass: r.passed,
      score: r.passed ? 1 : 0,
      reason: r.evidence,
      assertion: { type: 'javascript', metric: r.text },
    })),
  };
}
