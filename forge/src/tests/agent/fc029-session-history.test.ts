import { listAgentSessionsForUser, deleteAgentSessionForUser } from "@/lib/ai/agent/session-service";
import { continueAgentSession } from "@/lib/ai/agent/orchestrator";
import { AgentSessionStatus } from "@prisma/client";

jest.mock("server-only", () => ({}));

const mockFindMany = jest.fn();
const mockFindFirst = jest.fn();
const mockDelete = jest.fn();
const mockDeleteMany = jest.fn();
const mockUpdate = jest.fn();
const mockTransaction = jest.fn();

jest.mock("@/lib/prisma/extended", () => ({
  prisma: {
    agentSession: {
      findMany: (...args: unknown[]) => mockFindMany(...args),
      findFirst: (...args: unknown[]) => mockFindFirst(...args),
      delete: (...args: unknown[]) => mockDelete(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    },
    agentOutboxEvent: {
      deleteMany: (...args: unknown[]) => mockDeleteMany(...args),
    },
    $transaction: (fn: (tx: unknown) => unknown) => mockTransaction(fn),
  },
}));

jest.mock("@/lib/prisma/db", () => ({
  db: {
    $transaction: (fn: (tx: unknown) => unknown) => mockTransaction(fn),
  },
}));

const mockCreateMessage = jest.fn();
jest.mock("@/lib/ai/agent/services/message-service", () => ({
  createMessage: (...args: unknown[]) => mockCreateMessage(...args),
}));

const mockRecordAgentEvent = jest.fn();
jest.mock("@/lib/ai/agent/outbox", () => ({
  recordAgentEvent: (...args: unknown[]) => mockRecordAgentEvent(...args),
}));

describe("FC-029: Agent Session History, Continuation & Safe Deletion", () => {
  const orgId = "org_alpha_123";
  const userId = "user_alice_456";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("listAgentSessionsForUser", () => {
    it("strictly scopes sessions to both orgId and userId", async () => {
      mockFindMany.mockResolvedValueOnce([
        {
          id: "session-1",
          orgId,
          userId,
          status: AgentSessionStatus.COMPLETED,
          currentStep: 3,
          createdAt: new Date("2026-11-28T10:00:00Z"),
          updatedAt: new Date("2026-11-28T10:05:00Z"),
          messages: [{ message: { role: "user", content: "Analyze my high priority tasks" } }],
          _count: { messages: 4, toolExecutions: 2 },
        },
      ]);

      const result = await listAgentSessionsForUser({ orgId, userId, limit: 10 });

      expect(mockFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            orgId,
            userId,
          },
          orderBy: { updatedAt: "desc" },
          take: 10,
        })
      );
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("session-1");
    });
  });

  describe("deleteAgentSessionForUser", () => {
    it("refuses deletion of a RUNNING session with ACTIVE_SESSION code", async () => {
      mockTransaction.mockImplementationOnce(async (callback) => {
        const tx = {
          agentSession: {
            findFirst: jest.fn().mockResolvedValueOnce({
              id: "session-running",
              status: AgentSessionStatus.RUNNING,
            }),
          },
          agentOutboxEvent: {
            deleteMany: mockDeleteMany,
          },
        };
        return callback(tx);
      });

      const res = await deleteAgentSessionForUser({
        sessionId: "session-running",
        orgId,
        userId,
      });

      expect(res.ok).toBe(false);
      expect(res.code).toBe("ACTIVE_SESSION");
      expect(mockDeleteMany).not.toHaveBeenCalled();
    });

    it("refuses deletion of a WAITING_CONFIRMATION session", async () => {
      mockTransaction.mockImplementationOnce(async (callback) => {
        const tx = {
          agentSession: {
            findFirst: jest.fn().mockResolvedValueOnce({
              id: "session-waiting",
              status: AgentSessionStatus.WAITING_CONFIRMATION,
            }),
          },
        };
        return callback(tx);
      });

      const res = await deleteAgentSessionForUser({
        sessionId: "session-waiting",
        orgId,
        userId,
      });

      expect(res.ok).toBe(false);
      expect(res.code).toBe("ACTIVE_SESSION");
    });

    it("returns NOT_FOUND if session does not belong to user or org", async () => {
      mockTransaction.mockImplementationOnce(async (callback) => {
        const tx = {
          agentSession: {
            findFirst: jest.fn().mockResolvedValueOnce(null),
          },
        };
        return callback(tx);
      });

      const res = await deleteAgentSessionForUser({
        sessionId: "session-other",
        orgId,
        userId,
      });

      expect(res.ok).toBe(false);
      expect(res.code).toBe("NOT_FOUND");
    });

    it("safely cascades deletion and cleans up outbox events for completed session", async () => {
      const txMock = {
        agentSession: {
          findFirst: jest.fn().mockResolvedValueOnce({
            id: "session-completed",
            status: AgentSessionStatus.COMPLETED,
          }),
          delete: jest.fn().mockResolvedValueOnce({ id: "session-completed" }),
        },
        agentOutboxEvent: {
          deleteMany: jest.fn().mockResolvedValueOnce({ count: 2 }),
        },
      };

      mockTransaction.mockImplementationOnce(async (callback) => {
        return callback(txMock);
      });

      const res = await deleteAgentSessionForUser({
        sessionId: "session-completed",
        orgId,
        userId,
      });

      expect(res.ok).toBe(true);
      expect(txMock.agentOutboxEvent.deleteMany).toHaveBeenCalledWith({
        where: { sessionId: "session-completed" },
      });
      expect(txMock.agentSession.delete).toHaveBeenCalledWith({
        where: { id: "session-completed" },
      });
    });
  });

  describe("continueAgentSession", () => {
    it("rejects continuation if session is not owned by user/org", async () => {
      mockTransaction.mockImplementationOnce(async (callback) => {
        const tx = {
          agentSession: {
            findFirst: jest.fn().mockResolvedValueOnce(null),
          },
        };
        return callback(tx);
      });

      await expect(
        continueAgentSession({
          sessionId: "session-unknown",
          orgId,
          userId,
          message: { role: "user", content: "Can you proceed?" },
        })
      ).rejects.toThrow("Session 'session-unknown' not found for user in organization.");
    });

    it("rejects continuation if session is currently RUNNING", async () => {
      mockTransaction.mockImplementationOnce(async (callback) => {
        const tx = {
          agentSession: {
            findFirst: jest.fn().mockResolvedValueOnce({
              id: "session-running",
              status: AgentSessionStatus.RUNNING,
              currentStep: 2,
            }),
          },
        };
        return callback(tx);
      });

      await expect(
        continueAgentSession({
          sessionId: "session-running",
          orgId,
          userId,
          message: { role: "user", content: "Keep going" },
        })
      ).rejects.toThrow("Session is currently processing a turn. Please wait.");
    });

    it("resumes session, appends message and emits AGENT_LOOP_REQUESTED outbox event atomically", async () => {
      const txMock = {
        agentSession: {
          findFirst: jest.fn().mockResolvedValueOnce({
            id: "session-ready",
            status: AgentSessionStatus.COMPLETED,
            currentStep: 4,
          }),
          update: jest.fn().mockResolvedValueOnce({
            id: "session-ready",
            status: AgentSessionStatus.RUNNING,
            currentStep: 4,
          }),
        },
      };

      mockTransaction.mockImplementationOnce(async (callback) => {
        return callback(txMock);
      });

      const res = await continueAgentSession({
        sessionId: "session-ready",
        orgId,
        userId,
        message: { role: "user", content: "What is next?" },
      });

      expect(txMock.agentSession.update).toHaveBeenCalledWith({
        where: { id: "session-ready" },
        data: {
          status: AgentSessionStatus.RUNNING,
          errorMessage: null,
          terminalReason: null,
        },
      });

      expect(mockCreateMessage).toHaveBeenCalledWith({
        sessionId: "session-ready",
        step: 4,
        message: { role: "user", content: "What is next?" },
        tx: txMock,
      });

      expect(mockRecordAgentEvent).toHaveBeenCalledWith({
        tx: txMock,
        eventType: "AGENT_LOOP_REQUESTED",
        sessionId: "session-ready",
        aggregateId: "session-ready:step:4",
        payload: { orgId, sessionId: "session-ready", expectedStep: 4 },
      });

      expect(res.status).toBe(AgentSessionStatus.RUNNING);
    });
  });
});
