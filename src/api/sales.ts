import { ApiClient } from './api-client';
import { faker, uid } from '../data/unique';
import { testEmail } from '../data/email';

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  emails: { email: string }[];
}

export interface Product {
  id: string;
  name: string;
  unitPrice: number;
}

export interface LineItem {
  product: Product;
  quantity?: number;
  unitPrice?: number;
}

export interface Quote {
  id: string;
  quoteNumber: string;
  status: string;
  totalAmount: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  status: string;
  totalAmount: number;
  remainingBalance: number;
  amountPaid: number;
}

export interface Expense {
  id: string;
  expenseNumber: string;
  totalAmount: number;
  description: string;
}

export interface Tva {
  id: string;
  title: string;
  amount: number;
}

export const displayName = (c: Pick<Contact, 'firstName' | 'lastName'>) => `${c.firstName} ${c.lastName}`;

const isoDate = (offsetDays = 0) => new Date(Date.now() + offsetDays * 86_400_000).toISOString();

export function contactData(overrides: Partial<{ firstName: string; lastName: string; email: string }> = {}) {
  const firstName = overrides.firstName ?? faker.person.firstName();
  const lastName = overrides.lastName ?? `${faker.person.lastName()}-${uid(4)}`;
  return {
    firstName,
    lastName,
    email: overrides.email ?? testEmail(`${firstName}.${lastName}`),
  };
}

export async function createContact(api: ApiClient, overrides: Parameters<typeof contactData>[0] = {}): Promise<Contact> {
  const c = contactData(overrides);
  return api.put<Contact>('Contact/CreateContact', {
    firstName: c.firstName,
    lastName: c.lastName,
    emails: [{ email: c.email, label: '' }],
    phoneNumbers: [],
    title: '',
    company: '',
    tags: [],
    linkedToIds: [],
    ownerType: 0,
    clientCategory: 'B2C',
  });
}

export async function createProduct(
  api: ApiClient,
  overrides: Partial<{ name: string; unitPrice: number; unitPriceTvaId: string | null }> = {},
): Promise<Product> {
  return api.put<Product>('Product/CreateProduct', {
    name: overrides.name ?? `Prestation ${uid(6)}`,
    sku: '',
    categoryId: null,
    productType: 0,
    descriptionForUnit: '',
    descriptionForCost: '',
    unitPrice: overrides.unitPrice ?? 50_000,
    isTaxIncludedInUnitPrice: false,
    costPrice: 0,
    isTaxIncludedInCostPrice: false,
    count: 0,
    image: '',
    isActive: true,
    unitPriceTvaId: overrides.unitPriceTvaId ?? null,
    costPriceTvaId: null,
  });
}

function items(lines: LineItem[]) {
  return lines.map((l, index) => ({
    productId: l.product.id,
    productName: l.product.name,
    description: l.product.name,
    quantity: l.quantity ?? 1,
    unitPrice: l.unitPrice ?? l.product.unitPrice,
    index,
    tax: null,
  }));
}

const total = (lines: LineItem[]) => lines.reduce((sum, l) => sum + (l.quantity ?? 1) * (l.unitPrice ?? l.product.unitPrice), 0);

export async function createQuote(api: ApiClient, customer: Contact, lines: LineItem[]): Promise<Quote> {
  return api.put<Quote>('Quote/CreateQuote', {
    customerId: customer.id,
    quoteForCustomerId: customer.id,
    quoteNumber: `D-${uid(8).toUpperCase()}`,
    quoteDate: isoDate(),
    expiryDate: isoDate(30),
    status: 0,
    totalAmount: total(lines),
    description: '',
    notes: '',
    customerEmail: customer.emails[0]?.email ?? '',
    discount: { discountType: 0, value: 0 },
    items: items(lines),
  });
}

export async function createInvoice(
  api: ApiClient,
  customer: Contact,
  lines: LineItem[],
  overrides: Partial<{ dueInDays: number; quoteId: string }> = {},
): Promise<Invoice> {
  return api.put<Invoice>('Invoice/CreateInvoice', {
    documentType: 0,
    customerId: customer.id,
    invoiceForCustomerId: customer.id,
    customerEmail: customer.emails[0]?.email ?? '',
    invoiceNumber: `INV-${uid(8).toUpperCase()}`,
    invoiceDate: isoDate(),
    dueDate: isoDate(overrides.dueInDays ?? 0),
    status: 0,
    totalAmount: total(lines),
    description: '',
    notes: '',
    items: items(lines),
    discount: { discountType: 0, value: 0 },
    deposit: 0,
    depositPaymentMethod: 0,
    fneEnabled: false,
    fnePreCertify: false,
    ...(overrides.quoteId ? { quoteId: overrides.quoteId } : {}),
  });
}

export async function getInvoice(api: ApiClient, id: string): Promise<Invoice> {
  return api.get<Invoice>('Invoice/GetInvoiceById', { invoiceId: id });
}

export async function payInvoice(api: ApiClient, invoice: Invoice, customer: Contact, amount = invoice.remainingBalance) {
  return api.post('InvoiceCustomerPayment/AllocatePaymentToInvoices', {
    invoiceCustomerPaymentId: null,
    allocations: [{ invoiceId: invoice.id, amountToApply: amount, status: 0 }],
    customerId: customer.id,
    totalAmount: amount,
    paymentDate: isoDate(),
    paymentReference: null,
    paymentExtReference: null,
    paymentMethod: 0,
    // Cash receipts are paid into the tenant's default cash account ("Caisse par défaut").
    paymentSourceCode: '57111',
    status: 0,
    notes: null,
  });
}

export async function createExpense(
  api: ApiClient,
  overrides: Partial<{ amount: number; description: string; expenseTypeCode: string; syscohadaCode: string }> = {},
): Promise<Expense> {
  const amount = overrides.amount ?? 25_000;
  const description = overrides.description ?? `Dépense ${uid(6)}`;
  const { status, body } = await api.rawMultipart('Expense/CreateExpense', {
    operationDate: new Date().toISOString().slice(0, 10),
    totalAmount: String(amount),
    description,
    entryMethod: 'Manual',
    recordPayment: 'true',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentAmount: String(amount),
    paymentMethod: 'cash',
    paymentSourceCode: '57111',
    duplicateConfirmed: 'true',
    'lines[0].expenseTypeCode': overrides.expenseTypeCode ?? 'fournitures_de_bureau',
    'lines[0].description': description,
    'lines[0].amount': String(amount),
    // A SYSCOHADA account lets validation propose a complete entry without the accountant picking one.
    ...(overrides.syscohadaCode ? { 'lines[0].syscohadaCode': overrides.syscohadaCode } : {}),
  });
  const result = body as { success?: boolean; data: Expense; errors?: unknown };
  if (status >= 400 || !result?.success) throw new Error(`CreateExpense failed (${status}): ${JSON.stringify(body)}`);
  return result.data;
}

export async function createTva(api: ApiClient, overrides: Partial<{ title: string; amount: number }> = {}): Promise<string> {
  return api.post<string>('Tva/CreateTva', {
    title: overrides.title ?? `TVA${uid(3).toUpperCase()}`,
    amount: overrides.amount ?? 5,
  });
}
