import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  Brain,
  Check,
  ChevronDown,
  ExternalLink,
  FileAudio,
  FileImage,
  KeyRound,
  Plus,
  Server,
  SlidersHorizontal,
  UserRound,
  Trash2,
} from './icons';
import type { Schedule, Task } from '../../shared/contracts';
import type {
  ModelChoice,
  ModelConnection,
  ModelLane,
  ModelProvider,
  ModelRoute,
  ModelSelection,
  ModelWorkspace,
  WorkKind,
  WorkUsage,
  WorkUsageResponse,
} from '../../shared/models';
import { describeModelFailure } from '../../shared/model-quota';
import { modelKeyError } from '../../shared/model-keys';
import { ModelFailureInline } from './model-failure';
import { appPages } from '../../shared/app-links';
import {
  modelProviderInfo,
  modelProviderNames,
  modelProviders,
  modelSource,
  openAIRegions,
  usesServerAddress,
  canReuseWorkCost,
  repriceUsd,
  routeModel,
} from '../../shared/models';
import { analyticsForCurrentSession } from '../lib/analytics';
import { money } from '../lib/money';
import { schedulesPath } from '../lib/schedule-reconciliation';
import {
  backupTarget,
  estimateModelChoices,
  kept,
  laneTarget,
  modelOf,
  sameModelSelection,
  scheduleTarget,
  taskTarget,
  unavailableLabel,
  workUsagePath,
} from './model-targets';
import {
  keyConnection,
  keySettingsReady,
  localServerAddress,
  modelSelection,
  noKeySettings,
  recommendedModel,
  useModelSignIn,
  useModels,
  type KeySettings,
} from '../hooks/use-models';
import { usePageData } from '../hooks/use-page-data';
import { SearchPicker } from './search-picker';
import { Tooltip } from './tooltip';
import { useSettingsDraft } from './settings-drafts';
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Field,
  Input,
  Loading,
  Notice,
  SearchField,
} from './ui';
import { t, tn } from '../../shared/i18n';

function slotted(text: string, slots: Record<string, ReactNode>) {
  return text.split(/(\{\w+\})/).map((part, index) => {
    const name = part.slice(1, -1);
    return part.startsWith('{') && name in slots ? (
      <Fragment key={index}>{slots[name]}</Fragment>
    ) : (
      part
    );
  });
}

const listsPrices = (provider: ModelProvider) =>
  provider === 'openrouter' || provider === 'hostinger' || provider === 'bifrost';

const modelProviderLogos: Partial<Record<ModelProvider, string>> = {
  openai: 'models/openai',
  anthropic: 'models/anthropic',
  google: 'models/google',
  openrouter: 'models/openrouter',
  hostinger: 'models/hostinger',
  'amazon-bedrock': 'models/amazon-bedrock',
  'google-vertex': 'models/google-vertex',
  azure: 'models/azure',
  'ant-ling': 'models/ant-ling',
  baseten: 'models/baseten',
  cerebras: 'models/cerebras',
  'cloudflare-workers-ai': 'models/cloudflare',
  'cloudflare-ai-gateway': 'models/cloudflare',
  deepseek: 'models/deepseek',
  fireworks: 'models/fireworks',
  groq: 'models/groq',
  huggingface: 'models/huggingface',
  'kimi-coding': 'models/kimi',
  meta: 'models/meta',
  minimax: 'models/minimax',
  'minimax-cn': 'models/minimax',
  mistral: 'models/mistral',
  moonshotai: 'models/moonshot',
  'moonshotai-cn': 'models/moonshot',
  nvidia: 'models/nvidia',
  opencode: 'models/opencode',
  'opencode-go': 'models/opencode-go',
  'qwen-token-plan': 'models/qwen',
  'qwen-token-plan-cn': 'models/qwen',
  'qwen-token-plan-individual': 'models/qwen',
  radius: 'models/radius',
  together: 'models/together',
  'vercel-ai-gateway': 'models/vercel',
  xai: 'models/xai',
  xiaomi: 'models/xiaomi',
  'xiaomi-token-plan-ams': 'models/xiaomi',
  'xiaomi-token-plan-cn': 'models/xiaomi',
  'xiaomi-token-plan-sgp': 'models/xiaomi',
  zai: 'models/zai',
  'zai-coding-cn': 'models/zai',
  bifrost: 'models/bifrost',
  compatible: 'server',
};

const modelPrice = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumSignificantDigits: 4,
});

export function ModelProviderLogo({
  provider,
  size = 16,
}: {
  provider: ModelProvider;
  size?: number;
}) {
  return (
    <span
      className="model-provider-logo"
      style={{
        width: size,
        height: size,
        maskImage: `url('/logos/${modelProviderLogos[provider] ?? 'server'}.svg')`,
      }}
      aria-hidden="true"
    />
  );
}

export function ModelKeyHelp({
  provider,
  className = 'model-key-note',
}: {
  provider: ModelProvider;
  className?: string;
}) {
  const info = modelProviderInfo[provider];
  return (
    <>
      <p className={className}>
        <a href={`https://${info.keyUrl}`} target="_blank" rel="noreferrer">
          {t('Get API key')}
        </a>
        {info.catalog === 'bundled' && ` ${t('Access is checked after you select a model.')}`}
      </p>
      {provider === 'google' && (
        <p className={className}>
          {slotted(
            t(
              'Gemini 4 Argon requires paid API access. Gemini 3.8 Flash is a lower-cost option with {link}. Google sign-in and AI app plans are separate from API access.',
            ),
            {
              link: (
                <a
                  href="https://ai.google.dev/gemini-api/docs/pricing"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('limited free access')}
                </a>
              ),
            },
          )}
        </p>
      )}
      {provider === 'cloudflare-workers-ai' && (
        <p className={className}>
          {t('Use a token with Workers AI Read and Edit permissions.')}{' '}
          <a
            href="https://developers.cloudflare.com/workers-ai/get-started/rest-api/"
            target="_blank"
            rel="noreferrer"
          >
            {t('Token setup')}
          </a>
        </p>
      )}
      {provider === 'cloudflare-ai-gateway' && (
        <p className={className}>
          {t(
            'Use a token with AI Gateway Read and Run permissions. Add Read to tokens created from the gateway.',
          )}{' '}
          <a
            href="https://developers.cloudflare.com/ai-gateway/configuration/authentication/"
            target="_blank"
            rel="noreferrer"
          >
            {t('Token setup')}
          </a>
        </p>
      )}
    </>
  );
}

function providerDescription(provider: ModelProvider) {
  switch (provider) {
    case 'openai':
      return t('ChatGPT Plus or Pro plan, or an API key');
    case 'anthropic':
      return t('API key only. Claude plans can’t be used here.');
    case 'google':
      return t('Gemini with an AI Studio key · Argon requires paid access');
    case 'openrouter':
      return t('Many models with one API key');
    case 'amazon-bedrock':
      return t('Models in your AWS account');
    case 'google-vertex':
      return t('Gemini with a Google Cloud API key');
    case 'azure':
      return t('A deployment in your Azure resource');
    case 'cloudflare-workers-ai':
      return t('Models in your Cloudflare account');
    case 'cloudflare-ai-gateway':
      return t('Models through your Cloudflare gateway');
    case 'compatible':
      return t('Ollama, LM Studio, vLLM or any other server');
    case 'bifrost':
      return t('Models through your Bifrost gateway, with prices');
    default:
      return t('Models with a {provider} API key', { provider: modelProviderNames[provider] });
  }
}

function connectionName(connection: ModelConnection, short = false) {
  if (!connection.keyEnding) return connection.label;
  const key = t('Key …{ending}', { ending: connection.keyEnding });
  return short && connection.label === modelSource(connection)
    ? key
    : `${connection.label} · ${key}`;
}

function connectionKind(connection: ModelConnection) {
  return connection.managed
    ? t('Server settings')
    : connection.method === 'subscription'
      ? t('ChatGPT plan')
      : connection.method === 'oauth'
        ? t('Connected with sign-in')
        : usesServerAddress(connection.provider)
          ? t('Model server')
          : t('API key');
}

function ModelConnectionAvatar({ connection }: { connection: ModelConnection }) {
  return (
    <span className="model-connection-avatar" aria-hidden="true">
      {usesServerAddress(connection.provider) ? (
        <Server size={18} />
      ) : connection.method === 'api_key' ? (
        <KeyRound size={18} />
      ) : (
        <UserRound size={18} />
      )}
    </span>
  );
}

export function CloudKeyFields({
  provider,
  value,
  onChange,
  disabled,
  workspaces = [],
  showWorkspace = false,
}: {
  provider: ModelProvider;
  value: KeySettings;
  onChange(value: KeySettings): void;
  disabled?: boolean;
  workspaces?: ModelWorkspace[];
  showWorkspace?: boolean;
}) {
  const [workspaceFallback, setWorkspaceFallback] = useState(false);
  useEffect(() => setWorkspaceFallback(false), [provider]);
  useEffect(() => {
    if (showWorkspace) setWorkspaceFallback(true);
  }, [showWorkspace, provider]);
  if (provider === 'openai')
    return (
      <Field label={t('API region')} hint={t('Match the region of your OpenAI API project.')}>
        <select
          className="input"
          value={value.region || 'global'}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, region: event.target.value })}
        >
          {Object.entries(openAIRegions).map(([region, name]) => (
            <option key={region} value={region}>
              {name}
            </option>
          ))}
        </select>
      </Field>
    );
  if (provider === 'anthropic')
    return showWorkspace || workspaceFallback || workspaces.length > 0 ? (
      <>
        {workspaces.length > 0 && (
          <Field label={t('Workspace')} hint={t('Choose the workspace Linkoo should use.')}>
            <select
              className="input"
              value={
                workspaces.some((item) => item.id === value.workspaceId) ? value.workspaceId : ''
              }
              disabled={disabled}
              onChange={(event) => onChange({ ...value, workspaceId: event.target.value })}
            >
              <option value="" disabled>
                {t('Choose a workspace')}
              </option>
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <details className="model-details">
          <summary>{t('Enter workspace ID manually')}</summary>
          <Field
            label={t('Workspace ID (optional)')}
            hint={t('Leave empty to find the workspace automatically.')}
          >
            <Input
              value={value.workspaceId}
              maxLength={100}
              placeholder="wrkspc_…"
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
              onChange={(event) => onChange({ ...value, workspaceId: event.target.value })}
            />
          </Field>
        </details>
      </>
    ) : null;
  if (provider === 'amazon-bedrock')
    return (
      <Field label={t('Region')}>
        <Input
          value={value.region}
          required
          maxLength={100}
          placeholder="us-east-1"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          disabled={disabled}
          onChange={(event) => onChange({ ...value, region: event.target.value })}
        />
      </Field>
    );
  if (provider === 'azure') return <AzureKeyFields {...{ value, onChange, disabled }} />;
  if (provider === 'cloudflare-workers-ai' || provider === 'cloudflare-ai-gateway')
    return (
      <>
        <Field label={t('Account ID')}>
          <Input
            value={value.accountId}
            required
            maxLength={32}
            autoComplete="off"
            spellCheck={false}
            autoFocus
            disabled={disabled}
            onChange={(event) => onChange({ ...value, accountId: event.target.value })}
          />
        </Field>
        {provider === 'cloudflare-ai-gateway' && (
          <Field label={t('Gateway ID')}>
            <Input
              value={value.gatewayId}
              required
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
              onChange={(event) => onChange({ ...value, gatewayId: event.target.value })}
            />
          </Field>
        )}
      </>
    );
  return null;
}

function AzureKeyFields({
  value,
  onChange,
  disabled,
}: {
  value: KeySettings;
  onChange(value: KeySettings): void;
  disabled?: boolean;
}) {
  const catalog = usePageData<{ models: { id: string; name: string }[] }>('/api/models/azure');
  const models = catalog.data?.models ?? [];
  return (
    <>
      <Field label={t('Endpoint')}>
        <Input
          inputMode="url"
          value={value.url}
          required
          maxLength={2000}
          placeholder="https://your-resource.openai.azure.com"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          disabled={disabled}
          onChange={(event) => onChange({ ...value, url: event.target.value })}
        />
      </Field>
      <Field label={t('Deployment name')}>
        <Input
          value={value.deployment}
          required
          maxLength={64}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          onChange={(event) => {
            const deployment = event.target.value;
            const named = models.find((model) => model.id === deployment.trim());
            onChange({ ...value, deployment, model: named?.id ?? value.model });
          }}
        />
      </Field>
      <Field label={t('Model')}>
        <select
          className="input"
          value={value.model}
          required
          disabled={disabled || !models.length}
          onChange={(event) => onChange({ ...value, model: event.target.value })}
        >
          <option value="" disabled>
            {catalog.error ? t('Models couldn’t load') : t('Choose the model it runs')}
          </option>
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name}
            </option>
          ))}
        </select>
      </Field>
    </>
  );
}

type ModelPanel =
  | { type: 'providers' }
  | { type: 'manage'; provider: ModelProvider }
  | { type: 'connect'; provider: ModelProvider; connectionId?: string };

function ModelSentences() {
  const models = useModels();
  const usage = usePageData<WorkUsageResponse>(workUsagePath);
  const schedules = usePageData<Schedule[]>(schedulesPath);
  const tasks = usePageData<Task[]>('/api/tasks');
  const data = models.data;
  if (!data) return null;
  const chat = modelOf(data, data.selection);
  const backups = data.backups ?? [];
  const lane = (kind: ModelLane) => {
    const value = data.routes?.[kind];
    const light = value === 'light' && data.light && modelOf(data, data.light);
    const own = value === 'light' ? null : kept(data, value);
    return (
      <>
        <ModelPicker
          appearance="statement"
          manageConnections={false}
          target={laneTarget(data, kind, usage.data?.lanes[kind])}
          label={
            light
              ? t('the light model')
              : own
                ? (modelOf(data, own)?.name ?? unavailableLabel)
                : t('the same model')
          }
        />
        {light ? `, ${light.name}` : ''}
      </>
    );
  };
  const ownSchedules = (schedules.data ?? []).filter(
    (schedule) =>
      kept(data, schedule.model) &&
      !sameModelSelection(
        routeModel(data, 'schedule', { schedule: schedule.model })?.selection,
        routeModel(data, 'schedule')?.selection,
      ),
  );
  const ownTasks = (tasks.data ?? []).filter(
    (task): task is Task & { work: WorkKind } =>
      Boolean(task.work && kept(data, task.model)) &&
      !task.closedAt &&
      !sameModelSelection(
        task.model,
        routeModel(data, task.work!, { schedule: task.scheduleModel })?.selection,
      ),
  );
  const work = usage.data;
  const price =
    work &&
    estimateModelChoices(data, [
      { usage: work.lanes.chat, model: data.selection },
      { usage: work.lanes.schedule, model: routeModel(data, 'schedule')?.selection },
      { usage: work.lanes.background, model: routeModel(data, 'background')?.selection },
      ...(work.own ?? []).map(({ kind, task, schedule, ...ownUsage }) => ({
        usage: ownUsage,
        model: routeModel(data, kind, { task, schedule })?.selection,
      })),
    ]);
  return (
    <section className="model-current-section" aria-label={t('Your models')}>
      <div className="statement-summary model-sentences">
        <p>
          {slotted(t('When you talk to Linkoo, it uses {model}.'), {
            model: (
              <ModelPicker
                appearance="statement"
                manageConnections={false}
                usage={work?.lanes.chat}
                label={chat?.name ?? t('no model yet')}
              />
            ),
          })}
        </p>
        {chat && (
          <p>
            {slotted(t('If it’s busy or unavailable, Linkoo tries {models}.'), {
              models: backups.length
                ? backups.map((choice, index) => {
                    const name = modelOf(data, choice)?.name ?? unavailableLabel;
                    return (
                      <Fragment key={index}>
                        {index ? t(', then ') : ''}
                        <ModelPicker
                          appearance="statement"
                          manageConnections={false}
                          target={backupTarget(data, index)}
                          label={
                            choice.connectionId === data.selection?.connectionId &&
                            choice.modelId === data.selection?.modelId
                              ? t('{name} (already your chat model)', { name })
                              : name
                          }
                        />
                      </Fragment>
                    );
                  })
                : t('no other model'),
            })}
          </p>
        )}
        <p>{slotted(t('Schedules use {model}.'), { model: lane('schedule') })}</p>
        <p>
          {slotted(t('Work Linkoo starts on its own uses {model}.'), {
            model: lane('background'),
          })}
        </p>
        {ownSchedules.map((schedule) => (
          <p key={schedule.id}>
            {slotted(t('{title} uses {model}.', { title: schedule.title }), {
              model: (
                <ModelPicker
                  appearance="statement"
                  manageConnections={false}
                  target={scheduleTarget(data, schedule, work?.schedules[schedule.id])}
                  label={modelOf(data, schedule.model)?.name ?? unavailableLabel}
                />
              ),
            })}
          </p>
        ))}
        {ownTasks.map((task) => (
          <p key={task.id}>
            {slotted(t('{title} uses {model}.', { title: task.title }), {
              model: (
                <ModelPicker
                  appearance="statement"
                  manageConnections={false}
                  target={taskTarget(data, task, work?.tasks[task.id])}
                  label={modelOf(data, task.model)?.name ?? unavailableLabel}
                />
              ),
            })}
          </p>
        ))}
      </div>
      {chat && backups.length < 3 && (
        <p className="model-sentences-note">
          <ModelPicker
            appearance="statement"
            manageConnections={false}
            target={backupTarget(data, backups.length)}
            label={t('Add a backup model')}
          />
        </p>
      )}
      {chat?.audio && (
        <p className="model-sentences-note">
          {chat.textModelName
            ? t('Text support: {name}', { name: chat.textModelName })
            : t('Text model unavailable')}
        </p>
      )}
      {price && price.recorded > 0 && (
        <p className="model-sentences-note" role="status">
          {price.unpriced.length
            ? t('Work on {names} has no price in Linkoo.', {
                names: price.unpriced.join(t(' and ')),
              })
            : Math.abs(price.projected - price.recorded) >= 0.01
              ? t(
                  'With these choices, the last 30 days would have cost about {projected} instead of {recorded}.',
                  { projected: money(price.projected), recorded: money(price.recorded) },
                )
              : t('Last 30 days: {amount}.', { amount: money(price.recorded) })}
        </p>
      )}
    </section>
  );
}

export function ModelSettings({ onDirtyChange }: { onDirtyChange?(dirty: boolean): void } = {}) {
  const models = useModels();
  const keyErrorId = useId();
  const [panel, setPanel] = useState<ModelPanel | null>(null);
  const [key, setKey] = useState('');
  const [url, setUrl] = useState('');
  const [settings, setSettings] = useState<KeySettings>(noKeySettings);
  const [providerSearch, setProviderSearch] = useState('');
  const [keyForm, setKeyForm] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [callback, setCallback] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const manageAdd = useRef<HTMLButtonElement>(null);
  const flow = useModelSignIn(models, () => {
    resetForm(false);
    setPanel(null);
  });
  const keyProvider = panel?.type === 'connect' ? panel.provider : null;
  const busy = models.busy || flow.pending || !!flow.signIn;
  const formDirty = Boolean(
    key.trim() ||
    (url.trim() && url.trim() !== localServerAddress) ||
    Object.values(settings).some((value) => value.trim()),
  );
  const dirty = busy || formDirty;
  const keyFormatError = keyProvider && key ? modelKeyError(keyProvider, key) : undefined;
  const keySubmissionError = ['/api/models/keys', '/api/models/endpoints'].includes(
    models.errorPath ?? '',
  )
    ? models.error
    : '';
  const keyError = keySubmissionError || keyFormatError;
  const canSaveKey = Boolean(
    keyProvider &&
    !keyFormatError &&
    (!models.workspaces.length || settings.workspaceId.trim()) &&
    (usesServerAddress(keyProvider)
      ? url.trim()
      : key.trim() && keySettingsReady(keyProvider, settings)),
  );
  function resetForm(clearError = true) {
    setKey('');
    setUrl('');
    setSettings(noKeySettings);
    setCallback('');
    models.setWorkspaces([]);
    if (clearError) models.setError('');
  }
  function closePanel() {
    if (busy) return;
    resetForm();
    setPanel(null);
    setDiscard(false);
  }
  async function saveKey() {
    if (!keyProvider || busy) return false;
    if (!canSaveKey) {
      models.setError(keyFormatError || t('Complete the connection details before saving.'));
      return false;
    }
    const saved = await models.change(
      usesServerAddress(keyProvider) ? '/api/models/endpoints' : '/api/models/keys',
      'POST',
      usesServerAddress(keyProvider)
        ? { url: url.trim(), key, provider: keyProvider }
        : keyConnection(keyProvider, key, settings),
    );
    if (saved) {
      resetForm();
      setPanel(null);
    }
    return saved;
  }
  useSettingsDraft('models-connection', {
    changes:
      formDirty && keyProvider
        ? [
            {
              label: t('{provider} connection', { provider: modelProviderNames[keyProvider] }),
              before: t('Not saved'),
              after: t('Connection details entered'),
            },
          ]
        : [],
    busy,
    save: saveKey,
    discard: closePanel,
  });
  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!panel) return;
    const frame = requestAnimationFrame(() => {
      const dialog = document.getElementById(`${keyErrorId}-dialog`);
      const target =
        dialog?.querySelector<HTMLElement>('input:not([disabled])') ??
        dialog?.querySelector<HTMLElement>('h2');
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [panel?.type, panel && 'provider' in panel ? panel.provider : null, keyForm, !!flow.signIn]);
  if (!models.data) return models.loading ? <Loading /> : <Notice>{models.error}</Notice>;
  const data = models.data;
  const connections = data.connections.filter(
    (connection) => !modelProviderInfo[connection.provider].speechOnly,
  );
  const providers = modelProviders.filter((provider) =>
    connections.some((connection) => connection.provider === provider),
  );
  const available = connections.some(
    (connection) => connection.status === 'connected' && connection.models.length > 0,
  );
  const listedProviders = modelProviders.filter((provider) =>
    `${modelProviderNames[provider]} ${providerDescription(provider)} ${provider}`
      .toLowerCase()
      .includes(providerSearch.trim().toLowerCase()),
  );
  function startConnection(provider: ModelProvider, connectionId?: string) {
    resetForm();
    setUrl(provider === 'compatible' ? localServerAddress : '');
    setKeyForm(provider !== 'openai' && provider !== 'openrouter');
    setPanel({ type: 'connect', provider, connectionId });
  }
  const panelProvider = panel && 'provider' in panel ? panel.provider : null;
  return (
    <div className="model-settings">
      {available && <ModelSentences />}
      <div className="model-section-heading">
        <h3>{connections.length ? t('Connections') : t('Connect a model')}</h3>
        {!!connections.length && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={(event) => {
              trigger.current = event.currentTarget;
              setProviderSearch('');
              setPanel({ type: 'providers' });
              models.setError('');
            }}
          >
            <Plus size={16} />
            {t('Add')}
          </Button>
        )}
      </div>
      <div className="model-services">
        {providers.map((provider) => {
          const accounts = connections.filter((connection) => connection.provider === provider);
          const attention = accounts.some(
            (connection) => connection.status !== 'connected' || connection.issue,
          );
          return (
            <div className="model-service" key={provider}>
              <ModelProviderLogo provider={provider} size={24} />
              <div className="model-service-identity">
                <strong>{modelProviderNames[provider]}</strong>
                <span>
                  {attention
                    ? t('{summary} · Needs attention', {
                        summary:
                          accounts.length === 1
                            ? connectionName(accounts[0]!, true)
                            : tn('{count} connection', '{count} connections', accounts.length),
                      })
                    : accounts.length === 1
                      ? connectionName(accounts[0]!, true)
                      : tn('{count} connection', '{count} connections', accounts.length)}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t('Manage {provider}', { provider: modelProviderNames[provider] })}
                onClick={(event) => {
                  trigger.current = event.currentTarget;
                  models.setError('');
                  setPanel({ type: 'manage', provider });
                }}
              >
                {t('Manage')}
              </Button>
            </div>
          );
        })}
      </div>
      {!connections.length && (
        <div className="model-empty-state">
          <p>{t('Use your plan, an API key or your own model server.')}</p>
          <Button
            type="button"
            variant="secondary"
            onClick={(event) => {
              trigger.current = event.currentTarget;
              setProviderSearch('');
              setPanel({ type: 'providers' });
            }}
          >
            <Plus size={16} />
            {t('Add connection')}
          </Button>
        </div>
      )}
      {!panel && models.error && <Notice>{models.error}</Notice>}
      <Dialog
        open={!!panel}
        onOpenChange={(open) => {
          if (open || busy) return;
          if (formDirty) setDiscard(true);
          else closePanel();
        }}
      >
        <DialogContent
          id={`${keyErrorId}-dialog`}
          className={`model-connection-dialog${panel?.type === 'providers' ? ' model-provider-dialog' : ''}`}
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
          }}
        >
          <DialogTitle tabIndex={-1} className="model-dialog-title">
            {panelProvider && <ModelProviderLogo provider={panelProvider} size={24} />}
            {panel?.type === 'providers'
              ? t('Add connection')
              : panel?.type === 'connect'
                ? t('Connect {provider}', { provider: modelProviderNames[panel.provider] })
                : panelProvider
                  ? modelProviderNames[panelProvider]
                  : t('Connections')}
          </DialogTitle>
          {panel?.type === 'providers' && (
            <>
              <SearchField
                placeholder={t('Search providers')}
                aria-label={t('Search providers')}
                value={providerSearch}
                onChange={(event) => setProviderSearch(event.target.value)}
                onClear={() => setProviderSearch('')}
              />
              <div className="model-provider-options" aria-label={t('Model providers')}>
                {listedProviders.map((provider) => (
                  <button
                    type="button"
                    className="model-provider-option"
                    key={provider}
                    onClick={() => startConnection(provider)}
                  >
                    <ModelProviderLogo provider={provider} size={22} />
                    <span>
                      <strong>{modelProviderNames[provider]}</strong>
                      <span>{providerDescription(provider)}</span>
                    </span>
                    <Plus size={16} />
                  </button>
                ))}
                {!listedProviders.length && (
                  <p className="model-empty" role="status">
                    {t('No matching providers.')}
                  </p>
                )}
              </div>
            </>
          )}
          {panel?.type === 'manage' && (
            <>
              <div className="model-accounts">
                {connections
                  .filter((connection) => connection.provider === panel.provider)
                  .map((connection) => (
                    <div className="model-connection" key={connection.id}>
                      <div className="model-connection-label">
                        <ModelConnectionAvatar connection={connection} />
                        <div className="model-connection-identity">
                          <strong>{connectionName(connection, true)}</strong>
                          <span
                            className={`model-connection-meta ${connection.issue ? 'reconnect' : connection.status}`}
                          >
                            {connection.status === 'reconnect'
                              ? t('{kind} · Needs attention', { kind: connectionKind(connection) })
                              : connection.issue
                                ? t('{kind} · Last request failed', {
                                    kind: connectionKind(connection),
                                  })
                                : connection.status === 'loading'
                                  ? t('{kind} · Models not loaded', {
                                      kind: connectionKind(connection),
                                    })
                                  : connectionKind(connection)}
                          </span>
                          {connection.issue?.reason &&
                            (() => {
                              const failure = describeModelFailure(connection.issue.reason);
                              return failure ? (
                                <div className="model-connection-meta reconnect">
                                  <ModelFailureInline failure={failure} />
                                </div>
                              ) : (
                                <span className="model-connection-meta reconnect">
                                  {connection.issue.reason}
                                </span>
                              );
                            })()}
                          {data.selection?.connectionId === connection.id && (
                            <span className="model-connection-meta model-connection-selected">
                              {t('Current model: {name}', {
                                name:
                                  connection.models.find(
                                    (model) => model.id === data.selection?.modelId,
                                  )?.name ?? data.selection.modelId,
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="model-service-actions">
                        {data.selection?.connectionId === connection.id && available && (
                          <ModelPicker
                            appearance="quiet"
                            label={t('Change model')}
                            manageConnections={false}
                          />
                        )}
                        {connection.status === 'reconnect' && !connection.managed && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              startConnection(
                                connection.provider,
                                connection.method !== 'api_key' ? connection.id : undefined,
                              )
                            }
                          >
                            {connection.method !== 'api_key'
                              ? t('Reconnect')
                              : usesServerAddress(connection.provider)
                                ? t('Add server')
                                : t('Add key')}
                          </Button>
                        )}
                        {(connection.status === 'connected' ||
                          connection.status === 'loading' ||
                          (connection.managed && connection.status === 'reconnect')) && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              void models.change(
                                `/api/models/connections/${connection.id}/refresh`,
                                'POST',
                              )
                            }
                          >
                            {connection.status === 'connected'
                              ? t('Reload models')
                              : connection.status === 'loading'
                                ? t('Load models')
                                : t('Try again')}
                          </Button>
                        )}
                        {!connection.managed && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title={t('Remove connection')}
                            aria-label={t('Remove {name}', { name: connectionName(connection) })}
                            disabled={busy}
                            onClick={() =>
                              void models
                                .change(`/api/models/connections/${connection.id}`, 'DELETE')
                                .then((saved) => {
                                  if (saved) manageAdd.current?.focus();
                                })
                            }
                          >
                            <Trash2 size={16} />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
              <div className="model-dialog-actions">
                <Button
                  ref={manageAdd}
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  onClick={() => startConnection(panel.provider)}
                >
                  <Plus size={16} />
                  {t('Add connection')}
                </Button>
              </div>
            </>
          )}
          {panel?.type === 'connect' && !flow.signIn && (
            <>
              {!keyForm && (panel.provider === 'openai' || panel.provider === 'openrouter') ? (
                <div className="model-connect-methods">
                  <p>{providerDescription(panel.provider)}</p>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void flow.connect(
                        panel.provider as 'openai' | 'openrouter',
                        panel.connectionId,
                      )
                    }
                  >
                    {panel.connectionId
                      ? t('Reconnect')
                      : panel.provider === 'openai'
                        ? t('Sign in with ChatGPT')
                        : t('Sign in with OpenRouter')}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => setKeyForm(true)}
                  >
                    <KeyRound size={16} />
                    {t('Use an API key')}
                  </Button>
                </div>
              ) : (
                <form
                  className="model-key-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveKey();
                  }}
                >
                  {usesServerAddress(panel.provider) && (
                    <Field label={t('Server address')}>
                      <Input
                        inputMode="url"
                        value={url}
                        required
                        maxLength={2000}
                        placeholder={
                          panel.provider === 'bifrost'
                            ? 'http://localhost:8080'
                            : localServerAddress
                        }
                        autoComplete="off"
                        spellCheck={false}
                        autoFocus
                        disabled={busy}
                        onChange={(event) => setUrl(event.target.value)}
                      />
                    </Field>
                  )}
                  <CloudKeyFields
                    provider={panel.provider}
                    value={settings}
                    workspaces={models.workspaces}
                    showWorkspace={Boolean(keySubmissionError)}
                    onChange={(next) => {
                      setSettings(next);
                      models.setError('');
                    }}
                    disabled={busy}
                  />
                  <Field
                    label={
                      usesServerAddress(panel.provider) ? t('API key (optional)') : t('API key')
                    }
                  >
                    <Input
                      type="password"
                      value={key}
                      required={!usesServerAddress(panel.provider)}
                      minLength={usesServerAddress(panel.provider) ? undefined : 8}
                      maxLength={32000}
                      autoComplete="off"
                      spellCheck={false}
                      disabled={busy}
                      aria-invalid={!!keyError}
                      aria-describedby={keyError ? keyErrorId : undefined}
                      onChange={(event) => {
                        setKey(event.target.value);
                        setSettings((current) => ({ ...current, workspaceId: '' }));
                        models.setWorkspaces([]);
                        models.setError('');
                      }}
                    />
                  </Field>
                  {keyError && (
                    <div id={keyErrorId}>
                      <Notice>{keyError}</Notice>
                    </div>
                  )}
                  {!usesServerAddress(panel.provider) && <ModelKeyHelp provider={panel.provider} />}
                  {usesServerAddress(panel.provider) && (
                    <p className="model-key-note">
                      {t(
                        'Linkoo also uses this model to check actions. Smaller models decide less reliably.',
                      )}
                    </p>
                  )}
                  <div className="model-dialog-actions">
                    <Button type="button" variant="ghost" disabled={busy} onClick={closePanel}>
                      {t('Cancel')}
                    </Button>
                    <Button type="submit" disabled={busy || !canSaveKey}>
                      {models.busy
                        ? t('Saving…')
                        : modelProviderInfo[panel.provider].catalog === 'bundled'
                          ? t('Save key')
                          : t('Connect')}
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}
          {flow.signIn && (
            <div className="model-sign-in">
              <p>{t('Finish sign-in in your browser.')}</p>
              <div className="model-service-actions">
                <Button type="button" variant="secondary" size="sm" onClick={flow.reopen}>
                  {t('Open sign-in')}
                  <ExternalLink size={16} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={flow.pending || models.busy}
                  onClick={() =>
                    void flow.cancel().then((done) => {
                      if (done) setCallback('');
                    })
                  }
                >
                  {t('Cancel sign-in')}
                </Button>
              </div>
              <details className="model-details">
                <summary>{t('Browser didn’t return to Linkoo?')}</summary>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void flow.complete(callback);
                  }}
                >
                  <Field label={t('Callback URL')}>
                    <Input
                      value={callback}
                      autoComplete="off"
                      disabled={models.busy}
                      onChange={(event) => setCallback(event.target.value)}
                      required
                      type="url"
                    />
                  </Field>
                  <Button type="submit" size="sm" disabled={models.busy || !callback.trim()}>
                    {t('Complete sign-in')}
                  </Button>
                </form>
              </details>
            </div>
          )}
          {models.error && !(panel?.type === 'connect' && keyForm && !flow.signIn && keyError) && (
            <Notice>{models.error}</Notice>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={discard} onOpenChange={setDiscard}>
        <DialogContent aria-describedby={`${keyErrorId}-discard`} className="model-discard-dialog">
          <DialogTitle>{t('Discard connection details?')}</DialogTitle>
          <p id={`${keyErrorId}-discard`} className="model-intro">
            {t('These details haven’t been saved.')}
          </p>
          <div className="model-dialog-actions">
            <Button type="button" variant="secondary" onClick={() => setDiscard(false)}>
              {t('Keep editing')}
            </Button>
            <Button type="button" onClick={closePanel}>
              {t('Discard')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export interface ModelTarget {
  title: string;
  value: ModelRoute | null;
  defaults: Array<{ value: 'light' | null; label: string; model: ModelSelection | null }>;
  usage?: WorkUsage;
  save(value: ModelRoute | null): Promise<true | string>;
}

function tokenPrice(pricing: ModelChoice['pricing']) {
  return pricing === 'variable'
    ? t('Price varies')
    : !pricing
      ? t('Price unavailable')
      : pricing.input === 0 && pricing.output === 0
        ? t('Free tokens')
        : t('{input} in · {output} out / 1M', {
            input: modelPrice.format(pricing.input),
            output: modelPrice.format(pricing.output),
          });
}

export function workPrice(usage: WorkUsage | undefined, model: ModelChoice | undefined) {
  const spent = usage ? usage.agentUsd + usage.otherUsd : 0;
  if (!usage || spent <= 0 || !model) return null;
  if (canReuseWorkCost(usage, model.id, model.pricing)) return money(spent);
  const value = repriceUsd(usage, model.pricing, model.audio);
  return value === null ? t('No price') : `≈ ${money(value)}`;
}

export function ModelPicker({
  manageConnections = true,
  surface = 'settings',
  label,
  target,
  usage: chatUsage,
  appearance = 'button',
}: {
  manageConnections?: boolean;
  surface?: 'settings' | 'onboarding';
  label?: string;
  target?: ModelTarget;
  usage?: WorkUsage;
  appearance?: 'button' | 'statement' | 'quiet';
}) {
  const models = useModels();
  const [saving, setSaving] = useState(false);
  const [targetError, setTargetError] = useState('');
  const busy = models.busy || saving;
  const usage = target ? target.usage : chatUsage;
  const pricedUsage = Boolean(usage && usage.agentUsd + usage.otherUsd > 0);
  const [open, setOpen] = useState(false);
  const [manage, setManage] = useState(false);
  const [search, setSearch] = useState('');
  const [provider, setProvider] = useState('all');
  const [active, setActive] = useState('');
  const [height, setHeight] = useState(300);
  const trigger = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const optionNodes = useRef(new Map<string, HTMLButtonElement>());
  const id = useId();
  const selected = target
    ? target.value && target.value !== 'light'
      ? target.value
      : (target.defaults.find((item) => item.value === target.value)?.model ?? undefined)
    : models.data?.selection;
  const connection = models.data?.connections.find((item) => item.id === selected?.connectionId);
  const model = connection?.models.find((item) => item.id === selected?.modelId);
  const sourceDescription = connection
    ? [...new Set([modelProviderNames[connection.provider], connectionName(connection)])].join(
        ' · ',
      )
    : '';
  const connections = (models.data?.connections ?? []).filter(
    (source) => source.status === 'connected',
  );
  const available = connections.flatMap((source) =>
    source.models
      .filter((item) => !target || !item.audio)
      .map((item) => ({
        source,
        item,
        recommended: item.id === recommendedModel(source)?.id,
        key: `${source.id}:${item.id}`,
      })),
  );
  const current = useRef(available);
  current.current = available;
  const canChoose = available.length > 0;
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const choices = available
    .filter(
      ({ source, item }) =>
        (provider === 'all' || source.provider === provider) &&
        words.every((word) =>
          `${item.name} ${item.id} ${source.label} ${source.keyEnding ?? ''} ${modelProviderNames[source.provider]} ${modelSource(source)}`
            .toLowerCase()
            .includes(word),
        ),
    )
    .sort(
      (a, b) =>
        Number(b.recommended) - Number(a.recommended) || a.item.name.localeCompare(b.item.name),
    );
  const groups = connections
    .map((source) => ({
      source,
      choices: choices.filter((choice) => choice.source.id === source.id),
    }))
    .filter((group) => group.choices.length);
  const enabled = groups
    .flatMap((group) => group.choices)
    .filter(({ item }) => !item.audio || item.textModelName);
  const leading =
    target && !words.length && provider === 'all'
      ? target.defaults.map((item) => ({ ...item, key: item.value ?? 'same' }))
      : [];
  const enabledKeys = [...leading.map(({ key }) => key), ...enabled.map(({ key }) => key)];
  const filterKey = enabledKeys.join('|');
  const selectedKey = target
    ? target.value === 'light'
      ? 'light'
      : target.value
        ? `${target.value.connectionId}:${target.value.modelId}`
        : 'same'
    : selected
      ? `${selected.connectionId}:${selected.modelId}`
      : '';
  const describe = (choice: ModelSelection | null) => {
    const source = models.data?.connections.find((item) => item.id === choice?.connectionId);
    return {
      source,
      model: source?.models.find((item) => item.id === choice?.modelId),
    };
  };
  useEffect(() => {
    if (!open) return;
    setActive((value) =>
      enabledKeys.includes(value)
        ? value
        : enabledKeys.includes(selectedKey)
          ? selectedKey
          : (enabledKeys[0] ?? ''),
    );
  }, [filterKey, selectedKey, open]);
  useEffect(() => {
    if (results.current) results.current.scrollTop = 0;
  }, [search, provider, open]);
  function focusOption(key: string) {
    const node = optionNodes.current.get(key);
    if (!node || node.disabled) return;
    setActive(key);
    node.focus({ preventScroll: true });
    const viewport = results.current;
    if (!viewport) return;
    const bounds = viewport.getBoundingClientRect();
    const item = node.getBoundingClientRect();
    if (item.top < bounds.top) viewport.scrollTop -= bounds.top - item.top;
    else if (item.bottom > bounds.bottom) viewport.scrollTop += item.bottom - bounds.bottom;
  }
  async function choose(key: string) {
    if (busy) return;
    if (target) {
      const fixed = target.defaults.find((item) => (item.value ?? 'same') === key);
      const choice = current.current.find((value) => value.key === key);
      if (!fixed && !choice) return;
      setSaving(true);
      setTargetError('');
      const saved = await target
        .save(fixed ? fixed.value : modelSelection(choice!.source, choice!.item.id))
        .finally(() => setSaving(false));
      if (saved === true) setOpen(false);
      else {
        setTargetError(saved);
        requestAnimationFrame(() => focusOption(key));
      }
      return;
    }
    const choice = current.current.find((value) => value.key === key);
    if (!choice || (choice.item.audio && !choice.item.textModelName)) return;
    const capture = analyticsForCurrentSession();
    if (
      await models.change(
        '/api/models/selection',
        'PUT',
        modelSelection(choice.source, choice.item.id),
      )
    ) {
      capture('model_selected', {
        provider: choice.source.provider in modelProviderNames ? choice.source.provider : 'other',
        entry: surface,
        recommended: choice.recommended,
      });
      setOpen(false);
    } else {
      capture('ui_error', { area: 'models', action: 'save' });
      requestAnimationFrame(() => focusOption(key));
    }
  }
  function navigate(event: KeyboardEvent<HTMLElement>) {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      busy ||
      !enabledKeys.length
    )
      return;
    const input = event.target === searchInput.current;
    if (!input && !(event.target as HTMLElement).closest('.model-option')) return;
    if (input && ['Home', 'End'].includes(event.key)) return;
    if (event.key === 'Enter' && input) {
      event.preventDefault();
      void choose(enabledKeys.includes(active) ? active : enabledKeys[0]!);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const index = enabledKeys.indexOf(active);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? enabledKeys.length - 1
          : input
            ? event.key === 'ArrowUp'
              ? enabledKeys.length - 1
              : Math.max(0, index)
            : Math.min(
                enabledKeys.length - 1,
                Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1)),
              );
    focusOption(enabledKeys[next]!);
  }
  const openPicker = () => {
    setTargetError('');
    setSearch('');
    setProvider('all');
    models.setError('');
    setHeight(
      Math.min(
        420,
        Math.max(
          156,
          (available.length + (target?.defaults.length ?? 0)) * 38 + connections.length * 38 + 12,
        ),
      ),
    );
    setActive(selectedKey);
    canChoose ? setOpen(true) : setManage(true);
  };
  const triggerLabel = target
    ? model
      ? t('{title}: {name}, {source}', {
          title: target.title,
          name: model.name,
          source: sourceDescription,
        })
      : t('{title}: not available', { title: target.title })
    : model
      ? t('Choose model: {name}, {source}', { name: model.name, source: sourceDescription })
      : canChoose
        ? t('Choose a model')
        : t('Connect a model');
  const triggerTitle = model
    ? `${model.name} · ${sourceDescription}${
        model.audio
          ? ` · ${
              model.textModelName
                ? t('Text support: {name}', { name: model.textModelName })
                : t('Text model unavailable')
            }`
          : ''
      }`
    : undefined;
  const Wrapper = appearance === 'statement' ? 'span' : 'div';
  return (
    <Wrapper
      className={appearance === 'statement' ? 'model-picker model-picker-inline' : 'model-picker'}
    >
      {appearance === 'statement' ? (
        <button
          ref={trigger}
          type="button"
          className="statement-value"
          disabled={models.loading}
          onClick={openPicker}
          aria-label={triggerLabel}
          title={triggerTitle}
        >
          {label ?? model?.name ?? t('Choose a model')}
        </button>
      ) : (
        <Button
          ref={trigger}
          type="button"
          variant={label && appearance !== 'quiet' ? 'secondary' : 'ghost'}
          size="sm"
          className="model-picker-trigger"
          disabled={models.loading}
          onClick={openPicker}
          aria-label={triggerLabel}
          title={triggerTitle}
        >
          {label ?? (
            <>
              <span className="model-picker-name">
                {model?.name ?? (canChoose ? t('Choose a model') : t('Connect a model'))}
              </span>
              {model ? <ChevronDown size={12} /> : <Plus size={16} />}
            </>
          )}
        </Button>
      )}
      {(!target || appearance !== 'statement') &&
        surface === 'settings' &&
        model &&
        connection?.status === 'reconnect' && (
          <a className="model-needs-reconnect" href="/settings/models">
            {t('Reconnect in {page}', { page: appPages['/settings/models'] })}
          </a>
        )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
      >
        <DialogContent
          className="model-picker-dialog"
          aria-describedby={undefined}
          onKeyDown={navigate}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            searchInput.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!manage) trigger.current?.focus();
          }}
        >
          <DialogTitle>{target?.title ?? t('Choose a model')}</DialogTitle>
          <p className="field-hint">
            {target ? t('Applies from the next run.') : t('Applies to your next message.')}
          </p>
          <div className="model-picker-toolbar">
            <SearchField
              inputRef={searchInput}
              placeholder={t('Search models or accounts')}
              aria-label={t('Search models or accounts')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onClear={() => {
                setSearch('');
                searchInput.current?.focus();
              }}
            />
            <SearchPicker
              className="model-provider-filter"
              value={provider}
              onChange={setProvider}
              disabled={busy}
              options={[
                { value: 'all', label: t('All providers') },
                ...Array.from(new Set(connections.map((source) => source.provider))).map(
                  (value) => ({ value, label: modelProviderNames[value] }),
                ),
              ]}
              labels={{
                choose: t('Filter model providers'),
                search: t('Search model providers'),
                placeholder: t('Search providers'),
                clear: t('Clear provider search'),
                list: t('Model providers'),
                empty: t('No matching providers'),
              }}
            />
          </div>
          <div
            ref={results}
            className="model-options"
            role={choices.length ? 'listbox' : 'region'}
            aria-label={t('Available models')}
            aria-busy={busy}
            style={{ '--model-results-height': `${height}px` } as CSSProperties}
          >
            {!!leading.length && (
              <div className="model-option-group" role="group" aria-label={t('Defaults')}>
                {leading.map((item) => {
                  const { source, model: chosen } = describe(item.model);
                  const price = workPrice(usage, chosen);
                  return (
                    <button
                      ref={(node) => {
                        if (node) optionNodes.current.set(item.key, node);
                        else optionNodes.current.delete(item.key);
                      }}
                      key={item.key}
                      type="button"
                      role="option"
                      aria-selected={selectedKey === item.key}
                      className="model-option model-option-default"
                      tabIndex={active === item.key ? 0 : -1}
                      disabled={busy}
                      onFocus={() => focusOption(item.key)}
                      onClick={() => void choose(item.key)}
                    >
                      <span className="model-option-copy">
                        <span className="model-option-heading">
                          <strong>{item.label}</strong>
                        </span>
                        <span className="model-option-detail">
                          {chosen && source
                            ? `${chosen.name} · ${modelProviderNames[source.provider]}`
                            : t('No model available')}
                        </span>
                      </span>
                      <span className="model-option-capabilities" />
                      {price && (
                        <span
                          className="model-option-price"
                          aria-label={t('{price} over 30 days', { price })}
                        >
                          {price}
                        </span>
                      )}
                      <span className="model-option-status" aria-hidden="true">
                        {selectedKey === item.key && <Check size={15} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {groups.map(({ source, choices: group }) => (
              <div
                key={source.id}
                className="model-option-group"
                role="group"
                aria-labelledby={`${id}-${source.id}`}
              >
                <div id={`${id}-${source.id}`} className="model-option-group-heading">
                  <ModelProviderLogo provider={source.provider} />
                  <strong>{modelProviderNames[source.provider]}</strong>
                  <span>{connectionName(source, true)}</span>
                </div>
                {group.map(({ item, key, recommended }) => {
                  const price = pricedUsage
                    ? workPrice(usage, item)
                    : target || listsPrices(source.provider)
                      ? tokenPrice(item.pricing)
                      : null;
                  return (
                    <button
                      ref={(node) => {
                        if (node) optionNodes.current.set(key, node);
                        else optionNodes.current.delete(key);
                      }}
                      key={key}
                      type="button"
                      role="option"
                      aria-selected={selectedKey === key}
                      className="model-option"
                      tabIndex={active === key ? 0 : -1}
                      disabled={busy || (item.audio && !item.textModelName)}
                      onFocus={() => focusOption(key)}
                      onClick={() => void choose(key)}
                    >
                      <span className="model-option-copy">
                        <span className="model-option-heading">
                          <strong>{item.name}</strong>
                          {recommended && (
                            <span className="model-option-recommended">{t('Recommended')}</span>
                          )}
                        </span>
                        {source.provider === 'google' && item.id === 'gemini-4-argon' && (
                          <span className="model-option-detail">
                            {t('Requires paid API access')}
                          </span>
                        )}
                        {source.provider === 'google' && item.id === 'gemini-3.8-flash' && (
                          <span className="model-option-detail">
                            {t('Lower cost · Limited free access')}
                          </span>
                        )}
                        {item.audio && (
                          <span className="model-option-detail">
                            {item.textModelName
                              ? t('Text support: {name}', { name: item.textModelName })
                              : t('Text model unavailable')}
                          </span>
                        )}
                      </span>
                      <span className="model-option-capabilities">
                        {item.images && (
                          <Tooltip content={t('Reads images')}>
                            <span role="img" aria-label={t('Reads images')}>
                              <FileImage size={14} />
                            </span>
                          </Tooltip>
                        )}
                        {item.audio && (
                          <Tooltip content={t('Audio input')}>
                            <span role="img" aria-label={t('Audio input')}>
                              <FileAudio size={14} />
                            </span>
                          </Tooltip>
                        )}
                        {item.efforts.some((effort) => effort !== 'off') && (
                          <Tooltip content={t('Extra thinking')}>
                            <span role="img" aria-label={t('Extra thinking')}>
                              <Brain size={14} />
                            </span>
                          </Tooltip>
                        )}
                      </span>
                      {price && (
                        <span
                          className="model-option-price"
                          aria-label={
                            pricedUsage
                              ? t('{price} over 30 days', { price })
                              : t('{price} tokens in US dollars', { price })
                          }
                        >
                          {price}
                        </span>
                      )}
                      <span className="model-option-status" aria-hidden="true">
                        {selectedKey === key && <Check size={15} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
            {!choices.length && (
              <div className="model-picker-empty" role="status">
                <span>{t('No matching models.')}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setProvider('all');
                    searchInput.current?.focus();
                  }}
                >
                  {t('Clear filters')}
                </Button>
              </div>
            )}
          </div>
          <div className="model-picker-footer">
            <span role="status">
              {pricedUsage
                ? t('{models} · Prices show the last 30 days of this work on each model.', {
                    models: tn('{count} model', '{count} models', choices.length),
                  })
                : target
                  ? t('{models} · Prices in USD per million tokens.', {
                      models: tn('{count} model', '{count} models', choices.length),
                    })
                  : connections.some((source) => listsPrices(source.provider))
                    ? t('{models} · Router prices in USD; rates can vary.', {
                        models: tn('{count} model', '{count} models', choices.length),
                      })
                    : tn('{count} model', '{count} models', choices.length)}
            </span>
            {manageConnections && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setOpen(false);
                  setManage(true);
                }}
              >
                <SlidersHorizontal size={15} />
                {t('Manage connections')}
              </Button>
            )}
          </div>
          {(targetError || models.error) && <Notice>{targetError || models.error}</Notice>}
        </DialogContent>
      </Dialog>
      <Dialog open={manage} onOpenChange={setManage}>
        <DialogContent
          className="model-settings-dialog"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
          }}
        >
          <DialogTitle>{t('Models')}</DialogTitle>
          <ModelSettings />
        </DialogContent>
      </Dialog>
    </Wrapper>
  );
}
