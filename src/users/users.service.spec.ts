import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import { User } from '@entities/user.entity';
import { XpWallet } from '@entities/xp-wallet.entity';
import { PointWallet } from '@entities/point-wallet.entity';
import { NicknameAdjective } from '@entities/nickname-adjective.entity';
import { NicknameNoun } from '@entities/nickname-noun.entity';
import { Media } from '@entities/media.entity';
import { DeviceToken } from '@entities/device-token.entity';
import { RedisService } from '../redis/redis.service';
import { NicknameSequenceService } from '../nicknames/nickname-sequence.service';
import { RewardsService } from '../rewards/rewards.service';
import { Platform, UserStatus, UserType, AgeRange, UserGender, UserInterests, UserAbility } from '../enums/user.enum';
import { SurveyDto } from './dto/survey.dto';

describe('UsersService', () => {
  let service: UsersService;
  let userRepo: jest.Mocked<Repository<User>>;
  let adjectiveRepo: jest.Mocked<Repository<NicknameAdjective>>;
  let nounRepo: jest.Mocked<Repository<NicknameNoun>>;
  let dataSource: jest.Mocked<DataSource>;
  let redisService: jest.Mocked<RedisService>;
  let nicknameSequenceService: jest.Mocked<NicknameSequenceService>;
  let mediaRepo: jest.Mocked<Repository<Media>>;
  let mockDeviceTokenRepo: { delete: jest.Mock };

  const mockUser: Partial<User> = {
    id: 'user-123',
    email: 'test@example.com',
    platform: Platform.GOOGLE,
    platformUserId: 'google-123',
    type: UserType.MEMBER,
    nickname: 'Test User',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const mockUserRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      findAndCount: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
      existsBy: jest.fn(),
    };

    const mockAdjectiveRepo = {
      findBy: jest.fn(),
    };

    const mockNounRepo = {
      findBy: jest.fn(),
    };

    const mockDataSource = {
      query: jest.fn(),
    };

    const mockRedisService = {
      smembers: jest.fn(),
      del: jest.fn(),
    };

    const mockNicknameSequenceService = {
      allocateSuffix: jest.fn(),
      claimNicknameWithSuffix: jest.fn(),
    };

    const mockMediaRepo = {
      existsBy: jest.fn(),
    };

    mockDeviceTokenRepo = { delete: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(NicknameAdjective), useValue: mockAdjectiveRepo },
        { provide: getRepositoryToken(NicknameNoun), useValue: mockNounRepo },
        { provide: getRepositoryToken(XpWallet), useValue: { find: jest.fn().mockResolvedValue([]) } },
        { provide: getRepositoryToken(PointWallet), useValue: { find: jest.fn().mockResolvedValue([]) } },
        { provide: DataSource, useValue: mockDataSource },
        { provide: RedisService, useValue: mockRedisService },
        { provide: NicknameSequenceService, useValue: mockNicknameSequenceService },
        { provide: getRepositoryToken(Media), useValue: mockMediaRepo },
        { provide: getRepositoryToken(DeviceToken), useValue: mockDeviceTokenRepo },
        { provide: RewardsService, useValue: { enqueueReward: jest.fn().mockResolvedValue(undefined) } },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    userRepo = module.get(getRepositoryToken(User));
    adjectiveRepo = module.get(getRepositoryToken(NicknameAdjective));
    nounRepo = module.get(getRepositoryToken(NicknameNoun));
    dataSource = module.get(DataSource);
    redisService = module.get(RedisService);
    nicknameSequenceService = module.get(NicknameSequenceService);
    mediaRepo = module.get(getRepositoryToken(Media));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findById', () => {
    it('should return a user if found', async () => {
      userRepo.findOne.mockResolvedValue(mockUser as User);

      const result = await service.findById('user-123');

      expect(result).toEqual(mockUser);
      expect(userRepo.findOne).toHaveBeenCalledWith({ where: { id: 'user-123' } });
    });

    it('should return null if user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);

      const result = await service.findById('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('findByIdOrFail', () => {
    it('should return user if found', async () => {
      userRepo.findOne.mockResolvedValue(mockUser as User);

      const result = await service.findByIdOrFail('user-123');

      expect(result).toEqual(mockUser);
    });

    it('should throw NotFoundException if user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(service.findByIdOrFail('non-existent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findOrCreate', () => {
    it('should return existing user if found', async () => {
      userRepo.findOne.mockResolvedValue(mockUser as User);

      const result = await service.findOrCreate(Platform.GOOGLE, 'google-123', 'test@example.com');

      expect(result).toEqual(mockUser);
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('should create new member user if not found and not first user', async () => {
      userRepo.findOne.mockResolvedValue(null);
      userRepo.count.mockResolvedValue(1);
      userRepo.create.mockReturnValue({ ...mockUser, type: UserType.MEMBER } as User);
      userRepo.save.mockResolvedValue({ ...mockUser, type: UserType.MEMBER } as User);

      const result = await service.findOrCreate(Platform.GOOGLE, 'google-456', 'new@example.com');

      expect(result.type).toBe(UserType.MEMBER);
      expect(userRepo.save).toHaveBeenCalled();
    });

    it('should create admin user if first user', async () => {
      userRepo.findOne.mockResolvedValue(null);
      userRepo.count.mockResolvedValue(0);
      userRepo.create.mockReturnValue({ ...mockUser, type: UserType.ADMIN } as User);
      userRepo.save.mockResolvedValue({ ...mockUser, type: UserType.ADMIN } as User);

      const result = await service.findOrCreate(Platform.GOOGLE, 'google-456', 'new@example.com');

      expect(result.type).toBe(UserType.ADMIN);
    });

    it('이메일 없이도 가입된다 (애플은 이메일을 안 줄 수 있다)', async () => {
      const appleUser = { ...mockUser, platform: Platform.APPLE, email: null };
      userRepo.findOne.mockResolvedValue(null);
      userRepo.create.mockReturnValue(appleUser as User);
      userRepo.save.mockResolvedValue(appleUser as User);

      const result = await service.findOrCreate(Platform.APPLE, 'apple-sub-1', null);

      expect(result.email).toBeNull();
      // 이메일이 없으면 중복 확인 자체를 건너뛴다 (NULL 은 UQ 에 걸리지 않는다).
      expect(userRepo.findOne).toHaveBeenCalledTimes(1);
    });

    it('같은 이메일이 다른 소셜로 이미 가입돼 있으면 409 (500 아님)', async () => {
      userRepo.findOne
        .mockResolvedValueOnce(null) // 애플 계정으로는 가입 이력 없음
        .mockResolvedValueOnce({ ...mockUser, platform: Platform.GOOGLE } as User); // 이메일 주인

      await expect(
        service.findOrCreate(Platform.APPLE, 'apple-sub-1', 'test@example.com'),
      ).rejects.toMatchObject({
        response: { code: 'EMAIL_ALREADY_REGISTERED', platform: Platform.GOOGLE },
      });
      expect(userRepo.save).not.toHaveBeenCalled();
    });

    it('사전 확인 이후에 끼어든 이메일 중복도 409 로 바꾼다', async () => {
      userRepo.findOne
        .mockResolvedValueOnce(null) // 소셜 계정 조회
        .mockResolvedValueOnce(null) // 이메일 사전 확인 통과
        .mockResolvedValueOnce(null) // INSERT 실패 후 소셜 계정 재조회 — 경합 아님
        .mockResolvedValueOnce({ ...mockUser, platform: Platform.NAVER } as User); // 이메일 주인
      userRepo.create.mockReturnValue(mockUser as User);
      userRepo.save.mockRejectedValue({ code: '23505' });

      await expect(
        service.findOrCreate(Platform.APPLE, 'apple-sub-1', 'test@example.com'),
      ).rejects.toMatchObject({
        response: { code: 'EMAIL_ALREADY_REGISTERED', platform: Platform.NAVER },
      });
    });

    it('같은 소셜 계정이 동시에 가입되면 먼저 만들어진 row 를 쓴다', async () => {
      userRepo.findOne
        .mockResolvedValueOnce(null) // 소셜 계정 조회
        .mockResolvedValueOnce(null) // 이메일 사전 확인
        .mockResolvedValueOnce(mockUser as User); // 경합에서 진 뒤 재조회
      userRepo.create.mockReturnValue(mockUser as User);
      userRepo.save.mockRejectedValue({ driverError: { code: '23505' } });

      const result = await service.findOrCreate(
        Platform.GOOGLE,
        'google-123',
        'test@example.com',
      );

      expect(result).toEqual(mockUser);
    });

    it('이메일 없이 가입한 계정에 나중에 이메일이 오면 채워 넣는다', async () => {
      userRepo.findOne.mockResolvedValue({ ...mockUser, email: null } as User);

      const result = await service.findOrCreate(
        Platform.APPLE,
        'apple-sub-1',
        'late@example.com',
      );

      expect(userRepo.update).toHaveBeenCalledWith('user-123', { email: 'late@example.com' });
      expect(result.email).toBe('late@example.com');
    });

    it('이메일 백필이 중복으로 실패해도 로그인은 된다', async () => {
      userRepo.findOne.mockResolvedValue({ ...mockUser, email: null } as User);
      userRepo.update.mockRejectedValue({ code: '23505' });

      const result = await service.findOrCreate(
        Platform.APPLE,
        'apple-sub-1',
        'taken@example.com',
      );

      expect(result.email).toBeNull();
    });

    it('이미 이메일이 있으면 덮어쓰지 않는다', async () => {
      userRepo.findOne.mockResolvedValue(mockUser as User);

      await service.findOrCreate(Platform.GOOGLE, 'google-123', 'other@example.com');

      expect(userRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('updateMe', () => {
    it('should update profile image when media exists', async () => {
      mediaRepo.existsBy.mockResolvedValue(true);
      userRepo.findOne.mockResolvedValue({ ...mockUser, profileMediaId: 'media-1' } as User);

      const result = await service.updateMe('user-123', { profileMediaId: 'media-1' });

      expect(userRepo.update).toHaveBeenCalledWith('user-123', { profileMediaId: 'media-1' });
      expect(nicknameSequenceService.claimNicknameWithSuffix).not.toHaveBeenCalled();
      expect(result.profileMediaId).toBe('media-1');
    });

    it('should clear profile image when profileMediaId is null', async () => {
      userRepo.findOne.mockResolvedValue(mockUser as User);

      await service.updateMe('user-123', { profileMediaId: null });

      expect(mediaRepo.existsBy).not.toHaveBeenCalled();
      expect(userRepo.update).toHaveBeenCalledWith('user-123', { profileMediaId: null });
    });

    it('should throw BadRequestException if media does not exist', async () => {
      mediaRepo.existsBy.mockResolvedValue(false);

      await expect(service.updateMe('user-123', { profileMediaId: 'ghost' })).rejects.toThrow(
        BadRequestException,
      );
      expect(userRepo.update).not.toHaveBeenCalled();
    });

    it('should claim nickname and leave profile image untouched', async () => {
      userRepo.findOne.mockResolvedValue(mockUser as User);

      await service.updateMe('user-123', { nickname: '실뭉치장인' });

      expect(nicknameSequenceService.claimNicknameWithSuffix).toHaveBeenCalledWith(
        'user-123',
        '실뭉치장인',
      );
      expect(userRepo.update).not.toHaveBeenCalled();
    });
  });

  describe('completeSurvey', () => {
    it('should update user survey data', async () => {
      const surveyDto: SurveyDto = {
        age: AgeRange.AGE_2529,
        gender: UserGender.FEMALE,
        interests: UserInterests.CROCHET,
        ability: UserAbility.BEGINNER,
      };

      userRepo.findOne
        .mockResolvedValueOnce(mockUser as User)
        .mockResolvedValueOnce({ ...mockUser, ...surveyDto, surveyCompletedAt: new Date() } as User);

      const result = await service.completeSurvey('user-123', surveyDto);

      expect(userRepo.update).toHaveBeenCalledWith('user-123', expect.objectContaining({
        age: surveyDto.age,
        gender: surveyDto.gender,
        interests: surveyDto.interests,
        ability: surveyDto.ability,
      }));
      expect(result.age).toBe(surveyDto.age);
    });

    it('should throw NotFoundException if user not found', async () => {
      userRepo.findOne.mockResolvedValue(null);

      await expect(service.completeSurvey('non-existent', {} as any)).rejects.toThrow(NotFoundException);
    });
  });

  describe('generateNickname', () => {
    it('should generate unique nickname', async () => {
      adjectiveRepo.findBy.mockResolvedValue([{ word: 'Happy', isActive: true }] as NicknameAdjective[]);
      nounRepo.findBy.mockResolvedValue([{ word: 'Cat', isActive: true }] as NicknameNoun[]);
      userRepo.existsBy.mockResolvedValue(false);

      const result = await service.generateNickname();

      expect(result).toBe('Happy Cat');
    });

    it('should add suffix if nickname already taken', async () => {
      adjectiveRepo.findBy.mockResolvedValue([{ word: 'Happy', isActive: true }] as NicknameAdjective[]);
      nounRepo.findBy.mockResolvedValue([{ word: 'Cat', isActive: true }] as NicknameNoun[]);
      userRepo.existsBy.mockResolvedValue(true);
      nicknameSequenceService.allocateSuffix.mockResolvedValue(1);

      const result = await service.generateNickname();

      expect(result).toBe('Happy Cat1');
    });
  });

  describe('withdraw', () => {
    it('should anonymize identifiers, drop device tokens and clear redis tokens', async () => {
      redisService.smembers.mockResolvedValue(['hash1', 'hash2']);

      await service.withdraw('user-123');

      expect(userRepo.update).toHaveBeenCalledWith('user-123', expect.objectContaining({
        status: UserStatus.WITHDRAWN,
        platformUserId: null,
        email: null,
        name: '탈퇴한 회원',
        nickname: null,
        profileMediaId: null,
      }));
      expect(mockDeviceTokenRepo.delete).toHaveBeenCalledWith({ userId: 'user-123' });
      expect(redisService.del).toHaveBeenCalledWith('rt:hash1', 'rt:hash2');
      expect(redisService.del).toHaveBeenCalledWith('user_rts:user-123');
    });
  });

  describe('findAllUsers', () => {
    it('should return paginated users', async () => {
      const users = [mockUser as User];
      userRepo.findAndCount.mockResolvedValue([users, 1]);

      const result = await service.findAllUsers(1, 20);

      expect(result.data).toEqual(users);
      expect(result.totalCount).toBe(1);
      expect(userRepo.findAndCount).toHaveBeenCalledWith({
        order: { createdAt: 'DESC' },
        skip: 0,
        take: 20,
      });
    });
  });

  describe('updateUserType', () => {
    it('should update user type', async () => {
      userRepo.findOne.mockResolvedValue(mockUser as User);

      const result = await service.updateUserType('user-123', UserType.ADMIN);

      expect(userRepo.update).toHaveBeenCalledWith('user-123', { type: UserType.ADMIN });
      expect(result.type).toBe(UserType.ADMIN);
    });
  });
});
