/**
 * CRM connectors (blueprint section 21): HubSpot, Salesforce and Zoho CRM. Each maps our contacts and deals onto
 * the vendor's objects and returns the vendor's id. Endpoints follow the vendors' REST documentation (HubSpot CRM v3
 * objects, Salesforce REST sObjects, Zoho CRM v6). Confirm them against the vendor docs before going live.
 * Contacts are matched on email (HubSpot) or the duplicate-check field (Zoho), so a retry does not create duplicates.
 */
import { field, httpsBase, vendorRequest } from './vendor-http';
import { CRM_STAGE_NAMES, CrmProvider, closeDateIso, DealStage, splitName } from './external-sync.rules';

export type ContactPayload = { name: string; email: string; phone: string | null; companyName: string | null };

export type DealPayload = {
  title: string;
  stage: DealStage;
  amountMinor: number;
  currency: string;
  closedAt: Date | null;
  /** The vendor's id for the deal's contact, when that contact has been synced. Null when it has not. */
  contactExternalId: string | null;
};

export interface CrmConnector {
  upsertContact(c: ContactPayload, existingId: string | null, token: string): Promise<string>;
  upsertDeal(d: DealPayload, existingId: string | null, token: string, now: Date): Promise<string>;
}

const majorUnits = (minor: number) => Math.round(minor) / 100;

// HubSpot ---------------------------------------------------------------------------------------------

const HUBSPOT_API = 'https://api.hubapi.com';
/** HubSpot's default association from a deal to a contact (HUBSPOT_DEFINED, type 3). */
const HUBSPOT_DEAL_TO_CONTACT = 3;

function hubspotFirstId(data: unknown, label: string): string {
  const first = (data as { results?: unknown[] }).results?.[0];
  const id = field(first, 'id');
  if (!id) throw new Error(`${label}: no id returned`);
  return id;
}

const hubspot: CrmConnector = {
  async upsertContact(c, _existingId, token) {
    const { first, last } = splitName(c.name);
    const properties: Record<string, string> = { email: c.email, lastname: last };
    if (first) properties.firstname = first;
    if (c.phone) properties.phone = c.phone;
    if (c.companyName) properties.company = c.companyName;
    // Batch upsert keyed on email: creates the contact, or updates the one already in HubSpot.
    const data = await vendorRequest('HubSpot contact', `${HUBSPOT_API}/crm/v3/objects/contacts/batch/upsert`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      json: { inputs: [{ idProperty: 'email', id: c.email, properties }] },
    });
    return hubspotFirstId(data, 'HubSpot contact');
  },

  async upsertDeal(d, existingId, token, _now) {
    const properties: Record<string, string> = {
      dealname: d.title,
      dealstage: CRM_STAGE_NAMES.hubspot[d.stage],
      amount: String(majorUnits(d.amountMinor)),
    };
    if (d.closedAt) properties.closedate = d.closedAt.toISOString();
    const headers = { Authorization: `Bearer ${token}` };
    if (existingId) {
      await vendorRequest('HubSpot deal', `${HUBSPOT_API}/crm/v3/objects/deals/${encodeURIComponent(existingId)}`, {
        method: 'PATCH',
        headers,
        json: { properties },
      });
      return existingId;
    }
    const associations = d.contactExternalId
      ? [{ to: { id: d.contactExternalId }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: HUBSPOT_DEAL_TO_CONTACT }] }]
      : [];
    const data = await vendorRequest('HubSpot deal', `${HUBSPOT_API}/crm/v3/objects/deals`, {
      method: 'POST',
      headers,
      json: { properties, associations },
    });
    const id = field(data, 'id');
    if (!id) throw new Error('HubSpot deal: no id returned');
    return id;
  },
};

// Salesforce ------------------------------------------------------------------------------------------

const SALESFORCE_API_VERSION = 'v60.0';

function salesforce(instance: string): CrmConnector {
  const base = `${instance}/services/data/${SALESFORCE_API_VERSION}/sobjects`;

  async function write(label: string, object: string, id: string | null, body: Record<string, unknown>, token: string): Promise<string> {
    const headers = { Authorization: `Bearer ${token}` };
    if (id) {
      // Salesforce answers a successful update with 204 and no body.
      await vendorRequest(label, `${base}/${object}/${encodeURIComponent(id)}`, { method: 'PATCH', headers, json: body });
      return id;
    }
    const data = await vendorRequest(label, `${base}/${object}`, { method: 'POST', headers, json: body });
    const created = field(data, 'id');
    if (!created) throw new Error(`${label}: no id returned`);
    return created;
  }

  return {
    async upsertContact(c, existingId, token) {
      const { first, last } = splitName(c.name);
      const body: Record<string, unknown> = { LastName: last || c.email, Email: c.email };
      if (first) body.FirstName = first;
      if (c.phone) body.Phone = c.phone;
      return write('Salesforce contact', 'Contact', existingId, body, token);
    },

    async upsertDeal(d, existingId, token, now) {
      const body: Record<string, unknown> = {
        Name: d.title,
        StageName: CRM_STAGE_NAMES.salesforce[d.stage],
        CloseDate: closeDateIso(d.closedAt, now),
        Amount: majorUnits(d.amountMinor),
      };
      return write('Salesforce opportunity', 'Opportunity', existingId, body, token);
    },
  };
}

// Zoho CRM --------------------------------------------------------------------------------------------

function zoho(apiBase: string): CrmConnector {
  // Zoho returns one row per record in data[]. A row with status "success" holds the id in details.id.
  function zohoId(data: unknown, label: string): string {
    const row = (data as { data?: unknown[] }).data?.[0];
    const id = field(row, 'details', 'id');
    if (field(row, 'status') !== 'success' || !id) {
      throw new Error(`${label}: ${field(row, 'message') ?? 'no id returned'}`);
    }
    return id;
  }

  return {
    async upsertContact(c, existingId, token) {
      const { first, last } = splitName(c.name);
      const headers = { Authorization: `Zoho-oauthtoken ${token}` };
      const row: Record<string, unknown> = { Last_Name: last || c.email, Email: c.email };
      if (first) row.First_Name = first;
      if (c.phone) row.Phone = c.phone;
      if (existingId) {
        const data = await vendorRequest('Zoho contact', `${apiBase}/Contacts/${encodeURIComponent(existingId)}`, {
          method: 'PUT',
          headers,
          json: { data: [row] },
        });
        return zohoId(data, 'Zoho contact');
      }
      // Upsert on Email, so a contact that already exists in Zoho is updated instead of duplicated.
      const data = await vendorRequest('Zoho contact', `${apiBase}/Contacts/upsert`, {
        method: 'POST',
        headers,
        json: { data: [row], duplicate_check_fields: ['Email'] },
      });
      return zohoId(data, 'Zoho contact');
    },

    async upsertDeal(d, existingId, token, now) {
      const headers = { Authorization: `Zoho-oauthtoken ${token}` };
      const row: Record<string, unknown> = {
        Deal_Name: d.title,
        Stage: CRM_STAGE_NAMES.zoho[d.stage],
        Amount: majorUnits(d.amountMinor),
        Closing_Date: closeDateIso(d.closedAt, now),
      };
      if (d.contactExternalId) row.Contact_Name = { id: d.contactExternalId };
      if (existingId) {
        const data = await vendorRequest('Zoho deal', `${apiBase}/Deals/${encodeURIComponent(existingId)}`, {
          method: 'PUT',
          headers,
          json: { data: [row] },
        });
        return zohoId(data, 'Zoho deal');
      }
      const data = await vendorRequest('Zoho deal', `${apiBase}/Deals`, { method: 'POST', headers, json: { data: [row] } });
      return zohoId(data, 'Zoho deal');
    },
  };
}

/**
 * Builds the connector for a CRM from server settings. Throws a readable "not configured" error when a required
 * setting is missing, so the sync reports the gap instead of failing silently.
 */
export function crmConnector(provider: CrmProvider, env: NodeJS.ProcessEnv = process.env): CrmConnector {
  switch (provider) {
    case 'hubspot':
      return hubspot;
    case 'salesforce':
      return salesforce(httpsBase('SALESFORCE_INSTANCE_URL', env.SALESFORCE_INSTANCE_URL));
    case 'zoho':
      return zoho(`${httpsBase('ZOHO_API_DOMAIN', env.ZOHO_API_DOMAIN, 'https://www.zohoapis.com')}/crm/v6`);
  }
}
