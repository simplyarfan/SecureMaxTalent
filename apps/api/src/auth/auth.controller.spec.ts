import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: AuthService;

  const mockUser = {
    id: 'user-123',
    email: 'test@example.com',
    fullName: 'Test User',
    role: 'RECRUITER',
    companyId: 'company-123',
  };

  const mockAuthService = {
    validateUser: jest.fn(),
    login: jest.fn(),
    register: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('login', () => {
    const loginDto = {
      email: 'test@example.com',
      password: 'Password123',
    };

    it('should return access token for valid credentials', async () => {
      mockAuthService.validateUser.mockResolvedValue(mockUser);
      mockAuthService.login.mockResolvedValue({
        access_token: 'jwt-token',
        user: mockUser,
      });

      const result = await controller.login(loginDto);

      expect(mockAuthService.validateUser).toHaveBeenCalledWith(
        loginDto.email,
        loginDto.password
      );
      expect(mockAuthService.login).toHaveBeenCalledWith(mockUser);
      expect(result).toEqual({
        access_token: 'jwt-token',
        user: mockUser,
      });
    });

    it('should throw UnauthorizedException for invalid credentials', async () => {
      mockAuthService.validateUser.mockResolvedValue(null);

      await expect(controller.login(loginDto)).rejects.toThrow(
        UnauthorizedException
      );
      expect(mockAuthService.login).not.toHaveBeenCalled();
    });

    it('should normalize email to lowercase', async () => {
      const uppercaseEmailDto = {
        email: 'TEST@EXAMPLE.COM',
        password: 'Password123',
      };
      mockAuthService.validateUser.mockResolvedValue(mockUser);
      mockAuthService.login.mockResolvedValue({
        access_token: 'jwt-token',
        user: mockUser,
      });

      await controller.login(uppercaseEmailDto);

      expect(mockAuthService.validateUser).toHaveBeenCalledWith(
        'test@example.com',
        'Password123'
      );
    });
  });

  describe('register', () => {
    const registerDto = {
      email: 'new@example.com',
      password: 'Password123',
      fullName: 'New User',
    };

    it('should create a new user and return access token', async () => {
      const newUser = { ...mockUser, email: registerDto.email };
      mockAuthService.register.mockResolvedValue({
        access_token: 'jwt-token',
        user: newUser,
      });

      const result = await controller.register(registerDto);

      expect(mockAuthService.register).toHaveBeenCalledWith(registerDto);
      expect(result).toEqual({
        access_token: 'jwt-token',
        user: newUser,
      });
    });

    it('should throw BadRequestException if email already exists', async () => {
      mockAuthService.register.mockRejectedValue(
        new BadRequestException('Email already exists')
      );

      await expect(controller.register(registerDto)).rejects.toThrow(
        BadRequestException
      );
    });
  });

  // Note: Tests for forgotPassword, resetPassword, getProfile, and verifyEmail
  // are commented out until these methods are implemented in AuthController.
  // See auth.controller.ts for current available methods.
});
