import { Test, TestingModule } from '@nestjs/testing';
import {
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ApplicationsController } from './applications.controller';
import { ApplicationsService } from './applications.service';
import { ApplicationStatus, UpdateStatusDto } from './dto/update-status.dto';

describe('ApplicationsController', () => {
  let controller: ApplicationsController;
  let applicationsService: ApplicationsService;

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
    companyId: 'company-123',
  };

  const mockCandidate = {
    id: 'candidate-123',
    fullName: 'John Doe',
    email: 'john@example.com',
    companyId: 'company-123',
  };

  const mockApplication = {
    id: 'application-123',
    jobId: 'job-123',
    candidateId: 'candidate-123',
    status: 'NEW',
    job: mockJob,
    candidate: mockCandidate,
    notes: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockApplicationsService = {
    create: jest.fn(),
    findAll: jest.fn(),
    findById: jest.fn(),
    findByJob: jest.fn(),
    updateStatus: jest.fn(),
    addNote: jest.fn(),
    deleteNote: jest.fn(),
    getStats: jest.fn(),
    getJobById: jest.fn(),
    getCandidateById: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ApplicationsController],
      providers: [
        {
          provide: ApplicationsService,
          useValue: mockApplicationsService,
        },
      ],
    }).compile();

    controller = module.get<ApplicationsController>(ApplicationsController);
    applicationsService = module.get<ApplicationsService>(ApplicationsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    const createDto = {
      jobId: 'job-123',
      candidateId: 'candidate-123',
    };

    it('should create application when user is ADMIN', async () => {
      mockApplicationsService.getJobById.mockResolvedValue(mockJob);
      mockApplicationsService.getCandidateById.mockResolvedValue(mockCandidate);
      mockApplicationsService.create.mockResolvedValue(mockApplication);

      const req = { user: mockAdminUser };
      const result = await controller.create(req, createDto);

      expect(mockApplicationsService.create).toHaveBeenCalledWith({
        ...createDto,
        addedById: mockAdminUser.id,
      });
      expect(result).toEqual({ success: true, data: mockApplication });
    });

    it('should throw ForbiddenException when user is VIEWER', async () => {
      const req = { user: mockViewerUser };

      await expect(controller.create(req, createDto)).rejects.toThrow(
        ForbiddenException
      );
      expect(mockApplicationsService.create).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when job not found', async () => {
      mockApplicationsService.getJobById.mockResolvedValue(null);

      const req = { user: mockAdminUser };

      await expect(controller.create(req, createDto)).rejects.toThrow(
        NotFoundException
      );
    });

    it('should throw ForbiddenException when job belongs to different company', async () => {
      const otherCompanyJob = { ...mockJob, companyId: 'other-company-456' };
      mockApplicationsService.getJobById.mockResolvedValue(otherCompanyJob);

      const req = { user: mockAdminUser };

      await expect(controller.create(req, createDto)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('should throw NotFoundException when candidate not found', async () => {
      mockApplicationsService.getJobById.mockResolvedValue(mockJob);
      mockApplicationsService.getCandidateById.mockResolvedValue(null);

      const req = { user: mockAdminUser };

      await expect(controller.create(req, createDto)).rejects.toThrow(
        NotFoundException
      );
    });

    it('should throw ForbiddenException when candidate belongs to different company', async () => {
      mockApplicationsService.getJobById.mockResolvedValue(mockJob);
      const otherCompanyCandidate = {
        ...mockCandidate,
        companyId: 'other-company-456',
      };
      mockApplicationsService.getCandidateById.mockResolvedValue(
        otherCompanyCandidate
      );

      const req = { user: mockAdminUser };

      await expect(controller.create(req, createDto)).rejects.toThrow(
        ForbiddenException
      );
    });
  });

  describe('findAll', () => {
    it('should return paginated applications for company', async () => {
      const paginatedResult = {
        data: [mockApplication],
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        },
      };
      mockApplicationsService.findAll.mockResolvedValue(paginatedResult);

      const req = { user: mockAdminUser };
      const query = { page: 1, limit: 20 };

      const result = await controller.findAll(req, query);

      expect(mockApplicationsService.findAll).toHaveBeenCalledWith(
        mockAdminUser.companyId,
        query
      );
      expect(result).toEqual({
        success: true,
        data: paginatedResult.data,
        pagination: paginatedResult.pagination,
      });
    });
  });

  describe('findOne', () => {
    it('should return application when found and belongs to company', async () => {
      mockApplicationsService.findById.mockResolvedValue(mockApplication);

      const req = { user: mockAdminUser };
      const result = await controller.findOne('application-123', req);

      expect(mockApplicationsService.findById).toHaveBeenCalledWith(
        'application-123'
      );
      expect(result).toEqual({ success: true, data: mockApplication });
    });

    it('should throw NotFoundException when application not found', async () => {
      mockApplicationsService.findById.mockResolvedValue(null);

      const req = { user: mockAdminUser };

      await expect(
        controller.findOne('nonexistent-id', req)
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when application belongs to different company', async () => {
      const otherCompanyApplication = {
        ...mockApplication,
        job: { ...mockJob, companyId: 'other-company-456' },
      };
      mockApplicationsService.findById.mockResolvedValue(
        otherCompanyApplication
      );

      const req = { user: mockAdminUser };

      await expect(
        controller.findOne('application-123', req)
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateStatus', () => {
    it('should update status when valid transition', async () => {
      const applicationInScreening = {
        ...mockApplication,
        status: ApplicationStatus.SCREENING,
      };
      mockApplicationsService.findById.mockResolvedValue(applicationInScreening);
      const updatedApplication = {
        ...applicationInScreening,
        status: ApplicationStatus.INTERVIEW,
      };
      mockApplicationsService.updateStatus.mockResolvedValue(updatedApplication);

      const req = { user: mockAdminUser };
      const dto: UpdateStatusDto = { status: ApplicationStatus.INTERVIEW };

      const result = await controller.updateStatus('application-123', req, dto);

      expect(mockApplicationsService.updateStatus).toHaveBeenCalledWith(
        'application-123',
        ApplicationStatus.INTERVIEW,
        mockAdminUser.id,
        undefined
      );
      expect(result).toEqual({ success: true, data: updatedApplication });
    });

    it('should throw BadRequestException for invalid status transition', async () => {
      const applicationHired = {
        ...mockApplication,
        status: ApplicationStatus.HIRED,
      };
      mockApplicationsService.findById.mockResolvedValue(applicationHired);

      const req = { user: mockAdminUser };
      const dto: UpdateStatusDto = { status: ApplicationStatus.NEW }; // Invalid transition from HIRED to NEW

      await expect(
        controller.updateStatus('application-123', req, dto)
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ForbiddenException when updating application from different company', async () => {
      const otherCompanyApplication = {
        ...mockApplication,
        job: { ...mockJob, companyId: 'other-company-456' },
      };
      mockApplicationsService.findById.mockResolvedValue(
        otherCompanyApplication
      );

      const req = { user: mockAdminUser };
      const dto: UpdateStatusDto = { status: ApplicationStatus.INTERVIEW };

      await expect(
        controller.updateStatus('application-123', req, dto)
      ).rejects.toThrow(ForbiddenException);
    });

    describe('Valid Status Transitions', () => {
      const transitionTests: Array<{ from: ApplicationStatus; to: ApplicationStatus; valid: boolean }> = [
        { from: ApplicationStatus.NEW, to: ApplicationStatus.SCREENING, valid: true },
        { from: ApplicationStatus.NEW, to: ApplicationStatus.REJECTED, valid: true },
        { from: ApplicationStatus.NEW, to: ApplicationStatus.WITHDRAWN, valid: true },
        { from: ApplicationStatus.NEW, to: ApplicationStatus.INTERVIEW, valid: false },
        { from: ApplicationStatus.NEW, to: ApplicationStatus.HIRED, valid: false },
        { from: ApplicationStatus.SCREENING, to: ApplicationStatus.INTERVIEW, valid: true },
        { from: ApplicationStatus.SCREENING, to: ApplicationStatus.REJECTED, valid: true },
        { from: ApplicationStatus.INTERVIEW, to: ApplicationStatus.OFFER, valid: true },
        { from: ApplicationStatus.INTERVIEW, to: ApplicationStatus.REJECTED, valid: true },
        { from: ApplicationStatus.OFFER, to: ApplicationStatus.HIRED, valid: true },
        { from: ApplicationStatus.OFFER, to: ApplicationStatus.REJECTED, valid: true },
        { from: ApplicationStatus.HIRED, to: ApplicationStatus.NEW, valid: false },
        { from: ApplicationStatus.REJECTED, to: ApplicationStatus.NEW, valid: false },
      ];

      transitionTests.forEach(({ from, to, valid }) => {
        it(`should ${valid ? 'allow' : 'reject'} transition from ${from} to ${to}`, async () => {
          const application = { ...mockApplication, status: from };
          mockApplicationsService.findById.mockResolvedValue(application);
          mockApplicationsService.updateStatus.mockResolvedValue({
            ...application,
            status: to,
          });

          const req = { user: mockAdminUser };
          const dto: UpdateStatusDto = { status: to };

          if (valid) {
            await expect(
              controller.updateStatus('application-123', req, dto)
            ).resolves.toBeDefined();
          } else {
            await expect(
              controller.updateStatus('application-123', req, dto)
            ).rejects.toThrow(BadRequestException);
          }
        });
      });
    });
  });

  describe('addNote', () => {
    const noteDto = {
      content: 'Great candidate, strong technical skills',
      isPrivate: false,
    };

    it('should add note to application', async () => {
      mockApplicationsService.findById.mockResolvedValue(mockApplication);
      const newNote = {
        id: 'note-123',
        content: noteDto.content,
        isPrivate: noteDto.isPrivate,
        userId: mockAdminUser.id,
        applicationId: mockApplication.id,
      };
      mockApplicationsService.addNote.mockResolvedValue(newNote);

      const req = { user: mockAdminUser };
      const result = await controller.addNote('application-123', req, noteDto);

      expect(mockApplicationsService.addNote).toHaveBeenCalledWith({
        applicationId: 'application-123',
        userId: mockAdminUser.id,
        content: noteDto.content,
        isPrivate: noteDto.isPrivate,
      });
      expect(result).toEqual({ success: true, data: newNote });
    });

    it('should throw ForbiddenException when adding note to application from different company', async () => {
      const otherCompanyApplication = {
        ...mockApplication,
        job: { ...mockJob, companyId: 'other-company-456' },
      };
      mockApplicationsService.findById.mockResolvedValue(
        otherCompanyApplication
      );

      const req = { user: mockAdminUser };

      await expect(
        controller.addNote('application-123', req, noteDto)
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getNotes', () => {
    it('should return all public notes and own private notes', async () => {
      const applicationWithNotes = {
        ...mockApplication,
        notes: [
          { id: 'note-1', content: 'Public note', isPrivate: false, userId: 'other-user' },
          { id: 'note-2', content: 'Private note', isPrivate: true, userId: mockAdminUser.id },
          { id: 'note-3', content: 'Other private note', isPrivate: true, userId: 'other-user' },
        ],
      };
      mockApplicationsService.findById.mockResolvedValue(applicationWithNotes);

      const req = { user: mockAdminUser };
      const result = await controller.getNotes('application-123', req);

      // Should only return public notes and own private notes
      expect(result.data).toHaveLength(2);
      expect(result.data.some((n: { id: string }) => n.id === 'note-1')).toBe(true);
      expect(result.data.some((n: { id: string }) => n.id === 'note-2')).toBe(true);
      expect(result.data.some((n: { id: string }) => n.id === 'note-3')).toBe(false);
    });
  });

  describe('deleteNote', () => {
    const noteToDelete = {
      id: 'note-123',
      content: 'Note content',
      isPrivate: false,
      userId: mockAdminUser.id,
    };

    it('should delete note when user is the creator', async () => {
      const applicationWithNote = {
        ...mockApplication,
        notes: [noteToDelete],
      };
      mockApplicationsService.findById.mockResolvedValue(applicationWithNote);
      mockApplicationsService.deleteNote.mockResolvedValue({ success: true });

      const req = { user: mockAdminUser };
      const result = await controller.deleteNote(
        'application-123',
        'note-123',
        req
      );

      expect(mockApplicationsService.deleteNote).toHaveBeenCalledWith(
        'note-123'
      );
      expect(result.success).toBe(true);
    });

    it('should allow ADMIN to delete any note', async () => {
      const otherUserNote = { ...noteToDelete, userId: 'other-user' };
      const applicationWithNote = {
        ...mockApplication,
        notes: [otherUserNote],
      };
      mockApplicationsService.findById.mockResolvedValue(applicationWithNote);
      mockApplicationsService.deleteNote.mockResolvedValue({ success: true });

      const req = { user: mockAdminUser };
      const result = await controller.deleteNote(
        'application-123',
        'note-123',
        req
      );

      expect(mockApplicationsService.deleteNote).toHaveBeenCalledWith(
        'note-123'
      );
      expect(result.success).toBe(true);
    });

    it('should throw ForbiddenException when non-admin tries to delete others note', async () => {
      const otherUserNote = { ...noteToDelete, userId: 'other-user' };
      const applicationWithNote = {
        ...mockApplication,
        notes: [otherUserNote],
      };
      mockApplicationsService.findById.mockResolvedValue(applicationWithNote);

      const req = { user: mockRecruiterUser };

      await expect(
        controller.deleteNote('application-123', 'note-123', req)
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when note does not exist', async () => {
      const applicationWithoutNote = {
        ...mockApplication,
        notes: [],
      };
      mockApplicationsService.findById.mockResolvedValue(
        applicationWithoutNote
      );

      const req = { user: mockAdminUser };

      await expect(
        controller.deleteNote('application-123', 'note-123', req)
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByJob', () => {
    it('should return applications for job when job belongs to company', async () => {
      mockApplicationsService.getJobById.mockResolvedValue(mockJob);
      const paginatedResult = {
        data: [mockApplication],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      mockApplicationsService.findByJob.mockResolvedValue(paginatedResult);

      const req = { user: mockAdminUser };
      const query = { page: 1, limit: 20 };

      const result = await controller.findByJob('job-123', req, query);

      expect(mockApplicationsService.findByJob).toHaveBeenCalledWith(
        'job-123',
        query
      );
      expect(result).toEqual({
        success: true,
        data: paginatedResult.data,
        pagination: paginatedResult.pagination,
      });
    });

    it('should throw ForbiddenException when job belongs to different company', async () => {
      const otherCompanyJob = { ...mockJob, companyId: 'other-company-456' };
      mockApplicationsService.getJobById.mockResolvedValue(otherCompanyJob);

      const req = { user: mockAdminUser };

      await expect(
        controller.findByJob('job-123', req, { page: 1, limit: 20 })
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when job does not exist', async () => {
      mockApplicationsService.getJobById.mockResolvedValue(null);

      const req = { user: mockAdminUser };

      await expect(
        controller.findByJob('nonexistent-job', req, { page: 1, limit: 20 })
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getStats', () => {
    it('should return application statistics for company', async () => {
      const mockStats = {
        total: 50,
        new: 10,
        screening: 15,
        interview: 12,
        offer: 5,
        hired: 3,
        rejected: 5,
      };
      mockApplicationsService.getStats.mockResolvedValue(mockStats);

      const req = { user: mockAdminUser };
      const result = await controller.getStats(req);

      expect(mockApplicationsService.getStats).toHaveBeenCalledWith(
        mockAdminUser.companyId
      );
      expect(result).toEqual({ success: true, data: mockStats });
    });
  });

  describe('Company Isolation (IDOR Prevention)', () => {
    it('should only return applications from the same company', async () => {
      const paginatedResult = {
        data: [mockApplication],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      mockApplicationsService.findAll.mockResolvedValue(paginatedResult);

      const req = { user: mockAdminUser };
      await controller.findAll(req, { page: 1, limit: 20 });

      expect(mockApplicationsService.findAll).toHaveBeenCalledWith(
        'company-123',
        expect.any(Object)
      );
    });

    it('should prevent cross-company application access', async () => {
      const differentCompanyApplication = {
        ...mockApplication,
        job: { ...mockJob, companyId: 'company-456' },
      };
      mockApplicationsService.findById.mockResolvedValue(
        differentCompanyApplication
      );

      const req = { user: mockAdminUser };

      await expect(
        controller.findOne('application-from-other-company', req)
      ).rejects.toThrow(ForbiddenException);
    });

    it('should prevent cross-company status updates', async () => {
      const differentCompanyApplication = {
        ...mockApplication,
        job: { ...mockJob, companyId: 'company-456' },
      };
      mockApplicationsService.findById.mockResolvedValue(
        differentCompanyApplication
      );

      const req = { user: mockAdminUser };

      await expect(
        controller.updateStatus('application-123', req, { status: ApplicationStatus.INTERVIEW } as UpdateStatusDto)
      ).rejects.toThrow(ForbiddenException);
    });

    it('should prevent cross-company note additions', async () => {
      const differentCompanyApplication = {
        ...mockApplication,
        job: { ...mockJob, companyId: 'company-456' },
      };
      mockApplicationsService.findById.mockResolvedValue(
        differentCompanyApplication
      );

      const req = { user: mockAdminUser };

      await expect(
        controller.addNote('application-123', req, {
          content: 'Test note',
          isPrivate: false,
        })
      ).rejects.toThrow(ForbiddenException);
    });

    it('should verify both job and candidate belong to company when creating application', async () => {
      const createDto = {
        jobId: 'job-123',
        candidateId: 'candidate-123',
      };

      // Job from different company
      const otherCompanyJob = { ...mockJob, companyId: 'other-company' };
      mockApplicationsService.getJobById.mockResolvedValue(otherCompanyJob);

      const req = { user: mockAdminUser };

      await expect(controller.create(req, createDto)).rejects.toThrow(
        ForbiddenException
      );

      // Reset and test candidate from different company
      mockApplicationsService.getJobById.mockResolvedValue(mockJob);
      const otherCompanyCandidate = {
        ...mockCandidate,
        companyId: 'other-company',
      };
      mockApplicationsService.getCandidateById.mockResolvedValue(
        otherCompanyCandidate
      );

      await expect(controller.create(req, createDto)).rejects.toThrow(
        ForbiddenException
      );
    });
  });
});
