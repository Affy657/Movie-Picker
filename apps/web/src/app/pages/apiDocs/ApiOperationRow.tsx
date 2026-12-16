import { useEffect, useId, useRef, useState } from 'react';
import { Link2 } from 'lucide-react';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import Chip, { type ChipTone } from '@/shared/components/Chip';
import { Tabs, TabPanel, type TabDef } from '@/shared/components/Tabs';
import { apiBaseUrl } from '@/shared/api/client';
import { useTranslation } from '@/shared/i18n';
import { copyTextToClipboard } from '@/shared/utils/copyTextToClipboard';
import { ROUTES } from '@/app/routes';
import SchemaFields from './SchemaFields';
import TryIt from './TryIt';
import {
  curlCommand,
  exampleJson,
  type ApiOperation,
  type ApiResponse,
  type HttpMethod,
  type OpenApiDocument,
} from './apiReference';
import styles from './apiDocs.module.css';

type Schemas = OpenApiDocument['components']['schemas'];

const METHOD_TONE: Record<HttpMethod, ChipTone> = {
  get: 'success',
  post: 'primary',
  put: 'warning',
  patch: 'warning',
  delete: 'danger',
};

function ParameterTable({
  operation,
  location,
}: Readonly<{ operation: ApiOperation; location: string }>) {
  const { t } = useTranslation();
  const parameters = operation.parameters.filter((parameter) => parameter.location === location);
  if (parameters.length === 0) return null;
  return (
    <section className={styles.block}>
      <h3 className={styles.blockTitle}>
        {t(location === 'path' ? 'apiDocs.pathParameters' : 'apiDocs.queryParameters')}
      </h3>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{t('apiDocs.name')}</th>
              <th scope="col">{t('apiDocs.type')}</th>
              <th scope="col">{t('apiDocs.required')}</th>
            </tr>
          </thead>
          <tbody>
            {parameters.map((parameter) => (
              <tr key={parameter.name}>
                <td className={styles.mono}>{parameter.name}</td>
                <td className={styles.monoMuted}>{parameter.type}</td>
                <td>{t(parameter.required ? 'apiDocs.yes' : 'apiDocs.no')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SchemaExample({ name, schemas }: Readonly<{ name: string; schemas: Schemas }>) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  return (
    <div className={styles.example}>
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={shown}
        onClick={() => setShown((current) => !current)}
      >
        {t(shown ? 'apiDocs.hideExample' : 'apiDocs.showExample')}
      </Button>
      {shown ? (
        <>
          <pre className={styles.code} tabIndex={0}>
            {exampleJson(name, schemas)}
          </pre>
          <p className={styles.note}>{t('apiDocs.exampleNote')}</p>
        </>
      ) : null}
    </div>
  );
}

function ErrorReasons({ response, idBase }: Readonly<{ response: ApiResponse; idBase: string }>) {
  const { t } = useTranslation();
  if (response.reasons.length === 0) return null;
  const labelId = `${idBase}-${response.status}-reasons`;
  return (
    <div className={styles.reasons}>
      <span id={labelId} className={styles.reasonsLabel}>
        {t('apiDocs.errorReasons')}
      </span>
      <ul className={styles.reasonList} aria-labelledby={labelId}>
        {response.reasons.map((reason) => (
          <li key={reason}>
            <code className={styles.reason}>{reason}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ResponseDetail({
  response,
  schemas,
  idBase,
}: Readonly<{ response: ApiResponse; schemas: Schemas; idBase: string }>) {
  const { t } = useTranslation();
  const succeeds = response.status.startsWith('2');
  return (
    <div className={styles.responseDetail}>
      {response.type ? <code className={styles.schemaName}>{response.type}</code> : null}
      {response.type ? null : <p className={styles.note}>{t('apiDocs.noBody')}</p>}
      <ErrorReasons response={response} idBase={idBase} />
      {response.schemaName ? <SchemaFields name={response.schemaName} schemas={schemas} /> : null}
      {response.schemaName && succeeds ? (
        <SchemaExample name={response.schemaName} schemas={schemas} />
      ) : null}
    </div>
  );
}

function Responses({
  operation,
  schemas,
}: Readonly<{ operation: ApiOperation; schemas: Schemas }>) {
  const { t } = useTranslation();
  const idBase = `responses-${useId()}`;
  const [active, setActive] = useState(operation.responses[0]?.status ?? '');
  if (operation.responses.length === 0) return null;
  const tabs: TabDef<string>[] = operation.responses.map((response) => ({
    key: response.status,
    label: response.status,
  }));
  return (
    <section className={styles.block}>
      <h3 className={styles.blockTitle}>{t('apiDocs.responses')}</h3>
      <Tabs
        idBase={idBase}
        variant="pill"
        ariaLabel={t('apiDocs.responsesLabel')}
        tabs={tabs}
        active={active}
        onChange={setActive}
      />
      {operation.responses.map((response) => (
        <TabPanel
          key={response.status}
          idBase={idBase}
          tabKey={response.status}
          active={response.status === active}
        >
          {response.status === active ? (
            <ResponseDetail response={response} schemas={schemas} idBase={idBase} />
          ) : null}
        </TabPanel>
      ))}
    </section>
  );
}

function CurlExample({ operation }: Readonly<{ operation: ApiOperation }>) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const command = curlCommand(apiBaseUrl(), operation);
  return (
    <section className={styles.block}>
      <div className={styles.blockHead}>
        <h3 className={styles.blockTitle}>{t('apiDocs.example')}</h3>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            void copyTextToClipboard(command).then(setCopied);
          }}
        >
          {t(copied ? 'apiDocs.copied' : 'apiDocs.copy')}
        </Button>
      </div>
      <pre className={styles.code} tabIndex={0}>
        {command}
      </pre>
    </section>
  );
}

function CopyLink({ anchor }: Readonly<{ anchor: string }>) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const link = `${globalThis.location.origin}${ROUTES.apiDocs}#${anchor}`;
  return (
    <div className={styles.detailBar}>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          void copyTextToClipboard(link).then(setCopied);
        }}
      >
        <Link2 size={ICON_SIZE.sm} aria-hidden="true" />
        {t(copied ? 'apiDocs.linkCopied' : 'apiDocs.copyLink')}
      </Button>
    </div>
  );
}

function useScrollIntoViewWhenOpened(open: boolean) {
  const rowRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const row = rowRef.current;
    if (!open || !row) return;
    const { top } = row.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight) row.scrollIntoView({ block: 'start' });
  }, [open]);
  return rowRef;
}

export default function ApiOperationRow({
  operation,
  schemas,
  open,
  onToggle,
}: Readonly<{
  operation: ApiOperation;
  schemas: Schemas;
  open: boolean;
  onToggle: (anchor: string) => void;
}>) {
  const { t } = useTranslation();
  const rowRef = useScrollIntoViewWhenOpened(open);
  const detailId = `operation-${useId()}`;
  const headingId = `${detailId}-heading`;
  return (
    <li id={operation.anchor} ref={rowRef} className={styles.operation}>
      <button
        type="button"
        id={headingId}
        className={styles.operationHead}
        aria-expanded={open}
        aria-controls={detailId}
        onClick={() => onToggle(operation.anchor)}
      >
        <Chip tone={METHOD_TONE[operation.method]} className={styles.method}>
          {operation.method.toUpperCase()}
        </Chip>{' '}
        <span className={styles.operationText}>
          <code className={styles.operationPath}>{operation.displayPath}</code>{' '}
          <span className={styles.operationSummary}>{operation.summary}</span>
        </span>{' '}
        <Chip tone="muted" className={styles.access}>
          {t(operation.requiresSession ? 'apiDocs.session' : 'apiDocs.public')}
        </Chip>
      </button>
      {open ? (
        <section id={detailId} className={styles.operationDetail} aria-labelledby={headingId}>
          <CopyLink anchor={operation.anchor} />
          <div className={styles.detailColumn}>
            <ParameterTable operation={operation} location="path" />
            <ParameterTable operation={operation} location="query" />
            {operation.requestBodySchemaName ? (
              <section className={styles.block}>
                <h3 className={styles.blockTitle}>{t('apiDocs.requestBody')}</h3>
                <code className={styles.schemaName}>{operation.requestBodySchemaName}</code>
                <SchemaFields name={operation.requestBodySchemaName} schemas={schemas} />
                <SchemaExample name={operation.requestBodySchemaName} schemas={schemas} />
              </section>
            ) : null}
            <Responses operation={operation} schemas={schemas} />
          </div>
          <div className={styles.detailColumn}>
            <CurlExample operation={operation} />
            {operation.tryable ? <TryIt operation={operation} /> : null}
          </div>
        </section>
      ) : null}
    </li>
  );
}
