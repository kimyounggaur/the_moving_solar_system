// Native details/summary retain their own Enter, Space and tab behavior.
// Closing a command menu should not strand focus on its hidden command,
// steal focus from a newly opened panel, or block flight after Tab leaves it.
export function installNativeMenuFocus(menu) {
  const summary = menu.querySelector('summary');
  menu.addEventListener('click', event => {
    if (!event.target.closest?.('button')) return;
    const restore = menu.contains(menu.ownerDocument.activeElement);
    menu.open = false;
    if (restore) summary.focus({ preventScroll: true });
  });
  menu.addEventListener('focusout', event => {
    if (menu.open && event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
}
