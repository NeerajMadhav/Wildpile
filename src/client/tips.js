/**
 * Small labels for buttons that only show an icon: rest the mouse on one, or reach it with the keyboard, and its name appears.
 * One label for the whole app. It is a browser popover, so it also shows above open panels and is never cut off by them.
 * The text is `data-tip`, or else the name screen readers already use.
 */
const WAIT_MS = 400;
const GAP = 6;
const WITH_TIP = '[data-tip], .icon-button';

export function startTips() {
  const tip = document.createElement('div');
  if (!tip.showPopover) return () => {}; // Older browsers go without.
  tip.className = 'tip';
  tip.popover = 'manual';
  tip.setAttribute('aria-hidden', 'true'); // Screen readers already say the button's name.
  document.body.append(tip);
  let timer = null;
  let current = null;

  const hide = () => {
    clearTimeout(timer);
    current = null;
    if (tip.matches(':popover-open')) tip.hidePopover();
  };
  const show = () => {
    if (!current?.isConnected) return hide();
    tip.textContent = current.dataset.tip ?? current.getAttribute('aria-label');
    tip.showPopover();
    const at = current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = tip;
    const left = Math.min(Math.max(GAP, at.left + at.width / 2 - width / 2), innerWidth - width - GAP);
    const below = at.bottom + GAP;
    tip.style.left = `${left}px`;
    tip.style.top = `${below + height > innerHeight ? at.top - height - GAP : below}px`;
    return undefined;
  };
  const over = (event) => {
    const button = event.target.closest?.(WITH_TIP) ?? null;
    if (button === current) return;
    hide();
    if (!button || event.pointerType === 'touch') return;
    if (event.type === 'focusin' && !button.matches(':focus-visible')) return;
    current = button;
    timer = setTimeout(show, WAIT_MS);
  };
  const listeners = [['pointerover', over], ['focusin', over], ['focusout', hide], ['pointerdown', hide], ['keydown', (event) => event.key === 'Escape' && hide()], ['scroll', hide], ['click', hide]];
  listeners.forEach(([type, run]) => document.addEventListener(type, run, true));
  document.documentElement.addEventListener('pointerleave', hide);
  return () => {
    hide();
    listeners.forEach(([type, run]) => document.removeEventListener(type, run, true));
    document.documentElement.removeEventListener('pointerleave', hide);
    tip.remove();
  };
}
