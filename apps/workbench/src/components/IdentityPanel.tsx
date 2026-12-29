import { useState } from "react";
import { KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  SectionHeader,
  StatusIndicator,
} from "@agenticvaradhi/ui";
import type { AgentIdentityRecord } from "@agenticvaradhi/crypto";

export function IdentityPanel({
  identities,
  trustedIssuerIds,
  onCreateIdentity,
  onRotateKey,
  onRetireKey,
  onToggleTrust,
  onSyncIssuerToOriginB,
}: {
  identities: AgentIdentityRecord[];
  trustedIssuerIds: Set<string>;
  onCreateIdentity: (agentId: string, displayName: string) => Promise<void>;
  onRotateKey: (agentId: string) => Promise<void>;
  onRetireKey: (agentId: string, keyId: string, revoke: boolean) => void;
  onToggleTrust: (identity: AgentIdentityRecord) => Promise<void>;
  onSyncIssuerToOriginB: (identity: AgentIdentityRecord) => Promise<void>;
}) {
  const [agentId, setAgentId] = useState("urn:attestlease:agent:delegated-worker");
  const [displayName, setDisplayName] = useState("Delegated Worker Agent");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onCreateIdentity(agentId.trim(), displayName.trim());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card ariaLabel="Create origin-bound cryptographic identity">
        <SectionHeader
          title="Create Origin-Bound Identity"
          subtitle="Generates non-extractable ECDSA P-256 Web Crypto keys. Self-signed browser-local identities are explicitly marked."
          action={<StatusIndicator status="active" label="ECDSA P-256" />}
        />

        <form onSubmit={handleCreate} className="mt-4 grid max-w-4xl gap-3 sm:grid-cols-3">
          <input
            aria-label="Agent identifier"
            value={agentId}
            onChange={(e) => setAgentId(e.target.value)}
            placeholder="urn:attestlease:agent:..."
            className="h-9 rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-[12px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          />
          <input
            aria-label="Display name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Agent display name"
            className="h-9 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] text-[#0F172A] focus:border-[#2563EB] focus:outline-none"
          />
          <Button type="submit" variant="primary" size="md" disabled={busy}>
            <KeyRound className="h-4 w-4" />
            {busy ? "Generating Keypair..." : "Create Identity"}
          </Button>
        </form>
        {error && (
          <div className="mt-3">
            <ErrorBanner title="Identity error" message={error} />
          </div>
        )}
      </Card>

      {identities.length === 0 ? (
        <EmptyState
          title="No identities initialized"
          description="Create an origin-bound identity above to begin."
        />
      ) : (
        <div className="space-y-4">
          {identities.map((id) => {
            const isTrusted = trustedIssuerIds.has(id.agentId);
            return (
              <Card key={id.agentId} ariaLabel={`Identity ${id.displayName}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-[#0F172A]">{id.displayName}</h3>
                      <StatusIndicator
                        status={isTrusted ? "active" : "not_verified"}
                        label={isTrusted ? "Trusted Issuer" : "Untrusted"}
                      />
                      <span className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] text-[#64748B]">
                        {id.trustModel}
                      </span>
                    </div>
                    <p className="mt-1 break-all font-mono text-[12px] text-[#1D4ED8]">{id.agentId}</p>
                    <p className="mt-0.5 text-[12px] text-[#64748B]">
                      Origin: {id.origin} · Active Key:{" "}
                      <span className="font-mono text-[#0F172A]">{id.activeKeyId}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => onToggleTrust(id)}>
                      {isTrusted ? "Remove Trust" : "Trust Locally"}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => onSyncIssuerToOriginB(id)}>
                      <ShieldCheck className="h-3.5 w-3.5" /> Sync to Origin B
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => onRotateKey(id.agentId)}>
                      <RefreshCw className="h-3.5 w-3.5" /> Rotate Key
                    </Button>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-[12px]">
                    <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Key ID</th>
                        <th className="py-2 pr-3 font-medium">SHA-256 Fingerprint</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 pr-3 font-medium">Valid Until</th>
                        <th className="py-2 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {id.keys.map((k) => (
                        <tr key={k.keyId}>
                          <td className="py-2 pr-3 font-mono text-[#1D4ED8]">{k.keyId}</td>
                          <td className="py-2 pr-3 font-mono text-[11px] text-[#64748B]">
                            {k.fingerprintSha256.slice(0, 24)}…
                          </td>
                          <td className="py-2 pr-3">
                            <StatusIndicator
                              status={
                                k.status === "active"
                                  ? "active"
                                  : k.status === "retired"
                                    ? "expired"
                                    : "blocked"
                              }
                              label={k.status}
                            />
                          </td>
                          <td className="py-2 pr-3 font-mono text-[11px] text-[#64748B]">
                            {k.validUntil.slice(0, 10)}
                          </td>
                          <td className="py-2">
                            {k.status === "active" && (
                              <button
                                type="button"
                                onClick={() => onRetireKey(id.agentId, k.keyId, false)}
                                className="text-[12px] font-medium text-[#B45309] hover:underline"
                              >
                                Retire
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
