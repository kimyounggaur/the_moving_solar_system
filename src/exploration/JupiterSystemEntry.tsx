import React, { lazy, Suspense, useState, type ReactNode } from 'react';
import type { JovianView } from './jupiter-system-routing';
import entryUrl from 'virtual:jupiter-system-entry-url';
import { retryableImport, retryEntry } from './retryable-import';
import { JOVIAN_TEXT } from './jupiter-system-texts';

const F = JOVIAN_TEXT.frame;
const loadJupiterSystem = retryableImport(
  () => import('./JupiterSystemScreen'),
  attempt => retryEntry<typeof import('./JupiterSystemScreen')>(entryUrl, attempt),
);
const makeScreen = () => lazy(() => loadJupiterSystem().then(module => ({ default: module.JupiterSystemScreen })));

class JovianLoadBoundary extends React.Component<{
  onBack: () => void; onRetry: () => void; children: ReactNode;
}, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="mars-sunset-loading" role="alert">
      <p>{F.loadFailed}</p>
      <button type="button" onClick={this.props.onRetry}>다시 시도</button>
      <button type="button" onClick={this.props.onBack}>{F.backHome}</button>
    </div>;
  }
}

// Each retry creates a fresh lazy component so a rejected ESM import can recover.
export function JupiterSystemEntry(props: { initialView: JovianView; onBack: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const [Screen, setScreen] = useState(makeScreen);
  function retry() {
    setScreen(makeScreen);
    setAttempt(value => value+1);
  }
  return <JovianLoadBoundary key={attempt} onBack={props.onBack} onRetry={retry}>
    <Suspense fallback={<div className="mars-sunset-loading" role="status"><p>{F.loading}</p>
      <button type="button" onClick={props.onBack}>{F.backHome}</button></div>}>
      <Screen {...props}/>
    </Suspense>
  </JovianLoadBoundary>;
}
