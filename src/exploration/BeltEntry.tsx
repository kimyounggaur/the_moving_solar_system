import React, { lazy, Suspense, type ReactNode } from 'react';
import type { BeltView } from './asteroid-belt-routing';

const AsteroidBeltScreen = lazy(() => import('./AsteroidBeltScreen').then(module => ({ default: module.AsteroidBeltScreen })));

class BeltLoadBoundary extends React.Component<{ onBack: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="mars-sunset-loading" role="alert">
      <p>소행성대를 준비하지 못했어요. 돌아간 뒤 다시 열어 주세요.</p>
      <button onClick={this.props.onBack}>돌아가기</button>
    </div>;
  }
}

/** The exploration host owns suspension and input. Always offer a way back. */
export function BeltEntry(props: {
  initialView: BeltView;
  onBack: () => void;
  onOpenArchive?: (bodyId: 'vesta') => void;
}) {
  return <BeltLoadBoundary onBack={props.onBack}>
    <Suspense fallback={<div className="mars-sunset-loading" role="status"><p>소행성대를 준비하고 있어요.</p><button onClick={props.onBack}>돌아가기</button></div>}>
      <AsteroidBeltScreen {...props}/>
    </Suspense>
  </BeltLoadBoundary>;
}
