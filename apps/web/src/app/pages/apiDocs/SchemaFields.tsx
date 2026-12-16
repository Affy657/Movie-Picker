import { useState } from 'react';
import Button from '@/shared/components/Button';
import { useTranslation } from '@/shared/i18n';
import { schemaFields, type OpenApiDocument } from './apiReference';
import styles from './apiDocs.module.css';

type Schemas = OpenApiDocument['components']['schemas'];

export default function SchemaFields({
  name,
  schemas,
}: Readonly<{ name: string; schemas: Schemas }>) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());

  const toggle = (field: string) =>
    setOpened((current) => {
      const next = new Set(current);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });

  return (
    <ul className={styles.fields}>
      {schemaFields(name, schemas).map((field) => {
        const isOpen = opened.has(field.name);
        return (
          <li key={field.name} className={styles.field}>
            <span className={styles.fieldLine}>
              <code className={styles.fieldName}>{field.name}</code>
              <code className={styles.fieldType}>{field.type}</code>
              {field.nullable ? (
                <span className={styles.fieldNote}>{t('apiDocs.nullable')}</span>
              ) : null}
              {field.required ? null : (
                <span className={styles.fieldNote}>{t('apiDocs.optional')}</span>
              )}
              {field.opens ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-expanded={isOpen}
                  onClick={() => toggle(field.name)}
                >
                  {t(isOpen ? 'apiDocs.hideSchema' : 'apiDocs.showSchema', { name: field.opens })}
                </Button>
              ) : null}
            </span>
            {field.opens && isOpen ? <SchemaFields name={field.opens} schemas={schemas} /> : null}
          </li>
        );
      })}
    </ul>
  );
}
