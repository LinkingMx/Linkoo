import type { Schedule, Task } from '../../shared/contracts';
import { routeModel, type WorkUsageResponse } from '../../shared/models';
import { useModels } from '../hooks/use-models';
import { usePageData } from '../hooks/use-page-data';
import { money } from '../lib/money';
import { ModelPicker } from './models';
import { kindNames, modelOf, scheduleTarget, taskTarget, workUsagePath } from './model-targets';
import { t } from '../../shared/i18n';

export function WorkModel({ task }: { task: Task }) {
  const models = useModels();
  const usage = usePageData<WorkUsageResponse>(workUsagePath);
  const data = models.data;
  const kind = task.work;
  if (!data || !kind) return null;
  const current = routeModel(data, kind, { task: task.model, schedule: task.scheduleModel });
  if (!current) return null;
  const chosen = modelOf(data, current.selection);
  const follows =
    current.follows === 'task'
      ? t('its own choice')
      : current.follows === 'schedule'
        ? t('same as its schedule')
        : current.follows === 'light'
          ? t('same as {kind}, the light model', { kind: t(kindNames[kind]) })
          : t('same as {kind}', { kind: t(kindNames[kind]) });
  return (
    <div className="work-model">
      <span className="work-model-label">{t('Model')}</span>
      <span className="work-model-value">
        <strong>{chosen?.name ?? t('Model unavailable')}</strong> · {follows}
      </span>
      <ModelPicker
        manageConnections={false}
        target={taskTarget(data, { ...task, work: kind }, usage.data?.tasks[task.id])}
        label={t('Change')}
        appearance="quiet"
      />
    </div>
  );
}

export function ScheduleCost({ schedule }: { schedule: Schedule }) {
  const models = useModels();
  const usage = usePageData<WorkUsageResponse>(workUsagePath);
  const data = models.data;
  const current = data && routeModel(data, 'schedule', { schedule: schedule.model });
  const name = data && current ? modelOf(data, current.selection)?.name : undefined;
  const spent = usage.data?.schedules[schedule.id];
  const recent = spent ? spent.agentUsd + spent.otherUsd : 0;
  if (schedule.kind !== 'recurring' && recent <= 0) return null;
  return (
    <div className="work-model">
      <span className="work-model-label">{t('Expected cost')}</span>
      <span className="work-model-value">
        {schedule.monthlyUsd !== null ? (
          <>
            <strong>{t('≈{amount} a month', { amount: money(schedule.monthlyUsd) })}</strong>
            {name && ` ${t('on {name}', { name })}`}
            {recent > 0 && ` · ${t('{amount} in the last 30 days', { amount: money(recent) })}`}
          </>
        ) : schedule.kind === 'recurring' ? (
          <>
            <strong>{t('No estimate yet')}</strong>
            {recent > 0 && ` · ${t('{amount} in the last 30 days', { amount: money(recent) })}`}
          </>
        ) : (
          <>
            <strong>{money(recent)}</strong> {t('in the last 30 days')}
          </>
        )}
      </span>
    </div>
  );
}

export function ScheduleModel({ schedule }: { schedule: Schedule }) {
  const models = useModels();
  const usage = usePageData<WorkUsageResponse>(workUsagePath);
  const data = models.data;
  if (!data) return null;
  const current = routeModel(data, 'schedule', { schedule: schedule.model });
  if (!data.connections.some((item) => item.status === 'connected')) return null;
  return (
    <ModelPicker
      manageConnections={false}
      target={scheduleTarget(data, schedule, usage.data?.schedules[schedule.id])}
      label={current && !modelOf(data, current.selection) ? t('Model unavailable') : undefined}
    />
  );
}
