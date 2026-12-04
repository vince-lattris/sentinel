import type { ErrorDefinition } from '../platform/app-error.js';

export const portfolioErrors = {
  holdingNotFound: {
    code: 'holding:not-found',
    statusCode: 404,
    message: 'No holding has that id.',
  },
  holdingHasTrades: {
    code: 'holding:has-trades',
    statusCode: 409,
    message: 'Delete the holding’s trades before deleting the holding.',
  },
  holdingCurrencyLocked: {
    code: 'holding:currency-locked',
    statusCode: 409,
    message: 'Delete the holding’s trades before changing its currency.',
  },
  holdingSynced: {
    code: 'holding:synced',
    statusCode: 409,
    message:
      'This holding comes from a Redbark brokerage account. It takes no trades, and its ticker, currency and portfolio come from Redbark.',
  },
  brokerageAccountNotFound: {
    code: 'brokerage-account:not-found',
    statusCode: 404,
    message: 'No brokerage account has that id.',
  },
  holdingCurrencyMissing: {
    code: 'holding:currency-missing',
    statusCode: 409,
    message: 'Set the holding’s currency before recording or editing a trade.',
  },
  tradeNotFound: {
    code: 'trade:not-found',
    statusCode: 404,
    message: 'No trade has that id in this holding.',
  },
  invalidTrade: {
    code: 'trade:invalid',
    statusCode: 400,
    message: 'The fields do not match the trade kind.',
  },
  negativeQuantity: {
    code: 'trade:negative-quantity',
    statusCode: 422,
    message: 'The change would make the holding quantity negative.',
  },
  priceMissing: {
    code: 'price:missing',
    statusCode: 422,
    message: 'No current price is available for this holding.',
  },
  forexMissing: {
    code: 'forex:missing',
    statusCode: 422,
    message: 'No exchange rate is available for this currency conversion.',
  },
} as const satisfies Record<string, ErrorDefinition>;
