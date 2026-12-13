import { splitTemplates, type QuoteTemplate } from '@/lib/quote-templates'

/** The choices in a "which template?" drop-down: the company's templates from Back Office > Job Templates */
export default function TemplateOptions({ templates }: { templates: QuoteTemplate[] }) {
  const { filled, empty } = splitTemplates(templates)
  return (
    <>
      {filled.length > 0 && <optgroup label="My templates">{filled.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
      {empty.length > 0 && <optgroup label="Empty (nothing ticked yet)">{empty.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>}
    </>
  )
}
