'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GradientAvatar } from '@outpacelabs/avatars';

import { signOut } from '@/app/access/actions';
import { cx } from '@/lib/ui/cx';
import { ProfileSettings } from './profile-settings';
import { visitorPalette } from '@/lib/shell/visitor-orb';
import { Tooltip } from '@/components/ui/tooltip';
import { ICON_BUTTON, MENU_RAIL, MenuIcon, RAIL_CELL } from './menu-parts';
import { cssTimeMs, prefersReducedMotion } from '@/lib/ui/motion';

const AVATAR_COLORS = ['#0d9488', '#22d3ee', '#0284c7', '#3f3f46', '#5eead4'];

function spinProfileOrb(
  orb: HTMLSpanElement,
  gradient: HTMLSpanElement,
  edge: HTMLSpanElement,
) {
  if (prefersReducedMotion() || orb.getAnimations().length > 0) {
    return;
  }

  const style = getComputedStyle(orb);
  const spin = {
    duration: cssTimeMs(style.getPropertyValue('--account-orb-spin')),
    easing: style.getPropertyValue('--account-orb-curve').trim(),
  };
  if (!(spin.duration > 0)) return;

  gradient.animate({ rotate: ['0turn', '24turn'] }, spin);
  orb.animate(
    {
      scale: [1, 1.12, 1],
      filter: ['brightness(1)', 'brightness(1.18)', 'brightness(1)'],
    },
    spin,
  );
  edge.animate(
    [
      { opacity: 0, easing: 'ease-out' },
      { opacity: 0.55, offset: 0.18 },
      { opacity: 0.55, offset: 0.85, easing: 'ease-in-out' },
      { opacity: 0 },
    ],
    { duration: spin.duration },
  );
}

export type AnonymousVisitor = { id: string; name: string; orb: number };

export function SidebarAccount({
  signedInAs = null,
  visitor = null,
}: {
  signedInAs?: string | null;
  visitor?: AnonymousVisitor | null;
}) {
  const named = signedInAs ?? visitor?.name ?? null;
  const avatarSeed = signedInAs
    ? `safepoint-${signedInAs}`
    : visitor
      ? `safepoint-visitor-${visitor.id}`
      : 'safepoint-maya';

  const avatarColors =
    (!signedInAs && visitor ? visitorPalette(visitor.name) : null) ??
    AVATAR_COLORS;

  const [ready, setReady] = useState(false);
  const [hovered, setHovered] = useState(false);
  const orbRef = useRef<HTMLSpanElement>(null);
  const gradientRef = useRef<HTMLSpanElement>(null);
  const edgeRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className="shell-profile-row shell:h-shell-header flex items-center justify-between gap-2.5"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <button
        type="button"
        aria-label={`Spin ${named ?? 'Maya'}’s profile orb`}
        className={cx(
          MENU_RAIL,
          'focus-visible:outline-field-edge-active cursor-pointer rounded-full focus-visible:outline-2',
        )}
        onClick={() => {
          if (orbRef.current && gradientRef.current && edgeRef.current) {
            spinProfileOrb(
              orbRef.current,
              gradientRef.current,
              edgeRef.current,
            );
          }
        }}
      >
        <span ref={orbRef} aria-hidden="true" className="account-orb grid">
          <span
            ref={gradientRef}
            className="relative grid overflow-hidden rounded-full"
          >
            <GradientAvatar
              seed={avatarSeed}
              size={RAIL_CELL}
              colors={avatarColors}
              className={cx(
                'ease-out-quad transition-opacity duration-(--duration-pane)',
                ready ? 'opacity-100' : 'opacity-0',
              )}
            />
            <span
              ref={edgeRef}
              className="pointer-events-none absolute inset-0 opacity-0"
              style={{
                backgroundImage: `radial-gradient(circle closest-side, transparent 55%, ${avatarColors[0]} 100%)`,
              }}
            />
          </span>
        </span>
      </button>
      <ScrollingName hovered={hovered}>{named ?? 'Maya'}</ScrollingName>
      {signedInAs ? (
        <form action={signOut} className="contents">
          <span className={MENU_RAIL}>
            <Tooltip label="Sign out">
              <button
                type="submit"
                className={ICON_BUTTON}
                aria-label="Sign out"
              >
                <MenuIcon name="signOut" />
              </button>
            </Tooltip>
          </span>
        </form>
      ) : null}
      <span className={MENU_RAIL}>
        <ProfileSettings />
      </span>
    </div>
  );
}

function ScrollingName({
  children,
  hovered,
}: {
  children: string;
  hovered: boolean;
}) {
  const outerRef = useRef<HTMLParagraphElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(0);

  const measure = useCallback(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const diff = inner.scrollWidth - outer.clientWidth;
    setOverflow(diff > 0 ? diff : 0);
  }, []);

  useEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (outerRef.current) observer.observe(outerRef.current);
    return () => observer.disconnect();
  }, [measure, children]);

  const scrolled = hovered && overflow > 0;

  return (
    <p
      ref={outerRef}
      className="text-primary text-dense mr-auto min-w-0 overflow-hidden font-semibold"
    >
      <span
        ref={innerRef}
        className="account-name-scroll"
        data-scrolled={scrolled || undefined}
        style={{
          transform: scrolled ? `translateX(-${overflow}px)` : 'none',
        }}
      >
        {children}
      </span>
    </p>
  );
}
