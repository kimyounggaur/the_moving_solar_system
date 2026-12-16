export type ActivityId = 'surface' | 'rover-viewer' | 'journal' | 'rulebook' | 'classroom' | 'kuiper' | 'belt' | 'jovian';
export type Background = {
  paused: boolean; journal: boolean; rulebookOpen: boolean; classroomOpen: boolean;
  kuiperOpen: boolean; beltOpen: boolean; jovianOpen: boolean;
};
type Entry = { id: ActivityId; returnFocus?: HTMLElement; meta?: unknown; beforeClose?: () => Promise<void> };
type Snapshot = {current: ActivityId | null; paused: boolean; suspended: boolean};
type Options = Omit<Entry, 'id'>;

/** Only the foremost activity owns input. A journal over a classroom keeps
 * that classroom mounted, so closing the journal can't resume the flight. */
export function backgroundActivity(s: Background): ActivityId | null {
  if (s.rulebookOpen) return 'rulebook';
  if (s.journal) return 'journal';
  if (s.jovianOpen) return 'jovian';
  if (s.beltOpen) return 'belt';
  if (s.kuiperOpen) return 'kuiper';
  if (s.classroomOpen) return 'classroom';
  return null;
}
export function createActivityHost() {
  let active: Entry | null = null;
  let hidden = false, generation = 0;
  let background: Background = {paused:false, journal:false,rulebookOpen:false,
    classroomOpen:false,kuiperOpen:false,beltOpen:false,jovianOpen:false};
  const subscribers = new Set<(s:Snapshot)=>void>();
  let snapshot: Snapshot = {current:null, paused:false, suspended:false};

  function publish() {
    const current = active?.id ?? backgroundActivity(background);
    const paused = hidden || background.paused || current !== null;
    const suspended = !!active || background.classroomOpen || background.beltOpen || background.kuiperOpen || background.jovianOpen;
    if (snapshot.current === current && paused === snapshot.paused && suspended === snapshot.suspended) return;
    snapshot = {current,paused,suspended};
    for (const fn of subscribers) fn(snapshot);
  }
  function close(id:ActivityId) {
    if (active?.id !== id) return;
    const button = active.returnFocus;
    active = null;
    const ticket = ++generation;
    publish();
    if (button) requestAnimationFrame(()=>{
      if (ticket===generation && !snapshot.current && button.isConnected && !button.closest('[inert]')) {
        button.focus({preventScroll:true});
      }
    });
  }
  async function open(id:ActivityId, opts:Options = {}) {
    if (active?.id===id) return;
    const ticket=++generation;
    if (active?.beforeClose) await active.beforeClose();
    if (ticket!==generation) return;
    active={...opts,id};
    publish();
  }
  return {
    get current(){return snapshot.current;},
    get paused(){return snapshot.paused;},
    get suspended(){return snapshot.suspended;},
    open, close,
    setBackground(next:Background){background=next;publish();},
    setHidden(value:boolean){hidden=value;publish();},
    subscribe(fn:(s:Snapshot)=>void){subscribers.add(fn);return ()=>{subscribers.delete(fn);};},
    getSnapshot:()=>snapshot
  };
}
export type ActivityHost = ReturnType<typeof createActivityHost>;
