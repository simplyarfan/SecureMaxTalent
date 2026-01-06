import { Test, TestingModule } from '@nestjs/testing';
import { ApplicationsService } from './applications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ApplicationStatus } from './dto/update-status.dto';
import { ApplicationSource } from './dto/create-application.dto';

// Define types for mock Prisma service
interface MockPrismaService {
  application: {
    create: jest.Mock;
    findUnique: jest.Mock;
    findMany: jest.Mock;
    count: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
    groupBy: jest.Mock;
  };
  candidate: {
    findUnique: jest.Mock;
    update: jest.Mock;
  };
  job: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
  };
  note: {
    create: jest.Mock;
    delete: jest.Mock;
  };
  activity: {
    create: jest.Mock;
  };
  $transaction: jest.Mock;
}

/**
 * Applications Service Integration Tests
 */
describe('ApplicationsService', () => {
  let service: ApplicationsService;
  let prismaService: PrismaService;

  const mockCompanyId = 'company-123';
  const mockUserId = 'user-123';
  const mockJobId = 'job-123';
  const mockCandidateId = 'candidate-123';

  const mockApplication = {
    id: 'application-123',
    jobId: mockJobId,
    candidateId: mockCandidateId,
    status: ApplicationStatus.NEW,
    source: ApplicationSource.DIRECT,
    coverLetter: 'I am excited to apply...',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockCandidate = {
    id: mockCandidateId,
    fullName: 'John Doe',
    email: 'john@example.com',
    phone: '+1234567890',
    location: 'New York',
    skills: ['JavaScript', 'React'],
    experienceYears: 5,
    currentTitle: 'Developer',
    currentCompany: 'Tech Corp',
  };

  const mockJob = {
    id: mockJobId,
    title: 'Software Engineer',
    companyId: mockCompanyId,
    status: 'ACTIVE',
  };

  const mockPrismaService: MockPrismaService = {
    application: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      groupBy: jest.fn(),
    },
    candidate: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    job: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    note: {
      create: jest.fn(),
      delete: jest.fn(),
    },
    activity: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    // Reset $transaction mock to properly pass the mock prisma service to the callback
    mockPrismaService.$transaction.mockImplementation((fn) => fn(mockPrismaService));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ApplicationsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<ApplicationsService>(ApplicationsService);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    const createData = {
      jobId: mockJobId,
      candidateId: mockCandidateId,
      source: ApplicationSource.DIRECT,
      coverLetter: 'I am excited to apply...',
    };

    it('should create an application with candidate snapshot', async () => {
      mockPrismaService.candidate.findUnique.mockResolvedValue(mockCandidate);
      mockPrismaService.application.create.mockResolvedValue({
        ...mockApplication,
        candidate: mockCandidate,
        job: mockJob,
      });

      const result = await service.create(createData);

      expect(mockPrismaService.$transaction).toHaveBeenCalled();
      expect(mockPrismaService.candidate.findUnique).toHaveBeenCalledWith({
        where: { id: mockCandidateId },
        select: expect.any(Object),
      });
      expect(mockPrismaService.application.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            jobId: mockJobId,
            candidateId: mockCandidateId,
            profileSnapshot: mockCandidate,
          }),
        })
      );
    });

    it('should create activity log for new application', async () => {
      mockPrismaService.candidate.findUnique.mockResolvedValue(mockCandidate);
      mockPrismaService.application.create.mockResolvedValue({
        ...mockApplication,
        id: 'new-app-id',
      });

      await service.create({ ...createData, addedById: mockUserId });

      expect(mockPrismaService.activity.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entityType: 'application',
          action: 'APPLICATION_CREATED',
          userId: mockUserId,
        }),
      });
    });

    it('should default source to RECRUITER when not provided', async () => {
      mockPrismaService.candidate.findUnique.mockResolvedValue(mockCandidate);
      mockPrismaService.application.create.mockResolvedValue(mockApplication);

      await service.create({ jobId: mockJobId, candidateId: mockCandidateId });

      expect(mockPrismaService.application.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            source: ApplicationSource.RECRUITER,
          }),
        })
      );
    });
  });

  describe('findAll', () => {
    const query = { page: 1, limit: 20 };

    it('should return paginated applications for company', async () => {
      mockPrismaService.application.count.mockResolvedValue(50);
      mockPrismaService.application.findMany.mockResolvedValue([mockApplication]);

      const result = await service.findAll(mockCompanyId, query);

      expect(result.pagination.total).toBe(50);
      expect(result.pagination.totalPages).toBe(3);
      expect(mockPrismaService.application.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            job: { companyId: mockCompanyId },
          }),
        })
      );
    });

    it('should filter by status', async () => {
      mockPrismaService.application.count.mockResolvedValue(0);
      mockPrismaService.application.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, { ...query, status: ApplicationStatus.INTERVIEW });

      expect(mockPrismaService.application.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: ApplicationStatus.INTERVIEW,
          }),
        })
      );
    });

    it('should filter by job', async () => {
      mockPrismaService.application.count.mockResolvedValue(0);
      mockPrismaService.application.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, { ...query, jobId: mockJobId });

      expect(mockPrismaService.application.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            jobId: mockJobId,
          }),
        })
      );
    });

    it('should search by candidate name or email', async () => {
      mockPrismaService.application.count.mockResolvedValue(0);
      mockPrismaService.application.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, { ...query, search: 'John' });

      expect(mockPrismaService.application.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({
                candidate: { fullName: { contains: 'John', mode: 'insensitive' } },
              }),
            ]),
          }),
        })
      );
    });
  });

  describe('findById', () => {
    it('should return application with full details', async () => {
      const applicationWithDetails = {
        ...mockApplication,
        candidate: mockCandidate,
        job: mockJob,
        interviews: [],
        notes: [],
      };
      mockPrismaService.application.findUnique.mockResolvedValue(applicationWithDetails);

      const result = await service.findById('application-123');

      expect(mockPrismaService.application.findUnique).toHaveBeenCalledWith({
        where: { id: 'application-123' },
        include: expect.objectContaining({
          candidate: expect.any(Object),
          job: expect.any(Object),
          interviews: expect.any(Object),
          notes: expect.any(Object),
        }),
      });
      expect(result).toEqual(applicationWithDetails);
    });

    it('should return null for non-existent application', async () => {
      mockPrismaService.application.findUnique.mockResolvedValue(null);

      const result = await service.findById('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('updateStatus', () => {
    it('should update application status', async () => {
      const updatedApplication = {
        ...mockApplication,
        status: ApplicationStatus.SCREENING,
      };
      mockPrismaService.application.update.mockResolvedValue(updatedApplication);

      const result = await service.updateStatus(
        'application-123',
        ApplicationStatus.SCREENING,
        mockUserId
      );

      expect(mockPrismaService.application.update).toHaveBeenCalledWith({
        where: { id: 'application-123' },
        data: { status: ApplicationStatus.SCREENING },
        include: expect.any(Object),
      });
      expect(result.status).toBe(ApplicationStatus.SCREENING);
    });

    it('should set rejection fields when rejecting', async () => {
      mockPrismaService.application.update.mockResolvedValue({
        ...mockApplication,
        status: ApplicationStatus.REJECTED,
      });

      await service.updateStatus(
        'application-123',
        ApplicationStatus.REJECTED,
        mockUserId,
        'SCREENING'
      );

      expect(mockPrismaService.application.update).toHaveBeenCalledWith({
        where: { id: 'application-123' },
        data: expect.objectContaining({
          status: ApplicationStatus.REJECTED,
          rejectedAt: expect.any(Date),
          rejectedAtStage: 'SCREENING',
        }),
        include: expect.any(Object),
      });
    });

    it('should update candidate when hired', async () => {
      mockPrismaService.application.findUnique.mockResolvedValue({
        candidateId: mockCandidateId,
        jobId: mockJobId,
      });
      mockPrismaService.application.update.mockResolvedValue({
        ...mockApplication,
        status: ApplicationStatus.HIRED,
      });

      await service.updateStatus('application-123', ApplicationStatus.HIRED, mockUserId);

      expect(mockPrismaService.candidate.update).toHaveBeenCalledWith({
        where: { id: mockCandidateId },
        data: expect.objectContaining({
          isHired: true,
          hiredAt: expect.any(Date),
          hiredJobId: mockJobId,
        }),
      });
    });

    it('should create activity log for status change', async () => {
      mockPrismaService.application.update.mockResolvedValue({
        ...mockApplication,
        status: ApplicationStatus.INTERVIEW,
      });

      await service.updateStatus('application-123', ApplicationStatus.INTERVIEW, mockUserId);

      expect(mockPrismaService.activity.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entityType: 'application',
          action: `STATUS_CHANGED_TO_${ApplicationStatus.INTERVIEW}`,
          userId: mockUserId,
        }),
      });
    });
  });

  describe('addNote', () => {
    it('should add note to application', async () => {
      const noteData = {
        applicationId: 'application-123',
        userId: mockUserId,
        content: 'Great candidate!',
      };
      const createdNote = { id: 'note-123', ...noteData, user: { id: mockUserId, fullName: 'John' } };
      mockPrismaService.note.create.mockResolvedValue(createdNote);

      const result = await service.addNote(noteData);

      expect(mockPrismaService.note.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          applicationId: noteData.applicationId,
          content: noteData.content,
          isPrivate: false,
        }),
        include: expect.any(Object),
      });
      expect(result).toEqual(createdNote);
    });

    it('should create activity log for non-private notes', async () => {
      mockPrismaService.note.create.mockResolvedValue({ id: 'note-123' });

      await service.addNote({
        applicationId: 'application-123',
        userId: mockUserId,
        content: 'Public note',
        isPrivate: false,
      });

      expect(mockPrismaService.activity.create).toHaveBeenCalled();
    });

    it('should not create activity log for private notes', async () => {
      mockPrismaService.note.create.mockResolvedValue({ id: 'note-123' });

      await service.addNote({
        applicationId: 'application-123',
        userId: mockUserId,
        content: 'Private note',
        isPrivate: true,
      });

      expect(mockPrismaService.activity.create).not.toHaveBeenCalled();
    });
  });

  describe('getStats', () => {
    it('should return application statistics for company', async () => {
      mockPrismaService.job.findMany.mockResolvedValue([{ id: mockJobId }]);
      mockPrismaService.application.count.mockResolvedValue(100);
      mockPrismaService.application.groupBy
        .mockResolvedValueOnce([
          { status: ApplicationStatus.NEW, _count: 30 },
          { status: ApplicationStatus.HIRED, _count: 10 },
        ])
        .mockResolvedValueOnce([
          { source: ApplicationSource.DIRECT, _count: 50 },
          { source: ApplicationSource.LINKEDIN, _count: 30 },
        ]);
      mockPrismaService.application.findMany.mockResolvedValue([mockApplication]);

      const result = await service.getStats(mockCompanyId);

      expect(result.total).toBe(100);
      expect(result.byStatus).toEqual({
        NEW: 30,
        HIRED: 10,
      });
      expect(result.conversionRate).toBe(10); // 10/100 = 10%
    });
  });

  describe('Company Verification Helpers', () => {
    it('getJobById should return job with company info', async () => {
      mockPrismaService.job.findUnique.mockResolvedValue(mockJob);

      const result = await service.getJobById(mockJobId);

      expect(mockPrismaService.job.findUnique).toHaveBeenCalledWith({
        where: { id: mockJobId },
        select: { id: true, companyId: true, title: true, status: true },
      });
      expect(result).toEqual(mockJob);
    });

    it('getCandidateById should return candidate with company info', async () => {
      mockPrismaService.candidate.findUnique.mockResolvedValue({
        id: mockCandidateId,
        companyId: mockCompanyId,
        fullName: 'John',
        email: 'john@example.com',
      });

      const result = await service.getCandidateById(mockCandidateId);

      expect(mockPrismaService.candidate.findUnique).toHaveBeenCalledWith({
        where: { id: mockCandidateId },
        select: { id: true, companyId: true, fullName: true, email: true },
      });
    });
  });
});
