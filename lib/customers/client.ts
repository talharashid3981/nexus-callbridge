export interface ActiveAgentOption {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
}

export interface CustomerOption {
  id: string;
  fullName: string;
  primaryPhone: string;
  alternatePhone: string;
}

interface AgentDirectoryResponse {
  message?: string;
  agents?: ActiveAgentOption[];
  pagination?: {
    page: number;
    totalPages: number;
  };
}

interface CustomerDirectoryResponse {
  message?: string;
  customers?: CustomerOption[];
  pagination?: {
    page: number;
    totalPages: number;
  };
}

export async function loadAccessibleCustomerOptions(
  signal: AbortSignal,
): Promise<CustomerOption[]> {
  const customers: CustomerOption[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const params = new URLSearchParams({
      archive: "active",
      limit: "50",
      page: String(page),
    });
    const response = await fetch(`/api/customers?${params}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal,
    });
    const result: CustomerDirectoryResponse = await response.json();
    if (!response.ok || !result.customers || !result.pagination) {
      throw new Error(result.message || "Could not load available customers.");
    }

    customers.push(
      ...result.customers.map((customer) => ({
        id: customer.id,
        fullName: customer.fullName,
        primaryPhone: customer.primaryPhone,
        alternatePhone: customer.alternatePhone,
      })),
    );
    totalPages = result.pagination.totalPages;
    page += 1;
  } while (page <= totalPages);

  return customers;
}

export async function loadAgentOptions(
  signal: AbortSignal,
  active: "all" | "active" = "all",
): Promise<ActiveAgentOption[]> {
  const agents: ActiveAgentOption[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const params = new URLSearchParams({
      active,
      limit: "50",
      page: String(page),
    });
    const response = await fetch(`/api/users?${params}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal,
    });
    const result: AgentDirectoryResponse = await response.json();
    if (!response.ok || !result.agents || !result.pagination) {
      throw new Error(result.message || "Could not load active agents.");
    }

    agents.push(...result.agents);
    totalPages = result.pagination.totalPages;
    page += 1;
  } while (page <= totalPages);

  return agents;
}

export async function loadActiveAgentOptions(
  signal: AbortSignal,
): Promise<ActiveAgentOption[]> {
  return loadAgentOptions(signal, "active");
}
