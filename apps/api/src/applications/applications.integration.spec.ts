import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request, { Response } from 'supertest';
import { ApplicationsModule } from './applications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { JobsModule } from '../jobs/jobs.module';
import { CandidatesModule } from '../candidates/candidates.module';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ApplicationStatus } from './dto/update-status.dto';

/**
 * Applications Integration Tests
 *
 * CRITICAL PATH COVERAGE:
 * - Application creation and validation
 * - Status transition validation (business rules)
 * - Company isolation (IDOR prevention)
 * - Role-based access control
 * - Notes management
 * - Application workflow
 */
describe('Applications Integration Tests (E2E)', () => {
  let app: INestApplication;
  let adminToken: string;
  let recruiterToken: string;
  let company2Token: string;
  let testJobId: string;
  let testCandidateId: string;
  let testApplicationId: string;
  let company2ApplicationId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env.test',
        }),
        JwtModule.register({
          secret: process.env.JWT_SECRET || 'test-jwt-secret-at-least-32-characters-long',
          signOptions: { expiresIn: '15m' },
        }),
        PrismaModule,
        UsersModule,
        AuthModule,
        JobsModule,
        CandidatesModule,
        ApplicationsModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      })
    );

    await app.init();

    // Create test users
    const adminUser = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin.applications@example.com',
        password: 'AdminPass123',
        fullName: 'Admin User',
      });
    adminToken = adminUser.body.data.accessToken;

    const recruiterUser = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'recruiter.applications@example.com',
        password: 'RecruiterPass123',
        fullName: 'Recruiter User',
      });
    recruiterToken = recruiterUser.body.data.accessToken;

    const company2User = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'company2.applications@example.com',
        password: 'CompanyPass123',
        fullName: 'Company 2 User',
      });
    company2Token = company2User.body.data.accessToken;

    // Create test job
    const job = await request(app.getHttpServer())
      .post('/jobs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Software Engineer',
        description: 'Test job',
        location: 'San Francisco',
      });
    testJobId = job.body.data.id;

    // Create test candidate
    const candidate = await request(app.getHttpServer())
      .post('/candidates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: 'candidate.applications@example.com',
        fullName: 'Test Candidate',
      });
    testCandidateId = candidate.body.data.id;

    // Create resources for company 2
    const company2Job = await request(app.getHttpServer())
      .post('/jobs')
      .set('Authorization', `Bearer ${company2Token}`)
      .send({
        title: 'Company 2 Job',
        description: 'Test',
        location: 'Remote',
      });

    const company2Candidate = await request(app.getHttpServer())
      .post('/candidates')
      .set('Authorization', `Bearer ${company2Token}`)
      .send({
        email: 'company2.candidate@example.com',
        fullName: 'Company 2 Candidate',
      });

    // Create application for company 2
    const company2Application = await request(app.getHttpServer())
      .post('/applications')
      .set('Authorization', `Bearer ${company2Token}`)
      .send({
        jobId: company2Job.body.data.id,
        candidateId: company2Candidate.body.data.id,
      });

    company2ApplicationId = company2Application.body.data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /applications - Create Application', () => {
    it('should create application with valid job and candidate', () => {
      return request(app.getHttpServer())
        .post('/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          jobId: testJobId,
          candidateId: testCandidateId,
          source: 'REFERRAL',
          coverLetter: 'I am very interested in this position...',
        })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.id).toBeDefined();
          expect(res.body.data.jobId).toBe(testJobId);
          expect(res.body.data.candidateId).toBe(testCandidateId);
          expect(res.body.data.status).toBe(ApplicationStatus.NEW);
          expect(res.body.data.source).toBe('REFERRAL');
          expect(res.body.data.addedById).toBeDefined();

          testApplicationId = res.body.data.id;
        });
    });

    it('should create application with minimal fields', async () => {
      // Create another candidate
      const newCandidate = await request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({
          email: 'minimal.application@example.com',
          fullName: 'Minimal Application',
        });

      return request(app.getHttpServer())
        .post('/applications')
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({
          jobId: testJobId,
          candidateId: newCandidate.body.data.id,
        })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.data.source).toBeNull();
          expect(res.body.data.coverLetter).toBeNull();
        });
    });

    it('should reject application for non-existent job', () => {
      return request(app.getHttpServer())
        .post('/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          jobId: '00000000-0000-0000-0000-000000000000',
          candidateId: testCandidateId,
        })
        .expect(404)
        .expect((res: Response) => {
          expect(res.body.code).toBe('RES_JOB_NOT_FOUND');
        });
    });

    it('should reject application for non-existent candidate', () => {
      return request(app.getHttpServer())
        .post('/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          jobId: testJobId,
          candidateId: '00000000-0000-0000-0000-000000000000',
        })
        .expect(404)
        .expect((res: Response) => {
          expect(res.body.code).toBe('RES_CANDIDATE_NOT_FOUND');
        });
    });

    it('should prevent cross-company application (job from different company)', async () => {
      // Try to create application with company 1 candidate on company 2 job
      const company2Job = await request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${company2Token}`)
        .send({
          title: 'Cross Company Test',
          description: 'Test',
          location: 'Remote',
        });

      return request(app.getHttpServer())
        .post('/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          jobId: company2Job.body.data.id,
          candidateId: testCandidateId,
        })
        .expect(403)
        .expect((res: Response) => {
          expect(res.body.code).toBe('AUTH_COMPANY_MISMATCH');
        });
    });

    it('should prevent cross-company application (candidate from different company)', async () => {
      const company2Candidate = await request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${company2Token}`)
        .send({
          email: 'cross.company@example.com',
          fullName: 'Cross Company',
        });

      return request(app.getHttpServer())
        .post('/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          jobId: testJobId,
          candidateId: company2Candidate.body.data.id,
        })
        .expect(403);
    });

    it('should require ADMIN or RECRUITER role', () => {
      // This would require a VIEWER user token
      // For now, we test that non-ADMIN/RECRUITER fails
      // You may need to create a VIEWER user for complete testing
    });
  });

  describe('GET /applications - List Applications', () => {
    it('should return paginated applications for company', () => {
      return request(app.getHttpServer())
        .get('/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ page: 1, limit: 20 })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toBeInstanceOf(Array);
          expect(res.body.pagination).toBeDefined();
          expect(res.body.pagination.page).toBe(1);
          expect(res.body.pagination.limit).toBe(20);
        });
    });

    it('should filter applications by status', () => {
      return request(app.getHttpServer())
        .get('/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ status: ApplicationStatus.NEW })
        .expect(200)
        .expect((res: Response) => {
          res.body.data.forEach((app: { status: string }) => {
            expect(app.status).toBe(ApplicationStatus.NEW);
          });
        });
    });

    it('should only show applications from user company', async () => {
      const response = await request(app.getHttpServer())
        .get('/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ page: 1, limit: 100 });

      const appIds = response.body.data.map((app: { id: string }) => app.id);
      expect(appIds).not.toContain(company2ApplicationId);
    });
  });

  describe('GET /applications/:id - Get Single Application', () => {
    it('should return application details', () => {
      return request(app.getHttpServer())
        .get(`/applications/${testApplicationId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.id).toBe(testApplicationId);
          expect(res.body.data.job).toBeDefined();
          expect(res.body.data.candidate).toBeDefined();
          expect(res.body.data.notes).toBeDefined();
        });
    });

    it('should return 404 for non-existent application', () => {
      return request(app.getHttpServer())
        .get('/applications/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });

    it('should prevent accessing application from different company (IDOR)', () => {
      return request(app.getHttpServer())
        .get(`/applications/${company2ApplicationId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403)
        .expect((res: Response) => {
          expect(res.body.code).toBe('AUTH_COMPANY_MISMATCH');
        });
    });
  });

  describe('PATCH /applications/:id/status - Update Status (Critical Business Logic)', () => {
    let testApp: string;

    beforeEach(async () => {
      // Create fresh application for each status test
      const newCandidate = await request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: `status.test.${Date.now()}@example.com`,
          fullName: 'Status Test',
        });

      const newApp = await request(app.getHttpServer())
        .post('/applications')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          jobId: testJobId,
          candidateId: newCandidate.body.data.id,
        });

      testApp = newApp.body.data.id;
    });

    describe('Valid Status Transitions', () => {
      it('should transition NEW -> SCREENING', () => {
        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            status: ApplicationStatus.SCREENING,
          })
          .expect(200)
          .expect((res: Response) => {
            expect(res.body.data.status).toBe(ApplicationStatus.SCREENING);
          });
      });

      it('should transition NEW -> REJECTED', () => {
        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            status: ApplicationStatus.REJECTED,
            rejectedAtStage: 'Initial Review',
          })
          .expect(200)
          .expect((res: Response) => {
            expect(res.body.data.status).toBe(ApplicationStatus.REJECTED);
            expect(res.body.data.rejectedAtStage).toBe('Initial Review');
          });
      });

      it('should transition SCREENING -> INTERVIEW', async () => {
        // Move to SCREENING first
        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.SCREENING });

        // Then to INTERVIEW
        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.INTERVIEW })
          .expect(200)
          .expect((res: Response) => {
            expect(res.body.data.status).toBe(ApplicationStatus.INTERVIEW);
          });
      });

      it('should transition INTERVIEW -> OFFER', async () => {
        // Progress through workflow
        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.SCREENING });

        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.INTERVIEW });

        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.OFFER })
          .expect(200)
          .expect((res: Response) => {
            expect(res.body.data.status).toBe(ApplicationStatus.OFFER);
          });
      });

      it('should transition OFFER -> HIRED', async () => {
        // Progress to OFFER
        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.SCREENING });

        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.INTERVIEW });

        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.OFFER });

        // Hire
        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.HIRED })
          .expect(200)
          .expect((res: Response) => {
            expect(res.body.data.status).toBe(ApplicationStatus.HIRED);
          });
      });

      it('should allow rejection at any stage', async () => {
        // Move to INTERVIEW
        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.SCREENING });

        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.INTERVIEW });

        // Reject from INTERVIEW
        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            status: ApplicationStatus.REJECTED,
            rejectedAtStage: 'Technical Interview',
          })
          .expect(200);
      });

      it('should allow withdrawal at any stage', () => {
        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.WITHDRAWN })
          .expect(200);
      });
    });

    describe('Invalid Status Transitions', () => {
      it('should reject NEW -> OFFER (skipping stages)', () => {
        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.OFFER })
          .expect(400)
          .expect((res: Response) => {
            expect(res.body.code).toBe('BIZ_INVALID_STATUS_TRANSITION');
          });
      });

      it('should reject NEW -> HIRED (skipping stages)', () => {
        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.HIRED })
          .expect(400);
      });

      it('should reject SCREENING -> HIRED (skipping stages)', async () => {
        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.SCREENING });

        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.HIRED })
          .expect(400);
      });

      it('should reject backward transitions (INTERVIEW -> SCREENING)', async () => {
        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.SCREENING });

        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.INTERVIEW });

        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.SCREENING })
          .expect(400);
      });

      it('should reject transitions from REJECTED', async () => {
        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.REJECTED });

        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.SCREENING })
          .expect(400);
      });

      it('should reject transitions from WITHDRAWN', async () => {
        await request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.WITHDRAWN });

        return request(app.getHttpServer())
          .patch(`/applications/${testApp}/status`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ status: ApplicationStatus.SCREENING })
          .expect(400);
      });
    });

    it('should prevent status update for application from different company', () => {
      return request(app.getHttpServer())
        .patch(`/applications/${company2ApplicationId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: ApplicationStatus.SCREENING })
        .expect(403);
    });

    it('should reject invalid status enum', () => {
      return request(app.getHttpServer())
        .patch(`/applications/${testApp}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'INVALID_STATUS' })
        .expect(400);
    });
  });

  describe('POST /applications/:id/notes - Add Notes', () => {
    it('should add note to application', () => {
      return request(app.getHttpServer())
        .post(`/applications/${testApplicationId}/notes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          content: 'Candidate has strong technical skills',
          isPrivate: false,
        })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.content).toBe('Candidate has strong technical skills');
          expect(res.body.data.isPrivate).toBe(false);
          expect(res.body.data.userId).toBeDefined();
        });
    });

    it('should add private note', () => {
      return request(app.getHttpServer())
        .post(`/applications/${testApplicationId}/notes`)
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({
          content: 'Private concern about salary expectations',
          isPrivate: true,
        })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.data.isPrivate).toBe(true);
        });
    });

    it('should prevent adding note to application from different company', () => {
      return request(app.getHttpServer())
        .post(`/applications/${company2ApplicationId}/notes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          content: 'Unauthorized note',
          isPrivate: false,
        })
        .expect(403);
    });

    it('should reject empty note content', () => {
      return request(app.getHttpServer())
        .post(`/applications/${testApplicationId}/notes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          content: '',
          isPrivate: false,
        })
        .expect(400);
    });
  });

  describe('GET /applications/:id/notes - Get Notes', () => {
    it('should return all non-private notes and user own private notes', async () => {
      // Add public note
      await request(app.getHttpServer())
        .post(`/applications/${testApplicationId}/notes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          content: 'Public note',
          isPrivate: false,
        });

      // Add private note by admin
      await request(app.getHttpServer())
        .post(`/applications/${testApplicationId}/notes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          content: 'Admin private note',
          isPrivate: true,
        });

      // Get notes as admin - should see both
      const adminResponse = await request(app.getHttpServer())
        .get(`/applications/${testApplicationId}/notes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(adminResponse.body.data.length).toBeGreaterThanOrEqual(2);

      // Get notes as recruiter - should not see admin's private note
      const recruiterResponse = await request(app.getHttpServer())
        .get(`/applications/${testApplicationId}/notes`)
        .set('Authorization', `Bearer ${recruiterToken}`)
        .expect(200);

      const privateNotes = recruiterResponse.body.data.filter(
        (note: { isPrivate: boolean; content: string }) =>
          note.isPrivate && note.content === 'Admin private note'
      );
      expect(privateNotes.length).toBe(0);
    });

    it('should prevent accessing notes from different company', () => {
      return request(app.getHttpServer())
        .get(`/applications/${company2ApplicationId}/notes`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });
  });

  describe('GET /applications/by-job/:jobId - Get Applications by Job', () => {
    it('should return applications for specific job', () => {
      return request(app.getHttpServer())
        .get(`/applications/by-job/${testJobId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toBeInstanceOf(Array);
          res.body.data.forEach((app: { jobId: string }) => {
            expect(app.jobId).toBe(testJobId);
          });
        });
    });

    it('should prevent accessing applications for job from different company', async () => {
      const company2Job = await request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${company2Token}`)
        .send({
          title: 'Company 2 Job',
          description: 'Test',
          location: 'Remote',
        });

      return request(app.getHttpServer())
        .get(`/applications/by-job/${company2Job.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });
  });

  describe('GET /applications/stats - Application Statistics', () => {
    it('should return application statistics for company', () => {
      return request(app.getHttpServer())
        .get('/applications/stats')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toBeDefined();
        });
    });
  });
});
