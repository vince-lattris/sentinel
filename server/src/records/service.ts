import type { OnModuleInit } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { Category } from '../categories/index.js';
import { CategoriesService } from '../categories/index.js';
import { AppError } from '../platform/app-error.js';
import type { Page, PageRequest } from '../platform/page.js';
import { resolvePage } from '../platform/page.js';
import { PreferencesService } from '../preferences/index.js';
import {
  accountDefinition,
  recordDefinitions,
  transactionDefinition,
} from './definitions/index.js';
import { checkDefinitions } from './engine/check.js';
import type { ListQuery, RecordDefinition, Values } from './engine/definition.js';
import { recordErrors } from './errors.js';
import { RecordsRepository } from './repository.js';
import { mergeAccount } from './rules.js';
import type {
  Account,
  Categorisation,
  Classifier,
  IngestInput,
  IngestOutcome,
  IngestTransaction,
  IngestTransactionCounts,
  MatchCandidate,
  MerchantGroup,
  MerchantSort,
  RecurringFrequency,
  Transaction,
  TransactionFilter,
  TransactionOrder,
  TransactionView,
} from './types.js';

function listQuery({
  filters,
  order,
  definition,
}: {
  filters: ListQuery['filters'];
  order: TransactionOrder | null;
  definition: RecordDefinition;
}): ListQuery {
  return {
    filters,
    sort: order?.sort ?? definition.order.default.sort,
    direction: order?.direction ?? definition.order.default.direction,
  };
}

function categoryOf(categories: ReadonlyMap<number, Category>, id: number | null): Category | null {
  if (id === null) {
    return null;
  }
  const category = categories.get(id);
  if (category === undefined) {
    throw new Error(`Transaction points at category ${id}, which does not exist`);
  }
  return category;
}

function toView({
  transaction,
  categories,
  redbarkCategories,
}: {
  transaction: Transaction;
  categories: ReadonlyMap<number, Category>;
  redbarkCategories: boolean;
}): TransactionView {
  return {
    id: transaction.id,
    accountId: transaction.accountId,
    date: transaction.date,
    description: transaction.description,
    merchantName: transaction.merchantName,
    amountCents: transaction.amountCents,
    currency: transaction.currency,
    category: categoryOf(categories, transaction.categoryId),
    redbarkCategory:
      redbarkCategories && transaction.categoryId === null ? transaction.redbarkCategory : null,
    impactTag: transaction.impactTag,
    taxRelated: transaction.taxRelated,
    note: transaction.note,
    recurringFrequency: transaction.recurringFrequency,
  };
}

function notFound(id: number): AppError {
  return new AppError(recordErrors.notFound, { record: 'transaction', id });
}

@Injectable()
export class RecordsService implements OnModuleInit {
  readonly #repository: RecordsRepository;
  readonly #categories: CategoriesService;
  readonly #preferences: PreferencesService;

  constructor(
    repository: RecordsRepository,
    categories: CategoriesService,
    preferences: PreferencesService,
  ) {
    this.#repository = repository;
    this.#categories = categories;
    this.#preferences = preferences;
  }

  onModuleInit(): void {
    checkDefinitions(recordDefinitions);
  }

  async listAccounts(request: PageRequest): Promise<Page<Account>> {
    const { page, pageSize } = resolvePage({ request, limits: accountDefinition.limits });
    const query = listQuery({ filters: {}, order: null, definition: accountDefinition });
    const { items, total } = await this.#repository.listAccounts({ query, page, pageSize });
    return { items, total, page, pageSize };
  }

  allAccounts(): Promise<Account[]> {
    return this.#repository.allAccounts(
      listQuery({ filters: {}, order: null, definition: accountDefinition }),
    );
  }

  async getAccount(id: number): Promise<Account> {
    const [account] = await this.#repository.accountsByIds([id]);
    if (account === undefined) {
      throw new AppError(recordErrors.notFound, { record: 'account', id });
    }
    return account;
  }

  async listTransactions({
    filter,
    order,
    request,
  }: {
    filter: TransactionFilter;
    order: TransactionOrder;
    request: PageRequest;
  }): Promise<Page<TransactionView>> {
    const { page, pageSize } = resolvePage({ request, limits: transactionDefinition.limits });
    const query = listQuery({ filters: filter, order, definition: transactionDefinition });
    const { items, total } = await this.#repository.listTransactions({ query, page, pageSize });
    return { items: await this.#views(items), total, page, pageSize };
  }

  async listAllTransactions({
    filter,
    order,
  }: {
    filter: TransactionFilter;
    order: TransactionOrder;
  }): Promise<TransactionView[]> {
    const query = listQuery({ filters: filter, order, definition: transactionDefinition });
    return this.#views(await this.#repository.allTransactions(query));
  }

  async getTransaction(id: number): Promise<TransactionView> {
    const [transaction] = await this.#repository.transactionsByIds([id]);
    if (transaction === undefined) {
      throw notFound(id);
    }
    const [view] = await this.#views([transaction]);
    if (view === undefined) {
      throw new Error('A transaction view went missing');
    }
    return view;
  }

  async getTransactions(ids: readonly number[]): Promise<TransactionView[]> {
    const found = await this.#repository.transactionsByIds(ids);
    const byId = new Map(found.map((transaction) => [transaction.id, transaction]));
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length > 0) {
      throw new AppError(recordErrors.idsUnknown, { record: 'transaction', ids: missing });
    }
    const ordered = ids.flatMap((id) => {
      const transaction = byId.get(id);
      return transaction === undefined ? [] : [transaction];
    });
    return this.#views(ordered);
  }

  async categorise({
    ids,
    categorisation,
  }: {
    ids: readonly number[];
    categorisation: Omit<Categorisation, 'note'>;
  }): Promise<TransactionView[]> {
    const unique = [...new Set(ids)];
    await this.#repository.transaction(async (repository) => {
      const updated = await repository.patchTransactions({
        ids: unique,
        patch: {
          categoryId: categorisation.categoryId,
          impactTag: categorisation.impactTag,
          taxRelated: categorisation.taxRelated,
        },
      });
      const updatedIds = new Set(updated);
      const missing = unique.filter((id) => !updatedIds.has(id));
      if (missing.length > 0) {
        throw new AppError(recordErrors.idsUnknown, { record: 'transaction', ids: missing });
      }
    });
    return this.getTransactions(unique);
  }

  async setNote({ id, note }: { id: number; note: string }): Promise<TransactionView> {
    const trimmed = note.trim();
    return this.#editOne({ id, patch: { note: trimmed === '' ? null : trimmed } });
  }

  setRecurring({
    id,
    frequency,
  }: {
    id: number;
    frequency: RecurringFrequency | null;
  }): Promise<TransactionView> {
    return this.#editOne({ id, patch: { recurringFrequency: frequency } });
  }

  async uncategorisedMerchants({
    sort,
    request,
  }: {
    sort: MerchantSort | undefined;
    request: PageRequest;
  }): Promise<Page<MerchantGroup>> {
    const { page, pageSize } = resolvePage({ request, limits: transactionDefinition.limits });
    const { items, total } = await this.#repository.uncategorisedMerchants({
      sort: sort ?? 'count',
      page,
      pageSize,
    });
    return { items, total, page, pageSize };
  }

  matchCandidates(): Promise<MatchCandidate[]> {
    return this.#repository.matchCandidates();
  }

  applyCategorisation({
    ids,
    categorisation,
  }: {
    ids: readonly number[];
    categorisation: Categorisation;
  }): Promise<number> {
    return this.#repository.transaction((repository) =>
      repository.applyCategorisation({ ids: [...new Set(ids)], categorisation }),
    );
  }

  ingest(input: IngestInput): Promise<IngestOutcome> {
    return this.#repository.transaction(async (repository) => {
      const existing = new Map(
        (await repository.accountsBySourceKeys(input.accounts.map((a) => a.sourceId))).map(
          (account) => [account.sourceId, account],
        ),
      );
      const accountIds = new Map<string, number>();
      let accountsAdded = 0;
      for (const incoming of input.accounts) {
        const values = mergeAccount({
          existing: existing.get(incoming.sourceId),
          incoming,
          syncedAt: input.syncedAt,
        });
        const { id, created } = await repository.upsert({ definition: accountDefinition, values });
        accountIds.set(incoming.sourceId, id);
        accountsAdded += created ? 1 : 0;
      }
      const wanted = [...new Set(input.transactions.map((t) => t.accountSourceId))].filter(
        (sourceId) => !accountIds.has(sourceId),
      );
      for (const account of await repository.accountsBySourceKeys(wanted)) {
        accountIds.set(account.sourceId, account.id);
      }
      const unknown = wanted.filter((sourceId) => !accountIds.has(sourceId));
      if (unknown.length > 0) {
        throw new AppError(recordErrors.accountSourceUnknown, { accountSourceIds: unknown });
      }
      let transactionsAdded = 0;
      let transactionsCategorised = 0;
      for (const incoming of input.transactions) {
        const accountId = accountIds.get(incoming.accountSourceId);
        if (accountId === undefined) {
          throw new Error('An account id went missing during ingest');
        }
        const tags = input.classify(incoming);
        const values: Values = {
          sourceId: incoming.sourceId,
          accountId,
          date: incoming.date,
          description: incoming.description,
          merchantName: incoming.merchantName,
          amountCents: incoming.amountCents,
          currency: incoming.currency,
          redbarkCategory: incoming.redbarkCategory,
          categoryId: tags === null ? null : tags.categoryId,
          impactTag: tags === null ? null : tags.impactTag,
          taxRelated: tags === null ? false : tags.taxRelated,
          note: tags === null ? null : tags.note,
        };
        const { created } = await repository.upsert({ definition: transactionDefinition, values });
        transactionsAdded += created ? 1 : 0;
        transactionsCategorised += created && tags !== null ? 1 : 0;
      }
      return {
        accountsAdded,
        accountsUpdated: input.accounts.length - accountsAdded,
        transactionsAdded,
        transactionsUpdated: input.transactions.length - transactionsAdded,
        transactionsCategorised,
      };
    });
  }

  async previewIngest({
    transactions,
    classify,
  }: {
    transactions: readonly IngestTransaction[];
    classify: Classifier;
  }): Promise<IngestTransactionCounts> {
    const existing = await this.#repository.transactionSourceKeys(
      transactions.map((t) => t.sourceId),
    );
    const added = transactions.filter((transaction) => !existing.has(transaction.sourceId));
    return {
      transactionsAdded: added.length,
      transactionsUpdated: transactions.length - added.length,
      transactionsCategorised: added.filter((transaction) => classify(transaction) !== null).length,
    };
  }

  async #editOne({ id, patch }: { id: number; patch: Values }): Promise<TransactionView> {
    const updated = await this.#repository.patchTransactions({ ids: [id], patch });
    if (updated.length === 0) {
      throw notFound(id);
    }
    return this.getTransaction(id);
  }

  async #categoryIndex(): Promise<ReadonlyMap<number, Category>> {
    return new Map((await this.#categories.list()).map((category) => [category.id, category]));
  }

  async #views(transactions: readonly Transaction[]): Promise<TransactionView[]> {
    const categories = await this.#categoryIndex();
    const { redbarkCategories } = await this.#preferences.read();
    return transactions.map((transaction) =>
      toView({ transaction, categories, redbarkCategories }),
    );
  }
}
