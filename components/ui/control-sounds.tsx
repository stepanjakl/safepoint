'use client';

import { useEffect } from 'react';

import { playSound, type SoundName } from './sound';

const CONTROL = [
  'button',
  'a[href]',
  'input[type="checkbox"]',
  'input[type="radio"]',
  'input[type="button"]',
  'input[type="submit"]',
  '[role="button"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="option"]',
  '[role="menuitem"]',
  '[role="menuitemradio"]',
  '[role="menuitemcheckbox"]',
].join(', ');

const OFF = ':disabled, [aria-disabled="true"], [data-disabled]';
const KEYBOARD_CLICK_MS = 600;

function soundOf(
  target: EventTarget | null,
  pending: boolean,
): SoundName | null {
  if (!(target instanceof Element)) return null;
  const control = target.closest(CONTROL);
  if (!control || control.matches(OFF) || control.closest('[data-sound]'))
    return null;
  const role = control.getAttribute('role');
  if (
    role === 'switch' ||
    role === 'checkbox' ||
    role === 'menuitemcheckbox' ||
    (control instanceof HTMLInputElement && control.type === 'checkbox')
  ) {
    const on =
      control instanceof HTMLInputElement
        ? control.checked !== pending
        : control.getAttribute('aria-checked') !== 'true';
    return on ? 'switch-on' : 'switch-off';
  }
  if (
    role === 'tab' ||
    role === 'radio' ||
    role === 'menuitemradio' ||
    control.hasAttribute('aria-pressed') ||
    (control instanceof HTMLInputElement && control.type === 'radio')
  )
    return 'select';
  if (role === 'option' || role === 'menuitem') return 'pick';
  return control.textContent?.trim() ? 'press' : 'tap';
}

export function ControlSounds() {
  useEffect(() => {
    let keyed: { control: Element; at: number } | null = null;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
      if (event.target instanceof HTMLInputElement && event.key === 'Enter')
        return;
      const sound = soundOf(event.target, true);
      if (!sound || !(event.target instanceof Element)) return;
      keyed = { control: event.target, at: performance.now() };
      playSound(sound);
    };
    const onClick = (event: MouseEvent) => {
      if (
        keyed &&
        event.target instanceof Node &&
        keyed.control.contains(event.target) &&
        performance.now() - keyed.at < KEYBOARD_CLICK_MS
      )
        return;
      const sound = soundOf(event.target, false);
      if (sound) playSound(sound);
    };
    const onChange = (event: Event) => {
      if (
        event.target instanceof HTMLSelectElement &&
        !event.target.closest('[data-sound]')
      )
        playSound('pick');
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('change', onChange, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('change', onChange, true);
    };
  }, []);
  return null;
}
