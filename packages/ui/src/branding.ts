/**
 * Centralized canonical product branding & service display terminology registry.
 * Preserves protocol/cryptographic wire identifiers while ensuring 100% unified
 * AgenticVaradhi user-facing branding across all applications and documentation.
 */
export interface ProductBrandConfig {
  displayName: string;
  tagline: string;
  subtitle: string;
  version: string;
  brandingStatus: "approved";
}

export const PRODUCT_BRAND: ProductBrandConfig = {
  displayName: "AgenticVaradhi",
  tagline: "Build Anywhere. Connect Everything. Execute with Context and Trust.",
  subtitle: "Universal Context-Aware Agentic Development & Intelligence Platform",
  version: "v0.1.0-rc.1",
  brandingStatus: "approved",
};

/**
 * Maps internal protocol-compatibility network identifiers to clean, descriptive
 * user-facing service names. Protocol IDs remain unchanged on the wire to preserve
 * OAW MVP Profile 0.3 conformance and cryptographic contract compatibility.
 */
export const SERVICE_DISPLAY_REGISTRY: Record<
  string,
  {
    displayName: string;
    role: string;
    protocolId: string;
    description: string;
  }
> = {
  attestlease_workbench: {
    displayName: "AgenticVaradhi Workbench",
    role: "Origin A · Authority & Coordinator",
    protocolId: "attestlease_workbench",
    description:
      "Primary developer workbench for agent authoring, capability lease issuance, context orchestration, and governance.",
  },
  attestlease_service: {
    displayName: "Trust Verification Service",
    role: "Origin B · Independent Capability Verifier",
    protocolId: "attestlease_service",
    description:
      "Independent resource-owning Open Agentic Web origin enforcing deny-by-default ECDSA P-256 capability lease verification.",
  },
  orchesvyn_partner_demo: {
    displayName: "Partner Fulfillment Network",
    role: "Origin C · Independent SDK Partner Site",
    protocolId: "orchesvyn_partner_demo",
    description:
      "Standalone partner website built solely on the public AgenticVaradhi SDK for cross-origin interoperability and ACLR recovery.",
  },
};

export function getServiceDisplayName(protocolId: string): string {
  return SERVICE_DISPLAY_REGISTRY[protocolId]?.displayName ?? protocolId;
}
