import { Test, TestingModule } from '@nestjs/testing';
import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { CandidatesController } from './candidates.controller';
import { CandidatesService } from './candidates.service';

describe('CandidatesController', () => {
  let controller: CandidatesController;
  let candidatesService: CandidatesService;

  const mockUser = {
    id: 'user-123',
    email: 'recruiter@example.com',
    role: 'RECRUITER',
    companyId: 'company-123',
  };

  const mockCandidate = {
    id: 'candidate-123',
    email: 'candidate@example.com',
    fullName: 'Test Candidate',
    phone: '+1234567890',
    location: 'New York, NY',
    companyId: 'company-123',
    skills: ['JavaScript', 'React'],
    experienceYears: 5,
    currentTitle: 'Software Engineer',
    currentCompany: 'Tech Corp',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockCandidatesService = {
    findAll: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CandidatesController],
      providers: [
        {
          provide: CandidatesService,
          useValue: mockCandidatesService,
        },
      ],
    }).compile();

    controller = module.get<CandidatesController>(CandidatesController);
    candidatesService = module.get<CandidatesService>(CandidatesService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('should return paginated candidates for company', async () => {
      const paginatedResult = {
        data: [mockCandidate],
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      };
      mockCandidatesService.findAll.mockResolvedValue(paginatedResult);

      const req = { user: mockUser };
      const query = { page: 1, limit: 20 };

      const result = await controller.findAll(req, query);

      expect(mockCandidatesService.findAll).toHaveBeenCalledWith(
        mockUser.companyId,
        expect.objectContaining({ page: 1, limit: 20 })
      );
      expect(result).toEqual({
        success: true,
        data: paginatedResult.data,
        pagination: paginatedResult.pagination,
      });
    });

    it('should filter by status when provided', async () => {
      const paginatedResult = {
        data: [mockCandidate],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      mockCandidatesService.findAll.mockResolvedValue(paginatedResult);

      const req = { user: mockUser };
      const query = { page: 1, limit: 20, status: 'ACTIVE' };

      await controller.findAll(req, query);

      expect(mockCandidatesService.findAll).toHaveBeenCalledWith(
        mockUser.companyId,
        expect.objectContaining({ status: 'ACTIVE' })
      );
    });
  });

  describe('findOne', () => {
    it('should return candidate when found and belongs to company', async () => {
      mockCandidatesService.findById.mockResolvedValue(mockCandidate);

      const req = { user: mockUser };
      const result = await controller.findOne('candidate-123', req);

      expect(mockCandidatesService.findById).toHaveBeenCalledWith('candidate-123');
      expect(result).toEqual({
        success: true,
        data: mockCandidate,
      });
    });

    it('should throw NotFoundException when candidate not found', async () => {
      mockCandidatesService.findById.mockResolvedValue(null);

      const req = { user: mockUser };

      await expect(
        controller.findOne('nonexistent-id', req)
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when candidate belongs to different company', async () => {
      const otherCompanyCandidate = {
        ...mockCandidate,
        companyId: 'other-company-456',
      };
      mockCandidatesService.findById.mockResolvedValue(otherCompanyCandidate);

      const req = { user: mockUser };

      await expect(
        controller.findOne('candidate-123', req)
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('create', () => {
    const createDto = {
      email: 'new@example.com',
      fullName: 'New Candidate',
      phone: '+1234567890',
    };

    it('should create candidate with company isolation', async () => {
      const createdCandidate = {
        ...mockCandidate,
        ...createDto,
        id: 'new-candidate-id',
      };
      mockCandidatesService.create.mockResolvedValue(createdCandidate);

      const req = { user: mockUser };
      const result = await controller.create(req, createDto);

      expect(mockCandidatesService.create).toHaveBeenCalledWith({
        ...createDto,
        companyId: mockUser.companyId,
        addedById: mockUser.id,
      });
      expect(result).toEqual({
        success: true,
        data: createdCandidate,
      });
    });
  });

  describe('update', () => {
    const updateDto = {
      fullName: 'Updated Name',
      phone: '+0987654321',
    };

    it('should update candidate when belongs to company', async () => {
      mockCandidatesService.findById.mockResolvedValue(mockCandidate);
      const updatedCandidate = { ...mockCandidate, ...updateDto };
      mockCandidatesService.update.mockResolvedValue(updatedCandidate);

      const req = { user: mockUser };
      const result = await controller.update('candidate-123', req, updateDto);

      expect(mockCandidatesService.findById).toHaveBeenCalledWith('candidate-123');
      expect(mockCandidatesService.update).toHaveBeenCalledWith(
        'candidate-123',
        updateDto
      );
      expect(result).toEqual({
        success: true,
        data: updatedCandidate,
      });
    });

    it('should throw ForbiddenException when updating candidate from different company', async () => {
      const otherCompanyCandidate = {
        ...mockCandidate,
        companyId: 'other-company-456',
      };
      mockCandidatesService.findById.mockResolvedValue(otherCompanyCandidate);

      const req = { user: mockUser };

      await expect(
        controller.update('candidate-123', req, updateDto)
      ).rejects.toThrow(ForbiddenException);
      expect(mockCandidatesService.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    const adminUser = {
      ...mockUser,
      role: 'ADMIN',
    };

    it('should remove candidate when user is ADMIN and belongs to company', async () => {
      mockCandidatesService.findById.mockResolvedValue(mockCandidate);
      mockCandidatesService.remove.mockResolvedValue({ success: true });

      const req = { user: adminUser };
      const result = await controller.remove('candidate-123', req);

      expect(mockCandidatesService.findById).toHaveBeenCalledWith('candidate-123');
      expect(mockCandidatesService.remove).toHaveBeenCalledWith('candidate-123');
      expect(result).toEqual({
        success: true,
        message: 'Candidate deleted successfully',
      });
    });

    it('should throw ForbiddenException when user is not ADMIN', async () => {
      const req = { user: mockUser }; // RECRUITER

      await expect(
        controller.remove('candidate-123', req)
      ).rejects.toThrow(ForbiddenException);
      expect(mockCandidatesService.findById).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException when removing candidate from different company', async () => {
      const otherCompanyCandidate = {
        ...mockCandidate,
        companyId: 'other-company-456',
      };
      mockCandidatesService.findById.mockResolvedValue(otherCompanyCandidate);

      const req = { user: adminUser }; // Use ADMIN but different company

      await expect(controller.remove('candidate-123', req)).rejects.toThrow(
        ForbiddenException
      );
      expect(mockCandidatesService.remove).not.toHaveBeenCalled();
    });
  });

  describe('Company Isolation (IDOR Prevention)', () => {
    it('should only return candidates from the same company', async () => {
      const paginatedResult = {
        data: [mockCandidate],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      mockCandidatesService.findAll.mockResolvedValue(paginatedResult);

      const req = { user: mockUser };
      await controller.findAll(req, { page: 1, limit: 20 });

      // Verify that the companyId filter is applied
      expect(mockCandidatesService.findAll).toHaveBeenCalledWith(
        'company-123',
        expect.any(Object)
      );
    });

    it('should prevent cross-company candidate access', async () => {
      // User from company-123 tries to access candidate from company-456
      const differentCompanyCandidate = {
        ...mockCandidate,
        id: 'candidate-from-other-company',
        companyId: 'company-456',
      };
      mockCandidatesService.findById.mockResolvedValue(differentCompanyCandidate);

      const req = { user: mockUser };

      await expect(
        controller.findOne('candidate-from-other-company', req)
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
