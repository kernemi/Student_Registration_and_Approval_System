import type { AppConfig } from '../config.js';
import { ChapaProvider } from './chapaProvider.js';
import { MockProvider } from './mockProvider.js';
import type { PaymentProvider } from './types.js';

/** Select the configured adapter without changing any service code. */
export function createPaymentProvider(
  config: Pick<AppConfig, 'provider' | 'signingSecret' | 'chapaSecret' | 'portalBaseUrl'>,
): PaymentProvider {
  if (config.provider === 'chapa') {
    return new ChapaProvider(config.chapaSecret, config.portalBaseUrl);
  }
  return new MockProvider(config.signingSecret, config.portalBaseUrl);
}
