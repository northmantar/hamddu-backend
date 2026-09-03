# RDB(Postgresql) 구성

## ERD

- plantuml syntax
    
    ```
    @startuml
    
    skinparam linetype ortho
    skinparam ranksep 100
    
    entity member #FFD5B4 {
      * id
      --
      * status <<enum>>
      * type <<enum>>
      * platform_user_id
      * platform
      * email
      * password
      * nickname
      * age
      * gender
      * interests
      * ability
      * profile_media_id <<FK>>
      * survey_completed_at
      * created_at
      * withdrawn_at
    }
    
    entity channel #FAFAD2 {
      * id
      --
      * profile_media_id
      * banner_media_id
      --
      * name
      * platform <<enum>>
      * source_channel_id
      * status <<enum>>
      * description
      * added_at
    }

    entity channel_link #FAFAD2 {
      * id
      --
      * channel_id
      --
      * type <<enum>>
      * label
      * url
      * sort_order
      * created_at
    }
    
    entity content #FAFAD2 {
      * id
      --
      * channel_id
      * media_id
      * active_media_id
      --
      * source_video_id
      * name
      * type <<enum>>
      * interests <<enum>>
      * sort_order
      * point_applyable
      * uploaded_at
      * created_at
      * updated_at
    }
    
    entity watch_history #FAFAD2 {
      * id
      --
      * member_id
      * content_id
      --
      * total_duration
      * last_watched_timestamp
      * watch_rate
      * created_at
      * last_watched_at
    }
    
    entity challenge #FAFAD2 {
      * id
      --
      * member_id
      * content_id
      * media_id
      --
      * title
      * body
      * created_at
    }
    
    entity media #FFE4E1 {
      * id
      --
      * uploader_id
      --
      * url
      * mime_type
      * created_at
    }

    entity board_media #FFE4E1 {
      * id
      --
      * board_id
      * media_id
      --
      * sort_order
      * created_at
    }

    entity board #E1FFE1 {
      * id
      --
      * status <<enum>>
      * member_id
      * category_id
      * thumbnail_media_id
      * title
      * body
      * like_count
      * is_hidden
      * created_at
      * updated_at
      * deleted_at
    }
    
    entity board_like #E1FFE1 {
      * id
      --
      * board_id
      * member_id
      --
      * created_at
    }
    
    entity board_category #E1FFE1 {
      * id
      --
      * label
      * status <<enum>>
      * created_at
    }
    
    entity board_comment #E1FFE1 {
      * id
      --
      * board_id
      * member_id
      * parent_id
      --
      * body
      * depth
      * like_count
      * is_hidden
      * created_at
      * updated_at
      * deleted_at
    }

    entity board_comment_like #E1FFE1 {
      * id
      --
      * comment_id
      * member_id
      --
      * created_at
    }

    entity board_report #E1FFE1 {
      * id
      --
      * board_id
      * reporter_id
      --
      * reason <<enum>>
      * description
      * status <<enum>>
      * created_at
      * processed_at
    }

    entity comment_report #E1FFE1 {
      * id
      --
      * comment_id
      * reporter_id
      --
      * reason <<enum>>
      * description
      * status <<enum>>
      * created_at
      * processed_at
    }

    entity point_earning_policy #D2D2FF {
      * id
      --
      * action_type
      * point_amount
      * is_one_time
      * is_active
      * created_at
      * updated_at
    }
    
    entity point_wallet #D2D2FF {
      * id
      --
      * member_id
      --
      * balance
      * total_earned
      * total_used
      * created_at
      * updated_at
    }
    
    entity point_transaction #D2D2FF {
      * id
      --
      * member_id
      * policy_id
      --
      * ref_id
      * ref_type
      --
      * cancel_target_id
      --
      * type <<enum>>
      * status <<enum>>
      * description
      * amount
      * expired_at
      * created_at
    }
    
    entity point_use_detail #D2D2FF {
      * id
      --
      * use_tx_id
      * earn_tx_id
      * consumed_amount
    }
    
    entity xp_level_policy #FFDEE9 {
      * id
      --
      * level
      * xp_threshold
      * label
      * is_active
      * created_at
      * updated_at
    }
    
    entity xp_wallet #FFDEE9 {
      * id
      --
      * member_id
      * policy_id
      --
      * total_xp
      * current_level
      * xp_to_next_level
      * created_at
      * updated_at
    }
    
    entity xp_transaction #FFDEE9 {
      * id
      --
      * member_id
      * wallet_id
      * earning_policy_id
      --
      * ref_id
      * ref_type
      --
      * amount
      * description
      * created_at
    }
    
    entity feedback #FFD5B4 {
      * id
      --
      * member_id
      --
      * body
      * created_at
    }
    
    member ||--o{ media
    member }o--o| media : profile_image
    media ||--o{ board_media
    board ||--o{ board_media
    board }o--o| media : thumbnail
    content }o--o| media : symbol_icon_default
    content }o--o| media : symbol_icon_active
    channel }o--o| media : profile
    channel }o--o| media : banner
    channel ||--o{ channel_link
    challenge }o--o| media : proof_image

    channel ||--o{ content
    member ||--o{ watch_history
    member ||--o{ board
    member ||--o{ board_comment
    member ||--o{ challenge
    member ||--o{ feedback
    member ||--o{ point_wallet
    member ||--o{ point_transaction
    member ||--o| xp_wallet
    member ||--o{ xp_transaction
    xp_level_policy ||--o{ xp_wallet
    xp_wallet ||--o{ xp_transaction
    board ||--o{ board_comment
    board_comment ||--o{ board_comment : parent/child
    board_comment ||--o{ board_comment_like
    member ||--o{ board_comment_like
    board_comment ||--o{ point_transaction
    board }o--|| board_category
    board ||--o{ board_like
    board ||--o{ board_report
    member ||--o{ board_report
    board_comment ||--o{ comment_report
    member ||--o{ comment_report
    content ||--o{ watch_history
    content ||--|{ challenge
    challenge ||--o{ point_transaction
    watch_history ||--o{ point_transaction
    point_wallet ||--o{ point_transaction
    point_earning_policy |o--o{ point_transaction
    point_transaction ||--o{ point_use_detail: USE:EARN = 1:0..N
    point_transaction ||--o{ point_use_detail: EARN:USE = 1:0..N
    
    @enduml
    ```
    

## 테이블 목록

### 회원 테이블 (`member`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | **`<<pkey>>`** 회원 ID |
| status | enum | 유저 상태 (`active` | `withdrawn`) |
| type | enum | 유저 유형 (`admin` | `member`) |
| platform_user_id | varchar | 플랫폼 유저 ID (애플은 identity token 의 `sub`) |
| platform | enum | 가입 플랫폼 (`naver` \| `google` \| `apple`) |
| email | varchar | 가입 이메일 (nullable, *암호화 고려). 애플은 이메일을 최초 1회만 주거나 아예 주지 않아 NULL 일 수 있다. |
| name | varchar | 유저명(*암호화 고려) |
| nickname | varchar | `<<unique>>` 유저 닉네임 (전역 유일, 닉네임 점유의 기준. `register`/닉네임 변경 시 이 컬럼에 기록) |
| age | enum | 유저 연령대 (`1418` ~ `50+`) |
| gender | enum | 유저 성별 (`M` | `F`) |
| interests | enum | 유저 관심사 (`crochet` | `knitting`) |
| ability | enum | 유저 실력 (`beginner` ~ `expert`) |
| profile_media_id | uuid | 프로필 이미지 미디어 ID (nullable, `POST /media` 응답의 id. 미디어 삭제 시 NULL, 탈퇴 시 NULL) |
| survey_completed_at | timestamp | 설문 완료 일시 |
| created_at | timestamp | 유저 생성 일시 |
| withdrawn_at | timestamp | 유저 탈퇴 일시 |

- `UNIQUE(platform, platform_user_id, type)` — 같은 소셜 계정이 admin/member row로 공존할 수 있다.
- `UNIQUE(email, type)` — 같은 이메일은 회원 계정 하나에만 붙는다. 다른 소셜로 재가입을 시도하면 `409 EMAIL_ALREADY_REGISTERED`(응답에 기존 가입 `platform` 포함)로 막는다. 이메일이 NULL 인 행은 PG 특성상 제약에 걸리지 않으므로 애플 가입과 탈퇴 회원 여럿이 공존한다.
- 탈퇴 시 `email`/`platform_user_id`/`nickname` 을 NULL 로 비우므로 재가입이 막히지 않는다.
- `platform` enum 에 `apple` 추가: 마이그레이션 `1751500000000`.

### 닉네임 형용사 테이블 (`nickname_adjectives`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 형용사 ID |
| word | text | `<<unique>>` 형용사 |
| is_active | boolean | 현재 사용 여부 |

### 닉네임 명사 테이블 (`nickname_nouns`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 명사 ID |
| word | text | `<<unique>>` 명사 |
| is_active | boolean | 현재 사용 여부 |

### 닉네임 접미사 카운터 테이블 (`nickname_bases`)

base 닉네임이 중복될 때 붙일 다음 숫자 접미사를 관리하는 카운터 테이블입니다. `register`/닉네임 변경 시 동일 base가 겹치면 `next_suffix` 값을 원자적으로 증가시켜 `실뭉치장인1`, `실뭉치장인2` … 형태로 점유합니다. (닉네임 점유 자체의 유일성은 `member.nickname` 의 UNIQUE 제약으로 보장)

| name | type | description |
| --- | --- | --- |
| base_nickname | text | `<<pkey>>` 접미사 없는 기준 닉네임 |
| next_suffix | bigint | 다음에 부여할 접미사 숫자 (기본값 2) |

### 채널 테이블 (`channels`)

| name | type | description |
| --- | --- | --- |
| id | uuid | **`<<pkey>>`** 채널 ID |
| name | varchar(255) | 채널명 |
| platform | enum | 플랫폼 (`youtube`) |
| source_channel_id | varchar | `<<unique>>` 플랫폼 채널 ID |
| status | enum | 채널 상태 (`active` \| `inactive`) |
| description | text | 채널 홈 소개글 (nullable) |
| profile_media_id | uuid | 채널 홈 프로필(로고) 이미지 미디어 ID (nullable) |
| banner_media_id | uuid | 채널 홈 배너(커버) 이미지 미디어 ID (nullable) |
| added_at | timestamptz | 채널 추가 일시 |

### 채널 외부 링크 테이블 (`channel_links`)

채널 홈에 노출되는 인스타그램·스마트스토어 등 외부 링크. `PATCH /channels/:id`의 `links`로 **전량 교체**된다.

| name | type | description |
| --- | --- | --- |
| id | uuid | **`<<pkey>>`** 링크 ID |
| channel_id | uuid | 채널 ID |
| type | enum | 링크 종류 (`instagram` \| `smartstore` \| `youtube` \| `website` \| `etc`) |
| label | varchar(50) | 표시명 (nullable, `etc`일 때 필수) |
| url | text | 링크 URL |
| sort_order | integer | 노출 순서 (0부터 시작) |
| created_at | timestamp | 생성 일시 |

- 채널 삭제 시 cascade 삭제
- `(channel_id, sort_order)` 복합 인덱스

### 콘텐츠 테이블 (`contents`)

| name | type | description |
| --- | --- | --- |
| id | uuid | **`<<pkey>>`** 콘텐츠 ID |
| channel_id | uuid | 콘텐츠 업로드 채널 ID (nullable) |
| media_id | uuid | 기호 버튼 **기본(눌리지 않은) 상태** 아이콘 미디어 ID (nullable, symbol 타입에만 사용) |
| active_media_id | uuid | 기호 버튼 **눌린 상태** 아이콘 미디어 ID (nullable, symbol 타입에만 사용) |
| source_video_id | varchar | `<<unique>>` 플랫폼 비디오 ID |
| name | varchar | 영상 제목 |
| type | enum | 영상 유형 (`symbol` \| `free` \| `normal`) |
| status | enum | 콘텐츠 상태 (`active` \| `inactive`), 기본값 `active` |
| interests | enum | 콘텐츠 분류 (`crochet` \| `knitting`) |
| sort_order | integer | interests 내 정렬 순서 (1부터 시작, 튜토리얼만 해당) |
| point_applyable | boolean | 포인트 지급 여부(*기법 튜토리얼만 해당) |
| uploaded_at | timestamp | 콘텐츠 업로드 일시 |
| created_at | timestamp | 콘텐츠 추가 일시 |
| updated_at | timestamp | 콘텐츠 수정 일시 |

### 인증 게시글 테이블 (`challenge`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 인증 게시글 ID |
| member_id | uuid_short() | 게시글 업로드 유저 ID |
| content_id | uuid_short() | 인증 전 시청한 콘텐츠 ID |
| media_id | uuid | 인증 이미지 미디어 ID (nullable, `POST /media/upload` 응답의 id) |
| title | text | 인증 게시글 제목(*기획에 없어도 유지) |
| body | text | 인증 게시글 내용(*기획에 없어도 유지) |
| created_at | timestamp | 인증 게시글 작성 일시 |

### 미디어 테이블 (`media`)

파일 원본은 Cloudflare R2 버킷에 저장되며, `url` 컬럼에는 `CDN_BASE_URL/media/{timestamp}-{filename}` 형식의 CDN 공개 URL이 기록됩니다.

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 미디어 ID |
| uploader_id | uuid_short() | 업로드한 유저 ID (탈퇴 시 NULL) |
| url | text | Cloudflare R2에 업로드된 파일의 CDN 공개 URL |
| mime_type | varchar(100) | MIME 타입 (예: `image/jpeg`, `image/png`) |
| created_at | timestamp | 업로드 일시 |

### 게시글-미디어 연결 테이블 (`board_media`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` ID |
| board_id | uuid_short() | 게시글 ID |
| media_id | uuid_short() | 미디어 ID |
| sort_order | integer | 이미지 노출 순서 (0부터 시작) |
| created_at | timestamp | 연결 생성 일시 |
- 게시글 삭제 시 cascade 삭제
- 미디어 삭제 시 cascade 삭제

### 게시글 테이블 (`board`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 게시글 ID |
| status | enum | 게시글 상태 (`draft` \| `published` \| `deleted`) |
| member_id | uuid_short() | 게시글 업로드 유저 ID |
| category_id | uuid_short() | 게시글 카테고리 ID |
| thumbnail_media_id | uuid_short() | 대표 이미지 미디어 ID (nullable) |
| title | text | 게시글 타이틀 |
| body | text | 게시글 내용 |
| like_count | integer | 좋아요 수 |
| is_hidden | boolean | 신고로 인한 숨김 여부 (default: false) |
| created_at | timestamp | 게시글 작성 일시 |
| updated_at | timestamp | 게시글 수정 일시 |
| deleted_at | timestamp | 게시글 삭제 일시 (논리삭제) |

### 게시글 카테고리 테이블 (`board_category`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 게시글 카테고리 ID |
| label | varchar | 카테고리명 |
| status | enum | 카테고리 상태 (`enabled` | `disabled`) |
| created_at | timestamp | 카테고리 생성 일시 |

### 게시글 댓글 테이블 (`board_comment`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 게시글 댓글 ID |
| board_id | uuid_short() | 소속 게시글 ID |
| member_id | uuid_short() | 댓글 작성 유저 ID |
| parent_id | uuid_short() | 부모 댓글 ID (대댓글인 경우, 루트 댓글이면 null) |
| body | text | 댓글 내용 |
| depth | integer | 댓글 깊이 (0: 루트 댓글, 1: 대댓글) |
| like_count | integer | 좋아요 수 |
| is_hidden | boolean | 신고로 인한 숨김 여부 (default: false) |
| created_at | timestamp | 댓글 작성 일시 |
| updated_at | timestamp | 댓글 수정 일시 |
| deleted_at | timestamp | 댓글 삭제 일시 (논리삭제) |

### 게시글 댓글 좋아요 테이블 (`board_comment_like`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 댓글 좋아요 ID |
| comment_id | uuid_short() | 댓글 ID |
| member_id | uuid_short() | 좋아요 액션을 수행한 유저 ID |
| created_at | timestamp | 좋아요 액션 수행 일시 |

### 게시글 좋아요 테이블 (`board_like`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 게시글 좋아요 ID |
| board_id | uuid_short() | 게시글 ID |
| member_id | uuid_short() | 좋아요 액션을 수행한 유저 ID |
| created_at | timestamp | 좋아요 액션 수행 일시 |

### 게시글 신고 테이블 (`board_report`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 신고 ID |
| board_id | uuid_short() | 신고 대상 게시글 ID |
| reporter_id | uuid_short() | 신고자 유저 ID |
| reason | enum | 신고 사유 (`spam` \| `harassment` \| `inappropriate` \| `copyright` \| `other`) |
| description | text | 신고 상세 내용 (nullable) |
| status | enum | 신고 처리 상태 (`pending` \| `resolved` \| `rejected`) |
| created_at | timestamp | 신고 일시 |
| processed_at | timestamp | 처리 완료 일시 (nullable) |

- `board_id` + `reporter_id` UNIQUE 제약조건 (동일 게시글에 중복 신고 방지)
- 게시글 삭제 시 cascade 삭제
- 유저 삭제 시 cascade 삭제

### 댓글 신고 테이블 (`comment_report`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 신고 ID |
| comment_id | uuid_short() | 신고 대상 댓글 ID |
| reporter_id | uuid_short() | 신고자 유저 ID |
| reason | enum | 신고 사유 (`spam` \| `harassment` \| `inappropriate` \| `copyright` \| `other`) |
| description | text | 신고 상세 내용 (nullable) |
| status | enum | 신고 처리 상태 (`pending` \| `resolved` \| `rejected`) |
| created_at | timestamp | 신고 일시 |
| processed_at | timestamp | 처리 완료 일시 (nullable) |

- `comment_id` + `reporter_id` UNIQUE 제약조건 (동일 댓글에 중복 신고 방지)
- 댓글 삭제 시 cascade 삭제
- 유저 삭제 시 cascade 삭제

### 유튜브 시청 기록 테이블 (`watch_history`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>` 시청기록 ID |
| member_id | uuid_short() | 콘텐츠 시청 유저 ID |
| content_id | uuid_short() | 콘텐츠 ID |
| total_duration | integer | 전체 영상 길이 |
| last_watched_timestamp | time | 마지막으로 시청한 타임스탬프 (HH:mm:ss) |
| watch_rate | integer | 시청 비율 (썸네일에 시청 기록 표시하기 위함.) |
| created_at | timestamp | 최초 시청 일시 |
| last_watched_at | timestamp | 마지막 시청 일시 |

### 포인트 액션 타입 lookup / 보상 카탈로그 (`point_action_types`)

| name | type | description |
| --- | --- | --- |
| code | varchar(50) | `<<pkey>>` 액션 코드 (예: `WATCH`, `BOARD_CREATE`) |
| label_ko | varchar(100) | 한글 라벨 (예: `시청`, `게시글 작성`) |
| ref_type | varchar(50) | 보상 이벤트가 발생하는 참조 테이블명 (예: `board`) |
| ref_action | reward_action_enum | CRUD 액션 (`CREATE`/`READ`/`UPDATE`/`DELETE`) |
| is_active | boolean | 활성화 여부 |
| created_at | timestamp | 생성 일시 |
| updated_at | timestamp | 수정 일시 |
- `UNIQUE(ref_type, ref_action)` — 이벤트당 카탈로그 1행.
- 보상 정책 v2(데이터 주도): 큐 프로세서가 발생 이벤트 `(ref_type, ref_action)`로 카탈로그→정책을 조회해 자동 지급. (ref/reward-policy-v2.md)
- 어드민에서 런타임 추가/수정/삭제 가능. **단, `(ref_type, ref_action)`은 코드 레지스트리(`REWARD_EVENTS`, `GET /points/reward-events`)에 등록된 쌍만 생성 허용.**
- `ref_type`은 물리 테이블명이 원칙이나, 도메인 이벤트는 논리 이벤트명 사용 가능 (예: `tutorial_watch` = 튜토리얼 시청 완료, refId=watch_history.id).
- 시드: `WATCH`(tutorial_watch,CREATE, "튜토리얼 시청 완료"), `CHALLENGE`(challenge,CREATE), `COMMENT`(board_comment,CREATE), `BOARD_CREATE`(board,CREATE), `USER_SIGNUP`(users,CREATE).
- 마이그레이션: `1750400000000`(ref 컬럼+BOARD_CREATE), `1750500000000`(USER_SIGNUP), `1750600000000`(WATCH를 tutorial_watch로 리타깃).
- 기존 `point_action_type_enum`은 1750100000000에서 제거, `ref_type`/`ref_action`은 1750400000000에서 추가.

### 포인트 정책 테이블 (`point_earning_policies`)

| name | type | description |
| --- | --- | --- |
| id | uuid | `<<pkey>>` 정책 ID |
| action_type | varchar(50) | FK → `point_action_types.code`. 정책 발동 액션 코드 |
| point_amount | integer | 지급 포인트량 |
| is_one_time | boolean | 최초 1회 적립 여부 |
| is_active | boolean | 정책 유효여부 |
| created_at | timestamp | 정책 생성 일시 |
| updated_at | timestamp | 정책 수정 일시 |

### 회원별 포인트 잔액 관리 테이블 (`point_wallet`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 잔액 이력 ID |
| member_id | uuid_short() | 연관 유저 ID |
| balance | integer | 잔액 |
| total_earned | integer | 전체 적립액 (누계) |
| total_used | integer | 전체 사용액 (누계) |
| created_at | timestamp | 잔액 이력 생성 일시 |
| updated_at | timestamp | 잔액 이력 업데이트 일시 |

### 포인트 트랜잭션 테이블 (`point_transaction`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 트랜잭션 ID |
| member_id | uuid_short() | 트랜잭션 주체 유저 ID |
| policy_id | uuid_short() | 포인트 정책 ID |
| ref_id | uuid_short() | 참조 행의 ID (포인트 적립 행위와 연관된 테이블의 key) |
| ref_type | varchar | 참조 테이블 식별자 (포인트 적립 행위와 연관된 테이블의 레이블) |
| cancel_target_id | uuid_short() | 취소 시 원래 트랜잭션 ID |
| type | enum | 트랜잭션 유형 (`EARN` | `USE` | `CANCEL`) |
| status | enum | 트랜잭션 상태 (`COMPLETED` | `CANCEL`) |
| description | text | 트랜잭션 설명 |
| amount | integer | 트랜잭션 포인트량 (양수: 적립, 음수: 사용) |
| expired_at | timestamp | 포인트 만료 일시 (type이 `EARN` 인 경우에만 설정됨.) |
| created_at | timestamp | 트랜잭션 발생 일시 |
- ref_id + ref_type을 활용하여 다형성 구현
- 포인트 적립 행위에 대한 여러가지 유형이 추가되어도 해당 유형의 컬럼을 계속 추가하지 않을 수 있음.
- 참고: https://ws-pace.tistory.com/175

### 포인트 사용 상세 테이블 (`point_use_detail`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 사용 상세내역 ID |
| use_tx_id | uuid_short() | `USE` 트랜잭션 ID (`EARN` 트랜잭션과 1:N 관계) |
| earn_tx_id | uuid_short() | `EARN` 트랜잭션 ID (`USE` 트랜잭션과 1:N 관계) |
| consumed_amount | integer | 해당 `EARN` 트랜잭션으로 적립된 값 중 소진 양 |
- 포인트 사용과 적립의 M:N 관계 정립을 위한 테이블

### XP 액션 타입 lookup / 보상 카탈로그 (`xp_action_types`)

| name | type | description |
| --- | --- | --- |
| code | varchar(50) | `<<pkey>>` 액션 코드 (예: `USER_SIGNUP`, `WATCH`) |
| label_ko | varchar(100) | 한글 라벨 |
| ref_type | varchar(50) | 보상 이벤트 참조 테이블/논리 이벤트명 |
| ref_action | reward_action_enum | CRUD 액션 |
| is_active | boolean | 활성화 여부 |
| created_at | timestamp | 생성 일시 |
| updated_at | timestamp | 수정 일시 |
- 포인트 카탈로그와 **독립 관리**(별도 code/금액)하되, `(ref_type, ref_action)`은 **동일한 공유 레지스트리**(`REWARD_EVENTS`, 같은 emit이 두 큐로 fan-out)에서만 생성 허용. `UNIQUE(ref_type, ref_action)`.
- 시드: `USER_SIGNUP`(users), `WATCH`(tutorial_watch), `CHALLENGE`(challenge), `COMMENT`(board_comment), `BOARD_CREATE`(board) — 전부 CREATE.
- 1750200000000 신설, 1750700000000에서 ref 컬럼 추가 + 카탈로그 교체.

### XP 지급 정책 테이블 (`xp_earning_policies`)

| name | type | description |
| --- | --- | --- |
| id | uuid | `<<pkey>>` 정책 ID |
| action_type | varchar(50) | FK → `xp_action_types.code` |
| xp_amount | integer | 지급 XP량 |
| is_one_time | boolean | 최초 1회(유저 평생) 적립 여부 |
| is_active | boolean | 정책 유효여부 |
| created_at | timestamp | 생성 일시 |
| updated_at | timestamp | 수정 일시 |
- `point_earning_policies` 구조를 그대로 미러링. **XpProcessor가 데이터주도로 이 테이블을 참조해 지급**(1750700000000에서 전환 완료).
- 1750700000000에서 기존 하드코딩 금액을 시드(USER_SIGNUP 100 / WATCH 30 / CHALLENGE 50 / COMMENT 10 / BOARD_CREATE 20, isOneTime=false).
- dedup은 `xp_transaction.earning_policy_id` 기준(포인트와 대칭): isOneTime=`(member, earning_policy_id)`, 반복형=`(member, earning_policy_id, ref_id)`. → 한 이벤트에 XP 정책 N개 + isOneTime 조합도 정밀 동작.

### 경험치-레벨 정책 테이블 (`xp_level_policy`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 정책 ID |
| level | integer | 레벨 숫자 |
| xp_threshold | integer | 레벨 달성에 필요한 최소 XP |
| label | varchar | 레벨 레이블 |
| is_active | boolean | 정책 활성화 여부 |
| created_at | timestamp | 정책 생성 일시 |
| updated_at | timestamp | 정책 변경 일시 |

### 유저별 경험치 기록 테이블 (`xp_wallet`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 기록 ID |
| member_id | uuid_short() | 유저 ID |
| policy_id | uuid_short() | 현재 레벨 정책 ID |
| total_xp | integer | 누적 XP 총합 |
| current_level | integer | 현재 레벨 숫자 |
| xp_to_next_level | integer | 다음 레벨까지 남은 XP |
| created_at | timestamp | 기록 생성 일시 |
| updated_at | timestamp | 기록 변경 일시 |

### 유저별 경험치 트랜잭션 테이블 (`xp_transaction`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 트랜잭션 ID |
| member_id | uuid_short() | 유저 ID |
| wallet_id | uuid_short() | 기록 ID |
| earning_policy_id | uuid_short() | FK → `xp_earning_policies.id`. 이 XP를 지급한 적립 정책 (수동 지급은 null) |
| ref_id | uuid_short() | 참조 행의 ID (XP 적립 행위와 연관된 테이블의 key) |
| ref_type | varchar | 참조 테이블 식별자 (XP 적립 행위와 연관된 테이블의 레이블) |
| amount | integer | 트랜잭션 XP양 (양수) |
| description | text | 트랜잭션 설명 |
| created_at | timestamp | 트랜잭션 발생 일시 |
- 기존 `policy_id`(레벨 정책 스냅샷, 미사용)를 1750800000000에서 `earning_policy_id`(지급 정책 참조)로 전환. 포인트와 대칭.

### 게시글 좋아요 테이블 (`board_like`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` 게시글 좋아요 ID |
| board_id | uuid_short() | 게시글 ID |
| member_id | uuid_short() | 좋아요 액션을 수행한 유저 ID |
| created_at | timestamp | 좋아요 액션 수행 일시 |

### FCM 디바이스 토큰 테이블 (`device_tokens`)

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` |
| user_id | uuid_short() | FK → `users.id` (ON DELETE CASCADE). 인덱스 |
| token | varchar | FCM 디바이스 토큰. UNIQUE |
| platform | varchar(20) | 'ios' / 'android' 등 (nullable) |
| created_at / updated_at | timestamp | |
- 등록 시 전체 브로드캐스트 토픽 `all` 에 구독. 발송 중 무효 토큰은 자동 삭제.

### 알림 캠페인 테이블 (`notification_campaigns`)

어드민 관리 알림. 공지(단발/예약) + 배치(반복/cron). 발송 대상은 전체 유저(topic `all`).

| name | type | description |
| --- | --- | --- |
| id | uuid_short() | `<<pkey>>` |
| type | enum | `ANNOUNCEMENT`(공지) / `BATCH`(배치) |
| title | varchar | 알림 제목 |
| body | text | 알림 본문 |
| scheduled_at | timestamptz | ANNOUNCEMENT 발송 시각 (nullable) |
| cron | varchar | BATCH cron 패턴 (nullable, tz=Asia/Seoul) |
| status | enum | `SCHEDULED`/`SENT`/`ACTIVE`/`PAUSED`/`CANCELED` |
| created_at / updated_at | timestamp | |
- BullMQ `notification` 큐로 스케줄링: 공지=delayed job(jobId=캠페인 id), 배치=job scheduler(id=캠페인 id).

### 알림 템플릿 테이블 (`notification_templates`)

이벤트성 알림 문구(어드민 편집). 현재 `level_up` 1종.

| name | type | description |
| --- | --- | --- |
| key | varchar | `<<pkey>>` 템플릿 키 ('level_up') |
| title | varchar | 제목. `{level}`/`{label}` 치환 가능 |
| body | text | 본문. `{level}`/`{label}` 치환 가능 |
| is_active | boolean | false면 해당 이벤트 발송 안 함 |
| updated_at | timestamp | |
- `{level}`=도달 레벨 번호, `{label}`=`xp_level_policies.label`(칭호).

### 의견함 테이블 (`feedbacks`)

유저가 보낸 의견. `POST /feedbacks`로 쌓고 `GET /feedbacks`(관리자)로 조회한다. 수정·삭제 API는 없다.

| name | type | description |
| --- | --- | --- |
| id | uuid | **`<<pkey>>`** 의견 ID |
| member_id | uuid | 작성자 ID (nullable, 유저 삭제 시 NULL) |
| body | text | 의견 내용 (최대 2000자) |
| created_at | timestamp | 작성 일시 |

- `created_at DESC` 인덱스 (최신순 조회용)
