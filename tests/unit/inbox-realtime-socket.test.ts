import { InboxGateway } from '../../apps/api/src/modules/inbox/inbox.gateway';

describe('InboxGateway Real-Time Room Joining & Tenant Isolation', () => {
  let gateway: InboxGateway;
  let jwtServiceMock: any;
  let prismaMock: any;

  beforeEach(() => {
    jwtServiceMock = {
      verify: jest.fn().mockReturnValue({ sub: 'user-1' }),
    };

    prismaMock = {
      session: { findUnique: jest.fn().mockResolvedValue(null) },
      user: { findUnique: jest.fn() },
      organization: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
      },
    };

    gateway = new InboxGateway(jwtServiceMock, prismaMock);
    (gateway as any).server = {
      to: jest.fn().mockReturnValue({ emit: jest.fn() }),
      sockets: new Map(),
    };
  });

  function createFakeSocket(opts?: { cookie?: string; auth?: Record<string, any> }) {
    const joined: string[] = [];
    return {
      id: 'sock-1',
      handshake: {
        headers: { cookie: opts?.cookie || 'cvz_access=valid.jwt.token' },
        auth: opts?.auth || {},
        query: {},
      },
      join: jest.fn((room: string) => joined.push(room)),
      disconnect: jest.fn(),
      emit: jest.fn(),
      joined,
    } as any;
  }

  it('joins requested workspace org room for Super Admin with 0 memberships', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'admin-1',
      email: 'admin@convoza.io',
      isActive: true,
      isSuperAdmin: true,
      memberships: [],
    });
    prismaMock.organization.findUnique.mockResolvedValue({ id: 'org-ess-1' });

    const socket = createFakeSocket({ auth: { organizationId: 'org-ess-1' } });
    await gateway.handleConnection(socket);

    expect(socket.disconnect).not.toHaveBeenCalled();
    expect(socket.joined).toEqual(['org_org-ess-1', 'org_org-ess-1_full']);
  });

  it('falls back to default organization room for Super Admin when handshake has no orgId', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'admin-1',
      email: 'admin@convoza.io',
      isActive: true,
      isSuperAdmin: true,
      memberships: [],
    });
    prismaMock.organization.findFirst.mockResolvedValue({ id: 'org-default-1' });

    const socket = createFakeSocket();
    await gateway.handleConnection(socket);

    expect(socket.disconnect).not.toHaveBeenCalled();
    expect(socket.joined).toEqual(['org_org-default-1', 'org_org-default-1_full']);
  });

  it('blocks non-superadmin users from joining another tenant room via org:join (IDOR guard)', async () => {
    const socket = createFakeSocket();
    socket.user = {
      id: 'agent-1',
      isSuperAdmin: false,
      memberships: [
        {
          organizationId: 'org-a',
          role: 'AGENT',
          organization: { id: 'org-a', maskAgentPhones: true },
        },
      ],
    };

    await gateway.handleOrgJoin(socket, { organizationId: 'org-b-foreign' });
    expect(socket.joined).toEqual([]);

    await gateway.handleOrgJoin(socket, { organizationId: 'org-a' });
    expect(socket.joined).toEqual(['org_org-a', 'org_org-a_masked']);
  });
});
