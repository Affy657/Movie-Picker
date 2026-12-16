import { type SubmitEvent, useState } from 'react';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import Field from '@/shared/components/Field';
import { apiBaseUrl } from '@/shared/api/client';
import { useTranslation } from '@/shared/i18n';
import { exampleValues, requestUrl, type ApiOperation, type ApiParameter } from './apiReference';
import styles from './apiDocs.module.css';

type TrialResult =
  { kind: 'answered'; status: number; ms: number; body: string } | { kind: 'failed' };

function prettyBody(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

async function sendTrial(url: string): Promise<TrialResult> {
  const startedAt = performance.now();
  try {
    const response = await fetch(url, {
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });
    const body = prettyBody(await response.text());
    return {
      kind: 'answered',
      status: response.status,
      ms: Math.round(performance.now() - startedAt),
      body,
    };
  } catch {
    return { kind: 'failed' };
  }
}

function isShownFirst(parameter: ApiParameter): boolean {
  return parameter.location === 'path' || parameter.required || parameter.example !== undefined;
}

function ParameterInput({
  parameter,
  value,
  onChange,
}: Readonly<{ parameter: ApiParameter; value: string; onChange: (value: string) => void }>) {
  return (
    <Field label={<code>{parameter.name}</code>}>
      {({ id, describedBy }) => (
        <input
          id={id}
          className="input"
          aria-describedby={describedBy}
          value={value}
          required={parameter.location === 'path'}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      )}
    </Field>
  );
}

export default function TryIt({ operation }: Readonly<{ operation: ApiOperation }>) {
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<string, string>>(() => exampleValues(operation));
  const [showingAll, setShowingAll] = useState(false);
  const [sending, setSending] = useState(false);
  const firstParameters = operation.parameters.filter(isShownFirst);
  const otherParameters = operation.parameters.filter((parameter) => !isShownFirst(parameter));
  const [result, setResult] = useState<TrialResult>();
  const missingPathValue = operation.parameters.some(
    (parameter) => parameter.location === 'path' && !values[parameter.name]?.trim()
  );

  const send = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSending(true);
    setResult(await sendTrial(requestUrl(apiBaseUrl(), operation, values)));
    setSending(false);
  };

  return (
    <form className={styles.tryIt} onSubmit={send}>
      <h3 className={styles.blockTitle}>{t('apiDocs.tryIt')}</h3>
      {[...firstParameters, ...(showingAll ? otherParameters : [])].map((parameter) => (
        <ParameterInput
          key={parameter.name}
          parameter={parameter}
          value={values[parameter.name] ?? ''}
          onChange={(value) => setValues((current) => ({ ...current, [parameter.name]: value }))}
        />
      ))}
      {otherParameters.length > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={showingAll}
          onClick={() => setShowingAll((current) => !current)}
        >
          {showingAll
            ? t('apiDocs.fewerParameters')
            : t('apiDocs.moreParameters', { count: otherParameters.length })}
        </Button>
      ) : null}
      <Button type="submit" variant="primary" loading={sending} disabled={missingPathValue}>
        {t('apiDocs.send')}
      </Button>
      <p className={styles.note}>{t('apiDocs.tryItNote')}</p>
      {result?.kind === 'failed' ? (
        <p className={styles.note} role="alert">
          {t('apiDocs.tryItFailed')}
        </p>
      ) : null}
      {result?.kind === 'answered' ? (
        <div className={styles.trialResult}>
          <span className={styles.trialStatus} aria-live="polite">
            <Chip tone={result.status < 400 ? 'success' : 'danger'}>{String(result.status)}</Chip>
            <span className={styles.note}>{t('apiDocs.responseTime', { ms: result.ms })}</span>
          </span>
          <pre className={styles.code} aria-label={t('apiDocs.responseBody')} tabIndex={0}>
            {result.body}
          </pre>
        </div>
      ) : null}
    </form>
  );
}
