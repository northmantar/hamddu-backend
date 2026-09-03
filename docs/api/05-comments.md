# 5. 댓글 API

## 5.1 `GET /boards/:boardId/comments`

> `author.profileImageUrl`은 프로필 이미지를 설정하지 않았거나 탈퇴한 회원이면 `null`입니다. 탈퇴 회원의 `author.nickname`은 `탈퇴한 회원`으로 내려갑니다.

게시글의 댓글 목록을 스레드 형식으로 조회합니다.

> **비로그인 조회 가능.** `Authorization` 헤더를 생략하면 게스트로 조회되며, 이때 댓글·대댓글의 `isLiked` 는 항상 `false` 입니다. 로그인 상태에서는 기존과 동일하게 실제 좋아요 여부가 내려갑니다. 댓글 작성·좋아요·신고는 로그인 필수입니다.

**Request**

- Headers:

    | **헤더** | **값** | **필수** |
    | --- | --- | --- |
    | Authorization | Bearer | No |
- Path Parameters:

    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | boardId | string (UUID) | Yes | 게시글 ID |
- Query Parameters:

    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | page | number | No | 페이지 번호 (기본값: 1) |
    | limit | number | No | 페이지당 항목 수 (기본값: 20) |
- Body: 없음

**Response (200)**

```json
{
  "data": [
    {
      "id": "comment-uuid-1",
      "body": "좋은 정보 감사합니다!",
      "depth": 0,
      "parentId": null,
      "likeCount": 5,
      "isLiked": false,
      "author": {
        "id": "author-uuid",
        "nickname": "뜨개초보",
        "profileImageUrl": "https://cdn.hamddu.online/media/abc123.jpg"
      },
      "children": [
        {
          "id": "comment-uuid-2",
          "body": "저도 같은 생각이에요!",
          "depth": 1,
          "parentId": "comment-uuid-1",
          "likeCount": 2,
          "isLiked": true,
          "author": {
            "id": "author-uuid-2",
            "nickname": "실뭉치장인",
            "profileImageUrl": "https://cdn.hamddu.online/media/abc123.jpg"
          },
          "children": [],
          "createdAt": "2026-04-09T13:30:00.000Z",
          "updatedAt": "2026-04-09T13:30:00.000Z"
        }
      ],
      "createdAt": "2026-04-09T13:00:00.000Z",
      "updatedAt": "2026-04-09T13:00:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "totalCount": 25,
    "totalPages": 2
  }
}
```

---

## 5.2 `POST /boards/:boardId/comments`

댓글 또는 대댓글을 작성합니다.

**Request**

- Headers:

    | **헤더** | **값** | **필수** |
    | --- | --- | --- |
    | Authorization | Bearer | Yes |
- Path Parameters:

    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | boardId | string (UUID) | Yes | 게시글 ID |
- Body:

    ```json
    {
      "body": "좋은 정보 감사합니다!",
      "parentId": null
    }
    ```

    | 필드 | 타입 | 필수 | 유효성 조건 |
    | --- | --- | --- | --- |
    | `body` | string | Yes | 1–1000자 |
    | `parentId` | string (UUID) | No | 부모 댓글 ID (대댓글인 경우) |

**Response (201)**

```json
{
  "id": "comment-uuid",
  "body": "좋은 정보 감사합니다!",
  "depth": 0,
  "parentId": null,
  "likeCount": 0,
  "isLiked": false,
  "author": {
    "id": "author-uuid",
    "nickname": "뜨개초보",
    "profileImageUrl": "https://cdn.hamddu.online/media/abc123.jpg"
  },
  "children": [],
  "createdAt": "2026-04-09T13:00:00.000Z",
  "updatedAt": "2026-04-09T13:00:00.000Z"
}
```

**Errors**

| **상태 코드** | **errorMessage** |
| --- | --- |
| 400 | "유효하지 않은 요청입니다." |
| 404 | "게시글을 찾을 수 없습니다." |
| 404 | "부모 댓글을 찾을 수 없습니다." |

---

## 5.3 `PATCH /boards/:boardId/comments/:commentId`

댓글을 수정합니다. 작성자 또는 관리자만 수정 가능합니다.

**Request**

- Headers:

    | **헤더** | **값** | **필수** |
    | --- | --- | --- |
    | Authorization | Bearer | Yes |
- Path Parameters:

    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | boardId | string (UUID) | Yes | 게시글 ID |
    | commentId | string (UUID) | Yes | 댓글 ID |
- Body:

    ```json
    {
      "body": "수정된 댓글 내용입니다."
    }
    ```

    | 필드 | 타입 | 필수 | 유효성 조건 |
    | --- | --- | --- | --- |
    | `body` | string | Yes | 1–1000자 |

**Response (200)**

```json
{
  "id": "comment-uuid",
  "body": "수정된 댓글 내용입니다.",
  "depth": 0,
  "parentId": null,
  "likeCount": 5,
  "isLiked": true,
  "author": {
    "id": "author-uuid",
    "nickname": "뜨개초보",
    "profileImageUrl": "https://cdn.hamddu.online/media/abc123.jpg"
  },
  "children": [],
  "createdAt": "2026-04-09T13:00:00.000Z",
  "updatedAt": "2026-04-09T14:00:00.000Z"
}
```

**Errors**

| **상태 코드** | **errorMessage** |
| --- | --- |
| 403 | "접근 권한이 없습니다." |
| 404 | "댓글을 찾을 수 없습니다." |

---

## 5.4 `DELETE /boards/:boardId/comments/:commentId`

댓글을 삭제합니다. 작성자 또는 관리자만 삭제 가능합니다.

**Request**

- Headers:

    | **헤더** | **값** | **필수** |
    | --- | --- | --- |
    | Authorization | Bearer | Yes |
- Path Parameters:

    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | boardId | string (UUID) | Yes | 게시글 ID |
    | commentId | string (UUID) | Yes | 댓글 ID |
- Body: 없음

**Response (204)**

```
No Content
```

**Errors**

| **상태 코드** | **errorMessage** |
| --- | --- |
| 403 | "접근 권한이 없습니다." |
| 404 | "댓글을 찾을 수 없습니다." |

---

## 5.5 `POST /boards/:boardId/comments/:commentId/like`

댓글에 좋아요를 누릅니다.

**Request**

- Headers:

    | **헤더** | **값** | **필수** |
    | --- | --- | --- |
    | Authorization | Bearer | Yes |
- Path Parameters:

    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | boardId | string (UUID) | Yes | 게시글 ID |
    | commentId | string (UUID) | Yes | 댓글 ID |
- Body: 없음

**Response (200)**

```json
{
  "commentId": "comment-uuid",
  "likeCount": 6,
  "isLiked": true
}
```

**Errors**

| **상태 코드** | **errorMessage** |
| --- | --- |
| 409 | "이미 좋아요한 댓글입니다." |

---

## 5.6 `DELETE /boards/:boardId/comments/:commentId/like`

댓글 좋아요를 취소합니다.

**Request**

- Headers:

    | **헤더** | **값** | **필수** |
    | --- | --- | --- |
    | Authorization | Bearer | Yes |
- Path Parameters:

    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | boardId | string (UUID) | Yes | 게시글 ID |
    | commentId | string (UUID) | Yes | 댓글 ID |
- Body: 없음

**Response (200)**

```json
{
  "commentId": "comment-uuid",
  "likeCount": 5,
  "isLiked": false
}
```

**Errors**

| **상태 코드** | **errorMessage** |
| --- | --- |
| 404 | "좋아요 기록을 찾을 수 없습니다." |

---

## 5.7 `POST /boards/:boardId/comments/:commentId/report`

댓글을 신고합니다.

**Request**

- Headers:

    | **헤더** | **값** | **필수** |
    | --- | --- | --- |
    | Authorization | Bearer | Yes |
- Path Parameters:

    | **파라미터** | **타입** | **필수** | **설명** |
    | --- | --- | --- | --- |
    | boardId | string (UUID) | Yes | 게시글 ID |
    | commentId | string (UUID) | Yes | 댓글 ID |
- Body:

    ```json
    {
      "reason": "spam",
      "description": "스팸 댓글입니다."
    }
    ```

    | 필드 | 타입 | 필수 | 유효성 조건 |
    | --- | --- | --- | --- |
    | `reason` | string | Yes | `spam` \| `harassment` \| `inappropriate` \| `copyright` \| `other` |
    | `description` | string | No | 최대 1000자 |

**Response (201)**

```json
{
  "id": "report-uuid",
  "commentId": "comment-uuid",
  "message": "신고가 접수되었습니다."
}
```

**Errors**

| **상태 코드** | **errorMessage** |
| --- | --- |
| 403 | "본인의 댓글은 신고할 수 없습니다." |
| 404 | "댓글을 찾을 수 없습니다." |
| 409 | "이미 신고한 댓글입니다." |
