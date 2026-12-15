import { lazy, Suspense, useEffect, useState } from 'react';
import { GameApp } from './game/GameApp';
import { preloadScreenAssets } from './game/components/unitSprites';
import {
  describeFrameworkError, FRAMEWORK_DIAGNOSTICS_EVENT, FRAMEWORK_ERROR_EVENT, initializeFramework,
  runtimeDiagnostics, type FrameworkDiagnostics,
} from './game/engine/framework/runtime';

const ResearchWorkbench = lazy(async () => {
  try {
    const { ResearchWorkbench } = await import('./research/ui/ResearchWorkbench');
    return { default: ResearchWorkbench };
  } catch (firstError) {
    if (import.meta.env.DEV) {
      const mod = (await import(
        /* @vite-ignore */ `/src/research/ui/ResearchWorkbench.tsx?retry=${Date.now()}`
      )) as typeof import('./research/ui/ResearchWorkbench');
      return { default: mod.ResearchWorkbench };
    }
    throw firstError;
  }
});

interface Diagnostics {
  local?: FrameworkDiagnostics;
  worker?: FrameworkDiagnostics;
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();
  const [diagnostics, setDiagnostics] = useState<Diagnostics>({});
  const [researchMode, setResearchMode] = useState<boolean>(
    () => new URLSearchParams(window.location.search).get('mode') === 'research'
  );

  useEffect(() => {
    if (researchMode) {
      void preloadScreenAssets('BATTLE');
    }
  }, [researchMode]);

  useEffect(() => {
    let mounted = true;
    const failed = (event: Event) => setError((event as CustomEvent<string>).detail);
    const updated = (event: Event) => {
      const { local, worker } = (event as CustomEvent<Diagnostics>).detail;
      setDiagnostics(previous => ({ local: local ?? previous.local, worker: worker ?? previous.worker }));
    };
    window.addEventListener(FRAMEWORK_ERROR_EVENT, failed);
    window.addEventListener(FRAMEWORK_DIAGNOSTICS_EVENT, updated);
    initializeFramework().then(() => {
      if (!mounted) return;
      setDiagnostics(previous => ({ ...previous, local: runtimeDiagnostics() }));
      setReady(true);
    }).catch(reason => { if (mounted) setError(describeFrameworkError(reason)); });
    return () => {
      mounted = false;
      window.removeEventListener(FRAMEWORK_ERROR_EVENT, failed);
      window.removeEventListener(FRAMEWORK_DIAGNOSTICS_EVENT, updated);
    };
  }, []);

  const worker = diagnostics.worker;
  const local = diagnostics.local;
  const inspect = new URLSearchParams(window.location.search).has('frameworkDiagnostics');
  return (
    <div className="h-dvh flex flex-col overflow-hidden"
      data-framework-state={ready ? 'ready' : error ? 'failed' : 'loading'}
      data-framework-abi={local?.abi}
      data-framework-worker-mode={worker?.mode}
      data-ga-backend={worker?.calls.ga ? worker.backends.ga : undefined}
      data-pso-backend={worker?.calls.pso ? worker.backends.pso : undefined}
      data-combat-backend={worker?.calls.combat ? worker.backends.combat : local?.calls.combat ? local.backends.combat : undefined}
      data-fitness-backend={worker?.calls.fitness ? worker.backends.fitness : local?.calls.fitness ? local.backends.fitness : undefined}>
      {error && <div role="alert" className="absolute top-2 left-2 right-2 z-[1000] rounded bg-red-950 p-4 text-white">
        <p className="font-bold">Magic &amp; Machines computation error</p>
        <p>{error}</p>
        {ready && <button type="button" onClick={() => setError(undefined)}>Dismiss</button>}
      </div>}
      {inspect && local && <details className="absolute top-2 left-2 z-[1001] max-w-[90vw] rounded bg-slate-950 p-2 text-sm text-white">
        <summary>Runtime diagnostics</summary>
        <pre className="max-h-[50vh] overflow-auto">{JSON.stringify(diagnostics, null, 2)}</pre>
      </details>}
      {ready ? (
        researchMode ? (
          <Suspense fallback={<p role="status" className="p-4 text-slate-300">Loading Research Workbench…</p>}>
            <ResearchWorkbench onExit={() => setResearchMode(false)} />
          </Suspense>
        ) : (
          <GameApp onOpenResearch={() => setResearchMode(true)} />
        )
      ) : (
        !error && <p role="status" className="p-4">Initializing Magic &amp; Machines…</p>
      )}
    </div>
  );
}
