"use client";

import { useMemo, useState } from "react";
import {
  addPaymentAction,
  addTransferAction,
  etimsAction,
  saveAccountAction,
  saveBillingAction,
  saveContactAction,
  saveExpenseAction,
  saveInvoiceAction,
} from "@/app/admin/finance-actions";
import type { PickerItem } from "@/lib/inventory";
import { VAT_LABELS, calcTotals, formatKes, num, type LineItem, type VatCode } from "@/lib/money";
import { FormMessage, SubmitButton, useAdminForm } from "./FormBits";

type Option = { id: string; name: string };

// --- quote / invoice editor ----------------------------------------------------------------

type InvoiceInput = {
  id?: string;
  customer_id?: string;
  issue_date?: string;
  due_date?: string | null;
  lpo_number?: string;
  credit_reason?: string;
  items?: LineItem[];
  discount?: number;
  notes?: string;
  terms?: string;
};

// "source" only lives in the editor: it decides whether a line is picked from the
// inventory or typed in as a custom item (a service or anything not in stock).
type EditorLine = LineItem & { source: "inventory" | "custom" };
const blankLine = (source: EditorLine["source"]): EditorLine => ({ description: "", qty: 1, unitPrice: 0, vat: "standard", source });
const qtyText = (n: number) => n.toLocaleString("en-KE", { maximumFractionDigits: 2 });

export function InvoiceForm({
  kind,
  invoice,
  customers,
  products,
  inventory,
  vatRegistered,
  defaultTerms,
  defaultCustomer,
  today,
  creditFor,
  creditReasons = [],
}: {
  today: string;
  kind: "quote" | "invoice" | "credit_note";
  /** For credit notes: the invoice being corrected. */
  creditFor?: { id: string; number: string; customerName: string; total: number; left: number };
  creditReasons?: string[];
  invoice?: InvoiceInput;
  customers: Option[];
  products: { slug: string; title: string }[];
  inventory: PickerItem[];
  vatRegistered: boolean;
  defaultTerms: string;
  defaultCustomer?: string;
}) {
  const { state, pending, onSubmit } = useAdminForm(saveInvoiceAction);
  const [customer, setCustomer] = useState(invoice?.customer_id ?? defaultCustomer ?? "");
  const [items, setItems] = useState<EditorLine[]>(
    invoice?.items?.length
      ? invoice.items.map((i) => ({ ...i, source: i.item ? "inventory" : "custom" }))
      : [blankLine(inventory.length ? "inventory" : "custom")]
  );
  const [discount, setDiscount] = useState(String(invoice?.discount || ""));
  const totals = useMemo(() => calcTotals(items, num(discount), vatRegistered), [items, discount, vatRegistered]);
  const label = kind === "quote" ? "Quotation" : kind === "credit_note" ? "Credit note" : "Invoice";
  const credit = kind === "credit_note";

  const update = (i: number, patch: Partial<EditorLine>) => setItems((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const pickProduct = (i: number, value: string) => {
    const p = products.find((x) => x.title === value);
    update(i, { description: value, product: p?.slug });
  };
  const pickItem = (i: number, itemId: string) => {
    const it = inventory.find((x) => x.id === itemId);
    if (!it) return update(i, { item: undefined });
    update(i, { item: it.id, description: it.name, unitPrice: it.unitPrice, vat: it.vat, product: undefined });
  };
  // Archived or deleted items still on an older document stay selectable for that document.
  const itemOptions = (current?: string) => (current && !inventory.some((x) => x.id === current) ? [{ id: current, name: "(item no longer in inventory)", unitPrice: 0, trackStock: false, inStock: 0, unit: "" }] : []);

  return (
    <form onSubmit={onSubmit} className="admin-form">
      {invoice?.id && <input type="hidden" name="id" value={invoice.id} />}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="items" value={JSON.stringify(items.map(({ source, ...line }) => (source === "custom" ? { ...line, item: undefined } : line)))} />
      <datalist id="product-list">
        {products.map((p) => (
          <option key={p.slug} value={p.title} />
        ))}
      </datalist>

      {credit && creditFor && <input type="hidden" name="credit_for" value={creditFor.id} />}
      {credit && creditFor && (
        <div className="panel credit-banner">
          <strong>
            Credit note against {creditFor.number} · {creditFor.customerName}
          </strong>
          <span>
            Invoice total {formatKes(creditFor.total)} · up to {formatKes(creditFor.left)} can still be credited. Keep only the lines (and quantities) being cancelled or returned.
          </span>
        </div>
      )}
      <div className="panel">
        <div className="form-grid">
          {credit ? (
            <div className="field">
              <label htmlFor="credit_reason">Reason *</label>
              <select id="credit_reason" name="credit_reason" defaultValue={invoice?.credit_reason ?? ""} required>
                <option value="" disabled>
                  Choose a reason…
                </option>
                {creditReasons.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <small>KRA eTIMS asks for the reason when the credit note is sent.</small>
            </div>
          ) : (
          <div className="field">
            <label htmlFor="customer_id">Customer *</label>
            <select id="customer_id" name="customer_id" value={customer} onChange={(e) => setCustomer(e.target.value)} required>
              <option value="" disabled>
                Choose a customer…
              </option>
              <option value="new">+ New customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          )}
          <div className="field">
            <label htmlFor="lpo_number">Customer LPO / reference</label>
            <input id="lpo_number" name="lpo_number" defaultValue={invoice?.lpo_number} placeholder="Optional" />
          </div>
          {customer === "new" && (
            <fieldset className="new-customer full">
              <legend>New customer</legend>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="new_name">Name (hospital / company) *</label>
                  <input id="new_name" name="new_name" required />
                </div>
                <div className="field">
                  <label htmlFor="new_contact_person">Contact person</label>
                  <input id="new_contact_person" name="new_contact_person" />
                </div>
                <div className="field">
                  <label htmlFor="new_phone">Phone</label>
                  <input id="new_phone" name="new_phone" />
                </div>
                <div className="field">
                  <label htmlFor="new_email">Email</label>
                  <input id="new_email" name="new_email" type="email" />
                </div>
                <div className="field">
                  <label htmlFor="new_kra_pin">KRA PIN</label>
                  <input id="new_kra_pin" name="new_kra_pin" />
                </div>
                <div className="field">
                  <label htmlFor="new_address">Address</label>
                  <input id="new_address" name="new_address" />
                </div>
              </div>
            </fieldset>
          )}
          <div className="field">
            <label htmlFor="issue_date">{label} date</label>
            <input id="issue_date" name="issue_date" type="date" defaultValue={invoice?.issue_date ?? today} />
          </div>
          {!credit && (
            <div className="field">
              <label htmlFor="due_date">{kind === "quote" ? "Valid until" : "Due date"}</label>
              <input id="due_date" name="due_date" type="date" defaultValue={invoice?.due_date ?? ""} />
              <small>Leave empty to use the default from Finance → Settings.</small>
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <h2>Items</h2>
        <div className="table-wrap line-table-wrap">
          <table className="line-table">
            <thead>
              <tr>
                <th style={{ width: "44%" }}>Description</th>
                <th>Qty</th>
                <th>Unit price (excl. VAT)</th>
                {vatRegistered && <th>VAT</th>}
                <th className="num">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => (
                <tr key={i}>
                  <td>
                    {item.source === "inventory" ? (
                      <div className="line-pick">
                        <select value={item.item ?? ""} onChange={(e) => pickItem(i, e.target.value)} aria-label={`Line ${i + 1} inventory item`}>
                          <option value="">Choose an inventory item…</option>
                          {[...itemOptions(item.item), ...inventory].map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.name}
                              {it.unitPrice ? ` · ${formatKes(it.unitPrice)}` : ""}
                              {it.trackStock ? ` · ${qtyText(it.inStock)} in stock` : ""}
                            </option>
                          ))}
                        </select>
                        {item.item && (
                          <input value={item.description} onChange={(e) => update(i, { description: e.target.value })} aria-label={`Line ${i + 1} description`} placeholder="Description shown on the document" />
                        )}
                        <LineNote line={item} inventory={inventory} />
                      </div>
                    ) : (
                      <div className="line-pick">
                        <input
                          list="product-list"
                          value={item.description}
                          onChange={(e) => pickProduct(i, e.target.value)}
                          placeholder="Custom item or service, e.g. Installation & user training"
                          aria-label={`Line ${i + 1} description`}
                        />
                        <span className="line-tag custom">Custom item · not in inventory</span>
                      </div>
                    )}
                  </td>
                  <td>
                    <input type="number" min="0" step="any" value={item.qty} onChange={(e) => update(i, { qty: num(e.target.value) })} aria-label={`Line ${i + 1} quantity`} className="qty-input" />
                  </td>
                  <td>
                    <input type="number" min="0" step="0.01" value={item.unitPrice || ""} onChange={(e) => update(i, { unitPrice: num(e.target.value) })} aria-label={`Line ${i + 1} unit price`} placeholder="0.00" />
                  </td>
                  {vatRegistered && (
                    <td>
                      <select value={item.vat} onChange={(e) => update(i, { vat: e.target.value as VatCode })} aria-label={`Line ${i + 1} VAT`}>
                        {Object.entries(VAT_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td className="num">{formatKes(totals.lineTotal(item), false)}</td>
                  <td>
                    {items.length > 1 && (
                      <button type="button" className="icon-x" aria-label={`Remove line ${i + 1}`} onClick={() => setItems((rows) => rows.filter((_, j) => j !== i))}>
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="line-buttons">
          {inventory.length > 0 && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setItems((rows) => [...rows, blankLine("inventory")])}>
              + Add from inventory
            </button>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setItems((rows) => [...rows, blankLine("custom")])}>
            + Add custom item
          </button>
          {inventory.length === 0 && <small className="muted">Items added in Admin → Inventory can be picked here with their price.</small>}
        </div>

        <div className="totals-box">
          <div>
            <span>Subtotal</span>
            <span>{formatKes(totals.subtotal)}</span>
          </div>
          <div>
            <label htmlFor="discount">Discount</label>
            <input id="discount" name="discount" type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0.00" />
          </div>
          {vatRegistered && (
            <div>
              <span>VAT</span>
              <span>{formatKes(totals.vat)}</span>
            </div>
          )}
          <div className="grand">
            <span>Total</span>
            <span>{formatKes(totals.total)}</span>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="notes">Notes (shown on the {label.toLowerCase()})</label>
            <textarea id="notes" name="notes" rows={3} defaultValue={invoice?.notes} placeholder="e.g. Delivery to Kisumu included" />
          </div>
          <div className="field">
            <label htmlFor="terms">Terms</label>
            <textarea id="terms" name="terms" rows={3} defaultValue={invoice?.terms ?? defaultTerms} />
          </div>
        </div>
      </div>

      <div className="sticky-save">
        <FormMessage state={state} />
        {!invoice?.id && (
          <button type="submit" name="intent" value="draft" className="btn btn-outline" disabled={pending}>
            Save as draft
          </button>
        )}
        <SubmitButton pending={pending} name={invoice?.id ? undefined : "intent"} value={invoice?.id ? undefined : "send"}>
          {invoice?.id ? "Save changes" : `Save & issue ${label.toLowerCase()}`}
        </SubmitButton>
      </div>
    </form>
  );
}

function LineNote({ line, inventory }: { line: EditorLine; inventory: PickerItem[] }) {
  const it = inventory.find((x) => x.id === line.item);
  if (!line.item) return <span className="line-tag">Pick an item to fill in its price</span>;
  if (!it) return <span className="line-tag">Inventory item</span>;
  if (!it.trackStock) return <span className="line-tag">Inventory · service</span>;
  const short = num(line.qty) > it.inStock;
  return (
    <span className={`line-tag${short ? " warn" : ""}`}>
      {short ? `Only ${qtyText(it.inStock)} ${it.unit} in stock` : `Inventory · ${qtyText(it.inStock)} ${it.unit} in stock`}
    </span>
  );
}

// --- payment ----------------------------------------------------------------------------------

export function PaymentForm({ invoiceId, balance, accounts, today }: { invoiceId: string; balance: number; accounts: Option[]; today: string }) {
  const { state, pending, onSubmit } = useAdminForm(addPaymentAction);
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="invoice_id" value={invoiceId} />
      <div className="field">
        <label htmlFor="p-amount">Amount received (KES) *</label>
        <input id="p-amount" name="amount" type="number" min="0.01" step="0.01" max={balance} defaultValue={balance.toFixed(2)} required />
      </div>
      <div className="field">
        <label htmlFor="p-date">Date</label>
        <input id="p-date" name="date" type="date" defaultValue={today} />
      </div>
      <div className="field">
        <label htmlFor="p-method">Method</label>
        <select id="p-method" name="method" defaultValue="mpesa">
          <option value="mpesa">M-Pesa</option>
          <option value="bank">Bank transfer</option>
          <option value="cheque">Cheque</option>
          <option value="cash">Cash</option>
          <option value="card">Card</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="p-ref">Reference (M-Pesa code, cheque no.)</label>
        <input id="p-ref" name="reference" maxLength={80} placeholder="e.g. QKX4ABC123" />
      </div>
      <div className="field">
        <label htmlFor="p-account">Received into</label>
        <select id="p-account" name="account_id" defaultValue={accounts[0]?.id ?? ""}>
          <option value="">— Not specified —</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <SubmitButton pending={pending} className="btn btn-primary btn-block">
        Record payment
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function EtimsForm({ invoiceId, number, code }: { invoiceId: string; number: string; code: string }) {
  const { state, pending, onSubmit } = useAdminForm(etimsAction);
  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="id" value={invoiceId} />
      <div className="field">
        <label htmlFor="e-num">eTIMS invoice number</label>
        <input id="e-num" name="etims_number" defaultValue={number} placeholder="From the eTIMS receipt" />
      </div>
      <div className="field">
        <label htmlFor="e-code">CU serial / control code</label>
        <input id="e-code" name="etims_control_code" defaultValue={code} placeholder="Optional" />
      </div>
      <SubmitButton pending={pending} className="btn btn-outline btn-sm">
        Save eTIMS details
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

// --- contacts -----------------------------------------------------------------------------------

type ContactInput = { id: string; name: string; contact_person: string; email: string; phone: string; kra_pin: string; address: string; notes: string };

export function ContactForm({ type, contact }: { type: "customer" | "supplier"; contact?: ContactInput }) {
  const { state, pending, onSubmit } = useAdminForm(saveContactAction);
  return (
    <form onSubmit={onSubmit}>
      {contact && <input type="hidden" name="id" value={contact.id} />}
      <input type="hidden" name="type" value={type} />
      <div className="field">
        <label htmlFor="c-name">{type === "customer" ? "Hospital / company name" : "Supplier name"} *</label>
        <input id="c-name" name="name" required defaultValue={contact?.name} />
      </div>
      <div className="field">
        <label htmlFor="c-person">Contact person</label>
        <input id="c-person" name="contact_person" defaultValue={contact?.contact_person} />
      </div>
      <div className="field">
        <label htmlFor="c-phone">Phone</label>
        <input id="c-phone" name="phone" defaultValue={contact?.phone} />
      </div>
      <div className="field">
        <label htmlFor="c-email">Email</label>
        <input id="c-email" name="email" type="email" defaultValue={contact?.email} />
      </div>
      <div className="field">
        <label htmlFor="c-pin">KRA PIN</label>
        <input id="c-pin" name="kra_pin" defaultValue={contact?.kra_pin} placeholder="e.g. P051234567X" />
      </div>
      <div className="field">
        <label htmlFor="c-address">Address</label>
        <textarea id="c-address" name="address" rows={2} defaultValue={contact?.address} />
      </div>
      <div className="field">
        <label htmlFor="c-notes">Notes</label>
        <textarea id="c-notes" name="notes" rows={2} defaultValue={contact?.notes} />
      </div>
      <SubmitButton pending={pending}>{contact ? "Save changes" : `Add ${type}`}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

// --- expenses ---------------------------------------------------------------------------------------

type ExpenseInput = {
  id: string;
  date: string;
  supplier_id: string | null;
  category: string;
  description: string;
  amount: number;
  vat_amount: number;
  status: "paid" | "unpaid";
  due_date: string | null;
  account_id: string | null;
  reference: string;
  attachment?: string;
};

export function ExpenseForm({
  expense,
  suppliers,
  accounts,
  categories,
  today,
  vatRegistered,
}: {
  expense?: ExpenseInput;
  suppliers: Option[];
  accounts: Option[];
  categories: string[];
  today: string;
  vatRegistered: boolean;
}) {
  const { state, pending, onSubmit } = useAdminForm(saveExpenseAction);
  const [status, setStatus] = useState(expense?.status ?? "paid");
  const [hasVat, setHasVat] = useState(Boolean(expense?.vat_amount));
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const vat = hasVat ? Math.round(((num(amount) * 16) / 116) * 100) / 100 : 0;
  return (
    <form onSubmit={onSubmit}>
      {expense && <input type="hidden" name="id" value={expense.id} />}
      <div className="field">
        <label htmlFor="x-cat">Category *</label>
        <select id="x-cat" name="category" defaultValue={expense?.category ?? ""} required>
          <option value="" disabled>
            Choose…
          </option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="x-desc">Description</label>
        <input id="x-desc" name="description" defaultValue={expense?.description} placeholder="e.g. Delivery of 10 beds to Kisumu" />
      </div>
      <div className="field">
        <label htmlFor="x-amount">Amount paid, including VAT (KES) *</label>
        <input id="x-amount" name="amount" type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      {vatRegistered && (
        <label className="check">
          <input type="checkbox" name="has_vat" checked={hasVat} onChange={(e) => setHasVat(e.target.checked)} /> Includes 16% VAT (claimable)
          {hasVat && <span className="muted small"> · VAT {formatKes(vat)}</span>}
        </label>
      )}
      {hasVat && <input type="hidden" name="vat_amount" value={vat} />}
      <div className="field">
        <label htmlFor="x-supplier">Supplier</label>
        <select id="x-supplier" name="supplier_id" defaultValue={expense?.supplier_id ?? ""}>
          <option value="">— None —</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="x-date">Date</label>
        <input id="x-date" name="date" type="date" defaultValue={expense?.date ?? today} />
      </div>
      <div className="field">
        <span className="label">Status</span>
        <label className="check">
          <input type="radio" name="status" value="paid" checked={status === "paid"} onChange={() => setStatus("paid")} /> Paid
        </label>
        <label className="check">
          <input type="radio" name="status" value="unpaid" checked={status === "unpaid"} onChange={() => setStatus("unpaid")} /> Not yet paid (supplier bill)
        </label>
      </div>
      {status === "paid" ? (
        <div className="field">
          <label htmlFor="x-account">Paid from</label>
          <select id="x-account" name="account_id" defaultValue={expense?.account_id ?? accounts[0]?.id ?? ""}>
            <option value="">— Not specified —</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="field">
          <label htmlFor="x-due">Due date</label>
          <input id="x-due" name="due_date" type="date" defaultValue={expense?.due_date ?? ""} />
        </div>
      )}
      <div className="field">
        <label htmlFor="x-ref">Reference / receipt no.</label>
        <input id="x-ref" name="reference" defaultValue={expense?.reference} />
      </div>
      <div className="field">
        <label htmlFor="x-file">Receipt or supplier invoice</label>
        <input id="x-file" name="attachment" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
        <small>Photo or PDF, up to 5 MB. Kept privately; only finance users can open it.</small>
        {expense?.attachment && (
          <>
            <a href={`/admin/finance-file/${expense.attachment}`} target="_blank" className="attach-link">
              📎 Current receipt
            </a>
            <label className="check small">
              <input type="checkbox" name="remove_attachment" /> Remove it
            </label>
          </>
        )}
      </div>
      <SubmitButton pending={pending}>{expense ? "Save changes" : "Add expense"}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

// --- accounts ------------------------------------------------------------------------------------------

type AccountInput = { id: string; name: string; type: string; details: string; opening_balance: number; opening_date: string };

export function AccountForm({ account, today }: { account?: AccountInput; today: string }) {
  const { state, pending, onSubmit } = useAdminForm(saveAccountAction);
  return (
    <form onSubmit={onSubmit}>
      {account && <input type="hidden" name="id" value={account.id} />}
      <div className="field">
        <label htmlFor="a-name">Account name *</label>
        <input id="a-name" name="name" required defaultValue={account?.name} placeholder="e.g. Equity Bank – Current" />
      </div>
      <div className="field">
        <label htmlFor="a-type">Type</label>
        <select id="a-type" name="type" defaultValue={account?.type ?? "bank"}>
          <option value="bank">Bank</option>
          <option value="mpesa">M-Pesa (Paybill / Till)</option>
          <option value="cash">Cash / petty cash</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="a-details">Details</label>
        <input id="a-details" name="details" defaultValue={account?.details} placeholder="Account or Paybill number" />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="a-open">Opening balance (KES)</label>
          <input id="a-open" name="opening_balance" type="number" step="0.01" defaultValue={account?.opening_balance ?? 0} />
        </div>
        <div className="field">
          <label htmlFor="a-date">As at</label>
          <input id="a-date" name="opening_date" type="date" defaultValue={account?.opening_date ?? today} />
        </div>
      </div>
      <SubmitButton pending={pending}>{account ? "Save changes" : "Add account"}</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function TransferForm({ accounts, today }: { accounts: Option[]; today: string }) {
  const { state, pending, onSubmit } = useAdminForm(addTransferAction);
  return (
    <form onSubmit={onSubmit}>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="t-from">From</label>
          <select id="t-from" name="from_account" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="t-to">To</label>
          <select id="t-to" name="to_account" required defaultValue="">
            <option value="" disabled>
              Choose…
            </option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="t-amount">Amount (KES)</label>
          <input id="t-amount" name="amount" type="number" min="0.01" step="0.01" required />
        </div>
        <div className="field">
          <label htmlFor="t-date">Date</label>
          <input id="t-date" name="date" type="date" defaultValue={today} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="t-ref">Reference</label>
        <input id="t-ref" name="reference" placeholder="e.g. M-Pesa withdrawal to bank" />
      </div>
      <SubmitButton pending={pending}>Record transfer</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

// --- settings --------------------------------------------------------------------------------------------

type BillingInput = {
  vatRegistered: boolean;
  kraPin: string;
  bankName: string;
  bankBranch: string;
  bankAccountName: string;
  bankAccountNumber: string;
  mpesaPaybill: string;
  mpesaTill: string;
  paymentDays: number;
  quoteValidityDays: number;
  invoiceTerms: string;
  quoteTerms: string;
  footer: string;
  lockDate: string;
  remindersOn: boolean;
  reminderFirstDays: number;
  reminderEveryDays: number;
  reminderMax: number;
};

export function BillingForm({ billing, isOwner }: { billing: BillingInput; isOwner: boolean }) {
  const { state, pending, onSubmit } = useAdminForm(saveBillingAction);
  const field = (name: keyof BillingInput, label: string, placeholder = "") => (
    <div className="field">
      <label htmlFor={`b-${name}`}>{label}</label>
      <input id={`b-${name}`} name={name} defaultValue={String(billing[name] ?? "")} placeholder={placeholder} />
    </div>
  );
  return (
    <form onSubmit={onSubmit} className="admin-form">
      <div className="panel">
        <h2>Tax</h2>
        <label className="toggle">
          <input type="checkbox" name="vatRegistered" defaultChecked={billing.vatRegistered} />
          <span>Registered for VAT (adds 16% VAT to quotes and invoices)</span>
        </label>
        <div className="form-grid">{field("kraPin", "Company KRA PIN", "e.g. P051234567X")}</div>
      </div>
      <div className="panel">
        <h2>How customers pay (printed on invoices)</h2>
        <div className="form-grid">
          {field("bankName", "Bank", "e.g. Equity Bank")}
          {field("bankBranch", "Branch")}
          {field("bankAccountName", "Account name")}
          {field("bankAccountNumber", "Account number")}
          {field("mpesaPaybill", "M-Pesa Paybill number", "Account no. = invoice number")}
          {field("mpesaTill", "M-Pesa Till number (Buy Goods)")}
        </div>
      </div>
      <div className="panel">
        <h2>Defaults</h2>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="b-paymentDays">Invoices due after (days)</label>
            <input id="b-paymentDays" name="paymentDays" type="number" min="0" max="365" defaultValue={billing.paymentDays} />
          </div>
          <div className="field">
            <label htmlFor="b-quoteValidityDays">Quotes valid for (days)</label>
            <input id="b-quoteValidityDays" name="quoteValidityDays" type="number" min="1" max="365" defaultValue={billing.quoteValidityDays} />
          </div>
          <div className="field">
            <label htmlFor="b-invoiceTerms">Invoice terms</label>
            <textarea id="b-invoiceTerms" name="invoiceTerms" rows={4} defaultValue={billing.invoiceTerms} />
          </div>
          <div className="field">
            <label htmlFor="b-quoteTerms">Quotation terms</label>
            <textarea id="b-quoteTerms" name="quoteTerms" rows={4} defaultValue={billing.quoteTerms} />
          </div>
        </div>
        {field("footer", "Footer message", "e.g. Thank you for your business.")}
      </div>
      <div className="panel" id="reminders">
        <h2>Automatic payment reminders</h2>
        <label className="toggle">
          <input type="checkbox" name="remindersOn" defaultChecked={billing.remindersOn} />
          <span>Email customers a reminder when an invoice is overdue</span>
        </label>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="b-rem1">First reminder (days after the due date)</label>
            <input id="b-rem1" name="reminderFirstDays" type="number" min="0" max="90" defaultValue={billing.reminderFirstDays} />
          </div>
          <div className="field">
            <label htmlFor="b-rem2">Then every (days)</label>
            <input id="b-rem2" name="reminderEveryDays" type="number" min="1" max="90" defaultValue={billing.reminderEveryDays} />
          </div>
          <div className="field">
            <label htmlFor="b-rem3">At most (reminders per invoice)</label>
            <input id="b-rem3" name="reminderMax" type="number" min="1" max="10" defaultValue={billing.reminderMax} />
          </div>
        </div>
        <p className="muted small">Sent each morning to the customer&apos;s email in Customers &amp; Suppliers, with the balance, a link to the invoice and how to pay.</p>
      </div>
      <div className="panel" id="lock">
        <h2>Close the books</h2>
        <p className="muted small">
          Invoices, credit notes, payments, expenses and transfers dated on or before this date can&apos;t be added, changed or deleted. Set it after filing a VAT return, so
          filed figures stay the same. {isOwner ? "Only owners can move it back to reopen a period." : "Only an owner can move it back to reopen a period."}
        </p>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="b-lockDate">Books closed up to</label>
            <input id="b-lockDate" name="lockDate" type="date" defaultValue={billing.lockDate} />
            <small>{billing.lockDate ? `Currently closed up to ${billing.lockDate}.` : "Currently open: nothing is locked."}</small>
          </div>
        </div>
      </div>
      <div className="sticky-save">
        <FormMessage state={state} />
        <SubmitButton pending={pending}>Save settings</SubmitButton>
      </div>
    </form>
  );
}
