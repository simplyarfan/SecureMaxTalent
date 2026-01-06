import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request, { Response } from 'supertest';
import { JobsModule } from './jobs.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

/**
 * Jobs Integration Tests
 *
 * CRITICAL PATH COVERAGE:
 * - CRUD operations for jobs
 * - Company isolation (IDOR prevention)
 * - Role-based access control
 * - Salary validation
 * - Job publishing workflow
 * - Status transitions
 * - Pagination and filtering
 */
describe('Jobs Integration Tests (E2E)', () => {
  let app: INestApplication;
  let adminToken: string;
  let recruiterToken: string;
  let viewerToken: string;
  let company1Token: string;
  let company2Token: string;
  let testJobId: string;
  let company2JobId: string;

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

    // Create test users with different roles
    const adminUser = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'admin.jobs@example.com',
        password: 'AdminPass123',
        fullName: 'Admin User',
      });
    adminToken = adminUser.body.data.accessToken;

    const recruiterUser = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'recruiter.jobs@example.com',
        password: 'RecruiterPass123',
        fullName: 'Recruiter User',
      });
    recruiterToken = recruiterUser.body.data.accessToken;

    // Create user from different company
    const company2User = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'other.company@example.com',
        password: 'CompanyPass123',
        fullName: 'Other Company User',
      });
    company2Token = company2User.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /jobs - Create Job', () => {
    it('should create job with ADMIN role', () => {
      return request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Senior Software Engineer',
          description: 'We are looking for an experienced software engineer...',
          location: 'San Francisco, CA',
          department: 'Engineering',
          employmentType: 'FULL_TIME',
          salaryMin: 120000,
          salaryMax: 180000,
          salaryCurrency: 'USD',
          requiredSkills: ['JavaScript', 'TypeScript', 'React'],
          preferredSkills: ['Node.js', 'GraphQL'],
          requirements: ['5+ years experience', 'Bachelor\'s degree'],
          benefits: ['Health insurance', '401k'],
        })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.id).toBeDefined();
          expect(res.body.data.title).toBe('Senior Software Engineer');
          expect(res.body.data.status).toBe('DRAFT');
          expect(res.body.data.companyId).toBeDefined();
          expect(res.body.data.createdById).toBeDefined();

          testJobId = res.body.data.id;
        });
    });

    it('should create job with RECRUITER role', () => {
      return request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({
          title: 'Frontend Developer',
          description: 'Build amazing UIs...',
          location: 'Remote',
          department: 'Engineering',
        })
        .expect(201);
    });

    it('should reject job creation without authentication', () => {
      return request(app.getHttpServer())
        .post('/jobs')
        .send({
          title: 'Unauthorized Job',
          description: 'This should fail',
          location: 'Nowhere',
        })
        .expect(401);
    });

    it('should reject invalid salary range (min > max)', () => {
      return request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Invalid Salary Job',
          description: 'Test salary validation',
          location: 'NYC',
          salaryMin: 200000,
          salaryMax: 100000,
        })
        .expect(400)
        .expect((res: Response) => {
          expect(res.body.code).toBe('VAL_SALARY_RANGE');
        });
    });

    it('should reject missing required fields', () => {
      return request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Incomplete Job',
          // Missing description and location
        })
        .expect(400);
    });

    it('should automatically assign job to user company', () => {
      return request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Company Isolation Test',
          description: 'Testing company assignment',
          location: 'Remote',
        })
        .expect(201)
        .expect((res: Response) => {
          // Job should be assigned to admin's company
          expect(res.body.data.companyId).toBeDefined();
        });
    });
  });

  describe('GET /jobs - List Jobs', () => {
    it('should return paginated jobs for user company', () => {
      return request(app.getHttpServer())
        .get('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ page: 1, limit: 20 })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toBeInstanceOf(Array);
          expect(res.body.pagination).toBeDefined();
          expect(res.body.pagination.page).toBe(1);
          expect(res.body.pagination.limit).toBe(20);
          expect(res.body.pagination.total).toBeGreaterThan(0);

          // All jobs should belong to same company
          if (res.body.data.length > 0) {
            const firstCompanyId = res.body.data[0].companyId;
            res.body.data.forEach((job: { companyId: string }) => {
              expect(job.companyId).toBe(firstCompanyId);
            });
          }
        });
    });

    it('should filter jobs by status', () => {
      return request(app.getHttpServer())
        .get('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ status: 'DRAFT' })
        .expect(200)
        .expect((res: Response) => {
          res.body.data.forEach((job: { status: string }) => {
            expect(job.status).toBe('DRAFT');
          });
        });
    });

    it('should search jobs by title', () => {
      return request(app.getHttpServer())
        .get('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ search: 'Engineer' })
        .expect(200)
        .expect((res: Response) => {
          res.body.data.forEach((job: { title: string; description: string }) => {
            const searchText = (job.title + ' ' + job.description).toLowerCase();
            expect(searchText).toContain('engineer');
          });
        });
    });

    it('should filter by department', () => {
      return request(app.getHttpServer())
        .get('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ department: 'Engineering' })
        .expect(200);
    });

    it('should only show jobs from user company (company isolation)', async () => {
      // Create job for company 2
      const company2Job = await request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${company2Token}`)
        .send({
          title: 'Company 2 Job',
          description: 'This belongs to company 2',
          location: 'Remote',
        })
        .expect(201);

      company2JobId = company2Job.body.data.id;

      // Company 1 admin should NOT see company 2's jobs
      return request(app.getHttpServer())
        .get('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          const jobIds = res.body.data.map((job: { id: string }) => job.id);
          expect(jobIds).not.toContain(company2JobId);
        });
    });
  });

  describe('GET /jobs/:id - Get Single Job', () => {
    it('should return job details when job belongs to user company', () => {
      return request(app.getHttpServer())
        .get(`/jobs/${testJobId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.id).toBe(testJobId);
          expect(res.body.data.title).toBe('Senior Software Engineer');
          expect(res.body.data.company).toBeDefined();
          expect(res.body.data.createdBy).toBeDefined();
        });
    });

    it('should return 404 for non-existent job', () => {
      return request(app.getHttpServer())
        .get('/jobs/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404)
        .expect((res: Response) => {
          expect(res.body.code).toBe('RES_JOB_NOT_FOUND');
        });
    });

    it('should return 403 when accessing job from different company (IDOR)', () => {
      return request(app.getHttpServer())
        .get(`/jobs/${testJobId}`)
        .set('Authorization', `Bearer ${company2Token}`)
        .expect(403)
        .expect((res: Response) => {
          expect(res.body.code).toBe('AUTH_COMPANY_MISMATCH');
        });
    });

    it('should return 400 for invalid UUID format', () => {
      return request(app.getHttpServer())
        .get('/jobs/invalid-id')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
    });
  });

  describe('PATCH /jobs/:id - Update Job', () => {
    it('should update job with ADMIN role', () => {
      return request(app.getHttpServer())
        .patch(`/jobs/${testJobId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Senior Software Engineer (Updated)',
          salaryMax: 200000,
        })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.title).toBe('Senior Software Engineer (Updated)');
          expect(res.body.data.salaryMax).toBe(200000);
        });
    });

    it('should update job with RECRUITER role', () => {
      return request(app.getHttpServer())
        .patch(`/jobs/${testJobId}`)
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({
          description: 'Updated by recruiter',
        })
        .expect(200);
    });

    it('should prevent cross-company updates (IDOR)', () => {
      return request(app.getHttpServer())
        .patch(`/jobs/${testJobId}`)
        .set('Authorization', `Bearer ${company2Token}`)
        .send({
          title: 'Attempted Hijack',
        })
        .expect(403)
        .expect((res: Response) => {
          expect(res.body.code).toBe('AUTH_COMPANY_MISMATCH');
        });
    });

    it('should validate salary range on update', () => {
      return request(app.getHttpServer())
        .patch(`/jobs/${testJobId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          salaryMin: 250000,
          salaryMax: 150000,
        })
        .expect(400)
        .expect((res: Response) => {
          expect(res.body.code).toBe('VAL_SALARY_RANGE');
        });
    });

    it('should return 404 when updating non-existent job', () => {
      return request(app.getHttpServer())
        .patch('/jobs/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Update Non-existent',
        })
        .expect(404);
    });
  });

  describe('POST /jobs/:id/publish - Publish Job', () => {
    it('should publish complete job', () => {
      return request(app.getHttpServer())
        .post(`/jobs/${testJobId}/publish`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.status).toBe('ACTIVE');
          expect(res.body.data.publishedAt).toBeDefined();
        });
    });

    it('should reject publishing incomplete job', async () => {
      // Create incomplete job
      const incompleteJob = await request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          title: 'Incomplete',
          description: 'Test',
          location: null, // Missing required field
        });

      const incompleteJobId = incompleteJob.body.data?.id;

      if (incompleteJobId) {
        return request(app.getHttpServer())
          .post(`/jobs/${incompleteJobId}/publish`)
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(400)
          .expect((res: Response) => {
            expect(res.body.code).toBe('BIZ_JOB_INCOMPLETE');
          });
      }
    });

    it('should prevent publishing job from different company', () => {
      return request(app.getHttpServer())
        .post(`/jobs/${testJobId}/publish`)
        .set('Authorization', `Bearer ${company2Token}`)
        .expect(403);
    });

    it('should allow RECRUITER to publish', () => {
      return request(app.getHttpServer())
        .post(`/jobs/${testJobId}/publish`)
        .set('Authorization', `Bearer ${recruiterToken}`)
        .expect(200);
    });
  });

  describe('POST /jobs/:id/archive - Archive Job', () => {
    it('should archive active job', () => {
      return request(app.getHttpServer())
        .post(`/jobs/${testJobId}/archive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.status).toBe('ARCHIVED');
          expect(res.body.data.closedAt).toBeDefined();
        });
    });

    it('should prevent archiving job from different company', () => {
      return request(app.getHttpServer())
        .post(`/jobs/${testJobId}/archive`)
        .set('Authorization', `Bearer ${company2Token}`)
        .expect(403);
    });
  });

  describe('DELETE /jobs/:id - Delete Job', () => {
    it('should allow ADMIN to delete job', () => {
      return request(app.getHttpServer())
        .delete(`/jobs/${testJobId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
        });
    });

    it('should reject deletion by RECRUITER', async () => {
      // Create a job to delete
      const jobToDelete = await request(app.getHttpServer())
        .post('/jobs')
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({
          title: 'Job to Delete',
          description: 'Test deletion',
          location: 'Remote',
        });

      const jobId = jobToDelete.body.data.id;

      return request(app.getHttpServer())
        .delete(`/jobs/${jobId}`)
        .set('Authorization', `Bearer ${recruiterToken}`)
        .expect(403)
        .expect((res: Response) => {
          expect(res.body.code).toBe('AUTH_INSUFFICIENT_ROLE');
        });
    });

    it('should prevent deleting job from different company', () => {
      return request(app.getHttpServer())
        .delete(`/jobs/${company2JobId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });
  });

  describe('GET /jobs/stats/overview - Job Statistics', () => {
    it('should return job statistics for company', () => {
      return request(app.getHttpServer())
        .get('/jobs/stats/overview')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.total).toBeDefined();
          expect(res.body.data.byStatus).toBeDefined();
          expect(res.body.data.recentJobs).toBeInstanceOf(Array);
        });
    });

    it('should only include stats from user company', async () => {
      const company1Stats = await request(app.getHttpServer())
        .get('/jobs/stats/overview')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const company2Stats = await request(app.getHttpServer())
        .get('/jobs/stats/overview')
        .set('Authorization', `Bearer ${company2Token}`)
        .expect(200);

      // Stats should be different for different companies
      expect(company1Stats.body.data).not.toEqual(company2Stats.body.data);
    });
  });

  describe('Security Tests - Company Isolation', () => {
    it('should never expose jobs from other companies in list', async () => {
      const response = await request(app.getHttpServer())
        .get('/jobs')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ page: 1, limit: 100 });

      const jobIds = response.body.data.map((job: { id: string }) => job.id);
      expect(jobIds).not.toContain(company2JobId);
    });

    it('should prevent IDOR via direct job access', () => {
      return request(app.getHttpServer())
        .get(`/jobs/${company2JobId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('should prevent IDOR via job update', () => {
      return request(app.getHttpServer())
        .patch(`/jobs/${company2JobId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ title: 'Hijack Attempt' })
        .expect(403);
    });

    it('should prevent IDOR via job publish', () => {
      return request(app.getHttpServer())
        .post(`/jobs/${company2JobId}/publish`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('should prevent IDOR via job delete', () => {
      return request(app.getHttpServer())
        .delete(`/jobs/${company2JobId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });
  });
});
