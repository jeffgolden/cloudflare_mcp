// tests/unit/tools/pages.test.ts
import nock from 'nock';
import { getPagesTools } from '../../../src/tools/pages.js';
import { CloudflareClient } from '../../../src/cloudflare-client.js';

describe('Cloudflare Pages Tools', () => {
  let client: CloudflareClient;
  let tools: ReturnType<typeof getPagesTools>;
  const TEST_ACCOUNT_ID = 'test-account-id';

  beforeAll(() => {
    process.env.CLOUDFLARE_API_TOKEN = 'test-token';
    process.env.CLOUDFLARE_ACCOUNT_ID = TEST_ACCOUNT_ID;
  });

  beforeEach(() => {
    client = new CloudflareClient();
    tools = getPagesTools(client);
    nock.cleanAll();
  });

  afterEach(() => {
    nock.cleanAll();
  });

  afterAll(() => {
    delete process.env.CLOUDFLARE_API_TOKEN;
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
  });

  // ─────────────────────────────────────────────────────────────
  // list_pages_projects
  // ─────────────────────────────────────────────────────────────
  describe('list_pages_projects', () => {
    it('should list all projects successfully', async () => {
      const mockProjects = [
        {
          name: 'my-site',
          subdomain: 'my-site.pages.dev',
          domains: ['example.com'],
          created_on: '2025-01-01T00:00:00Z',
          production_branch: 'main',
          latest_deployment: {
            id: 'deploy-123',
            environment: 'production',
            created_on: '2025-01-01T00:00:00Z',
            latest_stage: { status: 'success' },
          },
        },
      ];

      nock('https://api.cloudflare.com')
        .get(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects`)
        .query({ page: 1, per_page: 20 })
        .reply(200, { success: true, result: mockProjects, errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/list_pages_projects'].handler({});
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.projects).toHaveLength(1);
      expect(parsed.projects[0].name).toBe('my-site');
      expect(parsed.projects[0].subdomain).toBe('my-site.pages.dev');
    });

    it('should return empty list when no projects exist', async () => {
      nock('https://api.cloudflare.com')
        .get(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects`)
        .query({ page: 1, per_page: 20 })
        .reply(200, { success: true, result: [], errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/list_pages_projects'].handler({});
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.projects).toHaveLength(0);
      expect(parsed.count).toBe(0);
    });
  });

  // ─────────────────────────────────────────────────────────────
  // create_pages_project
  // ─────────────────────────────────────────────────────────────
  describe('create_pages_project', () => {
    it('should create a project successfully', async () => {
      const mockResponse = {
        id: 'project-123',
        name: 'my-site',
        subdomain: 'my-site.pages.dev',
        production_branch: 'main',
        created_on: '2025-01-01T00:00:00Z',
      };

      nock('https://api.cloudflare.com')
        .post(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects`, {
          name: 'my-site',
          production_branch: 'main',
        })
        .reply(200, { success: true, result: mockResponse, errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/create_pages_project'].handler({
        name: 'my-site',
      });
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.success).toBe(true);
      expect(parsed.project.name).toBe('my-site');
      expect(parsed.project.subdomain).toBe('my-site.pages.dev');
      expect(parsed.message).toContain('my-site.pages.dev');
    });

    it('should validate project name format', async () => {
      await expect(
        tools.tools['cloudflare-dns-mcp/create_pages_project'].handler({
          name: 'Invalid Name!',
        })
      ).rejects.toThrow();
    });

    it('should throw error when project already exists', async () => {
      nock('https://api.cloudflare.com')
        .post(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects`)
        .reply(400, {
          success: false,
          errors: [{ code: 1006, message: 'Project already exists' }],
          messages: [],
          result: null,
        });

      await expect(
        tools.tools['cloudflare-dns-mcp/create_pages_project'].handler({
          name: 'existing-project',
        })
      ).rejects.toThrow('already exists');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // get_pages_project
  // ─────────────────────────────────────────────────────────────
  describe('get_pages_project', () => {
    it('should get project details successfully', async () => {
      const mockProject = {
        id: 'project-123',
        name: 'my-site',
        subdomain: 'my-site.pages.dev',
        production_branch: 'main',
        domains: [{ name: 'example.com', status: 'active' }],
        build_config: { build_command: 'npm run build' },
      };

      nock('https://api.cloudflare.com')
        .get(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects/my-site`)
        .reply(200, { success: true, result: mockProject, errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/get_pages_project'].handler({
        project_name: 'my-site',
      });
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.name).toBe('my-site');
      expect(parsed.subdomain).toBe('my-site.pages.dev');
    });

    it('should throw error when project not found', async () => {
      nock('https://api.cloudflare.com')
        .get(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects/nonexistent`)
        .reply(404, {
          success: false,
          errors: [{ code: 1001, message: 'Project not found' }],
          messages: [],
          result: null,
        });

      await expect(
        tools.tools['cloudflare-dns-mcp/get_pages_project'].handler({
          project_name: 'nonexistent',
        })
      ).rejects.toThrow('not found');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // delete_pages_project
  // ─────────────────────────────────────────────────────────────
  describe('delete_pages_project', () => {
    it('should delete project successfully with confirmation', async () => {
      nock('https://api.cloudflare.com')
        .delete(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects/my-site`)
        .reply(200, { success: true, result: null, errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/delete_pages_project'].handler({
        project_name: 'my-site',
        confirm_deletion: true,
      });
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.success).toBe(true);
      expect(parsed.message).toContain('my-site');
    });

    it('should require confirm_deletion flag', async () => {
      await expect(
        tools.tools['cloudflare-dns-mcp/delete_pages_project'].handler({
          project_name: 'my-site',
          confirm_deletion: false,
        })
      ).rejects.toThrow('Must set confirm_deletion: true');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // create_pages_deployment
  // ─────────────────────────────────────────────────────────────
  describe('create_pages_deployment', () => {
    it('should create deployment successfully', async () => {
      const mockDeployment = {
        id: 'deploy-123',
        url: 'abc123.my-site.pages.dev',
        environment: 'production',
        created_on: '2025-01-01T00:00:00Z',
        stages: [{ name: 'build', status: 'active' }],
      };

      nock('https://api.cloudflare.com')
        .post(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects/my-site/deployments`)
        .reply(200, { success: true, result: mockDeployment, errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/create_pages_deployment'].handler({
        project_name: 'my-site',
      });
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.success).toBe(true);
      expect(parsed.deployment.id).toBe('deploy-123');
      expect(parsed.deployment.url).toBe('abc123.my-site.pages.dev');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // list_pages_deployments
  // ─────────────────────────────────────────────────────────────
  describe('list_pages_deployments', () => {
    it('should list deployments successfully', async () => {
      const mockDeployments = [
        {
          id: 'deploy-123',
          url: 'abc123.my-site.pages.dev',
          environment: 'production',
          created_on: '2025-01-01T00:00:00Z',
          latest_stage: { status: 'success' },
          deployment_trigger: {
            metadata: { branch: 'main', commit_message: 'Deploy' },
          },
        },
      ];

      nock('https://api.cloudflare.com')
        .get(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects/my-site/deployments`)
        .query({ page: 1, per_page: 20 })
        .reply(200, { success: true, result: mockDeployments, errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/list_pages_deployments'].handler({
        project_name: 'my-site',
      });
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.deployments).toHaveLength(1);
      expect(parsed.deployments[0].id).toBe('deploy-123');
      expect(parsed.deployments[0].status).toBe('success');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // list_pages_domains
  // ─────────────────────────────────────────────────────────────
  describe('list_pages_domains', () => {
    it('should list custom domains successfully', async () => {
      const mockDomains = [
        {
          id: 'domain-123',
          name: 'example.com',
          status: 'active',
          validation_data: { status: 'verified' },
          certificate: { status: 'active' },
          created_on: '2025-01-01T00:00:00Z',
        },
      ];

      nock('https://api.cloudflare.com')
        .get(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects/my-site/domains`)
        .reply(200, { success: true, result: mockDomains, errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/list_pages_domains'].handler({
        project_name: 'my-site',
      });
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.domains).toHaveLength(1);
      expect(parsed.domains[0].name).toBe('example.com');
      expect(parsed.domains[0].status).toBe('active');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // add_pages_domain
  // ─────────────────────────────────────────────────────────────
  describe('add_pages_domain', () => {
    it('should add custom domain successfully', async () => {
      const mockResponse = {
        id: 'domain-123',
        name: 'example.com',
        status: 'pending',
        validation_data: {
          status: 'pending',
          method: 'txt',
          txt_name: '_cf-custom-hostname.example.com',
          txt_value: 'verify-123',
        },
      };

      nock('https://api.cloudflare.com')
        .post(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects/my-site/domains`, {
          name: 'example.com',
        })
        .reply(200, { success: true, result: mockResponse, errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/add_pages_domain'].handler({
        project_name: 'my-site',
        domain_name: 'example.com',
      });
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.success).toBe(true);
      expect(parsed.domain.name).toBe('example.com');
      expect(parsed.validation.txt_name).toBe('_cf-custom-hostname.example.com');
    });

    it('should validate domain name format', async () => {
      await expect(
        tools.tools['cloudflare-dns-mcp/add_pages_domain'].handler({
          project_name: 'my-site',
          domain_name: 'INVALID DOMAIN!',
        })
      ).rejects.toThrow();
    });
  });

  // ─────────────────────────────────────────────────────────────
  // delete_pages_domain
  // ─────────────────────────────────────────────────────────────
  describe('delete_pages_domain', () => {
    it('should delete domain successfully', async () => {
      nock('https://api.cloudflare.com')
        .delete(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects/my-site/domains/example.com`)
        .reply(200, { success: true, result: null, errors: [], messages: [] });

      const result = await tools.tools['cloudflare-dns-mcp/delete_pages_domain'].handler({
        project_name: 'my-site',
        domain_name: 'example.com',
      });
      const parsed = JSON.parse(result.content[0].text);

      expect(parsed.success).toBe(true);
      expect(parsed.message).toContain('example.com');
    });

    it('should throw error when domain not found', async () => {
      nock('https://api.cloudflare.com')
        .delete(`/client/v4/accounts/${TEST_ACCOUNT_ID}/pages/projects/my-site/domains/nonexistent.com`)
        .reply(404, {
          success: false,
          errors: [{ message: 'Domain not found' }],
          messages: [],
          result: null,
        });

      await expect(
        tools.tools['cloudflare-dns-mcp/delete_pages_domain'].handler({
          project_name: 'my-site',
          domain_name: 'nonexistent.com',
        })
      ).rejects.toThrow('not found');
    });
  });
});
