import { Platform } from 'react-native';

/**
 * Hermes does not include WebCrypto. On native, RN Quick Crypto's install()
 * publishes its native implementation (including crypto.subtle) globally.
 * require() is intentionally lazy so web builds do not load the native module.
 */
export const installCryptoSubtle = (): SubtleCrypto | undefined => {
  if (Platform.OS === 'web') return globalThis.crypto?.subtle;
  const quickCrypto = require('react-native-quick-crypto') as {
    install: () => void;
  };
  quickCrypto.install();
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      '[ProviderRuntime] react-native-quick-crypto installed without crypto.subtle. ' +
        'Check the Expo config plugin and rebuild the native app.',
    );
  }
  return subtle;
};

// Importing this module installs WebCrypto before App.tsx and provider modules
// are evaluated by the app entry point.
installCryptoSubtle();
