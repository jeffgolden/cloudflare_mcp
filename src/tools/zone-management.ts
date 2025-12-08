// src/tools/zone-management.ts
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { CloudflareClient } from '../cloudflare-client.js';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

export function getZoneManagementTools(client: CloudflareClient): { tools: Record<string, Tool> } {
  // ────────────────────────────────────────────
  // list_zones
  const ListZonesInputSchema = z.object({
    status_filter: z.string().optional(),
    include_details: z.boolean().optional().default(false),
  });

  const listZonesTool: Tool = {
    name: 'cloudflare-dns-mcp/list_zones',
    description: 'List all zones in the account',
    inputSchema: zodToJsonSchema(ListZonesInputSchema) as any,
    outputSchema: { type: 'array', items: {} } as any,
    handler: async (params: any) => {
      const { status_filter, include_details } = ListZonesInputSchema.parse(params);
      const query: Record<string, any> = {};
      if (status_filter) query.status = status_filter;
      const zones = await client.get<any[]>('/zones', query);
      if (!include_details) return zones;
      // fetch settings for each zone in parallel (limit concurrency if desired)
      const enriched = await Promise.all(
        zones.map(async z => {
          const settings = await client.get(`/zones/${z.id}/settings`);
          return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ ...z, settings }, null, 2)
          }
        ]
      };
        }),
      );
      return enriched;
    },
  };

  // ────────────────────────────────────────────
  // get_zone_settings
  const GetZoneSettingsInputSchema = z.object({
    zone_name: z.string(),
  });

  const getZoneSettingsTool: Tool = {
    name: 'cloudflare-dns-mcp/get_zone_settings',
    description: 'Get full settings object for a zone',
    inputSchema: zodToJsonSchema(GetZoneSettingsInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { zone_name } = GetZoneSettingsInputSchema.parse(params);
      const zones = await client.get<any[]>('/zones', { name: zone_name });
      if (zones.length === 0) throw new Error(`Zone ${zone_name} not found`);
      const zoneId = zones[0].id;
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(await client.get(`/zones/${zoneId}/settings`), null, 2)
          }
        ]
      };
    },
  };

  // ────────────────────────────────────────────
  // update_zone_settings
  const UpdateZoneSettingsInputSchema = GetZoneSettingsInputSchema.extend({
    settings: z.record(z.any()),
  });

  const updateZoneSettingsTool: Tool = {
    name: 'cloudflare-dns-mcp/update_zone_settings',
    description: 'Update settings for a zone (destructive operation)',
    inputSchema: zodToJsonSchema(UpdateZoneSettingsInputSchema) as any,
    annotations: { destructiveHint: true } as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { zone_name, settings } = UpdateZoneSettingsInputSchema.parse(params);
      const zones = await client.get<any[]>('/zones', { name: zone_name });
      if (zones.length === 0) throw new Error(`Zone ${zone_name} not found`);
      const zoneId = zones[0].id;
      const items = Object.entries(settings).map(([id, value]) => ({ id, value }));
      const body = { items };
      const cfClient: any = client as any;
      if (typeof cfClient.patch === 'function') {
        return {
        content: [
          {
            type: "text",
            text: JSON.stringify(await cfClient.patch(`/zones/${zoneId}/settings`, body), null, 2)
          }
        ]
      };
      }
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(await cfClient.request("PATCH", `/zones/${zoneId}/settings`, body), null, 2)
          }
        ]
      };
    },
  };

  // ────────────────────────────────────────────
  // purge_cache
  const PurgeCacheInputSchema = z.object({
    zone_name: z.string(),
    purge_type: z.enum(['everything', 'files', 'tags', 'hosts']).optional().default('everything'),
    targets: z.array(z.string()).optional(),
  });

  const purgeCacheTool: Tool = {
    name: 'cloudflare-dns-mcp/purge_cache',
    description: 'Purge Cloudflare cache for a zone',
    inputSchema: zodToJsonSchema(PurgeCacheInputSchema) as any,
    annotations: { destructiveHint: true } as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { zone_name, purge_type, targets } = PurgeCacheInputSchema.parse(params);
      const zones = await client.get<any[]>('/zones', { name: zone_name });
      if (zones.length === 0) throw new Error(`Zone ${zone_name} not found`);
      const zoneId = zones[0].id;

      let body: any = {};
      if (purge_type === 'everything') {
        body = { purge_everything: true };
      } else {
        if (!targets || targets.length === 0) {
          throw new Error('targets must be provided when purge_type is not "everything"');
        }
        body = { [`${purge_type}`]: targets };
      }
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(await client.post(`/zones/${zoneId}/purge_cache`, body), null, 2)
          }
        ]
      };
    },
  };

  // ────────────────────────────────────────────
  // create_zone
  // Creates a new zone (domain) in Cloudflare account
  const CreateZoneInputSchema = z.object({
    name: z.string()
      .min(1, 'Domain name is required')
      .regex(/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/, 'Domain must contain only lowercase letters, numbers, dots, and hyphens'),
    account_id: z.string().optional().describe('Cloudflare account ID (uses CLOUDFLARE_ACCOUNT_ID env if not provided)'),
    type: z.enum(['full', 'partial', 'secondary']).optional().default('full'),
    jump_start: z.boolean().optional().default(false).describe('Auto-fetch DNS records from current provider'),
  });

  const createZoneTool: Tool = {
    name: 'cloudflare-dns-mcp/create_zone',
    description: 'Create a new zone (domain) in Cloudflare. Returns nameservers for DNS delegation. Requires account_id parameter or CLOUDFLARE_ACCOUNT_ID environment variable.',
    inputSchema: zodToJsonSchema(CreateZoneInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { name, account_id, type, jump_start } = CreateZoneInputSchema.parse(params);

      // Get account_id from param or environment
      const resolvedAccountId = account_id || process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID;
      if (!resolvedAccountId) {
        throw new Error('account_id parameter or CLOUDFLARE_ACCOUNT_ID/CF_ACCOUNT_ID environment variable is required');
      }

      const body = {
        name,
        account: { id: resolvedAccountId },
        type,
        jump_start,
      };

      try {
        const result = await client.post<any>('/zones', body);

        // Format response with nameservers prominently displayed
        const response = {
          success: true,
          zone: {
            id: result.id,
            name: result.name,
            status: result.status,
            nameservers: result.name_servers,
            created_on: result.created_on,
            account: result.account,
          },
          message: `Zone ${result.name} created successfully. Update your domain's nameservers to: ${result.name_servers.join(', ')}`,
        };

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(response, null, 2)
            }
          ]
        };
      } catch (error: any) {
        // Handle specific Cloudflare errors
        const errorMessage = error.message || '';
        if (errorMessage.includes('1000') || errorMessage.toLowerCase().includes('already exists')) {
          throw new Error(`Zone ${name} already exists in Cloudflare`);
        }
        if (errorMessage.includes('1001') || errorMessage.toLowerCase().includes('invalid')) {
          throw new Error(`Invalid domain name: ${name}. Only root domains can be added as zones.`);
        }
        if (errorMessage.includes('9103') || errorMessage.toLowerCase().includes('quota')) {
          throw new Error('Account zone quota exceeded. Upgrade your plan or delete unused zones.');
        }
        throw error;
      }
    },
  };

  // ────────────────────────────────────────────
  // delete_zone
  // Deletes a zone (domain) from Cloudflare account
  const DeleteZoneInputSchema = z.object({
    zone_id: z.string().optional().describe('Zone identifier (provide this OR zone_name)'),
    zone_name: z.string().optional().describe('Zone name to delete (will lookup zone_id)'),
    confirm_deletion: z.boolean().describe('Must be true to confirm deletion - this is a destructive operation'),
  }).refine(
    (data) => data.zone_id || data.zone_name,
    { message: 'Either zone_id or zone_name must be provided' }
  );

  const deleteZoneTool: Tool = {
    name: 'cloudflare-dns-mcp/delete_zone',
    description: 'Delete a zone (domain) from Cloudflare. WARNING: This permanently removes all DNS records, SSL certificates, and configurations. Requires confirm_deletion: true.',
    inputSchema: zodToJsonSchema(DeleteZoneInputSchema) as any,
    annotations: { destructiveHint: true } as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { zone_id, zone_name, confirm_deletion } = DeleteZoneInputSchema.parse(params);

      // Safety check - require explicit confirmation
      if (!confirm_deletion) {
        throw new Error('Must set confirm_deletion: true to delete a zone. This action is irreversible and will remove all DNS records, SSL certificates, and configurations.');
      }

      let resolvedZoneId = zone_id;

      // If zone_name provided, look up the zone_id
      if (!resolvedZoneId && zone_name) {
        const zones = await client.get<any[]>('/zones', { name: zone_name });
        if (zones.length === 0) {
          throw new Error(`Zone ${zone_name} not found`);
        }
        resolvedZoneId = zones[0].id;
      }

      if (!resolvedZoneId) {
        throw new Error('Could not resolve zone_id');
      }

      try {
        const result = await client.delete<any>(`/zones/${resolvedZoneId}`);

        const response = {
          success: true,
          deleted_zone_id: result.id || resolvedZoneId,
          message: `Zone ${zone_name || resolvedZoneId} has been permanently deleted`,
        };

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(response, null, 2)
            }
          ]
        };
      } catch (error: any) {
        const errorMessage = error.message || '';
        if (errorMessage.includes('1003') || errorMessage.toLowerCase().includes('not found')) {
          throw new Error(`Zone ${zone_name || zone_id} not found`);
        }
        if (errorMessage.includes('1004') || errorMessage.toLowerCase().includes('dependencies')) {
          throw new Error('Zone has active services (Pages, Workers, etc.) that must be deleted first');
        }
        throw error;
      }
    },
  };

  return {
    tools: {
      'cloudflare-dns-mcp/list_zones': listZonesTool,
      'cloudflare-dns-mcp/get_zone_settings': getZoneSettingsTool,
      'cloudflare-dns-mcp/update_zone_settings': updateZoneSettingsTool,
      'cloudflare-dns-mcp/purge_cache': purgeCacheTool,
      'cloudflare-dns-mcp/create_zone': createZoneTool,
      'cloudflare-dns-mcp/delete_zone': deleteZoneTool,
    },
  };
}
