import { Test, TestingModule } from '@nestjs/testing';
import { JobsService } from './jobs.service';
import { PrismaService } from '../prisma/prisma.service';
import { JobStatus } from './dto/update-job.dto';

// Define types for mock Prisma service
interface MockPrismaService {
  job: {
    create: jest.Mock;
    findUnique: jest.Mock;
    findMany: jest.Mock;
    count: jest.Mock;
    update: jest.Mock;
    delete: jest.Mock;
    groupBy: jest.Mock;
  };
  activity: {
    create: jest.Mock;
    deleteMany: jest.Mock;
  };
  application: {
    groupBy: jest.Mock;
  };
  $transaction: jest.Mock;
}

/**
 * Jobs Service Integration Tests
 *
 * Tests the service layer with mocked Prisma client.
 */
describe('JobsService', () => {
  let service: JobsService;
  let prismaService: PrismaService;

  const mockCompanyId = 'company-123';
  const mockUserId = 'user-123';

  const mockJob = {
    id: 'job-123',
    title: 'Software Engineer',
    description: 'Build amazing software',
    location: 'Remote',
    department: 'Engineering',
    employmentType: 'FULL_TIME',
    status: JobStatus.DRAFT,
    salaryMin: 80000,
    salaryMax: 120000,
    salaryCurrency: 'USD',
    requirements: ['5+ years experience', 'CS degree'],
    benefits: ['Health insurance', '401k'],
    requiredSkills: ['JavaScript', 'React'],
    preferredSkills: ['TypeScript', 'Node.js'],
    companyId: mockCompanyId,
    createdById: mockUserId,
    publishedAt: null,
    closedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockPrismaService: MockPrismaService = {
    job: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      groupBy: jest.fn(),
    },
    activity: {
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    application: {
      groupBy: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    // Reset $transaction mock to properly pass the mock prisma service to the callback
    mockPrismaService.$transaction.mockImplementation((fn) => fn(mockPrismaService));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<JobsService>(JobsService);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    const createData = {
      title: 'Frontend Developer',
      description: 'Build user interfaces',
      location: 'New York, NY',
      companyId: mockCompanyId,
      createdById: mockUserId,
      department: 'Engineering',
      requirements: ['3+ years React'],
    };

    it('should create a job with transaction', async () => {
      const createdJob = { ...mockJob, ...createData };
      mockPrismaService.job.create.mockResolvedValue(createdJob);

      const result = await service.create(createData);

      expect(mockPrismaService.$transaction).toHaveBeenCalled();
      expect(mockPrismaService.job.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            title: createData.title,
            description: createData.description,
            companyId: createData.companyId,
          }),
        })
      );
      expect(result).toEqual(createdJob);
    });

    it('should create an activity log for the new job', async () => {
      const createdJob = { ...mockJob, ...createData, id: 'new-job-id' };
      mockPrismaService.job.create.mockResolvedValue(createdJob);

      await service.create(createData);

      expect(mockPrismaService.activity.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entityType: 'job',
          entityId: createdJob.id,
          action: 'JOB_CREATED',
          userId: createData.createdById,
        }),
      });
    });

    it('should set default salaryCurrency to USD', async () => {
      mockPrismaService.job.create.mockResolvedValue(mockJob);

      await service.create({ ...createData, salaryCurrency: undefined });

      expect(mockPrismaService.job.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            salaryCurrency: 'USD',
          }),
        })
      );
    });
  });

  describe('findAll', () => {
    const query = { page: 1, limit: 20 };

    it('should return paginated results', async () => {
      mockPrismaService.job.count.mockResolvedValue(50);
      mockPrismaService.job.findMany.mockResolvedValue([mockJob]);

      const result = await service.findAll(mockCompanyId, query);

      expect(result.pagination.total).toBe(50);
      expect(result.pagination.totalPages).toBe(3);
      expect(result.pagination.hasNextPage).toBe(true);
    });

    it('should filter by companyId', async () => {
      mockPrismaService.job.count.mockResolvedValue(0);
      mockPrismaService.job.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, query);

      expect(mockPrismaService.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: mockCompanyId,
          }),
        })
      );
    });

    it('should filter by status', async () => {
      mockPrismaService.job.count.mockResolvedValue(0);
      mockPrismaService.job.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, { ...query, status: JobStatus.ACTIVE });

      expect(mockPrismaService.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: JobStatus.ACTIVE,
          }),
        })
      );
    });

    it('should apply search filter', async () => {
      mockPrismaService.job.count.mockResolvedValue(0);
      mockPrismaService.job.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, { ...query, search: 'Engineer' });

      expect(mockPrismaService.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ title: { contains: 'Engineer', mode: 'insensitive' } }),
            ]),
          }),
        })
      );
    });

    it('should filter by department', async () => {
      mockPrismaService.job.count.mockResolvedValue(0);
      mockPrismaService.job.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, { ...query, department: 'Engineering' });

      expect(mockPrismaService.job.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            department: { contains: 'Engineering', mode: 'insensitive' },
          }),
        })
      );
    });
  });

  describe('findById', () => {
    it('should return job with related data', async () => {
      const jobWithRelations = {
        ...mockJob,
        company: { id: mockCompanyId, name: 'Test Company', slug: 'test-company' },
        createdBy: { id: mockUserId, fullName: 'John Doe' },
      };
      mockPrismaService.job.findUnique.mockResolvedValue(jobWithRelations);

      const result = await service.findById('job-123');

      expect(mockPrismaService.job.findUnique).toHaveBeenCalledWith({
        where: { id: 'job-123' },
        include: expect.objectContaining({
          company: expect.any(Object),
          createdBy: expect.any(Object),
        }),
      });
      expect(result).toEqual(jobWithRelations);
    });

    it('should return null for non-existent job', async () => {
      mockPrismaService.job.findUnique.mockResolvedValue(null);

      const result = await service.findById('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    it('should update job fields', async () => {
      const updateData = { title: 'Senior Engineer', salaryMax: 150000 };
      const updatedJob = { ...mockJob, ...updateData };
      mockPrismaService.job.update.mockResolvedValue(updatedJob);

      const result = await service.update('job-123', updateData);

      expect(mockPrismaService.job.update).toHaveBeenCalledWith({
        where: { id: 'job-123' },
        data: updateData,
        include: expect.any(Object),
      });
      expect(result.title).toBe('Senior Engineer');
    });
  });

  describe('publish', () => {
    it('should set job status to ACTIVE and set publishedAt', async () => {
      const publishedJob = { ...mockJob, status: JobStatus.ACTIVE, publishedAt: new Date() };
      mockPrismaService.job.update.mockResolvedValue(publishedJob);

      const result = await service.publish('job-123');

      expect(mockPrismaService.job.update).toHaveBeenCalledWith({
        where: { id: 'job-123' },
        data: {
          status: JobStatus.ACTIVE,
          publishedAt: expect.any(Date),
        },
        include: expect.any(Object),
      });
      expect(result.status).toBe(JobStatus.ACTIVE);
    });
  });

  describe('archive', () => {
    it('should set job status to ARCHIVED and set closedAt', async () => {
      const archivedJob = { ...mockJob, status: JobStatus.ARCHIVED, closedAt: new Date() };
      mockPrismaService.job.update.mockResolvedValue(archivedJob);

      const result = await service.archive('job-123');

      expect(mockPrismaService.job.update).toHaveBeenCalledWith({
        where: { id: 'job-123' },
        data: {
          status: JobStatus.ARCHIVED,
          closedAt: expect.any(Date),
        },
        include: expect.any(Object),
      });
      expect(result.status).toBe(JobStatus.ARCHIVED);
    });
  });

  describe('remove', () => {
    it('should delete job and related activities', async () => {
      mockPrismaService.activity.deleteMany.mockResolvedValue({ count: 2 });
      mockPrismaService.job.delete.mockResolvedValue(mockJob);

      await service.remove('job-123');

      expect(mockPrismaService.$transaction).toHaveBeenCalled();
      expect(mockPrismaService.activity.deleteMany).toHaveBeenCalledWith({
        where: { entityType: 'job', entityId: 'job-123' },
      });
      expect(mockPrismaService.job.delete).toHaveBeenCalledWith({
        where: { id: 'job-123' },
      });
    });
  });

  describe('getStats', () => {
    it('should return company job statistics', async () => {
      mockPrismaService.job.count.mockResolvedValue(25);
      mockPrismaService.job.groupBy.mockResolvedValue([
        { status: JobStatus.ACTIVE, _count: 10 },
        { status: JobStatus.DRAFT, _count: 8 },
        { status: JobStatus.ARCHIVED, _count: 7 },
      ]);
      mockPrismaService.job.findMany.mockResolvedValue([mockJob]);
      mockPrismaService.application.groupBy.mockResolvedValue([
        { status: 'NEW', _count: 50 },
        { status: 'INTERVIEW', _count: 20 },
      ]);

      const result = await service.getStats(mockCompanyId);

      expect(result.total).toBe(25);
      expect(result.byStatus).toEqual({
        ACTIVE: 10,
        DRAFT: 8,
        ARCHIVED: 7,
      });
      expect(result.applicationStats).toEqual({
        NEW: 50,
        INTERVIEW: 20,
      });
    });
  });
});
