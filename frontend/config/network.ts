export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
export const MAINNET_PASSPHRASE = "Public Global Stellar Network ; September 2015";
export const FUTURENET_PASSPHRASE = "Test SDF Future Network ; October 2022";

export type Network = "testnet" | "mainnet" | "futurenet";

export interface NetworkConfig {
  passphrase: string;
  rpcUrl: string;
}

export function getNetworkConfig(network: Network): NetworkConfig {
  switch (network) {
    case "mainnet":
      return {
        passphrase: MAINNET_PASSPHRASE,
        rpcUrl:
          process.env.NEXT_PUBLIC_MAINNET_RPC_URL ??
          "https://mainnet.stellar.validationcloud.io/v1/soroban/rpc",
      };
    case "futurenet":
      return {
        passphrase: FUTURENET_PASSPHRASE,
        rpcUrl: process.env.NEXT_PUBLIC_FUTURENET_RPC_URL ?? "https://rpc-futurenet.stellar.org",
      };
    case "testnet":
    default:
      return {
        passphrase: TESTNET_PASSPHRASE,
        rpcUrl: process.env.NEXT_PUBLIC_TESTNET_RPC_URL ?? "https://soroban-testnet.stellar.org",
      };
  }
}

// Contract addresses (environment-variable-backed)
export const CONTRACT_ADDRESSES = {
  oracle: process.env.NEXT_PUBLIC_ORACLE_CONTRACT_ID ?? "",
  provenance: process.env.NEXT_PUBLIC_PROVENANCE_CONTRACT_ID ?? "",
  registry: process.env.NEXT_PUBLIC_REGISTRY_CONTRACT_ID ?? "",
} as const;

/**
 * Resolve a human-readable network name from a Stellar network passphrase.
 * Returns null when the passphrase is not one of the known networks.
 */
export function getNetworkNameFromPassphrase(passphrase: string): Network | null {
  switch (passphrase) {
    case MAINNET_PASSPHRASE:
      return "mainnet";
    case FUTURENET_PASSPHRASE:
      return "futurenet";
    case TESTNET_PASSPHRASE:
      return "testnet";
    default:
      return null;
  }
}

/**
 * Resolve the expected Network from environment/config.
 * Falls back to "testnet" when unset or unrecognized.
 */
export function getExpectedNetwork(): Network {
  const raw = (process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? "").trim().toLowerCase();
  switch (raw) {
    case "mainnet":
    case "public":
      return "mainnet";
    case "futurenet":
      return "futurenet";
    case "testnet":
      return "testnet";
    default:
      return "testnet";
  }
}

/**
 * Error thrown when the connected wallet's network does not match the
 * network expected by the selected contract.
 */
export class NetworkMismatchError extends Error {
  readonly expectedNetwork: Network;
  readonly expectedPassphrase: string;
  readonly actualPassphrase: string;
  readonly actualNetwork: Network | null;

  constructor(actualPassphrase: string, expectedNetwork: Network) {
    const expectedPassphrase = getNetworkConfig(expectedNetwork).passphrase;
    const actualNetwork = getNetworkNameFromPassphrase(actualPassphrase);
    const actualLabel = actualNetwork ?? "an unknown network";
    const message =
      `Network mismatch: this contract expects ${expectedNetwork}, but your wallet is connected to ` +
      `${actualLabel}. To continue safely, switch your wallet to ${expectedNetwork} and reconnect, ` +
      `or reconnect with a wallet configured for ${expectedNetwork}. No transaction was submitted.`;
    super(message);
    this.name = "NetworkMismatchError";
    this.expectedNetwork = expectedNetwork;
    this.expectedPassphrase = expectedPassphrase;
    this.actualPassphrase = actualPassphrase;
    this.actualNetwork = actualNetwork;
  }
}

/**
 * Assert that the connected wallet's network passphrase matches the network
 * expected by the selected contract. Throws NetworkMismatchError on mismatch.
 */
export function assertExpectedNetwork(actualPassphrase: string, expectedNetwork: Network): void {
  const expectedPassphrase = getNetworkConfig(expectedNetwork).passphrase;
  if (actualPassphrase !== expectedPassphrase) {
    throw new NetworkMismatchError(actualPassphrase, expectedNetwork);
  }
}

/**
 * Convenience helper: assert against the network resolved from env/config.
 */
export function assertExpectedNetworkFromConfig(actualPassphrase: string): void {
  assertExpectedNetwork(actualPassphrase, getExpectedNetwork());
}
</｜｜DSML｜｜ parameter>
</｜｜DSML｜｜ invoke>
</｜｜DSML｜｜ calls>