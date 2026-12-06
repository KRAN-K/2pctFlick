import { Platform } from 'react-native';
import { install } from 'react-native-quick-crypto';

/**
 * Hermes does not include WebCrypto. RN Quick Crypto's install() publishes
 * its native crypto implementation, including crypto.subtle, globally.
 */
export const installCryptoSubtle = (): SubtleCrypto | undefined => {
  if (Platform.OS === 'web') {
    return globalThis.crypto?.subtle;
  }
  install();
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      '[ProviderRuntime] react-native-quick-crypto installed without crypto.subtle. ' +
        'Check the Expo config plugin and rebuild the native app.',
    );
  }
  return subtle;
};
