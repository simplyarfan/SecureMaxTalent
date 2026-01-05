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
    forgotPassword: jest.fn(),
    resetPassword: jest.fn(),
    verifyEmail: jest.fn(),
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

  describe('forgotPassword', () => {
    it('should always return success to prevent email enumeration', async () => {
      mockAuthService.forgotPassword.mockResolvedValue({ success: true });

      const result = await controller.forgotPassword({
        email: 'test@example.com',
      });

      expect(result).toEqual({ success: true });
    });

    it('should return success even for non-existent emails', async () => {
      mockAuthService.forgotPassword.mockResolvedValue({ success: true });

      const result = await controller.forgotPassword({
        email: 'nonexistent@example.com',
      });

      expect(result).toEqual({ success: true });
    });
  });

  describe('resetPassword', () => {
    const resetDto = {
      token: 'valid-reset-token',
      password: 'NewPassword123',
    };

    it('should reset password with valid token', async () => {
      mockAuthService.resetPassword.mockResolvedValue({ success: true });

      const result = await controller.resetPassword(resetDto);

      expect(mockAuthService.resetPassword).toHaveBeenCalledWith(
        resetDto.token,
        resetDto.password
      );
      expect(result).toEqual({ success: true });
    });

    it('should throw BadRequestException for invalid token', async () => {
      mockAuthService.resetPassword.mockRejectedValue(
        new BadRequestException('Invalid or expired token')
      );

      await expect(controller.resetPassword(resetDto)).rejects.toThrow(
        BadRequestException
      );
    });

    it('should throw BadRequestException for weak password', async () => {
      mockAuthService.resetPassword.mockRejectedValue(
        new BadRequestException('Password too weak')
      );

      await expect(
        controller.resetPassword({ ...resetDto, password: 'weak' })
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getProfile', () => {
    it('should return current user profile', async () => {
      const req = { user: mockUser };

      const result = await controller.getProfile(req);

      expect(result).toEqual(mockUser);
    });
  });

  describe('verifyEmail', () => {
    it('should verify email with valid token', async () => {
      mockAuthService.verifyEmail.mockResolvedValue({ success: true });

      const result = await controller.verifyEmail({ token: 'valid-token' });

      expect(mockAuthService.verifyEmail).toHaveBeenCalledWith('valid-token');
      expect(result).toEqual({ success: true });
    });

    it('should throw BadRequestException for invalid verification token', async () => {
      mockAuthService.verifyEmail.mockRejectedValue(
        new BadRequestException('Invalid verification token')
      );

      await expect(
        controller.verifyEmail({ token: 'invalid-token' })
      ).rejects.toThrow(BadRequestException);
    });
  });
});
