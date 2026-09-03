import { Test, TestingModule } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { NotFoundException } from "@nestjs/common";
import { CommentsService } from "./comments.service";
import { BoardComment } from "@entities/board-comment.entity";
import { BoardCommentLike } from "@entities/board-comment-like.entity";
import { Board } from "@entities/board.entity";
import { User } from "@entities/user.entity";
import { UserStatus } from "@enums/user.enum";
import { RewardsService } from "../rewards/rewards.service";

describe("CommentsService.findAll — 비로그인 조회", () => {
  let service: CommentsService;
  let boardRepo: { findOne: jest.Mock };
  let commentRepo: { findAndCount: jest.Mock; createQueryBuilder: jest.Mock };
  let commentLikeRepo: { createQueryBuilder: jest.Mock };
  let likeQueryBuilder: { where: jest.Mock; andWhere: jest.Mock; getMany: jest.Mock };

  const member = {
    id: "member-1",
    status: UserStatus.ACTIVE,
    nickname: "실뭉치장인",
    profileMedia: null,
  };

  const rootComment = {
    id: "comment-1",
    boardId: "board-1",
    parentId: null,
    body: "좋은 정보 감사합니다!",
    depth: 0,
    likeCount: 3,
    member,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as BoardComment;

  beforeEach(async () => {
    boardRepo = { findOne: jest.fn().mockResolvedValue({ id: "board-1" }) };

    const childQueryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };

    commentRepo = {
      findAndCount: jest.fn().mockResolvedValue([[rootComment], 1]),
      createQueryBuilder: jest.fn().mockReturnValue(childQueryBuilder),
    };

    likeQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([{ commentId: "comment-1" }]),
    };
    commentLikeRepo = { createQueryBuilder: jest.fn().mockReturnValue(likeQueryBuilder) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentsService,
        { provide: getRepositoryToken(BoardComment), useValue: commentRepo },
        { provide: getRepositoryToken(BoardCommentLike), useValue: commentLikeRepo },
        { provide: getRepositoryToken(Board), useValue: boardRepo },
        { provide: getRepositoryToken(User), useValue: { findOne: jest.fn() } },
        { provide: RewardsService, useValue: { enqueueReward: jest.fn() } },
      ],
    }).compile();

    service = module.get(CommentsService);
  });

  it("로그인 상태에서는 좋아요 여부를 기존대로 내려준다", async () => {
    const result = await service.findAll("board-1", "member-1", {});

    expect(result.data[0].isLiked).toBe(true);
    expect(commentLikeRepo.createQueryBuilder).toHaveBeenCalled();
  });

  it("비로그인이면 좋아요 조회를 건너뛰고 isLiked 는 false 로 내려준다", async () => {
    const result = await service.findAll("board-1", null, {});

    expect(result.data[0].isLiked).toBe(false);
    expect(commentLikeRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("비로그인이어도 댓글 본문과 페이지네이션은 그대로 내려준다", async () => {
    const result = await service.findAll("board-1", null, { page: 1, limit: 20 });

    expect(result.data[0].body).toBe("좋은 정보 감사합니다!");
    expect(result.data[0].author.nickname).toBe("실뭉치장인");
    expect(result.meta).toEqual({ page: 1, limit: 20, totalCount: 1, totalPages: 1 });
  });

  it("없는 게시글이면 비로그인이어도 404", async () => {
    boardRepo.findOne.mockResolvedValue(null);

    await expect(service.findAll("board-404", null, {})).rejects.toThrow(NotFoundException);
  });
});
