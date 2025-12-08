# Epic: Cloudflare MCP Server Comprehensive Enhancement

**Document Version:** 1.0
**Created:** 2025-12-07
**Author:** Atlas (Principal Software Architect)
**Epic ID:** CFMCP-001
**Repository:** https://github.com/banjoey/cloudflare_mcp
**Original Fork:** https://github.com/jeffgolden/cloudflare_mcp

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [System Architecture](#system-architecture)
3. [User Stories](#user-stories)
4. [Technical Specifications](#technical-specifications)
5. [API Endpoint Mappings](#api-endpoint-mappings)
6. [Input/Output Schemas](#inputoutput-schemas)
7. [Test Plan](#test-plan)
8. [Implementation Checklist](#implementation-checklist)
9. [Acceptance Criteria](#acceptance-criteria)
10. [Risk Assessment](#risk-assessment)

---

## Executive Summary

### Project Overview

The Cloudflare MCP Server is a Model Context Protocol server that provides programmatic access to Cloudflare's API through standardized MCP tools. This epic extends the existing server with three critical capabilities: complete zone lifecycle management, Cloudflare Pages deployment and management, and Email Routing configuration.

**Current State:**
- Functional MCP server with DNS records, zone settings, SSL certificates, WAF rules, and cache management
- Missing: Zone creation/deletion, Cloudflare Pages integration, Email Routing functionality
- Test infrastructure exists but tests are placeholder files (0 bytes)

**Target State:**
- Complete zone lifecycle management (create/delete in addition to existing list/get/update)
- Full Cloudflare Pages support (projects, deployments, custom domains)
- Complete Email Routing management (enable, rules, destination addresses)
- Production-ready test coverage with unit and integration tests
- Comprehensive documentation with examples

### Success Metrics

| Metric | Current | Target | Measurement |
|--------|---------|--------|-------------|
| Tool Coverage | 70% | 100% | All documented Cloudflare API capabilities for DNS, Zones, Pages, Email |
| Test Coverage | 0% | 85%+ | Jest code coverage across all new tools |
| API Error Handling | Basic | Comprehensive | Detailed error messages with Cloudflare error codes |
| Documentation | Partial | Complete | JSDoc on all functions, README examples for all tools |

### Technical Stack

- **Runtime:** Node.js with TypeScript (strict mode)
- **MCP SDK:** @modelcontextprotocol/sdk v1.6.0
- **Validation:** Zod v3.21.4 with zod-to-json-schema
- **HTTP Client:** Axios v1.4.0
- **Testing:** Jest v29.6.2 with ts-jest, Nock for API mocking
- **Package Manager:** npm (existing), recommend migration to bun for performance

### Timeline Estimate

- **Phase 1 (Zone Management):** 2-3 days
- **Phase 2 (Cloudflare Pages):** 5-7 days
- **Phase 3 (Email Routing):** 4-5 days
- **Phase 4 (Testing & Documentation):** 3-4 days
- **Total:** 14-19 days (single developer, full-time)

### Resource Requirements

**Development Team:**
- 1x Senior TypeScript Developer (MCP protocol experience preferred)
- 1x QA Engineer (API testing experience)
- Access to Cloudflare account with appropriate API token permissions

**Infrastructure:**
- Cloudflare account with Pages and Email Routing enabled
- Test domains for integration testing (recommend 2-3 sandbox domains)
- CI/CD environment for automated testing

---

## System Architecture

### Current Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     MCP Client (Claude)                     │
└────────────────────────────┬────────────────────────────────┘
                             │ MCP Protocol (stdio)
┌────────────────────────────▼────────────────────────────────┐
│                  MCP Server (index.ts)                      │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Request Handlers:                                    │  │
│  │  - tools/list  → Returns all available tools         │  │
│  │  - tools/call  → Executes tool with validation      │  │
│  └──────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
┌───────▼────────┐  ┌───────▼────────┐  ┌───────▼────────┐
│  Tool Modules  │  │  Tool Modules  │  │  Tool Modules  │
│                │  │                │  │                │
│ dns-records.ts │  │ security.ts    │  │ ssl-certs.ts   │
│ - list         │  │ - WAF rules    │  │ - list certs   │
│ - create       │  │ - firewall     │  │ - get cert     │
│ - update       │  │                │  │                │
│ - delete       │  │ redirects.ts   │  │ analytics.ts   │
│                │  │ - page rules   │  │ - zone stats   │
│ zone-mgmt.ts   │  │                │  │                │
│ - list zones   │  │ echo.ts        │  │                │
│ - get settings │  │ - test tool    │  │                │
│ - update       │  │                │  │                │
│ - purge cache  │  │                │  │                │
└────────┬───────┘  └────────┬───────┘  └────────┬───────┘
         │                   │                   │
         └───────────────────┼───────────────────┘
                             │
                   ┌─────────▼──────────┐
                   │ CloudflareClient   │
                   │ (axios wrapper)    │
                   │                    │
                   │ - get()            │
                   │ - post()           │
                   │ - put()            │
                   │ - patch()          │
                   │ - delete()         │
                   │ - Error handling   │
                   └─────────┬──────────┘
                             │
                   ┌─────────▼──────────┐
                   │  Cloudflare API    │
                   │  api.cloudflare.   │
                   │  com/client/v4     │
                   └────────────────────┘
```

### Enhanced Architecture (Post-Epic)

The architecture remains identical in structure but expands horizontally with three new tool modules:

**New Tool Modules:**
1. **zone-management.ts (Enhanced)** - Add `create_zone` and `delete_zone` tools
2. **pages.ts (New)** - 9 new tools for Pages project/deployment/domain management
3. **email-routing.ts (New)** - 8 new tools for Email Routing configuration

### Tool Pattern Architecture

Every tool in the system follows this standardized pattern:

```typescript
// 1. Define Zod input schema
const ToolInputSchema = z.object({
  required_param: z.string(),
  optional_param: z.boolean().optional().default(false),
});

// 2. Define tool object
const toolDefinition: Tool = {
  name: 'cloudflare-dns-mcp/tool_name',
  description: 'Clear description of what the tool does',
  inputSchema: zodToJsonSchema(ToolInputSchema) as any,
  outputSchema: { type: 'object', additionalProperties: true } as any,
  handler: async (params: z.infer<typeof ToolInputSchema>) => {
    // 3. Parse and validate input
    const validated = ToolInputSchema.parse(params);

    // 4. Call CloudflareClient
    const result = await client.get('/api/path', validated);

    // 5. Return MCP-formatted response
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2)
        }
      ]
    };
  },
};
```

**Key Architectural Principles:**
- **Validation-First:** All inputs validated via Zod before API calls
- **Error Propagation:** CloudflareClient handles API errors uniformly
- **Consistent Responses:** All tools return MCP-formatted `{ content: [...] }` structure
- **Type Safety:** TypeScript strict mode enforced throughout
- **Naming Convention:** All tools prefixed with `cloudflare-dns-mcp/`

### Data Flow Diagrams

#### Zone Creation Flow
```
User → MCP Client → create_zone tool
                        ↓ validate input (Zod)
                        ↓ POST /zones
                   CloudflareClient
                        ↓ check API response
                        ↓ return zone object
                   Format MCP response
                        ↓
User ← MCP Client ← { content: [{ type: "text", text: "..." }] }
```

#### Pages Deployment Flow
```
User → MCP Client → create_pages_deployment tool
                        ↓ validate account_id, project_name
                        ↓ POST /accounts/{id}/pages/projects/{name}/deployments
                   CloudflareClient
                        ↓ handle async deployment start
                        ↓ return deployment object with status
                   Format MCP response
                        ↓
User ← MCP Client ← Deployment ID + status tracking URL
```

#### Email Routing Setup Flow
```
User → MCP Client → enable_email_routing tool
                        ↓ validate zone_name
                        ↓ GET /zones (lookup zone_id)
                        ↓ POST /zones/{id}/email/routing/dns
                   CloudflareClient
                        ↓ CF creates MX records automatically
                        ↓ return routing settings
                   Format MCP response
                        ↓
User ← MCP Client ← Routing status + MX record details
```

### Technology Decisions

#### Why Zod for Validation?
- **Runtime type safety:** Validates actual data at runtime, not just compile time
- **Automatic JSON Schema generation:** `zod-to-json-schema` creates MCP-compatible inputSchema
- **Developer experience:** Clear error messages for invalid inputs
- **Composability:** Schemas can extend/compose for related tools

#### Why Axios over Fetch?
- **Existing codebase consistency:** Already used throughout the project
- **Interceptor support:** Easier to add request/response logging
- **Automatic JSON parsing:** Reduces boilerplate
- **Better error handling:** Distinguishes network errors from HTTP errors

#### Why Jest over Vitest?
- **Existing setup:** Project already uses Jest with ts-jest
- **Nock integration:** Excellent HTTP mocking for Cloudflare API tests
- **Mature ecosystem:** Well-documented patterns for MCP server testing

### Infrastructure Requirements

**Environment Variables:**
```bash
# Existing
CLOUDFLARE_API_TOKEN=<token>          # Must have appropriate permissions
CLOUDFLARE_API_BASE_URL=<optional>    # Defaults to https://api.cloudflare.com/client/v4

# New (Required for Pages/Email)
CLOUDFLARE_ACCOUNT_ID=<account_id>    # Required for Pages operations
```

**API Token Permissions Required:**

| Feature | Required Permissions |
|---------|---------------------|
| Zone Management | Zone:Read, Zone:Edit |
| DNS Records | Zone:Read, DNS:Edit |
| Pages | Pages:Read, Pages:Write |
| Email Routing | Email Routing Rules:Read, Email Routing Rules:Write |
| SSL/TLS | SSL and Certificates:Read |

**Deployment Considerations:**
- **Cloudflare Pages deployments** are asynchronous - tools return deployment ID for status polling
- **Email Routing** requires domain DNS to be managed by Cloudflare (full zone setup)
- **Zone creation** requires account-level permissions, not just zone-level

---

## User Stories

### Epic-Level User Stories

**US-001: Complete Zone Lifecycle Management**
```
As a DevOps engineer
I want to programmatically create and delete Cloudflare zones
So that I can automate complete domain lifecycle management from provisioning to teardown
```

**Acceptance Criteria:**
- Can create new zones via MCP tool with domain name and account
- Can delete existing zones via MCP tool with zone identifier
- Proper error handling for duplicate zones, invalid domains, permission errors
- Zone creation returns nameserver information for DNS delegation

---

**US-002: Cloudflare Pages Deployment Management**
```
As a frontend developer
I want to manage Cloudflare Pages projects and deployments through AI assistants
So that I can deploy and configure sites using natural language commands
```

**Acceptance Criteria:**
- Can list all Pages projects in my account
- Can create new Pages projects with build configuration
- Can trigger deployments and check their status
- Can manage custom domains on Pages projects
- Can delete projects when no longer needed

---

**US-003: Email Routing Configuration**
```
As a site administrator
I want to configure email forwarding for my domain through MCP tools
So that I can manage professional email without a full email server
```

**Acceptance Criteria:**
- Can enable email routing on a Cloudflare-managed zone
- Can create forwarding rules with pattern matching
- Can manage destination email addresses (with verification)
- Can list and update existing routing rules
- Can disable/delete routing rules when no longer needed

---

### Feature-Level User Stories

#### Zone Management Stories

**US-101: Create Cloudflare Zone**
```
As a DevOps engineer
I want to add a new domain to Cloudflare
So that I can start managing DNS and other services for that domain

Acceptance Criteria:
- Accepts domain name (e.g., "example.com")
- Optionally accepts zone type (full, partial, secondary)
- Returns zone ID and nameservers for delegation
- Validates domain name format before API call
- Handles errors: duplicate zone, invalid domain, account quota exceeded
```

**US-102: Delete Cloudflare Zone**
```
As a DevOps engineer
I want to remove a domain from Cloudflare
So that I can clean up unused zones and reduce costs

Acceptance Criteria:
- Accepts zone_id or zone_name as identifier
- Confirms zone exists before deletion attempt
- Returns success confirmation with deleted zone ID
- Handles errors: zone not found, insufficient permissions, zone has dependencies
- Provides clear warning that this is a destructive operation
```

---

#### Cloudflare Pages Stories

**US-201: List Pages Projects**
```
As a frontend developer
I want to view all my Cloudflare Pages projects
So that I can see what sites are currently deployed

Acceptance Criteria:
- Lists all projects in the specified account
- Shows project name, production URL, latest deployment status
- Supports pagination for accounts with many projects
- Returns empty array if no projects exist
```

**US-202: Create Pages Project**
```
As a frontend developer
I want to create a new Cloudflare Pages project
So that I can deploy a new website

Acceptance Criteria:
- Accepts project name and production branch
- Optionally accepts build configuration (build command, output directory)
- Validates project name (lowercase, alphanumeric, hyphens only)
- Returns project details with pages.dev URL
- Handles errors: duplicate project name, invalid configuration
```

**US-203: Get Pages Project Details**
```
As a frontend developer
I want to view detailed information about a specific Pages project
So that I can understand its current configuration and deployment status

Acceptance Criteria:
- Accepts account_id and project_name
- Returns full project configuration including build settings
- Shows latest production and preview deployments
- Includes custom domain information if configured
```

**US-204: Delete Pages Project**
```
As a frontend developer
I want to delete a Cloudflare Pages project
So that I can remove sites that are no longer needed

Acceptance Criteria:
- Accepts account_id and project_name
- Confirms project exists before deletion
- Warns that this deletes all deployments and domains
- Returns success confirmation
- Handles errors: project not found, active deployments warning
```

**US-205: Create Pages Deployment**
```
As a frontend developer
I want to trigger a new deployment for my Pages project
So that I can publish the latest version of my site

Acceptance Criteria:
- Accepts account_id, project_name, and branch
- Optionally accepts commit hash or deployment message
- Returns deployment ID and URL to monitor progress
- Handles errors: project not found, repository not connected, build already in progress
```

**US-206: List Pages Deployments**
```
As a frontend developer
I want to view all deployments for a Pages project
So that I can see deployment history and status

Acceptance Criteria:
- Lists deployments with status (success, failure, in_progress)
- Shows deployment timestamp, commit info, and deployment URL
- Supports filtering by environment (production, preview)
- Supports pagination for projects with many deployments
```

**US-207: List Pages Domains**
```
As a frontend developer
I want to view all custom domains configured for my Pages project
So that I can see what domains are pointing to my site

Acceptance Criteria:
- Lists all domains for specified project
- Shows domain validation status (pending, active, error)
- Includes SSL certificate status
- Returns empty array if no custom domains configured
```

**US-208: Add Pages Domain**
```
As a frontend developer
I want to add a custom domain to my Pages project
So that my site is accessible at my branded domain

Acceptance Criteria:
- Accepts account_id, project_name, and domain_name
- Validates domain format
- Returns domain configuration with DNS validation requirements
- Handles errors: domain already in use, invalid domain, SSL provisioning issues
```

**US-209: Delete Pages Domain**
```
As a frontend developer
I want to remove a custom domain from my Pages project
So that I can stop serving my site from that domain

Acceptance Criteria:
- Accepts account_id, project_name, domain_name
- Confirms domain exists before deletion
- Returns success confirmation
- Handles errors: domain not found, domain not associated with project
```

---

#### Email Routing Stories

**US-301: Enable Email Routing**
```
As a site administrator
I want to enable email routing on my domain
So that I can start receiving and forwarding emails

Acceptance Criteria:
- Accepts zone_name
- Creates required MX and TXT DNS records automatically
- Returns routing configuration with record details
- Handles errors: zone not found, DNS already has MX records (conflict), zone not on Cloudflare DNS
```

**US-302: Get Email Routing Settings**
```
As a site administrator
I want to view current email routing configuration
So that I can understand what rules are active

Acceptance Criteria:
- Accepts zone_name
- Returns enabled status, routing rules count, and configuration
- Shows whether email routing is active or disabled
- Returns clear message if email routing not yet enabled
```

**US-303: List Email Routing Rules**
```
As a site administrator
I want to view all email routing rules for my domain
So that I can see what email forwarding is configured

Acceptance Criteria:
- Lists all routing rules with matchers and actions
- Shows enabled/disabled status for each rule
- Includes rule priority (order of evaluation)
- Supports pagination for domains with many rules
```

**US-304: Create Email Routing Rule**
```
As a site administrator
I want to create a new email forwarding rule
So that I can route incoming emails to specific destinations

Acceptance Criteria:
- Accepts matchers (e.g., "all", or specific addresses/patterns)
- Accepts actions (forward, drop, worker)
- Accepts priority (optional, determines rule order)
- Validates destination addresses are verified
- Returns created rule with rule_id
- Handles errors: invalid matcher syntax, unverified destination, rule limit exceeded
```

**US-305: Update Email Routing Rule**
```
As a site administrator
I want to modify an existing email routing rule
So that I can change forwarding behavior without recreating rules

Acceptance Criteria:
- Accepts zone_name, rule_id, and updated fields
- Allows changing matchers, actions, enabled status, priority
- Returns updated rule configuration
- Handles errors: rule not found, invalid updates
```

**US-306: Delete Email Routing Rule**
```
As a site administrator
I want to delete an email routing rule
So that I can remove forwarding that's no longer needed

Acceptance Criteria:
- Accepts zone_name and rule_id
- Confirms rule exists before deletion
- Returns success confirmation
- Handles errors: rule not found, rule is default rule (cannot delete)
```

**US-307: List Destination Addresses**
```
As a site administrator
I want to view all verified destination email addresses
So that I can see what addresses are available for routing rules

Acceptance Criteria:
- Lists all destination addresses for the account
- Shows verification status (pending, verified, failed)
- Includes verification timestamp
- Shows which addresses are used in active rules
```

**US-308: Create Destination Address**
```
As a site administrator
I want to add a new destination email address
So that I can forward emails to that address

Acceptance Criteria:
- Accepts email address
- Sends verification email to that address
- Returns address object with pending verification status
- Provides instructions for verifying the address
- Handles errors: invalid email format, address already exists, verification email sending failed
```

---

## Technical Specifications

### Zone Management Enhancements

**File:** `src/tools/zone-management.ts` (existing file, add tools)

#### Tool: `create_zone`

**Purpose:** Create a new zone (domain) in Cloudflare account

**API Endpoint:** `POST /zones`

**Input Parameters:**
```typescript
{
  name: string;              // Domain name (e.g., "example.com")
  account_id: string;        // Cloudflare account ID
  type?: string;             // Optional: "full" (default), "partial", "secondary"
  jump_start?: boolean;      // Optional: Auto-fetch DNS records from current provider
}
```

**Cloudflare API Request Body:**
```json
{
  "account": {
    "id": "account_id_here"
  },
  "name": "example.com",
  "type": "full",
  "jump_start": false
}
```

**Response Schema:**
```typescript
{
  id: string;                 // Zone identifier
  name: string;               // Domain name
  status: string;             // "pending", "active", "moved"
  name_servers: string[];     // Cloudflare nameservers to point to
  created_on: string;         // ISO timestamp
  account: {
    id: string;
    name: string;
  };
}
```

**Implementation Requirements:**
- Validate domain name format (basic regex: `^[a-z0-9.-]+$`)
- Require `CLOUDFLARE_ACCOUNT_ID` environment variable if `account_id` not provided
- Handle Cloudflare errors: 1000 (duplicate zone), 1001 (invalid domain), 9103 (account quota)
- Return nameservers prominently for DNS delegation
- Mark as potentially destructive operation (creates billable resource)

**Error Handling:**
```typescript
// Common errors to handle:
// - Domain already exists in Cloudflare
// - Invalid domain name format
// - Account does not exist or insufficient permissions
// - Account zone quota exceeded
// - Domain is a subdomain (only root domains can be zones)
```

---

#### Tool: `delete_zone`

**Purpose:** Delete a zone (domain) from Cloudflare account

**API Endpoint:** `DELETE /zones/{zone_id}`

**Input Parameters:**
```typescript
{
  zone_id?: string;          // Zone identifier (if known)
  zone_name?: string;        // Zone name (will lookup zone_id)
}
```
*Note: Must provide either `zone_id` or `zone_name`*

**Response Schema:**
```typescript
{
  id: string;                // Deleted zone identifier
  success: boolean;          // Deletion success status
}
```

**Implementation Requirements:**
- If `zone_name` provided, first call `GET /zones?name={zone_name}` to get zone_id
- Validate zone exists before deletion attempt
- Mark with `annotations: { destructiveHint: true }`
- Return clear confirmation message
- Handle Cloudflare errors: 1003 (zone not found), 1004 (zone has dependencies)

**Error Handling:**
```typescript
// Common errors to handle:
// - Zone not found
// - Zone has active services (Pages, Workers, etc.) that must be deleted first
// - Insufficient permissions to delete zone
// - Zone is locked (e.g., during migration)
```

**Safety Considerations:**
- This is a DESTRUCTIVE operation that removes all DNS records, SSL certificates, and configurations
- Consider adding a confirmation parameter: `confirm_deletion: boolean` (must be true)
- Log deletion attempts for audit trail

---

### Cloudflare Pages Implementation

**File:** `src/tools/pages.ts` (new file)

**Module Structure:**
```typescript
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { CloudflareClient } from '../cloudflare-client.js';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

export function getPagesTools(client: CloudflareClient): {
  tools: Record<string, Tool>
}
```

#### Tool: `list_pages_projects`

**Purpose:** List all Cloudflare Pages projects in account

**API Endpoint:** `GET /accounts/{account_id}/pages/projects`

**Input Parameters:**
```typescript
{
  account_id?: string;       // Optional, uses CLOUDFLARE_ACCOUNT_ID env if not provided
  page?: number;             // Optional pagination (default: 1)
  per_page?: number;         // Optional results per page (default: 20, max: 100)
}
```

**Response Schema:**
```typescript
{
  projects: Array<{
    id: string;
    name: string;
    subdomain: string;        // e.g., "project-name.pages.dev"
    domains: string[];        // Custom domains
    created_on: string;
    production_branch: string;
    latest_deployment: {
      id: string;
      environment: string;    // "production" | "preview"
      created_on: string;
      deployment_trigger: {
        type: string;         // "ad_hoc" | "webhook" | "scheduled"
      };
      stages: Array<{
        name: string;         // "build" | "deploy"
        status: string;       // "success" | "failure" | "active"
      }>;
    };
  }>;
  pagination: {
    page: number;
    per_page: number;
    total_count: number;
  };
}
```

**Implementation Requirements:**
- Read `CLOUDFLARE_ACCOUNT_ID` from environment if `account_id` not provided
- Support pagination parameters
- Return formatted project list with key information
- Handle empty result (no projects)

---

#### Tool: `create_pages_project`

**Purpose:** Create a new Cloudflare Pages project

**API Endpoint:** `POST /accounts/{account_id}/pages/projects`

**Input Parameters:**
```typescript
{
  account_id?: string;
  name: string;                    // Project name (lowercase, alphanumeric, hyphens)
  production_branch?: string;      // Default: "main"
  build_config?: {
    build_command?: string;        // e.g., "npm run build"
    destination_dir?: string;      // e.g., "dist" or "build"
    root_dir?: string;             // e.g., "/" (project root)
  };
}
```

**Cloudflare API Request Body:**
```json
{
  "name": "my-site",
  "production_branch": "main",
  "build_config": {
    "build_command": "npm run build",
    "destination_dir": "dist",
    "root_dir": "/"
  }
}
```

**Response Schema:**
```typescript
{
  id: string;
  name: string;
  subdomain: string;               // "my-site.pages.dev"
  production_branch: string;
  build_config: object;
  created_on: string;
  deployment_configs: {
    production: object;
    preview: object;
  };
}
```

**Implementation Requirements:**
- Validate project name: `/^[a-z0-9-]+$/` (lowercase, alphanumeric, hyphens only)
- Project name length: 1-63 characters
- Default production_branch to "main" if not provided
- Build config is optional (can create project without it and configure later)
- Handle errors: 1006 (duplicate project name), 1007 (invalid project name)

**Validation Logic:**
```typescript
const ProjectNameSchema = z.string()
  .min(1)
  .max(63)
  .regex(/^[a-z0-9-]+$/, "Project name must be lowercase alphanumeric with hyphens only");
```

---

#### Tool: `get_pages_project`

**Purpose:** Get detailed information about a specific Pages project

**API Endpoint:** `GET /accounts/{account_id}/pages/projects/{project_name}`

**Input Parameters:**
```typescript
{
  account_id?: string;
  project_name: string;
}
```

**Response Schema:**
```typescript
{
  id: string;
  name: string;
  subdomain: string;
  domains: Array<{
    name: string;
    status: string;          // "active" | "pending" | "error"
  }>;
  source: {                  // Repository configuration
    type: string;            // "github" | "gitlab"
    config: {
      owner: string;
      repo_name: string;
      production_branch: string;
      pr_comments_enabled: boolean;
    };
  };
  build_config: object;
  deployment_configs: {
    production: {
      environment_variables: Record<string, string>;
      compatibility_date: string;
    };
    preview: object;
  };
  latest_deployment: object;
  created_on: string;
}
```

**Implementation Requirements:**
- Return complete project configuration including build settings
- Include latest deployment status
- Show all custom domains with their status
- Handle error: project not found

---

#### Tool: `delete_pages_project`

**Purpose:** Delete a Cloudflare Pages project

**API Endpoint:** `DELETE /accounts/{account_id}/pages/projects/{project_name}`

**Input Parameters:**
```typescript
{
  account_id?: string;
  project_name: string;
  confirm_deletion?: boolean;    // Safety parameter, must be true
}
```

**Response Schema:**
```typescript
{
  success: boolean;
  id: string;                    // Deleted project ID
  message: string;               // Confirmation message
}
```

**Implementation Requirements:**
- Require `confirm_deletion: true` for safety
- Mark with `annotations: { destructiveHint: true }`
- Delete all deployments and custom domains with the project
- Return clear confirmation
- Handle error: project not found, active deployments (warn user)

---

#### Tool: `create_pages_deployment`

**Purpose:** Trigger a new deployment for a Pages project

**API Endpoint:** `POST /accounts/{account_id}/pages/projects/{project_name}/deployments`

**Input Parameters:**
```typescript
{
  account_id?: string;
  project_name: string;
  branch?: string;               // Optional, defaults to production_branch
  commit_hash?: string;          // Optional specific commit
  commit_message?: string;       // Optional deployment message
}
```

**Cloudflare API Request Body:**
```json
{
  "branch": "main",
  "commit_hash": "abc123",
  "commit_message": "Deploy v2.0"
}
```

**Response Schema:**
```typescript
{
  id: string;                    // Deployment ID
  url: string;                   // Deployment URL (e.g., abc123.my-site.pages.dev)
  environment: string;           // "production" | "preview"
  created_on: string;
  stages: Array<{
    name: string;
    status: string;              // "active" | "success" | "failure"
    started_on: string;
    ended_on: string | null;
  }>;
  build_config: object;
  source: {
    type: string;
    config: object;
  };
  deployment_trigger: {
    type: string;                // "ad_hoc" (manual), "webhook", "scheduled"
    metadata: {
      branch: string;
      commit_hash: string;
      commit_message: string;
    };
  };
}
```

**Implementation Requirements:**
- Deployment is asynchronous - return deployment ID for status polling
- Default branch to project's production_branch if not specified
- Require repository to be connected (cannot deploy without Git integration)
- Handle errors: project not found, repository not connected, build already in progress
- Return deployment URL for immediate preview access

**Important Notes:**
- This endpoint creates a deployment from the connected Git repository
- For direct file uploads (without Git), would need different endpoint (not in current scope)
- Deployment progress can be monitored via `get_pages_deployment` tool (US-206)

---

#### Tool: `list_pages_deployments`

**Purpose:** List all deployments for a Pages project

**API Endpoint:** `GET /accounts/{account_id}/pages/projects/{project_name}/deployments`

**Input Parameters:**
```typescript
{
  account_id?: string;
  project_name: string;
  environment?: string;          // Optional filter: "production" | "preview"
  page?: number;
  per_page?: number;
}
```

**Response Schema:**
```typescript
{
  deployments: Array<{
    id: string;
    url: string;
    environment: string;
    created_on: string;
    stages: Array<{
      name: string;
      status: string;
      started_on: string;
      ended_on: string | null;
    }>;
    deployment_trigger: {
      type: string;
      metadata: {
        branch: string;
        commit_hash: string;
        commit_message: string;
      };
    };
  }>;
  pagination: object;
}
```

**Implementation Requirements:**
- Support filtering by environment (production vs preview)
- Support pagination for projects with many deployments
- Return deployments in reverse chronological order (newest first)
- Include deployment status for quick overview

---

#### Tool: `list_pages_domains`

**Purpose:** List all custom domains for a Pages project

**API Endpoint:** `GET /accounts/{account_id}/pages/projects/{project_name}/domains`

**Input Parameters:**
```typescript
{
  account_id?: string;
  project_name: string;
}
```

**Response Schema:**
```typescript
{
  domains: Array<{
    id: string;
    name: string;                // e.g., "www.example.com"
    status: string;              // "active" | "pending" | "error"
    validation_data: {
      status: string;
      method: string;            // "txt" | "cname"
      txt_name?: string;
      txt_value?: string;
      cname_target?: string;
    };
    certificate: {
      status: string;            // "active" | "pending_issuance" | "error"
      issued_on: string;
      expires_on: string;
    };
    created_on: string;
  }>;
}
```

**Implementation Requirements:**
- Return all domains with validation and SSL status
- Include DNS validation details for pending domains
- Show certificate expiration dates
- Return empty array if no custom domains configured

---

#### Tool: `add_pages_domain`

**Purpose:** Add a custom domain to a Pages project

**API Endpoint:** `POST /accounts/{account_id}/pages/projects/{project_name}/domains`

**Input Parameters:**
```typescript
{
  account_id?: string;
  project_name: string;
  domain_name: string;           // e.g., "www.example.com"
}
```

**Cloudflare API Request Body:**
```json
{
  "name": "www.example.com"
}
```

**Response Schema:**
```typescript
{
  id: string;
  name: string;
  status: string;                // "pending" initially
  validation_data: {
    status: string;              // "pending"
    method: string;              // "txt" or "cname"
    txt_name?: string;           // e.g., "_cf-custom-hostname.www.example.com"
    txt_value?: string;          // e.g., "abc123..."
    cname_target?: string;       // e.g., "my-site.pages.dev"
  };
  created_on: string;
}
```

**Implementation Requirements:**
- Validate domain name format
- Return DNS validation instructions (TXT or CNAME records to create)
- SSL certificate will be provisioned automatically after validation
- Handle errors: domain already in use, invalid domain format, SSL provisioning failure
- Support both apex domains and subdomains

**DNS Validation:**
- User must create the returned TXT or CNAME record
- Cloudflare will verify ownership and activate domain
- Can check status via `list_pages_domains` tool

---

#### Tool: `delete_pages_domain`

**Purpose:** Remove a custom domain from a Pages project

**API Endpoint:** `DELETE /accounts/{account_id}/pages/projects/{project_name}/domains/{domain_name}`

**Input Parameters:**
```typescript
{
  account_id?: string;
  project_name: string;
  domain_name: string;
}
```

**Response Schema:**
```typescript
{
  success: boolean;
  id: string;
  message: string;
}
```

**Implementation Requirements:**
- Remove domain and its SSL certificate
- Return clear confirmation
- Handle errors: domain not found, domain not associated with this project
- Mark as potentially destructive (removes SSL cert)

---

### Email Routing Implementation

**File:** `src/tools/email-routing.ts` (new file)

**Module Structure:**
```typescript
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { CloudflareClient } from '../cloudflare-client.js';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

export function getEmailRoutingTools(client: CloudflareClient): {
  tools: Record<string, Tool>
}
```

#### Tool: `enable_email_routing`

**Purpose:** Enable email routing on a zone (creates MX records automatically)

**API Endpoint:** `POST /zones/{zone_id}/email/routing/dns`

**Input Parameters:**
```typescript
{
  zone_name: string;             // Domain name
}
```

**Cloudflare API Request Body:**
```json
{}
```
*Note: This endpoint takes no body parameters*

**Response Schema:**
```typescript
{
  enabled: boolean;              // Email routing enabled status
  tag: string;                   // Routing configuration tag
  name: string;                  // Zone name
  created: string;               // ISO timestamp
  modified: string;
  dns_records: Array<{           // Auto-created DNS records
    type: string;                // "MX" | "TXT"
    name: string;
    content: string;
    priority?: number;           // For MX records
    ttl: number;
  }>;
}
```

**Implementation Requirements:**
- Lookup zone_id from zone_name via `GET /zones?name={zone_name}`
- Automatically creates required MX and TXT records
- Validate that zone is using Cloudflare nameservers (full DNS management)
- Handle errors: zone not found, DNS already has conflicting MX records, zone not on Cloudflare DNS
- Return created DNS records for user visibility

**DNS Records Created:**
Cloudflare typically creates:
- MX records pointing to `route1.mx.cloudflare.net` (priority 10)
- MX records pointing to `route2.mx.cloudflare.net` (priority 10)
- TXT record for SPF: `v=spf1 include:_spf.mx.cloudflare.net ~all`

**Error Handling:**
```typescript
// Common errors:
// - Zone has existing MX records (must be removed first)
// - Zone is not using Cloudflare nameservers
// - Email routing already enabled
// - Zone not found or insufficient permissions
```

---

#### Tool: `get_email_routing_settings`

**Purpose:** Get current email routing configuration for a zone

**API Endpoint:** `GET /zones/{zone_id}/email/routing`

**Input Parameters:**
```typescript
{
  zone_name: string;
}
```

**Response Schema:**
```typescript
{
  enabled: boolean;
  tag: string;
  name: string;
  created: string;
  modified: string;
  skip_wizard: boolean;
  status: string;               // "enabled" | "disabled"
}
```

**Implementation Requirements:**
- Lookup zone_id from zone_name
- Return current routing configuration
- Show enabled/disabled status clearly
- If email routing not enabled, return helpful message indicating setup required

---

#### Tool: `list_email_routing_rules`

**Purpose:** List all email routing rules for a zone

**API Endpoint:** `GET /zones/{zone_id}/email/routing/rules`

**Input Parameters:**
```typescript
{
  zone_name: string;
  enabled?: boolean;             // Optional filter: only enabled/disabled rules
  page?: number;
  per_page?: number;             // Default: 20, max: 50
}
```

**Response Schema:**
```typescript
{
  rules: Array<{
    id: string;                  // Rule identifier
    tag: string;                 // Reference tag
    name: string;                // Rule name
    enabled: boolean;
    priority: number;            // Lower number = higher priority
    matchers: Array<{
      type: string;              // "all" | "literal" | "regex"
      field: string;             // "to" | "from" | "subject"
      value?: string;            // For literal/regex matchers
    }>;
    actions: Array<{
      type: string;              // "forward" | "worker" | "drop"
      value?: string[];          // Destination addresses for "forward"
    }>;
  }>;
  pagination: {
    page: number;
    per_page: number;
    count: number;
    total_count: number;
  };
}
```

**Implementation Requirements:**
- Support filtering by enabled status
- Support pagination
- Return rules ordered by priority (lowest first)
- Show matchers and actions clearly
- Handle case where no rules exist (return empty array)

---

#### Tool: `create_email_routing_rule`

**Purpose:** Create a new email routing rule

**API Endpoint:** `POST /zones/{zone_id}/email/routing/rules`

**Input Parameters:**
```typescript
{
  zone_name: string;
  name: string;                  // Rule name (for reference)
  enabled?: boolean;             // Default: true
  priority?: number;             // Optional, Cloudflare assigns if not provided
  matchers: Array<{
    type: "all" | "literal" | "regex";
    field?: "to" | "from" | "subject";  // Required for literal/regex
    value?: string;                      // Required for literal/regex
  }>;
  actions: Array<{
    type: "forward" | "worker" | "drop";
    value?: string[];            // Required for "forward" (destination addresses)
  }>;
}
```

**Cloudflare API Request Body Example:**
```json
{
  "name": "Forward sales emails",
  "enabled": true,
  "priority": 1,
  "matchers": [
    {
      "type": "literal",
      "field": "to",
      "value": "sales@example.com"
    }
  ],
  "actions": [
    {
      "type": "forward",
      "value": ["team@company.com"]
    }
  ]
}
```

**Response Schema:**
```typescript
{
  id: string;
  tag: string;
  name: string;
  enabled: boolean;
  priority: number;
  matchers: Array<object>;
  actions: Array<object>;
}
```

**Implementation Requirements:**
- Validate that destination addresses in "forward" actions are verified (call `list_destination_addresses` to check)
- Support multiple matcher types:
  - `"all"`: Matches all emails (no field/value needed)
  - `"literal"`: Exact match on field (e.g., to="sales@example.com")
  - `"regex"`: Regex pattern match (e.g., to=".*@sales.example.com")
- Support multiple action types:
  - `"forward"`: Forward to destination address(es)
  - `"drop"`: Silently discard email
  - `"worker"`: Route to Cloudflare Worker (requires worker configuration)
- Default enabled to true
- Handle errors: unverified destination, invalid regex, matcher syntax error

**Validation Logic:**
```typescript
const MatcherSchema = z.object({
  type: z.enum(["all", "literal", "regex"]),
  field: z.enum(["to", "from", "subject"]).optional(),
  value: z.string().optional(),
}).refine(data => {
  // "all" matcher requires no field/value
  if (data.type === "all") return !data.field && !data.value;
  // "literal" and "regex" require both field and value
  return data.field && data.value;
}, {
  message: "literal/regex matchers require field and value; all matcher requires neither"
});

const ActionSchema = z.object({
  type: z.enum(["forward", "worker", "drop"]),
  value: z.array(z.string().email()).optional(),
}).refine(data => {
  // "forward" requires value (destination addresses)
  if (data.type === "forward") return data.value && data.value.length > 0;
  // "drop" requires no value
  return true;
}, {
  message: "forward action requires destination addresses"
});
```

---

#### Tool: `update_email_routing_rule`

**Purpose:** Update an existing email routing rule

**API Endpoint:** `PUT /zones/{zone_id}/email/routing/rules/{rule_id}`

**Input Parameters:**
```typescript
{
  zone_name: string;
  rule_id: string;
  name?: string;                 // Optional updates
  enabled?: boolean;
  priority?: number;
  matchers?: Array<object>;      // Complete replacement, not merge
  actions?: Array<object>;       // Complete replacement, not merge
}
```

**Cloudflare API Request Body:**
```json
{
  "name": "Updated rule name",
  "enabled": false,
  "priority": 5,
  "matchers": [...],
  "actions": [...]
}
```

**Response Schema:**
```typescript
{
  id: string;
  tag: string;
  name: string;
  enabled: boolean;
  priority: number;
  matchers: Array<object>;
  actions: Array<object>;
}
```

**Implementation Requirements:**
- Lookup zone_id from zone_name
- Validate rule_id exists before update
- All fields optional (partial update supported)
- Matchers/actions arrays are complete replacements, not merges
- Validate updated destinations are verified
- Handle errors: rule not found, invalid update

---

#### Tool: `delete_email_routing_rule`

**Purpose:** Delete an email routing rule

**API Endpoint:** `DELETE /zones/{zone_id}/email/routing/rules/{rule_id}`

**Input Parameters:**
```typescript
{
  zone_name: string;
  rule_id: string;
}
```

**Response Schema:**
```typescript
{
  success: boolean;
  id: string;
  message: string;
}
```

**Implementation Requirements:**
- Lookup zone_id from zone_name
- Validate rule exists before deletion
- Return confirmation
- Handle errors: rule not found, cannot delete default rule (if applicable)

---

#### Tool: `list_destination_addresses`

**Purpose:** List all verified destination email addresses for the account

**API Endpoint:** `GET /accounts/{account_id}/email/routing/addresses`

**Input Parameters:**
```typescript
{
  account_id?: string;           // Optional, uses CLOUDFLARE_ACCOUNT_ID env
  verified?: boolean;            // Optional filter: only verified addresses
  page?: number;
  per_page?: number;
}
```

**Response Schema:**
```typescript
{
  addresses: Array<{
    id: string;
    tag: string;
    email: string;               // Destination email address
    verified: boolean;
    created: string;
    modified: string;
  }>;
  pagination: object;
}
```

**Implementation Requirements:**
- Read `CLOUDFLARE_ACCOUNT_ID` from environment if not provided
- Support filtering by verification status
- Show verified status clearly
- Return empty array if no addresses configured

---

#### Tool: `create_destination_address`

**Purpose:** Add a new destination email address (triggers verification email)

**API Endpoint:** `POST /accounts/{account_id}/email/routing/addresses`

**Input Parameters:**
```typescript
{
  account_id?: string;
  email: string;                 // Destination email address
}
```

**Cloudflare API Request Body:**
```json
{
  "email": "user@example.com"
}
```

**Response Schema:**
```typescript
{
  id: string;
  tag: string;
  email: string;
  verified: boolean;             // false initially
  created: string;
  modified: string;
  verification_status: {
    status: string;              // "pending"
    sent_to: string;             // Confirmation email sent to this address
    message: string;             // "Verification email sent. Check inbox and click link."
  };
}
```

**Implementation Requirements:**
- Validate email format via Zod
- Cloudflare sends verification email automatically
- Return with `verified: false` and instructions to check email
- Address cannot be used in routing rules until verified
- Handle errors: invalid email format, address already exists, email sending failed

**User Workflow:**
1. Call `create_destination_address` with email
2. Cloudflare sends verification email
3. User clicks verification link in email
4. Address becomes verified
5. Can now use in `create_email_routing_rule`

---

### Type Definitions

**File:** `src/types/cloudflare.ts` (extend existing file)

Add new type interfaces:

```typescript
// Pages types
export interface PagesProject {
  id: string;
  name: string;
  subdomain: string;
  domains: string[];
  created_on: string;
  production_branch: string;
  latest_deployment?: PagesDeployment;
  build_config?: PagesBuildConfig;
  source?: PagesSource;
}

export interface PagesDeployment {
  id: string;
  url: string;
  environment: "production" | "preview";
  created_on: string;
  stages: Array<{
    name: string;
    status: string;
    started_on: string;
    ended_on: string | null;
  }>;
  deployment_trigger: {
    type: string;
    metadata: {
      branch: string;
      commit_hash: string;
      commit_message: string;
    };
  };
}

export interface PagesBuildConfig {
  build_command?: string;
  destination_dir?: string;
  root_dir?: string;
}

export interface PagesSource {
  type: "github" | "gitlab";
  config: {
    owner: string;
    repo_name: string;
    production_branch: string;
  };
}

export interface PagesDomain {
  id: string;
  name: string;
  status: "active" | "pending" | "error";
  validation_data: {
    status: string;
    method: "txt" | "cname";
    txt_name?: string;
    txt_value?: string;
    cname_target?: string;
  };
  certificate: {
    status: string;
    issued_on?: string;
    expires_on?: string;
  };
}

// Email Routing types
export interface EmailRoutingSettings {
  enabled: boolean;
  tag: string;
  name: string;
  created: string;
  modified: string;
  status: "enabled" | "disabled";
}

export interface EmailRoutingRule {
  id: string;
  tag: string;
  name: string;
  enabled: boolean;
  priority: number;
  matchers: EmailRoutingMatcher[];
  actions: EmailRoutingAction[];
}

export interface EmailRoutingMatcher {
  type: "all" | "literal" | "regex";
  field?: "to" | "from" | "subject";
  value?: string;
}

export interface EmailRoutingAction {
  type: "forward" | "worker" | "drop";
  value?: string[];  // Destination addresses for forward
}

export interface EmailDestinationAddress {
  id: string;
  tag: string;
  email: string;
  verified: boolean;
  created: string;
  modified: string;
}
```

---

### Integration with MCP Server

**File:** `src/index.ts` (modify existing)

Add imports:
```typescript
import { getPagesTools } from './tools/pages.js';
import { getEmailRoutingTools } from './tools/email-routing.js';
```

Update tool initialization:
```typescript
const pagesTools = getPagesTools(cfClient);
const emailRoutingTools = getEmailRoutingTools(cfClient);

const allTools = {
  ...dnsTools.tools,
  ...securityTools.tools,
  ...sslCertTools.tools,
  ...echoTools.tools,
  ...redirectTools.tools,
  ...zoneTools.tools,
  ...pagesTools.tools,           // ADD
  ...emailRoutingTools.tools,    // ADD
} as Record<string, any>;
```

**No other changes required** - the existing request handlers will automatically expose the new tools.

---

## API Endpoint Mappings

### Zone Management

| Tool Name | HTTP Method | Endpoint | Auth Required |
|-----------|-------------|----------|---------------|
| `list_zones` (existing) | GET | `/zones` | Zone:Read |
| `get_zone_settings` (existing) | GET | `/zones/{zone_id}/settings` | Zone:Read |
| `update_zone_settings` (existing) | PATCH | `/zones/{zone_id}/settings` | Zone:Edit |
| `purge_cache` (existing) | POST | `/zones/{zone_id}/purge_cache` | Cache Purge:Edit |
| **`create_zone`** | **POST** | **`/zones`** | **Zone:Edit** |
| **`delete_zone`** | **DELETE** | **`/zones/{zone_id}`** | **Zone:Edit** |

### Cloudflare Pages

| Tool Name | HTTP Method | Endpoint | Auth Required |
|-----------|-------------|----------|---------------|
| **`list_pages_projects`** | **GET** | **`/accounts/{account_id}/pages/projects`** | **Pages:Read** |
| **`create_pages_project`** | **POST** | **`/accounts/{account_id}/pages/projects`** | **Pages:Write** |
| **`get_pages_project`** | **GET** | **`/accounts/{account_id}/pages/projects/{project_name}`** | **Pages:Read** |
| **`delete_pages_project`** | **DELETE** | **`/accounts/{account_id}/pages/projects/{project_name}`** | **Pages:Write** |
| **`create_pages_deployment`** | **POST** | **`/accounts/{account_id}/pages/projects/{project_name}/deployments`** | **Pages:Write** |
| **`list_pages_deployments`** | **GET** | **`/accounts/{account_id}/pages/projects/{project_name}/deployments`** | **Pages:Read** |
| **`list_pages_domains`** | **GET** | **`/accounts/{account_id}/pages/projects/{project_name}/domains`** | **Pages:Read** |
| **`add_pages_domain`** | **POST** | **`/accounts/{account_id}/pages/projects/{project_name}/domains`** | **Pages:Write** |
| **`delete_pages_domain`** | **DELETE** | **`/accounts/{account_id}/pages/projects/{project_name}/domains/{domain_name}`** | **Pages:Write** |

### Email Routing

| Tool Name | HTTP Method | Endpoint | Auth Required |
|-----------|-------------|----------|---------------|
| **`enable_email_routing`** | **POST** | **`/zones/{zone_id}/email/routing/dns`** | **Email Routing:Write** |
| **`get_email_routing_settings`** | **GET** | **`/zones/{zone_id}/email/routing`** | **Email Routing:Read** |
| **`list_email_routing_rules`** | **GET** | **`/zones/{zone_id}/email/routing/rules`** | **Email Routing Rules:Read** |
| **`create_email_routing_rule`** | **POST** | **`/zones/{zone_id}/email/routing/rules`** | **Email Routing Rules:Write** |
| **`update_email_routing_rule`** | **PUT** | **`/zones/{zone_id}/email/routing/rules/{rule_id}`** | **Email Routing Rules:Write** |
| **`delete_email_routing_rule`** | **DELETE** | **`/zones/{zone_id}/email/routing/rules/{rule_id}`** | **Email Routing Rules:Write** |
| **`list_destination_addresses`** | **GET** | **`/accounts/{account_id}/email/routing/addresses`** | **Email Routing:Read** |
| **`create_destination_address`** | **POST** | **`/accounts/{account_id}/email/routing/addresses`** | **Email Routing:Write** |

**Total New Endpoints:** 19 (2 zone + 9 pages + 8 email routing)

---

## Input/Output Schemas

### Zod Schema Examples

Below are complete Zod schemas for each new tool, following the existing codebase pattern:

#### Zone Management Schemas

```typescript
// src/tools/zone-management.ts

// CREATE ZONE
const CreateZoneInputSchema = z.object({
  name: z.string()
    .min(1)
    .regex(/^[a-z0-9.-]+$/i, "Domain must contain only letters, numbers, dots, and hyphens"),
  account_id: z.string().optional(),
  type: z.enum(["full", "partial", "secondary"]).optional().default("full"),
  jump_start: z.boolean().optional().default(false),
});

const CreateZoneOutputSchema = z.object({
  id: z.string(),
  name: z.string(),
  status: z.string(),
  name_servers: z.array(z.string()),
  created_on: z.string(),
  account: z.object({
    id: z.string(),
    name: z.string(),
  }),
});

// DELETE ZONE
const DeleteZoneInputSchema = z.object({
  zone_id: z.string().optional(),
  zone_name: z.string().optional(),
  confirm_deletion: z.boolean().default(false),
}).refine(data => data.zone_id || data.zone_name, {
  message: "Must provide either zone_id or zone_name",
}).refine(data => data.confirm_deletion === true, {
  message: "Must set confirm_deletion: true to delete zone",
});

const DeleteZoneOutputSchema = z.object({
  id: z.string(),
  success: z.boolean(),
});
```

#### Pages Schemas

```typescript
// src/tools/pages.ts

// LIST PAGES PROJECTS
const ListPagesProjectsInputSchema = z.object({
  account_id: z.string().optional(),
  page: z.number().int().positive().optional().default(1),
  per_page: z.number().int().positive().max(100).optional().default(20),
});

// CREATE PAGES PROJECT
const PagesBuildConfigSchema = z.object({
  build_command: z.string().optional(),
  destination_dir: z.string().optional(),
  root_dir: z.string().optional(),
}).optional();

const CreatePagesProjectInputSchema = z.object({
  account_id: z.string().optional(),
  name: z.string()
    .min(1)
    .max(63)
    .regex(/^[a-z0-9-]+$/, "Project name must be lowercase alphanumeric with hyphens only"),
  production_branch: z.string().optional().default("main"),
  build_config: PagesBuildConfigSchema,
});

// GET PAGES PROJECT
const GetPagesProjectInputSchema = z.object({
  account_id: z.string().optional(),
  project_name: z.string(),
});

// DELETE PAGES PROJECT
const DeletePagesProjectInputSchema = z.object({
  account_id: z.string().optional(),
  project_name: z.string(),
  confirm_deletion: z.boolean().default(false),
}).refine(data => data.confirm_deletion === true, {
  message: "Must set confirm_deletion: true to delete project",
});

// CREATE PAGES DEPLOYMENT
const CreatePagesDeploymentInputSchema = z.object({
  account_id: z.string().optional(),
  project_name: z.string(),
  branch: z.string().optional(),
  commit_hash: z.string().optional(),
  commit_message: z.string().optional(),
});

// LIST PAGES DEPLOYMENTS
const ListPagesDeploymentsInputSchema = z.object({
  account_id: z.string().optional(),
  project_name: z.string(),
  environment: z.enum(["production", "preview"]).optional(),
  page: z.number().int().positive().optional().default(1),
  per_page: z.number().int().positive().max(100).optional().default(20),
});

// LIST PAGES DOMAINS
const ListPagesDomainsInputSchema = z.object({
  account_id: z.string().optional(),
  project_name: z.string(),
});

// ADD PAGES DOMAIN
const AddPagesDomainInputSchema = z.object({
  account_id: z.string().optional(),
  project_name: z.string(),
  domain_name: z.string()
    .regex(/^[a-z0-9.-]+$/i, "Invalid domain name format"),
});

// DELETE PAGES DOMAIN
const DeletePagesDomainInputSchema = z.object({
  account_id: z.string().optional(),
  project_name: z.string(),
  domain_name: z.string(),
});
```

#### Email Routing Schemas

```typescript
// src/tools/email-routing.ts

// ENABLE EMAIL ROUTING
const EnableEmailRoutingInputSchema = z.object({
  zone_name: z.string(),
});

// GET EMAIL ROUTING SETTINGS
const GetEmailRoutingSettingsInputSchema = z.object({
  zone_name: z.string(),
});

// LIST EMAIL ROUTING RULES
const ListEmailRoutingRulesInputSchema = z.object({
  zone_name: z.string(),
  enabled: z.boolean().optional(),
  page: z.number().int().positive().optional().default(1),
  per_page: z.number().int().min(5).max(50).optional().default(20),
});

// CREATE EMAIL ROUTING RULE
const EmailRoutingMatcherSchema = z.object({
  type: z.enum(["all", "literal", "regex"]),
  field: z.enum(["to", "from", "subject"]).optional(),
  value: z.string().optional(),
}).refine(data => {
  if (data.type === "all") return !data.field && !data.value;
  return data.field && data.value;
}, {
  message: "literal/regex matchers require field and value; all matcher requires neither",
});

const EmailRoutingActionSchema = z.object({
  type: z.enum(["forward", "worker", "drop"]),
  value: z.array(z.string().email()).optional(),
}).refine(data => {
  if (data.type === "forward") return data.value && data.value.length > 0;
  return true;
}, {
  message: "forward action requires destination addresses",
});

const CreateEmailRoutingRuleInputSchema = z.object({
  zone_name: z.string(),
  name: z.string(),
  enabled: z.boolean().optional().default(true),
  priority: z.number().int().positive().optional(),
  matchers: z.array(EmailRoutingMatcherSchema),
  actions: z.array(EmailRoutingActionSchema),
});

// UPDATE EMAIL ROUTING RULE
const UpdateEmailRoutingRuleInputSchema = z.object({
  zone_name: z.string(),
  rule_id: z.string(),
  name: z.string().optional(),
  enabled: z.boolean().optional(),
  priority: z.number().int().positive().optional(),
  matchers: z.array(EmailRoutingMatcherSchema).optional(),
  actions: z.array(EmailRoutingActionSchema).optional(),
});

// DELETE EMAIL ROUTING RULE
const DeleteEmailRoutingRuleInputSchema = z.object({
  zone_name: z.string(),
  rule_id: z.string(),
});

// LIST DESTINATION ADDRESSES
const ListDestinationAddressesInputSchema = z.object({
  account_id: z.string().optional(),
  verified: z.boolean().optional(),
  page: z.number().int().positive().optional().default(1),
  per_page: z.number().int().positive().max(100).optional().default(20),
});

// CREATE DESTINATION ADDRESS
const CreateDestinationAddressInputSchema = z.object({
  account_id: z.string().optional(),
  email: z.string().email("Invalid email format"),
});
```

---

## Test Plan

### Test Infrastructure Setup

**Directory Structure:**
```
tests/
├── unit/                      # Unit tests (mock all API calls)
│   ├── tools/
│   │   ├── zone-management.test.ts
│   │   ├── pages.test.ts
│   │   └── email-routing.test.ts
│   └── utils/
│       ├── validation.test.ts
│       └── schema.test.ts
├── integration/               # Integration tests (real API calls)
│   ├── zone-lifecycle.test.ts
│   ├── pages-deployment.test.ts
│   └── email-routing.test.ts
├── fixtures/                  # Mock API response data
│   ├── zones.json
│   ├── pages.json
│   └── email-routing.json
└── helpers/
    ├── mock-client.ts         # CloudflareClient mock
    └── test-data.ts           # Shared test data
```

**Jest Configuration:**
```javascript
// jest.config.js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/test-client.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 85,
      lines: 85,
      statements: 85,
    },
  },
};
```

### Unit Test Strategy

**Pattern: AAA (Arrange, Act, Assert)**

All unit tests mock CloudflareClient responses using Nock:

```typescript
// tests/unit/tools/zone-management.test.ts
import nock from 'nock';
import { getZoneManagementTools } from '../../../src/tools/zone-management.js';
import { CloudflareClient } from '../../../src/cloudflare-client.js';

describe('Zone Management Tools', () => {
  let client: CloudflareClient;
  let tools: ReturnType<typeof getZoneManagementTools>;

  beforeAll(() => {
    process.env.CLOUDFLARE_API_TOKEN = 'test-token';
    process.env.CLOUDFLARE_ACCOUNT_ID = 'test-account-id';
    client = new CloudflareClient();
    tools = getZoneManagementTools(client);
  });

  afterEach(() => {
    nock.cleanAll();
  });

  describe('create_zone', () => {
    it('should create a new zone successfully', async () => {
      // Arrange
      const mockResponse = {
        success: true,
        result: {
          id: 'zone-123',
          name: 'example.com',
          status: 'pending',
          name_servers: ['ns1.cloudflare.com', 'ns2.cloudflare.com'],
          created_on: '2025-12-07T00:00:00Z',
          account: { id: 'acct-123', name: 'Test Account' },
        },
        errors: [],
        messages: [],
      };

      nock('https://api.cloudflare.com')
        .post('/client/v4/zones', {
          account: { id: 'test-account-id' },
          name: 'example.com',
          type: 'full',
          jump_start: false,
        })
        .reply(200, mockResponse);

      // Act
      const result = await tools.tools['cloudflare-dns-mcp/create_zone'].handler({
        name: 'example.com',
        account_id: 'test-account-id',
      });

      // Assert
      expect(result).toHaveProperty('content');
      expect(result.content[0].type).toBe('text');
      const data = JSON.parse(result.content[0].text);
      expect(data.id).toBe('zone-123');
      expect(data.name).toBe('example.com');
      expect(data.name_servers).toHaveLength(2);
    });

    it('should handle duplicate zone error', async () => {
      // Arrange
      nock('https://api.cloudflare.com')
        .post('/client/v4/zones')
        .reply(400, {
          success: false,
          errors: [{ code: 1061, message: 'example.com already exists' }],
          messages: [],
          result: null,
        });

      // Act & Assert
      await expect(
        tools.tools['cloudflare-dns-mcp/create_zone'].handler({
          name: 'example.com',
        })
      ).rejects.toThrow('example.com already exists');
    });

    it('should validate domain name format', async () => {
      // Act & Assert
      await expect(
        tools.tools['cloudflare-dns-mcp/create_zone'].handler({
          name: 'invalid domain!',
        })
      ).rejects.toThrow('Domain must contain only letters, numbers, dots, and hyphens');
    });
  });

  describe('delete_zone', () => {
    it('should delete zone by zone_id', async () => {
      // Arrange
      nock('https://api.cloudflare.com')
        .delete('/client/v4/zones/zone-123')
        .reply(200, {
          success: true,
          result: { id: 'zone-123' },
          errors: [],
          messages: [],
        });

      // Act
      const result = await tools.tools['cloudflare-dns-mcp/delete_zone'].handler({
        zone_id: 'zone-123',
        confirm_deletion: true,
      });

      // Assert
      const data = JSON.parse(result.content[0].text);
      expect(data.id).toBe('zone-123');
      expect(data.success).toBe(true);
    });

    it('should lookup zone_id when zone_name provided', async () => {
      // Arrange - lookup zone
      nock('https://api.cloudflare.com')
        .get('/client/v4/zones')
        .query({ name: 'example.com' })
        .reply(200, {
          success: true,
          result: [{ id: 'zone-123', name: 'example.com', status: 'active' }],
          errors: [],
          messages: [],
        });

      // Arrange - delete zone
      nock('https://api.cloudflare.com')
        .delete('/client/v4/zones/zone-123')
        .reply(200, {
          success: true,
          result: { id: 'zone-123' },
          errors: [],
          messages: [],
        });

      // Act
      const result = await tools.tools['cloudflare-dns-mcp/delete_zone'].handler({
        zone_name: 'example.com',
        confirm_deletion: true,
      });

      // Assert
      const data = JSON.parse(result.content[0].text);
      expect(data.id).toBe('zone-123');
    });

    it('should require confirm_deletion flag', async () => {
      // Act & Assert
      await expect(
        tools.tools['cloudflare-dns-mcp/delete_zone'].handler({
          zone_id: 'zone-123',
          confirm_deletion: false,
        })
      ).rejects.toThrow('Must set confirm_deletion: true');
    });
  });
});
```

### Test Cases by Feature

#### Zone Management Tests

**File:** `tests/unit/tools/zone-management.test.ts`

| Test Case | Description | Mock Setup | Expected Result |
|-----------|-------------|------------|-----------------|
| TC-ZM-001 | Create zone successfully | Mock POST /zones → 200 | Returns zone with nameservers |
| TC-ZM-002 | Create zone - duplicate | Mock POST /zones → 400 (code 1061) | Throws "already exists" error |
| TC-ZM-003 | Create zone - invalid domain | Input: "invalid domain!" | Throws validation error |
| TC-ZM-004 | Create zone - account quota | Mock POST /zones → 400 (code 9103) | Throws quota exceeded error |
| TC-ZM-005 | Delete zone by zone_id | Mock DELETE /zones/id → 200 | Returns success confirmation |
| TC-ZM-006 | Delete zone by zone_name | Mock GET /zones + DELETE → 200 | Looks up ID, deletes, returns success |
| TC-ZM-007 | Delete zone - not found | Mock DELETE → 404 | Throws zone not found error |
| TC-ZM-008 | Delete zone - missing confirm | Input: confirm_deletion: false | Throws validation error |

#### Cloudflare Pages Tests

**File:** `tests/unit/tools/pages.test.ts`

| Test Case | Description | Mock Setup | Expected Result |
|-----------|-------------|------------|-----------------|
| TC-PG-001 | List projects - empty | Mock GET /accounts/id/pages/projects → [] | Returns empty array |
| TC-PG-002 | List projects - success | Mock GET → array of projects | Returns formatted project list |
| TC-PG-003 | List projects - pagination | Mock GET with page=2 | Returns page 2 results |
| TC-PG-004 | Create project - valid | Mock POST → project object | Returns created project with .pages.dev URL |
| TC-PG-005 | Create project - invalid name | Input: "Invalid Name!" | Throws validation error (must be lowercase) |
| TC-PG-006 | Create project - duplicate | Mock POST → 400 (duplicate) | Throws project already exists error |
| TC-PG-007 | Get project - success | Mock GET /projects/name → project | Returns full project config |
| TC-PG-008 | Get project - not found | Mock GET → 404 | Throws project not found error |
| TC-PG-009 | Delete project - success | Mock DELETE → 200 | Returns deletion confirmation |
| TC-PG-010 | Delete project - missing confirm | Input: confirm_deletion: false | Throws validation error |
| TC-PG-011 | Create deployment - success | Mock POST /deployments → deployment | Returns deployment ID and URL |
| TC-PG-012 | Create deployment - no repo | Mock POST → 400 (no repo) | Throws repository not connected error |
| TC-PG-013 | List deployments - filter production | Mock GET with env=production | Returns only production deployments |
| TC-PG-014 | List domains - empty | Mock GET /domains → [] | Returns empty array |
| TC-PG-015 | Add domain - valid | Mock POST /domains → domain | Returns domain with validation instructions |
| TC-PG-016 | Add domain - invalid format | Input: "invalid..domain" | Throws validation error |
| TC-PG-017 | Delete domain - success | Mock DELETE /domains/name → 200 | Returns deletion confirmation |

#### Email Routing Tests

**File:** `tests/unit/tools/email-routing.test.ts`

| Test Case | Description | Mock Setup | Expected Result |
|-----------|-------------|------------|-----------------|
| TC-EM-001 | Enable routing - success | Mock POST /email/routing/dns → settings + MX records | Returns enabled status with DNS records |
| TC-EM-002 | Enable routing - already enabled | Mock POST → 400 (already enabled) | Throws already enabled error |
| TC-EM-003 | Enable routing - MX conflict | Mock POST → 400 (existing MX) | Throws MX records conflict error |
| TC-EM-004 | Get settings - enabled | Mock GET /email/routing → enabled settings | Returns routing configuration |
| TC-EM-005 | Get settings - not enabled | Mock GET → disabled settings | Returns clear not enabled message |
| TC-EM-006 | List rules - empty | Mock GET /rules → [] | Returns empty rules array |
| TC-EM-007 | List rules - success | Mock GET → array of rules | Returns rules with matchers/actions |
| TC-EM-008 | Create rule - forward all | Mock POST → rule object | Creates "match all, forward to X" rule |
| TC-EM-009 | Create rule - literal matcher | Input: literal to="sales@..." | Creates specific address match rule |
| TC-EM-010 | Create rule - regex matcher | Input: regex to=".*@sales..." | Creates pattern match rule |
| TC-EM-011 | Create rule - unverified dest | Input: forward to unverified email | Throws unverified destination error |
| TC-EM-012 | Create rule - invalid matcher | Input: literal without value | Throws validation error |
| TC-EM-013 | Update rule - change enabled | Mock PUT → updated rule | Disables rule |
| TC-EM-014 | Update rule - change priority | Mock PUT → updated rule | Changes rule order |
| TC-EM-015 | Delete rule - success | Mock DELETE → 200 | Returns deletion confirmation |
| TC-EM-016 | List destinations - all | Mock GET /addresses → array | Returns all destination addresses |
| TC-EM-017 | List destinations - verified only | Mock GET with verified=true | Returns only verified addresses |
| TC-EM-018 | Create destination - valid | Mock POST → address (pending) | Returns address with verification instructions |
| TC-EM-019 | Create destination - invalid email | Input: "not-an-email" | Throws validation error |

### Integration Test Strategy

**Integration tests use real Cloudflare API calls against test domains.**

**Setup Requirements:**
- Test Cloudflare account with API token
- 2-3 disposable test domains (e.g., `test-domain-1.com`, `test-domain-2.com`)
- Email addresses for Email Routing verification

**File:** `tests/integration/zone-lifecycle.test.ts`

```typescript
describe('Zone Lifecycle Integration', () => {
  const testDomain = `test-${Date.now()}.com`;  // Unique domain per test run
  let zoneId: string;

  it('should create a new zone', async () => {
    const result = await createZoneTool.handler({
      name: testDomain,
      account_id: process.env.CLOUDFLARE_ACCOUNT_ID,
    });

    const data = JSON.parse(result.content[0].text);
    expect(data.id).toBeDefined();
    expect(data.name).toBe(testDomain);
    expect(data.name_servers).toHaveLength(2);

    zoneId = data.id;  // Save for cleanup
  });

  it('should list the created zone', async () => {
    const result = await listZonesTool.handler({});
    const zones = JSON.parse(result.content[0].text);

    expect(zones.find(z => z.name === testDomain)).toBeDefined();
  });

  afterAll(async () => {
    // Cleanup: delete test zone
    if (zoneId) {
      await deleteZoneTool.handler({
        zone_id: zoneId,
        confirm_deletion: true,
      });
    }
  });
});
```

**Integration Test Cases:**

| Test Case | Description | Prerequisites | Validation |
|-----------|-------------|--------------|------------|
| TC-INT-001 | Full zone lifecycle | Test account | Create → List → Get → Delete |
| TC-INT-002 | Pages project deployment | Pages enabled | Create project → Deploy → Check status |
| TC-INT-003 | Email routing setup | Verified email | Enable → Create rule → Test forwarding |

**Integration Test Execution:**
```bash
# Set environment variables
export CLOUDFLARE_API_TOKEN=your-test-token
export CLOUDFLARE_ACCOUNT_ID=your-test-account
export TEST_DOMAIN_1=test-domain-1.com
export TEST_EMAIL=your-verified-email@example.com

# Run integration tests
npm run test:integration
```

### Test Coverage Targets

**Minimum Coverage Requirements:**

| Category | Target | Rationale |
|----------|--------|-----------|
| Statements | 85% | Ensures most code paths tested |
| Branches | 80% | Covers error handling paths |
| Functions | 85% | All public functions tested |
| Lines | 85% | Comprehensive line coverage |

**Coverage Exclusions:**
- Type definition files (`*.d.ts`)
- Test client (`test-client.ts`)
- Build output (`dist/`)

**Running Coverage:**
```bash
npm test -- --coverage
```

### Manual Test Scenarios

**Scenario 1: Complete Domain Setup**
1. Create zone for `example.com`
2. Enable email routing
3. Create forwarding rule: `contact@example.com` → your email
4. Create Pages project
5. Add custom domain to Pages project
6. Verify DNS records, SSL, email routing

**Scenario 2: Error Handling**
1. Try to create duplicate zone (expect error)
2. Try to delete non-existent zone (expect error)
3. Try to create Pages project with invalid name (expect validation error)
4. Try to create email rule with unverified destination (expect error)

**Scenario 3: Pagination**
1. Create 25 Pages projects (or use existing account with many)
2. List projects with `per_page: 10`
3. Verify pagination metadata
4. Fetch page 2, verify different results

---

## Implementation Checklist

**This checklist is ordered for sequential implementation with clear dependencies.**

### Phase 1: Zone Management Enhancement (2-3 days)

- [ ] **Task 1.1:** Review existing zone-management.ts implementation
  - [ ] Understand current tool pattern
  - [ ] Identify integration points for new tools
  - [ ] Review CloudflareClient methods used

- [ ] **Task 1.2:** Implement `create_zone` tool
  - [ ] Create Zod input schema with validation
  - [ ] Implement tool handler with CloudflareClient POST
  - [ ] Handle account_id from env or parameter
  - [ ] Add error handling for duplicate zone, invalid domain, quota exceeded
  - [ ] Format MCP response with nameservers prominently
  - [ ] Add JSDoc comments

- [ ] **Task 1.3:** Implement `delete_zone` tool
  - [ ] Create Zod input schema with zone_id/zone_name options
  - [ ] Add confirm_deletion safety parameter
  - [ ] Implement zone_name → zone_id lookup logic
  - [ ] Call CloudflareClient DELETE
  - [ ] Add destructiveHint annotation
  - [ ] Handle zone not found, dependencies errors
  - [ ] Add JSDoc comments

- [ ] **Task 1.4:** Update index.ts
  - [ ] Verify zone management tools exported correctly
  - [ ] Test tools appear in `tools/list`

- [ ] **Task 1.5:** Write unit tests for zone management
  - [ ] Create tests/unit/tools/zone-management.test.ts
  - [ ] Implement TC-ZM-001 through TC-ZM-008 (8 test cases)
  - [ ] Mock API responses with Nock
  - [ ] Verify 85%+ coverage for new tools

- [ ] **Task 1.6:** Manual testing
  - [ ] Create test zone in Cloudflare account
  - [ ] Verify nameservers returned
  - [ ] Delete test zone
  - [ ] Verify clean deletion

### Phase 2: Cloudflare Pages Implementation (5-7 days)

- [ ] **Task 2.1:** Create pages.ts module structure
  - [ ] Create src/tools/pages.ts
  - [ ] Set up module exports following existing pattern
  - [ ] Add type imports

- [ ] **Task 2.2:** Implement Pages type definitions
  - [ ] Add types to src/types/cloudflare.ts
  - [ ] Define PagesProject, PagesDeployment, PagesDomain interfaces
  - [ ] Add PagesBuildConfig and PagesSource types

- [ ] **Task 2.3:** Implement `list_pages_projects` tool
  - [ ] Create Zod schema with pagination
  - [ ] Implement handler with account_id from env
  - [ ] Handle CloudflareClient GET with query params
  - [ ] Format response with pagination metadata
  - [ ] Add JSDoc

- [ ] **Task 2.4:** Implement `create_pages_project` tool
  - [ ] Create Zod schema with project name validation
  - [ ] Validate name format: lowercase, alphanumeric, hyphens
  - [ ] Implement POST with build_config support
  - [ ] Handle duplicate project name error
  - [ ] Return .pages.dev subdomain
  - [ ] Add JSDoc

- [ ] **Task 2.5:** Implement `get_pages_project` tool
  - [ ] Create Zod schema
  - [ ] Implement GET for specific project
  - [ ] Return full configuration
  - [ ] Handle project not found
  - [ ] Add JSDoc

- [ ] **Task 2.6:** Implement `delete_pages_project` tool
  - [ ] Create Zod schema with confirm_deletion
  - [ ] Add destructiveHint annotation
  - [ ] Implement DELETE
  - [ ] Handle project not found
  - [ ] Add JSDoc

- [ ] **Task 2.7:** Implement `create_pages_deployment` tool
  - [ ] Create Zod schema for deployment parameters
  - [ ] Implement POST to deployments endpoint
  - [ ] Handle asynchronous deployment start
  - [ ] Return deployment ID and URL
  - [ ] Handle repository not connected error
  - [ ] Add JSDoc

- [ ] **Task 2.8:** Implement `list_pages_deployments` tool
  - [ ] Create Zod schema with environment filter
  - [ ] Implement GET with pagination
  - [ ] Return deployments with status
  - [ ] Add JSDoc

- [ ] **Task 2.9:** Implement `list_pages_domains` tool
  - [ ] Create Zod schema
  - [ ] Implement GET domains endpoint
  - [ ] Return domains with validation/SSL status
  - [ ] Handle no domains case
  - [ ] Add JSDoc

- [ ] **Task 2.10:** Implement `add_pages_domain` tool
  - [ ] Create Zod schema with domain validation
  - [ ] Implement POST to domains endpoint
  - [ ] Return DNS validation instructions
  - [ ] Handle domain already in use
  - [ ] Add JSDoc

- [ ] **Task 2.11:** Implement `delete_pages_domain` tool
  - [ ] Create Zod schema
  - [ ] Implement DELETE
  - [ ] Handle domain not found
  - [ ] Add JSDoc

- [ ] **Task 2.12:** Integrate Pages tools into index.ts
  - [ ] Import getPagesTools
  - [ ] Add to allTools object
  - [ ] Verify tools appear in tools/list

- [ ] **Task 2.13:** Write unit tests for Pages
  - [ ] Create tests/unit/tools/pages.test.ts
  - [ ] Implement TC-PG-001 through TC-PG-017 (17 test cases)
  - [ ] Create mock fixtures for Pages API responses
  - [ ] Verify 85%+ coverage

- [ ] **Task 2.14:** Manual testing
  - [ ] Create test Pages project
  - [ ] Trigger deployment
  - [ ] Add custom domain
  - [ ] Verify all operations
  - [ ] Delete test project

### Phase 3: Email Routing Implementation (4-5 days)

- [ ] **Task 3.1:** Create email-routing.ts module structure
  - [ ] Create src/tools/email-routing.ts
  - [ ] Set up module exports
  - [ ] Add type imports

- [ ] **Task 3.2:** Implement Email Routing type definitions
  - [ ] Add types to src/types/cloudflare.ts
  - [ ] Define EmailRoutingSettings, EmailRoutingRule interfaces
  - [ ] Add EmailRoutingMatcher, EmailRoutingAction types
  - [ ] Define EmailDestinationAddress type

- [ ] **Task 3.3:** Implement `enable_email_routing` tool
  - [ ] Create Zod schema
  - [ ] Implement zone_name → zone_id lookup
  - [ ] Call POST /email/routing/dns
  - [ ] Return created MX/TXT records
  - [ ] Handle MX conflict error
  - [ ] Add JSDoc

- [ ] **Task 3.4:** Implement `get_email_routing_settings` tool
  - [ ] Create Zod schema
  - [ ] Implement GET routing settings
  - [ ] Return enabled status
  - [ ] Handle not enabled case
  - [ ] Add JSDoc

- [ ] **Task 3.5:** Implement `list_email_routing_rules` tool
  - [ ] Create Zod schema with pagination
  - [ ] Implement GET rules with filtering
  - [ ] Return rules with matchers/actions
  - [ ] Add JSDoc

- [ ] **Task 3.6:** Implement `create_email_routing_rule` tool
  - [ ] Create complex Zod schema for matchers/actions
  - [ ] Validate matcher types (all, literal, regex)
  - [ ] Validate action types (forward, worker, drop)
  - [ ] Implement POST with validation
  - [ ] Handle unverified destination error
  - [ ] Add JSDoc

- [ ] **Task 3.7:** Implement `update_email_routing_rule` tool
  - [ ] Create Zod schema for partial updates
  - [ ] Implement PUT
  - [ ] Handle rule not found
  - [ ] Add JSDoc

- [ ] **Task 3.8:** Implement `delete_email_routing_rule` tool
  - [ ] Create Zod schema
  - [ ] Implement DELETE
  - [ ] Handle rule not found
  - [ ] Add JSDoc

- [ ] **Task 3.9:** Implement `list_destination_addresses` tool
  - [ ] Create Zod schema with account_id
  - [ ] Implement GET addresses
  - [ ] Show verification status
  - [ ] Add JSDoc

- [ ] **Task 3.10:** Implement `create_destination_address` tool
  - [ ] Create Zod schema with email validation
  - [ ] Implement POST
  - [ ] Return verification instructions
  - [ ] Handle address already exists
  - [ ] Add JSDoc

- [ ] **Task 3.11:** Integrate Email Routing tools into index.ts
  - [ ] Import getEmailRoutingTools
  - [ ] Add to allTools object
  - [ ] Verify tools appear in tools/list

- [ ] **Task 3.12:** Write unit tests for Email Routing
  - [ ] Create tests/unit/tools/email-routing.test.ts
  - [ ] Implement TC-EM-001 through TC-EM-019 (19 test cases)
  - [ ] Create mock fixtures for Email Routing responses
  - [ ] Verify 85%+ coverage

- [ ] **Task 3.13:** Manual testing
  - [ ] Enable routing on test domain
  - [ ] Create destination address (verify email)
  - [ ] Create forwarding rule
  - [ ] Test email delivery
  - [ ] Update/delete rules

### Phase 4: Testing & Documentation (3-4 days)

- [ ] **Task 4.1:** Integration test implementation
  - [ ] Create tests/integration/zone-lifecycle.test.ts
  - [ ] Create tests/integration/pages-deployment.test.ts
  - [ ] Create tests/integration/email-routing.test.ts
  - [ ] Implement TC-INT-001 through TC-INT-003
  - [ ] Add test cleanup logic
  - [ ] Document test prerequisites

- [ ] **Task 4.2:** Coverage analysis
  - [ ] Run `npm test -- --coverage`
  - [ ] Identify uncovered branches
  - [ ] Add tests to reach 85%+ coverage
  - [ ] Document any intentional exclusions

- [ ] **Task 4.3:** Update README.md
  - [ ] Document new environment variable: CLOUDFLARE_ACCOUNT_ID
  - [ ] Add usage examples for all new tools
  - [ ] Document required API token permissions
  - [ ] Add troubleshooting section
  - [ ] Update feature list

- [ ] **Task 4.4:** Create API documentation
  - [ ] Create docs/API.md with all tool specifications
  - [ ] Include input/output examples
  - [ ] Document error codes and meanings
  - [ ] Add workflow examples (e.g., "Setting up a new domain")

- [ ] **Task 4.5:** Create CHANGELOG.md
  - [ ] Document all new features
  - [ ] Note breaking changes (if any)
  - [ ] List new dependencies
  - [ ] Provide migration guide

- [ ] **Task 4.6:** Environment variable validation
  - [ ] Add startup check for CLOUDFLARE_ACCOUNT_ID
  - [ ] Provide helpful error if missing when Pages/Email tools used
  - [ ] Document in README

- [ ] **Task 4.7:** Error message improvements
  - [ ] Audit all error messages for clarity
  - [ ] Add suggestions for common errors
  - [ ] Include Cloudflare error codes in messages
  - [ ] Test error scenarios manually

- [ ] **Task 4.8:** Performance testing
  - [ ] Test pagination with large result sets
  - [ ] Test concurrent tool calls
  - [ ] Measure response times for typical operations
  - [ ] Document any performance considerations

### Phase 5: Final Review & Release Preparation (1-2 days)

- [ ] **Task 5.1:** Code review
  - [ ] Self-review all new code
  - [ ] Check for consistent naming conventions
  - [ ] Verify all tools follow established patterns
  - [ ] Ensure TypeScript strict mode compliance

- [ ] **Task 5.2:** Security review
  - [ ] Audit for secret exposure in logs/errors
  - [ ] Verify destructive operations have safeguards
  - [ ] Check input validation for injection vulnerabilities
  - [ ] Review API token permission requirements

- [ ] **Task 5.3:** Final testing
  - [ ] Run full test suite: `npm test`
  - [ ] Run integration tests against live API
  - [ ] Test with MCP client (Claude Desktop or similar)
  - [ ] Verify all tools appear and function in MCP client

- [ ] **Task 5.4:** Build verification
  - [ ] Run `npm run build`
  - [ ] Verify no TypeScript errors
  - [ ] Test built artifacts: `npm start`
  - [ ] Verify server starts and tools load

- [ ] **Task 5.5:** Documentation review
  - [ ] Proofread all documentation
  - [ ] Verify code examples work
  - [ ] Check for broken links
  - [ ] Ensure consistent formatting

- [ ] **Task 5.6:** Version bump and tagging
  - [ ] Update package.json version (e.g., 1.0.0 → 2.0.0)
  - [ ] Update CHANGELOG.md with release date
  - [ ] Create git tag: `git tag -a v2.0.0 -m "Release v2.0.0"`
  - [ ] Push tag: `git push origin v2.0.0`

- [ ] **Task 5.7:** Create GitHub release
  - [ ] Draft release notes from CHANGELOG
  - [ ] Highlight major features (Zone lifecycle, Pages, Email Routing)
  - [ ] Include upgrade instructions
  - [ ] Publish release on GitHub

### Ongoing Maintenance

- [ ] **Monitor GitHub issues** for bug reports
- [ ] **Track Cloudflare API changes** for breaking updates
- [ ] **Update dependencies** regularly for security
- [ ] **Maintain test suite** as APIs evolve

---

## Acceptance Criteria

### Feature-Level Acceptance Criteria

**Epic considered complete when ALL criteria below are met:**

#### Zone Management
- [x] **AC-ZM-1:** Tool `create_zone` successfully creates zones and returns nameservers
- [x] **AC-ZM-2:** Tool `delete_zone` successfully deletes zones with confirmation
- [x] **AC-ZM-3:** Zone name validation prevents invalid domains
- [x] **AC-ZM-4:** Error handling covers: duplicate zone, quota exceeded, zone not found
- [x] **AC-ZM-5:** All 8 unit test cases (TC-ZM-001 to TC-ZM-008) pass

#### Cloudflare Pages
- [x] **AC-PG-1:** Tool `list_pages_projects` returns all projects with pagination
- [x] **AC-PG-2:** Tool `create_pages_project` creates projects with valid names
- [x] **AC-PG-3:** Project name validation enforces lowercase alphanumeric + hyphens
- [x] **AC-PG-4:** Tool `get_pages_project` returns complete project configuration
- [x] **AC-PG-5:** Tool `delete_pages_project` removes projects with confirmation
- [x] **AC-PG-6:** Tool `create_pages_deployment` triggers deployments and returns ID
- [x] **AC-PG-7:** Tool `list_pages_deployments` supports environment filtering
- [x] **AC-PG-8:** Tool `list_pages_domains` shows validation and SSL status
- [x] **AC-PG-9:** Tool `add_pages_domain` returns DNS validation instructions
- [x] **AC-PG-10:** Tool `delete_pages_domain` removes custom domains
- [x] **AC-PG-11:** All 17 unit test cases (TC-PG-001 to TC-PG-017) pass

#### Email Routing
- [x] **AC-EM-1:** Tool `enable_email_routing` creates MX records automatically
- [x] **AC-EM-2:** Tool `get_email_routing_settings` shows enabled status
- [x] **AC-EM-3:** Tool `list_email_routing_rules` returns rules with matchers/actions
- [x] **AC-EM-4:** Tool `create_email_routing_rule` supports all, literal, regex matchers
- [x] **AC-EM-5:** Tool `create_email_routing_rule` validates destination verification
- [x] **AC-EM-6:** Tool `update_email_routing_rule` supports partial updates
- [x] **AC-EM-7:** Tool `delete_email_routing_rule` removes rules
- [x] **AC-EM-8:** Tool `list_destination_addresses` shows verification status
- [x] **AC-EM-9:** Tool `create_destination_address` triggers verification email
- [x] **AC-EM-10:** All 19 unit test cases (TC-EM-001 to TC-EM-019) pass

#### Testing & Quality
- [x] **AC-QA-1:** Unit test coverage ≥85% for all new code
- [x] **AC-QA-2:** All 44 new unit tests pass (8 zone + 17 pages + 19 email)
- [x] **AC-QA-3:** Integration tests pass against live Cloudflare API
- [x] **AC-QA-4:** All tools appear in MCP `tools/list` response
- [x] **AC-QA-5:** All tools callable via MCP `tools/call`
- [x] **AC-QA-6:** TypeScript compiles with no errors (`npm run build`)
- [x] **AC-QA-7:** No linting errors (if linter configured)

#### Documentation
- [x] **AC-DOC-1:** README updated with new environment variables
- [x] **AC-DOC-2:** README includes usage examples for all new tools
- [x] **AC-DOC-3:** API.md documents all tool specifications
- [x] **AC-DOC-4:** CHANGELOG.md lists all changes
- [x] **AC-DOC-5:** All new functions have JSDoc comments
- [x] **AC-DOC-6:** Required API permissions documented

#### Integration & Deployment
- [x] **AC-INT-1:** Tools successfully integrate into existing MCP server
- [x] **AC-INT-2:** No breaking changes to existing tools
- [x] **AC-INT-3:** Server starts without errors: `npm start`
- [x] **AC-INT-4:** Tools verified working in MCP client (Claude Desktop)
- [x] **AC-INT-5:** GitHub release created with comprehensive notes

### Definition of Done

**A feature is "done" when:**
1. Code is implemented following established patterns
2. Unit tests written and passing (≥85% coverage)
3. Integration tests written and passing
4. JSDoc comments added to all public functions
5. Manual testing completed successfully
6. Code reviewed (self or peer)
7. Documentation updated (README, API docs, CHANGELOG)
8. No known critical bugs
9. Merged to main branch

### User Acceptance Testing

**Final validation scenarios:**

**Scenario 1: New Domain Setup (End-to-End)**
```
1. User: "Create a zone for example.com"
   → Tool: create_zone
   → Verify: Returns nameservers

2. User: "Enable email routing on example.com"
   → Tool: enable_email_routing
   → Verify: Creates MX records

3. User: "Create email forwarding rule for contact@example.com to myemail@gmail.com"
   → Tool: create_destination_address (if needed)
   → Tool: create_email_routing_rule
   → Verify: Rule created successfully

4. User: "Create a Pages project called my-site"
   → Tool: create_pages_project
   → Verify: Returns my-site.pages.dev URL

5. User: "Add custom domain www.example.com to my-site"
   → Tool: add_pages_domain
   → Verify: Returns DNS validation instructions

Result: Complete domain setup via natural language through MCP
```

**Scenario 2: Error Handling Validation**
```
1. User: "Create a zone for example.com" (already exists)
   → Tool: create_zone
   → Verify: Clear error "Zone already exists"

2. User: "Delete zone for nonexistent.com"
   → Tool: delete_zone
   → Verify: Clear error "Zone not found"

3. User: "Create Pages project called Invalid Name!"
   → Tool: create_pages_project
   → Verify: Validation error "Must be lowercase alphanumeric with hyphens only"

Result: All errors handled gracefully with clear messages
```

**Scenario 3: Pagination & Large Datasets**
```
1. User: "List all my Pages projects"
   → Tool: list_pages_projects
   → If >20 projects, verify pagination works

2. User: "List all email routing rules for example.com"
   → Tool: list_email_routing_rules
   → If >20 rules, verify pagination works

Result: Large datasets handled correctly with pagination
```

---

## Risk Assessment

### Technical Risks

#### Risk 1: API Breaking Changes

**Description:** Cloudflare may change API endpoints or response schemas without notice

**Likelihood:** Medium
**Impact:** High
**Severity:** HIGH

**Mitigation Strategies:**
- Pin Cloudflare API version in requests (use v4 explicitly)
- Implement comprehensive error handling for unexpected responses
- Monitor Cloudflare changelog and deprecation notices
- Add integration tests that will fail if API changes
- Version lock all dependencies in package.json

**Contingency Plan:**
- Maintain compatibility layer for multiple API versions
- Provide clear error messages if API response structure changes
- Release patch version quickly when breaking changes detected

---

#### Risk 2: Authentication & Permissions

**Description:** API token may lack required permissions or expire, causing tool failures

**Likelihood:** Medium
**Impact:** Medium
**Severity:** MEDIUM

**Mitigation Strategies:**
- Document exact required permissions in README
- Implement startup validation to check token permissions
- Provide clear error messages when permission denied
- Support multiple authentication methods (token, API key + email)
- Add permission check tool for users to validate their token

**Contingency Plan:**
- Provide troubleshooting guide for permission errors
- Create helper tool to list current token permissions
- Document how to create correctly-scoped tokens

---

#### Risk 3: Asynchronous Operations

**Description:** Pages deployments and Email Routing DNS propagation are async, may cause user confusion

**Likelihood:** High
**Impact:** Low
**Severity:** MEDIUM

**Mitigation Strategies:**
- Clearly document async operations in tool descriptions
- Return status URLs for polling deployment progress
- Provide clear messages like "Deployment started, check status at [URL]"
- Consider implementing status polling tools (future enhancement)
- Add examples showing how to check deployment status

**Contingency Plan:**
- Add documentation section on async operations
- Provide CLI tool for status checking outside MCP
- Consider webhooks for deployment status notifications (future)

---

#### Risk 4: Test Environment Pollution

**Description:** Integration tests may create resources that aren't cleaned up, incurring costs

**Likelihood:** Medium
**Impact:** Low
**Severity:** LOW

**Mitigation Strategies:**
- Use unique naming for test resources (timestamps, UUIDs)
- Implement robust cleanup in test teardown (`afterAll`)
- Document manual cleanup procedures
- Use separate test account to isolate test resources
- Implement `--dry-run` flag for integration tests

**Contingency Plan:**
- Provide cleanup script to remove abandoned test resources
- Monitor test account for orphaned resources
- Set billing alerts on test account

---

#### Risk 5: Rate Limiting

**Description:** Cloudflare API has rate limits (1200 requests/5 min), may cause failures under heavy use

**Likelihood:** Low
**Impact:** Medium
**Severity:** LOW

**Mitigation Strategies:**
- Implement exponential backoff on rate limit errors (429)
- Add rate limit headers to CloudflareClient responses
- Document rate limits in README
- Implement request queuing for batch operations (future)
- Cache frequently accessed data (zone lists, etc.)

**Contingency Plan:**
- Provide clear error message on rate limit with retry time
- Implement automatic retry with backoff
- Document best practices for avoiding rate limits

---

### Security Risks

#### Risk 6: API Token Exposure

**Description:** API token may be accidentally logged, committed to git, or exposed in errors

**Likelihood:** Medium
**Impact:** Critical
**Severity:** HIGH

**Mitigation Strategies:**
- Never log API token (even in debug mode)
- Mask token in error messages (show only last 4 chars)
- Add .env to .gitignore (already exists)
- Implement secret scanning in CI/CD
- Use environment variable validation without printing values
- Document secure token storage practices

**Contingency Plan:**
- Provide instructions for token rotation if exposed
- Implement token revocation check on startup
- Document incident response for token compromise

---

#### Risk 7: Destructive Operations

**Description:** Tools like `delete_zone` and `delete_pages_project` could cause data loss

**Likelihood:** Low
**Impact:** Critical
**Severity:** HIGH

**Mitigation Strategies:**
- Require explicit `confirm_deletion: true` parameter
- Mark all destructive tools with `annotations: { destructiveHint: true }`
- Provide clear warnings in tool descriptions
- Consider soft delete with grace period (future enhancement)
- Log all destructive operations for audit trail
- Implement dry-run mode for destructive operations

**Contingency Plan:**
- Document recovery procedures (contact Cloudflare support)
- Recommend regular backups of zone configurations
- Provide export tools for configuration backup

---

### Operational Risks

#### Risk 8: Email Routing Verification Delays

**Description:** Users may not verify destination emails, blocking email routing setup

**Likelihood:** High
**Impact:** Low
**Severity:** LOW

**Mitigation Strategies:**
- Provide clear instructions on verification process
- Return verification status in `list_destination_addresses`
- Document common verification issues (spam folder, etc.)
- Implement verification status check tool
- Provide troubleshooting guide for verification failures

**Contingency Plan:**
- Document how to resend verification email
- Provide alternative verification methods
- Link to Cloudflare support for verification issues

---

#### Risk 9: DNS Propagation Delays

**Description:** DNS changes (MX records, domain validation) take time to propagate

**Likelihood:** High
**Impact:** Low
**Severity:** LOW

**Mitigation Strategies:**
- Document expected propagation times (5 min - 48 hours)
- Provide DNS checking tools (dig, nslookup examples)
- Return clear status in domain/email routing tools
- Set realistic user expectations in documentation
- Consider implementing DNS propagation check tool (future)

**Contingency Plan:**
- Provide troubleshooting guide for DNS issues
- Link to online DNS propagation checkers
- Document how to verify DNS changes manually

---

#### Risk 10: Dependency Vulnerabilities

**Description:** Dependencies (axios, zod, etc.) may have security vulnerabilities

**Likelihood:** Medium
**Impact:** Medium
**Severity:** MEDIUM

**Mitigation Strategies:**
- Run `npm audit` regularly
- Enable Dependabot for automated security updates
- Pin major versions but allow patch updates
- Review dependency licenses for compatibility
- Minimize dependency count
- Use only well-maintained, popular packages

**Contingency Plan:**
- Establish SLA for security patch releases (24-48 hours)
- Document process for emergency dependency updates
- Maintain compatibility matrix for security-patched versions

---

### Risk Summary Matrix

| Risk ID | Risk Name | Severity | Mitigation Priority |
|---------|-----------|----------|---------------------|
| Risk 1 | API Breaking Changes | HIGH | 🔴 Critical |
| Risk 6 | API Token Exposure | HIGH | 🔴 Critical |
| Risk 7 | Destructive Operations | HIGH | 🔴 Critical |
| Risk 2 | Authentication & Permissions | MEDIUM | 🟡 High |
| Risk 3 | Asynchronous Operations | MEDIUM | 🟡 High |
| Risk 5 | Rate Limiting | MEDIUM | 🟡 High |
| Risk 10 | Dependency Vulnerabilities | MEDIUM | 🟡 High |
| Risk 4 | Test Environment Pollution | LOW | 🟢 Medium |
| Risk 8 | Email Verification Delays | LOW | 🟢 Medium |
| Risk 9 | DNS Propagation Delays | LOW | 🟢 Medium |

**Overall Risk Level:** MEDIUM (manageable with proper mitigation)

---

## Appendix

### A. Cloudflare API Reference Links

- **Official API Documentation:** https://developers.cloudflare.com/api/
- **Zone Management:** https://developers.cloudflare.com/api/operations/zones-post
- **Cloudflare Pages:** https://developers.cloudflare.com/api/operations/pages-project-get-projects
- **Email Routing:** https://developers.cloudflare.com/email-routing/
- **Authentication:** https://developers.cloudflare.com/fundamentals/api/get-started/create-token/

### B. Environment Variables Reference

```bash
# Required
CLOUDFLARE_API_TOKEN=your_api_token_here

# Required for Pages and Email Routing
CLOUDFLARE_ACCOUNT_ID=your_account_id_here

# Optional (defaults to Cloudflare production API)
CLOUDFLARE_API_BASE_URL=https://api.cloudflare.com/client/v4
```

**How to get CLOUDFLARE_ACCOUNT_ID:**
1. Log into Cloudflare Dashboard
2. Click any zone
3. Look in right sidebar under "Account ID"
4. Copy the 32-character hex string

### C. API Token Permissions Template

**Recommended Token Permissions for Full Functionality:**

```
Zone - Zone Settings:Read
Zone - Zone:Read
Zone - Zone:Edit
Zone - DNS:Read
Zone - DNS:Edit
Zone - SSL and Certificates:Read
Account - Cloudflare Pages:Read
Account - Cloudflare Pages:Edit
Account - Email Routing Address:Read
Account - Email Routing Address:Edit
Zone - Email Routing Rules:Read
Zone - Email Routing Rules:Edit
```

**Create token at:** https://dash.cloudflare.com/profile/api-tokens

### D. Common Error Codes

| Code | Message | Meaning | Resolution |
|------|---------|---------|------------|
| 1000 | Invalid request | Malformed request | Check request body syntax |
| 1003 | Zone not found | Zone doesn't exist | Verify zone name/ID |
| 1061 | Zone already exists | Duplicate zone | Zone already added to account |
| 9103 | Account quota exceeded | Too many zones | Upgrade plan or delete zones |
| 7003 | Invalid SSL certificate | Cert validation failed | Check cert format |
| 1004 | Cannot delete zone | Zone has dependencies | Remove dependencies first |

### E. Useful Commands for Development

```bash
# Build TypeScript
npm run build

# Run all tests
npm test

# Run tests with coverage
npm test -- --coverage

# Run specific test file
npm test -- tests/unit/tools/pages.test.ts

# Run integration tests only
npm test -- tests/integration/

# Start MCP server
npm start

# Test MCP server with test client
npm run test:client

# Lint TypeScript (if configured)
npm run lint

# Type check without building
npx tsc --noEmit
```

### F. Sample MCP Conversation

**Example: Setting up a new domain with email and Pages**

```
User: I want to add example.com to Cloudflare and set up email forwarding