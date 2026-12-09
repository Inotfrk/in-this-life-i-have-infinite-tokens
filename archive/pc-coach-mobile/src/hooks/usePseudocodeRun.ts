import { useEffect, useRef, useState } from 'react';
import {
  createPseudocodeRunner,
  type PseudoLocale,
  type PseudoRunResult,
  type PseudoVirtualFile,
  type PseudoWorkspaceAction,
  type PseudocodeRunner,
} from '../domain/pseudocodeEngine.ts';
import type { PseudoExercise, PseudoExerciseCheck } from '../domain/pseudocodeExercises.ts';

interface RunJob {
  fileId: string;
  fileName: string;
  source: string;
  locale: PseudoLocale;
  exercise?: PseudoExercise;
  runner: PseudocodeRunner;
  exampleResult?: PseudoRunResult;
  checks: PseudoExerciseCheck[];
}

type Activity = { phase: 'run' | 'check'; fileId: string; fileName: string };

export function usePseudocodeRun(onFinish: (action: Extract<PseudoWorkspaceAction, { type: 'set-run-result' }>) => void) {
  const [activity, setActivity] = useState<Activity | null>(null);
  const currentJob = useRef<RunJob | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      currentJob.current = null;
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  function finish(job: RunJob, result: PseudoRunResult) {
    if (currentJob.current !== job) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    currentJob.current = null;
    setActivity(null);
    onFinish({
      type: 'set-run-result',
      result,
      run: { fileId: job.fileId, source: job.source, checks: job.checks.length ? job.checks : undefined },
    });
  }

  function pump(job: RunJob) {
    if (currentJob.current !== job) return;
    const { result } = job.runner.stepChunk();
    if (result) {
      if (!job.exercise || (!job.exampleResult && result.status !== 'success')) {
        finish(job, result);
        return;
      }

      const test = job.exercise.cases[job.checks.length];
      job.exampleResult ??= result;
      job.checks.push({
        label: test.label,
        variables: test.variables,
        expected: test.expected,
        actual: result.outputs,
        diagnostic: result.diagnostic ?? undefined,
        passed: result.status === 'success' && result.outputs.length === test.expected.length
          && test.expected.every((line, index) => line === result.outputs[index]),
      });

      const nextTest = job.exercise.cases[job.checks.length];
      if (!nextTest) {
        finish(job, job.exampleResult);
        return;
      }
      job.runner = createPseudocodeRunner(job.source, job.locale, { initialVariables: nextTest.variables });
      if (job.checks.length === 1) {
        setActivity({ phase: 'check', fileId: job.fileId, fileName: job.fileName });
      }
    }
    // Yield between chunks so the user can stop long runs and still edit other files.
    timer.current = setTimeout(() => pump(job), 16);
  }

  function start(file: PseudoVirtualFile, locale: PseudoLocale, exercise?: PseudoExercise) {
    if (currentJob.current) return false;
    const job: RunJob = {
      fileId: file.id,
      fileName: file.name,
      source: file.content,
      locale,
      exercise,
      runner: createPseudocodeRunner(file.content, locale, {
        captureTrace: true,
        initialVariables: exercise?.cases[0].variables,
      }),
      checks: [],
    };
    currentJob.current = job;
    setActivity({ phase: 'run', fileId: job.fileId, fileName: job.fileName });
    timer.current = setTimeout(() => pump(job), 0);
    return true;
  }

  function stop() {
    const job = currentJob.current;
    if (!job) return;
    const stopped = job.runner.cancel();
    const result = job.exampleResult
      ? { ...job.exampleResult, status: 'cancelled' as const, diagnostic: stopped.diagnostic }
      : stopped;
    finish(job, result);
  }

  return { activity, start, stop };
}
