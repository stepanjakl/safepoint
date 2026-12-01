'use client';

import { useRef, useState, type ReactNode } from 'react';
import { Dialog, DialogTrigger, Heading, Popover } from 'react-aria-components';
import Clock from 'blode-icons-react/icons/clock';
import { Switch } from '@/components/ui/switch';
import { ChoiceGroup } from '@/components/ui/choice-group';
import { Fold } from '@/components/ui/fold';
import { HeadIconButton } from '@/components/app-shell/head-icon-button';
import {
  useAgentationPopoverDismiss,
  useAgentationPopoverProps,
} from '@/components/dev/agentation-popover';
import {
  WEEKDAYS,
  scheduleLabel,
  type ProcessSchedule,
} from '@/lib/shell/schedule';
import { cx } from '@/lib/ui/cx';
import { useProcessSchedule } from './schedule-store';

const CADENCES = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
] satisfies { value: ProcessSchedule['cadence']; label: string }[];

const DAYS = WEEKDAYS.map((day) => ({
  value: day,
  label: day.slice(0, 1),
  ariaLabel: day,
}));

export function ScheduleControl({
  processId,
  schedule: initial,
}: {
  processId: string;
  schedule: ProcessSchedule;
}) {
  const [schedule, update] = useProcessSchedule(processId, initial);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const popoverProps = useAgentationPopoverProps(triggerRef);
  useAgentationPopoverDismiss(
    open,
    () => setOpen(false),
    popoverRef,
    triggerRef,
  );
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <HeadIconButton
        ref={triggerRef}
        label={`Schedule: ${scheduleLabel(schedule)}`}
        tooltip={{
          label: 'Schedule',
          description: scheduleLabel(schedule),
          placement: 'bottom',
          isDisabled: open,
        }}
        size="alone"
        wash="rest"
        active={schedule.enabled}
        mark={schedule.enabled}
      >
        <Clock aria-hidden size={14} strokeWidth={1.8} />
      </HeadIconButton>
      <Popover
        ref={popoverRef}
        placement="bottom start"
        offset={6}
        className="popover-motion control-face surface-popover rounded-shell w-[min(18rem,calc(100vw-2rem))]"
        {...popoverProps}
      >
        <Dialog className="grid gap-3 p-3 outline-none">
          <ScheduleFields
            schedule={schedule}
            update={update}
            ruled
            title={
              <Heading
                slot="title"
                className="text-dense flex min-h-6 items-center font-medium"
              >
                Schedule
              </Heading>
            }
          />
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

export function ScheduleFields({
  schedule,
  update,
  title,
  ruled = false,
}: {
  schedule: ProcessSchedule;
  update: ReturnType<typeof useProcessSchedule>[1];
  ruled?: boolean;
  title: ReactNode;
}) {
  return (
    <>
      <div
        className={cx(
          'flex items-center gap-3',
          ruled && 'border-rule-faint border-b pb-3',
        )}
      >
        {title}
        <Switch
          aria-label="Scheduled runs"
          isSelected={schedule.enabled}
          onChange={(enabled) => update({ enabled })}
        />
      </div>

      <div className="grid">
        <div
          className="col-start-1 row-start-1 min-w-0"
          inert={!schedule.enabled}
        >
          <Fold open={schedule.enabled}>
            <ChoiceGroup
              label="Repeats"
              options={CADENCES}
              value={schedule.cadence}
              onChange={(cadence) => update({ cadence })}
            />
            <Fold open={schedule.cadence === 'weekly'} className="pt-4">
              <ChoiceGroup
                label="Day"
                options={DAYS}
                value={schedule.day}
                onChange={(day) => update({ day })}
              />
            </Fold>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <label className="text-meta text-muted flex items-center gap-3">
                Time
                <input
                  type="time"
                  value={schedule.time}
                  required
                  onChange={(event) => {
                    if (event.target.value)
                      update({ time: event.target.value });
                  }}
                  className="value field text-primary min-h-8 px-2 [color-scheme:inherit]"
                />
              </label>
              <p className="text-meta text-muted">{schedule.timezone}</p>
            </div>
          </Fold>
        </div>
        <div
          className="col-start-1 row-start-1 min-w-0"
          inert={schedule.enabled}
        >
          <Fold open={!schedule.enabled}>
            <p className="text-meta text-muted leading-normal">
              Start runs manually.
            </p>
          </Fold>
        </div>
      </div>
    </>
  );
}
