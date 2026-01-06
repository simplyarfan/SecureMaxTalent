import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request, { Response } from 'supertest';
import { CandidatesModule } from './candidates.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

/**
 * Candidates Integration Tests
 *
 * CRITICAL PATH COVERAGE:
 * - CRUD operations for candidates
 * - Company isolation (IDOR prevention)
 * - Role-based access control
 * - Email validation and uniqueness
 * - Pagination and search
 * - Data privacy
 */
describe('Candidates Integration Tests (E2E)', () => {
  let app: INestApplication;
  let adminToken: string;
  let recruiterToken: string;
  let company2Token: string;
  let testCandidateId: string;
  let company2CandidateId: string;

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
        CandidatesModule,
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
        email: 'admin.candidates@example.com',
        password: 'AdminPass123',
        fullName: 'Admin User',
      });
    adminToken = adminUser.body.data.accessToken;

    const recruiterUser = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'recruiter.candidates@example.com',
        password: 'RecruiterPass123',
        fullName: 'Recruiter User',
      });
    recruiterToken = recruiterUser.body.data.accessToken;

    const company2User = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        email: 'company2.candidates@example.com',
        password: 'CompanyPass123',
        fullName: 'Company 2 User',
      });
    company2Token = company2User.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /candidates - Create Candidate', () => {
    it('should create candidate with valid data', () => {
      return request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: 'john.doe@example.com',
          fullName: 'John Doe',
          phone: '+1-555-0100',
          location: 'San Francisco, CA',
          currentCompany: 'Tech Corp',
          currentTitle: 'Senior Developer',
          yearsOfExperience: 5,
          linkedinUrl: 'https://linkedin.com/in/johndoe',
          githubUrl: 'https://github.com/johndoe',
          portfolioUrl: 'https://johndoe.dev',
          resume: 'https://storage.example.com/resumes/john-doe.pdf',
          skills: ['JavaScript', 'TypeScript', 'React', 'Node.js'],
        })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.id).toBeDefined();
          expect(res.body.data.email).toBe('john.doe@example.com');
          expect(res.body.data.fullName).toBe('John Doe');
          expect(res.body.data.companyId).toBeDefined();
          expect(res.body.data.addedById).toBeDefined();
          expect(res.body.data.status).toBe('ACTIVE');

          testCandidateId = res.body.data.id;
        });
    });

    it('should create candidate with minimal required fields', () => {
      return request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({
          email: 'minimal@example.com',
          fullName: 'Minimal Candidate',
        })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.data.email).toBe('minimal@example.com');
          expect(res.body.data.phone).toBeNull();
          expect(res.body.data.location).toBeNull();
        });
    });

    it('should reject invalid email format', () => {
      return request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: 'not-an-email',
          fullName: 'Invalid Email',
        })
        .expect(400);
    });

    it('should reject missing required fields', () => {
      return request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: 'missing.name@example.com',
          // Missing fullName
        })
        .expect(400);
    });

    it('should normalize email to lowercase', () => {
      return request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: 'UPPERCASE.EMAIL@EXAMPLE.COM',
          fullName: 'Uppercase Email Test',
        })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body.data.email).toBe('uppercase.email@example.com');
        });
    });

    it('should handle duplicate email within same company gracefully', async () => {
      // Create first candidate
      await request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: 'duplicate@example.com',
          fullName: 'Duplicate Test',
        })
        .expect(201);

      // Try to create duplicate
      return request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: 'duplicate@example.com',
          fullName: 'Duplicate Test 2',
        })
        .expect(409); // Conflict
    });

    it('should allow same email in different companies', async () => {
      const sharedEmail = 'shared@example.com';

      // Create in company 1
      await request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: sharedEmail,
          fullName: 'Company 1 Candidate',
        })
        .expect(201);

      // Create in company 2 - should succeed
      const company2Candidate = await request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${company2Token}`)
        .send({
          email: sharedEmail,
          fullName: 'Company 2 Candidate',
        })
        .expect(201);

      company2CandidateId = company2Candidate.body.data.id;
    });

    it('should require authentication', () => {
      return request(app.getHttpServer())
        .post('/candidates')
        .send({
          email: 'unauthorized@example.com',
          fullName: 'Unauthorized',
        })
        .expect(401);
    });
  });

  describe('GET /candidates - List Candidates', () => {
    it('should return paginated candidates for user company', () => {
      return request(app.getHttpServer())
        .get('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ page: 1, limit: 20 })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toBeInstanceOf(Array);
          expect(res.body.pagination).toBeDefined();
          expect(res.body.pagination.page).toBe(1);
          expect(res.body.pagination.limit).toBe(20);

          // Verify company isolation
          if (res.body.data.length > 0) {
            const firstCompanyId = res.body.data[0].companyId;
            res.body.data.forEach((candidate: { companyId: string }) => {
              expect(candidate.companyId).toBe(firstCompanyId);
            });
          }
        });
    });

    it('should filter candidates by status', () => {
      return request(app.getHttpServer())
        .get('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ status: 'ACTIVE' })
        .expect(200)
        .expect((res: Response) => {
          res.body.data.forEach((candidate: { status: string }) => {
            expect(candidate.status).toBe('ACTIVE');
          });
        });
    });

    it('should search candidates by name', () => {
      return request(app.getHttpServer())
        .get('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ search: 'John' })
        .expect(200)
        .expect((res: Response) => {
          res.body.data.forEach((candidate: { fullName: string; email: string }) => {
            const searchText = (candidate.fullName + ' ' + candidate.email).toLowerCase();
            expect(searchText).toContain('john');
          });
        });
    });

    it('should search candidates by email', () => {
      return request(app.getHttpServer())
        .get('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ search: 'john.doe@example.com' })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.data.length).toBeGreaterThan(0);
        });
    });

    it('should filter by skills', () => {
      return request(app.getHttpServer())
        .get('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ skills: 'TypeScript' })
        .expect(200);
    });

    it('should only show candidates from user company', async () => {
      const response = await request(app.getHttpServer())
        .get('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ page: 1, limit: 100 });

      const candidateIds = response.body.data.map((c: { id: string }) => c.id);
      expect(candidateIds).not.toContain(company2CandidateId);
    });
  });

  describe('GET /candidates/:id - Get Single Candidate', () => {
    it('should return candidate details when belongs to user company', () => {
      return request(app.getHttpServer())
        .get(`/candidates/${testCandidateId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.id).toBe(testCandidateId);
          expect(res.body.data.email).toBe('john.doe@example.com');
          expect(res.body.data.applications).toBeDefined();
        });
    });

    it('should return 404 for non-existent candidate', () => {
      return request(app.getHttpServer())
        .get('/candidates/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404)
        .expect((res: Response) => {
          expect(res.body.code).toBe('RES_CANDIDATE_NOT_FOUND');
        });
    });

    it('should return 403 when accessing candidate from different company (IDOR)', () => {
      return request(app.getHttpServer())
        .get(`/candidates/${testCandidateId}`)
        .set('Authorization', `Bearer ${company2Token}`)
        .expect(403)
        .expect((res: Response) => {
          expect(res.body.code).toBe('AUTH_COMPANY_MISMATCH');
        });
    });

    it('should return 400 for invalid UUID format', () => {
      return request(app.getHttpServer())
        .get('/candidates/not-a-uuid')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
    });
  });

  describe('PATCH /candidates/:id - Update Candidate', () => {
    it('should update candidate with valid data', () => {
      return request(app.getHttpServer())
        .patch(`/candidates/${testCandidateId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          fullName: 'John Doe (Updated)',
          currentTitle: 'Lead Developer',
          yearsOfExperience: 6,
        })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.fullName).toBe('John Doe (Updated)');
          expect(res.body.data.currentTitle).toBe('Lead Developer');
          expect(res.body.data.yearsOfExperience).toBe(6);
        });
    });

    it('should allow recruiter to update candidate', () => {
      return request(app.getHttpServer())
        .patch(`/candidates/${testCandidateId}`)
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({
          location: 'New York, NY',
        })
        .expect(200);
    });

    it('should prevent updating candidate from different company (IDOR)', () => {
      return request(app.getHttpServer())
        .patch(`/candidates/${testCandidateId}`)
        .set('Authorization', `Bearer ${company2Token}`)
        .send({
          fullName: 'Hijack Attempt',
        })
        .expect(403)
        .expect((res: Response) => {
          expect(res.body.code).toBe('AUTH_COMPANY_MISMATCH');
        });
    });

    it('should reject invalid email format on update', () => {
      return request(app.getHttpServer())
        .patch(`/candidates/${testCandidateId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: 'invalid-email',
        })
        .expect(400);
    });

    it('should return 404 when updating non-existent candidate', () => {
      return request(app.getHttpServer())
        .patch('/candidates/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          fullName: 'Update Non-existent',
        })
        .expect(404);
    });

    it('should allow partial updates', () => {
      return request(app.getHttpServer())
        .patch(`/candidates/${testCandidateId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          phone: '+1-555-0199',
        })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.data.phone).toBe('+1-555-0199');
          // Other fields should remain unchanged
          expect(res.body.data.email).toBe('john.doe@example.com');
        });
    });
  });

  describe('DELETE /candidates/:id - Delete Candidate', () => {
    let candidateToDelete: string;

    beforeEach(async () => {
      // Create a candidate to delete
      const response = await request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          email: 'to.delete@example.com',
          fullName: 'To Delete',
        });

      candidateToDelete = response.body.data.id;
    });

    it('should allow ADMIN to delete candidate', () => {
      return request(app.getHttpServer())
        .delete(`/candidates/${candidateToDelete}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
        });
    });

    it('should reject deletion by RECRUITER', async () => {
      // Create candidate as recruiter
      const response = await request(app.getHttpServer())
        .post('/candidates')
        .set('Authorization', `Bearer ${recruiterToken}`)
        .send({
          email: 'recruiter.delete@example.com',
          fullName: 'Recruiter Delete Test',
        });

      const candidateId = response.body.data.id;

      return request(app.getHttpServer())
        .delete(`/candidates/${candidateId}`)
        .set('Authorization', `Bearer ${recruiterToken}`)
        .expect(403)
        .expect((res: Response) => {
          expect(res.body.code).toBe('AUTH_INSUFFICIENT_ROLE');
        });
    });

    it('should prevent deleting candidate from different company', () => {
      return request(app.getHttpServer())
        .delete(`/candidates/${candidateToDelete}`)
        .set('Authorization', `Bearer ${company2Token}`)
        .expect(403);
    });

    it('should return 404 when deleting non-existent candidate', () => {
      return request(app.getHttpServer())
        .delete('/candidates/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });

    it('should cascade delete or handle related applications', async () => {
      // This tests data integrity - deleting a candidate should handle applications
      // Implementation depends on your cascade rules
      await request(app.getHttpServer())
        .delete(`/candidates/${candidateToDelete}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      // Verify candidate is deleted
      await request(app.getHttpServer())
        .get(`/candidates/${candidateToDelete}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);
    });
  });

  describe('GET /candidates/stats/overview - Candidate Statistics', () => {
    it('should return candidate statistics for company', () => {
      return request(app.getHttpServer())
        .get('/candidates/stats/overview')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data.total).toBeDefined();
          expect(res.body.data.byStatus).toBeDefined();
        });
    });

    it('should only include stats from user company', async () => {
      const company1Stats = await request(app.getHttpServer())
        .get('/candidates/stats/overview')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const company2Stats = await request(app.getHttpServer())
        .get('/candidates/stats/overview')
        .set('Authorization', `Bearer ${company2Token}`)
        .expect(200);

      // Stats should differ between companies
      expect(company1Stats.body.data.total).not.toBe(company2Stats.body.data.total);
    });
  });

  describe('Security Tests - Company Isolation', () => {
    it('should never expose candidates from other companies in list', async () => {
      const response = await request(app.getHttpServer())
        .get('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .query({ page: 1, limit: 100 });

      const candidateIds = response.body.data.map((c: { id: string }) => c.id);
      expect(candidateIds).not.toContain(company2CandidateId);
    });

    it('should prevent IDOR via direct candidate access', () => {
      return request(app.getHttpServer())
        .get(`/candidates/${company2CandidateId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });

    it('should prevent IDOR via candidate update', () => {
      return request(app.getHttpServer())
        .patch(`/candidates/${company2CandidateId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ fullName: 'Hijack Attempt' })
        .expect(403);
    });

    it('should prevent IDOR via candidate delete', () => {
      return request(app.getHttpServer())
        .delete(`/candidates/${company2CandidateId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(403);
    });
  });

  describe('Data Privacy Tests', () => {
    it('should not expose sensitive data in list view', async () => {
      const response = await request(app.getHttpServer())
        .get('/candidates')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      response.body.data.forEach((candidate: { passwordHash: unknown; ssn: unknown }) => {
        expect(candidate.passwordHash).toBeUndefined();
        expect(candidate.ssn).toBeUndefined();
      });
    });

    it('should not expose sensitive data in detail view', async () => {
      const response = await request(app.getHttpServer())
        .get(`/candidates/${testCandidateId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.data.passwordHash).toBeUndefined();
    });
  });
});
