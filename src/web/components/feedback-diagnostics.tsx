import { useId, useMemo, useState } from 'react';
import { ChevronDown, Code, Download } from './icons';
import type { FeedbackReport } from '../../shared/feedback';
import { parseFeedbackActivity } from '../../shared/feedback-activity';
import { integrationMetadata } from '../../shared/integrations';
import { Button, Checkbox } from './ui';
import { Tabs } from './tabs';
import { t } from '../../shared/i18n';

type ReportRecord = Record<string, unknown>;

function record(value: unknown): ReportRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as ReportRecord)
    : null;
}

function rows(value: unknown) {
  return Array.isArray(value) ? value.map(record).filter((row) => row !== null) : [];
}

function label(value: unknown, fallback: string) {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  const words = value.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  return words[0].toUpperCase() + words.slice(1).toLowerCase();
}

export function feedbackReportData(content: string) {
  try {
    const data = record(JSON.parse(content));
    const coverage = record(data?.coverage);
    return data?.format === 'nod-feedback-report-v3' &&
      ((coverage?.contentIncluded === true && coverage.redaction === 'best-effort') ||
        (coverage?.contentIncluded === false && coverage.redaction === 'unavailable'))
      ? data
      : null;
  } catch {
    return null;
  }
}

function Status({ value }: { value: unknown }) {
  const status = typeof value === 'string' || typeof value === 'number' ? String(value) : 'unknown';
  return (
    <span className="feedback-diagnostics-status" data-status={status}>
      {status === 'succeeded' ? t('Completed') : label(status, t('Unknown'))}
    </span>
  );
}

function ReportValue({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (value === null || value === undefined) return <span>{t('Not recorded')}</span>;
  if (typeof value === 'boolean') return <span>{value ? t('Yes') : t('No')}</span>;
  if (typeof value !== 'object')
    return <span className="feedback-diagnostics-value">{String(value)}</span>;
  if (depth >= 6)
    return (
      <span className="feedback-diagnostics-empty">
        {t('See the full report for nested details.')}
      </span>
    );
  if (Array.isArray(value))
    return value.length ? (
      <ul className="feedback-diagnostics-values">
        {value.map((item, index) => (
          <li key={index}>
            <ReportValue value={item} depth={depth + 1} />
          </li>
        ))}
      </ul>
    ) : (
      <span>{t('None')}</span>
    );
  const fields = Object.entries(value);
  return fields.length ? (
    <dl className="feedback-diagnostics-fields">
      {fields.map(([name, item]) => (
        <div key={name}>
          <dt>{label(name, t('Detail'))}</dt>
          <dd>
            <ReportValue value={item} depth={depth + 1} />
          </dd>
        </div>
      ))}
    </dl>
  ) : (
    <span>{t('No details')}</span>
  );
}

function reportDetails(entry: unknown) {
  const data = record(entry);
  return Object.entries(record(data?.data) ?? data ?? {}).filter(
    ([name]) =>
      ![
        'id',
        'turnId',
        'sessionId',
        'runId',
        'parentRunId',
        'callId',
        'messageId',
        'at',
        'createdAt',
        'ageMs',
        'tool',
        'event',
        'type',
        'status',
        'app',
        'provider',
        'source',
        'channel',
      ].includes(name),
  );
}

function reportLogs(data: ReportRecord | null) {
  const entries: ReportRecord[] = [];
  const starts = new Map<string, number>();
  for (const entry of [
    ...rows(data?.logs),
    ...rows(data?.failures),
    ...rows(data?.clientErrors),
  ].sort((a, b) => Number(b.ageMs ?? 0) - Number(a.ageMs ?? 0))) {
    const key = typeof entry.callId === 'string' ? `${entry.turnId ?? ''}:${entry.callId}` : null;
    const index = key ? starts.get(key) : undefined;
    if (entry.event === 'tool_end' && index !== undefined) {
      entries[index] = {
        ...entries[index],
        ...entry,
        data: { ...record(entries[index]?.data), ...record(entry.data) },
      };
      starts.delete(key!);
    } else {
      if (entry.event === 'tool_start' && key) starts.set(key, entries.length);
      entries.push(entry);
    }
  }
  return entries.reverse();
}

function ReportEntry({
  title,
  description,
  status,
  entry,
}: {
  title: string;
  description?: unknown;
  status?: unknown;
  entry: unknown;
}) {
  const details = reportDetails(entry);
  const Container = details.length ? 'details' : 'div';
  const Heading = details.length ? 'summary' : 'div';
  return (
    <Container className="feedback-diagnostics-entry">
      <Heading className="feedback-diagnostics-entry-heading">
        <span>
          <strong>{title}</strong>
          {typeof description === 'string' && description && <span>{description}</span>}
        </span>
        {status !== undefined && <Status value={status} />}
        {!!details.length && <ChevronDown size={14} />}
      </Heading>
      {!!details.length && (
        <div className="feedback-diagnostics-details">
          {details.map(([name, value]) => (
            <section key={name}>
              <h4>
                {name === 'output' || name === 'result'
                  ? t('Result')
                  : name === 'prompt'
                    ? t('Request')
                    : name === 'durationMs'
                      ? t('Duration')
                      : label(name, t('Details'))}
              </h4>
              <ReportValue
                value={
                  name === 'durationMs' && typeof value === 'number'
                    ? t('{seconds} seconds', { seconds: (value / 1000).toFixed(1) })
                    : value
                }
              />
            </section>
          ))}
        </div>
      )}
    </Container>
  );
}

const reportTabs = ['Chat', 'Activity', 'Connections'] as const;

export function FeedbackDiagnostics({
  included,
  report,
  preview,
  loading,
  error,
  frozen,
  onToggleIncluded,
  onReview,
  onRefresh,
}: {
  included: boolean;
  report: FeedbackReport | null;
  preview: boolean;
  loading: boolean;
  error: string;
  frozen: boolean;
  onToggleIncluded(): void;
  onReview(): void;
  onRefresh(): void;
}) {
  const previewId = useId();
  const [tab, setTab] = useState<(typeof reportTabs)[number]>('Chat');
  const data = useMemo(() => (report ? feedbackReportData(report.content) : null), [report]);
  const messages = rows(data?.messages);
  const turns = rows(data?.turns).reverse();
  const execution = rows(data?.execution).reverse();
  const logs = reportLogs(data);
  const connections: ReportRecord[] = [
    ...rows(data?.connections),
    ...rows(data?.directConnections).map((connection) => ({
      ...connection,
      method: 'direct',
      status: connection.reconnectRequired
        ? 'reconnect'
        : connection.replaced
          ? 'replaced'
          : 'configured',
    })),
    ...rows(data?.modelConnections),
  ];
  const activity = parseFeedbackActivity(record(data?.appActivity)?.entries).reverse();
  const coverage = record(data?.coverage);
  const sections = record(coverage?.sections);
  const unavailable = Object.values(sections ?? {}).some(
    (section) => record(section)?.status === 'unavailable',
  );
  function download() {
    if (!report || !data) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nod-diagnostic-report.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section
      className="feedback-diagnostics"
      aria-label={t('Diagnostic report')}
      data-analytics-private
    >
      <div className="feedback-diagnostics-heading">
        <label>
          <Checkbox checked={included} disabled={frozen} onChange={onToggleIncluded} />
          <span>{t('Include diagnostic report')}</span>
        </label>
        {included && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="feedback-diagnostics-review"
            disabled={!report && (loading || frozen)}
            onClick={onReview}
            aria-expanded={!!(preview && data)}
            aria-controls={preview && data ? previewId : undefined}
          >
            {loading ? t('Preparing…') : preview ? t('Hide') : t('Review')}
            <ChevronDown size={14} aria-hidden="true" />
          </Button>
        )}
      </div>
      <p className="feedback-diagnostics-disclosure">{t('Data is anonymized before sending.')}</p>
      {included && error && (
        <div className="feedback-diagnostics-error" role="alert">
          <span>{error}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={loading || frozen}
            onClick={onRefresh}
          >
            {t('Try again')}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={frozen}
            onClick={onToggleIncluded}
          >
            {t('Continue without report')}
          </Button>
        </div>
      )}
      {included && preview && report && (
        <div id={previewId} className="feedback-diagnostics-preview">
          {data ? (
            <>
              <Tabs
                id={previewId}
                panelId={`${previewId}-content`}
                className="feedback-diagnostics-tabs"
                variant="underline"
                label={t('Report sections')}
                value={tab}
                items={reportTabs.map((value) => ({
                  value,
                  label:
                    value === 'Chat'
                      ? t('Chat')
                      : value === 'Activity'
                        ? t('Activity')
                        : t('Connections'),
                }))}
                onValueChange={setTab}
              />
              {(unavailable || coverage?.redaction === 'unavailable') && (
                <p className="feedback-diagnostics-snapshot">
                  {coverage?.redaction === 'unavailable'
                    ? t('Message content and logs were omitted because redaction was unavailable.')
                    : t('Some diagnostics are unavailable.')}
                </p>
              )}
              <div
                key={tab}
                id={`${previewId}-content`}
                className="feedback-diagnostics-content"
                role="tabpanel"
                aria-labelledby={`${previewId}-${tab}`}
                tabIndex={0}
              >
                {tab === 'Chat' && (
                  <div className="feedback-diagnostics-messages">
                    {messages.map((message, index) => (
                      <div
                        className="feedback-diagnostics-message"
                        key={index}
                        data-role={message.role}
                      >
                        <strong>
                          {message.role === 'assistant'
                            ? 'Linkoo'
                            : message.role === 'user'
                              ? t('You')
                              : label(message.role, t('Message'))}
                        </strong>
                        <p>
                          {typeof message.text === 'string' ? message.text : t('[content omitted]')}
                        </p>
                      </div>
                    ))}
                    {!messages.length && (
                      <p className="feedback-diagnostics-empty">
                        {t('No message content in this report.')}
                      </p>
                    )}
                  </div>
                )}
                {tab === 'Activity' && (
                  <div className="feedback-diagnostics-groups">
                    {!!turns.length && (
                      <section>
                        <h3>{t('Requests')}</h3>
                        {turns.map((turn, index) => (
                          <ReportEntry
                            key={index}
                            title={label(turn.source ?? turn.channel, t('Request'))}
                            description={turn.error}
                            status={turn.status}
                            entry={turn}
                          />
                        ))}
                      </section>
                    )}
                    {!!logs.length && (
                      <section>
                        <h3>{t('Tools and logs')}</h3>
                        {logs.map((entry, index) => {
                          const details = record(entry.data) ?? entry;
                          return (
                            <ReportEntry
                              key={index}
                              title={label(
                                details.tool,
                                label(details.event, label(entry.event, t('App error'))),
                              )}
                              description={details.message ?? record(details.error)?.message}
                              status={
                                entry.event === 'tool_start'
                                  ? 'input'
                                  : entry.event === 'failure'
                                    ? 'failed'
                                    : (details.status ??
                                      (entry.event === 'tool_end' ? 'result' : undefined))
                              }
                              entry={entry}
                            />
                          );
                        })}
                      </section>
                    )}
                    {!!execution.length && (
                      <section>
                        <h3>{t('Agent activity')}</h3>
                        {execution.map((entry, index) => (
                          <ReportEntry
                            key={index}
                            title={label(entry.tool, t('Agent'))}
                            description={label(entry.type ?? entry.event, t('Activity'))}
                            entry={entry}
                          />
                        ))}
                      </section>
                    )}
                    {!!activity.length && (
                      <section>
                        <h3>{t('App activity')}</h3>
                        {activity.map((entry, index) => {
                          const properties = entry.properties;
                          const context = label(
                            properties.app,
                            label(properties.area, label(properties.provider, t('App'))),
                          );
                          const title =
                            entry.event === 'screen'
                              ? t('Opened {screen}', {
                                  screen: label(
                                    String(properties.screen ?? '').slice(1),
                                    t('Chat'),
                                  ),
                                })
                              : entry.event === 'request_failed'
                                ? t('{context} request failed', { context })
                                : entry.event === 'ui_error'
                                  ? t('{context} error', { context })
                                  : entry.event === 'service_used'
                                    ? t('{context} action', { context })
                                    : t('{context} connection', { context });
                          return (
                            <ReportEntry
                              key={index}
                              title={title}
                              status={properties.status ?? properties.outcome}
                              entry={entry}
                            />
                          );
                        })}
                      </section>
                    )}
                    {!turns.length && !logs.length && !execution.length && !activity.length && (
                      <p className="feedback-diagnostics-empty">
                        {t('No recent activity in this report.')}
                      </p>
                    )}
                  </div>
                )}
                {tab === 'Connections' && (
                  <div className="feedback-diagnostics-connections">
                    {connections.map((connection, index) => (
                      <ReportEntry
                        key={index}
                        title={
                          typeof connection.app === 'string'
                            ? integrationMetadata(connection.app).name
                            : label(connection.provider, label(connection.method, t('Connection')))
                        }
                        status={connection.status}
                        entry={connection}
                      />
                    ))}
                    {!connections.length && (
                      <p className="feedback-diagnostics-empty">
                        {t('No connections in this report.')}
                      </p>
                    )}
                  </div>
                )}
              </div>
              <div className="feedback-diagnostics-footer">
                <details className="feedback-diagnostics-full">
                  <summary>
                    <Code size={16} />
                    <span>{t('Full report')}</span>
                    <ChevronDown size={14} />
                  </summary>
                  <pre aria-label={t('Full diagnostic report')}>
                    {JSON.stringify(data, null, 2)}
                  </pre>
                </details>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="feedback-diagnostics-download"
                  aria-label={t('Download report')}
                  title={t('Download report')}
                  onClick={download}
                >
                  <Download size={16} /> <span>{t('Download')}</span>
                </Button>
              </div>
            </>
          ) : (
            <p className="feedback-diagnostics-snapshot" role="alert">
              {t('This report cannot be shared safely. Refresh it or continue without a report.')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
