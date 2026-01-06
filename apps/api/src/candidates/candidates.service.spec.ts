import { Test, TestingModule } from '@nestjs/testing';
import { CandidatesService } from './candidates.service';
import { PrismaService } from '../prisma/prisma.service';

// Define types for mock Prisma service
interface MockPrismaService {
  candidate: {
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
  $transaction: jest.Mock;
}

/**
 * Candidates Service Integration Tests
 *
 * Tests the service layer with mocked Prisma client.
 * For true integration tests with a database, use testcontainers.
 */
describe('CandidatesService', () => {
  let service: CandidatesService;
  let prismaService: PrismaService;

  const mockCompanyId = 'company-123';
  const mockUserId = 'user-123';

  const mockCandidate = {
    id: 'candidate-123',
    email: 'test@example.com',
    fullName: 'Test Candidate',
    phone: '+1234567890',
    location: 'New York, NY',
    skills: ['JavaScript', 'TypeScript', 'React'],
    experienceYears: 5,
    currentTitle: 'Senior Developer',
    currentCompany: 'Tech Corp',
    companyId: mockCompanyId,
    addedById: mockUserId,
    isHired: false,
    resumeUrl: null,
    linkedinUrl: null,
    portfolioUrl: null,
    source: 'LinkedIn',
    summary: 'Experienced developer',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockPrismaService: MockPrismaService = {
    candidate: {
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
    $transaction: jest.fn(),
  };

  beforeEach(async () => {
    // Reset $transaction mock to properly pass the mock prisma service to the callback
    mockPrismaService.$transaction.mockImplementation((fn) => fn(mockPrismaService));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CandidatesService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<CandidatesService>(CandidatesService);
    prismaService = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    const createData = {
      email: 'new@example.com',
      fullName: 'New Candidate',
      companyId: mockCompanyId,
      addedById: mockUserId,
      phone: '+1234567890',
      skills: ['Python', 'Django'],
    };

    it('should create a candidate with transaction', async () => {
      const createdCandidate = { ...mockCandidate, ...createData };
      mockPrismaService.candidate.create.mockResolvedValue(createdCandidate);

      const result = await service.create(createData);

      expect(mockPrismaService.$transaction).toHaveBeenCalled();
      expect(mockPrismaService.candidate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: createData.email.toLowerCase(),
            fullName: createData.fullName,
            companyId: createData.companyId,
          }),
        })
      );
      expect(result).toEqual(createdCandidate);
    });

    it('should create an activity log for the new candidate', async () => {
      const createdCandidate = { ...mockCandidate, ...createData, id: 'new-id' };
      mockPrismaService.candidate.create.mockResolvedValue(createdCandidate);

      await service.create(createData);

      expect(mockPrismaService.activity.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          entityType: 'candidate',
          entityId: createdCandidate.id,
          action: 'CANDIDATE_CREATED',
          userId: createData.addedById,
        }),
      });
    });

    it('should normalize email to lowercase', async () => {
      const dataWithUpperEmail = { ...createData, email: 'TEST@EXAMPLE.COM' };
      mockPrismaService.candidate.create.mockResolvedValue(mockCandidate);

      await service.create(dataWithUpperEmail);

      expect(mockPrismaService.candidate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'test@example.com',
          }),
        })
      );
    });
  });

  describe('findAll', () => {
    const query = { page: 1, limit: 20 };

    it('should return paginated results', async () => {
      mockPrismaService.candidate.count.mockResolvedValue(50);
      mockPrismaService.candidate.findMany.mockResolvedValue([mockCandidate]);

      const result = await service.findAll(mockCompanyId, query);

      expect(result.pagination.total).toBe(50);
      expect(result.pagination.totalPages).toBe(3);
      expect(result.pagination.hasNextPage).toBe(true);
      expect(result.pagination.hasPreviousPage).toBe(false);
    });

    it('should filter by companyId', async () => {
      mockPrismaService.candidate.count.mockResolvedValue(0);
      mockPrismaService.candidate.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, query);

      expect(mockPrismaService.candidate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            companyId: mockCompanyId,
          }),
        })
      );
    });

    it('should apply search filter', async () => {
      mockPrismaService.candidate.count.mockResolvedValue(0);
      mockPrismaService.candidate.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, { ...query, search: 'John' });

      expect(mockPrismaService.candidate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              expect.objectContaining({ fullName: { contains: 'John', mode: 'insensitive' } }),
            ]),
          }),
        })
      );
    });

    it('should apply skills filter', async () => {
      mockPrismaService.candidate.count.mockResolvedValue(0);
      mockPrismaService.candidate.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, { ...query, skills: ['JavaScript'] });

      expect(mockPrismaService.candidate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            skills: { hasSome: ['JavaScript'] },
          }),
        })
      );
    });

    it('should apply experience range filter', async () => {
      mockPrismaService.candidate.count.mockResolvedValue(0);
      mockPrismaService.candidate.findMany.mockResolvedValue([]);

      await service.findAll(mockCompanyId, { ...query, minExperience: 3, maxExperience: 7 });

      expect(mockPrismaService.candidate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            experienceYears: { gte: 3, lte: 7 },
          }),
        })
      );
    });

    it('should calculate correct pagination for last page', async () => {
      mockPrismaService.candidate.count.mockResolvedValue(45);
      mockPrismaService.candidate.findMany.mockResolvedValue([mockCandidate]);

      const result = await service.findAll(mockCompanyId, { page: 3, limit: 20 });

      expect(result.pagination.hasNextPage).toBe(false);
      expect(result.pagination.hasPreviousPage).toBe(true);
      expect(result.pagination.totalPages).toBe(3);
    });
  });

  describe('findById', () => {
    it('should return candidate with related data', async () => {
      const candidateWithRelations = {
        ...mockCandidate,
        company: { id: mockCompanyId, name: 'Test Company' },
        applications: [],
      };
      mockPrismaService.candidate.findUnique.mockResolvedValue(candidateWithRelations);

      const result = await service.findById('candidate-123');

      expect(mockPrismaService.candidate.findUnique).toHaveBeenCalledWith({
        where: { id: 'candidate-123' },
        include: expect.objectContaining({
          company: expect.any(Object),
          applications: expect.any(Object),
        }),
      });
      expect(result).toEqual(candidateWithRelations);
    });

    it('should return null for non-existent candidate', async () => {
      mockPrismaService.candidate.findUnique.mockResolvedValue(null);

      const result = await service.findById('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    it('should update candidate fields', async () => {
      const updateData = { fullName: 'Updated Name', phone: '+9876543210' };
      const updatedCandidate = { ...mockCandidate, ...updateData };
      mockPrismaService.candidate.update.mockResolvedValue(updatedCandidate);

      const result = await service.update('candidate-123', updateData);

      expect(mockPrismaService.candidate.update).toHaveBeenCalledWith({
        where: { id: 'candidate-123' },
        data: updateData,
        include: expect.any(Object),
      });
      expect(result.fullName).toBe('Updated Name');
    });

    it('should normalize email when updating', async () => {
      mockPrismaService.candidate.update.mockResolvedValue(mockCandidate);

      await service.update('candidate-123', { email: 'UPPER@CASE.COM' });

      expect(mockPrismaService.candidate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'upper@case.com',
          }),
        })
      );
    });
  });

  describe('remove', () => {
    it('should delete candidate and related activities', async () => {
      mockPrismaService.activity.deleteMany.mockResolvedValue({ count: 2 });
      mockPrismaService.candidate.delete.mockResolvedValue(mockCandidate);

      const result = await service.remove('candidate-123');

      expect(mockPrismaService.$transaction).toHaveBeenCalled();
      expect(mockPrismaService.activity.deleteMany).toHaveBeenCalledWith({
        where: { entityType: 'candidate', entityId: 'candidate-123' },
      });
      expect(mockPrismaService.candidate.delete).toHaveBeenCalledWith({
        where: { id: 'candidate-123' },
      });
    });
  });

  describe('getStats', () => {
    it('should return company candidate statistics', async () => {
      mockPrismaService.candidate.count
        .mockResolvedValueOnce(100) // total
        .mockResolvedValueOnce(15)  // hired
        .mockResolvedValueOnce(25); // this month
      mockPrismaService.candidate.groupBy = jest.fn().mockResolvedValue([
        { source: 'LinkedIn', _count: 40 },
        { source: 'Referral', _count: 30 },
      ]);
      mockPrismaService.candidate.findMany.mockResolvedValue([mockCandidate]);

      const result = await service.getStats(mockCompanyId);

      expect(result.total).toBe(100);
      expect(result.hired).toBe(15);
      expect(result.hireRate).toBe(15);
      expect(result.bySource).toEqual({
        LinkedIn: 40,
        Referral: 30,
      });
    });
  });
});
