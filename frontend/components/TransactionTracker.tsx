"use client";

type TransactionStatus = "pending" | "confirmed" | "failed" | "replaced";

interface TransactionTrackerProps {
  transactionHash?: string;
  status?: TransactionStatus;
}

const STATUS_DETAILS: Record<
  TransactionStatus,
  { label: string; meaning: string; action: string }
> = {
  pending: {
    label: "Pending",
    meaning:
      "Submitted to the network but not yet included in a ledger. This is not final — the outcome can still change.",
    action:
      "Wait for confirmation and check the explorer link before treating the transaction as complete. Do not resubmit.",
  },
  confirmed: {
    label: "Confirmed",
    meaning: "Included in a ledger and finalized on-chain.",
    action: "No further action needed. You can review the transaction on the explorer.",
  },
  failed: {
    label: "Failed",
    meaning: "Rejected or reverted by the network; no state change was applied.",
    action:
      "Review the error details, adjust the transaction if needed, and submit a new one.",
  },
  replaced: {
    label: "Replaced",
    meaning:
      "Superseded by another transaction (for example, a higher fee or a newer submission). This transaction will not be applied.",
    action: "Track the replacement transaction instead; no action is needed on this one.",
  },
};

export function TransactionTracker({
  transactionHash,
  status = "pending",
}: TransactionTrackerProps) {
  const explorerUrl = transactionHash
    ? `https://stellar.expert/explorer/testnet/tx/${transactionHash}`
    : null;

  const statusColors: Record<TransactionStatus, string> = {
    pending: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200",
    confirmed: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
    failed: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
    replaced: "bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200",
  };

  const details = STATUS_DETAILS[status];

  return (
    <div className="p-4 border rounded bg-gray-50 dark:bg-gray-900">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-black dark:text-white">Transaction Status</h3>
        <span className={`px-3 py-1 rounded text-sm font-medium ${statusColors[status]}`}>
          {details.label}
        </span>
      </div>
      <div className="space-y-1 mb-3">
        <p className="text-sm text-gray-700 dark:text-gray-300">{details.meaning}</p>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          <span className="font-medium">Recommended action:</span> {details.action}
        </p>
      </div>
      {transactionHash && (
        <div className="space-y-2">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Hash:{" "}
            <code className="bg-gray-200 dark:bg-gray-700 px-2 py-1 rounded text-xs">
              {transactionHash}
            </code>
          </p>
          {explorerUrl && (
            <a
              href={explorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-blue-500 hover:text-blue-700 text-sm"
            >
              View on Stellar Expert →
            </a>
          )}
        </div>
      )}
    </div>
  );
}
