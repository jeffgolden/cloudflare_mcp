// src/tools/pages.ts
// Cloudflare Pages project, deployment, and domain management tools
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { CloudflareClient } from '../cloudflare-client.js';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

/**
 * Returns all Cloudflare Pages tools for MCP server registration
 */
export function getPagesTools(client: CloudflareClient): { tools: Record<string, Tool> } {

  // Helper to get account_id from param or environment
  const resolveAccountId = (accountId?: string): string => {
    const resolved = accountId || process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID;
    if (!resolved) {
      throw new Error('account_id parameter or CLOUDFLARE_ACCOUNT_ID/CF_ACCOUNT_ID environment variable is required');
    }
    return resolved;
  };

  // ────────────────────────────────────────────
  // list_pages_projects
  // ────────────────────────────────────────────
  const ListPagesProjectsInputSchema = z.object({
    account_id: z.string().optional().describe('Cloudflare account ID (uses CLOUDFLARE_ACCOUNT_ID env if not provided)'),
    page: z.number().optional().default(1).describe('Page number for pagination'),
    per_page: z.number().optional().default(20).describe('Results per page (max 100)'),
  });

  const listPagesProjectsTool: Tool = {
    name: 'cloudflare-dns-mcp/list_pages_projects',
    description: 'List all Cloudflare Pages projects in account',
    inputSchema: zodToJsonSchema(ListPagesProjectsInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { account_id, page, per_page } = ListPagesProjectsInputSchema.parse(params);
      const resolvedAccountId = resolveAccountId(account_id);

      const result = await client.get<any[]>(
        `/accounts/${resolvedAccountId}/pages/projects`,
        { page, per_page }
      );

      const response = {
        projects: result.map((p: any) => ({
          name: p.name,
          subdomain: p.subdomain,
          domains: p.domains || [],
          created_on: p.created_on,
          production_branch: p.production_branch,
          latest_deployment: p.latest_deployment ? {
            id: p.latest_deployment.id,
            environment: p.latest_deployment.environment,
            created_on: p.latest_deployment.created_on,
            status: p.latest_deployment.latest_stage?.status,
          } : null,
        })),
        count: result.length,
      };

      return {
        content: [{ type: "text", text: JSON.stringify(response, null, 2) }]
      };
    },
  };

  // ────────────────────────────────────────────
  // create_pages_project
  // ────────────────────────────────────────────
  const CreatePagesProjectInputSchema = z.object({
    account_id: z.string().optional(),
    name: z.string()
      .min(1)
      .max(63)
      .regex(/^[a-z0-9-]+$/, 'Project name must be lowercase alphanumeric with hyphens only'),
    production_branch: z.string().optional().default('main'),
    build_config: z.object({
      build_command: z.string().optional(),
      destination_dir: z.string().optional(),
      root_dir: z.string().optional(),
    }).optional(),
  });

  const createPagesProjectTool: Tool = {
    name: 'cloudflare-dns-mcp/create_pages_project',
    description: 'Create a new Cloudflare Pages project. Returns the project subdomain (e.g., project-name.pages.dev).',
    inputSchema: zodToJsonSchema(CreatePagesProjectInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { account_id, name, production_branch, build_config } = CreatePagesProjectInputSchema.parse(params);
      const resolvedAccountId = resolveAccountId(account_id);

      const body: any = {
        name,
        production_branch,
      };

      if (build_config) {
        body.build_config = build_config;
      }

      try {
        const result = await client.post<any>(
          `/accounts/${resolvedAccountId}/pages/projects`,
          body
        );

        const response = {
          success: true,
          project: {
            id: result.id,
            name: result.name,
            subdomain: result.subdomain,
            production_branch: result.production_branch,
            created_on: result.created_on,
          },
          message: `Project ${result.name} created. Access at https://${result.subdomain}`,
        };

        return {
          content: [{ type: "text", text: JSON.stringify(response, null, 2) }]
        };
      } catch (error: any) {
        const errorMessage = error.message || '';
        if (errorMessage.includes('1006') || errorMessage.toLowerCase().includes('already exists')) {
          throw new Error(`Project ${name} already exists`);
        }
        if (errorMessage.includes('1007') || errorMessage.toLowerCase().includes('invalid')) {
          throw new Error(`Invalid project name: ${name}. Must be lowercase alphanumeric with hyphens only.`);
        }
        throw error;
      }
    },
  };

  // ────────────────────────────────────────────
  // get_pages_project
  // ────────────────────────────────────────────
  const GetPagesProjectInputSchema = z.object({
    account_id: z.string().optional(),
    project_name: z.string().min(1),
  });

  const getPagesProjectTool: Tool = {
    name: 'cloudflare-dns-mcp/get_pages_project',
    description: 'Get detailed information about a specific Cloudflare Pages project',
    inputSchema: zodToJsonSchema(GetPagesProjectInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { account_id, project_name } = GetPagesProjectInputSchema.parse(params);
      const resolvedAccountId = resolveAccountId(account_id);

      try {
        const result = await client.get<any>(
          `/accounts/${resolvedAccountId}/pages/projects/${project_name}`
        );

        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }]
        };
      } catch (error: any) {
        if (error.message?.includes('not found') || error.message?.includes('1001')) {
          throw new Error(`Project ${project_name} not found`);
        }
        throw error;
      }
    },
  };

  // ────────────────────────────────────────────
  // delete_pages_project
  // ────────────────────────────────────────────
  const DeletePagesProjectInputSchema = z.object({
    account_id: z.string().optional(),
    project_name: z.string().min(1),
    confirm_deletion: z.boolean().describe('Must be true to confirm deletion'),
  });

  const deletePagesProjectTool: Tool = {
    name: 'cloudflare-dns-mcp/delete_pages_project',
    description: 'Delete a Cloudflare Pages project. WARNING: This permanently removes the project, all deployments, and custom domains. Requires confirm_deletion: true.',
    inputSchema: zodToJsonSchema(DeletePagesProjectInputSchema) as any,
    annotations: { destructiveHint: true } as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { account_id, project_name, confirm_deletion } = DeletePagesProjectInputSchema.parse(params);

      if (!confirm_deletion) {
        throw new Error('Must set confirm_deletion: true to delete a project. This action is irreversible.');
      }

      const resolvedAccountId = resolveAccountId(account_id);

      try {
        await client.delete<any>(
          `/accounts/${resolvedAccountId}/pages/projects/${project_name}`
        );

        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              success: true,
              message: `Project ${project_name} has been permanently deleted`,
            }, null, 2)
          }]
        };
      } catch (error: any) {
        if (error.message?.includes('not found')) {
          throw new Error(`Project ${project_name} not found`);
        }
        throw error;
      }
    },
  };

  // ────────────────────────────────────────────
  // create_pages_deployment
  // ────────────────────────────────────────────
  const CreatePagesDeploymentInputSchema = z.object({
    account_id: z.string().optional(),
    project_name: z.string().min(1),
    branch: z.string().optional().describe('Branch to deploy (defaults to production_branch)'),
    commit_hash: z.string().optional().describe('Specific commit to deploy'),
    commit_message: z.string().optional().describe('Deployment message'),
  });

  const createPagesDeploymentTool: Tool = {
    name: 'cloudflare-dns-mcp/create_pages_deployment',
    description: 'Trigger a new deployment for a Cloudflare Pages project. Returns deployment ID and URL.',
    inputSchema: zodToJsonSchema(CreatePagesDeploymentInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { account_id, project_name, branch, commit_hash, commit_message } = CreatePagesDeploymentInputSchema.parse(params);
      const resolvedAccountId = resolveAccountId(account_id);

      const body: any = {};
      if (branch) body.branch = branch;
      if (commit_hash) body.commit_hash = commit_hash;
      if (commit_message) body.commit_message = commit_message;

      try {
        const result = await client.post<any>(
          `/accounts/${resolvedAccountId}/pages/projects/${project_name}/deployments`,
          body
        );

        const response = {
          success: true,
          deployment: {
            id: result.id,
            url: result.url,
            environment: result.environment,
            created_on: result.created_on,
            stages: result.stages,
          },
          message: `Deployment triggered. Preview at ${result.url}`,
        };

        return {
          content: [{ type: "text", text: JSON.stringify(response, null, 2) }]
        };
      } catch (error: any) {
        const errorMessage = error.message || '';
        if (errorMessage.includes('not found')) {
          throw new Error(`Project ${project_name} not found`);
        }
        if (errorMessage.includes('repository') || errorMessage.includes('not connected')) {
          throw new Error('Repository not connected to this project. Connect a Git repository first.');
        }
        if (errorMessage.includes('already in progress') || errorMessage.includes('build')) {
          throw new Error('A deployment is already in progress. Wait for it to complete.');
        }
        throw error;
      }
    },
  };

  // ────────────────────────────────────────────
  // list_pages_deployments
  // ────────────────────────────────────────────
  const ListPagesDeploymentsInputSchema = z.object({
    account_id: z.string().optional(),
    project_name: z.string().min(1),
    environment: z.enum(['production', 'preview']).optional().describe('Filter by environment'),
    page: z.number().optional().default(1),
    per_page: z.number().optional().default(20),
  });

  const listPagesDeploymentsTool: Tool = {
    name: 'cloudflare-dns-mcp/list_pages_deployments',
    description: 'List all deployments for a Cloudflare Pages project',
    inputSchema: zodToJsonSchema(ListPagesDeploymentsInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { account_id, project_name, environment, page, per_page } = ListPagesDeploymentsInputSchema.parse(params);
      const resolvedAccountId = resolveAccountId(account_id);

      const query: any = { page, per_page };
      if (environment) query.env = environment;

      const result = await client.get<any[]>(
        `/accounts/${resolvedAccountId}/pages/projects/${project_name}/deployments`,
        query
      );

      const response = {
        deployments: result.map((d: any) => ({
          id: d.id,
          url: d.url,
          environment: d.environment,
          created_on: d.created_on,
          status: d.latest_stage?.status || 'unknown',
          branch: d.deployment_trigger?.metadata?.branch,
          commit_message: d.deployment_trigger?.metadata?.commit_message,
        })),
        count: result.length,
      };

      return {
        content: [{ type: "text", text: JSON.stringify(response, null, 2) }]
      };
    },
  };

  // ────────────────────────────────────────────
  // list_pages_domains
  // ────────────────────────────────────────────
  const ListPagesDomainsInputSchema = z.object({
    account_id: z.string().optional(),
    project_name: z.string().min(1),
  });

  const listPagesDomainsTool: Tool = {
    name: 'cloudflare-dns-mcp/list_pages_domains',
    description: 'List all custom domains for a Cloudflare Pages project',
    inputSchema: zodToJsonSchema(ListPagesDomainsInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { account_id, project_name } = ListPagesDomainsInputSchema.parse(params);
      const resolvedAccountId = resolveAccountId(account_id);

      const result = await client.get<any[]>(
        `/accounts/${resolvedAccountId}/pages/projects/${project_name}/domains`
      );

      const response = {
        domains: result.map((d: any) => ({
          id: d.id,
          name: d.name,
          status: d.status,
          validation_status: d.validation_data?.status,
          certificate_status: d.certificate?.status,
          created_on: d.created_on,
        })),
        count: result.length,
      };

      return {
        content: [{ type: "text", text: JSON.stringify(response, null, 2) }]
      };
    },
  };

  // ────────────────────────────────────────────
  // add_pages_domain
  // ────────────────────────────────────────────
  const AddPagesDomainInputSchema = z.object({
    account_id: z.string().optional(),
    project_name: z.string().min(1),
    domain_name: z.string()
      .min(1)
      .regex(/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/, 'Invalid domain name format'),
  });

  const addPagesDomainTool: Tool = {
    name: 'cloudflare-dns-mcp/add_pages_domain',
    description: 'Add a custom domain to a Cloudflare Pages project. Returns DNS validation instructions.',
    inputSchema: zodToJsonSchema(AddPagesDomainInputSchema) as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { account_id, project_name, domain_name } = AddPagesDomainInputSchema.parse(params);
      const resolvedAccountId = resolveAccountId(account_id);

      try {
        const result = await client.post<any>(
          `/accounts/${resolvedAccountId}/pages/projects/${project_name}/domains`,
          { name: domain_name }
        );

        const response = {
          success: true,
          domain: {
            id: result.id,
            name: result.name,
            status: result.status,
          },
          validation: result.validation_data ? {
            status: result.validation_data.status,
            method: result.validation_data.method,
            txt_name: result.validation_data.txt_name,
            txt_value: result.validation_data.txt_value,
            cname_target: result.validation_data.cname_target,
          } : null,
          message: `Domain ${domain_name} added. Create the required DNS records to verify ownership.`,
        };

        return {
          content: [{ type: "text", text: JSON.stringify(response, null, 2) }]
        };
      } catch (error: any) {
        const errorMessage = error.message || '';
        if (errorMessage.includes('already') || errorMessage.includes('in use')) {
          throw new Error(`Domain ${domain_name} is already in use`);
        }
        if (errorMessage.includes('invalid')) {
          throw new Error(`Invalid domain name: ${domain_name}`);
        }
        throw error;
      }
    },
  };

  // ────────────────────────────────────────────
  // delete_pages_domain
  // ────────────────────────────────────────────
  const DeletePagesDomainInputSchema = z.object({
    account_id: z.string().optional(),
    project_name: z.string().min(1),
    domain_name: z.string().min(1),
  });

  const deletePagesDomainTool: Tool = {
    name: 'cloudflare-dns-mcp/delete_pages_domain',
    description: 'Remove a custom domain from a Cloudflare Pages project. This also removes the SSL certificate.',
    inputSchema: zodToJsonSchema(DeletePagesDomainInputSchema) as any,
    annotations: { destructiveHint: true } as any,
    outputSchema: { type: 'object', additionalProperties: true } as any,
    handler: async (params: any) => {
      const { account_id, project_name, domain_name } = DeletePagesDomainInputSchema.parse(params);
      const resolvedAccountId = resolveAccountId(account_id);

      try {
        await client.delete<any>(
          `/accounts/${resolvedAccountId}/pages/projects/${project_name}/domains/${domain_name}`
        );

        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              success: true,
              message: `Domain ${domain_name} removed from project ${project_name}`,
            }, null, 2)
          }]
        };
      } catch (error: any) {
        if (error.message?.includes('not found')) {
          throw new Error(`Domain ${domain_name} not found on project ${project_name}`);
        }
        throw error;
      }
    },
  };

  // ────────────────────────────────────────────
  // Return all tools
  // ────────────────────────────────────────────
  return {
    tools: {
      'cloudflare-dns-mcp/list_pages_projects': listPagesProjectsTool,
      'cloudflare-dns-mcp/create_pages_project': createPagesProjectTool,
      'cloudflare-dns-mcp/get_pages_project': getPagesProjectTool,
      'cloudflare-dns-mcp/delete_pages_project': deletePagesProjectTool,
      'cloudflare-dns-mcp/create_pages_deployment': createPagesDeploymentTool,
      'cloudflare-dns-mcp/list_pages_deployments': listPagesDeploymentsTool,
      'cloudflare-dns-mcp/list_pages_domains': listPagesDomainsTool,
      'cloudflare-dns-mcp/add_pages_domain': addPagesDomainTool,
      'cloudflare-dns-mcp/delete_pages_domain': deletePagesDomainTool,
    },
  };
}
