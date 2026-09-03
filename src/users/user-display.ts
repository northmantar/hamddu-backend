import { Platform, UserStatus } from "@enums/user.enum";

export const WITHDRAWN_NAME = "탈퇴한 회원";

/** 다른 소셜로 가입된 이메일임을 안내할 때 쓰는 플랫폼 표기. */
export const PLATFORM_LABELS: Record<Platform, string> = {
  [Platform.GOOGLE]: "구글",
  [Platform.NAVER]: "네이버",
  [Platform.APPLE]: "애플",
};

/** 탈퇴 회원은 닉네임이 비워지므로 작성물에는 고정 문구를 노출한다. */
export function displayNickname(user: {
  status: UserStatus;
  nickname: string | null;
}): string {
  return user.status === UserStatus.WITHDRAWN ? WITHDRAWN_NAME : (user.nickname ?? "");
}
