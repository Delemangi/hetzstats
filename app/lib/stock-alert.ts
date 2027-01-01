import { cityOf, LOCATIONS } from '../data/locations.ts';

// An alert for a cloud server type coming back in stock in one place. It is
// kept as a query string, like an auction search, so both share one table.
export type StockAlert = { location: string; productId: string };

// Every stock alert holds this, wherever in the text. The sender looks for it.
export const STOCK_MARK = 'stock=cloud';

const PRODUCT = /^cloud:[a-z0-9-]{1,40}$/u;

export const readStockAlert = (query: string): null | StockAlert => {
  const params = new URLSearchParams(query);
  const productId = params.get('stock') ?? '';
  const location = params.get('location') ?? '';

  return location !== 'all' &&
    Object.hasOwn(LOCATIONS, location) &&
    PRODUCT.test(productId)
    ? { location, productId }
    : null;
};

// The same alert always gives the same text.
export const stockQuery = ({ location, productId }: StockAlert) =>
  new URLSearchParams({ location, stock: productId }).toString();

export const stockName = ({ productId }: StockAlert) =>
  productId.replace('cloud:', '').toUpperCase();

export const stockHref = ({ productId }: StockAlert) =>
  `/cloud/${productId.replace('cloud:', '')}`;

export const describeStockAlert = (alert: StockAlert) =>
  `${stockName(alert)} back in stock in ${cityOf(alert.location)}`;
