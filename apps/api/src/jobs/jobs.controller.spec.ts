import { Test, TestingModule } from '@nestjs/testing';
import {
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { EmploymentType } from './dto/create-job.dto';
import { JobStatus } from './dto/update-job.dto';

describe('JobsController', () => {
  let controller: JobsController;
  let jobsService: JobsService;

  const mockAdminUser = {
    id: 'user-123',
    email: 'admin@example.com',
    role: 'ADMIN',
    companyId: 'company-123',
  };

  const mockRecruiterUser = {
    id: 'user-456',
    email: 'recruiter@example.com',
    role: 'RECRUITER',
    companyId: 'company-123',
  };

  const mockViewerUser = {
    id: 'user-789',
    email: 'viewer@example.com',
    role: 'VIEWER',
    companyId: 'company-123',
  };

  const mockJob = {
    id: 'job-123',
    title: 'Software Engineer',
    description: 'Build amazing software',
    department: 'Engineering',
    location: 'New York, NY',
    employmentType: 'FULL_TIME',
    salaryMin: 80000,
    salaryMax: 120000,
    status: 'DRAFT',
    companyId: 'company-123',
    createdById: 'user-123',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockJobsService = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    update: jest.fn(),
    publish: jest.fn(),
    archive: jest.fn(),
    remove: jest.fn(),
    getStats: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [JobsController],
      providers: [
        {
          provide: JobsService,
          useValue: mockJobsService,
        },
      ],
    }).compile();

    controller = module.get<JobsController>(JobsController);
    jobsService = module.get<JobsService>(JobsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    const createDto = {
      title: 'Software Engineer',
      description: 'Build amazing software',
      location: 'New York, NY',
      department: 'Engineering',
      employmentType: EmploymentType.FULL_TIME,
      salaryMin: 80000,
      salaryMax: 120000,
    };

    it('should create job when user is ADMIN', async () => {
      mockJobsService.create.mockResolvedValue(mockJob);

      const req = { user: mockAdminUser };
      const result = await controller.create(req, createDto);

      expect(mockJobsService.create).toHaveBeenCalledWith({
        ...createDto,
        companyId: mockAdminUser.companyId,
        createdById: mockAdminUser.id,
      });
      expect(result).toEqual({ success: true, data: mockJob });
    });

    it('should create job when user is RECRUITER', async () => {
      mockJobsService.create.mockResolvedValue(mockJob);

      const req = { user: mockRecruiterUser };
      const result = await controller.create(req, createDto);

      expect(mockJobsService.create).toHaveBeenCalledWith({
        ...createDto,
        companyId: mockRecruiterUser.companyId,
        createdById: mockRecruiterUser.id,
      });
      expect(result).toEqual({ success: true, data: mockJob });
    });

    it('should throw ForbiddenException when user is VIEWER', async () => {
      const req = { user: mockViewerUser };

      await expect(controller.create(req, createDto)).rejects.toThrow(
        ForbiddenException
      );
      expect(mockJobsService.create).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when salaryMin exceeds salaryMax', async () => {
      const invalidDto = {
        ...createDto,
        salaryMin: 150000,
        salaryMax: 100000,
      };

      const req = { user: mockAdminUser };

      await expect(controller.create(req, invalidDto)).rejects.toThrow(
        BadRequestException
      );
      expect(mockJobsService.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('should return paginated jobs for company', async () => {
      const paginatedResult = {
        data: [mockJob],
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      };
      mockJobsService.findAll.mockResolvedValue(paginatedResult);

      const req = { user: mockAdminUser };
      const query = { page: 1, limit: 20 };

      const result = await controller.findAll(req, query);

      expect(mockJobsService.findAll).toHaveBeenCalledWith(
        mockAdminUser.companyId,
        query
      );
      expect(result).toEqual({
        success: true,
        data: paginatedResult.data,
        pagination: paginatedResult.pagination,
      });
    });

    it('should filter by status when provided', async () => {
      const paginatedResult = {
        data: [mockJob],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      mockJobsService.findAll.mockResolvedValue(paginatedResult);

      const req = { user: mockAdminUser };
      const query = { page: 1, limit: 20, status: JobStatus.ACTIVE };

      await controller.findAll(req, query);

      expect(mockJobsService.findAll).toHaveBeenCalledWith(
        mockAdminUser.companyId,
        expect.objectContaining({ status: JobStatus.ACTIVE })
      );
    });
  });

  describe('findOne', () => {
    it('should return job when found and belongs to company', async () => {
      mockJobsService.findById.mockResolvedValue(mockJob);

      const req = { user: mockAdminUser };
      const result = await controller.findOne('job-123', req);

      expect(mockJobsService.findById).toHaveBeenCalledWith('job-123');
      expect(result).toEqual({ success: true, data: mockJob });
    });

    it('should throw NotFoundException when job not found', async () => {
      mockJobsService.findById.mockResolvedValue(null);

      const req = { user: mockAdminUser };

      await expect(controller.findOne('nonexistent-id', req)).rejects.toThrow(
        NotFoundException
      );
    });

    it('should throw ForbiddenException when job belongs to different company', async () => {
      const otherCompanyJob = {
        ...mockJob,
        companyId: 'other-company-456',
      };
      mockJobsService.findById.mockResolvedValue(otherCompanyJob);

      const req = { user: mockAdminUser };

      await expect(controller.findOne('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
    });
  });

  describe('update', () => {
    const updateDto = {
      title: 'Senior Software Engineer',
      salaryMin: 100000,
      salaryMax: 150000,
    };

    it('should update job when user is ADMIN and job belongs to company', async () => {
      mockJobsService.findById.mockResolvedValue(mockJob);
      const updatedJob = { ...mockJob, ...updateDto };
      mockJobsService.update.mockResolvedValue(updatedJob);

      const req = { user: mockAdminUser };
      const result = await controller.update('job-123', req, updateDto);

      expect(mockJobsService.findById).toHaveBeenCalledWith('job-123');
      expect(mockJobsService.update).toHaveBeenCalledWith('job-123', updateDto);
      expect(result).toEqual({ success: true, data: updatedJob });
    });

    it('should throw ForbiddenException when user is VIEWER', async () => {
      const req = { user: mockViewerUser };

      await expect(
        controller.update('job-123', req, updateDto)
      ).rejects.toThrow(ForbiddenException);
      expect(mockJobsService.update).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException when updating job from different company', async () => {
      const otherCompanyJob = {
        ...mockJob,
        companyId: 'other-company-456',
      };
      mockJobsService.findById.mockResolvedValue(otherCompanyJob);

      const req = { user: mockAdminUser };

      await expect(
        controller.update('job-123', req, updateDto)
      ).rejects.toThrow(ForbiddenException);
      expect(mockJobsService.update).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException for invalid salary range on update', async () => {
      mockJobsService.findById.mockResolvedValue(mockJob);

      const invalidUpdate = {
        salaryMin: 200000,
        salaryMax: 100000,
      };

      const req = { user: mockAdminUser };

      await expect(
        controller.update('job-123', req, invalidUpdate)
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('publish', () => {
    it('should publish job when user is ADMIN and job is complete', async () => {
      const completeJob = {
        ...mockJob,
        title: 'Software Engineer',
        description: 'Build amazing software',
        location: 'New York, NY',
      };
      mockJobsService.findById.mockResolvedValue(completeJob);
      const publishedJob = { ...completeJob, status: 'ACTIVE' };
      mockJobsService.publish.mockResolvedValue(publishedJob);

      const req = { user: mockAdminUser };
      const result = await controller.publish('job-123', req);

      expect(mockJobsService.publish).toHaveBeenCalledWith('job-123');
      expect(result.success).toBe(true);
    });

    it('should throw ForbiddenException when user is VIEWER', async () => {
      const req = { user: mockViewerUser };

      await expect(controller.publish('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
      expect(mockJobsService.publish).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when job is incomplete', async () => {
      const incompleteJob = {
        ...mockJob,
        title: 'Software Engineer',
        description: null,
        location: null,
      };
      mockJobsService.findById.mockResolvedValue(incompleteJob);

      const req = { user: mockAdminUser };

      await expect(controller.publish('job-123', req)).rejects.toThrow(
        BadRequestException
      );
    });

    it('should throw ForbiddenException when publishing job from different company', async () => {
      const otherCompanyJob = {
        ...mockJob,
        companyId: 'other-company-456',
      };
      mockJobsService.findById.mockResolvedValue(otherCompanyJob);

      const req = { user: mockAdminUser };

      await expect(controller.publish('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
    });
  });

  describe('archive', () => {
    it('should archive job when user is RECRUITER and job belongs to company', async () => {
      mockJobsService.findById.mockResolvedValue(mockJob);
      const archivedJob = { ...mockJob, status: 'ARCHIVED' };
      mockJobsService.archive.mockResolvedValue(archivedJob);

      const req = { user: mockRecruiterUser };
      const result = await controller.archive('job-123', req);

      expect(mockJobsService.archive).toHaveBeenCalledWith('job-123');
      expect(result.success).toBe(true);
    });

    it('should throw ForbiddenException when archiving job from different company', async () => {
      const otherCompanyJob = {
        ...mockJob,
        companyId: 'other-company-456',
      };
      mockJobsService.findById.mockResolvedValue(otherCompanyJob);

      const req = { user: mockAdminUser };

      await expect(controller.archive('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
    });
  });

  describe('remove', () => {
    it('should delete job when user is ADMIN', async () => {
      mockJobsService.findById.mockResolvedValue(mockJob);
      mockJobsService.remove.mockResolvedValue({ success: true });

      const req = { user: mockAdminUser };
      const result = await controller.remove('job-123', req);

      expect(mockJobsService.remove).toHaveBeenCalledWith('job-123');
      expect(result.success).toBe(true);
    });

    it('should throw ForbiddenException when user is RECRUITER (not ADMIN)', async () => {
      const req = { user: mockRecruiterUser };

      await expect(controller.remove('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
      expect(mockJobsService.remove).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException when deleting job from different company', async () => {
      const otherCompanyJob = {
        ...mockJob,
        companyId: 'other-company-456',
      };
      mockJobsService.findById.mockResolvedValue(otherCompanyJob);

      const req = { user: mockAdminUser };

      await expect(controller.remove('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
    });
  });

  describe('getStats', () => {
    it('should return job statistics for company', async () => {
      const mockStats = {
        total: 10,
        active: 5,
        draft: 3,
        archived: 2,
      };
      mockJobsService.getStats.mockResolvedValue(mockStats);

      const req = { user: mockAdminUser };
      const result = await controller.getStats(req);

      expect(mockJobsService.getStats).toHaveBeenCalledWith(
        mockAdminUser.companyId
      );
      expect(result).toEqual({ success: true, data: mockStats });
    });
  });

  describe('Company Isolation (IDOR Prevention)', () => {
    it('should only return jobs from the same company', async () => {
      const paginatedResult = {
        data: [mockJob],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      mockJobsService.findAll.mockResolvedValue(paginatedResult);

      const req = { user: mockAdminUser };
      await controller.findAll(req, { page: 1, limit: 20 });

      expect(mockJobsService.findAll).toHaveBeenCalledWith(
        'company-123',
        expect.any(Object)
      );
    });

    it('should prevent cross-company job access', async () => {
      const differentCompanyJob = {
        ...mockJob,
        id: 'job-from-other-company',
        companyId: 'company-456',
      };
      mockJobsService.findById.mockResolvedValue(differentCompanyJob);

      const req = { user: mockAdminUser };

      await expect(
        controller.findOne('job-from-other-company', req)
      ).rejects.toThrow(ForbiddenException);
    });

    it('should prevent cross-company job updates', async () => {
      const differentCompanyJob = {
        ...mockJob,
        companyId: 'company-456',
      };
      mockJobsService.findById.mockResolvedValue(differentCompanyJob);

      const req = { user: mockAdminUser };

      await expect(
        controller.update('job-123', req, { title: 'New Title' })
      ).rejects.toThrow(ForbiddenException);
      expect(mockJobsService.update).not.toHaveBeenCalled();
    });

    it('should prevent cross-company job publishing', async () => {
      const differentCompanyJob = {
        ...mockJob,
        companyId: 'company-456',
      };
      mockJobsService.findById.mockResolvedValue(differentCompanyJob);

      const req = { user: mockAdminUser };

      await expect(controller.publish('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
      expect(mockJobsService.publish).not.toHaveBeenCalled();
    });

    it('should prevent cross-company job deletion', async () => {
      const differentCompanyJob = {
        ...mockJob,
        companyId: 'company-456',
      };
      mockJobsService.findById.mockResolvedValue(differentCompanyJob);

      const req = { user: mockAdminUser };

      await expect(controller.remove('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
      expect(mockJobsService.remove).not.toHaveBeenCalled();
    });
  });

  describe('Role-Based Access Control', () => {
    it('should allow ADMIN to perform all operations', async () => {
      mockJobsService.findById.mockResolvedValue(mockJob);
      mockJobsService.create.mockResolvedValue(mockJob);
      mockJobsService.update.mockResolvedValue(mockJob);
      mockJobsService.remove.mockResolvedValue({ success: true });

      const req = { user: mockAdminUser };

      // Create
      await expect(
        controller.create(req, { title: 'Test', description: 'Test', location: 'NYC' })
      ).resolves.toBeDefined();

      // Update
      await expect(
        controller.update('job-123', req, { title: 'Updated' })
      ).resolves.toBeDefined();

      // Delete
      await expect(controller.remove('job-123', req)).resolves.toBeDefined();
    });

    it('should allow RECRUITER to create and update but not delete', async () => {
      mockJobsService.findById.mockResolvedValue(mockJob);
      mockJobsService.create.mockResolvedValue(mockJob);
      mockJobsService.update.mockResolvedValue(mockJob);

      const req = { user: mockRecruiterUser };

      // Create - allowed
      await expect(
        controller.create(req, { title: 'Test', description: 'Test', location: 'NYC' })
      ).resolves.toBeDefined();

      // Update - allowed
      await expect(
        controller.update('job-123', req, { title: 'Updated' })
      ).resolves.toBeDefined();

      // Delete - forbidden
      await expect(controller.remove('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('should restrict VIEWER from creating, updating, or deleting', async () => {
      const req = { user: mockViewerUser };

      // Create - forbidden
      await expect(
        controller.create(req, { title: 'Test', description: 'Test', location: 'NYC' })
      ).rejects.toThrow(ForbiddenException);

      // Update - forbidden
      await expect(
        controller.update('job-123', req, { title: 'Updated' })
      ).rejects.toThrow(ForbiddenException);

      // Delete - forbidden
      await expect(controller.remove('job-123', req)).rejects.toThrow(
        ForbiddenException
      );
    });
  });
});
