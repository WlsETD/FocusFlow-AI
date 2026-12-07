# FocusFlow 教師端：後端按鈕與 API 對照

頁面上橘粉色「後端」標記的按鈕或區塊，都帶有 `data-api="鍵值"`，鍵值對應下表。

- **路徑來源「手冊」**：手冊明列的路徑。
- **路徑來源「建議」**：手冊只寫到路由檔（B-RT-xx），路徑依 REST 慣例擬定，請與實際後端對齊。
- API 前綴為 `/api/v1`（手冊 9-1）。
- 前端 `CONFIG.MOCK = true` 時只記錄呼叫、不送出請求；接後端時改為 `false`。
- 上傳類請求（影片、成品、頭像、回報截圖）以 `FormData` 送出，其餘為 JSON。

## 1. 教師總覽

| 按鈕／功能 | data-api 鍵值 | 方法 | 路徑 | 路由檔 | 需求 | 路徑來源 |
|---|---|---|---|---|---|---|
| 教師總覽統計卡片 | `stats.teacher` | GET | `/stats/teacher` | B-RT-13 stats.routes.js | FR-19 | 建議 |
| 最近上傳的影片與處理狀態 | `video.recent` | GET | `/videos?scope=mine&sort=recent` | B-RT-04 video.routes.js | FR-10 | 建議 |
| 最常被引用的影片 | `stats.cited` | GET | `/stats/teacher/top-cited-videos` | B-RT-13 stats.routes.js | FR-19 | 建議 |

## 2. 課程管理

| 按鈕／功能 | data-api 鍵值 | 方法 | 路徑 | 路由檔 | 需求 | 路徑來源 |
|---|---|---|---|---|---|---|
| 載入我的課程列表 | `course.list` | GET | `/courses` | B-RT-03 course.routes.js | FR-05 | 手冊 |
| 新增課程 | `course.create` | POST | `/courses` | B-RT-03 course.routes.js | FR-05 / UC-02 | 手冊 |
| 編輯課程名稱、說明、狀態 | `course.update` | PATCH | `/courses/:courseId` | B-RT-03 course.routes.js | FR-05 / UC-02 | 手冊 |
| 刪除課程（連動刪除影片、片段、修課、提問紀錄） | `course.delete` | DELETE | `/courses/:courseId` | B-RT-03 course.routes.js | FR-05 / UC-02 | 手冊 |
| 展開課程的影片清單與處理狀態 | `course.videos` | GET | `/courses/:courseId/videos` | B-RT-04 video.routes.js | FR-10 / FR-11 | 建議 |
| 手動清除課程 FAQ 快取（手冊 12-4 無對應畫面） | `faq.clear` | DELETE | `/courses/:courseId/faq` | B-RT-03 course.routes.js | FR-16 | 建議 |
| 修課名單（有效與已撤銷） | `enroll.list` | GET | `/courses/:courseId/enrollments` | B-RT-03 course.routes.js | FR-06 | 建議 |
| 以完整 Email 指派修課 | `enroll.add` | POST | `/courses/:courseId/enrollments` | B-RT-03 course.routes.js | FR-06 | 建議 |
| 匯入 CSV 名單（單次 ≤ 200 筆） | `enroll.import` | POST | `/courses/:courseId/enrollments/import` | B-RT-03 course.routes.js | FR-06 | 建議 |
| 撤銷修課資格（保留歷史紀錄） | `enroll.revoke` | DELETE | `/courses/:courseId/enrollments/:enrollmentId` | B-RT-03 course.routes.js | FR-06 | 建議 |
| 掛載既有影片到課程 | `video.mount` | POST | `/courses/:courseId/videos/mount` | B-RT-04 video.routes.js | FR-11 | 建議 |
| 解除掛載（不刪除影片） | `video.unmount` | DELETE | `/courses/:courseId/videos/:videoId/mount` | B-RT-04 video.routes.js | FR-11 | 建議 |
| 永久刪除影片（含片段、FAQ 快取、YouTube 轉私人） | `video.delete` | DELETE | `/videos/:videoId` | B-RT-04 video.routes.js | FR-11 | 建議 |
| 重傳 YouTube（不公開） | `video.retryYt` | POST | `/videos/:videoId/youtube/retry` | B-RT-04 video.routes.js | FR-08 | 建議 |

## 3. 上傳影片

| 按鈕／功能 | data-api 鍵值 | 方法 | 路徑 | 路由檔 | 需求 | 路徑來源 |
|---|---|---|---|---|---|---|
| 重新處理失敗的影片 | `video.retry` | POST | `/videos/:videoId/retry` | B-RT-04 video.routes.js | FR-09 / FR-10 | 建議 |
| 本機影片批次上傳（≤10 支、單檔 ≤500 MB） | `video.createLocal` | POST | `/courses/:courseId/video-batches` | B-RT-04 video.routes.js | FR-08 / FR-09 | 手冊 |
| 以 YouTube 連結加入影片 | `video.createYt` | POST | `/videos` | B-RT-04 video.routes.js | FR-08 | 建議 |
| 處理進度輪詢（每 3 秒） | `video.status` | GET | `/videos/:videoId/processing` | B-RT-04 video.routes.js | FR-10 | 手冊 |

## 4. 短影片腳本

| 按鈕／功能 | data-api 鍵值 | 方法 | 路徑 | 路由檔 | 需求 | 路徑來源 |
|---|---|---|---|---|---|---|
| 候選主題（由學生提問彙整） | `script.topics` | GET | `/short-scripts/topics?courseId=:courseId` | B-RT-11 short-script.routes.js | FR-21 | 建議 |
| 腳本清單與狀態 | `script.list` | GET | `/short-scripts?courseId=:courseId` | B-RT-11 short-script.routes.js | FR-21 | 建議 |
| 自動選題建立腳本（凍結證據） | `script.createAuto` | POST | `/short-scripts/auto` | B-RT-11 short-script.routes.js | FR-21 | 建議 |
| 用選定主題建立腳本（凍結證據） | `script.create` | POST | `/short-scripts` | B-RT-11 short-script.routes.js | FR-21 | 建議 |
| 生成腳本版本（只能引用凍結證據） | `script.generate` | POST | `/short-scripts/:scriptId/versions` | B-RT-11 short-script.routes.js | FR-21 | 建議 |
| 核准腳本／放棄主題 | `script.review` | POST | `/short-scripts/:scriptId/review` | B-RT-11 short-script.routes.js | FR-21 | 建議 |
| 要求修改並重新生成新版本（保留舊版與回饋） | `script.revise` | POST | `/short-scripts/:scriptId/revisions` | B-RT-11 short-script.routes.js | FR-21 | 建議 |
| 上傳成品並送審（不公開上傳 YouTube） | `script.upload` | POST | `/short-scripts/:scriptId/assets` | B-RT-11 short-script.routes.js | FR-22 | 建議 |

## 5. 短影片審核

| 按鈕／功能 | data-api 鍵值 | 方法 | 路徑 | 路由檔 | 需求 | 路徑來源 |
|---|---|---|---|---|---|---|
| 待審短影片清單 | `shorts.pending` | GET | `/shorts?status=pending` | B-RT-12 shorts.routes.js | FR-22 | 手冊 |
| 讀取單筆待審成品 | `shorts.get` | GET | `/shorts/:assetId` | B-RT-12 shorts.routes.js | FR-22 | 手冊 |
| 送出審核（通過／退回＋理由） | `shorts.review` | POST | `/shorts/:assetId/review` | B-RT-12 shorts.routes.js | FR-22 | 建議 |

## 6. 共用功能（通知、個人資料、問題回報）

| 按鈕／功能 | data-api 鍵值 | 方法 | 路徑 | 路由檔 | 需求 | 路徑來源 |
|---|---|---|---|---|---|---|
| 站內通知列表（分頁載入） | `notif.list` | GET | `/notifications` | B-RT-09 notification.routes.js | FR-18 | 手冊 |
| 單則標為已讀 | `notif.read` | PATCH | `/notifications/:notificationId/read` | B-RT-09 notification.routes.js | FR-18 | 建議 |
| 全部標為已讀 | `notif.readAll` | PATCH | `/notifications/read-all` | B-RT-09 notification.routes.js | FR-18 | 建議 |
| 讀取目前使用者 | `auth.me` | GET | `/auth/me` | B-RT-02 auth.routes.js | FR-03 | 手冊 |
| 修改姓名、Email | `auth.update` | PATCH | `/auth/me` | B-RT-02 auth.routes.js | FR-03 | 手冊 |
| 變更密碼（需目前密碼） | `auth.password` | PUT | `/auth/password` | B-RT-02 auth.routes.js | FR-03 | 建議 |
| 上傳頭像（JPEG／PNG／WebP，≤ 1 MiB） | `auth.avatar` | POST | `/auth/avatar` | B-RT-02 auth.routes.js | FR-03 | 建議 |
| 送出問題回報（最多 3 張截圖） | `feedback.create` | POST | `/feedback` | B-RT-15 feedback.routes.js | FR-23 | 手冊 |

## 不需要後端的按鈕（純前端）

- 側邊欄導覽、展開／收合、分頁切換、複製完整腳本、下載範例 CSV、在 YouTube 開啟預覽、意見回饋（外部表單）、登出（清除登入憑證後回登入頁）。
- 「回報問題」「個人資料」按鈕只是開啟對話框，真正呼叫在對話框內的送出按鈕。
