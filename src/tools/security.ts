// src/tools/security.ts
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { CloudflareClient } from '../cloudflare-client.js';

// Shared Cloudflare WAF rule schema (subset) - updated for Rulesets API
const WafRuleSchema = z.object({
  id: z.string(),
  description: z.string().optional(),
  action: z.string(),
  expression: z.string(),
  enabled: z.boolean().optional(),
});

// Ruleset schema
const RulesetSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.string(),
  phase: z.string(),
  rules: z.array(WafRuleSchema).optional(),
});

export function getSecurityTools(client: CloudflareClient): { tools: Record<string, Tool> } {
  // ────────────────────────────────────────────
  // list_waf_rules - Updated to use Rulesets API
  const ListWafRulesInputSchema = z.object({
    zone_name: z.string(),
    rule_type: z.string().optional().describe('Filter by ruleset phase (e.g., http_request_firewall_custom)'),
  });

  const listWafRulesTool: Tool = {
    name: 'cloudflare-dns-mcp/list_waf_rules',
    description: 'List Web Application Firewall (WAF) rules for a zone using Rulesets API',
    inputSchema: zodToJsonSchema(ListWafRulesInputSchema) as any,
    outputSchema: {
      type: 'object',
      additionalProperties: true,
    } as any,
    handler: async (params: z.infer<typeof ListWafRulesInputSchema>) => {
      const { zone_name, rule_type } = ListWafRulesInputSchema.parse(params);

      // Resolve zone ID
      const zones = await client.get<Array<{ id: string; name: string }>>('/zones', { name: zone_name });
      if (zones.length === 0) throw new Error(`Zone ${zone_name} not found`);
      const zoneId = zones[0].id;

      // Use Rulesets API - list all rulesets for the zone
      const rulesets = await client.get<any[]>(`/zones/${zoneId}/rulesets`);

      // Filter by phase if rule_type specified
      const filteredRulesets = rule_type
        ? rulesets.filter((rs: any) => rs.phase === rule_type)
        : rulesets;

      // Format response with ruleset info and rules
      const response = {
        rulesets: filteredRulesets.map((rs: any) => ({
          id: rs.id,
          name: rs.name,
          kind: rs.kind,
          phase: rs.phase,
          description: rs.description,
          rules_count: rs.rules?.length || 0,
        })),
        count: filteredRulesets.length,
        hint: 'Use rule_type parameter to filter by phase (e.g., http_request_firewall_custom, http_ratelimit, etc.)',
      };

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(response, null, 2)
          }
        ]
      };
    },
  };

  // ────────────────────────────────────────────
  // create_security_rule - Updated to use Rulesets API
  const CreateSecurityRuleInputSchema = z.object({
    zone_name: z.string(),
    rule_name: z.string(),
    expression: z.string(),
    action: z.string().describe('Action to take (block, challenge, js_challenge, managed_challenge, log, skip)'),
    enabled: z.boolean().optional().default(true),
  });

  const createSecurityRuleTool: Tool = {
    name: 'cloudflare-dns-mcp/create_security_rule',
    description: 'Create a custom firewall security rule for a zone using Rulesets API',
    inputSchema: zodToJsonSchema(CreateSecurityRuleInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: z.infer<typeof CreateSecurityRuleInputSchema>) => {
      const { zone_name, rule_name, expression, action, enabled } = CreateSecurityRuleInputSchema.parse(params);
      const zones = await client.get<Array<{ id: string; name: string }>>('/zones', { name: zone_name });
      if (zones.length === 0) throw new Error(`Zone ${zone_name} not found`);
      const zoneId = zones[0].id;

      // First, get or create the custom firewall ruleset
      const rulesets = await client.get<any[]>(`/zones/${zoneId}/rulesets`);
      let customRuleset = rulesets.find((rs: any) => rs.phase === 'http_request_firewall_custom');

      if (!customRuleset) {
        // Create the custom ruleset if it doesn't exist
        customRuleset = await client.post<any>(`/zones/${zoneId}/rulesets`, {
          name: 'Custom Firewall Rules',
          kind: 'zone',
          phase: 'http_request_firewall_custom',
          rules: [],
        });
      }

      // Add the new rule to the ruleset
      const newRule = {
        action,
        expression,
        description: rule_name,
        enabled,
      };

      const updatedRuleset = await client.put<any>(`/zones/${zoneId}/rulesets/${customRuleset.id}`, {
        rules: [...(customRuleset.rules || []), newRule],
      });

      const createdRule = updatedRuleset.rules?.[updatedRuleset.rules.length - 1];

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              success: true,
              rule: createdRule,
              ruleset_id: customRuleset.id,
              message: `Rule "${rule_name}" created successfully`,
            }, null, 2)
          }
        ]
      };
    },
  };

  // ────────────────────────────────────────────
  // update_security_rule - Updated to use Rulesets API
  const UpdateSecurityRuleInputSchema = z.object({
    zone_name: z.string(),
    rule_id: z.string().describe('The rule ID within the ruleset'),
    ruleset_id: z.string().optional().describe('The ruleset ID (auto-detected if not provided)'),
    description: z.string().optional(),
    expression: z.string().optional(),
    action: z.string().optional(),
    enabled: z.boolean().optional(),
  });

  const updateSecurityRuleTool: Tool = {
    name: 'cloudflare-dns-mcp/update_security_rule',
    description: 'Update an existing firewall security rule using Rulesets API',
    inputSchema: zodToJsonSchema(UpdateSecurityRuleInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    annotations: { destructiveHint: true },
    handler: async (params: z.infer<typeof UpdateSecurityRuleInputSchema>) => {
      const { zone_name, rule_id, ruleset_id, description, expression, action, enabled } = UpdateSecurityRuleInputSchema.parse(params);
      const zones = await client.get<Array<{ id: string; name: string }>>('/zones', { name: zone_name });
      if (zones.length === 0) throw new Error(`Zone ${zone_name} not found`);
      const zoneId = zones[0].id;

      // Find the ruleset containing this rule
      let targetRulesetId = ruleset_id;
      let targetRuleset: any;

      if (!targetRulesetId) {
        const rulesets = await client.get<any[]>(`/zones/${zoneId}/rulesets`);
        for (const rs of rulesets) {
          // Fetch full ruleset to get rules
          const fullRuleset = await client.get<any>(`/zones/${zoneId}/rulesets/${rs.id}`);
          if (fullRuleset.rules?.some((r: any) => r.id === rule_id)) {
            targetRulesetId = rs.id;
            targetRuleset = fullRuleset;
            break;
          }
        }
      } else {
        targetRuleset = await client.get<any>(`/zones/${zoneId}/rulesets/${targetRulesetId}`);
      }

      if (!targetRulesetId || !targetRuleset) {
        throw new Error(`Rule ${rule_id} not found in any ruleset`);
      }

      // Update the specific rule
      const updatedRules = targetRuleset.rules.map((r: any) => {
        if (r.id === rule_id) {
          return {
            ...r,
            ...(description !== undefined && { description }),
            ...(expression !== undefined && { expression }),
            ...(action !== undefined && { action }),
            ...(enabled !== undefined && { enabled }),
          };
        }
        return r;
      });

      const updated = await client.put<any>(`/zones/${zoneId}/rulesets/${targetRulesetId}`, {
        rules: updatedRules,
      });

      const updatedRule = updated.rules?.find((r: any) => r.id === rule_id);

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              success: true,
              rule: updatedRule,
              ruleset_id: targetRulesetId,
            }, null, 2)
          }
        ]
      };
    },
  };

  // ────────────────────────────────────────────
  // delete_security_rule - Updated to use Rulesets API
  const DeleteSecurityRuleInputSchema = z.object({
    zone_name: z.string(),
    rule_id: z.string().describe('The rule ID within the ruleset'),
    ruleset_id: z.string().optional().describe('The ruleset ID (auto-detected if not provided)'),
  });

  const deleteSecurityRuleTool: Tool = {
    name: 'cloudflare-dns-mcp/delete_security_rule',
    description: 'Delete a firewall security rule using Rulesets API',
    inputSchema: zodToJsonSchema(DeleteSecurityRuleInputSchema) as any,
    outputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, deleted: { type: 'boolean' } },
      required: ['id', 'deleted'],
    } as any,
    annotations: { destructiveHint: true },
    handler: async (params: z.infer<typeof DeleteSecurityRuleInputSchema>) => {
      const { zone_name, rule_id, ruleset_id } = DeleteSecurityRuleInputSchema.parse(params);
      const zones = await client.get<Array<{ id: string; name: string }>>('/zones', { name: zone_name });
      if (zones.length === 0) throw new Error(`Zone ${zone_name} not found`);
      const zoneId = zones[0].id;

      // Find the ruleset containing this rule
      let targetRulesetId = ruleset_id;
      let targetRuleset: any;

      if (!targetRulesetId) {
        const rulesets = await client.get<any[]>(`/zones/${zoneId}/rulesets`);
        for (const rs of rulesets) {
          const fullRuleset = await client.get<any>(`/zones/${zoneId}/rulesets/${rs.id}`);
          if (fullRuleset.rules?.some((r: any) => r.id === rule_id)) {
            targetRulesetId = rs.id;
            targetRuleset = fullRuleset;
            break;
          }
        }
      } else {
        targetRuleset = await client.get<any>(`/zones/${zoneId}/rulesets/${targetRulesetId}`);
      }

      if (!targetRulesetId || !targetRuleset) {
        throw new Error(`Rule ${rule_id} not found in any ruleset`);
      }

      // Remove the rule from the ruleset
      const filteredRules = targetRuleset.rules.filter((r: any) => r.id !== rule_id);

      await client.put<any>(`/zones/${zoneId}/rulesets/${targetRulesetId}`, {
        rules: filteredRules,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              id: rule_id,
              deleted: true,
              ruleset_id: targetRulesetId,
            }, null, 2)
          }
        ]
      };
    },
  };

  return {
    tools: {
      'cloudflare-dns-mcp/list_waf_rules': listWafRulesTool,
      'cloudflare-dns-mcp/create_security_rule': createSecurityRuleTool,
      'cloudflare-dns-mcp/update_security_rule': updateSecurityRuleTool,
      'cloudflare-dns-mcp/delete_security_rule': deleteSecurityRuleTool,
    },
  };
}
