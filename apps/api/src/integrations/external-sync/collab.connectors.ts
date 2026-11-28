/**
 * Project collaboration connectors (blueprint section 21): Jira, Asana, Linear and Trello. Each mirrors a task or
 * milestone to the board, project or team that an administrator chose, and returns the vendor's id for it.
 * Endpoints follow the vendors' public REST and GraphQL documentation (Jira REST v3 through Atlassian Cloud,
 * Asana tasks API 1.0, Linear GraphQL, Trello REST 1). Confirm them against the vendor docs before going live.
 *
 * OAuth providers receive the access token per call. Trello has no OAuth 2.0 flow, so it authenticates with the
 * API key and token from the server environment and ignores the token argument.
 */
import { CollabItem, CollabProvider, itemDescription, itemTitle } from './external-sync.rules';
import { field, vendorRequest } from './vendor-http';

export interface CollabConnector {
  /** Creates the item in the target, or updates it when `existingId` is set. Returns the vendor's id. */
  upsertItem(item: CollabItem, existingId: string | null, token: string, target: string): Promise<string>;
}

function requireSetting(name: string, value: string | undefined): string {
  const v = value?.trim();
  if (!v) throw new Error(`${name} is not configured`);
  return v;
}

/** Plain text as an Atlassian Document Format doc, one paragraph per line. */
function adfDocument(text: string) {
  return {
    type: 'doc',
    version: 1,
    content: text
      .split('\n')
      .filter((line) => line.length > 0)
      .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] })),
  };
}

// Jira ------------------------------------------------------------------------------------------------

function jira(cloudId: string): CollabConnector {
  const base = `https://api.atlassian.com/ex/jira/${encodeURIComponent(cloudId)}/rest/api/3`;
  return {
    async upsertItem(item, existingId, token, projectKey) {
      const headers = { Authorization: `Bearer ${token}` };
      const fields: Record<string, unknown> = { summary: itemTitle(item), description: adfDocument(itemDescription(item)) };
      if (existingId) {
        // Jira answers a successful update with 204 and no body.
        await vendorRequest('Jira issue', `${base}/issue/${encodeURIComponent(existingId)}`, { method: 'PUT', headers, json: { fields } });
        return existingId;
      }
      // "Task" is the standard issue type. A project without it needs its issue-type name changed here.
      const data = await vendorRequest('Jira issue', `${base}/issue`, {
        method: 'POST',
        headers,
        json: { fields: { ...fields, project: { key: projectKey }, issuetype: { name: 'Task' } } },
      });
      const key = field(data, 'key');
      if (!key) throw new Error('Jira issue: no key returned');
      return key;
    },
  };
}

// Asana -----------------------------------------------------------------------------------------------

const ASANA_API = 'https://app.asana.com/api/1.0';

const asana: CollabConnector = {
  async upsertItem(item, existingId, token, projectGid) {
    const headers = { Authorization: `Bearer ${token}` };
    const data: Record<string, unknown> = {
      name: itemTitle(item),
      notes: itemDescription(item),
      due_on: item.dueDate,
      completed: item.status === 'done',
    };
    if (existingId) {
      await vendorRequest('Asana task', `${ASANA_API}/tasks/${encodeURIComponent(existingId)}`, { method: 'PUT', headers, json: { data } });
      return existingId;
    }
    const created = await vendorRequest('Asana task', `${ASANA_API}/tasks`, {
      method: 'POST',
      headers,
      json: { data: { ...data, projects: [projectGid] } },
    });
    const gid = field(created, 'data', 'gid');
    if (!gid) throw new Error('Asana task: no id returned');
    return gid;
  },
};

// Linear ----------------------------------------------------------------------------------------------

const LINEAR_API = 'https://api.linear.app/graphql';
const LINEAR_CREATE = `mutation IssueCreate($input: IssueCreateInput!) {
  issueCreate(input: $input) { success issue { id } }
}`;
const LINEAR_UPDATE = `mutation IssueUpdate($id: String!, $input: IssueUpdateInput!) {
  issueUpdate(id: $id, input: $input) { success }
}`;

/** Linear reports GraphQL failures in an "errors" array, even with an HTTP 200. */
async function linearGraphQL(token: string, query: string, variables: Record<string, unknown>): Promise<unknown> {
  const data = await vendorRequest('Linear', LINEAR_API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    json: { query, variables },
  });
  const errors = (data as { errors?: { message?: string }[] }).errors;
  if (errors && errors.length > 0) throw new Error(`Linear: ${errors[0].message ?? 'request failed'}`);
  return data;
}

const linear: CollabConnector = {
  async upsertItem(item, existingId, token, teamId) {
    const input: Record<string, unknown> = {
      title: itemTitle(item),
      description: itemDescription(item),
      dueDate: item.dueDate,
    };
    if (existingId) {
      const data = await linearGraphQL(token, LINEAR_UPDATE, { id: existingId, input });
      if ((data as { data?: { issueUpdate?: { success?: boolean } } }).data?.issueUpdate?.success !== true) {
        throw new Error('Linear: the issue could not be updated');
      }
      return existingId;
    }
    const data = await linearGraphQL(token, LINEAR_CREATE, { input: { ...input, teamId } });
    const id = field(data, 'data', 'issueCreate', 'issue', 'id');
    if (!id) throw new Error('Linear: no issue id returned');
    return id;
  },
};

// Trello ----------------------------------------------------------------------------------------------

const TRELLO_API = 'https://api.trello.com/1';

function trello(key: string, apiToken: string): CollabConnector {
  return {
    async upsertItem(item, existingId, _oauthToken, listId) {
      const common = {
        key,
        token: apiToken,
        name: itemTitle(item),
        desc: itemDescription(item),
        due: item.dueDate ?? undefined,
      };
      if (existingId) {
        await vendorRequest('Trello card', `${TRELLO_API}/cards/${encodeURIComponent(existingId)}`, {
          method: 'PUT',
          query: { ...common, dueComplete: item.status === 'done' },
        });
        return existingId;
      }
      const data = await vendorRequest('Trello card', `${TRELLO_API}/cards`, {
        method: 'POST',
        query: { ...common, idList: listId },
      });
      const id = field(data, 'id');
      if (!id) throw new Error('Trello card: no id returned');
      return id;
    },
  };
}

/**
 * Builds the connector for a collaboration tool from server settings. Throws a readable "not configured" error
 * when a required setting is missing.
 */
export function collabConnector(provider: CollabProvider, env: NodeJS.ProcessEnv = process.env): CollabConnector {
  switch (provider) {
    case 'jira':
      return jira(requireSetting('JIRA_CLOUD_ID', env.JIRA_CLOUD_ID));
    case 'asana':
      return asana;
    case 'linear':
      return linear;
    case 'trello':
      return trello(requireSetting('TRELLO_API_KEY', env.TRELLO_API_KEY), requireSetting('TRELLO_TOKEN', env.TRELLO_TOKEN));
  }
}
