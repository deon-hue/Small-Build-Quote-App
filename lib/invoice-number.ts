// Invoice numbers run in order, carrying on from the highest there is. The database counter (supabase/invoice-numbers.sql) is what makes sure a number is never
// given twice, even after a delete; this file is the shape of the number, and the fallback for a database that has not had that file run.

export const invoiceRef = (n: number) => 'INV-' + String(n).padStart(4, '0')

/** One more than the highest INV-number in the list. Numbers typed any other way are ignored. */
export function nextInvoiceRef(refs: (string | null | undefined)[]): string {
  const highest = refs.reduce((top, r) => {
    const m = /^INV-(\d{1,12})$/.exec(r ?? '')
    return m ? Math.max(top, Number(m[1])) : top
  }, 0)
  return invoiceRef(highest + 1)
}
